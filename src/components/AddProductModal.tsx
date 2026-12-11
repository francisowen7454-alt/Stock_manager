import React, { useState, useEffect } from 'react';
import { X, Check, ArrowRight, ArrowLeft, Sparkles } from 'lucide-react';
import { AppSettings } from '../types';

interface AddProductModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  settings: AppSettings;
  onSubmitProduct: (payload: any) => Promise<any>;
}

export const AddProductModal: React.FC<AddProductModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  settings,
  onSubmitProduct
}) => {
  const [step, setStep] = useState<1 | 2>(1);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Form State - Step 1: Product Details
  const [name, setName] = useState('');
  const [barcode, setBarcode] = useState('');
  const [category, setCategory] = useState(settings.product_categories[0] || 'Bone & Joint Health');
  const [minStock, setMinStock] = useState<number>(settings.default_min_stock || 10);
  const [sellingPrice, setSellingPrice] = useState<string>('');

  // Form State - Step 2: Stock Details
  const [initialQuantity, setInitialQuantity] = useState<number | ''>('');
  const [hasExpiry, setHasExpiry] = useState<boolean>(true);
  const [expiryMonth, setExpiryMonth] = useState<number>(12);
  const [expiryYear, setExpiryYear] = useState<number>(2027);

  useEffect(() => {
    if (isOpen) {
      setStep(1);
      setError(null);
      setName('');
      setBarcode('');
      setCategory(settings.product_categories[0] || 'Bone & Joint Health');
      setMinStock(settings.default_min_stock || 10);
      setSellingPrice('');
      setInitialQuantity('');
      setHasExpiry(true);
      setExpiryMonth(12);
      setExpiryYear(new Date().getFullYear() + 1);
    }
  }, [isOpen, settings.product_categories, settings.default_min_stock]);

  if (!isOpen) return null;

  const currentYear = new Date().getFullYear();
  const yearOptions = Array.from({ length: 8 }, (_, i) => currentYear + i);
  const monthNames = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];

  const handleNext = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Product name is required.');
      return;
    }
    setError(null);
    setStep(2);
  };

  const handleFinalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const payload = {
        name,
        category,
        barcode: barcode.trim() || null,
        min_stock_level: minStock,
        selling_price: sellingPrice ? parseFloat(sellingPrice) : null,
        initial_quantity: initialQuantity ? Number(initialQuantity) : 0,
        has_expiry: hasExpiry ? 1 : 0,
        expiry_month: hasExpiry ? expiryMonth : null,
        expiry_year: hasExpiry ? expiryYear : null
      };

      await onSubmitProduct(payload);
      onSuccess();
      onClose();
    } catch (err: any) {
      setError(err.message || 'Error saving product');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-xl overflow-hidden border border-slate-200 animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50/50">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              {step === 1 ? 'Add New Product' : 'Initial Stock & Expiry Schedule'}
            </h2>
            <p className="text-xs text-slate-500">
              {step === 1 ? 'Step 1 of 2: Product Specifications' : 'Step 2 of 2: Stock Quantity & Expiry Schedule'}
            </p>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-100 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {error && (
          <div className="mx-6 mt-4 p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-lg">
            {error}
          </div>
        )}

        {step === 1 ? (
          <form onSubmit={handleNext} className="p-6 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Product Name */}
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Product Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. BF Suma AnArthro Tablets"
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                />
              </div>

              {/* Category */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Category <span className="text-red-500">*</span>
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                >
                  {settings.product_categories.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              {/* Minimum Stock Level */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Minimum Stock Level <span className="text-red-500">*</span>
                </label>
                <input
                  type="number"
                  min="0"
                  required
                  value={minStock}
                  onChange={(e) => setMinStock(parseInt(e.target.value, 10) || 0)}
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 tabular-nums"
                />
              </div>

              {/* Selling Price */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Selling Price ({settings.currency}) <span className="text-slate-400 font-normal">(Optional)</span>
                </label>
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={sellingPrice}
                  onChange={(e) => setSellingPrice(e.target.value)}
                  placeholder="e.g. 85000"
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 tabular-nums"
                />
              </div>

              {/* Optional Product Barcode */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Product Barcode <span className="text-slate-400 font-normal">(Optional)</span>
                </label>
                <input
                  type="text"
                  value={barcode}
                  onChange={(e) => setBarcode(e.target.value)}
                  placeholder="EAN / UPC / QR barcode"
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg font-mono focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                />
              </div>

              {/* Automatic Non-Sequential Code Info */}
              <div className="sm:col-span-2 p-3 bg-blue-50/70 border border-blue-200/80 rounded-lg text-xs text-blue-900">
                <div className="font-semibold flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-blue-600" />
                  <span>Automatic Randomized Product Code</span>
                </div>
                <p className="text-[11px] text-blue-800 mt-0.5 leading-relaxed">
                  A unique, non-sequential product code will be assigned automatically by the platform and will rotate automatically every time stock is added or reduced.
                </p>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-100 flex items-center justify-between">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-medium text-slate-600 hover:text-slate-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors shadow-xs"
              >
                <span>Next: Stock Details</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={handleFinalSubmit} className="p-6 space-y-4">
            <div className="p-3.5 bg-blue-50/80 border border-blue-200/80 rounded-xl text-blue-900 text-xs">
              <div className="font-semibold flex items-center gap-1.5 mb-1">
                <Sparkles className="w-4 h-4 text-blue-600" />
                <span>Automatic Batch Number Generation</span>
              </div>
              <p className="text-[11px] text-blue-800 leading-relaxed">
                The system will automatically assign a unique tracking batch number (e.g. <span className="font-mono font-semibold">BAT-20261029-XXXX</span>).
              </p>
            </div>

            {/* Quantity Received */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Initial Stock Quantity <span className="text-slate-400 font-normal">(Leave blank if no stock on hand)</span>
              </label>
              <input
                type="number"
                min="0"
                value={initialQuantity}
                onChange={(e) => setInitialQuantity(e.target.value === '' ? '' : parseInt(e.target.value, 10))}
                placeholder="e.g. 50"
                className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 tabular-nums"
              />
            </div>

            {/* Has Expiry Checkbox */}
            <div className="pt-1">
              <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={hasExpiry}
                  onChange={(e) => setHasExpiry(e.target.checked)}
                  className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                />
                <span>This product has an Expiry Date</span>
              </label>
            </div>

            {hasExpiry && (
              <div className="grid grid-cols-2 gap-3 p-3 bg-slate-50 border border-slate-200 rounded-lg">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Expiry Month <span className="text-red-500">*</span>
                  </label>
                  <select
                    value={expiryMonth}
                    onChange={(e) => setExpiryMonth(parseInt(e.target.value, 10))}
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                  >
                    {monthNames.map((m, idx) => (
                      <option key={m} value={idx + 1}>
                        {m} ({idx + 1})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Expiry Year <span className="text-red-500">*</span>
                  </label>
                  <select
                    value={expiryYear}
                    onChange={(e) => setExpiryYear(parseInt(e.target.value, 10))}
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 tabular-nums"
                  >
                    {yearOptions.map((yr) => (
                      <option key={yr} value={yr}>
                        {yr}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            <div className="pt-4 border-t border-slate-100 flex items-center justify-between">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-600 hover:text-slate-800"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back</span>
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 px-5 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50 transition-colors shadow-xs"
              >
                <Check className="w-4 h-4" />
                <span>{submitting ? 'Saving...' : 'Save Product & Stock'}</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
