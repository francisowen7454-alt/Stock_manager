import React, { useState, useEffect } from 'react';
import {
  X,
  PlusCircle,
  MinusCircle,
  AlertTriangle,
  Clock,
  CheckCircle2,
  Package,
  Edit2
} from 'lucide-react';
import { ProductDetail, ProductBatch, AppSettings } from '../types';
import { api } from '../api/client';
import { StockOperationsModal, StockOperationType } from './StockOperationsModal';

interface ProductDetailModalProps {
  productId: number | null;
  isOpen: boolean;
  onClose: () => void;
  onRefreshList: () => void;
  settings: AppSettings;
  onEditProduct: (product: any) => void;
}

export const ProductDetailModal: React.FC<ProductDetailModalProps> = ({
  productId,
  isOpen,
  onClose,
  onRefreshList,
  settings,
  onEditProduct
}) => {
  const [product, setProduct] = useState<ProductDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Active stock operation modal
  const [opModalOpen, setOpModalOpen] = useState(false);
  const [currentOp, setCurrentOp] = useState<StockOperationType>('add_stock');
  const [targetBatch, setTargetBatch] = useState<ProductBatch | undefined>(undefined);

  const fetchDetail = async () => {
    if (!productId) return;
    setLoading(true);
    setError(null);
    try {
      const data = await api.getProduct(productId);
      setProduct(data);
    } catch (err: any) {
      setError(err.message || 'Failed to load product details');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen && productId) {
      fetchDetail();
    } else {
      setProduct(null);
    }
  }, [isOpen, productId]);

  if (!isOpen || !productId) return null;

  const openOperation = (op: StockOperationType, batch?: ProductBatch) => {
    setCurrentOp(op);
    setTargetBatch(batch);
    setOpModalOpen(true);
  };

  return (
    <>
      <div className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
        <div className="bg-white rounded-xl shadow-2xl w-full max-w-3xl overflow-hidden border border-slate-200 animate-in fade-in zoom-in-95 duration-150 max-h-[92vh] flex flex-col">
          {/* Header */}
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50/70">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-blue-600 text-white flex items-center justify-center font-bold text-sm shadow-xs">
                {product?.name.charAt(0) || 'P'}
              </div>
              <div>
                <h2 className="text-lg font-bold text-slate-900 leading-tight">
                  {product ? product.name : 'Loading...'}
                </h2>
                <div className="flex items-center gap-2 text-xs text-slate-500 font-mono mt-0.5 flex-wrap">
                  <span>{product?.product_code}</span>
                  {product?.barcode && (
                    <>
                      <span>·</span>
                      <span>Barcode: {product.barcode}</span>
                    </>
                  )}
                  <span>·</span>
                  <span className="font-sans">{product?.category}</span>
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {product && (
                <button
                  onClick={() => onEditProduct(product)}
                  className="p-1.5 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                  title="Edit Product Details"
                >
                  <Edit2 className="w-4 h-4" />
                </button>
              )}
              <button
                onClick={onClose}
                className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {loading ? (
            <div className="p-12 text-center text-slate-400">Loading product details...</div>
          ) : error ? (
            <div className="p-6 text-center text-rose-600 text-sm">{error}</div>
          ) : product ? (
            <div className="overflow-y-auto p-6 space-y-6 flex-1">
              {/* Summary Metric Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div className="p-3.5 bg-slate-50 border border-slate-200/80 rounded-xl">
                  <div className="text-[11px] font-medium text-slate-500">Total Stock Available</div>
                  <div className="text-xl font-bold text-slate-900 mt-1 tabular-nums">
                    {product.total_quantity}
                  </div>
                </div>

                <div className="p-3.5 bg-slate-50 border border-slate-200/80 rounded-xl">
                  <div className="text-[11px] font-medium text-slate-500">Minimum Stock Level</div>
                  <div className="text-xl font-bold text-slate-900 mt-1 tabular-nums">
                    {product.min_stock_level}
                  </div>
                </div>

                <div className="p-3.5 bg-slate-50 border border-slate-200/80 rounded-xl">
                  <div className="text-[11px] font-medium text-slate-500">Selling Price</div>
                  <div className="text-xl font-bold text-blue-700 mt-1 tabular-nums">
                    {product.selling_price ? `${product.selling_price.toLocaleString()} ${settings.currency}` : 'Not set'}
                  </div>
                </div>
              </div>

              {/* Batches Section */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">Batches & Expiry Dates</h3>
                    <p className="text-xs text-slate-500">Batch details, current balance, and expiry timeline</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => openOperation('add_stock')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors shadow-2xs cursor-pointer"
                    >
                      <PlusCircle className="w-3.5 h-3.5" />
                      <span>Add New Batch</span>
                    </button>
                    <button
                      onClick={() => openOperation('reduce_stock')}
                      disabled={product.total_quantity <= 0}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-40 transition-colors shadow-2xs cursor-pointer"
                    >
                      <MinusCircle className="w-3.5 h-3.5 text-amber-600" />
                      <span>Reduce Stock</span>
                    </button>
                  </div>
                </div>

                {product.batches.length === 0 ? (
                  <div className="p-8 border border-dashed border-slate-200 rounded-xl text-center text-slate-500">
                    <Package className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                    <p className="text-xs font-medium text-slate-700">No active stock batches found</p>
                    <button
                      onClick={() => openOperation('add_stock')}
                      className="mt-3 px-3 py-1.5 text-xs font-semibold text-blue-600 bg-blue-50 rounded-lg hover:bg-blue-100 cursor-pointer"
                    >
                      Add Initial Batch
                    </button>
                  </div>
                ) : (
                  <div className="border border-slate-200 rounded-xl overflow-hidden shadow-2xs">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50/80 text-slate-500 uppercase tracking-wider border-b border-slate-200">
                        <tr>
                          <th className="py-2.5 px-4 font-semibold">Batch No.</th>
                          <th className="py-2.5 px-4 font-semibold text-right">Received</th>
                          <th className="py-2.5 px-4 font-semibold text-right">Current Balance</th>
                          <th className="py-2.5 px-4 font-semibold">Expiry Date</th>
                          <th className="py-2.5 px-4 font-semibold">Status</th>
                          <th className="py-2.5 px-4 font-semibold text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {product.batches.map((batch) => {
                          const isExpired = batch.expiry_status === 'expired';
                          const is1M = batch.expiry_status === 'expiring_1_month' || batch.expiry_status === 'expiring_this_month';
                          const is2M = batch.expiry_status === 'expiring_2_months';
                          const is3M = batch.expiry_status === 'expiring_3_months';

                          let badgeClass = 'bg-emerald-50 text-emerald-700 border-emerald-200';
                          if (isExpired) {
                            badgeClass = 'bg-rose-50 text-rose-700 border-rose-200';
                          } else if (is1M) {
                            badgeClass = 'bg-red-50 text-red-700 border-red-200';
                          } else if (is2M) {
                            badgeClass = 'bg-amber-50 text-amber-700 border-amber-200';
                          } else if (is3M) {
                            badgeClass = 'bg-yellow-50 text-yellow-800 border-yellow-200';
                          }

                          return (
                            <tr
                              key={batch.id}
                              className={`hover:bg-slate-50/60 transition-colors ${
                                batch.current_quantity === 0 ? 'opacity-50' : ''
                              }`}
                            >
                              <td className="py-3 px-4 font-mono font-medium text-slate-900">
                                {batch.batch_number}
                              </td>
                              <td className="py-3 px-4 text-right text-slate-500 tabular-nums">
                                {batch.quantity_received}
                              </td>
                              <td className="py-3 px-4 text-right font-bold text-slate-900 tabular-nums">
                                {batch.current_quantity}
                              </td>
                              <td className="py-3 px-4 text-slate-700 tabular-nums">
                                {batch.formatted_expiry}
                              </td>
                              <td className="py-3 px-4">
                                <span className={`inline-flex px-2 py-0.5 rounded text-[11px] font-semibold border ${badgeClass}`}>
                                  {batch.expiry_label}
                                </span>
                              </td>
                              <td className="py-3 px-4 text-right">
                                <div className="flex items-center justify-end gap-1.5">
                                  {isExpired && batch.current_quantity > 0 && (
                                    <button
                                      onClick={() => openOperation('remove_expired', batch)}
                                      className="px-2 py-1 bg-rose-50 hover:bg-rose-100 text-rose-700 rounded font-semibold text-[11px] transition-colors cursor-pointer"
                                      title="Remove expired units"
                                    >
                                      Remove Expired
                                    </button>
                                  )}
                                  <button
                                    onClick={() => openOperation('correct_count', batch)}
                                    className="px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded font-medium text-[11px] transition-colors cursor-pointer"
                                    title="Physical count correction"
                                  >
                                    Adjust Count
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          ) : null}

          {/* Footer */}
          <div className="px-6 py-3 border-t border-slate-200 bg-slate-50/50 flex justify-end">
            <button
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      </div>

      {/* Stock Operations Sub-modal */}
      {product && (
        <StockOperationsModal
          isOpen={opModalOpen}
          onClose={() => setOpModalOpen(false)}
          onSuccess={() => {
            fetchDetail();
            onRefreshList();
          }}
          product={product}
          batches={product.batches}
          operationType={currentOp}
          initialBatch={targetBatch}
          settings={settings}
        />
      )}
    </>
  );
};
