import React, { useState, useEffect } from 'react';
import {
  X,
  Check,
  Store,
  Building,
  Phone,
  MapPin,
  Trash2,
  UserPlus,
  LogIn,
  Mail,
  Lock,
  ArrowRight
} from 'lucide-react';
import { api } from '../api/client';
import { AuthUser, StoreInfo } from '../types';

interface RegisterModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: AuthUser | null;
  onLoginSuccess: (user: AuthUser, token: string, store?: StoreInfo | null) => void;
  currentStore: StoreInfo | null;
  onStoreUpdated: () => void;
  initialTab?: 'store' | 'register' | 'login' | 'accounts';
  onAccountDeleted?: (result: { selfDeleted: boolean; message: string }) => void;
}

export const RegisterModal: React.FC<RegisterModalProps> = ({
  isOpen,
  onClose,
  currentUser,
  onLoginSuccess,
  currentStore,
  onStoreUpdated,
  initialTab = 'store',
  onAccountDeleted
}) => {
  const [activeTab, setActiveTab] = useState<'store' | 'register' | 'login' | 'accounts'>(initialTab);

  // Store Profile form
  const [storeName, setStoreName] = useState(currentStore?.store_name || '');
  const [ownerName, setOwnerName] = useState(currentStore?.owner_name || '');
  const [phone, setPhone] = useState(currentStore?.phone || '');
  const [location, setLocation] = useState(currentStore?.location || '');

  // Register new account form
  const [regStoreName, setRegStoreName] = useState(currentStore?.store_name || '');
  const [regEmail, setRegEmail] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regCodeSent, setRegCodeSent] = useState(false);
  const [regCodeInput, setRegCodeInput] = useState('');
  const [regPreviewCode, setRegPreviewCode] = useState<string | null>(null);

  // Switch account login form
  const [loginIdentifier, setLoginIdentifier] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Manage accounts state
  const [accounts, setAccounts] = useState<Array<AuthUser & { created_at?: string }>>([]);
  const [loadingAccounts, setLoadingAccounts] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  const loadAccounts = () => {
    setLoadingAccounts(true);
    api.getUsers()
      .then((res) => setAccounts(res.users || []))
      .catch((err: any) => setError(err.message || 'Could not load registered accounts.'))
      .finally(() => setLoadingAccounts(false));
  };

  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
      setConfirmDeleteId(null);
      setError(null);
      setSuccessMsg(null);
      setRegCodeSent(false);
      setRegCodeInput('');
      setRegPreviewCode(null);
      setLoginIdentifier('');
      setLoginPassword('');
    }
    if (isOpen && currentStore) {
      setStoreName(currentStore.store_name || '');
      setOwnerName(currentStore.owner_name || '');
      setPhone(currentStore.phone || '');
      setLocation(currentStore.location || '');
      setRegStoreName(currentStore.store_name || '');
    }
  }, [isOpen, currentStore, initialTab]);

  useEffect(() => {
    if (isOpen && activeTab === 'accounts') {
      loadAccounts();
    }
  }, [isOpen, activeTab]);

  if (!isOpen) return null;

  const clearFeedback = () => {
    setError(null);
    setSuccessMsg(null);
  };

  const handleSaveStore = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    clearFeedback();

    try {
      await api.updateStore({
        store_name: storeName,
        owner_name: ownerName,
        phone,
        location
      });
      setSuccessMsg('Store information saved successfully.');
      onStoreUpdated();
      setTimeout(() => setSuccessMsg(null), 3000);
    } catch (err: any) {
      setError(err.message || 'Error saving store details.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendRegisterCode = async (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();
    if (!regStoreName.trim()) {
      setError('Store name is required.');
      return;
    }
    if (regPassword.trim().length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await api.sendRegisterCode({
        email: regEmail,
        store_name: regStoreName
      });
      setRegCodeSent(true);
      setRegPreviewCode(res.deliveryMode === 'preview' && res.previewCode ? res.previewCode : null);
      setSuccessMsg(res.message);
    } catch (err: any) {
      setError(err.message || 'Could not send verification code.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();
    setSubmitting(true);
    try {
      const res = await api.verifyRegister({
        store_name: regStoreName,
        email: regEmail,
        phone: regPhone,
        password: regPassword,
        code: regCodeInput,
        remember: true
      });
      setSuccessMsg(`Account created and signed in as ${res.user.email}.`);
      onLoginSuccess(res.user, res.token, res.store);
      setTimeout(() => {
        onClose();
      }, 600);
    } catch (err: any) {
      setError(err.message || 'Verification failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSwitchAccountLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();
    setSubmitting(true);
    try {
      const res = await api.login({
        identifier: loginIdentifier,
        password: loginPassword,
        remember: true
      });
      setSuccessMsg(`Signed in as ${res.user.email}.`);
      onLoginSuccess(res.user, res.token, res.store);
      setTimeout(() => {
        onClose();
      }, 600);
    } catch (err: any) {
      setError(err.message || 'Sign in failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden border border-slate-200 flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-900 text-white">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-600 flex items-center justify-center text-white shadow-md shadow-blue-500/20">
              <Store className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">Store Profile &amp; Account Access</h2>
              <p className="text-xs text-slate-300">Manage store details and administrator accounts</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1.5 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab switcher */}
        <div className="flex border-b border-slate-200 bg-slate-50 px-4 pt-3 gap-2 overflow-x-auto">
          <button
            type="button"
            onClick={() => {
              setActiveTab('store');
              clearFeedback();
            }}
            className={`pb-2.5 px-2.5 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'store'
                ? 'border-blue-600 text-blue-700'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            Store Profile
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('register');
              clearFeedback();
            }}
            className={`pb-2.5 px-2.5 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'register'
                ? 'border-blue-600 text-blue-700'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            Register Account
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('login');
              clearFeedback();
            }}
            className={`pb-2.5 px-2.5 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'login'
                ? 'border-blue-600 text-blue-700'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            Switch Account
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('accounts');
              clearFeedback();
            }}
            className={`pb-2.5 px-2.5 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'accounts'
                ? 'border-blue-600 text-blue-700'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            Manage Accounts
          </button>
        </div>

        {/* Content area */}
        <div className="p-6 space-y-4 overflow-y-auto flex-1">
          {error && (
            <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-lg">
              {error}
            </div>
          )}
          {successMsg && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs rounded-lg flex items-center gap-2">
              <Check className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          {/* TAB 1: STORE PROFILE */}
          {activeTab === 'store' && (
            <form onSubmit={handleSaveStore} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Store / Shop Name <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <Building className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    value={storeName}
                    onChange={(e) => setStoreName(e.target.value)}
                    placeholder="Enter store name"
                    className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                  />
                </div>
                <span className="text-[11px] text-slate-400 mt-1 block">
                  Appears on the dashboard header, printed reports, and sidebar.
                </span>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Owner / Store Manager Name
                </label>
                <input
                  type="text"
                  value={ownerName}
                  onChange={(e) => setOwnerName(e.target.value)}
                  placeholder="Enter owner or manager name"
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    WhatsApp Phone Number
                  </label>
                  <div className="relative">
                    <Phone className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="Include country code"
                      className="w-full pl-8 pr-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Store Location / City
                  </label>
                  <div className="relative">
                    <MapPin className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={location}
                      onChange={(e) => setLocation(e.target.value)}
                      placeholder="Enter city or location"
                      className="w-full pl-8 pr-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                    />
                  </div>
                </div>
              </div>

              <div className="pt-2 flex justify-end">
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-2 px-5 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50 transition-colors shadow-xs cursor-pointer"
                >
                  <Check className="w-4 h-4" />
                  <span>{submitting ? 'Saving...' : 'Save Store Profile'}</span>
                </button>
              </div>
            </form>
          )}

          {/* TAB 2: REGISTER NEW ACCOUNT */}
          {activeTab === 'register' && (
            <div className="space-y-4">
              <p className="text-xs text-slate-600 leading-relaxed">
                Register an additional store administrator account with verified email credentials.
              </p>

              {!regCodeSent ? (
                <form onSubmit={handleSendRegisterCode} className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Store Name <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={regStoreName}
                      onChange={(e) => setRegStoreName(e.target.value)}
                      placeholder="BF Suma Health Store"
                      className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Email Address <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <Mail className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="email"
                        required
                        value={regEmail}
                        onChange={(e) => setRegEmail(e.target.value)}
                        placeholder="admin@store.com"
                        className="w-full pl-8 pr-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      WhatsApp Phone <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <Phone className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="tel"
                        required
                        value={regPhone}
                        onChange={(e) => setRegPhone(e.target.value)}
                        placeholder="+255712345678"
                        className="w-full pl-8 pr-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Password <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <Lock className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="password"
                        required
                        minLength={6}
                        value={regPassword}
                        onChange={(e) => setRegPassword(e.target.value)}
                        placeholder="Minimum 6 characters"
                        className="w-full pl-8 pr-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full py-2.5 px-4 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-bold text-xs rounded-lg transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <span>{submitting ? 'Sending Code...' : 'Send Verification Code'}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </form>
              ) : (
                <form onSubmit={handleVerifyRegister} className="space-y-3">
                  {regPreviewCode && (
                    <div className="p-3 bg-blue-50 border border-blue-200 rounded-lg text-xs text-blue-900">
                      Preview Verification Code:{' '}
                      <span className="font-mono font-bold tracking-widest">{regPreviewCode}</span>
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Enter 6-Digit Email Code
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      required
                      value={regCodeInput}
                      onChange={(e) => setRegCodeInput(e.target.value.replace(/\D/g, ''))}
                      placeholder="000000"
                      className="w-full px-3 py-2 text-sm text-center tracking-widest font-mono font-bold bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                    />
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setRegCodeSent(false);
                        setRegCodeInput('');
                      }}
                      className="px-3 py-2 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                    >
                      Back
                    </button>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="flex-1 py-2.5 px-4 bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white font-bold text-xs rounded-lg transition-colors cursor-pointer"
                    >
                      {submitting ? 'Verifying...' : 'Verify & Create Account'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}

          {/* TAB 3: SWITCH ACCOUNT */}
          {activeTab === 'login' && (
            <div className="space-y-4">
              {currentUser && (
                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl text-xs space-y-1">
                  <div className="text-slate-500">Currently signed in as</div>
                  <div className="font-bold text-slate-900">{currentUser.email}</div>
                  <div className="text-[11px] text-slate-500">
                    {currentUser.store_name || 'BF Suma Health Store'}
                  </div>
                </div>
              )}

              <form onSubmit={handleSwitchAccountLogin} className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Email or WhatsApp Number
                  </label>
                  <input
                    type="text"
                    required
                    value={loginIdentifier}
                    onChange={(e) => setLoginIdentifier(e.target.value)}
                    placeholder="owner@store.com or +255712345678"
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Password</label>
                  <input
                    type="password"
                    required
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    placeholder="Enter password"
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                  />
                </div>
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-2.5 px-4 bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white font-bold text-xs rounded-lg transition-colors flex items-center justify-center gap-2 shadow-xs cursor-pointer"
                >
                  <LogIn className="w-4 h-4" />
                  <span>{submitting ? 'Signing In...' : 'Switch to Account'}</span>
                </button>
              </form>
            </div>
          )}

          {/* TAB 4: MANAGE & DELETE ACCOUNTS */}
          {activeTab === 'accounts' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-3">
                <p className="text-xs text-slate-600">
                  Remove an existing account or register a new administrator account.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('register');
                    clearFeedback();
                  }}
                  className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>Register New</span>
                </button>
              </div>

              {loadingAccounts ? (
                <div className="py-6 text-center text-xs text-slate-400">Loading accounts...</div>
              ) : accounts.length === 0 ? (
                <div className="py-6 text-center text-xs text-slate-500">No registered accounts found.</div>
              ) : (
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                  {accounts.map((acc) => {
                    const isCurrent = currentUser?.id === acc.id;
                    const isConfirming = confirmDeleteId === acc.id;
                    return (
                      <div key={acc.id} className="p-3.5 bg-white space-y-2.5">
                        <div className="flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-slate-900 truncate">
                              {acc.email || acc.username}
                              {isCurrent && (
                                <span className="ml-1.5 font-semibold text-blue-600">(Active)</span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-500 truncate mt-0.5">
                              {acc.store_name || 'Store Account'}
                              {acc.phone ? ` · ${acc.phone}` : ''}
                            </div>
                          </div>
                          {!isConfirming && (
                            <button
                              type="button"
                              onClick={() => {
                                clearFeedback();
                                setConfirmDeleteId(acc.id);
                              }}
                              className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-lg hover:bg-rose-600 hover:text-white transition-colors whitespace-nowrap cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Delete</span>
                            </button>
                          )}
                        </div>

                        {isConfirming && (
                          <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 space-y-2">
                            <p className="text-[11px] text-rose-800 leading-relaxed">
                              {isCurrent
                                ? 'Deleting this account will sign you out immediately. Your product catalog and stock records will remain saved in the store database.'
                                : 'Permanently delete this administrator account?'}
                            </p>
                            <div className="flex items-center justify-end gap-2">
                              <button
                                type="button"
                                disabled={submitting}
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-3 py-1 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                disabled={submitting}
                                onClick={async () => {
                                  setSubmitting(true);
                                  clearFeedback();
                                  try {
                                    const res = await api.deleteUser(acc.id);
                                    setConfirmDeleteId(null);
                                    if (res.selfDeleted) {
                                      onAccountDeleted?.({ selfDeleted: true, message: res.message });
                                      onClose();
                                    } else {
                                      setSuccessMsg(res.message);
                                      loadAccounts();
                                      onAccountDeleted?.({ selfDeleted: false, message: res.message });
                                    }
                                  } catch (err: any) {
                                    setError(err.message || 'Could not delete account.');
                                  } finally {
                                    setSubmitting(false);
                                  }
                                }}
                                className="px-3 py-1 text-xs font-semibold text-white bg-rose-600 rounded-md hover:bg-rose-700 disabled:opacity-50 cursor-pointer"
                              >
                                {submitting ? 'Deleting...' : 'Confirm Delete'}
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
