import {
  AppNotification,
  AppSettings,
  Asset,
  AuthUser,
  DashboardData,
  Product,
  ProductDetail,
  StoreInfo
} from '../types';

const TOKEN_STORAGE_KEY = 'stockmgmt_auth_token';

function readStoredToken(): string | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage.getItem(TOKEN_STORAGE_KEY);
    }
  } catch {}
  return null;
}

let authToken: string | null = readStoredToken();
let unauthorizedHandler: (() => void) | null = null;

export function setAuthToken(token: string | null) {
  authToken = token;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      if (token) {
        window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
      } else {
        window.localStorage.removeItem(TOKEN_STORAGE_KEY);
      }
    }
  } catch {}
}

export function getAuthToken(): string | null {
  return authToken;
}

export function setUnauthorizedHandler(handler: (() => void) | null) {
  unauthorizedHandler = handler;
}

export interface AuthStatusResponse {
  isConfigured: boolean;
  userCount: number;
  storeName: string;
  ownerName: string;
  phone: string;
  registeredEmailHint: string;
  emailConfigured: boolean;
  whatsappConfigured: boolean;
}

export interface SessionResponse {
  authenticated: boolean;
  token?: string;
  user?: AuthUser;
  store?: StoreInfo;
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

export interface WorkspaceSnapshot {
  dashboard: DashboardData;
  products: Product[];
  assets: Asset[];
  notifications: AppNotification[];
  unreadCount: number;
  store: StoreInfo;
  settings: Partial<AppSettings>;
}

const PUBLIC_AUTH_PATHS = new Set([
  '/auth/status',
  '/auth/session',
  '/auth/login',
  '/auth/login/send-code',
  '/auth/login/verify-code',
  '/auth/register/send-code',
  '/auth/register/verify',
  '/auth/logout',
  '/health'
]);

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    'X-Requested-With': 'XMLHttpRequest',
    ...(options.headers as Record<string, string> | undefined)
  };

  if (options.body && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }

  if (authToken && !headers['Authorization']) {
    headers['Authorization'] = `Bearer ${authToken}`;
  }

  const response = await fetch(`/api${path}`, {
    ...options,
    credentials: 'include',
    headers
  });

  const text = await response.text();
  let data: any = null;
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { error: text || `Request failed with status ${response.status}` };
  }

  if (!response.ok) {
    if (response.status === 401 && !PUBLIC_AUTH_PATHS.has(path.split('?')[0])) {
      setAuthToken(null);
      unauthorizedHandler?.();
    }
    const err = new Error(data?.error || `Request failed (${response.status})`) as Error & {
      code?: string;
      status?: number;
    };
    if (data?.code) err.code = data.code;
    err.status = response.status;
    throw err;
  }

  return data as T;
}

function buildQuery(params?: Record<string, string | undefined>): string {
  if (!params) return '';
  const search = new URLSearchParams();
  for (const [key, val] of Object.entries(params)) {
    if (val !== undefined && val !== '') {
      search.set(key, val);
    }
  }
  const str = search.toString();
  return str ? `?${str}` : '';
}

export const api = {
  // Authentication & Session
  getAuthStatus: (): Promise<AuthStatusResponse> => request<AuthStatusResponse>('/auth/status'),

  getSession: (): Promise<SessionResponse> => request<SessionResponse>('/auth/session'),

  sendRegisterCode: (payload: { email: string; store_name?: string }): Promise<SendCodeResponse> =>
    request<SendCodeResponse>('/auth/register/send-code', {
      method: 'POST',
      body: JSON.stringify(payload)
    }),

  verifyRegister: (payload: {
    store_name: string;
    email: string;
    phone: string;
    password: string;
    code: string;
    remember?: boolean;
  }): Promise<AuthResponse> =>
    request<AuthResponse>('/auth/register/verify', {
      method: 'POST',
      body: JSON.stringify(payload)
    }),

  login: (payload: {
    identifier: string;
    password: string;
    remember?: boolean;
  }): Promise<AuthResponse> =>
    request<AuthResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload)
    }),

  sendLoginCode: (payload: {
    channel: 'email' | 'whatsapp';
    target: string;
  }): Promise<SendCodeResponse> =>
    request<SendCodeResponse>('/auth/login/send-code', {
      method: 'POST',
      body: JSON.stringify(payload)
    }),

  verifyLoginCode: (payload: {
    channel: 'email' | 'whatsapp';
    target: string;
    code: string;
    remember?: boolean;
  }): Promise<AuthResponse> =>
    request<AuthResponse>('/auth/login/verify-code', {
      method: 'POST',
      body: JSON.stringify(payload)
    }),

  logout: async (): Promise<{ success: boolean }> => {
    try {
      return await request<{ success: boolean }>('/auth/logout', { method: 'POST' });
    } finally {
      setAuthToken(null);
    }
  },

  // Account Management
  getUsers: (): Promise<{ users: Array<AuthUser & { created_at?: string }> }> =>
    request<{ users: Array<AuthUser & { created_at?: string }> }>('/auth/users'),

  deleteUser: (id: number): Promise<{
    success: boolean;
    deletedUserId: number;
    selfDeleted: boolean;
    remainingUsers: number;
    message: string;
  }> =>
    request(`/auth/users/${id}`, {
      method: 'DELETE'
    }),

  // Store & Settings
  getStore: (): Promise<StoreInfo> => request<StoreInfo>('/store'),

  updateStore: (data: Partial<StoreInfo>): Promise<{ success: boolean; message: string }> =>
    request('/store', {
      method: 'PUT',
      body: JSON.stringify(data)
    }),

  getSettings: (): Promise<Partial<AppSettings>> => request<Partial<AppSettings>>('/settings'),

  updateSettings: (data: Partial<AppSettings>): Promise<{ success: boolean; message: string }> =>
    request('/settings', {
      method: 'PUT',
      body: JSON.stringify(data)
    }),

  clearAllData: (): Promise<{ success: boolean; message: string }> =>
    request('/admin/clear-all-data', {
      method: 'POST'
    }),

  // Unified Workspace & Dashboard
  getWorkspaceSnapshot: (): Promise<WorkspaceSnapshot> => request<WorkspaceSnapshot>('/workspace'),

  getDashboard: (): Promise<DashboardData> => request<DashboardData>('/dashboard'),

  // Products & Batches
  getProducts: (filters?: {
    search?: string;
    category?: string;
    expiryStatus?: string;
    sortBy?: string;
    sortOrder?: string;
  }): Promise<Product[]> =>
    request<Product[]>(`/products${buildQuery(filters as Record<string, string | undefined>)}`),

  getProduct: (id: number): Promise<ProductDetail> => request<ProductDetail>(`/products/${id}`),

  lookupProductByCode: (
    code: string
  ): Promise<{
    found: boolean;
    code: string;
    matchedBy?: 'barcode' | 'product_code' | 'batch_number';
    matchedBatchNumber?: string | null;
    product: ProductDetail | null;
  }> => request(`/products/lookup${buildQuery({ code })}`),

  updateProductBarcode: (
    id: number,
    barcode: string | null
  ): Promise<{ success: boolean; productId: number; barcode: string | null; message: string }> =>
    request(`/products/${id}/barcode`, {
      method: 'PATCH',
      body: JSON.stringify({ barcode })
    }),

  createProduct: (payload: any): Promise<{
    success: boolean;
    id: number;
    product_code: string;
    generatedBatch: any;
    message: string;
  }> =>
    request('/products', {
      method: 'POST',
      body: JSON.stringify(payload)
    }),

  updateProduct: (id: number, payload: any): Promise<{ success: boolean; message: string }> =>
    request(`/products/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload)
    }),

  deleteProduct: (id: number): Promise<{ success: boolean; message: string }> =>
    request(`/products/${id}`, {
      method: 'DELETE'
    }),

  quickAdjustStock: (
    id: number,
    delta: number
  ): Promise<{
    success: boolean;
    productId: number;
    newTotal: number;
    newProductCode?: string;
    unchanged?: boolean;
    message: string;
  }> =>
    request(`/products/${id}/quick-adjust`, {
      method: 'POST',
      body: JSON.stringify({ delta })
    }),

  setExactStock: (
    id: number,
    targetTotal: number
  ): Promise<{
    success: boolean;
    productId: number;
    newTotal: number;
    newProductCode?: string;
    unchanged?: boolean;
    message: string;
  }> =>
    request(`/products/${id}/quick-adjust`, {
      method: 'POST',
      body: JSON.stringify({ targetTotal })
    }),

  addStockBatch: (
    id: number,
    payload: {
      quantity_received: number;
      has_expiry?: number;
      expiry_month?: number | null;
      expiry_year?: number | null;
    }
  ): Promise<{
    success: boolean;
    batch_id: number;
    batch_number: string;
    quantity_received: number;
    newProductCode: string;
    message: string;
  }> =>
    request(`/products/${id}/batches`, {
      method: 'POST',
      body: JSON.stringify(payload)
    }),

  reduceStock: (
    id: number,
    quantity: number
  ): Promise<{
    success: boolean;
    newProductCode: string;
    message: string;
  }> =>
    request(`/products/${id}/reduce-stock`, {
      method: 'POST',
      body: JSON.stringify({ quantity })
    }),

  // Office Assets
  getAssets: (filters?: {
    search?: string;
    category?: string;
    condition?: string;
    status?: string;
    location?: string;
  }): Promise<Asset[]> =>
    request<Asset[]>(`/assets${buildQuery(filters as Record<string, string | undefined>)}`),

  createAsset: (payload: any): Promise<{ success: boolean; id: number; message: string }> =>
    request('/assets', {
      method: 'POST',
      body: JSON.stringify(payload)
    }),

  updateAsset: (id: number, payload: any): Promise<{ success: boolean; message: string }> =>
    request(`/assets/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload)
    }),

  updateAssetConditionLocation: (
    id: number,
    payload: { condition?: string; assigned_location?: string; status?: string; notes?: string }
  ): Promise<{ success: boolean; message: string }> =>
    request(`/assets/${id}/condition-location`, {
      method: 'PATCH',
      body: JSON.stringify(payload)
    }),

  deleteAsset: (id: number): Promise<{ success: boolean; message: string }> =>
    request(`/assets/${id}`, {
      method: 'DELETE'
    }),

  // Expiry Notifications
  getNotifications: (
    filter: 'all' | 'unread' | 'expiry' | 'expired' = 'all'
  ): Promise<{ notifications: AppNotification[]; unreadCount: number }> =>
    request(`/notifications${buildQuery({ filter })}`),

  markNotificationRead: (id: number): Promise<{ success: boolean }> =>
    request(`/notifications/${id}/read`, {
      method: 'PATCH'
    }),

  markAllNotificationsRead: (): Promise<{ success: boolean; message: string }> =>
    request('/notifications/mark-all-read', {
      method: 'POST'
    })
};
