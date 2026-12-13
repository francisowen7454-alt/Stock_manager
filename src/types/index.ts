export interface Product {
  id: number;
  product_code: string;
  barcode?: string | null;
  name: string;
  category: string;
  unit_of_measurement: string;
  min_stock_level: number;
  description: string | null;
  selling_price: number | null;
  image_url: string | null;
  total_quantity: number;
  saleable_stock: number;
  batches_count: number;
  expiry_status: 'good' | 'expiring_3_months' | 'expiring_2_months' | 'expiring_1_month' | 'expiring_this_month' | 'expired' | 'no_expiry';
  next_expiry: string;
  next_expiry_days_left: number;
  has_expired_batches: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface ProductBatch {
  id: number;
  batch_number: string;
  product_id: number;
  quantity_received: number;
  current_quantity: number;
  expiry_month: number | null;
  expiry_year: number | null;
  has_expiry: number;
  created_at: string;
  updated_at: string;
  expiry_status: 'expired' | 'expiring_this_month' | 'expiring_1_month' | 'expiring_2_months' | 'expiring_3_months' | 'good' | 'no_expiry';
  expiry_label: string;
  days_left: number;
  diff_months: number;
  formatted_expiry: string;
}

export interface ProductDetail extends Product {
  batches: ProductBatch[];
}

export interface StoreInfo {
  id?: number;
  store_name: string;
  owner_name?: string | null;
  phone?: string | null;
  location?: string | null;
  tin_number?: string | null;
}

export interface AuthUser {
  id: number;
  uid?: string;
  username: string;
  email: string;
  full_name: string;
  store_name: string;
  phone?: string;
  email_verified?: boolean;
  role?: 'owner' | 'admin';
}

export interface Asset {
  id: number;
  name: string;
  category: string;
  quantity: number;
  condition: 'Good' | 'Fair' | 'Damaged' | 'Unusable';
  status: 'Available' | 'In Use' | 'Under Review' | 'Retired';
  description: string | null;
  manufacturer: string | null;
  model: string | null;
  serial_number: string | null;
  assigned_location: string | null;
  assigned_department: string | null;
  notes: string | null;
  image_url: string | null;
  created_at: string;
  updated_at: string;
}

export interface AppNotification {
  id: number;
  type: 'expiry_3_months' | 'expiry_2_months' | 'expiry_1_month' | 'expiry_this_month' | 'expired';
  title: string;
  message: string | null;
  product_id: number | null;
  batch_id: number | null;
  batch_number: string | null;
  expiry_month: number | null;
  expiry_year: number | null;
  affected_quantity: number | null;
  priority: 'High' | 'Medium' | 'Low';
  is_read: number;
  dedupe_key: string;
  created_at: string;
  product_name?: string;
  product_code?: string;
}

export interface DashboardMetrics {
  totalProducts: number;
  totalStock: number;
  totalAssets: number;
  lowStockCount: number;
  expiringWithin30DaysCount: number;
  expiringSoonCount: number;
  expiring3MonthsCount: number;
  expiring2MonthsCount: number;
  expiring1MonthCount: number;
  expiredCount: number;
  unreadNotificationsCount: number;
  storeName?: string;
  currency?: string;
  totalInventoryValue?: number;
  overallTurnoverRate?: number;
}

export interface LowStockItem {
  id: number;
  name: string;
  product_code: string;
  category: string;
  current_stock: number;
  min_stock_level: number;
  unit: string;
  status: 'Low Stock' | 'Out of Stock';
}

export interface ProductNearingExpiry {
  product_id: number;
  product_name: string;
  product_code?: string;
  batch_number: string;
  batch_id: number;
  expiry_formatted: string;
  expiry_month: number;
  expiry_year: number;
  quantity: number;
  status: string;
  status_label: string;
  days_left: number;
  diff_months: number;
}

export interface CategoryBreakdown {
  category: string;
  total_qty: number;
  expired_qty: number;
}

export interface CategoryValueDistribution {
  category: string;
  inventoryValue: number;
  totalUnits: number;
  sharePct: number;
  pricedProductsCount: number;
  totalProductsCount: number;
}

export interface CategoryTurnoverMetric {
  category: string;
  unitsReceived: number;
  unitsDispensed: number;
  currentStock: number;
  turnoverRate: number;
  sellThroughRate: number;
}

export interface DashboardData {
  metrics: DashboardMetrics;
  lowStockProducts: LowStockItem[];
  expiringWithin30DaysBatches?: ProductNearingExpiry[];
  productsNearingExpiry: ProductNearingExpiry[];
  categoryBreakdown: CategoryBreakdown[];
  valueDistribution: CategoryValueDistribution[];
  turnoverRates: CategoryTurnoverMetric[];
  recentNotifications: AppNotification[];
}

export interface AppSettings {
  app_name: string;
  store_name?: string;
  currency: string;
  date_format: string;
  default_min_stock: number;
  product_categories: string[];
  asset_categories: string[];
  units_of_measurement: string[];
  storage_locations: string[];
}
