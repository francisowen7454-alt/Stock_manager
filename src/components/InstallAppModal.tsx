import React, { useState } from 'react';
import {
  X,
  Download,
  Monitor,
  Laptop,
  Smartphone,
  CheckCircle2,
  Share,
  PlusSquare,
  Sparkles,
  Pin,
  Copy,
  Check,
  ExternalLink,
  ShieldCheck,
  Compass,
  ArrowRight
} from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface InstallAppModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const InstallAppModal: React.FC<InstallAppModalProps> = ({ isOpen, onClose }) => {
  const { isInstallable, isInstalled, isIOS, isMac, isWindows, isAndroid, install } = usePWAInstall();
  const [activeTab, setActiveTab] = useState<'windows' | 'mac' | 'android' | 'ios'>(
    isIOS ? 'ios' : isAndroid ? 'android' : isMac ? 'mac' : 'windows'
  );
  const [installing, setInstalling] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);

  if (!isOpen) return null;

  const currentUrl = window.location.href;

  const handleDirectInstall = async () => {
    setInstalling(true);
    try {
      await install();
    } finally {
      setInstalling(false);
    }
  };

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(currentUrl);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 2500);
    } catch {
      // Fallback
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 2500);
    }
  };

  // Detected device label
  const isCurrentDevice = (tab: 'windows' | 'mac' | 'android' | 'ios') => {
    if (tab === 'windows' && isWindows) return true;
    if (tab === 'mac' && isMac) return true;
    if (tab === 'android' && isAndroid) return true;
    if (tab === 'ios' && isIOS) return true;
    return false;
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-xs">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl overflow-hidden border border-slate-200 animate-in fade-in zoom-in-95 duration-150 flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-900 text-white shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-600 flex items-center justify-center text-white shadow-md shadow-blue-500/20 shrink-0">
              <Download className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-white">Install & Pin Web App</h2>
                <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-blue-500/30 text-blue-200 border border-blue-400/30">
                  <Pin className="w-3 h-3" /> Native Experience
                </span>
              </div>
              <p className="text-xs text-slate-300">
                Setup guide for Windows Taskbar, Mac Dock, Android & iPhone Home Screen
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1.5 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-5 sm:p-6 space-y-5 overflow-y-auto flex-1 text-slate-800">
          {/* Direct Install CTA banner if browser supports native prompt */}
          {isInstallable && !isInstalled && (
            <div className="p-4 rounded-xl bg-gradient-to-r from-blue-600 via-indigo-600 to-blue-700 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm border border-blue-500">
              <div className="space-y-0.5">
                <div className="text-sm font-bold flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-amber-300" />
                  <span>One-Click Desktop / Mobile Install Ready</span>
                </div>
                <p className="text-xs text-blue-100">
                  Your browser supports direct installation. Click to create a standalone desktop or mobile icon immediately.
                </p>
              </div>
              <button
                onClick={handleDirectInstall}
                disabled={installing}
                className="px-4 py-2 bg-white text-blue-700 font-bold text-xs rounded-lg hover:bg-blue-50 transition-colors shrink-0 shadow-sm cursor-pointer self-start sm:self-auto flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{installing ? 'Installing...' : 'Install Now'}</span>
              </button>
            </div>
          )}

          {isInstalled && (
            <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 flex items-center gap-3">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
              <div className="text-xs">
                <span className="font-bold block text-emerald-950">Application Installed in Standalone Mode</span>
                <span>You are currently running Stock Management as a native web application!</span>
              </div>
            </div>
          )}

          {/* Quick Copy Link Bar for Multi-Device Setup */}
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="text-xs text-slate-600 flex items-center gap-2">
              <Compass className="w-4 h-4 text-blue-600 shrink-0" />
              <span>
                Want to open and install on your phone or another PC? <strong>Copy the direct link:</strong>
              </span>
            </div>
            <button
              onClick={handleCopyUrl}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-semibold text-slate-700 hover:bg-slate-100 hover:text-slate-900 transition-colors shrink-0 cursor-pointer shadow-2xs"
            >
              {copiedUrl ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  <span className="text-emerald-700">Copied to Clipboard!</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-slate-500" />
                  <span>Copy App Link</span>
                </>
              )}
            </button>
          </div>

          {/* Device Tabs */}
          <div>
            <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2 flex items-center justify-between">
              <span>Choose Your Operating System:</span>
              <span className="text-[11px] font-normal text-slate-400">Step-by-step pinning instructions</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 p-1 bg-slate-100 rounded-xl">
              <button
                onClick={() => setActiveTab('windows')}
                className={`flex items-center justify-center gap-1.5 py-2 px-2 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
                  activeTab === 'windows'
                    ? 'bg-white text-blue-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Monitor className="w-3.5 h-3.5" />
                <span>Windows PC</span>
                {isCurrentDevice('windows') && (
                  <span className="w-1.5 h-1.5 rounded-full bg-blue-600 ml-0.5" title="Your current device" />
                )}
              </button>
              <button
                onClick={() => setActiveTab('mac')}
                className={`flex items-center justify-center gap-1.5 py-2 px-2 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
                  activeTab === 'mac'
                    ? 'bg-white text-blue-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Laptop className="w-3.5 h-3.5" />
                <span>MacBook / macOS</span>
                {isCurrentDevice('mac') && (
                  <span className="w-1.5 h-1.5 rounded-full bg-blue-600 ml-0.5" title="Your current device" />
                )}
              </button>
              <button
                onClick={() => setActiveTab('android')}
                className={`flex items-center justify-center gap-1.5 py-2 px-2 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
                  activeTab === 'android'
                    ? 'bg-white text-blue-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Smartphone className="w-3.5 h-3.5" />
                <span>Android Phone</span>
                {isCurrentDevice('android') && (
                  <span className="w-1.5 h-1.5 rounded-full bg-blue-600 ml-0.5" title="Your current device" />
                )}
              </button>
              <button
                onClick={() => setActiveTab('ios')}
                className={`flex items-center justify-center gap-1.5 py-2 px-2 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
                  activeTab === 'ios'
                    ? 'bg-white text-blue-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Smartphone className="w-3.5 h-3.5" />
                <span>iPhone / iPad</span>
                {isCurrentDevice('ios') && (
                  <span className="w-1.5 h-1.5 rounded-full bg-blue-600 ml-0.5" title="Your current device" />
                )}
              </button>
            </div>
          </div>

          {/* Device Detailed Guide Container */}
          <div className="space-y-4">
            {/* WINDOWS PC TAB */}
            {activeTab === 'windows' && (
              <div className="space-y-3.5 animate-in fade-in duration-200">
                <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                  <div className="flex items-center gap-2">
                    <Monitor className="w-4 h-4 text-blue-600" />
                    <span className="text-sm font-bold text-slate-900">Windows 10 & Windows 11</span>
                  </div>
                  <span className="text-[11px] font-semibold text-blue-700 bg-blue-50 px-2.5 py-0.5 rounded-full border border-blue-200">
                    Chrome or Microsoft Edge
                  </span>
                </div>

                {/* Step 1 */}
                <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-3.5 space-y-1.5">
                  <div className="flex items-center gap-2">
                    <span className="w-5 h-5 rounded-full bg-blue-600 text-white font-bold text-[11px] flex items-center justify-center shrink-0">
                      1
                    </span>
                    <h4 className="text-xs font-bold text-slate-900">Install to Windows System</h4>
                  </div>
                  <p className="text-xs text-slate-600 pl-7 leading-relaxed">
                    In <strong>Google Chrome</strong> or <strong>Microsoft Edge</strong>, look at the right side of the address bar at the top:
                    click the <strong>Install App</strong> icon (or click the three dots menu <strong>⋮ &gt; Apps &gt; Install Stock Management</strong>).
                    Click <strong>Install</strong> in the dialog.
                  </p>
                </div>

                {/* Step 2: Pin to Taskbar */}
                <div className="bg-blue-50/70 border border-blue-200/90 rounded-xl p-3.5 space-y-1.5">
                  <div className="flex items-center gap-2">
                    <span className="w-5 h-5 rounded-full bg-blue-700 text-white font-bold text-[11px] flex items-center justify-center shrink-0">
                      2
                    </span>
                    <div className="flex items-center gap-1.5">
                      <h4 className="text-xs font-bold text-blue-950">Pin to Taskbar (Permanent Docking)</h4>
                      <Pin className="w-3.5 h-3.5 text-blue-700" />
                    </div>
                  </div>
                  <p className="text-xs text-blue-900 pl-7 leading-relaxed">
                    Once the standalone app window opens, locate the blue <strong>Stock Management</strong> icon on your bottom <strong>Windows Taskbar</strong>.
                    <strong> Right-click</strong> the icon and select <strong className="text-blue-950">"Pin to taskbar"</strong>.
                    Now the app will always remain on your taskbar for immediate 1-click launch even after closing!
                  </p>
                </div>

                {/* Step 3: Pin to Start Menu */}
                <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-3.5 space-y-1.5">
                  <div className="flex items-center gap-2">
                    <span className="w-5 h-5 rounded-full bg-slate-700 text-white font-bold text-[11px] flex items-center justify-center shrink-0">
                      3
                    </span>
                    <h4 className="text-xs font-bold text-slate-900">Pin to Start Menu & Desktop</h4>
                  </div>
                  <p className="text-xs text-slate-600 pl-7 leading-relaxed">
                    Press the Windows key to open the <strong>Start Menu</strong>, search for <strong>Stock Management</strong>, right-click it and choose <strong>"Pin to Start"</strong>. You can also drag the icon onto your Desktop for a desktop shortcut.
                  </p>
                </div>
              </div>
            )}

            {/* MACBOOK / MACOS TAB */}
            {activeTab === 'mac' && (
              <div className="space-y-3.5 animate-in fade-in duration-200">
                <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                  <div className="flex items-center gap-2">
                    <Laptop className="w-4 h-4 text-blue-600" />
                    <span className="text-sm font-bold text-slate-900">Apple Mac & MacBook (macOS)</span>
                  </div>
                  <span className="text-[11px] font-semibold text-indigo-700 bg-indigo-50 px-2.5 py-0.5 rounded-full border border-indigo-200">
                    Safari or Chrome
                  </span>
                </div>

                {/* Step 1: Safari or Chrome install */}
                <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-3.5 space-y-1.5">
                  <div className="flex items-center gap-2">
                    <span className="w-5 h-5 rounded-full bg-blue-600 text-white font-bold text-[11px] flex items-center justify-center shrink-0">
                      1
                    </span>
                    <h4 className="text-xs font-bold text-slate-900">Add to Dock via Safari or Chrome</h4>
                  </div>
                  <div className="text-xs text-slate-600 pl-7 space-y-1 leading-relaxed">
                    <p>
                      <strong>In Apple Safari (macOS Sonoma 14+):</strong> In the top Mac menu bar, click <strong>File &gt; Add to Dock...</strong>, then click <strong>Add</strong>.
                    </p>
                    <p>
                      <strong>In Google Chrome / Brave:</strong> Click the <strong>Install</strong> icon in the address bar (or Menu <strong>⋮ &gt; Save and share &gt; Install Stock Management</strong>).
                    </p>
                  </div>
                </div>

                {/* Step 2: Keep in Dock */}
                <div className="bg-blue-50/70 border border-blue-200/90 rounded-xl p-3.5 space-y-1.5">
                  <div className="flex items-center gap-2">
                    <span className="w-5 h-5 rounded-full bg-blue-700 text-white font-bold text-[11px] flex items-center justify-center shrink-0">
                      2
                    </span>
                    <div className="flex items-center gap-1.5">
                      <h4 className="text-xs font-bold text-blue-950">Pin & Keep in macOS Dock</h4>
                      <Pin className="w-3.5 h-3.5 text-blue-700" />
                    </div>
                  </div>
                  <p className="text-xs text-blue-900 pl-7 leading-relaxed">
                    Once the app icon appears in your Mac Dock, <strong>right-click (or two-finger tap)</strong> the icon &gt; hover over <strong>Options</strong> &gt; check <strong className="text-blue-950">"Keep in Dock"</strong>.
                    It will permanently sit on your Dock just like Slack, Excel, or Safari!
                  </p>
                </div>

                {/* Step 3: Spotlight & Launchpad */}
                <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-3.5 space-y-1.5">
                  <div className="flex items-center gap-2">
                    <span className="w-5 h-5 rounded-full bg-slate-700 text-white font-bold text-[11px] flex items-center justify-center shrink-0">
                      3
                    </span>
                    <h4 className="text-xs font-bold text-slate-900">Launch via Spotlight or Launchpad</h4>
                  </div>
                  <p className="text-xs text-slate-600 pl-7 leading-relaxed">
                    The app is automatically indexed in macOS <strong>Launchpad</strong>. You can press <kbd className="px-1.5 py-0.5 bg-slate-200 text-slate-800 font-mono rounded text-[10px]">Cmd + Space</kbd> at any time, type <em>"Stock Management"</em>, and press Enter to launch instantly.
                  </p>
                </div>
              </div>
            )}

            {/* ANDROID TAB */}
            {activeTab === 'android' && (
              <div className="space-y-3.5 animate-in fade-in duration-200">
                <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                  <div className="flex items-center gap-2">
                    <Smartphone className="w-4 h-4 text-emerald-600" />
                    <span className="text-sm font-bold text-slate-900">Android Phones & Tablets</span>
                  </div>
                  <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200">
                    Google Chrome / Samsung Internet
                  </span>
                </div>

                {/* Step 1 */}
                <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-3.5 space-y-1.5">
                  <div className="flex items-center gap-2">
                    <span className="w-5 h-5 rounded-full bg-emerald-600 text-white font-bold text-[11px] flex items-center justify-center shrink-0">
                      1
                    </span>
                    <h4 className="text-xs font-bold text-slate-900">Install via Chrome Menu</h4>
                  </div>
                  <p className="text-xs text-slate-600 pl-7 leading-relaxed">
                    Open this app in <strong>Chrome</strong> on your Android phone. Tap the <strong>three vertical dots (⋮)</strong> in the top-right corner &gt; select <strong className="text-slate-900">"Install app"</strong> (or "Add to Home screen") &gt; tap <strong>Install</strong>.
                  </p>
                </div>

                {/* Step 2: Pin to Home Screen & Bottom Dock */}
                <div className="bg-emerald-50/70 border border-emerald-200/90 rounded-xl p-3.5 space-y-1.5">
                  <div className="flex items-center gap-2">
                    <span className="w-5 h-5 rounded-full bg-emerald-700 text-white font-bold text-[11px] flex items-center justify-center shrink-0">
                      2
                    </span>
                    <div className="flex items-center gap-1.5">
                      <h4 className="text-xs font-bold text-emerald-950">Pin to Favorites Dock or Primary Screen</h4>
                      <Pin className="w-3.5 h-3.5 text-emerald-700" />
                    </div>
                  </div>
                  <p className="text-xs text-emerald-950 pl-7 leading-relaxed">
                    The app icon is placed in your Android App Drawer and Home screen. <strong>Press and hold (long-press)</strong> the <strong>Stock Management</strong> icon, then drag it down into your phone's bottom <strong>Favorites Dock</strong> for one-touch access anytime.
                  </p>
                </div>

                {/* Step 3 */}
                <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-3.5 space-y-1.5">
                  <div className="flex items-center gap-2">
                    <span className="w-5 h-5 rounded-full bg-slate-700 text-white font-bold text-[11px] flex items-center justify-center shrink-0">
                      3
                    </span>
                    <h4 className="text-xs font-bold text-slate-900">Enjoy True App Experience</h4>
                  </div>
                  <p className="text-xs text-slate-600 pl-7 leading-relaxed">
                    Launches full screen with no browser address bar. Works fast for shop floor stock counting and product lookups on mobile.
                  </p>
                </div>
              </div>
            )}

            {/* IPHONE / IOS TAB */}
            {activeTab === 'ios' && (
              <div className="space-y-3.5 animate-in fade-in duration-200">
                <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                  <div className="flex items-center gap-2">
                    <Smartphone className="w-4 h-4 text-blue-600" />
                    <span className="text-sm font-bold text-slate-900">Apple iPhone & iPad (iOS)</span>
                  </div>
                  <span className="text-[11px] font-semibold text-blue-700 bg-blue-50 px-2.5 py-0.5 rounded-full border border-blue-200">
                    Requires Safari
                  </span>
                </div>

                {/* Step 1 */}
                <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-3.5 space-y-1.5">
                  <div className="flex items-center gap-2">
                    <span className="w-5 h-5 rounded-full bg-blue-600 text-white font-bold text-[11px] flex items-center justify-center shrink-0">
                      1
                    </span>
                    <h4 className="text-xs font-bold text-slate-900">Open in Safari</h4>
                  </div>
                  <p className="text-xs text-slate-600 pl-7 leading-relaxed">
                    Make sure you are viewing this page in <strong>Apple Safari</strong>. (If you opened it in Chrome, Firefox, or inside an email app, tap the <strong>"Copy App Link"</strong> button above and paste into Safari).
                  </p>
                </div>

                {/* Step 2: Share and Add to Home Screen */}
                <div className="bg-blue-50/70 border border-blue-200/90 rounded-xl p-3.5 space-y-1.5">
                  <div className="flex items-center gap-2">
                    <span className="w-5 h-5 rounded-full bg-blue-700 text-white font-bold text-[11px] flex items-center justify-center shrink-0">
                      2
                    </span>
                    <div className="flex items-center gap-1.5">
                      <h4 className="text-xs font-bold text-blue-950">Add to Home Screen</h4>
                      <PlusSquare className="w-3.5 h-3.5 text-blue-700" />
                    </div>
                  </div>
                  <p className="text-xs text-blue-950 pl-7 leading-relaxed">
                    Tap the <strong>Share</strong> button <Share className="w-3.5 h-3.5 inline text-blue-600 mx-0.5" /> in the bottom Safari toolbar.
                    Scroll down the menu and tap <strong className="text-blue-950">"Add to Home Screen"</strong> (<PlusSquare className="w-3.5 h-3.5 inline text-slate-700 mx-0.5" />).
                    Tap <strong>"Add"</strong> in the top-right corner.
                  </p>
                </div>

                {/* Step 3: Pin to iPhone Bottom Dock */}
                <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-3.5 space-y-1.5">
                  <div className="flex items-center gap-2">
                    <span className="w-5 h-5 rounded-full bg-slate-700 text-white font-bold text-[11px] flex items-center justify-center shrink-0">
                      3
                    </span>
                    <div className="flex items-center gap-1.5">
                      <h4 className="text-xs font-bold text-slate-900">Pin to iPhone Dock or Main Screen</h4>
                      <Pin className="w-3.5 h-3.5 text-slate-700" />
                    </div>
                  </div>
                  <p className="text-xs text-slate-600 pl-7 leading-relaxed">
                    Go to your iPhone home screen. Touch and hold any empty area until icons jiggle. Drag the <strong>Stock Management</strong> icon down into your permanent <strong>iPhone Dock</strong> at the bottom of the screen. Tap <strong>Done</strong>.
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* Benefits summary callout */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2 border-t border-slate-100">
            <div className="p-2.5 bg-slate-50 rounded-lg text-center">
              <span className="block text-xs font-bold text-slate-800">No App Store Required</span>
              <span className="text-[11px] text-slate-500">Zero download fees or waiting</span>
            </div>
            <div className="p-2.5 bg-slate-50 rounded-lg text-center">
              <span className="block text-xs font-bold text-slate-800">Runs Fullscreen</span>
              <span className="text-[11px] text-slate-500">Clean native window display</span>
            </div>
            <div className="p-2.5 bg-slate-50 rounded-lg text-center">
              <span className="block text-xs font-bold text-slate-800">Auto-Updates</span>
              <span className="text-[11px] text-slate-500">Always runs the latest stock data</span>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 border-t border-slate-100 bg-slate-50 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
            <span>Supported on Windows 10/11, macOS, Android & iOS</span>
          </div>
          <button
            onClick={onClose}
            className="px-4 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer shadow-2xs"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
