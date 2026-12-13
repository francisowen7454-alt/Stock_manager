import React, { useState, useMemo, lazy, Suspense } from 'react';
import {
  Package,
  Layers,
  AlertTriangle,
  Clock,
  AlertCircle,
  Plus,
  ArrowRight,
  Boxes,
  Eye,
  CheckCircle2,
  Download,
  ShieldCheck,
  Printer,
  Flame,
  ShieldAlert,
  ScanBarcode,
  Search,
  X
} from 'lucide-react';
import { DashboardData, Product } from '../types';

const DashboardAnalytics = lazy(() => import('./DashboardAnalytics'));

interface DashboardProps {
  data: DashboardData | null;
  products?: Product[];
  currency?: string;
  loading: boolean;
  onNavigate: (tab: string, filter?: any) => void;
  onOpenAddProduct: () => void;
  onOpenAddAsset: () => void;
  onSelectProduct: (productId: number) => void;
  onOpenInstallModal: () => void;
  onOpenRegisterModal: () => void;
  onOpenPrintModal?: (reportType?: 'products' | 'assets' | 'expiry') => void;
  onOpenBarcodeScanner?: () => void;
  onSwitchToProductsSearch?: (term: string) => void;
}

export const Dashboard: React.FC<DashboardProps> = ({
  data,
  products = [],
  currency,
  loading,
  onNavigate,
  onOpenAddProduct,
  onOpenAddAsset,
  onSelectProduct,
  onOpenInstallModal,
  onOpenRegisterModal,
  onOpenPrintModal,
  onOpenBarcodeScanner,
  onSwitchToProductsSearch
}) => {
  const [quickSearch, setQuickSearch] = useState('');
  const [quickCategory, setQuickCategory] = useState('all');

  const activeCurrency = currency || data?.metrics.currency || 'TZS';

  const categories = useMemo(() => {
    const set = new Set<string>();
    products.forEach((p) => {
      if (p.category) set.add(p.category);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [products]);

  const filteredQuickProducts = useMemo(() => {
    const q = quickSearch.trim().toLowerCase();
    const hasFilter = q.length > 0 || quickCategory !== 'all';
    if (!hasFilter) return [];

    return products
      .filter((p) => {
        if (quickCategory !== 'all' && p.category !== quickCategory) return false;
        if (!q) return true;
        return (
          p.name.toLowerCase().includes(q) ||
          p.product_code.toLowerCase().includes(q) ||
          (p.barcode && p.barcode.toLowerCase().includes(q)) ||
          p.category.toLowerCase().includes(q)
        );
      })
      .slice(0, 8);
  }, [products, quickSearch, quickCategory]);

  if (loading || !data) {
    return (
      <div className="p-6 space-y-6">
        <div className="animate-pulse space-y-4">
          <div className="h-8 bg-slate-200 rounded-md w-64"></div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-28 bg-slate-200 rounded-xl"></div>
            ))}
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="h-80 bg-slate-200 rounded-xl"></div>
            <div className="h-80 bg-slate-200 rounded-xl"></div>
          </div>
        </div>
      </div>
    );
  }

  const {
    metrics,
    productsNearingExpiry,
    recentNotifications,
    valueDistribution = [],
    turnoverRates = []
  } = data;

  const expiring30Days = data.expiringWithin30DaysBatches || [];
  const fefo30Count = metrics.expiringWithin30DaysCount ?? expiring30Days.length;
  const fefo30Units = expiring30Days.reduce((sum, item) => sum + item.quantity, 0);
  const storeName = metrics.storeName || 'BF Suma Health Store';
  const urgentExpiryTotal = metrics.expiringSoonCount + metrics.expiredCount;

  const totalInventoryValue = metrics.totalInventoryValue ?? 0;
  const overallTurnoverRate = metrics.overallTurnoverRate ?? 0;

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl mx-auto">
      {/* Top Header & Store Banner with BF Suma Official Brand Presence */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">{storeName}</h1>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-200">
              <ShieldCheck className="w-3.5 h-3.5 text-blue-600" />
              BF Suma Distributor
            </span>
            <button
              onClick={onOpenRegisterModal}
              className="text-xs text-blue-600 hover:text-blue-800 font-medium underline cursor-pointer"
            >
              (Edit Store)
            </button>
          </div>
          <p className="text-sm text-slate-500 mt-1">
            Centralized inventory control for authorized BF Suma health supplements and office assets.
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {onOpenBarcodeScanner && (
            <button
              onClick={onOpenBarcodeScanner}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors shadow-2xs whitespace-nowrap cursor-pointer"
              title="Scan barcode using device camera for stock check or dispense"
            >
              <ScanBarcode className="w-4 h-4" />
              <span>Scan Barcode</span>
            </button>
          )}
          {onOpenPrintModal && (
            <button
              onClick={() => onOpenPrintModal('products')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors shadow-2xs cursor-pointer"
              title="Print official inventory or expiry sheets"
            >
              <Printer className="w-4 h-4 text-blue-600" />
              <span>Print Report</span>
            </button>
          )}
          <button
            onClick={onOpenInstallModal}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-bold text-white bg-gradient-to-r from-blue-600 to-indigo-600 rounded-lg hover:from-blue-700 hover:to-indigo-700 transition-all shadow-xs cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Install App (PC & Mobile)</span>
          </button>
          <button
            onClick={onOpenAddProduct}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors shadow-2xs cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add Product</span>
          </button>
        </div>
      </div>

      {/* BF Suma Company & Health Catalog Feature Card */}
      <div className="bg-gradient-to-r from-slate-900 via-slate-850 to-blue-950 text-white rounded-2xl p-5 shadow-sm border border-slate-800">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider bg-blue-500/20 text-blue-300 border border-blue-400/30 rounded">
                Official Company Line
              </span>
              <span className="text-xs text-slate-300 font-medium">Bright Future Superior Quality</span>
            </div>
            <h2 className="text-lg font-bold text-white">
              BF Suma Health Products Inventory Hub
            </h2>
            <p className="text-xs text-slate-300 leading-relaxed">
              All stocked items and registered inventory in this system are authentic formulations from BF Suma USA / Global—including Bone &amp; Joint formulas (Zaminocal, Arthro Extra), Cardiovascular care (Micro 2 Cycle), Brain &amp; Nerve (Cerebrain), Cellular Longevity (NMN), Prostate Care, and Healthy Functional Beverages.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => onNavigate('products')}
              className="px-4 py-2 text-xs font-bold bg-blue-600 hover:bg-blue-500 text-white rounded-lg transition-colors shadow-xs flex items-center gap-1.5 cursor-pointer"
            >
              <Package className="w-4 h-4" />
              <span>Manage Products</span>
            </button>
            <button
              onClick={onOpenAddAsset}
              className="px-4 py-2 text-xs font-semibold bg-slate-800 hover:bg-slate-750 text-slate-200 border border-slate-700 rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <Layers className="w-4 h-4" />
              <span>Office Assets</span>
            </button>
          </div>
        </div>
      </div>

      {/* Urgent Expiry Alert Banner (if items are expired or expiring soon) */}
      {urgentExpiryTotal > 0 && (
        <div className="bg-amber-50/90 border border-amber-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-amber-900">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-amber-100 flex items-center justify-center shrink-0 text-amber-700">
              <AlertTriangle className="w-4 h-4" />
            </div>
            <div>
              <p className="text-sm font-semibold">
                Expiry Notice: {metrics.expiredCount > 0 && `${metrics.expiredCount} batches have expired`}
                {metrics.expiredCount > 0 && metrics.expiringSoonCount > 0 && ' and '}
                {metrics.expiringSoonCount > 0 && `${metrics.expiringSoonCount} batches are nearing expiry (≤ 3 Months)`}.
              </p>
              <p className="text-xs text-amber-800">
                Review batches to dispense earlier stock to clients or safely dispose of expired items.
              </p>
            </div>
          </div>
          <button
            onClick={() => onNavigate('notifications', 'expiry')}
            className="self-start sm:self-auto px-3.5 py-1.5 text-xs font-medium bg-amber-600 text-white rounded-lg hover:bg-amber-700 transition-colors shrink-0 whitespace-nowrap cursor-pointer"
          >
            View Alerts
          </button>
        </div>
      )}

      {/* Metric Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Total Unique Products */}
        <div
          onClick={() => onNavigate('products')}
          className="bg-white p-5 rounded-xl border border-slate-200/90 shadow-2xs hover:border-slate-300 transition-all cursor-pointer group"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Total Products</span>
            <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center group-hover:scale-105 transition-transform">
              <Package className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-bold text-slate-900 tabular-nums">{metrics.totalProducts}</div>
            <p className="text-xs text-slate-500 mt-1">Unique health items</p>
          </div>
        </div>

        {/* Total Stock Quantity */}
        <div
          onClick={() => onNavigate('products')}
          className="bg-white p-5 rounded-xl border border-slate-200/90 shadow-2xs hover:border-slate-300 transition-all cursor-pointer group"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Total Stock</span>
            <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center group-hover:scale-105 transition-transform">
              <Boxes className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-bold text-slate-900 tabular-nums">
              {metrics.totalStock.toLocaleString()}
            </div>
            <p className="text-xs text-slate-500 mt-1">Units currently in stock</p>
          </div>
        </div>

        {/* Total Assets */}
        <div
          onClick={() => onNavigate('assets')}
          className="bg-white p-5 rounded-xl border border-slate-200/90 shadow-2xs hover:border-slate-300 transition-all cursor-pointer group"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Office Assets</span>
            <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center group-hover:scale-105 transition-transform">
              <Layers className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-bold text-slate-900 tabular-nums">{metrics.totalAssets}</div>
            <p className="text-xs text-slate-500 mt-1">Equipment &amp; fixtures</p>
          </div>
        </div>

        {/* Expired / Expiring */}
        <div
          onClick={() => onNavigate('products', { expiryStatus: 'expiring_soon' })}
          className="bg-white p-5 rounded-xl border border-slate-200/90 shadow-2xs hover:border-slate-300 transition-all cursor-pointer group"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Expiring ≤ 3 Months</span>
            <div className="w-8 h-8 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center group-hover:scale-105 transition-transform">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <div className="flex items-baseline gap-2">
              <div className="text-2xl font-bold text-rose-700 tabular-nums">{metrics.expiringSoonCount}</div>
              {fefo30Count > 0 && (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-rose-600 text-white animate-pulse">
                  {fefo30Count} ≤ 30d
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 mt-1">
              {metrics.expiredCount > 0 ? `${metrics.expiredCount} expired` : 'Batches monitored'}
            </p>
          </div>
        </div>
      </div>

      {/* QUICK PRODUCT SEARCH */}
      <div className="bg-white rounded-xl border border-slate-200/90 shadow-2xs p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Quick Product Search</h2>
            <p className="text-xs text-slate-500">
              Instantly look up stock levels, prices, and expiry batches by product name, code, or barcode.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              if (onSwitchToProductsSearch && quickSearch.trim()) {
                onSwitchToProductsSearch(quickSearch.trim());
              } else {
                onNavigate('products');
              }
            }}
            className="text-xs font-semibold text-blue-600 hover:text-blue-800 inline-flex items-center gap-1 shrink-0 cursor-pointer"
          >
            <span>Open Full Catalog</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={quickSearch}
              onChange={(e) => setQuickSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && quickSearch.trim() && onSwitchToProductsSearch) {
                  onSwitchToProductsSearch(quickSearch.trim());
                }
              }}
              placeholder="Search product name, BFS code, barcode, or category..."
              className="w-full pl-9 pr-9 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 focus:bg-white transition-all"
            />
            {quickSearch && (
              <button
                type="button"
                onClick={() => setQuickSearch('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 cursor-pointer"
                aria-label="Clear quick product search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <select
            value={quickCategory}
            onChange={(e) => setQuickCategory(e.target.value)}
            aria-label="Filter dashboard search by category"
            className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 sm:w-56"
          >
            <option value="all">All Categories</option>
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>

          {onOpenBarcodeScanner && (
            <button
              type="button"
              onClick={onOpenBarcodeScanner}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap cursor-pointer"
            >
              <ScanBarcode className="w-4 h-4 text-slate-700" />
              <span>Scan Camera</span>
            </button>
          )}
        </div>

        {(quickSearch.trim().length > 0 || quickCategory !== 'all') && (
          <div className="border border-slate-200/80 rounded-xl overflow-hidden">
            {filteredQuickProducts.length === 0 ? (
              <div className="p-4 text-center text-xs text-slate-500 bg-slate-50/50">
                No products matched your search filter.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {filteredQuickProducts.map((p) => (
                  <div
                    key={p.id}
                    onClick={() => onSelectProduct(p.id)}
                    className="px-4 py-2.5 flex items-center justify-between gap-3 hover:bg-slate-50 transition-colors cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900 truncate">{p.name}</div>
                      <div className="text-[11px] text-slate-500 truncate">
                        {p.category} · <span className="font-mono">{p.product_code}</span>
                        {p.barcode ? ` · Barcode ${p.barcode}` : ''}
                      </div>
                    </div>
                    <div className="flex items-center gap-4 shrink-0">
                      <div className="text-right">
                        <div
                          className={`text-xs font-bold tabular-nums ${
                            p.total_quantity === 0
                              ? 'text-slate-500'
                              : p.total_quantity <= p.min_stock_level
                              ? 'text-amber-700'
                              : 'text-emerald-700'
                          }`}
                        >
                          {p.total_quantity} {p.unit_of_measurement}
                        </div>
                        <div className="text-[11px] text-slate-500 tabular-nums">
                          {p.selling_price !== null && p.selling_price > 0
                            ? `${activeCurrency} ${p.selling_price.toLocaleString()}`
                            : 'No price set'}
                        </div>
                      </div>
                      <span className="text-xs font-semibold text-blue-600 inline-flex items-center gap-1">
                        <Eye className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">View</span>
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* VISUAL INVENTORY ANALYTICS SECTION (LAZY-LOADED RECHARTS) */}
      <Suspense
        fallback={
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 animate-pulse">
            <div className="h-80 bg-white rounded-xl border border-slate-200/90 p-5" />
            <div className="h-80 bg-white rounded-xl border border-slate-200/90 p-5" />
          </div>
        }
      >
        <DashboardAnalytics
          activeCurrency={activeCurrency}
          totalInventoryValue={totalInventoryValue}
          overallTurnoverRate={overallTurnoverRate}
          valueDistribution={valueDistribution}
          turnoverRates={turnoverRates}
        />
      </Suspense>

      {/* PROACTIVE 30-DAY FEFO VISUAL INDICATOR */}
      {fefo30Count > 0 ? (
        <div className="bg-gradient-to-r from-rose-50 via-orange-50/80 to-amber-50/70 border-2 border-rose-300 rounded-2xl p-5 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-rose-200/80">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-600 text-white flex items-center justify-center shrink-0 shadow-sm relative">
                <Flame className="w-5 h-5" />
                <span className="absolute -top-1 -right-1 w-3 h-3 rounded-full bg-amber-300 ring-2 ring-white animate-ping"></span>
                <span className="absolute -top-1 -right-1 w-3 h-3 rounded-full bg-amber-400 ring-2 ring-white"></span>
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-sm font-extrabold text-rose-950 tracking-tight">
                    FEFO Priority Watch: Expiring Within Next 30 Days
                  </h2>
                  <span className="px-2 py-0.5 rounded text-[10px] font-extrabold uppercase tracking-wider bg-rose-600 text-white">
                    Dispatch First (FEFO)
                  </span>
                </div>
                <p className="text-xs text-rose-800 mt-0.5">
                  <span className="font-bold tabular-nums">{fefo30Count}</span> {fefo30Count === 1 ? 'batch' : 'batches'} ({fefo30Units.toLocaleString()} units) will expire within 30 days. Prioritize these batches first during daily stock dispatch.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {onOpenPrintModal && (
                <button
                  onClick={() => onOpenPrintModal('expiry')}
                  className="px-3 py-1.5 text-xs font-semibold text-rose-900 bg-white border border-rose-300 rounded-lg hover:bg-rose-50 transition-colors flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5 text-rose-600" />
                  <span>Print FEFO Sheet</span>
                </button>
              )}
              <button
                onClick={() => onNavigate('products', { expiryStatus: 'expiring_1_month' })}
                className="px-3.5 py-1.5 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-lg transition-colors shadow-2xs cursor-pointer"
              >
                Manage Priority Stock
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 mt-4">
            {expiring30Days.slice(0, 6).map((batch) => {
              const urgencyPct = Math.max(8, Math.min(100, Math.round(((30 - Math.max(0, batch.days_left)) / 30) * 100)));
              const isCritical = batch.days_left <= 10;

              return (
                <div
                  key={batch.batch_id}
                  onClick={() => onSelectProduct(batch.product_id)}
                  className="bg-white rounded-xl p-3.5 border border-rose-200 hover:border-rose-400 shadow-2xs transition-all cursor-pointer group"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900 truncate group-hover:text-rose-700 transition-colors">
                        {batch.product_name}
                      </div>
                      <div className="text-[11px] font-mono text-slate-500 mt-0.5 truncate">
                        Batch {batch.batch_number}
                      </div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded text-[11px] font-extrabold tabular-nums shrink-0 ${
                        isCritical
                          ? 'bg-rose-600 text-white'
                          : 'bg-orange-100 text-orange-800 border border-orange-300'
                      }`}
                    >
                      {batch.days_left <= 0 ? 'Today' : `${batch.days_left}d left`}
                    </span>
                  </div>

                  {/* Visual countdown urgency bar */}
                  <div className="mt-2.5">
                    <div className="flex items-center justify-between text-[11px] text-slate-600 mb-1">
                      <span>Exp: <strong className="text-slate-800">{batch.expiry_formatted}</strong></span>
                      <span className="font-bold text-slate-900 tabular-nums">{batch.quantity} units</span>
                    </div>
                    <div className="w-full h-1.5 bg-rose-100 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${isCritical ? 'bg-rose-600' : 'bg-orange-500'}`}
                        style={{ width: `${urgencyPct}%` }}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-emerald-950">FEFO 30-Day Window Clear</span>
                <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-600 text-white uppercase">
                  0 Batches ≤ 30 Days
                </span>
              </div>
              <p className="text-[11px] text-emerald-800">
                No active batches are expiring within the next 30 days. Proactive FEFO monitoring remains active.
              </p>
            </div>
          </div>
          <button
            onClick={() => onNavigate('products')}
            className="text-xs font-semibold text-emerald-800 hover:text-emerald-950 flex items-center gap-1 shrink-0 cursor-pointer"
          >
            <span>Inspect Stock</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Main 2-Column Content Split */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column: Products Nearing Expiry */}
        <div className="lg:col-span-2 space-y-6">
          {/* Products Nearing Expiry Card */}
          <div className="bg-white rounded-xl border border-slate-200/90 shadow-2xs overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-slate-900">Products Nearing Expiry</h2>
                <p className="text-xs text-slate-500">Batches to prioritize for customer sales</p>
              </div>
              <button
                onClick={() => onNavigate('products', { expiryStatus: 'expiring_soon' })}
                className="text-xs font-semibold text-blue-600 hover:text-blue-800 flex items-center gap-1 cursor-pointer"
              >
                <span>View All</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {productsNearingExpiry.length === 0 ? (
              <div className="p-8 text-center text-slate-500">
                <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto mb-2" />
                <p className="text-sm font-medium text-slate-700">All product stock is healthy</p>
                <p className="text-xs text-slate-400 mt-0.5">No batches expiring within the next 3 months.</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50/80 text-slate-500 uppercase tracking-wider border-b border-slate-100">
                    <tr>
                      <th className="py-2.5 px-4 font-semibold">Product Name</th>
                      <th className="py-2.5 px-4 font-semibold">Batch No.</th>
                      <th className="py-2.5 px-4 font-semibold">Expiry Date</th>
                      <th className="py-2.5 px-4 font-semibold text-right">Quantity</th>
                      <th className="py-2.5 px-4 font-semibold">Status</th>
                      <th className="py-2.5 px-4 font-semibold text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {productsNearingExpiry.map((item) => {
                      const isExpired = item.status === 'expired';
                      const isWithin30Days = !isExpired && ((item.days_left >= 0 && item.days_left <= 30) || item.status === 'expiring_this_month');
                      const is1M = item.status === 'expiring_1_month' || item.status === 'expiring_this_month';
                      const is2M = item.status === 'expiring_2_months';

                      const badgeClass = isExpired
                        ? 'bg-rose-50 text-rose-700 border-rose-200'
                        : isWithin30Days
                        ? 'bg-rose-600 text-white border-rose-700'
                        : is1M
                        ? 'bg-red-50 text-red-700 border-red-200'
                        : is2M
                        ? 'bg-amber-50 text-amber-700 border-amber-200'
                        : 'bg-yellow-50 text-yellow-800 border-yellow-200';

                      return (
                        <tr
                          key={item.batch_id}
                          className={`transition-colors ${
                            isWithin30Days
                              ? 'bg-rose-50/60 hover:bg-rose-100/60 border-l-4 border-l-rose-600'
                              : 'hover:bg-slate-50/60'
                          }`}
                        >
                          <td className="py-3 px-4 font-medium text-slate-900 max-w-xs truncate">
                            <div className="flex items-center gap-2">
                              <span className="truncate">{item.product_name}</span>
                              {isWithin30Days && (
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-rose-100 text-rose-700 border border-rose-300 shrink-0">
                                  <ShieldAlert className="w-3 h-3" />
                                  FEFO ≤ 30d
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-3 px-4 font-mono text-[11px] text-slate-600">
                            {item.batch_number}
                          </td>
                          <td className="py-3 px-4 text-slate-600 tabular-nums">
                            <div>{item.expiry_formatted}</div>
                            {isWithin30Days && (
                              <div className="text-[10px] font-bold text-rose-700">
                                {item.days_left <= 0 ? 'Expires today' : `${item.days_left} days remaining`}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-4 text-right font-medium text-slate-900 tabular-nums">
                            {item.quantity}
                          </td>
                          <td className="py-3 px-4">
                            <span className={`inline-flex px-2 py-0.5 rounded text-[11px] font-semibold border ${badgeClass}`}>
                              {isWithin30Days ? `FEFO Priority (${item.days_left}d)` : item.status_label}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right">
                            <button
                              onClick={() => onSelectProduct(item.product_id)}
                              className="text-blue-600 hover:text-blue-800 font-semibold inline-flex items-center gap-1 hover:underline cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>View</span>
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Expiry Stage Summary & Notifications */}
        <div className="space-y-6">
          {/* Expiry Stages Breakdown */}
          <div className="bg-white rounded-xl border border-slate-200/90 shadow-2xs p-5">
            <h2 className="text-sm font-bold text-slate-900 mb-1">Expiry Timeline Overview</h2>
            <p className="text-xs text-slate-500 mb-4">Tracking 3-month, 2-month, 1-month and expired items</p>

            <div className="space-y-2.5">
              <div
                onClick={() => onNavigate('products', { expiryStatus: 'expired' })}
                className="flex items-center justify-between p-3 rounded-lg bg-rose-50/70 border border-rose-200/80 cursor-pointer hover:bg-rose-100/60 transition-colors"
              >
                <div className="flex items-center gap-2.5">
                  <div className="w-7 h-7 rounded bg-rose-600 text-white flex items-center justify-center shrink-0">
                    <AlertCircle className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-xs font-bold text-rose-950">Expired Products</div>
                    <div className="text-[11px] text-rose-700">Remove from active shelves</div>
                  </div>
                </div>
                <div className="text-sm font-bold text-rose-800 tabular-nums">
                  {metrics.expiredCount}
                </div>
              </div>

              <div
                onClick={() => onNavigate('products', { expiryStatus: 'expiring_1_month' })}
                className="flex items-center justify-between p-3 rounded-lg bg-red-50/70 border border-red-200/80 cursor-pointer hover:bg-red-100/60 transition-colors"
              >
                <div className="flex items-center gap-2.5">
                  <div className="w-7 h-7 rounded bg-red-500 text-white flex items-center justify-center shrink-0">
                    <Clock className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-xs font-bold text-red-950">Expiring in 1 Month</div>
                    <div className="text-[11px] text-red-700">Immediate action required</div>
                  </div>
                </div>
                <div className="text-sm font-bold text-red-800 tabular-nums">
                  {metrics.expiring1MonthCount}
                </div>
              </div>

              <div
                onClick={() => onNavigate('products', { expiryStatus: 'expiring_2_months' })}
                className="flex items-center justify-between p-3 rounded-lg bg-amber-50/70 border border-amber-200/80 cursor-pointer hover:bg-amber-100/60 transition-colors"
              >
                <div className="flex items-center gap-2.5">
                  <div className="w-7 h-7 rounded bg-amber-500 text-white flex items-center justify-center shrink-0">
                    <Clock className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-xs font-bold text-amber-950">Expiring in 2 Months</div>
                    <div className="text-[11px] text-amber-700">Secondary alert stage</div>
                  </div>
                </div>
                <div className="text-sm font-bold text-amber-800 tabular-nums">
                  {metrics.expiring2MonthsCount}
                </div>
              </div>

              <div
                onClick={() => onNavigate('products', { expiryStatus: 'expiring_3_months' })}
                className="flex items-center justify-between p-3 rounded-lg bg-blue-50/70 border border-blue-200/80 cursor-pointer hover:bg-blue-100/60 transition-colors"
              >
                <div className="flex items-center gap-2.5">
                  <div className="w-7 h-7 rounded bg-blue-600 text-white flex items-center justify-center shrink-0">
                    <Clock className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-xs font-bold text-blue-950">Expiring in 3 Months</div>
                    <div className="text-[11px] text-blue-700">Early notification stage</div>
                  </div>
                </div>
                <div className="text-sm font-bold text-blue-800 tabular-nums">
                  {metrics.expiring3MonthsCount}
                </div>
              </div>
            </div>
          </div>

          {/* Recent Notifications List */}
          <div className="bg-white rounded-xl border border-slate-200/90 shadow-2xs p-5">
            <div className="flex items-center justify-between mb-3">
              <div>
                <h2 className="text-sm font-bold text-slate-900">Recent Expiry Notifications</h2>
                <p className="text-xs text-slate-500">Automated batch expiry timeline alerts</p>
              </div>
              <button
                onClick={() => onNavigate('notifications')}
                className="text-xs font-semibold text-blue-600 hover:text-blue-800 flex items-center gap-1 cursor-pointer"
              >
                <span>View All</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {recentNotifications.length === 0 ? (
              <p className="text-xs text-slate-400 py-4 text-center">No recent notifications.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {recentNotifications.map((notif) => (
                  <div
                    key={notif.id}
                    onClick={() => onNavigate('notifications')}
                    className="py-2.5 first:pt-0 last:pb-0 cursor-pointer hover:bg-slate-50/80 transition-colors rounded px-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-900 leading-tight">
                        {notif.title}
                      </span>
                      <span
                        className={`text-[10px] font-bold px-1.5 py-0.2 rounded uppercase shrink-0 ${
                          notif.priority === 'High'
                            ? 'bg-rose-100 text-rose-700'
                            : 'bg-amber-100 text-amber-700'
                        }`}
                      >
                        {notif.priority}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1 line-clamp-2">
                      {notif.message}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
