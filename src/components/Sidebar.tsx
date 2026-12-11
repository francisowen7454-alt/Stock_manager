import React from 'react';
import {
  LayoutDashboard,
  Package,
  Layers,
  Bell,
  Settings,
  Download,
  Store,
  Box,
  X
} from 'lucide-react';
import { AuthUser, StoreInfo } from '../types';

interface SidebarProps {
  currentTab: string;
  setCurrentTab: (tab: string) => void;
  unreadCount: number;
  isOpenMobile: boolean;
  onCloseMobile: () => void;
  onOpenInstallModal: () => void;
  onOpenRegisterModal: () => void;
  storeInfo: StoreInfo | null;
  currentUser: AuthUser | null;
}

export const Sidebar: React.FC<SidebarProps> = ({
  currentTab,
  setCurrentTab,
  unreadCount,
  isOpenMobile,
  onCloseMobile,
  onOpenInstallModal,
  onOpenRegisterModal,
  storeInfo,
  currentUser
}) => {
  const navItems = [
    {
      id: 'dashboard',
      label: 'Dashboard',
      icon: LayoutDashboard,
    },
    {
      id: 'products',
      label: 'Products Management',
      icon: Package,
    },
    {
      id: 'assets',
      label: 'Assets Management',
      icon: Layers,
    },
    {
      id: 'notifications',
      label: 'Notification Centre',
      icon: Bell,
      badge: unreadCount > 0 ? unreadCount : undefined,
    },
    {
      id: 'settings',
      label: 'Settings',
      icon: Settings,
    },
  ];

  const displayName = storeInfo?.store_name || 'BF Suma Health Store';

  return (
    <>
      {/* Mobile Backdrop */}
      {isOpenMobile && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/60 backdrop-blur-xs md:hidden"
          onClick={onCloseMobile}
        />
      )}

      <aside
        className={`fixed top-0 bottom-0 left-0 z-50 w-64 bg-slate-950 text-slate-200 border-r border-slate-800/80 flex flex-col transition-transform duration-200 ease-out md:translate-x-0 ${
          isOpenMobile ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Brand Header */}
        <div className="h-16 flex items-center justify-between px-5 border-b border-slate-800/80">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-blue-600 flex items-center justify-center text-white shadow-sm shadow-blue-500/20">
              <Box className="w-5 h-5 stroke-[2.2]" />
            </div>
            <div className="min-w-0">
              <h1 className="text-sm font-bold text-white tracking-tight leading-tight truncate">
                {displayName}
              </h1>
              <p className="text-[11px] text-blue-400 font-medium">Stock Management</p>
            </div>
          </div>
          <button
            onClick={onCloseMobile}
            className="md:hidden text-slate-400 hover:text-white p-1 rounded-md"
            aria-label="Close menu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation links */}
        <div className="flex-1 py-4 px-3 space-y-1 overflow-y-auto">
          <div className="px-3 pb-2 text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
            Navigation
          </div>
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = currentTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => {
                  setCurrentTab(item.id);
                  onCloseMobile();
                }}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors text-left ${
                  isActive
                    ? 'bg-blue-600 text-white shadow-sm shadow-blue-600/30'
                    : 'text-slate-300 hover:text-white hover:bg-slate-900/80'
                }`}
              >
                <div className="flex items-center gap-3">
                  <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-white' : 'text-slate-400'}`} />
                  <span className="truncate">{item.label}</span>
                </div>
                {item.badge !== undefined && (
                  <span
                    className={`text-xs px-2 py-0.5 rounded-full font-semibold tabular-nums ${
                      isActive
                        ? 'bg-white text-blue-700'
                        : 'bg-red-500/20 text-red-400 border border-red-500/30'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}

          {/* Quick Install App button in sidebar */}
          <div className="pt-4 px-2">
            <button
              onClick={() => {
                onOpenInstallModal();
                onCloseMobile();
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-bold text-white bg-gradient-to-r from-blue-600 to-indigo-600 rounded-lg hover:from-blue-700 hover:to-indigo-700 transition-all shadow-xs"
            >
              <Download className="w-4 h-4 shrink-0" />
              <span>Install App on Device</span>
            </button>
            <span className="text-[10px] text-slate-400 mt-1 block px-1">
              Windows, Mac, Android & iOS
            </span>
          </div>
        </div>

        {/* Store & User Profile Footer */}
        <div className="p-3 border-t border-slate-800/80 bg-slate-950/60">
          <div
            onClick={onOpenRegisterModal}
            className="px-3 py-2 rounded-lg bg-slate-900/80 border border-slate-800 flex items-center gap-3 cursor-pointer hover:bg-slate-800/80 transition-colors"
          >
            <div className="w-8 h-8 rounded-full bg-blue-950 border border-blue-500/40 text-blue-300 flex items-center justify-center font-bold text-xs shrink-0">
              <Store className="w-4 h-4 text-blue-400" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-semibold text-white truncate">
                {currentUser ? (currentUser.email || currentUser.username) : 'Store Profile / Sign In'}
              </div>
              <div className="text-[11px] text-emerald-400 flex items-center gap-1.5 truncate">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0"></span>
                <span className="truncate">{displayName}</span>
              </div>
            </div>
          </div>
        </div>
      </aside>
    </>
  );
};
