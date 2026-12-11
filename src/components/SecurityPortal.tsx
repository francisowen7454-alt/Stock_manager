import React, { useState } from 'react';
import {
  ShieldCheck,
  Boxes,
  Layers,
  Printer,
  AlertTriangle,
  CheckCircle2,
  ScanBarcode,
  LogIn
} from 'lucide-react';
import { api } from '../api/client';
import { AuthUser, StoreInfo } from '../types';

interface SecurityPortalProps {
  onAuthenticated: (user: AuthUser, store: StoreInfo | null, token: string) => void;
  storeName?: string;
}

export const SecurityPortal: React.FC<SecurityPortalProps> = ({
  onAuthenticated,
  storeName
}) => {
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const handleGoogleSignIn = async () => {
    setErrorMsg('');
    setSuccessMsg('');
    setLoading(true);
    try {
      const res = await api.signInWithGoogle();
      setSuccessMsg('Signed in with Google. Loading your cloud workspace...');
      onAuthenticated(res.user, res.store, res.token);
    } catch (err: any) {
      const code = err?.code || '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setErrorMsg('Google sign-in was cancelled. Click the button below to try again.');
      } else if (code === 'auth/popup-blocked') {
        setErrorMsg('Your browser blocked the sign-in popup. Please allow popups for this site and try again.');
      } else {
        setErrorMsg(err?.message || 'Unable to sign in with Google. Please try again.');
      }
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
              A secure, cloud-synced inventory platform built for BF Suma health supplement distributors and store
              owners. Manage stock batches, camera barcode scanning, office assets, and 30-day FEFO expiry alerts from
              any device.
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
        </div>

        {/* Right Section: Firebase Google Sign-In Card */}
        <div className="lg:col-span-5">
          <div className="bg-white text-slate-900 rounded-2xl shadow-2xl p-6 sm:p-8 border border-slate-200 space-y-6">
            <div className="flex items-center gap-3 pb-4 border-b border-slate-100">
              <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow-sm">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-slate-900">Store Access</h2>
                <p className="text-xs text-slate-500">Sign in or register your store workspace with Google</p>
              </div>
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

            <div className="space-y-4">
              <button
                type="button"
                disabled={loading}
                onClick={handleGoogleSignIn}
                className="w-full py-3 px-4 bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white font-bold text-sm rounded-xl transition-colors flex items-center justify-center gap-3 shadow-sm cursor-pointer"
              >
                {loading ? (
                  <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                ) : (
                  <svg className="w-5 h-5" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.44a5.5 5.5 0 0 1-2.39 3.61v3h3.87c2.26-2.08 3.57-5.15 3.57-8.64Z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3c-1.07.72-2.44 1.15-4.06 1.15-3.12 0-5.77-2.11-6.71-4.95H1.29v3.1A12 12 0 0 0 12 24Z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.29 14.29A7.2 7.2 0 0 1 4.91 12c0-.79.14-1.56.38-2.29V6.61H1.29A12 12 0 0 0 0 12c0 1.94.46 3.77 1.29 5.39l4-3.1Z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 4.77c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.29 6.61l4 3.1c.94-2.84 3.59-4.94 6.71-4.94Z"
                    />
                  </svg>
                )}
                <span>{loading ? 'Signing in...' : 'Continue with Google'}</span>
              </button>

              <div className="space-y-2.5 pt-2 border-t border-slate-100 text-xs text-slate-600">
                <div className="flex items-start gap-2.5">
                  <LogIn className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                  <p>
                    New users automatically get a private cloud workspace with the 38-item BF Suma catalog starting at
                    zero stock.
                  </p>
                </div>
                <div className="flex items-start gap-2.5">
                  <Printer className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                  <p>
                    All products, stock batches, barcodes, assets, and expiry alerts stay synced across your phone and
                    computer.
                  </p>
                </div>
              </div>
            </div>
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
