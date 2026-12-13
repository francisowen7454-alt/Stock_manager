import React, { useState, useEffect, useCallback, useRef, lazy, Suspense } from 'react';
import { Sidebar } from './components/Sidebar';
import { Header } from './components/Header';
import { Dashboard } from './components/Dashboard';
import { SecurityPortal } from './components/SecurityPortal';
import type { StockOperationType } from './components/StockOperationsModal';
import {
  Product,
  Asset,
  AppNotification,
  DashboardData,
  AppSettings,
  StoreInfo,
  AuthUser
} from './types';
import {
  api,
  AuthStatusResponse,
  SessionResponse,
  setAuthToken,
  setUnauthorizedHandler
} from './api/client';
import { Check, AlertCircle, Trash2, X } from 'lucide-react';

const ProductsManagement = lazy(() =>
  import('./components/ProductsManagement').then((m) => ({ default: m.ProductsManagement }))
);
const AssetsManagement = lazy(() =>
  import('./components/AssetsManagement').then((m) => ({ default: m.AssetsManagement }))
);
const NotificationCentre = lazy(() =>
  import('./components/NotificationCentre').then((m) => ({ default: m.NotificationCentre }))
);
const SettingsPage = lazy(() =>
  import('./components/SettingsPage').then((m) => ({ default: m.SettingsPage }))
);
const AddProductModal = lazy(() =>
  import('./components/AddProductModal').then((m) => ({ default: m.AddProductModal }))
);
const EditProductModal = lazy(() =>
  import('./components/EditProductModal').then((m) => ({ default: m.EditProductModal }))
);
const AddAssetModal = lazy(() =>
  import('./components/AddAssetModal').then((m) => ({ default: m.AddAssetModal }))
);
const ProductDetailModal = lazy(() =>
  import('./components/ProductDetailModal').then((m) => ({ default: m.ProductDetailModal }))
);
const StockOperationsModal = lazy(() =>
  import('./components/StockOperationsModal').then((m) => ({ default: m.StockOperationsModal }))
);
const InstallAppModal = lazy(() =>
  import('./components/InstallAppModal').then((m) => ({ default: m.InstallAppModal }))
);
const RegisterModal = lazy(() =>
  import('./components/RegisterModal').then((m) => ({ default: m.RegisterModal }))
);
const PrintReportModal = lazy(() =>
  import('./components/PrintReportModal').then((m) => ({ default: m.PrintReportModal }))
);
const BarcodeScannerModal = lazy(() =>
  import('./components/BarcodeScannerModal').then((m) => ({ default: m.BarcodeScannerModal }))
);

const defaultSettings: AppSettings = {
  app_name: 'Stock Management',
  store_name: 'BF Suma Health Store',
  currency: 'TZS',
  date_format: 'DD MMM YYYY',
  default_min_stock: 10,
  product_categories: [
    'Bone & Joint Health',
    'Cardiovascular & Brain',
    'Digestive & Detox',
    'Immune Boosters & Anti-Aging',
    'Men\'s Health & Vitality',
    'Nutritional Supplements & Energy',
    'Personal Care',
    'Women\'s Health & Beauty'
  ],
  asset_categories: [
    'IT & Electronics',
    'Office Furniture',
    'Medical & Display Shelves',
    'Cooling & Cold Chain',
    'Office Appliances'
  ],
  units_of_measurement: [
    'Bottle',
    'Box',
    'Pack',
    'Sachet',
    'Strip',
    'Jar',
    'Piece'
  ],
  storage_locations: [
    'Main Store Shelf A',
    'Display Shelf 1',
    'Front Counter Storage',
    'Warehouse Room 1'
  ]
};

export default function App() {
  const [currentTab, setCurrentTab] = useState<string>('dashboard');
  const [mobileNavOpen, setMobileNavOpen] = useState<boolean>(false);

  // Authentication State
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [checkingSession, setCheckingSession] = useState<boolean>(true);
  const [authStatus, setAuthStatus] = useState<AuthStatusResponse | null>(null);

  // Data states
  const [dashboardData, setDashboardData] = useState<DashboardData | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [assets, setAssets] = useState<Asset[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const [settings, setSettings] = useState<AppSettings>(defaultSettings);
  const [storeInfo, setStoreInfo] = useState<StoreInfo | null>(null);
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);

  const [loadingDashboard, setLoadingDashboard] = useState<boolean>(true);
  const [loadingProducts, setLoadingProducts] = useState<boolean>(false);
  const [loadingAssets, setLoadingAssets] = useState<boolean>(false);
  const [loadingNotifications, setLoadingNotifications] = useState<boolean>(false);

  // Global search & filters for Products
  const [productSearch, setProductSearch] = useState<string>('');
  const [productCategoryFilter, setProductCategoryFilter] = useState<string>('all');
  const [productExpiryFilter, setProductExpiryFilter] = useState<string>('all');
  const [notificationInitialFilter, setNotificationInitialFilter] = useState<string>('all');

  // Modals
  const [isAddProductOpen, setIsAddProductOpen] = useState<boolean>(false);
  const [isAddAssetOpen, setIsAddAssetOpen] = useState<boolean>(false);
  const [selectedProductId, setSelectedProductId] = useState<number | null>(null);
  const [isProductDetailOpen, setIsProductDetailOpen] = useState<boolean>(false);

  // Edit Product Modal
  const [editProductTarget, setEditProductTarget] = useState<Product | null>(null);
  const [isEditProductOpen, setIsEditProductOpen] = useState<boolean>(false);

  // Delete Product Confirmation
  const [deleteProductTarget, setDeleteProductTarget] = useState<Product | null>(null);

  // Stock Operations Modal
  const [stockOpTargetProduct, setStockOpTargetProduct] = useState<Product | null>(null);
  const [stockOpType, setStockOpType] = useState<StockOperationType>('add_stock');
  const [isStockOpOpen, setIsStockOpOpen] = useState<boolean>(false);

  // Install Modal (Windows, Mac, Android, iPhone)
  const [isInstallModalOpen, setIsInstallModalOpen] = useState<boolean>(false);

  // Store & User Registration Modal
  const [isRegisterModalOpen, setIsRegisterModalOpen] = useState<boolean>(false);
  const [registerModalTab, setRegisterModalTab] = useState<'store' | 'register' | 'login' | 'accounts'>('store');

  const openRegisterModal = (tab: 'store' | 'register' | 'login' | 'accounts' = 'store') => {
    setRegisterModalTab(tab);
    setIsRegisterModalOpen(true);
  };

  // Print Report Modal
  const [isPrintModalOpen, setIsPrintModalOpen] = useState<boolean>(false);
  const [printReportType, setPrintReportType] = useState<'products' | 'assets' | 'expiry'>('products');

  // Camera Barcode Scanner Modal
  const [isBarcodeScannerOpen, setIsBarcodeScannerOpen] = useState<boolean>(false);

  // Toast message
  const [toastMessage, setToastMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const showToast = (text: string, type: 'success' | 'error' = 'success') => {
    setToastMessage({ text, type });
    setTimeout(() => {
      setToastMessage(null);
    }, 4000);
  };

  const hasDashboardRef = useRef<boolean>(false);

  // Unified single-pass workspace loader
  const loadWorkspaceSnapshot = useCallback(async () => {
    try {
      if (!hasDashboardRef.current) {
        setLoadingDashboard(true);
      }
      const snap = await api.getWorkspaceSnapshot();
      hasDashboardRef.current = true;
      setDashboardData(snap.dashboard);
      setProducts(snap.products);
      setAssets(snap.assets);
      setNotifications(snap.notifications);
      setUnreadCount(snap.unreadCount);
      if (snap.store) setStoreInfo(snap.store);
      if (snap.settings) setSettings((prev) => ({ ...prev, ...snap.settings }));
    } catch (err: any) {
      console.error('Error loading workspace snapshot:', err);
    } finally {
      setLoadingDashboard(false);
    }
  }, []);

  // Targeted single-domain refreshers for post-action updates
  const loadDashboard = useCallback(async () => {
    try {
      setLoadingDashboard(true);
      const data = await api.getDashboard();
      setDashboardData(data);
      setUnreadCount(data.metrics.unreadNotificationsCount);
    } catch (err: any) {
      console.error('Error loading dashboard:', err);
    } finally {
      setLoadingDashboard(false);
    }
  }, []);

  const loadProducts = useCallback(async () => {
    try {
      setLoadingProducts(true);
      const data = await api.getProducts();
      setProducts(data);
    } catch (err: any) {
      console.error('Error loading products:', err);
    } finally {
      setLoadingProducts(false);
    }
  }, []);

  const loadAssets = useCallback(async () => {
    try {
      setLoadingAssets(true);
      const data = await api.getAssets();
      setAssets(data);
    } catch (err: any) {
      console.error('Error loading assets:', err);
    } finally {
      setLoadingAssets(false);
    }
  }, []);

  const loadNotifications = useCallback(async () => {
    try {
      setLoadingNotifications(true);
      const data = await api.getNotifications();
      setNotifications(data.notifications);
      setUnreadCount(data.unreadCount);
    } catch (err: any) {
      console.error('Error loading notifications:', err);
    } finally {
      setLoadingNotifications(false);
    }
  }, []);

  const loadSettings = useCallback(async () => {
    try {
      const data = await api.getSettings();
      if (data && Object.keys(data).length > 0) {
        setSettings((prev) => ({ ...prev, ...data }));
      }
    } catch (err: any) {
      console.error('Error loading settings:', err);
    }
  }, []);

  // Restore active Express session on startup
  useEffect(() => {
    let active = true;

    setUnauthorizedHandler(() => {
      if (!active) return;
      hasDashboardRef.current = false;
      setAuthToken(null);
      setIsAuthenticated(false);
      setCurrentUser(null);
    });

    (async () => {
      try {
        const [sessionRes, statusRes] = await Promise.all([
          api.getSession().catch((): SessionResponse => ({ authenticated: false })),
          api.getAuthStatus().catch(() => null),
        ]);
        if (!active) return;

        if (statusRes) {
          setAuthStatus(statusRes);
        }

        if (sessionRes.authenticated && sessionRes.user) {
          if (sessionRes.token) {
            setAuthToken(sessionRes.token);
          }
          setCurrentUser(sessionRes.user);
          if (sessionRes.store) setStoreInfo(sessionRes.store);
          setIsAuthenticated(true);
        } else {
          setAuthToken(null);
          setCurrentUser(null);
          setIsAuthenticated(false);
        }
      } finally {
        if (active) setCheckingSession(false);
      }
    })();

    return () => {
      active = false;
      setUnauthorizedHandler(null);
    };
  }, []);

  // Post-authentication single-pass data hydration
  useEffect(() => {
    if (isAuthenticated && currentUser?.id) {
      loadWorkspaceSnapshot();
    }
  }, [isAuthenticated, currentUser?.id, loadWorkspaceSnapshot]);

  const refreshAll = () => {
    loadWorkspaceSnapshot();
  };

  // Fast inline stock adjustment handler
  const handleStockUpdated = (productId: number, newTotal: number, newProductCode?: string) => {
    setProducts((prev) =>
      prev.map((p) =>
        p.id === productId
          ? {
              ...p,
              total_quantity: newTotal,
              product_code: newProductCode || p.product_code
            }
          : p
      )
    );
    showToast(
      newProductCode
        ? `Stock updated (${newTotal} units). New product code: ${newProductCode}`
        : `Stock updated: current total is ${newTotal} units.`
    );
    loadDashboard();
  };

  const handleNavigate = (tab: string, filter?: any) => {
    setCurrentTab(tab);
    if (tab === 'products' && filter) {
      if (filter.expiryStatus) setProductExpiryFilter(filter.expiryStatus);
    } else if (tab === 'notifications' && typeof filter === 'string') {
      setNotificationInitialFilter(filter);
    }
  };

  const handleSelectProduct = (productId: number) => {
    setSelectedProductId(productId);
    setIsProductDetailOpen(true);
  };

  const handleOpenEditProduct = (product: Product) => {
    setEditProductTarget(product);
    setIsEditProductOpen(true);
  };

  const handleDeleteProductConfirm = async () => {
    if (!deleteProductTarget) return;
    try {
      await api.deleteProduct(deleteProductTarget.id);
      showToast(`Product "${deleteProductTarget.name}" deleted.`);
      setDeleteProductTarget(null);
      refreshAll();
    } catch (err: any) {
      showToast(err.message || 'Error deleting product', 'error');
    }
  };

  // Lock system / sign out action
  const handleLockSystem = async () => {
    try {
      await api.logout();
    } catch {}
    hasDashboardRef.current = false;
    setAuthToken(null);
    setIsAuthenticated(false);
    setCurrentUser(null);
    api.getAuthStatus().then(setAuthStatus).catch(() => {});
    showToast('System locked. Sign in to continue.');
  };

  // Handle account deletion from Settings or Manage Accounts modal
  const handleAccountDeleted = ({ selfDeleted, message }: { selfDeleted: boolean; message: string }) => {
    if (selfDeleted) {
      hasDashboardRef.current = false;
      setAuthToken(null);
      setIsAuthenticated(false);
      setCurrentUser(null);
      setStoreInfo(null);
      setIsRegisterModalOpen(false);
      api.getAuthStatus().then(setAuthStatus).catch(() => {});
      showToast(message || 'Account deleted. Register or sign in to continue.');
    } else {
      showToast(message || 'Account deleted successfully.');
    }
  };

  // Authenticated callback from SecurityPortal
  const handleAuthenticated = (user: AuthUser, store: StoreInfo | null, token: string) => {
    hasDashboardRef.current = false;
    setAuthToken(token);
    setCurrentUser(user);
    if (store) setStoreInfo(store);
    setIsAuthenticated(true);
    showToast(`Welcome, ${user.store_name || user.email}!`);
  };

  // Open print modal
  const handleOpenPrintModal = (type: 'products' | 'assets' | 'expiry' = 'products') => {
    setPrintReportType(type);
    setIsPrintModalOpen(true);
  };

  // Reset operational data to zero (preserves registered accounts & catalog products)
  const handleClearAllData = async () => {
    try {
      const res = await api.clearAllData();
      showToast(res.message || 'Stock quantities, assets, and alerts reset to zero.');
      refreshAll();
    } catch (err: any) {
      showToast(err.message || 'Error resetting store data', 'error');
    }
  };

  // Brief splash while checking active session
  if (checkingSession) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-200 flex items-center justify-center p-6">
        <div className="text-center space-y-2">
          <div className="w-8 h-8 border-2 border-blue-400 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-xs font-semibold tracking-wide text-slate-300">Verifying store session...</p>
        </div>
      </div>
    );
  }

  // IF NOT AUTHENTICATED: Display Security Portal
  if (!isAuthenticated) {
    return (
      <SecurityPortal
        onAuthenticated={handleAuthenticated}
        storeName={storeInfo?.store_name || authStatus?.storeName || 'BF Suma Health Store'}
        authStatus={authStatus}
      />
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Toast Feedback */}
      {toastMessage && (
        <div className="fixed top-4 right-4 z-50 animate-in fade-in slide-in-from-top-4 duration-200">
          <div
            className={`flex items-center gap-2.5 px-4 py-2.5 rounded-lg shadow-lg text-xs font-semibold ${
              toastMessage.type === 'success'
                ? 'bg-slate-900 text-white border border-slate-700'
                : 'bg-rose-600 text-white'
            }`}
          >
            {toastMessage.type === 'success' ? (
              <Check className="w-4 h-4 text-emerald-400" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-200" />
            )}
            <span>{toastMessage.text}</span>
            <button
              onClick={() => setToastMessage(null)}
              className="ml-2 text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Sidebar */}
      <Sidebar
        currentTab={currentTab}
        setCurrentTab={setCurrentTab}
        unreadCount={unreadCount}
        isOpenMobile={mobileNavOpen}
        onCloseMobile={() => setMobileNavOpen(false)}
        onOpenInstallModal={() => setIsInstallModalOpen(true)}
        onOpenRegisterModal={() => openRegisterModal('store')}
        storeInfo={storeInfo}
        currentUser={currentUser}
      />

      {/* Main Content Area */}
      <div className={`flex-1 md:pl-64 flex flex-col min-w-0 ${isPrintModalOpen ? 'print:hidden' : ''}`}>
        <Header
          onOpenMobileNav={() => setMobileNavOpen(true)}
          unreadCount={unreadCount}
          onNavigateToNotifications={() => setCurrentTab('notifications')}
          onQuickAddProduct={() => setIsAddProductOpen(true)}
          onQuickAddAsset={() => setIsAddAssetOpen(true)}
          globalSearch={productSearch}
          setGlobalSearch={setProductSearch}
          onSelectTab={setCurrentTab}
          onOpenInstallModal={() => setIsInstallModalOpen(true)}
          onOpenRegisterModal={() => openRegisterModal('store')}
          onOpenPrintModal={() => handleOpenPrintModal('products')}
          onOpenBarcodeScanner={() => setIsBarcodeScannerOpen(true)}
          onLockSystem={handleLockSystem}
          storeInfo={storeInfo}
          currentUser={currentUser}
          products={products}
          currency={settings.currency}
          onSelectProduct={handleSelectProduct}
        />

        <main className="flex-1 pb-12">
          {currentTab === 'dashboard' && (
            <Dashboard
              data={dashboardData}
              products={products}
              currency={settings.currency}
              loading={loadingDashboard}
              onNavigate={handleNavigate}
              onOpenAddProduct={() => setIsAddProductOpen(true)}
              onOpenAddAsset={() => setIsAddAssetOpen(true)}
              onSelectProduct={handleSelectProduct}
              onOpenInstallModal={() => setIsInstallModalOpen(true)}
              onOpenRegisterModal={() => setIsRegisterModalOpen(true)}
              onOpenPrintModal={handleOpenPrintModal}
              onOpenBarcodeScanner={() => setIsBarcodeScannerOpen(true)}
              onSwitchToProductsSearch={(term) => {
                setProductSearch(term);
                setCurrentTab('products');
              }}
            />
          )}

          {currentTab !== 'dashboard' && (
            <Suspense
              fallback={
                <div className="p-6 max-w-7xl mx-auto">
                  <div className="animate-pulse space-y-4">
                    <div className="h-8 bg-slate-200 rounded-md w-56" />
                    <div className="h-64 bg-slate-200 rounded-xl" />
                  </div>
                </div>
              }
            >
              {currentTab === 'products' && (
                <ProductsManagement
                  products={products}
                  categories={settings.product_categories}
                  currency={settings.currency}
                  loading={loadingProducts}
                  onOpenAddProduct={() => setIsAddProductOpen(true)}
                  onOpenPrintModal={() => handleOpenPrintModal('products')}
                  onOpenBarcodeScanner={() => setIsBarcodeScannerOpen(true)}
                  onSelectProduct={handleSelectProduct}
                  onEditProduct={handleOpenEditProduct}
                  onDeleteProduct={(p) => setDeleteProductTarget(p)}
                  onStockUpdated={handleStockUpdated}
                  onError={(msg) => showToast(msg, 'error')}
                  searchQuery={productSearch}
                  setSearchQuery={setProductSearch}
                  categoryFilter={productCategoryFilter}
                  setCategoryFilter={setProductCategoryFilter}
                  expiryFilter={productExpiryFilter}
                  setExpiryFilter={setProductExpiryFilter}
                />
              )}

              {currentTab === 'assets' && (
                <AssetsManagement
                  assets={assets}
                  settings={settings}
                  loading={loadingAssets}
                  onRefresh={loadAssets}
                  onOpenAddAsset={() => setIsAddAssetOpen(true)}
                  onOpenPrintModal={() => handleOpenPrintModal('assets')}
                />
              )}

              {currentTab === 'notifications' && (
                <NotificationCentre
                  notifications={notifications}
                  unreadCount={unreadCount}
                  loading={loadingNotifications}
                  onRefresh={loadNotifications}
                  onSelectProduct={handleSelectProduct}
                  initialFilter={notificationInitialFilter}
                />
              )}

              {currentTab === 'settings' && (
                <SettingsPage
                  settings={settings}
                  currentUser={currentUser}
                  onRefreshSettings={loadSettings}
                  onOpenRegisterModal={(tab = 'register') => openRegisterModal(tab)}
                  onResetStoreData={handleClearAllData}
                  onAccountDeleted={handleAccountDeleted}
                />
              )}
            </Suspense>
          )}
        </main>

        <footer className="border-t border-slate-200/80 bg-white px-4 sm:px-6 py-3.5 text-center print:hidden">
          <p className="text-xs text-slate-500">developed by OwenDeveloper@2026c</p>
        </footer>
      </div>

      {/* LAZY-LOADED MODALS (ONLY FETCHED WHEN OPENED) */}
      <Suspense fallback={null}>
        {isBarcodeScannerOpen && (
          <BarcodeScannerModal
            isOpen={isBarcodeScannerOpen}
            onClose={() => setIsBarcodeScannerOpen(false)}
            products={products}
            currency={settings.currency || 'TZS'}
            onStockUpdated={handleStockUpdated}
            onBarcodeLinked={loadProducts}
            onOpenProductDetail={handleSelectProduct}
            onNotify={(msg, type) => showToast(msg, type)}
          />
        )}

        {isPrintModalOpen && (
          <PrintReportModal
            isOpen={isPrintModalOpen}
            onClose={() => setIsPrintModalOpen(false)}
            products={products}
            assets={assets}
            dashboardData={dashboardData}
            storeInfo={storeInfo}
            currency={settings.currency || 'TZS'}
            defaultReportType={printReportType}
          />
        )}

        {isInstallModalOpen && (
          <InstallAppModal
            isOpen={isInstallModalOpen}
            onClose={() => setIsInstallModalOpen(false)}
          />
        )}

        {isRegisterModalOpen && (
          <RegisterModal
            isOpen={isRegisterModalOpen}
            onClose={() => setIsRegisterModalOpen(false)}
            initialTab={registerModalTab}
            currentStore={storeInfo}
            currentUser={currentUser}
            onAccountDeleted={handleAccountDeleted}
            onLoginSuccess={(user, token, store) => {
              setAuthToken(token);
              setCurrentUser(user);
              if (store) setStoreInfo(store);
              refreshAll();
            }}
            onStoreUpdated={() => {
              showToast('Store details and profile updated.');
              refreshAll();
            }}
          />
        )}

        {isAddProductOpen && (
          <AddProductModal
            isOpen={isAddProductOpen}
            onClose={() => setIsAddProductOpen(false)}
            settings={settings}
            onSubmitProduct={(payload) => api.createProduct(payload)}
            onSuccess={() => {
              showToast('Product added successfully.');
              refreshAll();
            }}
          />
        )}

        {stockOpTargetProduct && isStockOpOpen && (
          <StockOperationsModal
            isOpen={isStockOpOpen}
            onClose={() => {
              setIsStockOpOpen(false);
              setStockOpTargetProduct(null);
            }}
            product={stockOpTargetProduct}
            batches={[]}
            operationType={stockOpType}
            settings={settings}
            onSuccess={() => {
              refreshAll();
            }}
          />
        )}

        {isEditProductOpen && (
          <EditProductModal
            isOpen={isEditProductOpen}
            onClose={() => {
              setIsEditProductOpen(false);
              setEditProductTarget(null);
            }}
            product={editProductTarget}
            settings={settings}
            onSuccess={() => {
              showToast('Product details updated successfully.');
              refreshAll();
            }}
          />
        )}

        {isAddAssetOpen && (
          <AddAssetModal
            isOpen={isAddAssetOpen}
            onClose={() => setIsAddAssetOpen(false)}
            settings={settings}
            onSuccess={() => {
              showToast('Asset registered successfully.');
              loadAssets();
              loadDashboard();
            }}
          />
        )}

        {isProductDetailOpen && (
          <ProductDetailModal
            productId={selectedProductId}
            isOpen={isProductDetailOpen}
            onClose={() => {
              setIsProductDetailOpen(false);
              setSelectedProductId(null);
            }}
            onRefreshList={refreshAll}
            settings={settings}
            onEditProduct={(p) => {
              setIsProductDetailOpen(false);
              handleOpenEditProduct(p);
            }}
          />
        )}
      </Suspense>

      {/* DELETE PRODUCT CONFIRMATION MODAL */}
      {deleteProductTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-sm p-6 border border-slate-200 animate-in fade-in zoom-in-95 duration-150 space-y-4">
            <div className="w-10 h-10 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center mx-auto">
              <Trash2 className="w-5 h-5" />
            </div>
            <div className="text-center">
              <h3 className="text-base font-bold text-slate-900">Delete Product</h3>
              <p className="text-xs text-slate-500 mt-1">
                Are you sure you want to delete <span className="font-semibold text-slate-800">{deleteProductTarget.name}</span>? All batches and stock records will be permanently removed.
              </p>
            </div>
            <div className="flex items-center gap-3 pt-2">
              <button
                onClick={() => setDeleteProductTarget(null)}
                className="flex-1 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleDeleteProductConfirm}
                className="flex-1 py-2 text-xs font-semibold text-white bg-rose-600 rounded-lg hover:bg-rose-700 shadow-xs cursor-pointer"
              >
                Confirm Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
