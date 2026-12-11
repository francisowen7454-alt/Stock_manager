import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  X,
  Camera,
  ScanBarcode,
  SwitchCamera,
  Flashlight,
  Volume2,
  VolumeX,
  Search,
  Minus,
  Plus,
  Check,
  AlertTriangle,
  Package,
  Link2,
  RotateCcw,
  Upload,
  Eye,
  Clock
} from 'lucide-react';
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode';
import { Product, ProductDetail } from '../types';
import { api } from '../api/client';

interface BarcodeScannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  products: Product[];
  currency: string;
  onStockUpdated: (productId: number, newTotal: number, newProductCode?: string) => void;
  onBarcodeLinked: () => void;
  onOpenProductDetail: (productId: number) => void;
  onNotify: (message: string, type?: 'success' | 'error') => void;
}

const SUPPORTED_FORMATS = [
  Html5QrcodeSupportedFormats.EAN_13,
  Html5QrcodeSupportedFormats.EAN_8,
  Html5QrcodeSupportedFormats.UPC_A,
  Html5QrcodeSupportedFormats.UPC_E,
  Html5QrcodeSupportedFormats.CODE_128,
  Html5QrcodeSupportedFormats.CODE_39,
  Html5QrcodeSupportedFormats.CODE_93,
  Html5QrcodeSupportedFormats.ITF,
  Html5QrcodeSupportedFormats.CODABAR,
  Html5QrcodeSupportedFormats.QR_CODE,
  Html5QrcodeSupportedFormats.DATA_MATRIX
];

const READER_ELEMENT_ID = 'stock-camera-barcode-reader';

function playBeep() {
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(920, ctx.currentTime);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.11);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.12);
    setTimeout(() => {
      ctx.close().catch(() => {});
    }, 200);
  } catch {
    // Audio playback may be blocked before interaction; ignore safely
  }
}

export const BarcodeScannerModal: React.FC<BarcodeScannerModalProps> = ({
  isOpen,
  onClose,
  products,
  currency,
  onStockUpdated,
  onBarcodeLinked,
  onOpenProductDetail,
  onNotify
}) => {
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const isRunningRef = useRef(false);
  const processingScanRef = useRef(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [cameraState, setCameraState] = useState<'idle' | 'starting' | 'active' | 'error'>('idle');
  const [cameraError, setCameraError] = useState<string>('');
  const [cameras, setCameras] = useState<Array<{ id: string; label: string }>>([]);
  const [activeCameraIdx, setActiveCameraIdx] = useState<number>(0);
  const [torchSupported, setTorchSupported] = useState<boolean>(false);
  const [torchOn, setTorchOn] = useState<boolean>(false);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);

  // Manual code entry / USB barcode gun fallback
  const [manualCode, setManualCode] = useState<string>('');

  // Lookup result state
  const [lookingUp, setLookingUp] = useState<boolean>(false);
  const [scannedCode, setScannedCode] = useState<string | null>(null);
  const [matchedBy, setMatchedBy] = useState<'barcode' | 'product_code' | 'batch_number' | null>(null);
  const [matchedProduct, setMatchedProduct] = useState<ProductDetail | null>(null);
  const [notFoundCode, setNotFoundCode] = useState<string | null>(null);

  // Quick stock action inside matched product view
  const [actionMode, setActionMode] = useState<'dispense' | 'restock' | 'count'>('dispense');
  const [actionQty, setActionQty] = useState<string>('1');
  const [actionBusy, setActionBusy] = useState<boolean>(false);
  const [actionFeedback, setActionFeedback] = useState<string | null>(null);

  // Link unrecognized barcode to existing product
  const [linkSearch, setLinkSearch] = useState<string>('');
  const [selectedLinkProductId, setSelectedLinkProductId] = useState<number | null>(null);
  const [linkingBusy, setLinkingBusy] = useState<boolean>(false);
  const [linkError, setLinkError] = useState<string | null>(null);

  const soundEnabledRef = useRef(soundEnabled);
  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);

  const stopCamera = useCallback(async () => {
    const instance = scannerRef.current;
    if (!instance) {
      isRunningRef.current = false;
      setTorchOn(false);
      setTorchSupported(false);
      return;
    }
    try {
      if (isRunningRef.current) {
        await instance.stop();
      }
    } catch {
      // Ignore stop errors if stream already ended
    }
    try {
      instance.clear();
    } catch {
      // Ignore clear errors
    }
    isRunningRef.current = false;
    scannerRef.current = null;
    setTorchOn(false);
    setTorchSupported(false);
  }, []);

  const performLookup = useCallback(
    async (rawCode: string) => {
      const code = rawCode.trim();
      if (!code) return;

      setLookingUp(true);
      setScannedCode(code);
      setMatchedProduct(null);
      setNotFoundCode(null);
      setActionFeedback(null);
      setLinkError(null);
      setLinkSearch('');
      setSelectedLinkProductId(null);

      try {
        const res = await api.lookupProductByCode(code);
        if (res.found && res.product) {
          setMatchedProduct(res.product);
          setMatchedBy(res.matchedBy || 'barcode');
          setActionMode(res.product.total_quantity > 0 ? 'dispense' : 'restock');
          setActionQty(res.product.total_quantity > 0 ? '1' : '1');
        } else {
          setNotFoundCode(code);
        }
      } catch (err: any) {
        onNotify(err.message || 'Could not look up scanned barcode.', 'error');
        setNotFoundCode(code);
      } finally {
        setLookingUp(false);
      }
    },
    [onNotify]
  );

  const startCamera = useCallback(
    async (preferredDeviceId?: string) => {
      await stopCamera();
      const container = document.getElementById(READER_ELEMENT_ID);
      if (!container) return;

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraState('error');
        setCameraError('Camera access is not available in this browser. You can upload a barcode photo or enter the code manually below.');
        return;
      }

      setCameraState('starting');
      setCameraError('');
      processingScanRef.current = false;

      try {
        const html5Qrcode = new Html5Qrcode(READER_ELEMENT_ID, {
          formatsToSupport: SUPPORTED_FORMATS,
          verbose: false
        });
        scannerRef.current = html5Qrcode;

        const scanConfig = {
          fps: 10,
          qrbox: (viewfinderWidth: number, viewfinderHeight: number) => {
            const w = Math.min(Math.floor(viewfinderWidth * 0.82), 340);
            const h = Math.min(Math.floor(viewfinderHeight * 0.56), 190);
            return { width: Math.max(180, w), height: Math.max(110, h) };
          },
          aspectRatio: 1.5
        };

        const onDecoded = (decodedText: string) => {
          if (processingScanRef.current) return;
          processingScanRef.current = true;
          if (soundEnabledRef.current) playBeep();
          if (typeof navigator.vibrate === 'function') {
            try {
              navigator.vibrate(55);
            } catch {}
          }
          stopCamera().finally(() => {
            performLookup(decodedText);
          });
        };

        const cameraConstraint: string | MediaTrackConstraints = preferredDeviceId
          ? preferredDeviceId
          : { facingMode: 'environment' };

        try {
          await html5Qrcode.start(cameraConstraint, scanConfig, onDecoded, () => {});
        } catch (primaryErr) {
          // Fallback to first enumerated camera (useful on desktops without environment facingMode)
          const detected = await Html5Qrcode.getCameras();
          if (!detected || detected.length === 0) {
            throw primaryErr;
          }
          setCameras(detected);
          const fallbackIdx = 0;
          setActiveCameraIdx(fallbackIdx);
          await html5Qrcode.start(detected[fallbackIdx].id, scanConfig, onDecoded, () => {});
        }

        isRunningRef.current = true;
        setCameraState('active');

        // Enumerate cameras for front/rear switching
        Html5Qrcode.getCameras()
          .then((list) => {
            if (list && list.length > 0) {
              setCameras(list);
              if (preferredDeviceId) {
                const idx = list.findIndex((c) => c.id === preferredDeviceId);
                if (idx >= 0) setActiveCameraIdx(idx);
              } else {
                const backIdx = list.findIndex((c) => /back|rear|environment/i.test(c.label));
                if (backIdx >= 0) setActiveCameraIdx(backIdx);
              }
            }
          })
          .catch(() => {});

        // Detect torch/flash capability
        try {
          const capabilities = html5Qrcode.getRunningTrackCapabilities() as any;
          if (capabilities && 'torch' in capabilities) {
            setTorchSupported(true);
          }
        } catch {
          setTorchSupported(false);
        }
      } catch (err: any) {
        isRunningRef.current = false;
        setCameraState('error');
        const msg = String(err?.message || err || '');
        if (/permission|NotAllowedError|denied/i.test(msg)) {
          setCameraError('Camera permission was denied. Allow camera access in your browser settings, upload a photo, or type/scan with a USB scanner below.');
        } else if (/NotFoundError|no camera|device not found/i.test(msg)) {
          setCameraError('No camera was detected on this device. Upload a barcode image or enter the barcode manually below.');
        } else {
          setCameraError('Unable to start the camera on this device. Upload a barcode photo or enter the code manually below.');
        }
      }
    },
    [performLookup, stopCamera]
  );

  // Manage camera lifecycle when modal opens/closes or returns to scan view
  const inResultView = Boolean(matchedProduct || notFoundCode || lookingUp);

  useEffect(() => {
    if (!isOpen) {
      stopCamera();
      setScannedCode(null);
      setMatchedProduct(null);
      setNotFoundCode(null);
      setManualCode('');
      setActionFeedback(null);
      setCameraState('idle');
      setCameraError('');
      return;
    }

    if (!inResultView) {
      const timer = setTimeout(() => {
        startCamera();
      }, 120);
      return () => {
        clearTimeout(timer);
      };
    }
  }, [isOpen, inResultView, startCamera, stopCamera]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  // Escape key closes modal
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        stopCamera().finally(onClose);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose, stopCamera]);

  if (!isOpen) return null;

  const handleClose = () => {
    stopCamera().finally(onClose);
  };

  const handleSwitchCamera = async () => {
    if (cameras.length < 2) return;
    const nextIdx = (activeCameraIdx + 1) % cameras.length;
    setActiveCameraIdx(nextIdx);
    await startCamera(cameras[nextIdx].id);
  };

  const handleToggleTorch = async () => {
    if (!scannerRef.current || !isRunningRef.current || !torchSupported) return;
    const nextState = !torchOn;
    try {
      await scannerRef.current.applyVideoConstraints({
        advanced: [{ torch: nextState } as any]
      });
      setTorchOn(nextState);
    } catch {
      onNotify('Flashlight could not be toggled on this camera.', 'error');
    }
  };

  const handleScanImageFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    await stopCamera();
    try {
      const tempScanner = new Html5Qrcode(READER_ELEMENT_ID, {
        formatsToSupport: SUPPORTED_FORMATS,
        verbose: false
      });
      const decoded = await tempScanner.scanFile(file, false);
      try {
        tempScanner.clear();
      } catch {}
      if (soundEnabledRef.current) playBeep();
      await performLookup(decoded);
    } catch {
      onNotify('No readable barcode was found in that image. Try a clearer photo or type the code.', 'error');
      startCamera();
    }
  };

  const handleManualLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = manualCode.trim();
    if (!cleaned) return;
    await stopCamera();
    await performLookup(cleaned);
    setManualCode('');
  };

  const handleScanNext = () => {
    setScannedCode(null);
    setMatchedProduct(null);
    setNotFoundCode(null);
    setMatchedBy(null);
    setActionFeedback(null);
    setLinkError(null);
  };

  const refreshMatchedProduct = async (productId: number) => {
    try {
      const fresh = await api.getProduct(productId);
      setMatchedProduct(fresh);
      if (actionMode === 'count') {
        setActionQty(String(fresh.total_quantity));
      }
    } catch {}
  };

  const handleQuickAction = async (overrideDelta?: number) => {
    if (!matchedProduct || actionBusy) return;
    setActionFeedback(null);

    if (overrideDelta !== undefined) {
      if (overrideDelta < 0 && matchedProduct.total_quantity < Math.abs(overrideDelta)) {
        setActionFeedback(`Only ${matchedProduct.total_quantity} unit(s) available in stock.`);
        return;
      }
      setActionBusy(true);
      try {
        const res = await api.quickAdjustStock(matchedProduct.id, overrideDelta);
        onStockUpdated(matchedProduct.id, res.newTotal, res.newProductCode);
        await refreshMatchedProduct(matchedProduct.id);
        setActionFeedback(
          overrideDelta < 0
            ? `Dispensed ${Math.abs(overrideDelta)} unit(s) (FEFO). Remaining stock: ${res.newTotal}.`
            : `Added ${overrideDelta} unit(s). Current stock: ${res.newTotal}.`
        );
      } catch (err: any) {
        setActionFeedback(err.message || 'Stock update failed.');
      } finally {
        setActionBusy(false);
      }
      return;
    }

    const parsed = parseInt(actionQty.trim(), 10);
    if (isNaN(parsed) || (actionMode !== 'count' && parsed <= 0) || (actionMode === 'count' && parsed < 0)) {
      setActionFeedback('Enter a valid whole number.');
      return;
    }

    setActionBusy(true);
    try {
      if (actionMode === 'count') {
        const res = await api.setExactStock(matchedProduct.id, parsed);
        if (!res.unchanged) {
          onStockUpdated(matchedProduct.id, res.newTotal, res.newProductCode);
        }
        await refreshMatchedProduct(matchedProduct.id);
        setActionFeedback(`Stock count saved: ${res.newTotal} units.`);
      } else {
        const delta = actionMode === 'dispense' ? -parsed : parsed;
        if (delta < 0 && matchedProduct.total_quantity < parsed) {
          setActionFeedback(`Cannot dispense ${parsed} units: only ${matchedProduct.total_quantity} available.`);
          setActionBusy(false);
          return;
        }
        const res = await api.quickAdjustStock(matchedProduct.id, delta);
        onStockUpdated(matchedProduct.id, res.newTotal, res.newProductCode);
        await refreshMatchedProduct(matchedProduct.id);
        setActionFeedback(
          delta < 0
            ? `Dispensed ${parsed} unit(s) in FEFO order. Remaining stock: ${res.newTotal}.`
            : `Added ${parsed} unit(s). Current stock: ${res.newTotal}.`
        );
        setActionQty('1');
      }
    } catch (err: any) {
      setActionFeedback(err.message || 'Could not update stock.');
    } finally {
      setActionBusy(false);
    }
  };

  const handleLinkBarcode = async () => {
    if (!notFoundCode || !selectedLinkProductId) return;
    setLinkingBusy(true);
    setLinkError(null);
    try {
      const res = await api.updateProductBarcode(selectedLinkProductId, notFoundCode);
      onNotify(res.message);
      onBarcodeLinked();
      await performLookup(notFoundCode);
    } catch (err: any) {
      setLinkError(err.message || 'Could not link barcode to product.');
    } finally {
      setLinkingBusy(false);
    }
  };

  const filteredLinkProducts = [...products]
    .filter((p) => {
      if (!linkSearch.trim()) return true;
      const q = linkSearch.toLowerCase();
      return (
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.product_code.toLowerCase().includes(q)
      );
    })
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base', numeric: true }));

  const earliestActiveBatch = matchedProduct?.batches.find((b) => b.current_quantity > 0);
  const isFefoUrgent =
    earliestActiveBatch &&
    earliestActiveBatch.has_expiry === 1 &&
    (earliestActiveBatch.expiry_status === 'expired' ||
      earliestActiveBatch.expiry_status === 'expiring_this_month' ||
      (earliestActiveBatch.days_left >= 0 && earliestActiveBatch.days_left <= 30));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/75 backdrop-blur-xs">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-xl overflow-hidden border border-slate-200 max-h-[94vh] flex flex-col">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3 bg-slate-50/80">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-slate-900 text-white flex items-center justify-center shrink-0">
              <ScanBarcode className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold text-slate-900 truncate">
                Barcode Scanner
              </h2>
              <p className="text-xs text-slate-500 truncate">
                Instant product lookup for stock checks and FEFO dispenses
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setSoundEnabled((s) => !s)}
              className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 rounded-lg transition-colors cursor-pointer"
              title={soundEnabled ? 'Mute scan beep' : 'Enable scan beep'}
              aria-label={soundEnabled ? 'Mute scan beep' : 'Enable scan beep'}
            >
              {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={handleClose}
              className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 rounded-lg transition-colors cursor-pointer"
              aria-label="Close scanner"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="overflow-y-auto p-5 space-y-4 flex-1">
          {/* LIVE CAMERA SCANNER VIEW */}
          {!inResultView && (
            <>
              <div className="relative rounded-xl overflow-hidden bg-slate-950 border border-slate-800 min-h-[260px] flex items-center justify-center">
                {/* Library mounts video feed here */}
                <div
                  id={READER_ELEMENT_ID}
                  className="w-full [&_video]:w-full [&_video]:h-auto [&_video]:object-cover"
                />

                {/* Clean viewfinder overlay when active */}
                {cameraState === 'active' && (
                  <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-between p-3">
                    <div className="w-full flex items-center justify-end gap-2 pointer-events-auto">
                      {torchSupported && (
                        <button
                          type="button"
                          onClick={handleToggleTorch}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold backdrop-blur-sm transition-colors cursor-pointer ${
                            torchOn
                              ? 'bg-amber-400 text-slate-950'
                              : 'bg-slate-900/75 text-white hover:bg-slate-900'
                          }`}
                        >
                          <Flashlight className="w-3.5 h-3.5" />
                          <span>{torchOn ? 'Flash On' : 'Flash'}</span>
                        </button>
                      )}
                      {cameras.length > 1 && (
                        <button
                          type="button"
                          onClick={handleSwitchCamera}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-900/75 text-white hover:bg-slate-900 backdrop-blur-sm transition-colors cursor-pointer"
                        >
                          <SwitchCamera className="w-3.5 h-3.5" />
                          <span>Switch Camera</span>
                        </button>
                      )}
                    </div>

                    <div className="px-3 py-1 rounded-md bg-slate-950/75 text-[11px] font-medium text-slate-100 backdrop-blur-xs">
                      Point camera at product barcode or QR code
                    </div>
                  </div>
                )}

                {cameraState === 'starting' && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-2.5 bg-slate-950/90 text-slate-200 p-4 text-center">
                    <div className="w-7 h-7 border-2 border-blue-400 border-t-transparent rounded-full animate-spin" />
                    <p className="text-xs font-medium">Opening device camera...</p>
                  </div>
                )}

                {cameraState === 'error' && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-slate-950 text-slate-200 p-6 text-center">
                    <div className="w-11 h-11 rounded-xl bg-slate-800 text-slate-300 flex items-center justify-center">
                      <Camera className="w-5 h-5" />
                    </div>
                    <p className="text-xs text-slate-300 max-w-sm leading-relaxed">{cameraError}</p>
                    <button
                      type="button"
                      onClick={() => startCamera()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-blue-600 text-white hover:bg-blue-700 transition-colors cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Retry Camera</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Photo scan + Manual / USB Barcode Gun fallback */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                <form onSubmit={handleManualLookup} className="flex-1 flex items-center gap-2">
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={manualCode}
                      onChange={(e) => setManualCode(e.target.value)}
                      placeholder="Type or USB-scan barcode, product code, or batch..."
                      className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 focus:bg-white font-mono"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={!manualCode.trim()}
                    className="px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-40 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Look Up
                  </button>
                </form>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={handleScanImageFile}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5 text-blue-600" />
                  <span>Scan Photo</span>
                </button>
              </div>

              <p className="text-[11px] text-slate-500 leading-relaxed">
                Supports EAN-13, EAN-8, UPC-A, Code 128, Code 39, QR codes, platform product codes, and batch numbers.
              </p>
            </>
          )}

          {/* LOADING STATE */}
          {lookingUp && (
            <div className="py-12 text-center space-y-3">
              <div className="w-8 h-8 border-2 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto" />
              <div>
                <p className="text-sm font-semibold text-slate-900">Looking up scanned code...</p>
                <p className="text-xs font-mono text-slate-500 mt-1">{scannedCode}</p>
              </div>
            </div>
          )}

          {/* MATCHED PRODUCT: INSTANT STOCK CHECK & FEFO DISPENSE */}
          {!lookingUp && matchedProduct && (
            <div className="space-y-4">
              {/* Product Summary Header */}
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs text-slate-500 flex items-center gap-1.5 flex-wrap">
                      <span>{matchedProduct.category}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono text-slate-600">
                        Matched via {matchedBy === 'barcode' ? 'Barcode' : matchedBy === 'batch_number' ? 'Batch No.' : 'Product Code'}
                      </span>
                    </div>
                    <h3 className="text-base font-bold text-slate-900 mt-0.5 leading-snug">
                      {matchedProduct.name}
                    </h3>
                    <div className="flex items-center gap-2 text-[11px] text-slate-500 font-mono mt-1 flex-wrap">
                      <span>Code: {matchedProduct.product_code}</span>
                      {matchedProduct.barcode && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>Barcode: {matchedProduct.barcode}</span>
                        </>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      handleClose();
                      onOpenProductDetail(matchedProduct.id);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5 text-blue-600" />
                    <span>Batches</span>
                  </button>
                </div>

                {/* Key Stock Metrics */}
                <div className="grid grid-cols-3 gap-2.5 pt-2 border-t border-slate-200/80">
                  <div>
                    <div className="text-[11px] text-slate-500">Total Stock</div>
                    <div className="text-lg font-bold text-slate-900 tabular-nums mt-0.5">
                      {matchedProduct.total_quantity}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500">Nearest Expiry</div>
                    <div className="text-sm font-bold text-slate-900 tabular-nums mt-1">
                      {earliestActiveBatch ? earliestActiveBatch.formatted_expiry : 'N/A'}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500">Selling Price</div>
                    <div className="text-sm font-bold text-slate-900 tabular-nums mt-1">
                      {matchedProduct.selling_price
                        ? `${matchedProduct.selling_price.toLocaleString()} ${currency}`
                        : 'Not set'}
                    </div>
                  </div>
                </div>

                {/* FEFO Expiry Notice when urgent */}
                {earliestActiveBatch && (
                  <div
                    className={`px-3 py-2 rounded-lg text-xs flex items-center justify-between gap-2 ${
                      isFefoUrgent
                        ? 'bg-rose-50 border border-rose-200 text-rose-800'
                        : 'bg-white border border-slate-200 text-slate-700'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      {isFefoUrgent ? (
                        <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                      ) : (
                        <Clock className="w-4 h-4 text-slate-400 shrink-0" />
                      )}
                      <span className="truncate">
                        FEFO Batch <strong className="font-mono">{earliestActiveBatch.batch_number}</strong> ({earliestActiveBatch.current_quantity} units · {earliestActiveBatch.expiry_label})
                      </span>
                    </div>
                  </div>
                )}
              </div>

              {/* Action Mode Tabs */}
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
                <button
                  type="button"
                  onClick={() => {
                    setActionMode('dispense');
                    setActionQty('1');
                    setActionFeedback(null);
                  }}
                  className={`flex-1 py-2 px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    actionMode === 'dispense'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Dispense (FEFO)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActionMode('restock');
                    setActionQty('1');
                    setActionFeedback(null);
                  }}
                  className={`flex-1 py-2 px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    actionMode === 'restock'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Add Stock
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActionMode('count');
                    setActionQty(String(matchedProduct.total_quantity));
                    setActionFeedback(null);
                  }}
                  className={`flex-1 py-2 px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    actionMode === 'count'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Set Count
                </button>
              </div>

              {/* Quick Tap Buttons + Custom Input */}
              <div className="space-y-3">
                {actionMode === 'dispense' && (
                  <div className="grid grid-cols-3 gap-2">
                    {[1, 2, 5].map((n) => (
                      <button
                        key={n}
                        type="button"
                        disabled={actionBusy || matchedProduct.total_quantity < n}
                        onClick={() => handleQuickAction(-n)}
                        className="py-2.5 px-3 rounded-lg border border-slate-300 bg-white hover:bg-rose-50 hover:border-rose-300 hover:text-rose-700 disabled:opacity-40 text-xs font-bold text-slate-800 transition-colors tabular-nums cursor-pointer"
                      >
                        -{n} {n === 1 ? 'Unit' : 'Units'}
                      </button>
                    ))}
                  </div>
                )}

                {actionMode === 'restock' && (
                  <div className="grid grid-cols-3 gap-2">
                    {[1, 5, 10].map((n) => (
                      <button
                        key={n}
                        type="button"
                        disabled={actionBusy}
                        onClick={() => handleQuickAction(n)}
                        className="py-2.5 px-3 rounded-lg border border-slate-300 bg-white hover:bg-blue-50 hover:border-blue-300 hover:text-blue-700 disabled:opacity-40 text-xs font-bold text-slate-800 transition-colors tabular-nums cursor-pointer"
                      >
                        +{n} {n === 1 ? 'Unit' : 'Units'}
                      </button>
                    ))}
                  </div>
                )}

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleQuickAction();
                  }}
                  className="flex items-center gap-2"
                >
                  <input
                    type="number"
                    min={actionMode === 'count' ? 0 : 1}
                    max={actionMode === 'dispense' ? Math.max(matchedProduct.total_quantity, 1) : undefined}
                    value={actionQty}
                    onChange={(e) => setActionQty(e.target.value)}
                    className="w-28 px-3 py-2.5 text-sm font-bold tabular-nums text-center bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 focus:bg-white"
                  />
                  <button
                    type="submit"
                    disabled={actionBusy || (actionMode === 'dispense' && matchedProduct.total_quantity <= 0)}
                    className={`flex-1 py-2.5 px-4 text-xs font-bold text-white rounded-lg transition-colors inline-flex items-center justify-center gap-1.5 disabled:opacity-40 cursor-pointer ${
                      actionMode === 'dispense'
                        ? 'bg-rose-600 hover:bg-rose-700'
                        : 'bg-blue-600 hover:bg-blue-700'
                    }`}
                  >
                    {actionMode === 'dispense' ? (
                      <>
                        <Minus className="w-4 h-4" />
                        <span>{actionBusy ? 'Updating...' : 'Dispense Stock'}</span>
                      </>
                    ) : actionMode === 'restock' ? (
                      <>
                        <Plus className="w-4 h-4" />
                        <span>{actionBusy ? 'Updating...' : 'Add to Stock'}</span>
                      </>
                    ) : (
                      <>
                        <Check className="w-4 h-4" />
                        <span>{actionBusy ? 'Saving...' : 'Save Stock Count'}</span>
                      </>
                    )}
                  </button>
                </form>

                {actionFeedback && (
                  <div className="px-3 py-2 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-900">
                    {actionFeedback}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* UNRECOGNIZED BARCODE: LINK TO PRODUCT IN 1 CLICK */}
          {!lookingUp && notFoundCode && (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 space-y-1.5">
                <div className="flex items-center gap-2 text-amber-900 font-bold text-sm">
                  <Package className="w-4 h-4 text-amber-700 shrink-0" />
                  <span>Barcode Not Linked Yet</span>
                </div>
                <p className="text-xs text-amber-800 leading-relaxed">
                  Scanned code <strong className="font-mono bg-white/80 px-1.5 py-0.5 rounded border border-amber-200">{notFoundCode}</strong> is not linked to any product yet. Select the matching product below to link this barcode for instant future scans.
                </p>
              </div>

              {linkError && (
                <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">
                  {linkError}
                </div>
              )}

              <div className="space-y-2.5">
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={linkSearch}
                    onChange={(e) => setLinkSearch(e.target.value)}
                    placeholder="Filter products to link..."
                    className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 focus:bg-white"
                  />
                </div>

                <div className="border border-slate-200 rounded-xl max-h-52 overflow-y-auto divide-y divide-slate-100">
                  {filteredLinkProducts.length === 0 ? (
                    <div className="p-4 text-center text-xs text-slate-500">
                      No matching products found.
                    </div>
                  ) : (
                    filteredLinkProducts.map((p) => {
                      const isSelected = selectedLinkProductId === p.id;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => setSelectedLinkProductId(p.id)}
                          className={`w-full px-3.5 py-2.5 text-left flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                            isSelected ? 'bg-blue-50 text-blue-900' : 'hover:bg-slate-50 text-slate-800'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-semibold truncate">{p.name}</div>
                            <div className="text-[11px] text-slate-500 truncate">
                              {p.category} · Stock: <span className="tabular-nums font-medium">{p.total_quantity}</span>
                              {p.barcode ? ` · Linked: ${p.barcode}` : ''}
                            </div>
                          </div>
                          {isSelected && <Check className="w-4 h-4 text-blue-600 shrink-0" />}
                        </button>
                      );
                    })
                  )}
                </div>

                <button
                  type="button"
                  disabled={!selectedLinkProductId || linkingBusy}
                  onClick={handleLinkBarcode}
                  className="w-full py-2.5 px-4 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-40 rounded-lg transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Link2 className="w-4 h-4" />
                  <span>{linkingBusy ? 'Linking Barcode...' : 'Link Barcode & Open Product'}</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50/70 flex items-center justify-between gap-3">
          {inResultView ? (
            <button
              type="button"
              onClick={handleScanNext}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
            >
              <Camera className="w-3.5 h-3.5" />
              <span>Scan Next Item</span>
            </button>
          ) : (
            <span className="text-[11px] text-slate-500">
              {cameraState === 'active' ? 'Camera active' : 'Camera standby'}
            </span>
          )}

          <button
            type="button"
            onClick={handleClose}
            className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
