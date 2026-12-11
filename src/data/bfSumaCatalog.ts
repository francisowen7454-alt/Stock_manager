export const BOOTSTRAPPED_ADMIN_EMAIL = 'francisowen.7454@gmail.com';

export const DEFAULT_PRODUCT_CATEGORIES = [
  'Bone & Joint Health',
  'Cardiovascular & Brain',
  'Digestive & Detox',
  'Immune Boosters & Anti-Aging',
  "Men's Health & Vitality",
  'Nutritional Supplements & Energy',
  'Personal Care',
  "Women's Health & Beauty",
];

export const DEFAULT_ASSET_CATEGORIES = [
  'IT & Electronics',
  'Office Furniture',
  'Medical & Display Shelves',
  'Cooling & Cold Chain',
  'Office Appliances',
];

export const DEFAULT_UNITS_OF_MEASUREMENT = [
  'Bottle',
  'Box',
  'Pack',
  'Sachet',
  'Strip',
  'Jar',
  'Piece',
  'Unit',
];

export const DEFAULT_STORAGE_LOCATIONS = [
  'Main Store Shelf A',
  'Display Shelf 1',
  'Front Counter Storage',
  'Warehouse Room 1',
];

export const BF_SUMA_INITIAL_CATALOG: Array<{ name: string; category: string }> = [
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
  { name: 'X Power Coffee for Men', category: "Men's Health & Vitality" },
  { name: 'Prostate Relax Capsule', category: "Men's Health & Vitality" },
  { name: 'X Power Man Capsules', category: "Men's Health & Vitality" },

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
  { name: 'Famicare', category: "Women's Health & Beauty" },
  { name: 'Femibiotic', category: "Women's Health & Beauty" },
  { name: 'Femi Vitamin', category: "Women's Health & Beauty" },
  { name: 'Femicalcium D3', category: "Women's Health & Beauty" },
  { name: 'Feminery', category: "Women's Health & Beauty" },
  { name: 'Sleep Beauty', category: "Women's Health & Beauty" },
  { name: 'Youth Ever', category: "Women's Health & Beauty" },

  // Nutritional Supplements & Energy
  { name: 'Vitamin C (Chewable Tablets)', category: 'Nutritional Supplements & Energy' },
  { name: 'Calcium & Vitamin D', category: 'Nutritional Supplements & Energy' },
  { name: 'Sharp Vision', category: 'Nutritional Supplements & Energy' },

  // Personal Care
  { name: 'Cool Roll', category: 'Personal Care' },
  { name: "Dr.T's Toothpaste", category: 'Personal Care' },
  { name: 'Anatic Herbal Soap', category: 'Personal Care' },
].sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base', numeric: true }));

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function createRandomSegment(length: number): string {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  let out = '';
  for (let i = 0; i < length; i++) {
    out += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  }
  return out;
}

export function generateProductCode(existingCodes?: Set<string>, excludeCode?: string): string {
  for (let attempt = 0; attempt < 50; attempt++) {
    const candidate = `BFS-${createRandomSegment(4)}-${createRandomSegment(4)}`;
    if (excludeCode && candidate === excludeCode) continue;
    if (existingCodes && existingCodes.has(candidate)) continue;
    return candidate;
  }
  return `BFS-${createRandomSegment(4)}-${createRandomSegment(4)}`;
}

export function generateBatchNumber(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `BAT-${year}${month}${day}-${createRandomSegment(4)}`;
}

export function generateNumericId(): number {
  return Date.now() * 100 + Math.floor(Math.random() * 90 + 10);
}

export interface ExpiryCalculation {
  status:
    | 'expired'
    | 'expiring_this_month'
    | 'expiring_1_month'
    | 'expiring_2_months'
    | 'expiring_3_months'
    | 'good'
    | 'no_expiry';
  daysLeft: number;
  label: string;
  diffMonths: number;
}

export const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function formatExpiry(hasExpiry: boolean, month: number | null, year: number | null): string {
  if (!hasExpiry || !month || !year) return 'No Expiry';
  return `${MONTH_NAMES[Math.max(0, Math.min(11, month - 1))]} ${year}`;
}

export function calculateBatchExpiry(
  hasExpiry: boolean,
  expiryMonth: number | null,
  expiryYear: number | null,
  refDate: Date = new Date()
): ExpiryCalculation {
  if (!hasExpiry || !expiryMonth || !expiryYear) {
    return {
      status: 'no_expiry',
      daysLeft: 9999,
      label: 'No Expiry Date',
      diffMonths: 999,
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
