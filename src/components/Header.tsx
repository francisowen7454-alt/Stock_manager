import React, { useState, useMemo, useRef, useEffect } from 'react';
import {
  Menu,
  Search,
  Bell,
  Download,
  Store,
  Printer,
  Lock,
  ScanBarcode,
  X,
  ArrowRight
} from 'lucide-react';
import { AuthUser, Product, StoreInfo } from '../types';

interface HeaderProps {
  onOpenMobileNav: () => void;
  unreadCount: number;
  onNavigateToNotifications: () => void;
  onQuickAddProduct: () => void;
  onQuickAddAsset: () => void;
  globalSearch: string;
  setGlobalSearch: (term: string) => void;
  onSelectTab: (tab: string) => void;
  onOpenInstallModal: () => void;
  onOpenRegisterModal: () => void;
  onOpenPrintModal: () => void;
  onOpenBarcodeScanner: () => void;
  onLockSystem: () => void;
  storeInfo: StoreInfo | null;
  currentUser: AuthUser | null;
  products?: Product[];
  currency?: string;
  onSelectProduct?: (productId: number) => void;
}

export const Header: React.FC<HeaderProps> = ({
  onOpenMobileNav,
  unreadCount,
  onNavigateToNotifications,
  globalSearch,
  setGlobalSearch,
  onSelectTab,
  onOpenInstallModal,
  onOpenRegisterModal,
  onOpenPrintModal,
  onOpenBarcodeScanner,
  onLockSystem,
  storeInfo,
  products = [],
  currency = 'TZS',
  onSelectProduct
}) => {
  const [searchFocused, setSearchFocused] = useState(false);
  const searchContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (searchContainerRef.current && !searchContainerRef.current.contains(e.target as Node)) {
        setSearchFocused(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const searchMatches = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    if (!q || products.length === 0) return [];
    return products
      .filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.product_code.toLowerCase().includes(q) ||
          (p.barcode && p.barcode.toLowerCase().includes(q)) ||
          p.category.toLowerCase().includes(q)
      )
      .slice(0, 6);
  }, [globalSearch, products]);

  const showDropdown = searchFocused && globalSearch.trim().length > 0;
  const displayName = storeInfo?.store_name || 'BF Suma Health Store';

  return (
    <header className="sticky top-0 z-30 h-16 bg-white border-b border-slate-200/80 px-4 sm:px-6 flex items-center justify-between gap-4">
      <div className="flex items-center gap-3 flex-1 max-w-xl">
        <button
          onClick={onOpenMobileNav}
          className="md:hidden p-2 text-slate-600 hover:text-slate-900 rounded-lg hover:bg-slate-100 transition-colors"
          aria-label="Open navigation menu"
        >
          <Menu className="w-5 h-5" />
        </button>

        {/* Global Search Bar + Camera Barcode Scan */}
        <div className="flex items-center gap-2 w-full max-w-md" ref={searchContainerRef}>
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={globalSearch}
              onFocus={() => setSearchFocused(true)}
              onChange={(e) => {
                setGlobalSearch(e.target.value);
                setSearchFocused(true);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && globalSearch.trim()) {
                  setSearchFocused(false);
                  onSelectTab('products');
                } else if (e.key === 'Escape') {
                  setSearchFocused(false);
                }
              }}
              placeholder="Search products, barcodes, or codes..."
              className="w-full pl-9 pr-8 py-1.5 text-xs bg-slate-100/70 border border-slate-200 rounded-lg text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 focus:bg-white transition-all"
            />
            {globalSearch && (
              <button
                type="button"
                onClick={() => setGlobalSearch('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 cursor-pointer"
                aria-label="Clear search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}

            {showDropdown && (
              <div className="absolute left-0 right-0 top-full mt-1.5 bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden z-50">
                {searchMatches.length === 0 ? (
                  <div className="px-3.5 py-3 text-xs text-slate-500">
                    No matching products for &ldquo;{globalSearch.trim()}&rdquo;
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {searchMatches.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          setSearchFocused(false);
                          if (onSelectProduct) {
                            onSelectProduct(p.id);
                          } else {
                            onSelectTab('products');
                          }
                        }}
                        className="w-full px-3.5 py-2.5 text-left hover:bg-slate-50 transition-colors flex items-center justify-between gap-2 cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-slate-900 truncate">{p.name}</div>
                          <div className="text-[11px] text-slate-500 truncate">
                            {p.category} · <span className="font-mono">{p.product_code}</span>
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="text-xs font-bold text-slate-900 tabular-nums">
                            {p.total_quantity} {p.unit_of_measurement}
                          </div>
                          {p.selling_price !== null && p.selling_price > 0 && (
                            <div className="text-[10px] text-slate-500 tabular-nums">
                              {currency} {p.selling_price.toLocaleString()}
                            </div>
                          )}
                        </div>
                      </button>
                    ))}
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setSearchFocused(false);
                    onSelectTab('products');
                  }}
                  className="w-full px-3.5 py-2 bg-slate-50 border-t border-slate-100 text-[11px] font-semibold text-blue-600 hover:bg-slate-100 flex items-center justify-between cursor-pointer"
                >
                  <span>Open full search results in Products</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={onOpenBarcodeScanner}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            title="Scan product barcode with device camera"
          >
            <ScanBarcode className="w-4 h-4" />
            <span className="hidden sm:inline">Scan</span>
          </button>
        </div>
      </div>

      {/* Right side controls */}
      <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
        {/* PRINT CAPABILITY BUTTON */}
        <button
          onClick={onOpenPrintModal}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors shadow-2xs whitespace-nowrap cursor-pointer"
          title="Print official inventory, asset, or expiry reports"
        >
          <Printer className="w-3.5 h-3.5 text-blue-600" />
          <span className="hidden sm:inline">Print Reports</span>
        </button>

        {/* DOWNLOAD / INSTALL APP CAPABILITY (Windows, Mac, Android, iOS) */}
        <button
          onClick={onOpenInstallModal}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-white bg-gradient-to-r from-blue-600 to-indigo-600 rounded-lg hover:from-blue-700 hover:to-indigo-700 transition-all shadow-sm shadow-blue-500/20 whitespace-nowrap cursor-pointer"
          title="Download app on Windows PC, Mac, Android, or iPhone"
        >
          <Download className="w-3.5 h-3.5 stroke-[2.5]" />
          <span className="hidden md:inline">Download App</span>
          <span className="md:hidden">Install</span>
        </button>

        {/* Store / User Details */}
        <button
          onClick={onOpenRegisterModal}
          className="hidden lg:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors border border-slate-200"
          title="Store Profile & Account Settings"
        >
          <Store className="w-3.5 h-3.5 text-blue-600" />
          <span className="max-w-[120px] truncate">{displayName}</span>
        </button>

        {/* Notification Bell */}
        <button
          onClick={onNavigateToNotifications}
          className="relative p-2 text-slate-600 hover:text-slate-900 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
          title="Notifications & Expiry Alerts"
          aria-label="View notifications"
        >
          <Bell className="w-5 h-5" />
          {unreadCount > 0 && (
            <span className="absolute top-1.5 right-1.5 w-4 h-4 bg-red-600 text-white text-[10px] font-bold rounded-full flex items-center justify-center tabular-nums ring-2 ring-white">
              {unreadCount > 9 ? '9+' : unreadCount}
            </span>
          )}
        </button>

        {/* SECURE LOCK / SIGN OUT BUTTON */}
        <button
          onClick={onLockSystem}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-lg hover:bg-rose-100 transition-colors shadow-2xs whitespace-nowrap cursor-pointer"
          title="Lock system to secure against unauthorized access"
        >
          <Lock className="w-3.5 h-3.5 text-rose-600" />
          <span className="hidden sm:inline">Lock</span>
        </button>
      </div>
    </header>
  );
};
