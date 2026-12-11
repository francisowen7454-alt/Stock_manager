import React, { useState, useEffect } from 'react';
import {
  Check,
  Plus,
  Trash2,
  Store,
  Building,
  Save,
  Lock,
  Phone,
  MapPin,
  RotateCcw,
  AlertTriangle,
  Users,
  UserPlus
} from 'lucide-react';
import { AppSettings, AuthUser } from '../types';
import { api } from '../api/client';

interface SettingsPageProps {
  settings: AppSettings;
  currentUser: AuthUser | null;
  onRefreshSettings: () => void;
  onOpenRegisterModal: (tab?: 'store' | 'register' | 'login' | 'accounts') => void;
  onResetStoreData?: () => Promise<void>;
  onAccountDeleted?: (result: { selfDeleted: boolean; message: string }) => void;
}

export const SettingsPage: React.FC<SettingsPageProps> = ({
  settings,
  currentUser,
  onRefreshSettings,
  onOpenRegisterModal,
  onResetStoreData,
  onAccountDeleted
}) => {
  const [storeName, setStoreName] = useState(settings.store_name || 'BF Suma Health Store');
  const [ownerName, setOwnerName] = useState('');
  const [phone, setPhone] = useState('');
  const [location, setLocation] = useState('');

  const [appName, setAppName] = useState(settings.app_name || 'Stock Management');
  const [currency, setCurrency] = useState(settings.currency || 'TZS');
  const [dateFormat, setDateFormat] = useState(settings.date_format || 'DD MMM YYYY');
  const [defaultMinStock, setDefaultMinStock] = useState<number>(settings.default_min_stock || 10);

  const [productCategories, setProductCategories] = useState<string[]>(
    settings.product_categories || []
  );
  const [newProdCat, setNewProdCat] = useState('');

  const [assetCategories, setAssetCategories] = useState<string[]>(
    settings.asset_categories || []
  );

  const [saving, setSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [resetting, setResetting] = useState(false);

  // Registered accounts state
  const [accounts, setAccounts] = useState<Array<AuthUser & { created_at?: string }>>([]);
  const [loadingAccounts, setLoadingAccounts] = useState(false);
  const [deleteTargetUser, setDeleteTargetUser] = useState<(AuthUser & { created_at?: string }) | null>(null);
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [accountError, setAccountError] = useState<string | null>(null);

  const loadAccounts = () => {
    setLoadingAccounts(true);
    api.getUsers()
      .then((res) => setAccounts(res.users || []))
      .catch((err) => console.error('Failed to load accounts:', err))
      .finally(() => setLoadingAccounts(false));
  };

  // Load store details & registered accounts
  useEffect(() => {
    api.getStore()
      .then((s) => {
        if (s) {
          setStoreName(s.store_name || '');
          setOwnerName(s.owner_name || '');
          setPhone(s.phone || '');
          setLocation(s.location || '');
        }
      })
      .catch((err) => console.error(err));
    loadAccounts();
  }, [currentUser?.id]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSaveError(null);
    setSaveSuccess(false);

    try {
      // 1. Update store
      await api.updateStore({
        store_name: storeName,
        owner_name: ownerName,
        phone,
        location
      });

      // 2. Update general settings
      await api.updateSettings({
        app_name: appName,
        store_name: storeName,
        currency,
        date_format: dateFormat,
        default_min_stock: defaultMinStock,
        product_categories: productCategories,
        asset_categories: assetCategories
      });

      setSaveSuccess(true);
      onRefreshSettings();
      setTimeout(() => setSaveSuccess(false), 3000);
    } catch (err: any) {
      setSaveError(err.message || 'Error saving settings');
    } finally {
      setSaving(false);
    }
  };

  const addItem = (
    value: string,
    list: string[],
    setList: React.Dispatch<React.SetStateAction<string[]>>,
    clearInput: () => void
  ) => {
    const trimmed = value.trim();
    if (trimmed && !list.includes(trimmed)) {
      setList([...list, trimmed]);
      clearInput();
    }
  };

  const removeItem = (
    itemToRemove: string,
    list: string[],
    setList: React.Dispatch<React.SetStateAction<string[]>>
  ) => {
    setList(list.filter((item) => item !== itemToRemove));
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-4xl mx-auto">
      {/* Title */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">System & Store Settings</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Register store name, contact credentials, currency configuration, and product categories.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onOpenRegisterModal('register')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors shadow-2xs cursor-pointer"
          >
            <UserPlus className="w-3.5 h-3.5 text-blue-600" />
            <span>Register Account</span>
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="inline-flex items-center justify-center gap-2 px-5 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50 transition-colors shadow-xs cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'Saving...' : 'Save Settings'}</span>
          </button>
        </div>
      </div>

      {saveSuccess && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-lg text-xs flex items-center gap-2">
          <Check className="w-4 h-4 text-emerald-600" />
          <span>Settings and store profile saved successfully!</span>
        </div>
      )}

      {saveError && (
        <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-lg text-xs">
          {saveError}
        </div>
      )}

      <form onSubmit={handleSave} className="space-y-6">
        {/* STORE REGISTRATION SECTION */}
        <div className="bg-white p-5 rounded-xl border border-slate-200/90 shadow-2xs space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-2">
            <div>
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Store className="w-4 h-4 text-blue-600" />
                <span>Store Profile & Registration</span>
              </h2>
              <p className="text-xs text-slate-500">
                Official store details and operational address.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Store / Shop Name <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <Building className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  required
                  value={storeName}
                  onChange={(e) => setStoreName(e.target.value)}
                  placeholder="Enter store name"
                  className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 font-semibold text-slate-900"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Manager / Owner Name
              </label>
              <input
                type="text"
                value={ownerName}
                onChange={(e) => setOwnerName(e.target.value)}
                placeholder="Enter manager or owner name"
                className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Phone Number
              </label>
              <div className="relative">
                <Phone className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="Enter phone number"
                  className="w-full pl-8 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                />
              </div>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Store Location / Street
              </label>
              <div className="relative">
                <MapPin className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="Enter store location"
                  className="w-full pl-8 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Core System Parameters */}
        <div className="bg-white p-5 rounded-xl border border-slate-200/90 shadow-2xs space-y-4">
          <h2 className="text-sm font-bold text-slate-900 border-b border-slate-100 pb-2">
            Currency & Date Formats
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Currency
              </label>
              <input
                type="text"
                value={currency}
                onChange={(e) => setCurrency(e.target.value.toUpperCase())}
                placeholder="TZS"
                className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 font-mono"
              />
              <span className="text-[11px] text-slate-400 mt-1 block">
                Currency code (e.g. TZS, USD)
              </span>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Date Format
              </label>
              <select
                value={dateFormat}
                onChange={(e) => setDateFormat(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
              >
                <option value="DD MMM YYYY">DD MMM YYYY (e.g. 29 Oct 2026)</option>
                <option value="YYYY-MM-DD">YYYY-MM-DD (e.g. 2026-10-29)</option>
                <option value="MM/DD/YYYY">MM/DD/YYYY (e.g. 10/29/2026)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Default Safety Stock Threshold
              </label>
              <input
                type="number"
                min="1"
                value={defaultMinStock}
                onChange={(e) => setDefaultMinStock(parseInt(e.target.value, 10) || 10)}
                className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 tabular-nums"
              />
            </div>
          </div>
        </div>

        {/* Product Categories */}
        <div className="bg-white p-5 rounded-xl border border-slate-200/90 shadow-2xs space-y-3">
          <div className="flex items-center justify-between border-b border-slate-100 pb-2">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Product Categories</h2>
              <p className="text-xs text-slate-500">Classify supplements, health formulas, and nutritional products</p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 pt-1">
            {productCategories.map((cat) => (
              <span
                key={cat}
                className="inline-flex items-center gap-1.5 px-3 py-1 bg-slate-100 border border-slate-200 rounded-lg text-xs font-medium text-slate-800"
              >
                <span>{cat}</span>
                <button
                  type="button"
                  onClick={() => removeItem(cat, productCategories, setProductCategories)}
                  className="text-slate-400 hover:text-rose-600 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </span>
            ))}
          </div>

          <div className="flex items-center gap-2 pt-2 max-w-md">
            <input
              type="text"
              value={newProdCat}
              onChange={(e) => setNewProdCat(e.target.value)}
              placeholder="Add new category..."
              className="flex-1 px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
            />
            <button
              type="button"
              onClick={() => addItem(newProdCat, productCategories, setProductCategories, () => setNewProdCat(''))}
              className="px-3 py-1.5 text-xs font-semibold text-blue-600 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add</span>
            </button>
          </div>
        </div>

        {/* Registered Administrator Accounts */}
        <div className="bg-white p-5 rounded-xl border border-slate-200/90 shadow-2xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Users className="w-4 h-4 text-blue-600" />
                <span>Registered Administrator Accounts</span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Delete an existing account or register a new store administrator account.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onOpenRegisterModal('register')}
              className="shrink-0 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Register New Account</span>
            </button>
          </div>

          {accountError && (
            <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-lg text-xs">
              {accountError}
            </div>
          )}

          {loadingAccounts ? (
            <div className="py-4 text-xs text-slate-400">Loading registered accounts...</div>
          ) : accounts.length === 0 ? (
            <div className="py-4 text-xs text-slate-500">No accounts found.</div>
          ) : (
            <div className="divide-y divide-slate-100 border border-slate-200/80 rounded-lg overflow-hidden">
              {accounts.map((acc) => {
                const isCurrent = currentUser?.id === acc.id;
                return (
                  <div
                    key={acc.id}
                    className="px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-white hover:bg-slate-50/70 transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900 truncate">
                        {acc.email || acc.username}
                        {isCurrent && (
                          <span className="ml-2 font-semibold text-blue-600">(Active Session)</span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5 flex items-center gap-2 flex-wrap">
                        <span>{acc.store_name || 'Store Account'}</span>
                        {acc.phone && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono">{acc.phone}</span>
                          </>
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setAccountError(null);
                        setDeleteTargetUser(acc);
                      }}
                      className="shrink-0 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-lg hover:bg-rose-600 hover:text-white transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete Account</span>
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Clean-Start Reset Section */}
        {onResetStoreData && (
          <div className="bg-white p-5 rounded-xl border border-rose-200/80 shadow-2xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <RotateCcw className="w-4 h-4 text-rose-600" />
                <span>Reset Stock &amp; Assets to Zero</span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Resets all stock quantities, office assets, and expiry alerts back to zero while keeping registered user accounts and the product catalog intact.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setConfirmResetOpen(true)}
              className="shrink-0 inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-lg hover:bg-rose-600 hover:text-white transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset to Zero</span>
            </button>
          </div>
        )}
      </form>

      {/* In-App Delete Account Confirmation Modal */}
      {deleteTargetUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-sm p-6 border border-slate-200 space-y-4">
            <div className="w-10 h-10 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center mx-auto">
              <Trash2 className="w-5 h-5" />
            </div>
            <div className="text-center">
              <h3 className="text-base font-bold text-slate-900">Delete Registered Account?</h3>
              <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                Are you sure you want to delete <span className="font-semibold text-slate-800">{deleteTargetUser.email || deleteTargetUser.username}</span>?
                {currentUser?.id === deleteTargetUser.id || accounts.length <= 1
                  ? ' You will be signed out immediately so you can register a new store account. Your product catalog and stock data will stay intact.'
                  : ' This account will permanently lose access to the system.'}
              </p>
            </div>
            <div className="flex items-center gap-3 pt-2">
              <button
                type="button"
                disabled={deletingAccount}
                onClick={() => setDeleteTargetUser(null)}
                className="flex-1 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deletingAccount}
                onClick={async () => {
                  setDeletingAccount(true);
                  setAccountError(null);
                  try {
                    const res = await api.deleteUser(deleteTargetUser.id);
                    setDeleteTargetUser(null);
                    if (res.selfDeleted) {
                      onAccountDeleted?.({ selfDeleted: true, message: res.message });
                    } else {
                      loadAccounts();
                      onAccountDeleted?.({ selfDeleted: false, message: res.message });
                    }
                  } catch (err: any) {
                    setAccountError(err.message || 'Could not delete account.');
                    setDeleteTargetUser(null);
                  } finally {
                    setDeletingAccount(false);
                  }
                }}
                className="flex-1 py-2 text-xs font-semibold text-white bg-rose-600 rounded-lg hover:bg-rose-700 disabled:opacity-50 shadow-xs cursor-pointer"
              >
                {deletingAccount ? 'Deleting...' : 'Delete Account'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* In-App Reset Confirmation Modal */}
      {confirmResetOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-sm p-6 border border-slate-200 space-y-4">
            <div className="w-10 h-10 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center mx-auto">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div className="text-center">
              <h3 className="text-base font-bold text-slate-900">Reset Operational Data to Zero?</h3>
              <p className="text-xs text-slate-500 mt-1">
                All stock quantities, office assets, and alerts will be cleared to zero. Your registered account(s) and product catalog will remain saved.
              </p>
            </div>
            <div className="flex items-center gap-3 pt-2">
              <button
                type="button"
                disabled={resetting}
                onClick={() => setConfirmResetOpen(false)}
                className="flex-1 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={resetting}
                onClick={async () => {
                  if (!onResetStoreData) return;
                  setResetting(true);
                  try {
                    await onResetStoreData();
                    setConfirmResetOpen(false);
                  } finally {
                    setResetting(false);
                  }
                }}
                className="flex-1 py-2 text-xs font-semibold text-white bg-rose-600 rounded-lg hover:bg-rose-700 disabled:opacity-50 shadow-xs cursor-pointer"
              >
                {resetting ? 'Resetting...' : 'Confirm Reset'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
