import React, { useState } from 'react';
import {
  X,
  Check,
  PlusCircle,
  MinusCircle,
  Sparkles,
  ClipboardCheck,
  AlertTriangle
} from 'lucide-react';
import { Product, ProductBatch, AppSettings } from '../types';
import { api } from '../api/client';

export type StockOperationType =
  | 'add_stock'
  | 'reduce_stock'
  | 'remove_expired'
  | 'correct_count';

interface StockOperationsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  product: Product;
  batches: ProductBatch[];
  operationType: StockOperationType;
  initialBatch?: ProductBatch;
  settings: AppSettings;
}

export const StockOperationsModal: React.FC<StockOperationsModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  product,
  batches,
  operationType,
  initialBatch,
  settings
}) => {
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Common Form State
  const [quantity, setQuantity] = useState<number | ''>('');
  const [selectedBatchId, setSelectedBatchId] = useState<number>(
    initialBatch?.id || (batches.length > 0 ? batches[0].id : 0)
  );

  // Add Stock State
  const [hasExpiry, setHasExpiry] = useState<boolean>(true);
  const [expiryMonth, setExpiryMonth] = useState<number>(12);
  const [expiryYear, setExpiryYear] = useState<number>(2027);

  // Physical count correction
  const [newPhysicalCount, setNewPhysicalCount] = useState<number | ''>(
    initialBatch ? initialBatch.current_quantity : (batches[0]?.current_quantity || 0)
  );

  if (!isOpen) return null;

  const currentYear = new Date().getFullYear();
  const yearOptions = Array.from({ length: 8 }, (_, i) => currentYear + i);
  const monthNames = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      if (operationType === 'add_stock') {
        const qty = Number(quantity);
        if (!qty || qty <= 0) {
          throw new Error('Please enter a valid received quantity greater than 0.');
        }

        await api.addStockBatch(product.id, {
          quantity_received: qty,
          has_expiry: hasExpiry ? 1 : 0,
          expiry_month: hasExpiry ? expiryMonth : null,
          expiry_year: hasExpiry ? expiryYear : null
        });
      } else if (operationType === 'reduce_stock') {
        const qty = Number(quantity);
        if (!qty || qty <= 0) {
          throw new Error('Please enter a quantity to reduce.');
        }
        if (qty > product.total_quantity) {
          throw new Error(`Cannot reduce ${qty}: only ${product.total_quantity} units available in stock.`);
        }

        // Direct reduction without requiring reason or manual batch distribution
        await api.reduceStock(product.id, qty);
      } else if (operationType === 'remove_expired') {
        const qty = Number(quantity);
        if (!qty || qty <= 0) {
          throw new Error('Please enter the expired quantity to remove.');
        }

        await api.quickAdjustStock(product.id, -qty);
      } else if (operationType === 'correct_count') {
        const count = Number(newPhysicalCount);
        if (count < 0 || isNaN(count)) {
          throw new Error('Stock count cannot be negative.');
        }

        const delta = count - product.total_quantity;
        if (delta !== 0) {
          await api.quickAdjustStock(product.id, delta);
        }
      }

      onSuccess();
      onClose();
    } catch (err: any) {
      setError(err.message || 'Operation failed');
    } finally {
      setSubmitting(false);
    }
  };

  const getTitle = () => {
    switch (operationType) {
      case 'add_stock':
        return 'Receive New Product Stock';
      case 'reduce_stock':
        return 'Reduce Stock Quantity';
      case 'remove_expired':
        return 'Remove Expired Stock';
      case 'correct_count':
        return 'Correct Physical Stock Count';
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-lg overflow-hidden border border-slate-200 animate-in fade-in zoom-in-95 duration-150 max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50/60">
          <div>
            <h2 className="text-base font-bold text-slate-900">{getTitle()}</h2>
            <p className="text-xs text-slate-500 font-mono mt-0.5">
              {product.name} ({product.product_code})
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

        {/* Content Form */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto flex-1">
          {/* OPERATION 1: ADD STOCK */}
          {operationType === 'add_stock' && (
            <>
              <div className="p-3 bg-blue-50/80 border border-blue-200/80 rounded-lg text-blue-900 text-xs">
                <div className="font-semibold flex items-center gap-1.5 mb-1">
                  <Sparkles className="w-4 h-4 text-blue-600" />
                  <span>Auto-Generated Batch Number</span>
                </div>
                <p className="text-[11px] text-blue-800">
                  A unique batch number will be generated automatically for this stock consignment.
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Quantity Received <span className="text-red-500">*</span>
                </label>
                <input
                  type="number"
                  min="1"
                  required
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value === '' ? '' : parseInt(e.target.value, 10))}
                  placeholder="e.g. 50"
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 tabular-nums"
                />
              </div>

              <div>
                <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={hasExpiry}
                    onChange={(e) => setHasExpiry(e.target.checked)}
                    className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                  />
                  <span>This batch has an Expiry Date</span>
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
            </>
          )}

          {/* OPERATION 2: REDUCE STOCK (Direct deduction without requiring reason) */}
          {operationType === 'reduce_stock' && (
            <>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Quantity to Reduce <span className="text-red-500">*</span>
                </label>
                <div className="flex items-center gap-3">
                  <input
                    type="number"
                    min="1"
                    max={product.total_quantity}
                    required
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value === '' ? '' : parseInt(e.target.value, 10))}
                    placeholder="Enter quantity to deduct..."
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 tabular-nums"
                  />
                  <div className="text-xs text-slate-500 shrink-0">
                    In Stock: <span className="font-bold text-slate-800 tabular-nums">{product.total_quantity}</span>
                  </div>
                </div>
              </div>
            </>
          )}

          {/* OPERATION 3: REMOVE EXPIRED */}
          {operationType === 'remove_expired' && (
            <>
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-rose-900 text-xs">
                Expired units will be permanently deducted from current active inventory.
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Quantity to Remove <span className="text-red-500">*</span>
                </label>
                <input
                  type="number"
                  min="1"
                  max={product.total_quantity}
                  required
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value === '' ? '' : parseInt(e.target.value, 10))}
                  placeholder={`Available: ${product.total_quantity}`}
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 tabular-nums"
                />
              </div>
            </>
          )}

          {/* OPERATION 4: CORRECT COUNT */}
          {operationType === 'correct_count' && (
            <>
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-amber-900 text-xs">
                Enter the verified count of units physically counted on shelves or warehouse.
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Actual Physical Count <span className="text-red-500">*</span>
                </label>
                <input
                  type="number"
                  min="0"
                  required
                  value={newPhysicalCount}
                  onChange={(e) => setNewPhysicalCount(e.target.value === '' ? '' : parseInt(e.target.value, 10))}
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 tabular-nums"
                />
              </div>
            </>
          )}

          {/* Form Actions */}
          <div className="pt-4 border-t border-slate-100 flex items-center justify-between">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-600 hover:text-slate-800 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 px-5 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50 transition-colors shadow-xs cursor-pointer"
            >
              <Check className="w-4 h-4" />
              <span>{submitting ? 'Updating...' : 'Confirm'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
