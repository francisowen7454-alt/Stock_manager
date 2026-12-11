import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  writeBatch,
  query,
  where,
  limit,
  serverTimestamp,
  Timestamp,
} from 'firebase/firestore';
import { signInWithPopup, signOut, User as FirebaseUser } from 'firebase/auth';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '../firebase';
import {
  BF_SUMA_INITIAL_CATALOG,
  BOOTSTRAPPED_ADMIN_EMAIL,
  DEFAULT_ASSET_CATEGORIES,
  DEFAULT_PRODUCT_CATEGORIES,
  DEFAULT_STORAGE_LOCATIONS,
  DEFAULT_UNITS_OF_MEASUREMENT,
  calculateBatchExpiry,
  formatExpiry,
  generateBatchNumber,
  generateNumericId,
  generateProductCode,
} from '../data/bfSumaCatalog';
import {
  AppNotification,
  AppSettings,
  Asset,
  AuthUser,
  CategoryBreakdown,
  DashboardData,
  LowStockItem,
  Product,
  ProductBatch,
  ProductDetail,
  ProductNearingExpiry,
  StoreInfo,
} from '../types';

function hashUidToNumericId(uid: string): number {
  let hash = 0;
  for (let i = 0; i < uid.length; i++) {
    hash = (hash * 31 + uid.charCodeAt(i)) % 2000000000;
  }
  return Math.max(1, Math.abs(hash));
}

function toIsoString(val: unknown): string {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (val && typeof (val as any).toDate === 'function') {
    return (val as any).toDate().toISOString();
  }
  if (typeof val === 'string' && val) return val;
  return new Date().toISOString();
}

function clampString(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function clampInt(val: unknown, min: number, max: number, fallback: number): number {
  const n = Math.trunc(Number(val));
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function clampArray(arr: unknown, maxItems = 30, itemMaxLen = 60): string[] {
  if (!Array.isArray(arr)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of arr) {
    const clean = clampString(raw, itemMaxLen);
    if (clean && !seen.has(clean)) {
      seen.add(clean);
      out.push(clean);
      if (out.length >= maxItems) break;
    }
  }
  return out;
}

function requireCurrentUser(): FirebaseUser {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Please sign in with Google to access your store records.');
  }
  return user;
}

function isBootstrappedAdmin(user: FirebaseUser): boolean {
  return (
    Boolean(user.emailVerified) &&
    (user.email || '').toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()
  );
}

// Keep a lightweight mapping of numericId -> uid for user account management
const numericIdToUidMap = new Map<number, string>();

// Cache current user's resolved role to avoid repeated admin checks
let cachedRole: 'owner' | 'admin' = 'owner';

function toAuthUser(uid: string, data: Record<string, any>): AuthUser & { created_at?: string } {
  const numericId = hashUidToNumericId(uid);
  numericIdToUidMap.set(numericId, uid);
  return {
    id: numericId,
    uid,
    username: data.email || uid,
    email: data.email || '',
    full_name: data.displayName || data.storeName || data.email || 'Store Owner',
    store_name: data.storeName || 'BF Suma Health Store',
    phone: data.phone || '',
    email_verified: true,
    role: data.role === 'admin' ? 'admin' : 'owner',
    created_at: toIsoString(data.createdAt),
  };
}

function toStoreInfo(data: Record<string, any>): StoreInfo {
  return {
    id: 1,
    store_name: data.storeName || 'BF Suma Health Store',
    owner_name: data.ownerName || '',
    phone: data.phone || '',
    location: data.location || '',
    tin_number: data.tinNumber || '',
  };
}

function toAppSettings(data: Record<string, any>): AppSettings {
  return {
    app_name: data.appName || 'Stock Management',
    store_name: data.storeName || 'BF Suma Health Store',
    currency: data.currency || 'TZS',
    date_format: data.dateFormat || 'DD MMM YYYY',
    default_min_stock: Number(data.defaultMinStock) || 10,
    product_categories:
      Array.isArray(data.productCategories) && data.productCategories.length > 0
        ? data.productCategories
        : [...DEFAULT_PRODUCT_CATEGORIES],
    asset_categories:
      Array.isArray(data.assetCategories) && data.assetCategories.length > 0
        ? data.assetCategories
        : [...DEFAULT_ASSET_CATEGORIES],
    units_of_measurement:
      Array.isArray(data.unitsOfMeasurement) && data.unitsOfMeasurement.length > 0
        ? data.unitsOfMeasurement
        : [...DEFAULT_UNITS_OF_MEASUREMENT],
    storage_locations:
      Array.isArray(data.storageLocations) && data.storageLocations.length > 0
        ? data.storageLocations
        : [...DEFAULT_STORAGE_LOCATIONS],
  };
}

// One-time catalog initialization guarded strictly by persisted store.catalogSeeded flag
async function seedCatalogOnceIfNeeded(uid: string): Promise<void> {
  const storeRef = doc(db, 'stores', uid);
  const storeSnap = await getDoc(storeRef);
  if (!storeSnap.exists()) return;
  const storeData = storeSnap.data();
  if (storeData.catalogSeeded === true) return;

  const usedCodes = new Set<string>();
  const batch = writeBatch(db);

  BF_SUMA_INITIAL_CATALOG.forEach((item, index) => {
    const numericId = index + 1;
    const productCode = generateProductCode(usedCodes);
    usedCodes.add(productCode);
    const prodRef = doc(db, 'stores', uid, 'products', String(numericId));
    batch.set(prodRef, {
      ownerId: uid,
      numericId,
      productCode,
      barcode: '',
      name: clampString(item.name, 160),
      category: clampString(item.category, 80),
      unitOfMeasurement: 'Unit',
      minStockLevel: 10,
      description: '',
      sellingPrice: 0,
      hasSellingPrice: false,
      imageUrl: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });

  batch.update(storeRef, {
    catalogSeeded: true,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `stores/${uid}/products`);
  }
}

export async function syncAuthenticatedUser(
  firebaseUser: FirebaseUser
): Promise<{ user: AuthUser; store: StoreInfo; settings: AppSettings }> {
  const uid = firebaseUser.uid;
  const email = firebaseUser.email || '';
  const displayName = clampString(firebaseUser.displayName || email.split('@')[0] || 'Store Owner', 120);
  const defaultStoreName = 'BF Suma Health Store';

  let role: 'owner' | 'admin' = isBootstrappedAdmin(firebaseUser) ? 'admin' : 'owner';

  // Check if user is in /admins/{uid}
  if (role !== 'admin') {
    try {
      const adminSnap = await getDoc(doc(db, 'admins', uid));
      if (adminSnap.exists()) {
        role = 'admin';
      }
    } catch {
      // Non-admin or absent record
    }
  }
  cachedRole = role;

  // 1. Ensure /users/{uid} exists
  const userRef = doc(db, 'users', uid);
  let userData: Record<string, any>;
  try {
    const userSnap = await getDoc(userRef);
    if (!userSnap.exists()) {
      const payload = {
        uid,
        email,
        displayName,
        storeName: defaultStoreName,
        phone: '',
        role,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(userRef, payload);
      userData = { ...payload, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
    } else {
      userData = userSnap.data();
      if (userData.role === 'admin') cachedRole = 'admin';
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${uid}`);
  }

  // 2. Ensure /stores/{uid} exists
  const storeRef = doc(db, 'stores', uid);
  let storeData: Record<string, any>;
  try {
    const storeSnap = await getDoc(storeRef);
    if (!storeSnap.exists()) {
      const payload = {
        ownerId: uid,
        storeName: clampString(userData.storeName || defaultStoreName, 120),
        ownerName: displayName,
        phone: clampString(userData.phone || '', 32),
        location: '',
        tinNumber: '',
        appName: 'Stock Management',
        currency: 'TZS',
        dateFormat: 'DD MMM YYYY',
        defaultMinStock: 10,
        productCategories: [...DEFAULT_PRODUCT_CATEGORIES],
        assetCategories: [...DEFAULT_ASSET_CATEGORIES],
        unitsOfMeasurement: [...DEFAULT_UNITS_OF_MEASUREMENT],
        storageLocations: [...DEFAULT_STORAGE_LOCATIONS],
        catalogSeeded: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(storeRef, payload);
      storeData = { ...payload, catalogSeeded: false };
    } else {
      storeData = storeSnap.data();
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `stores/${uid}`);
  }

  // 3. One-time seed of the 38 BF Suma catalog products (at 0 stock) if catalogSeeded === false
  if (storeData.catalogSeeded !== true) {
    await seedCatalogOnceIfNeeded(uid);
    storeData.catalogSeeded = true;
  }

  return {
    user: toAuthUser(uid, userData),
    store: toStoreInfo(storeData),
    settings: toAppSettings(storeData),
  };
}

export async function signInWithGoogleAccount(): Promise<{
  user: AuthUser;
  store: StoreInfo;
  token: string;
}> {
  const result = await signInWithPopup(auth, googleProvider);
  const synced = await syncAuthenticatedUser(result.user);
  const token = await result.user.getIdToken();
  return {
    user: synced.user,
    store: synced.store,
    token,
  };
}

export async function signOutFirebase(): Promise<void> {
  cachedRole = 'owner';
  await signOut(auth);
}

// ============================================================================
// INTERNAL DATA FETCHERS (BOUNDED QUERIES WITH ownerId FILTER)
// ============================================================================
interface RawProductDoc {
  docId: string;
  ownerId: string;
  numericId: number;
  productCode: string;
  barcode: string;
  name: string;
  category: string;
  unitOfMeasurement: string;
  minStockLevel: number;
  description: string;
  sellingPrice: number;
  hasSellingPrice: boolean;
  imageUrl: string;
  createdAt: unknown;
  updatedAt: unknown;
}

interface RawBatchDoc {
  docId: string;
  ownerId: string;
  numericId: number;
  productId: string;
  productNumericId: number;
  batchNumber: string;
  quantityReceived: number;
  currentQuantity: number;
  hasExpiry: boolean;
  expiryMonth: number;
  expiryYear: number;
  createdAt: unknown;
  updatedAt: unknown;
}

async function fetchRawProducts(uid: string): Promise<RawProductDoc[]> {
  const path = `stores/${uid}/products`;
  try {
    const q = query(
      collection(db, 'stores', uid, 'products'),
      where('ownerId', '==', uid),
      limit(250)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ docId: d.id, ...(d.data() as any) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

async function fetchRawBatches(uid: string): Promise<RawBatchDoc[]> {
  const path = `stores/${uid}/batches`;
  try {
    const q = query(
      collection(db, 'stores', uid, 'batches'),
      where('ownerId', '==', uid),
      limit(500)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ docId: d.id, ...(d.data() as any) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

function hydrateBatch(raw: RawBatchDoc, refDate: Date): ProductBatch {
  const calc = calculateBatchExpiry(
    Boolean(raw.hasExpiry),
    raw.hasExpiry ? raw.expiryMonth : null,
    raw.hasExpiry ? raw.expiryYear : null,
    refDate
  );
  return {
    id: raw.numericId,
    batch_number: raw.batchNumber,
    product_id: raw.productNumericId,
    quantity_received: raw.quantityReceived,
    current_quantity: raw.currentQuantity,
    expiry_month: raw.hasExpiry ? raw.expiryMonth : null,
    expiry_year: raw.hasExpiry ? raw.expiryYear : null,
    has_expiry: raw.hasExpiry ? 1 : 0,
    created_at: toIsoString(raw.createdAt),
    updated_at: toIsoString(raw.updatedAt),
    expiry_status: calc.status,
    expiry_label: calc.label,
    days_left: calc.daysLeft,
    diff_months: calc.diffMonths,
    formatted_expiry: formatExpiry(
      Boolean(raw.hasExpiry),
      raw.hasExpiry ? raw.expiryMonth : null,
      raw.hasExpiry ? raw.expiryYear : null
    ),
  };
}

function sortBatchesFefo(batches: ProductBatch[]): ProductBatch[] {
  return [...batches].sort((a, b) => {
    if (a.has_expiry && !b.has_expiry) return -1;
    if (!a.has_expiry && b.has_expiry) return 1;
    if (a.has_expiry && b.has_expiry) {
      const aYear = a.expiry_year || 9999;
      const bYear = b.expiry_year || 9999;
      if (aYear !== bYear) return aYear - bYear;
      const aMonth = a.expiry_month || 12;
      const bMonth = b.expiry_month || 12;
      if (aMonth !== bMonth) return aMonth - bMonth;
    }
    return a.id - b.id;
  });
}

function hydrateProduct(
  raw: RawProductDoc,
  productBatches: ProductBatch[]
): ProductDetail {
  const sortedBatches = sortBatchesFefo(productBatches);
  const activeBatches = sortedBatches.filter((b) => b.current_quantity > 0);

  let totalQty = 0;
  let saleableStock = 0;
  let hasExpired = false;

  const statusPriority: Record<Product['expiry_status'], number> = {
    expired: 0,
    expiring_this_month: 1,
    expiring_1_month: 2,
    expiring_2_months: 3,
    expiring_3_months: 4,
    good: 5,
    no_expiry: 6,
  };

  let worstStatus: Product['expiry_status'] = 'no_expiry';
  let nextExpiry = 'No Expiry';
  let nextExpiryDaysLeft = 9999;

  for (const b of activeBatches) {
    totalQty += b.current_quantity;
    if (b.expiry_status === 'expired') {
      hasExpired = true;
    } else {
      saleableStock += b.current_quantity;
    }
    if (statusPriority[b.expiry_status] < statusPriority[worstStatus]) {
      worstStatus = b.expiry_status;
    }
    if (b.has_expiry && b.days_left < nextExpiryDaysLeft) {
      nextExpiryDaysLeft = b.days_left;
      nextExpiry = b.formatted_expiry;
    }
  }

  if (activeBatches.length === 0) {
    worstStatus = 'no_expiry';
    nextExpiry = '—';
    nextExpiryDaysLeft = 9999;
  }

  return {
    id: raw.numericId,
    product_code: raw.productCode,
    barcode: raw.barcode || null,
    name: raw.name,
    category: raw.category,
    unit_of_measurement: raw.unitOfMeasurement,
    min_stock_level: raw.minStockLevel,
    description: raw.description || null,
    selling_price: raw.hasSellingPrice ? raw.sellingPrice : null,
    image_url: raw.imageUrl || null,
    total_quantity: totalQty,
    saleable_stock: saleableStock,
    batches_count: activeBatches.length,
    expiry_status: worstStatus,
    next_expiry: nextExpiry,
    next_expiry_days_left: nextExpiryDaysLeft,
    has_expired_batches: hasExpired,
    created_at: toIsoString(raw.createdAt),
    updated_at: toIsoString(raw.updatedAt),
    batches: sortedBatches,
  };
}

// ============================================================================
// EXPIRY-ONLY NOTIFICATION SYNCHRONIZATION
// ============================================================================
async function syncExpiryNotifications(
  uid: string,
  rawProducts?: RawProductDoc[],
  rawBatches?: RawBatchDoc[]
): Promise<void> {
  const products = rawProducts || (await fetchRawProducts(uid));
  const batches = rawBatches || (await fetchRawBatches(uid));
  const productMap = new Map<number, RawProductDoc>();
  for (const p of products) productMap.set(p.numericId, p);

  const notifPath = `stores/${uid}/notifications`;
  let existingNotifs: Array<{ docId: string; data: Record<string, any> }> = [];
  try {
    const q = query(
      collection(db, 'stores', uid, 'notifications'),
      where('ownerId', '==', uid),
      limit(200)
    );
    const snap = await getDocs(q);
    existingNotifs = snap.docs.map((d) => ({ docId: d.id, data: d.data() }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, notifPath);
  }

  const existingByDedupe = new Map<string, { docId: string; data: Record<string, any> }>();
  for (const n of existingNotifs) {
    if (typeof n.data.dedupeKey === 'string') {
      existingByDedupe.set(n.data.dedupeKey, n);
    }
  }

  const now = new Date();
  const activeDedupeKeys = new Set<string>();
  const batchWrite = writeBatch(db);
  let hasMutations = false;

  for (const b of batches) {
    if (b.currentQuantity <= 0 || !b.hasExpiry) continue;
    const prod = productMap.get(b.productNumericId);
    if (!prod) continue;

    const calc = calculateBatchExpiry(true, b.expiryMonth, b.expiryYear, now);
    const expiryFormatted = formatExpiry(true, b.expiryMonth, b.expiryYear);

    let type: AppNotification['type'] | null = null;
    let title = '';
    let message = '';
    let priority: 'High' | 'Medium' | 'Low' = 'Medium';
    let suffix = '';

    if (calc.status === 'expired') {
      type = 'expired';
      title = 'Product Batch Expired';
      message = `${prod.name} (Batch ${b.batchNumber}) expired in ${expiryFormatted}. Removal required.`;
      priority = 'High';
      suffix = 'expired';
    } else if (calc.status === 'expiring_this_month') {
      type = 'expiry_this_month';
      title = 'Product Expiring This Month';
      message = `${prod.name} (Batch ${b.batchNumber}) expires this month (${expiryFormatted}).`;
      priority = 'High';
      suffix = 'expiring_this_month';
    } else if (calc.status === 'expiring_1_month') {
      type = 'expiry_1_month';
      title = 'Final Expiry Warning (1 Month)';
      message = `${prod.name} (Batch ${b.batchNumber}) will expire in 1 month (${expiryFormatted}).`;
      priority = 'High';
      suffix = 'expiry_1m';
    } else if (calc.status === 'expiring_2_months') {
      type = 'expiry_2_months';
      title = 'Expiry Alert (2 Months)';
      message = `${prod.name} (Batch ${b.batchNumber}) will expire in 2 months (${expiryFormatted}).`;
      priority = 'Medium';
      suffix = 'expiry_2m';
    } else if (calc.status === 'expiring_3_months') {
      type = 'expiry_3_months';
      title = 'Expiry Warning (3 Months)';
      message = `${prod.name} (Batch ${b.batchNumber}) will expire in 3 months (${expiryFormatted}).`;
      priority = 'Medium';
      suffix = 'expiry_3m';
    }

    if (!type) continue;

    const dedupeKey = `batch_${b.numericId}_${suffix}`;
    activeDedupeKeys.add(dedupeKey);
    const existing = existingByDedupe.get(dedupeKey);

    if (!existing) {
      const numericId = generateNumericId();
      const docRef = doc(db, 'stores', uid, 'notifications', String(numericId));
      batchWrite.set(docRef, {
        ownerId: uid,
        numericId,
        type,
        title: clampString(title, 160),
        message: clampString(message, 500),
        productNumericId: prod.numericId,
        batchNumericId: b.numericId,
        batchNumber: clampString(b.batchNumber, 64),
        productName: clampString(prod.name, 160),
        productCode: clampString(prod.productCode, 32),
        expiryMonth: b.expiryMonth,
        expiryYear: b.expiryYear,
        affectedQuantity: b.currentQuantity,
        priority,
        isRead: false,
        dedupeKey: clampString(dedupeKey, 120),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      hasMutations = true;
    } else if (existing.data.affectedQuantity !== b.currentQuantity) {
      batchWrite.update(doc(db, 'stores', uid, 'notifications', existing.docId), {
        affectedQuantity: b.currentQuantity,
        updatedAt: serverTimestamp(),
      });
      hasMutations = true;
    }
  }

  // Remove stale notifications for depleted or deleted batches
  for (const n of existingNotifs) {
    if (!activeDedupeKeys.has(n.data.dedupeKey)) {
      batchWrite.delete(doc(db, 'stores', uid, 'notifications', n.docId));
      hasMutations = true;
    }
  }

  if (hasMutations) {
    try {
      await batchWrite.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, notifPath);
    }
  }
}

// ============================================================================
// PUBLIC FIRESTORE API
// ============================================================================
export const firestoreApi = {
  // Users / Accounts Management
  getUsers: async (): Promise<{ users: Array<AuthUser & { created_at?: string }> }> => {
    const current = requireCurrentUser();
    const isAdmin = cachedRole === 'admin' || isBootstrappedAdmin(current);

    if (isAdmin) {
      try {
        const snap = await getDocs(query(collection(db, 'users'), limit(100)));
        const users = snap.docs
          .map((d) => toAuthUser(d.id, d.data()))
          .sort((a, b) => (a.email || '').localeCompare(b.email || ''));
        return { users };
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, 'users');
      }
    } else {
      try {
        const snap = await getDoc(doc(db, 'users', current.uid));
        if (!snap.exists()) return { users: [] };
        return { users: [toAuthUser(snap.id, snap.data())] };
      } catch (err) {
        handleFirestoreError(err, OperationType.GET, `users/${current.uid}`);
      }
    }
  },

  deleteUser: async (
    userId: number
  ): Promise<{
    success: boolean;
    deletedUserId: number;
    selfDeleted: boolean;
    remainingUsers: number;
    message: string;
  }> => {
    const current = requireCurrentUser();
    const targetUid = numericIdToUidMap.get(userId) || (hashUidToNumericId(current.uid) === userId ? current.uid : null);
    if (!targetUid) {
      throw new Error('Selected account could not be found.');
    }

    const selfDeleted = targetUid === current.uid;

    try {
      await deleteDoc(doc(db, 'users', targetUid));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `users/${targetUid}`);
    }

    if (selfDeleted) {
      await signOutFirebase();
      return {
        success: true,
        deletedUserId: userId,
        selfDeleted: true,
        remainingUsers: 0,
        message: 'Account profile deleted and signed out. You can sign in with another Google account anytime.',
      };
    }

    return {
      success: true,
      deletedUserId: userId,
      selfDeleted: false,
      remainingUsers: 1,
      message: 'Account profile deleted successfully.',
    };
  },

  // Store & Settings
  getStore: async (): Promise<StoreInfo> => {
    const user = requireCurrentUser();
    try {
      const snap = await getDoc(doc(db, 'stores', user.uid));
      if (!snap.exists()) {
        const synced = await syncAuthenticatedUser(user);
        return synced.store;
      }
      return toStoreInfo(snap.data());
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, `stores/${user.uid}`);
    }
  },

  updateStore: async (data: StoreInfo): Promise<{ success: boolean; message: string }> => {
    const user = requireCurrentUser();
    const storeName = clampString(data.store_name, 120);
    const ownerName = clampString(data.owner_name || '', 120);
    const phone = clampString(data.phone || '', 32);
    const location = clampString(data.location || '', 200);
    const tinNumber = clampString(data.tin_number || '', 64);

    try {
      await updateDoc(doc(db, 'stores', user.uid), {
        storeName,
        ownerName,
        phone,
        location,
        tinNumber,
        updatedAt: serverTimestamp(),
      });
      // Keep user profile storeName & phone synced
      await updateDoc(doc(db, 'users', user.uid), {
        storeName,
        phone,
        updatedAt: serverTimestamp(),
      }).catch(() => {});
      return { success: true, message: 'Store profile updated successfully.' };
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `stores/${user.uid}`);
    }
  },

  getSettings: async (): Promise<AppSettings> => {
    const user = requireCurrentUser();
    try {
      const snap = await getDoc(doc(db, 'stores', user.uid));
      if (!snap.exists()) {
        const synced = await syncAuthenticatedUser(user);
        return synced.settings;
      }
      return toAppSettings(snap.data());
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, `stores/${user.uid}`);
    }
  },

  updateSettings: async (settings: Partial<AppSettings>): Promise<{ success: boolean; message: string }> => {
    const user = requireCurrentUser();
    const updates: Record<string, any> = { updatedAt: serverTimestamp() };

    if (settings.app_name !== undefined) {
      updates.appName = clampString(settings.app_name || 'Stock Management', 80) || 'Stock Management';
    }
    if (settings.store_name !== undefined) {
      updates.storeName = clampString(settings.store_name, 120);
    }
    if (settings.currency !== undefined) {
      updates.currency = clampString(settings.currency || 'TZS', 10) || 'TZS';
    }
    if (
      settings.date_format === 'DD MMM YYYY' ||
      settings.date_format === 'YYYY-MM-DD' ||
      settings.date_format === 'MM/DD/YYYY'
    ) {
      updates.dateFormat = settings.date_format;
    }
    if (settings.default_min_stock !== undefined) {
      updates.defaultMinStock = clampInt(settings.default_min_stock, 1, 100000, 10);
    }
    if (settings.product_categories !== undefined) {
      updates.productCategories = clampArray(settings.product_categories, 30, 80);
    }
    if (settings.asset_categories !== undefined) {
      updates.assetCategories = clampArray(settings.asset_categories, 30, 80);
    }
    if (settings.units_of_measurement !== undefined) {
      updates.unitsOfMeasurement = clampArray(settings.units_of_measurement, 30, 40);
    }
    if (settings.storage_locations !== undefined) {
      updates.storageLocations = clampArray(settings.storage_locations, 30, 120);
    }

    try {
      await updateDoc(doc(db, 'stores', user.uid), updates);
      return { success: true, message: 'Settings saved successfully.' };
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `stores/${user.uid}`);
    }
  },

  // Reset Stock & Assets to Zero (keeps registered accounts & product catalog intact)
  clearAllData: async (): Promise<{ success: boolean; message: string }> => {
    const user = requireCurrentUser();
    const uid = user.uid;

    const deleteCollectionDocs = async (colName: 'batches' | 'assets' | 'notifications') => {
      const path = `stores/${uid}/${colName}`;
      try {
        const snap = await getDocs(
          query(collection(db, 'stores', uid, colName), where('ownerId', '==', uid), limit(450))
        );
        if (snap.empty) return;
        const batch = writeBatch(db);
        snap.docs.forEach((d) => batch.delete(d.ref));
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, path);
      }
    };

    await deleteCollectionDocs('batches');
    await deleteCollectionDocs('assets');
    await deleteCollectionDocs('notifications');

    return {
      success: true,
      message: 'Stock quantities, office assets, and alerts have been reset to zero. Your account and product catalog remain intact.',
    };
  },

  // Products
  getProducts: async (params?: {
    search?: string;
    category?: string;
    expiryStatus?: string;
    sortBy?: string;
    sortOrder?: 'asc' | 'desc';
  }): Promise<Product[]> => {
    const user = requireCurrentUser();
    const uid = user.uid;
    const [rawProducts, rawBatches] = await Promise.all([
      fetchRawProducts(uid),
      fetchRawBatches(uid),
    ]);

    const refDate = new Date();
    const batchesByProduct = new Map<number, ProductBatch[]>();
    for (const rb of rawBatches) {
      const b = hydrateBatch(rb, refDate);
      const list = batchesByProduct.get(rb.productNumericId) || [];
      list.push(b);
      batchesByProduct.set(rb.productNumericId, list);
    }

    let list: Product[] = rawProducts.map((rp) => {
      const hydrated = hydrateProduct(rp, batchesByProduct.get(rp.numericId) || []);
      const { batches: _b, ...productOnly } = hydrated;
      return productOnly;
    });

    if (params?.search) {
      const q = params.search.trim().toLowerCase();
      list = list.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.product_code.toLowerCase().includes(q) ||
          (p.barcode && p.barcode.toLowerCase().includes(q)) ||
          p.category.toLowerCase().includes(q)
      );
    }
    if (params?.category && params.category !== 'all') {
      list = list.filter((p) => p.category === params.category);
    }
    if (params?.expiryStatus && params.expiryStatus !== 'all') {
      list = list.filter((p) => p.expiry_status === params.expiryStatus);
    }

    // Default A-Z alphabetical sorting
    const order = params?.sortOrder === 'desc' ? -1 : 1;
    list.sort((a, b) => {
      if (params?.sortBy === 'stock') {
        return (a.total_quantity - b.total_quantity) * order;
      }
      return a.name.localeCompare(b.name, undefined, { sensitivity: 'base', numeric: true }) * order;
    });

    return list;
  },

  getProduct: async (id: number): Promise<ProductDetail> => {
    const user = requireCurrentUser();
    const uid = user.uid;
    const prodRef = doc(db, 'stores', uid, 'products', String(id));
    let rawProd: RawProductDoc | null = null;
    try {
      const snap = await getDoc(prodRef);
      if (snap.exists()) {
        rawProd = { docId: snap.id, ...(snap.data() as any) };
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, `stores/${uid}/products/${id}`);
    }

    if (!rawProd) {
      throw new Error('Product not found.');
    }

    let rawBatches: RawBatchDoc[] = [];
    try {
      const q = query(
        collection(db, 'stores', uid, 'batches'),
        where('ownerId', '==', uid),
        where('productNumericId', '==', id),
        limit(100)
      );
      const snap = await getDocs(q);
      rawBatches = snap.docs.map((d) => ({ docId: d.id, ...(d.data() as any) }));
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, `stores/${uid}/batches`);
    }

    const refDate = new Date();
    const hydratedBatches = rawBatches.map((rb) => hydrateBatch(rb, refDate));
    return hydrateProduct(rawProd, hydratedBatches);
  },

  lookupProductByCode: async (
    code: string
  ): Promise<{
    found: boolean;
    code: string;
    matchedBy?: 'barcode' | 'product_code' | 'batch_number' | null;
    matchedBatchNumber?: string | null;
    product: ProductDetail | null;
  }> => {
    const user = requireCurrentUser();
    const uid = user.uid;
    const clean = code.trim();
    if (!clean) {
      return { found: false, code: '', matchedBy: null, matchedBatchNumber: null, product: null };
    }
    const lower = clean.toLowerCase();

    const [rawProducts, rawBatches] = await Promise.all([
      fetchRawProducts(uid),
      fetchRawBatches(uid),
    ]);

    let matchedProd: RawProductDoc | undefined;
    let matchedBy: 'barcode' | 'product_code' | 'batch_number' | null = null;
    let matchedBatchNumber: string | null = null;

    // 1. Exact barcode match
    matchedProd = rawProducts.find((p) => p.barcode && p.barcode.toLowerCase() === lower);
    if (matchedProd) {
      matchedBy = 'barcode';
    }

    // 2. Exact product code match
    if (!matchedProd) {
      matchedProd = rawProducts.find((p) => p.productCode.toLowerCase() === lower);
      if (matchedProd) matchedBy = 'product_code';
    }

    // 3. Exact batch number match
    if (!matchedProd) {
      const matchedBatch = rawBatches.find((b) => b.batchNumber.toLowerCase() === lower);
      if (matchedBatch) {
        matchedProd = rawProducts.find((p) => p.numericId === matchedBatch.productNumericId);
        if (matchedProd) {
          matchedBy = 'batch_number';
          matchedBatchNumber = matchedBatch.batchNumber;
        }
      }
    }

    if (!matchedProd) {
      return { found: false, code: clean, matchedBy: null, matchedBatchNumber: null, product: null };
    }

    const refDate = new Date();
    const prodBatches = rawBatches
      .filter((b) => b.productNumericId === matchedProd!.numericId)
      .map((rb) => hydrateBatch(rb, refDate));

    return {
      found: true,
      code: clean,
      matchedBy,
      matchedBatchNumber,
      product: hydrateProduct(matchedProd, prodBatches),
    };
  },

  updateProductBarcode: async (
    productId: number,
    barcode: string | null
  ): Promise<{ success: boolean; productId: number; barcode: string | null; message: string }> => {
    const user = requireCurrentUser();
    const uid = user.uid;
    const clean = barcode ? clampString(barcode, 64) : '';

    if (clean) {
      const allProducts = await fetchRawProducts(uid);
      const conflict = allProducts.find(
        (p) => p.numericId !== productId && p.barcode && p.barcode.toLowerCase() === clean.toLowerCase()
      );
      if (conflict) {
        throw new Error(`Barcode "${clean}" is already linked to "${conflict.name}".`);
      }
    }

    try {
      await updateDoc(doc(db, 'stores', uid, 'products', String(productId)), {
        barcode: clean,
        updatedAt: serverTimestamp(),
      });
      return {
        success: true,
        productId,
        barcode: clean || null,
        message: clean ? `Barcode ${clean} linked to product.` : 'Barcode unlinked from product.',
      };
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `stores/${uid}/products/${productId}`);
    }
  },

  createProduct: async (
    data: any
  ): Promise<{ success: boolean; id: number; product_code: string; generatedBatch?: any; message: string }> => {
    const user = requireCurrentUser();
    const uid = user.uid;

    const name = clampString(data.name, 160);
    if (!name) throw new Error('Product name is required.');

    const existingProducts = await fetchRawProducts(uid);
    const usedCodes = new Set(existingProducts.map((p) => p.productCode));
    const cleanBarcode = data.barcode ? clampString(data.barcode, 64) : '';

    if (cleanBarcode) {
      const dup = existingProducts.find((p) => p.barcode && p.barcode.toLowerCase() === cleanBarcode.toLowerCase());
      if (dup) {
        throw new Error(`Barcode "${cleanBarcode}" is already assigned to "${dup.name}".`);
      }
    }

    const numericId = generateNumericId();
    const productCode = generateProductCode(usedCodes);
    const prodDocId = String(numericId);

    const parsedPrice =
      data.selling_price !== undefined && data.selling_price !== null && data.selling_price !== ''
        ? Math.max(0, Number(data.selling_price) || 0)
        : 0;
    const hasSellingPrice =
      data.selling_price !== undefined && data.selling_price !== null && data.selling_price !== '';

    const initialQty = clampInt(data.initial_quantity || 0, 0, 10000000, 0);
    const hasExpiry = Boolean(data.has_expiry && data.expiry_month && data.expiry_year);
    const expiryMonth = hasExpiry ? clampInt(data.expiry_month, 1, 12, 1) : 0;
    const expiryYear = hasExpiry ? clampInt(data.expiry_year, 2000, 2200, new Date().getFullYear()) : 0;

    const batchWrite = writeBatch(db);
    const prodRef = doc(db, 'stores', uid, 'products', prodDocId);
    batchWrite.set(prodRef, {
      ownerId: uid,
      numericId,
      productCode,
      barcode: cleanBarcode,
      name,
      category: clampString(data.category || 'Personal Care', 80) || 'Personal Care',
      unitOfMeasurement: clampString(data.unit_of_measurement || 'Unit', 40) || 'Unit',
      minStockLevel: clampInt(data.min_stock_level ?? 10, 0, 1000000, 10),
      description: clampString(data.description || '', 1000),
      sellingPrice: parsedPrice,
      hasSellingPrice,
      imageUrl: clampString(data.image_url || '', 500),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    let generatedBatch: any = undefined;
    if (initialQty > 0) {
      const batchNumericId = generateNumericId() + 1;
      const batchNumber = generateBatchNumber();
      const batchRef = doc(db, 'stores', uid, 'batches', String(batchNumericId));
      batchWrite.set(batchRef, {
        ownerId: uid,
        numericId: batchNumericId,
        productId: prodDocId,
        productNumericId: numericId,
        batchNumber,
        quantityReceived: initialQty,
        currentQuantity: initialQty,
        hasExpiry,
        expiryMonth,
        expiryYear,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      generatedBatch = { id: batchNumericId, batch_number: batchNumber };
    }

    try {
      await batchWrite.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `stores/${uid}/products/${prodDocId}`);
    }

    if (initialQty > 0 && hasExpiry) {
      await syncExpiryNotifications(uid);
    }

    return {
      success: true,
      id: numericId,
      product_code: productCode,
      generatedBatch,
      message: `Product "${name}" added successfully.`,
    };
  },

  updateProduct: async (id: number, data: any): Promise<{ success: boolean; message: string }> => {
    const user = requireCurrentUser();
    const uid = user.uid;

    const cleanBarcode = data.barcode ? clampString(data.barcode, 64) : '';
    if (cleanBarcode) {
      const existingProducts = await fetchRawProducts(uid);
      const dup = existingProducts.find(
        (p) => p.numericId !== id && p.barcode && p.barcode.toLowerCase() === cleanBarcode.toLowerCase()
      );
      if (dup) {
        throw new Error(`Barcode "${cleanBarcode}" is already assigned to "${dup.name}".`);
      }
    }

    const hasSellingPrice =
      data.selling_price !== undefined && data.selling_price !== null && data.selling_price !== '';
    const parsedPrice = hasSellingPrice ? Math.max(0, Number(data.selling_price) || 0) : 0;

    try {
      await updateDoc(doc(db, 'stores', uid, 'products', String(id)), {
        name: clampString(data.name, 160),
        category: clampString(data.category || 'Personal Care', 80) || 'Personal Care',
        unitOfMeasurement: clampString(data.unit_of_measurement || 'Unit', 40) || 'Unit',
        minStockLevel: clampInt(data.min_stock_level ?? 10, 0, 1000000, 10),
        description: clampString(data.description || '', 1000),
        sellingPrice: parsedPrice,
        hasSellingPrice,
        barcode: cleanBarcode,
        imageUrl: clampString(data.image_url || '', 500),
        updatedAt: serverTimestamp(),
      });
      return { success: true, message: 'Product details updated successfully.' };
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `stores/${uid}/products/${id}`);
    }
  },

  deleteProduct: async (id: number): Promise<{ success: boolean; message: string }> => {
    const user = requireCurrentUser();
    const uid = user.uid;
    const prodRef = doc(db, 'stores', uid, 'products', String(id));

    const [batchSnap, notifSnap] = await Promise.all([
      getDocs(
        query(
          collection(db, 'stores', uid, 'batches'),
          where('ownerId', '==', uid),
          where('productNumericId', '==', id),
          limit(200)
        )
      ),
      getDocs(
        query(
          collection(db, 'stores', uid, 'notifications'),
          where('ownerId', '==', uid),
          where('productNumericId', '==', id),
          limit(200)
        )
      ),
    ]);

    const batchWrite = writeBatch(db);
    batchWrite.delete(prodRef);
    batchSnap.docs.forEach((d) => batchWrite.delete(d.ref));
    notifSnap.docs.forEach((d) => batchWrite.delete(d.ref));

    try {
      await batchWrite.commit();
      return { success: true, message: 'Product and associated stock batches deleted.' };
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `stores/${uid}/products/${id}`);
    }
  },

  quickAdjustStock: async (
    productId: number,
    delta: number
  ): Promise<{ success: boolean; newTotal: number; newProductCode?: string; unchanged?: boolean; message: string }> => {
    const cleanDelta = Math.trunc(Number(delta));
    if (!Number.isFinite(cleanDelta) || cleanDelta === 0) {
      const detail = await firestoreApi.getProduct(productId);
      return { success: true, newTotal: detail.total_quantity, unchanged: true, message: 'Stock unchanged.' };
    }
    const detail = await firestoreApi.getProduct(productId);
    const targetTotal = Math.max(0, detail.total_quantity + cleanDelta);
    return firestoreApi.setExactStock(productId, targetTotal);
  },

  setExactStock: async (
    productId: number,
    targetTotal: number
  ): Promise<{ success: boolean; newTotal: number; newProductCode?: string; unchanged?: boolean; message: string }> => {
    const user = requireCurrentUser();
    const uid = user.uid;
    const target = clampInt(targetTotal, 0, 10000000, 0);

    const detail = await firestoreApi.getProduct(productId);
    const currentTotal = detail.total_quantity;
    const diff = target - currentTotal;

    if (diff === 0) {
      return { success: true, newTotal: currentTotal, unchanged: true, message: 'Stock unchanged.' };
    }

    const newProductCode = generateProductCode(undefined, detail.product_code);
    const batchWrite = writeBatch(db);
    const prodRef = doc(db, 'stores', uid, 'products', String(productId));

    batchWrite.update(prodRef, {
      productCode: newProductCode,
      updatedAt: serverTimestamp(),
    });

    if (diff > 0) {
      // Add new stock batch for the increase
      const batchNumericId = generateNumericId();
      const batchNumber = generateBatchNumber();
      batchWrite.set(doc(db, 'stores', uid, 'batches', String(batchNumericId)), {
        ownerId: uid,
        numericId: batchNumericId,
        productId: String(productId),
        productNumericId: productId,
        batchNumber,
        quantityReceived: diff,
        currentQuantity: diff,
        hasExpiry: false,
        expiryMonth: 0,
        expiryYear: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      // FEFO deduction across active batches
      let toDeduct = Math.abs(diff);
      const activeBatches = detail.batches.filter((b) => b.current_quantity > 0);
      for (const b of activeBatches) {
        if (toDeduct <= 0) break;
        const deduct = Math.min(b.current_quantity, toDeduct);
        const remaining = b.current_quantity - deduct;
        batchWrite.update(doc(db, 'stores', uid, 'batches', String(b.id)), {
          currentQuantity: remaining,
          updatedAt: serverTimestamp(),
        });
        toDeduct -= deduct;
      }
    }

    try {
      await batchWrite.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `stores/${uid}/products/${productId}`);
    }

    await syncExpiryNotifications(uid);

    return {
      success: true,
      newTotal: target,
      newProductCode,
      message: `Stock updated to ${target} units. Product code rotated to ${newProductCode}.`,
    };
  },

  addStockBatch: async (
    productId: number,
    data: {
      quantity_received: number;
      has_expiry: number;
      expiry_month?: number | null;
      expiry_year?: number | null;
    }
  ): Promise<{ success: boolean; batch_number: string; newProductCode?: string; message: string }> => {
    const user = requireCurrentUser();
    const uid = user.uid;

    const qty = clampInt(data.quantity_received, 1, 10000000, 1);
    const hasExpiry = Boolean(data.has_expiry && data.expiry_month && data.expiry_year);
    const expiryMonth = hasExpiry ? clampInt(data.expiry_month, 1, 12, 1) : 0;
    const expiryYear = hasExpiry ? clampInt(data.expiry_year, 2000, 2200, new Date().getFullYear()) : 0;

    const detail = await firestoreApi.getProduct(productId);
    const newProductCode = generateProductCode(undefined, detail.product_code);
    const batchNumericId = generateNumericId();
    const batchNumber = generateBatchNumber();

    const batchWrite = writeBatch(db);
    batchWrite.set(doc(db, 'stores', uid, 'batches', String(batchNumericId)), {
      ownerId: uid,
      numericId: batchNumericId,
      productId: String(productId),
      productNumericId: productId,
      batchNumber,
      quantityReceived: qty,
      currentQuantity: qty,
      hasExpiry,
      expiryMonth,
      expiryYear,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batchWrite.update(doc(db, 'stores', uid, 'products', String(productId)), {
      productCode: newProductCode,
      updatedAt: serverTimestamp(),
    });

    try {
      await batchWrite.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `stores/${uid}/batches/${batchNumericId}`);
    }

    if (hasExpiry) {
      await syncExpiryNotifications(uid);
    }

    return {
      success: true,
      batch_number: batchNumber,
      newProductCode,
      message: `Added batch ${batchNumber} (${qty} units). Product code rotated to ${newProductCode}.`,
    };
  },

  reduceStock: async (
    productId: number,
    quantity: number
  ): Promise<{ success: boolean; newProductCode?: string; message: string }> => {
    const user = requireCurrentUser();
    const uid = user.uid;
    const qtyToReduce = clampInt(quantity, 1, 10000000, 0);
    if (qtyToReduce <= 0) throw new Error('Quantity to reduce must be greater than zero.');

    const detail = await firestoreApi.getProduct(productId);
    const saleableBatches = detail.batches.filter(
      (b) => b.current_quantity > 0 && b.expiry_status !== 'expired'
    );
    const available = saleableBatches.reduce((sum, b) => sum + b.current_quantity, 0);

    if (qtyToReduce > available) {
      throw new Error(`Insufficient non-expired stock. Only ${available} saleable units available.`);
    }

    const newProductCode = generateProductCode(undefined, detail.product_code);
    const batchWrite = writeBatch(db);
    batchWrite.update(doc(db, 'stores', uid, 'products', String(productId)), {
      productCode: newProductCode,
      updatedAt: serverTimestamp(),
    });

    let remaining = qtyToReduce;
    for (const b of saleableBatches) {
      if (remaining <= 0) break;
      const take = Math.min(b.current_quantity, remaining);
      batchWrite.update(doc(db, 'stores', uid, 'batches', String(b.id)), {
        currentQuantity: b.current_quantity - take,
        updatedAt: serverTimestamp(),
      });
      remaining -= take;
    }

    try {
      await batchWrite.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `stores/${uid}/batches`);
    }

    await syncExpiryNotifications(uid);

    return {
      success: true,
      newProductCode,
      message: `Dispensed ${qtyToReduce} unit(s) via FEFO. Product code rotated to ${newProductCode}.`,
    };
  },

  // Office Assets
  getAssets: async (params?: {
    search?: string;
    category?: string;
    condition?: string;
    status?: string;
    location?: string;
  }): Promise<Asset[]> => {
    const user = requireCurrentUser();
    const uid = user.uid;
    const path = `stores/${uid}/assets`;
    let list: Asset[] = [];
    try {
      const q = query(
        collection(db, 'stores', uid, 'assets'),
        where('ownerId', '==', uid),
        limit(200)
      );
      const snap = await getDocs(q);
      list = snap.docs.map((d) => {
        const data = d.data() as any;
        return {
          id: data.numericId,
          name: data.name,
          category: data.category,
          quantity: data.quantity,
          condition: data.condition,
          status: data.status,
          description: data.description || null,
          manufacturer: data.manufacturer || null,
          model: data.model || null,
          serial_number: data.serialNumber || null,
          assigned_location: data.assignedLocation || null,
          assigned_department: data.assignedDepartment || null,
          notes: data.notes || null,
          image_url: data.imageUrl || null,
          created_at: toIsoString(data.createdAt),
          updated_at: toIsoString(data.updatedAt),
        };
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, path);
    }

    if (params?.search) {
      const q = params.search.trim().toLowerCase();
      list = list.filter(
        (a) =>
          a.name.toLowerCase().includes(q) ||
          a.category.toLowerCase().includes(q) ||
          (a.serial_number && a.serial_number.toLowerCase().includes(q)) ||
          (a.assigned_location && a.assigned_location.toLowerCase().includes(q))
      );
    }
    if (params?.category && params.category !== 'all') {
      list = list.filter((a) => a.category === params.category);
    }
    if (params?.condition && params.condition !== 'all') {
      list = list.filter((a) => a.condition === params.condition);
    }
    if (params?.status && params.status !== 'all') {
      list = list.filter((a) => a.status === params.status);
    }
    if (params?.location && params.location !== 'all') {
      list = list.filter((a) => a.assigned_location === params.location);
    }

    return list.sort((a, b) => a.name.localeCompare(b.name));
  },

  createAsset: async (data: any): Promise<{ success: boolean; id: number; message: string }> => {
    const user = requireCurrentUser();
    const uid = user.uid;
    const name = clampString(data.name, 160);
    if (!name) throw new Error('Asset name is required.');

    const numericId = generateNumericId();
    const validConditions = ['Good', 'Fair', 'Damaged', 'Unusable'];
    const validStatuses = ['Available', 'In Use', 'Under Review', 'Retired'];

    try {
      await setDoc(doc(db, 'stores', uid, 'assets', String(numericId)), {
        ownerId: uid,
        numericId,
        name,
        category: clampString(data.category || 'Office Furniture', 80) || 'Office Furniture',
        quantity: clampInt(data.quantity ?? 1, 0, 1000000, 1),
        condition: validConditions.includes(data.condition) ? data.condition : 'Good',
        status: validStatuses.includes(data.status) ? data.status : 'Available',
        description: clampString(data.description || '', 1000),
        manufacturer: clampString(data.manufacturer || '', 120),
        model: clampString(data.model || '', 120),
        serialNumber: clampString(data.serial_number || '', 120),
        assignedLocation: clampString(data.assigned_location || '', 160),
        assignedDepartment: clampString(data.assigned_department || '', 120),
        notes: clampString(data.notes || '', 1000),
        imageUrl: clampString(data.image_url || '', 500),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return { success: true, id: numericId, message: 'Asset registered successfully.' };
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `stores/${uid}/assets/${numericId}`);
    }
  },

  updateAsset: async (id: number, data: any): Promise<{ success: boolean; message: string }> => {
    const user = requireCurrentUser();
    const uid = user.uid;
    const validConditions = ['Good', 'Fair', 'Damaged', 'Unusable'];
    const validStatuses = ['Available', 'In Use', 'Under Review', 'Retired'];

    try {
      await updateDoc(doc(db, 'stores', uid, 'assets', String(id)), {
        name: clampString(data.name, 160),
        category: clampString(data.category || 'Office Furniture', 80) || 'Office Furniture',
        quantity: clampInt(data.quantity ?? 1, 0, 1000000, 1),
        condition: validConditions.includes(data.condition) ? data.condition : 'Good',
        status: validStatuses.includes(data.status) ? data.status : 'Available',
        description: clampString(data.description || '', 1000),
        manufacturer: clampString(data.manufacturer || '', 120),
        model: clampString(data.model || '', 120),
        serialNumber: clampString(data.serial_number || '', 120),
        assignedLocation: clampString(data.assigned_location || '', 160),
        assignedDepartment: clampString(data.assigned_department || '', 120),
        notes: clampString(data.notes || '', 1000),
        imageUrl: clampString(data.image_url || '', 500),
        updatedAt: serverTimestamp(),
      });
      return { success: true, message: 'Asset updated successfully.' };
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `stores/${uid}/assets/${id}`);
    }
  },

  updateAssetConditionLocation: async (
    id: number,
    data: { condition?: string; assigned_location?: string; status?: string; notes?: string }
  ): Promise<{ success: boolean; message: string }> => {
    const user = requireCurrentUser();
    const uid = user.uid;
    const validConditions = ['Good', 'Fair', 'Damaged', 'Unusable'];
    const validStatuses = ['Available', 'In Use', 'Under Review', 'Retired'];

    const updates: Record<string, any> = { updatedAt: serverTimestamp() };
    if (data.condition && validConditions.includes(data.condition)) updates.condition = data.condition;
    if (data.status && validStatuses.includes(data.status)) updates.status = data.status;
    if (data.assigned_location !== undefined) updates.assignedLocation = clampString(data.assigned_location, 160);
    if (data.notes !== undefined) updates.notes = clampString(data.notes, 1000);

    try {
      await updateDoc(doc(db, 'stores', uid, 'assets', String(id)), updates);
      return { success: true, message: 'Asset condition/location updated.' };
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `stores/${uid}/assets/${id}`);
    }
  },

  deleteAsset: async (id: number): Promise<{ success: boolean; message: string }> => {
    const user = requireCurrentUser();
    const uid = user.uid;
    try {
      await deleteDoc(doc(db, 'stores', uid, 'assets', String(id)));
      return { success: true, message: 'Asset deleted.' };
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `stores/${uid}/assets/${id}`);
    }
  },

  // Notifications
  getNotifications: async (
    filter = 'all'
  ): Promise<{ notifications: AppNotification[]; unreadCount: number }> => {
    const user = requireCurrentUser();
    const uid = user.uid;
    const path = `stores/${uid}/notifications`;

    let all: AppNotification[] = [];
    try {
      const snap = await getDocs(
        query(collection(db, 'stores', uid, 'notifications'), where('ownerId', '==', uid), limit(200))
      );
      all = snap.docs.map((d) => {
        const data = d.data() as any;
        return {
          id: data.numericId,
          type: data.type,
          title: data.title,
          message: data.message || null,
          product_id: data.productNumericId || null,
          batch_id: data.batchNumericId || null,
          batch_number: data.batchNumber || null,
          expiry_month: data.expiryMonth || null,
          expiry_year: data.expiryYear || null,
          affected_quantity: data.affectedQuantity ?? null,
          priority: data.priority,
          is_read: data.isRead ? 1 : 0,
          dedupe_key: data.dedupeKey,
          created_at: toIsoString(data.createdAt),
          product_name: data.productName || undefined,
          product_code: data.productCode || undefined,
        };
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, path);
    }

    all.sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''));
    const unreadCount = all.filter((n) => n.is_read === 0).length;

    let filtered = all;
    if (filter === 'unread') {
      filtered = all.filter((n) => n.is_read === 0);
    } else if (filter === 'expired') {
      filtered = all.filter((n) => n.type === 'expired');
    } else if (filter === 'expiring') {
      filtered = all.filter((n) => n.type !== 'expired');
    }

    return { notifications: filtered, unreadCount };
  },

  markNotificationRead: async (id: number): Promise<{ success: boolean }> => {
    const user = requireCurrentUser();
    const uid = user.uid;
    try {
      await updateDoc(doc(db, 'stores', uid, 'notifications', String(id)), {
        isRead: true,
        updatedAt: serverTimestamp(),
      });
      return { success: true };
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `stores/${uid}/notifications/${id}`);
    }
  },

  markAllNotificationsRead: async (): Promise<{ success: boolean; message: string }> => {
    const user = requireCurrentUser();
    const uid = user.uid;
    const path = `stores/${uid}/notifications`;
    try {
      const snap = await getDocs(
        query(collection(db, 'stores', uid, 'notifications'), where('ownerId', '==', uid), limit(200))
      );
      const unreadDocs = snap.docs.filter((d) => d.data().isRead !== true);
      if (unreadDocs.length > 0) {
        const batch = writeBatch(db);
        unreadDocs.forEach((d) =>
          batch.update(d.ref, { isRead: true, updatedAt: serverTimestamp() })
        );
        await batch.commit();
      }
      return { success: true, message: 'All expiry alerts marked as read.' };
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  },

  // Dashboard
  getDashboard: async (): Promise<DashboardData> => {
    const user = requireCurrentUser();
    const uid = user.uid;

    const [store, rawProducts, rawBatches, assets] = await Promise.all([
      firestoreApi.getStore(),
      fetchRawProducts(uid),
      fetchRawBatches(uid),
      firestoreApi.getAssets(),
    ]);

    await syncExpiryNotifications(uid, rawProducts, rawBatches);
    const { notifications, unreadCount } = await firestoreApi.getNotifications('all');

    const refDate = new Date();
    const batchesByProduct = new Map<number, ProductBatch[]>();
    const rawProductMap = new Map<number, RawProductDoc>();
    for (const rp of rawProducts) rawProductMap.set(rp.numericId, rp);

    const expiringWithin30DaysBatches: ProductNearingExpiry[] = [];
    const productsNearingExpiry: ProductNearingExpiry[] = [];
    let expiring3MonthsCount = 0;
    let expiring2MonthsCount = 0;
    let expiring1MonthCount = 0;
    let expiredCount = 0;

    for (const rb of rawBatches) {
      const b = hydrateBatch(rb, refDate);
      const list = batchesByProduct.get(rb.productNumericId) || [];
      list.push(b);
      batchesByProduct.set(rb.productNumericId, list);

      if (b.current_quantity > 0 && b.has_expiry) {
        const prod = rawProductMap.get(rb.productNumericId);
        if (prod) {
          const item: ProductNearingExpiry = {
            product_id: prod.numericId,
            product_name: prod.name,
            product_code: prod.productCode,
            batch_number: b.batch_number,
            batch_id: b.id,
            expiry_formatted: b.formatted_expiry,
            expiry_month: b.expiry_month || 0,
            expiry_year: b.expiry_year || 0,
            quantity: b.current_quantity,
            status: b.expiry_status,
            status_label: b.expiry_label,
            days_left: b.days_left,
            diff_months: b.diff_months,
          };

          if (b.expiry_status === 'expired') {
            expiredCount++;
            productsNearingExpiry.push(item);
          } else {
            if (b.days_left >= 0 && b.days_left <= 30) {
              expiringWithin30DaysBatches.push(item);
            }
            if (b.expiry_status === 'expiring_this_month' || b.expiry_status === 'expiring_1_month') {
              expiring1MonthCount++;
              productsNearingExpiry.push(item);
            } else if (b.expiry_status === 'expiring_2_months') {
              expiring2MonthsCount++;
              productsNearingExpiry.push(item);
            } else if (b.expiry_status === 'expiring_3_months') {
              expiring3MonthsCount++;
              productsNearingExpiry.push(item);
            }
          }
        }
      }
    }

    expiringWithin30DaysBatches.sort((a, b) => a.days_left - b.days_left);
    productsNearingExpiry.sort((a, b) => a.days_left - b.days_left);

    let totalStock = 0;
    const lowStockProducts: LowStockItem[] = [];
    const catMap = new Map<string, CategoryBreakdown>();

    for (const rp of rawProducts) {
      const hydrated = hydrateProduct(rp, batchesByProduct.get(rp.numericId) || []);
      totalStock += hydrated.total_quantity;

      const catEntry = catMap.get(hydrated.category) || {
        category: hydrated.category,
        total_qty: 0,
        expired_qty: 0,
      };
      catEntry.total_qty += hydrated.total_quantity;
      catEntry.expired_qty += Math.max(0, hydrated.total_quantity - hydrated.saleable_stock);
      catMap.set(hydrated.category, catEntry);

      if (hydrated.total_quantity <= hydrated.min_stock_level) {
        lowStockProducts.push({
          id: hydrated.id,
          name: hydrated.name,
          product_code: hydrated.product_code,
          category: hydrated.category,
          current_stock: hydrated.total_quantity,
          min_stock_level: hydrated.min_stock_level,
          unit: hydrated.unit_of_measurement,
          status: hydrated.total_quantity === 0 ? 'Out of Stock' : 'Low Stock',
        });
      }
    }

    lowStockProducts.sort((a, b) => a.current_stock - b.current_stock || a.name.localeCompare(b.name));

    const totalAssets = assets.reduce((sum, a) => sum + (Number(a.quantity) || 0), 0);

    return {
      metrics: {
        totalProducts: rawProducts.length,
        totalStock,
        totalAssets,
        lowStockCount: lowStockProducts.length,
        expiringWithin30DaysCount: expiringWithin30DaysBatches.length,
        expiringSoonCount: expiring1MonthCount + expiring2MonthsCount + expiring3MonthsCount,
        expiring3MonthsCount,
        expiring2MonthsCount,
        expiring1MonthCount,
        expiredCount,
        unreadNotificationsCount: unreadCount,
        storeName: store.store_name,
      },
      lowStockProducts,
      expiringWithin30DaysBatches,
      productsNearingExpiry,
      categoryBreakdown: Array.from(catMap.values()).sort((a, b) =>
        a.category.localeCompare(b.category)
      ),
      recentNotifications: notifications.slice(0, 6),
    };
  },
};
