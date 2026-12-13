import React, { useState, useEffect } from 'react';
import {
  ShieldCheck,
  Boxes,
  Layers,
  AlertTriangle,
  CheckCircle2,
  ScanBarcode,
  LogIn,
  UserPlus,
  Mail,
  Phone,
  Lock,
  Building,
  KeyRound,
  ArrowRight
} from 'lucide-react';
import { api, AuthStatusResponse } from '../api/client';
import { AuthUser, StoreInfo } from '../types';

interface SecurityPortalProps {
  onAuthenticated: (user: AuthUser, store: StoreInfo | null, token: string) => void;
  storeName?: string;
  authStatus?: AuthStatusResponse | null;
}

export const SecurityPortal: React.FC<SecurityPortalProps> = ({
  onAuthenticated,
  storeName,
  authStatus
}) => {
  const hasRegisteredAccounts = authStatus ? authStatus.isConfigured : true;
  const [mode, setMode] = useState<'login' | 'register'>(hasRegisteredAccounts ? 'login' : 'register');
  const [loginMethod, setLoginMethod] = useState<'password' | 'code'>('password');

  // Password login state
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);

  // Verification code login state
  const [codeChannel, setCodeChannel] = useState<'email' | 'whatsapp'>('email');
  const [codeTarget, setCodeTarget] = useState('');
  const [loginCodeSent, setLoginCodeSent] = useState(false);
  const [loginCodeInput, setLoginCodeInput] = useState('');
  const [loginPreviewCode, setLoginPreviewCode] = useState<string | null>(null);
  const [loginMaskedTarget, setLoginMaskedTarget] = useState<string>('');

  // Registration state
  const [regStoreName, setRegStoreName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regCodeSent, setRegCodeSent] = useState(false);
  const [regCodeInput, setRegCodeInput] = useState('');
  const [regPreviewCode, setRegPreviewCode] = useState<string | null>(null);

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  useEffect(() => {
    if (authStatus && !authStatus.isConfigured) {
      setMode('register');
    }
  }, [authStatus]);

  const switchMode = (nextMode: 'login' | 'register') => {
    setMode(nextMode);
    setErrorMsg('');
    setSuccessMsg('');
  };

  const handlePasswordLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');
    setLoading(true);
    try {
      const res = await api.login({ identifier, password, remember: rememberMe });
      setSuccessMsg(res.message || 'Sign-in successful.');
      onAuthenticated(res.user, res.store, res.token);
    } catch (err: any) {
      if (err?.code === 'NO_ACCOUNT') {
        setMode('register');
      }
      setErrorMsg(err?.message || 'Unable to sign in. Check your credentials and try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleSendLoginCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');
    setLoading(true);
    try {
      const res = await api.sendLoginCode({ channel: codeChannel, target: codeTarget });
      setLoginCodeSent(true);
      setLoginMaskedTarget(res.maskedTarget);
      setLoginPreviewCode(res.deliveryMode === 'preview' && res.previewCode ? res.previewCode : null);
      setSuccessMsg(res.message);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not send verification code.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyLoginCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');
    setLoading(true);
    try {
      const res = await api.verifyLoginCode({
        channel: codeChannel,
        target: codeTarget,
        code: loginCodeInput,
        remember: rememberMe
      });
      setSuccessMsg(res.message);
      onAuthenticated(res.user, res.store, res.token);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Invalid verification code.');
    } finally {
      setLoading(false);
    }
  };

  const handleSendRegisterCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');
    if (!regStoreName.trim()) {
      setErrorMsg('Please enter your store name.');
      return;
    }
    if (regPassword.trim().length < 6) {
      setErrorMsg('Password must be at least 6 characters.');
      return;
    }
    setLoading(true);
    try {
      const res = await api.sendRegisterCode({
        email: regEmail,
        store_name: regStoreName
      });
      setRegCodeSent(true);
      setRegPreviewCode(res.deliveryMode === 'preview' && res.previewCode ? res.previewCode : null);
      setSuccessMsg(res.message);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to send verification code.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');
    setLoading(true);
    try {
      const res = await api.verifyRegister({
        store_name: regStoreName,
        email: regEmail,
        phone: regPhone,
        password: regPassword,
        code: regCodeInput,
        remember: rememberMe
      });
      setSuccessMsg(res.message);
      onAuthenticated(res.user, res.store, res.token);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Registration failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-blue-950 text-slate-100 flex flex-col justify-between p-4 sm:p-6 lg:p-8">
      <div className="w-full max-w-6xl mx-auto my-auto grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        {/* Left Section: System Overview */}
        <div className="lg:col-span-7 space-y-6 py-4">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-bold bg-blue-500/20 text-blue-300 border border-blue-400/30">
            <ShieldCheck className="w-4 h-4 text-blue-400" />
            <span>
              {storeName ? `${storeName} — Authorized Access Portal` : 'Authorized BF Suma Store Management Suite'}
            </span>
          </div>

          <div className="space-y-3">
            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-white leading-tight">
              Stock &amp; Office Assets{' '}
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-400 to-indigo-300">
                Management System
              </span>
            </h1>
            <p className="text-slate-300 text-sm sm:text-base leading-relaxed max-w-2xl">
              A secure, fast inventory platform built for BF Suma health supplement distributors and store owners.
              Manage stock batches, camera barcode scanning, office assets, and 30-day FEFO expiry alerts reliably.
            </p>
          </div>

          {/* System Capabilities */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-2">
            <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-3.5 hover:border-slate-700 transition-colors">
              <div className="w-8 h-8 rounded-lg bg-blue-600/20 text-blue-400 flex items-center justify-center mb-2.5">
                <Boxes className="w-4 h-4" />
              </div>
              <h3 className="text-xs font-bold text-white mb-1">BF Suma Supplement Tracking</h3>
              <p className="text-[11px] text-slate-400 leading-relaxed">
                Tracks genuine BF Suma formulas alphabetically with automatic non-sequential product codes that rotate
                on every stock update.
              </p>
            </div>

            <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-3.5 hover:border-slate-700 transition-colors">
              <div className="w-8 h-8 rounded-lg bg-emerald-600/20 text-emerald-400 flex items-center justify-center mb-2.5">
                <ScanBarcode className="w-4 h-4" />
              </div>
              <h3 className="text-xs font-bold text-white mb-1">Camera Barcode Lookup</h3>
              <p className="text-[11px] text-slate-400 leading-relaxed">
                Scan product barcodes with your phone or laptop camera to check stock, dispense via FEFO, or restock in
                seconds.
              </p>
            </div>

            <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-3.5 hover:border-slate-700 transition-colors">
              <div className="w-8 h-8 rounded-lg bg-rose-600/20 text-rose-400 flex items-center justify-center mb-2.5">
                <AlertTriangle className="w-4 h-4" />
              </div>
              <h3 className="text-xs font-bold text-white mb-1">30-Day FEFO Expiry Watch</h3>
              <p className="text-[11px] text-slate-400 leading-relaxed">
                Dedicated expiry timeline alerts and a 30-day FEFO dashboard monitor to prevent expired product
                distribution.
              </p>
            </div>

            <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-3.5 hover:border-slate-700 transition-colors">
              <div className="w-8 h-8 rounded-lg bg-indigo-600/20 text-indigo-400 flex items-center justify-center mb-2.5">
                <Layers className="w-4 h-4" />
              </div>
              <h3 className="text-xs font-bold text-white mb-1">Assets Register &amp; Print Reports</h3>
              <p className="text-[11px] text-slate-400 leading-relaxed">
                Log office and store equipment alongside clean printable manifests for daily counter audits.
              </p>
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-blue-950/60 border border-blue-800/60 flex items-start gap-3">
            <CheckCircle2 className="w-4 h-4 text-blue-400 shrink-0 mt-0.5" />
            <div>
              <p className="text-xs font-bold text-white">Clean Database Mode (Zero Demo Data)</p>
              <p className="text-[11px] text-slate-300 mt-0.5 leading-relaxed">
                No sample accounts or placeholder records are loaded. Register your store account to manage your actual stock.
              </p>
            </div>
          </div>
        </div>

        {/* Right Section: Sign In / Register Card */}
        <div className="lg:col-span-5">
          <div className="bg-white text-slate-900 rounded-2xl shadow-2xl p-6 sm:p-8 border border-slate-200 space-y-5">
            {/* Mode Switch Tabs */}
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
              <button
                type="button"
                onClick={() => switchMode('login')}
                className={`flex-1 py-2 px-3 rounded-lg text-xs font-bold transition-colors flex items-center justify-center gap-1.5 cursor-pointer ${
                  mode === 'login' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Sign In</span>
              </button>
              <button
                type="button"
                onClick={() => switchMode('register')}
                className={`flex-1 py-2 px-3 rounded-lg text-xs font-bold transition-colors flex items-center justify-center gap-1.5 cursor-pointer ${
                  mode === 'register' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Register Account</span>
              </button>
            </div>

            {errorMsg && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            {successMsg && (
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800 flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>{successMsg}</span>
              </div>
            )}

            {/* LOGIN MODE */}
            {mode === 'login' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <div>
                    <h2 className="text-base font-bold text-slate-900">Store Sign In</h2>
                    <p className="text-xs text-slate-500">
                      {authStatus?.registeredEmailHint
                        ? `Registered: ${authStatus.registeredEmailHint}`
                        : 'Access your store inventory workspace'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setLoginMethod(loginMethod === 'password' ? 'code' : 'password');
                      setErrorMsg('');
                      setSuccessMsg('');
                    }}
                    className="text-[11px] font-semibold text-blue-600 hover:text-blue-800 underline cursor-pointer"
                  >
                    {loginMethod === 'password' ? 'Use 6-digit code' : 'Use password'}
                  </button>
                </div>

                {loginMethod === 'password' ? (
                  <form onSubmit={handlePasswordLogin} className="space-y-3.5">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Email or WhatsApp Number
                      </label>
                      <div className="relative">
                        <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          required
                          value={identifier}
                          onChange={(e) => setIdentifier(e.target.value)}
                          placeholder="owner@store.com or +255712345678"
                          className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 focus:bg-white"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Password</label>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="password"
                          required
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="Enter your password"
                          className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 focus:bg-white"
                        />
                      </div>
                    </div>

                    <label className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={rememberMe}
                        onChange={(e) => setRememberMe(e.target.checked)}
                        className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                      />
                      <span>Keep me signed in on this device</span>
                    </label>

                    <button
                      type="submit"
                      disabled={loading}
                      className="w-full py-2.5 px-4 bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white font-bold text-xs rounded-xl transition-colors flex items-center justify-center gap-2 shadow-sm cursor-pointer"
                    >
                      <LogIn className="w-4 h-4" />
                      <span>{loading ? 'Signing in...' : 'Sign In'}</span>
                    </button>
                  </form>
                ) : !loginCodeSent ? (
                  <form onSubmit={handleSendLoginCode} className="space-y-3.5">
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setCodeChannel('email')}
                        className={`py-2 px-3 rounded-lg border text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${
                          codeChannel === 'email'
                            ? 'bg-blue-50 border-blue-300 text-blue-700'
                            : 'bg-white border-slate-200 text-slate-600'
                        }`}
                      >
                        <Mail className="w-3.5 h-3.5" />
                        <span>Email</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setCodeChannel('whatsapp')}
                        className={`py-2 px-3 rounded-lg border text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${
                          codeChannel === 'whatsapp'
                            ? 'bg-emerald-50 border-emerald-300 text-emerald-700'
                            : 'bg-white border-slate-200 text-slate-600'
                        }`}
                      >
                        <Phone className="w-3.5 h-3.5" />
                        <span>WhatsApp</span>
                      </button>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        {codeChannel === 'email' ? 'Registered Email Address' : 'Registered WhatsApp Number'}
                      </label>
                      <input
                        type={codeChannel === 'email' ? 'email' : 'tel'}
                        required
                        value={codeTarget}
                        onChange={(e) => setCodeTarget(e.target.value)}
                        placeholder={codeChannel === 'email' ? 'owner@store.com' : '+255712345678'}
                        className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 focus:bg-white"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={loading}
                      className="w-full py-2.5 px-4 bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-bold text-xs rounded-xl transition-colors flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <KeyRound className="w-4 h-4" />
                      <span>{loading ? 'Sending code...' : 'Send 6-Digit Verification Code'}</span>
                    </button>
                  </form>
                ) : (
                  <form onSubmit={handleVerifyLoginCode} className="space-y-3.5">
                    {loginPreviewCode && (
                      <div className="p-2.5 bg-blue-50 border border-blue-200 rounded-lg text-xs text-blue-900">
                        Verification code for <strong>{loginMaskedTarget}</strong>:{' '}
                        <span className="font-mono font-bold tracking-widest">{loginPreviewCode}</span>
                      </div>
                    )}
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Enter 6-Digit Code
                      </label>
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        required
                        value={loginCodeInput}
                        onChange={(e) => setLoginCodeInput(e.target.value.replace(/\D/g, ''))}
                        placeholder="000000"
                        className="w-full px-3 py-2 text-sm text-center tracking-widest font-mono font-bold bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                      />
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setLoginCodeSent(false);
                          setLoginCodeInput('');
                        }}
                        className="px-3 py-2 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                      >
                        Back
                      </button>
                      <button
                        type="submit"
                        disabled={loading}
                        className="flex-1 py-2.5 px-4 bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white font-bold text-xs rounded-xl transition-colors cursor-pointer"
                      >
                        {loading ? 'Verifying...' : 'Verify & Sign In'}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            )}

            {/* REGISTER MODE */}
            {mode === 'register' && (
              <div className="space-y-4">
                <div className="border-b border-slate-100 pb-3">
                  <h2 className="text-base font-bold text-slate-900">Register Store Account</h2>
                  <p className="text-xs text-slate-500">
                    {regCodeSent
                      ? 'Enter the 6-digit verification code sent to your email'
                      : 'Create your administrator account to manage inventory'}
                  </p>
                </div>

                {!regCodeSent ? (
                  <form onSubmit={handleSendRegisterCode} className="space-y-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Store / Shop Name <span className="text-rose-500">*</span>
                      </label>
                      <div className="relative">
                        <Building className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          required
                          value={regStoreName}
                          onChange={(e) => setRegStoreName(e.target.value)}
                          placeholder="e.g. BF Suma Health Store"
                          className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 focus:bg-white"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Email Address <span className="text-rose-500">*</span>
                      </label>
                      <div className="relative">
                        <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="email"
                          required
                          value={regEmail}
                          onChange={(e) => setRegEmail(e.target.value)}
                          placeholder="owner@store.com"
                          className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 focus:bg-white"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        WhatsApp Phone Number <span className="text-rose-500">*</span>
                      </label>
                      <div className="relative">
                        <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="tel"
                          required
                          value={regPhone}
                          onChange={(e) => setRegPhone(e.target.value)}
                          placeholder="+255712345678"
                          className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 focus:bg-white"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Password <span className="text-rose-500">*</span>
                      </label>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="password"
                          required
                          minLength={6}
                          value={regPassword}
                          onChange={(e) => setRegPassword(e.target.value)}
                          placeholder="Minimum 6 characters"
                          className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 focus:bg-white"
                        />
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={loading}
                      className="w-full py-2.5 px-4 bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-bold text-xs rounded-xl transition-colors flex items-center justify-center gap-2 shadow-sm cursor-pointer"
                    >
                      <span>{loading ? 'Sending Verification Code...' : 'Continue & Verify Email'}</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </form>
                ) : (
                  <form onSubmit={handleVerifyRegister} className="space-y-3.5">
                    {regPreviewCode && (
                      <div className="p-3 bg-blue-50 border border-blue-200 rounded-lg text-xs text-blue-900">
                        Preview Verification Code:{' '}
                        <span className="font-mono font-bold tracking-widest">{regPreviewCode}</span>
                      </div>
                    )}

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        6-Digit Verification Code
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
                          setErrorMsg('');
                        }}
                        className="px-3 py-2 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                      >
                        Edit Details
                      </button>
                      <button
                        type="submit"
                        disabled={loading}
                        className="flex-1 py-2.5 px-4 bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white font-bold text-xs rounded-xl transition-colors cursor-pointer"
                      >
                        {loading ? 'Creating Account...' : 'Verify & Create Account'}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Footer */}
      <footer className="w-full max-w-6xl mx-auto pt-6 pb-2 text-center border-t border-slate-800/70 mt-6">
        <p className="text-xs text-slate-400">developed by OwenDeveloper@2026c</p>
      </footer>
    </div>
  );
};
