import React from 'react';
import {
  Menu,
  Search,
  Bell,
  Calendar,
  Plus,
  Download,
  Store,
  UserCheck,
  Printer,
  Lock,
  ScanBarcode
} from 'lucide-react';
import { AuthUser, StoreInfo } from '../types';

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
}

export const Header: React.FC<HeaderProps> = ({
  onOpenMobileNav,
  unreadCount,
  onNavigateToNotifications,
  onQuickAddProduct,
  onQuickAddAsset,
  globalSearch,
  setGlobalSearch,
  onSelectTab,
  onOpenInstallModal,
  onOpenRegisterModal,
  onOpenPrintModal,
  onOpenBarcodeScanner,
  onLockSystem,
  storeInfo,
  currentUser
}) => {
  const formattedDate = new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  }).format(new Date());

  const displayName = storeInfo?.store_name || 'BF Suma Health Store';
  const ownerName = currentUser?.full_name || storeInfo?.owner_name || 'Store Owner';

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
        <div className="flex items-center gap-2 w-full max-w-md">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={globalSearch}
              onChange={(e) => setGlobalSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && globalSearch.trim()) {
                  onSelectTab('products');
                }
              }}
              placeholder="Search products, barcodes, or codes..."
              className="w-full pl-9 pr-4 py-1.5 text-xs bg-slate-100/70 border border-slate-200 rounded-lg text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 focus:bg-white transition-all"
            />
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
