import { firestoreApi, signInWithGoogleAccount, signOutFirebase } from '../services/firestoreApi';
import { AuthUser, StoreInfo } from '../types';

let authToken: string | null = null;
let unauthorizedHandler: (() => void) | null = null;

export function setAuthToken(token: string | null) {
  authToken = token;
}

export function getAuthToken(): string | null {
  return authToken;
}

export function setUnauthorizedHandler(handler: (() => void) | null) {
  unauthorizedHandler = handler;
}

export interface AuthResponse {
  success: boolean;
  token: string;
  user: AuthUser;
  store: StoreInfo;
  message: string;
}

export interface SendCodeResponse {
  success: boolean;
  channel?: 'email' | 'whatsapp';
  email?: string;
  target?: string;
  maskedTarget: string;
  deliveryMode: 'live' | 'preview';
  previewCode?: string;
  expiresInMinutes: number;
  message: string;
}

export const api = {
  // Firebase Google Auth
  signInWithGoogle: async (): Promise<{ user: AuthUser; store: StoreInfo; token: string }> => {
    const res = await signInWithGoogleAccount();
    authToken = res.token;
    return res;
  },

  logout: async (): Promise<{ success: boolean }> => {
    await signOutFirebase();
    authToken = null;
    return { success: true };
  },

  // Account Management (Firestore /users)
  getUsers: firestoreApi.getUsers,
  deleteUser: firestoreApi.deleteUser,

  // Store & Settings (Firestore /stores/{uid})
  getStore: firestoreApi.getStore,
  updateStore: firestoreApi.updateStore,
  getSettings: firestoreApi.getSettings,
  updateSettings: firestoreApi.updateSettings,
  clearAllData: firestoreApi.clearAllData,

  // Dashboard
  getDashboard: firestoreApi.getDashboard,

  // Products & Batches
  getProducts: firestoreApi.getProducts,
  getProduct: firestoreApi.getProduct,
  lookupProductByCode: firestoreApi.lookupProductByCode,
  updateProductBarcode: firestoreApi.updateProductBarcode,
  createProduct: firestoreApi.createProduct,
  updateProduct: firestoreApi.updateProduct,
  deleteProduct: firestoreApi.deleteProduct,
  quickAdjustStock: firestoreApi.quickAdjustStock,
  setExactStock: firestoreApi.setExactStock,
  addStockBatch: firestoreApi.addStockBatch,
  reduceStock: firestoreApi.reduceStock,

  // Office Assets
  getAssets: firestoreApi.getAssets,
  createAsset: firestoreApi.createAsset,
  updateAsset: firestoreApi.updateAsset,
  updateAssetConditionLocation: firestoreApi.updateAssetConditionLocation,
  deleteAsset: firestoreApi.deleteAsset,

  // Expiry Notifications
  getNotifications: firestoreApi.getNotifications,
  markNotificationRead: firestoreApi.markNotificationRead,
  markAllNotificationsRead: firestoreApi.markAllNotificationsRead,
};
