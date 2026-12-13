import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';

// Ensure data directory exists
const dataDir = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, 'stock_management.db');
export const db = new Database(dbPath);

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

export function initDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS store_info (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      store_name TEXT NOT NULL,
      owner_name TEXT,
      phone TEXT,
      location TEXT,
      tin_number TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      email TEXT,
      email_verified INTEGER NOT NULL DEFAULT 0,
      password_hash TEXT NOT NULL,
      full_name TEXT,
      store_name TEXT,
      phone TEXT,
      pin TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS verification_codes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      target TEXT NOT NULL,
      channel TEXT NOT NULL,
      purpose TEXT NOT NULL,
      code_hash TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0,
      used INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS user_sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      token_hash TEXT UNIQUE NOT NULL,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      last_seen_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_code TEXT UNIQUE NOT NULL,
      barcode TEXT,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      unit_of_measurement TEXT NOT NULL,
      min_stock_level INTEGER NOT NULL DEFAULT 10,
      description TEXT,
      selling_price REAL,
      image_url TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS product_batches (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      batch_number TEXT UNIQUE NOT NULL,
      product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      quantity_received INTEGER NOT NULL,
      current_quantity INTEGER NOT NULL,
      expiry_month INTEGER,
      expiry_year INTEGER,
      has_expiry INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS assets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      quantity INTEGER NOT NULL DEFAULT 1,
      condition TEXT NOT NULL,
      status TEXT NOT NULL,
      description TEXT,
      manufacturer TEXT,
      model TEXT,
      serial_number TEXT,
      assigned_location TEXT,
      assigned_department TEXT,
      notes TEXT,
      image_url TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      type TEXT NOT NULL,
      title TEXT NOT NULL,
      message TEXT,
      product_id INTEGER REFERENCES products(id) ON DELETE CASCADE,
      batch_id INTEGER REFERENCES product_batches(id) ON DELETE CASCADE,
      batch_number TEXT,
      expiry_month INTEGER,
      expiry_year INTEGER,
      affected_quantity INTEGER,
      priority TEXT NOT NULL,
      is_read INTEGER NOT NULL DEFAULT 0,
      dedupe_key TEXT UNIQUE NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS batch_counter (
      prefix TEXT PRIMARY KEY,
      last_seq INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS stock_movements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER REFERENCES products(id) ON DELETE SET NULL,
      product_name TEXT NOT NULL,
      category TEXT NOT NULL,
      direction TEXT NOT NULL CHECK(direction IN ('in', 'out')),
      quantity INTEGER NOT NULL,
      source TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_batches_product ON product_batches(product_id);
    CREATE INDEX IF NOT EXISTS idx_batches_expiry ON product_batches(expiry_year, expiry_month);
    CREATE INDEX IF NOT EXISTS idx_notifications_unread ON notifications(is_read);
    CREATE INDEX IF NOT EXISTS idx_notifications_type ON notifications(type);
    CREATE INDEX IF NOT EXISTS idx_assets_category ON assets(category);
    CREATE INDEX IF NOT EXISTS idx_verif_lookup ON verification_codes(target, channel, purpose, used);
    CREATE INDEX IF NOT EXISTS idx_sessions_hash ON user_sessions(token_hash);
    CREATE INDEX IF NOT EXISTS idx_sessions_user ON user_sessions(user_id);
    CREATE INDEX IF NOT EXISTS idx_movements_category ON stock_movements(category);
    CREATE INDEX IF NOT EXISTS idx_movements_created ON stock_movements(created_at);
  `);

  seedDefaultSettingsAndStore();
  seedInitialDataIfEmpty();
  evaluateAndGenerateNotifications();
}

function seedDefaultSettingsAndStore() {
  // Ensure users table has email, email_verified, phone, and pin columns
  try { db.exec(`ALTER TABLE users ADD COLUMN email TEXT;`); } catch {}
  try { db.exec(`ALTER TABLE users ADD COLUMN email_verified INTEGER NOT NULL DEFAULT 0;`); } catch {}
  try { db.exec(`ALTER TABLE users ADD COLUMN phone TEXT;`); } catch {}
  try { db.exec(`ALTER TABLE users ADD COLUMN pin TEXT;`); } catch {}
  try { db.exec(`CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email ON users(email) WHERE email IS NOT NULL AND email != '';`); } catch {}
  try { db.exec(`CREATE INDEX IF NOT EXISTS idx_users_phone ON users(phone);`); } catch {}
  try { db.exec(`ALTER TABLE products ADD COLUMN barcode TEXT;`); } catch {}
  try { db.exec(`CREATE UNIQUE INDEX IF NOT EXISTS idx_products_barcode ON products(barcode) WHERE barcode IS NOT NULL AND barcode != '';`); } catch {}

  // 1. Store info (completely empty until store owner registers)
  const storeExists = db.prepare(`SELECT count(*) as cnt FROM store_info`).get() as { cnt: number };
  if (storeExists.cnt === 0) {
    db.prepare(`
      INSERT INTO store_info (store_name, owner_name, phone, location, tin_number)
      VALUES (?, ?, ?, ?, ?)
    `).run('', '', '', '', '');
  }

  // 2. Remove any demo user (System must not have demo account)
  try {
    db.prepare(`DELETE FROM users WHERE username = 'admin' AND password_hash = '123456'`).run();
  } catch {}

  // 3. Settings with BF Suma Categories
  // Clean up any old '(BF Suma)' tags from category in products table
  db.exec(`
    UPDATE products SET category = REPLACE(category, ' (BF Suma)', '') WHERE category LIKE '%(BF Suma)%';
  `);

  // Default app settings
  const insertSetting = db.prepare(`
    INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)
  `);

  const defaults: Record<string, any> = {
    app_name: 'Stock Management',
    store_name: 'BF Suma Health Store',
    currency: 'TZS',
    date_format: 'DD MMM YYYY',
    default_min_stock: 10,
    product_categories: JSON.stringify([
      'Bone & Joint Health',
      'Cardiovascular & Brain',
      'Digestive & Detox',
      'Immune Boosters & Anti-Aging',
      'Men\'s Health & Vitality',
      'Nutritional Supplements & Energy',
      'Personal Care',
      'Women\'s Health & Beauty'
    ]),
    asset_categories: JSON.stringify([
      'IT & Electronics',
      'Office Furniture',
      'Medical & Display Shelves',
      'Cooling & Cold Chain',
      'Office Appliances'
    ]),
    units_of_measurement: JSON.stringify([
      'Bottle',
      'Box',
      'Pack',
      'Sachet',
      'Strip',
      'Jar',
      'Piece'
    ]),
    storage_locations: JSON.stringify([
      'Main Store Shelf A',
      'Display Shelf 1',
      'Front Counter Storage',
      'Warehouse Room 1'
    ])
  };

  const setTx = db.transaction(() => {
    for (const [key, val] of Object.entries(defaults)) {
      const serialized = typeof val === 'string' ? val : JSON.stringify(val);
      insertSetting.run(key, serialized);
    }
    // Also ensure updated categories in settings table if previously set
    db.prepare(`UPDATE settings SET value = ? WHERE key = 'product_categories'`).run(defaults.product_categories);
  });
  setTx();
}

// Generate unique batch number atomically: BAT-YYYYMMDD-XXXX
export function generateBatchNumber(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  const prefix = `BAT-${year}${month}${day}`;

  const getSeq = db.prepare(`
    INSERT INTO batch_counter (prefix, last_seq)
    VALUES (?, 1)
    ON CONFLICT(prefix) DO UPDATE SET last_seq = last_seq + 1
    RETURNING last_seq
  `);

  const row = getSeq.get(prefix) as { last_seq: number };
  const seqStr = String(row.last_seq).padStart(4, '0');
  return `${prefix}-${seqStr}`;
}

// Generate non-sequential, unpredictable product code: BFS-XXXX-XXXX
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function createRandomSegment(length: number): string {
  const bytes = crypto.randomBytes(length);
  let out = '';
  for (let i = 0; i < length; i++) {
    out += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  }
  return out;
}

export function generateProductCode(excludeCode?: string): string {
  while (true) {
    const candidate = `BFS-${createRandomSegment(4)}-${createRandomSegment(4)}`;
    if (excludeCode && candidate === excludeCode) continue;
    const exists = db.prepare(`SELECT id FROM products WHERE product_code = ?`).get(candidate);
    if (!exists) return candidate;
  }
}

// Rotate product code automatically whenever stock is added or reduced
export function rotateProductCode(productId: number): string {
  const current = db.prepare(`SELECT product_code FROM products WHERE id = ?`).get(productId) as { product_code: string } | undefined;
  const newCode = generateProductCode(current?.product_code);
  db.prepare(`
    UPDATE products
    SET product_code = ?, updated_at = datetime('now')
    WHERE id = ?
  `).run(newCode, productId);
  return newCode;
}

export function recordStockMovement(params: {
  productId: number | null;
  productName: string;
  category: string;
  direction: 'in' | 'out';
  quantity: number;
  source: string;
}) {
  if (!params.quantity || params.quantity <= 0) return;
  db.prepare(`
    INSERT INTO stock_movements (product_id, product_name, category, direction, quantity, source)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(
    params.productId,
    params.productName,
    params.category,
    params.direction,
    Math.round(params.quantity),
    params.source
  );
}

export interface ExpiryCalculation {
  status: 'expired' | 'expiring_this_month' | 'expiring_1_month' | 'expiring_2_months' | 'expiring_3_months' | 'good' | 'no_expiry';
  daysLeft: number;
  label: string;
  diffMonths: number;
}

export function calculateBatchExpiry(
  hasExpiry: number,
  expiryMonth: number | null,
  expiryYear: number | null,
  refDate: Date = new Date()
): ExpiryCalculation {
  if (!hasExpiry || !expiryMonth || !expiryYear) {
    return {
      status: 'no_expiry',
      daysLeft: 9999,
      label: 'No Expiry Date',
      diffMonths: 999
    };
  }

  const lastDayOfMonth = new Date(expiryYear, expiryMonth, 0, 23, 59, 59, 999);
  const diffTime = lastDayOfMonth.getTime() - refDate.getTime();
  const daysLeft = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

  const curYear = refDate.getFullYear();
  const curMonth = refDate.getMonth() + 1;
  const diffMonths = (expiryYear - curYear) * 12 + (expiryMonth - curMonth);

  if (diffMonths < 0 || daysLeft <= 0) {
    return { status: 'expired', daysLeft, label: 'Expired', diffMonths };
  }
  if (diffMonths === 0) {
    return { status: 'expiring_this_month', daysLeft, label: 'Expires this month', diffMonths };
  }
  if (diffMonths === 1) {
    return { status: 'expiring_1_month', daysLeft, label: 'Expires in 1 month', diffMonths };
  }
  if (diffMonths === 2) {
    return { status: 'expiring_2_months', daysLeft, label: 'Expires in 2 months', diffMonths };
  }
  if (diffMonths === 3) {
    return { status: 'expiring_3_months', daysLeft, label: 'Expires in 3 months', diffMonths };
  }

  return { status: 'good', daysLeft, label: 'Good Stock', diffMonths };
}

export function evaluateAndGenerateNotifications() {
  const now = new Date();
  
  const activeBatches = db.prepare(`
    SELECT b.*, p.name as product_name, p.min_stock_level
    FROM product_batches b
    JOIN products p ON b.product_id = p.id
    WHERE b.current_quantity > 0 AND b.has_expiry = 1
  `).all() as any[];

  const insertNotification = db.prepare(`
    INSERT OR IGNORE INTO notifications (
      type, title, message, product_id, batch_id, batch_number,
      expiry_month, expiry_year, affected_quantity, priority, dedupe_key, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
  `);

  const notifTx = db.transaction(() => {
    // Ensure notifications table only holds expiry notifications
    db.prepare(`
      DELETE FROM notifications
      WHERE type NOT IN ('expired', 'expiry_this_month', 'expiry_1_month', 'expiry_2_months', 'expiry_3_months')
    `).run();

    for (const batch of activeBatches) {
      const calc = calculateBatchExpiry(batch.has_expiry, batch.expiry_month, batch.expiry_year, now);
      const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
      const expiryFormatted = `${monthNames[(batch.expiry_month || 1) - 1]} ${batch.expiry_year}`;

      if (calc.status === 'expired') {
        const dedupeKey = `batch_${batch.id}_expired`;
        insertNotification.run(
          'expired',
          'Product Batch Expired',
          `${batch.product_name} (Batch ${batch.batch_number}) expired in ${expiryFormatted}. Removal required.`,
          batch.product_id,
          batch.id,
          batch.batch_number,
          batch.expiry_month,
          batch.expiry_year,
          batch.current_quantity,
          'High',
          dedupeKey
        );
      } else if (calc.status === 'expiring_this_month') {
        const dedupeKey = `batch_${batch.id}_expiring_this_month`;
        insertNotification.run(
          'expiry_this_month',
          'Product Expiring This Month',
          `${batch.product_name} (Batch ${batch.batch_number}) expires this month (${expiryFormatted}).`,
          batch.product_id,
          batch.id,
          batch.batch_number,
          batch.expiry_month,
          batch.expiry_year,
          batch.current_quantity,
          'High',
          dedupeKey
        );
      } else if (calc.status === 'expiring_1_month') {
        const dedupeKey = `batch_${batch.id}_expiry_1m`;
        insertNotification.run(
          'expiry_1_month',
          'Final Expiry Warning (1 Month)',
          `${batch.product_name} (Batch ${batch.batch_number}) will expire in 1 month (${expiryFormatted}).`,
          batch.product_id,
          batch.id,
          batch.batch_number,
          batch.expiry_month,
          batch.expiry_year,
          batch.current_quantity,
          'High',
          dedupeKey
        );
      } else if (calc.status === 'expiring_2_months') {
        const dedupeKey = `batch_${batch.id}_expiry_2m`;
        insertNotification.run(
          'expiry_2_months',
          'Expiry Alert (2 Months)',
          `${batch.product_name} (Batch ${batch.batch_number}) will expire in 2 months (${expiryFormatted}).`,
          batch.product_id,
          batch.id,
          batch.batch_number,
          batch.expiry_month,
          batch.expiry_year,
          batch.current_quantity,
          'Medium',
          dedupeKey
        );
      } else if (calc.status === 'expiring_3_months') {
        const dedupeKey = `batch_${batch.id}_expiry_3m`;
        insertNotification.run(
          'expiry_3_months',
          'Expiry Warning (3 Months)',
          `${batch.product_name} (Batch ${batch.batch_number}) will expire in 3 months (${expiryFormatted}).`,
          batch.product_id,
          batch.id,
          batch.batch_number,
          batch.expiry_month,
          batch.expiry_year,
          batch.current_quantity,
          'Medium',
          dedupeKey
        );
      }
    }
  });

  notifTx();
}

const BF_SUMA_INITIAL_CATALOG: Array<{ name: string; category: string }> = [
  // Bone & Joint Health
  { name: 'Zaminocal Plus Capsules', category: 'Bone & Joint Health' },
  { name: 'Arthro Extra Tablets', category: 'Bone & Joint Health' },
  { name: 'Gluzo Joint Ultra Pro', category: 'Bone & Joint Health' },

  // Immune Boosters & Anti-Aging
  { name: '4 in 1 Reishi Coffee', category: 'Immune Boosters & Anti-Aging' },
  { name: '4 in 1 Ginseng Coffee', category: 'Immune Boosters & Anti-Aging' },
  { name: '4 in 1 Codyceps Coffee', category: 'Immune Boosters & Anti-Aging' },
  { name: 'Pure and Broken GS', category: 'Immune Boosters & Anti-Aging' },
  { name: 'Pure & Broken GS Oil', category: 'Immune Boosters & Anti-Aging' },
  { name: 'Refined Yunzh Essence', category: 'Immune Boosters & Anti-Aging' },
  { name: 'NMN Duo Release', category: 'Immune Boosters & Anti-Aging' },
  { name: 'Liver Shield', category: 'Immune Boosters & Anti-Aging' },
  { name: 'Quad - Reish', category: 'Immune Boosters & Anti-Aging' },

  // Men's Health & Vitality
  { name: 'X Power Coffee for Men', category: 'Men\'s Health & Vitality' },
  { name: 'Prostate Relax Capsule', category: 'Men\'s Health & Vitality' },
  { name: 'X Power Man Capsules', category: 'Men\'s Health & Vitality' },

  // Digestive & Detox
  { name: 'Consti Relax', category: 'Digestive & Detox' },
  { name: 'Ntdiar Pills', category: 'Digestive & Detox' },
  { name: 'Novel Depile', category: 'Digestive & Detox' },
  { name: 'Veggie Vegie', category: 'Digestive & Detox' },
  { name: 'Probio 3', category: 'Digestive & Detox' },

  // Cardiovascular & Brain
  { name: 'Micro 2 Cycle', category: 'Cardiovascular & Brain' },
  { name: 'Cerebrain Tablets', category: 'Cardiovascular & Brain' },
  { name: 'Detoxilive Pro Oil', category: 'Cardiovascular & Brain' },
  { name: 'Reliving Tea', category: 'Cardiovascular & Brain' },
  { name: 'GymEffect Capsules', category: 'Cardiovascular & Brain' },

  // Women's Health & Beauty
  { name: 'Famicare', category: 'Women\'s Health & Beauty' },
  { name: 'Femibiotic', category: 'Women\'s Health & Beauty' },
  { name: 'Femi Vitamin', category: 'Women\'s Health & Beauty' },
  { name: 'Femicalcium D3', category: 'Women\'s Health & Beauty' },
  { name: 'Feminery', category: 'Women\'s Health & Beauty' },
  { name: 'Sleep Beauty', category: 'Women\'s Health & Beauty' },
  { name: 'Youth Ever', category: 'Women\'s Health & Beauty' },

  // Nutritional Supplements & Energy
  { name: 'Vitamin C (Chewable Tablets)', category: 'Nutritional Supplements & Energy' },
  { name: 'Calcium & Vitamin D', category: 'Nutritional Supplements & Energy' },
  { name: 'Sharp Vision', category: 'Nutritional Supplements & Energy' },

  // Personal Care
  { name: 'Cool Roll', category: 'Personal Care' },
  { name: 'Dr.T\'s Toothpaste', category: 'Personal Care' },
  { name: 'Anatic Herbal Soap', category: 'Personal Care' }
];

function seedInitialDataIfEmpty() {
  // Seed the 38 BF Suma catalog products once (sorted alphabetically, 0 stock until owner enters quantities).
  // Tracked via settings flag so administrator edits or deletions are permanently preserved across restarts.
  const seededFlag = db.prepare(`SELECT value FROM settings WHERE key = 'bf_suma_catalog_seeded_v1'`).get() as { value: string } | undefined;
  if (seededFlag?.value === '1') {
    return;
  }

  const sortedCatalog = [...BF_SUMA_INITIAL_CATALOG].sort((a, b) =>
    a.name.localeCompare(b.name, undefined, { sensitivity: 'base', numeric: true })
  );

  const checkExisting = db.prepare(`SELECT id FROM products WHERE LOWER(name) = LOWER(?)`);
  const insertProd = db.prepare(`
    INSERT INTO products (
      product_code, name, category, unit_of_measurement, min_stock_level,
      description, selling_price, image_url
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const seedTx = db.transaction(() => {
    for (const item of sortedCatalog) {
      const exists = checkExisting.get(item.name);
      if (!exists) {
        const code = generateProductCode();
        insertProd.run(code, item.name, item.category, 'Unit', 10, null, null, '');
      }
    }
    db.prepare(`
      INSERT INTO settings (key, value) VALUES ('bf_suma_catalog_seeded_v1', '1')
      ON CONFLICT(key) DO UPDATE SET value = '1'
    `).run();
  });

  seedTx();
}
