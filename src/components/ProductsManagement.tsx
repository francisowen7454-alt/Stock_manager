import React, { useState, useRef } from 'react';
import {
  Search,
  Plus,
  ArrowUpDown,
  Eye,
  Edit2,
  Trash2,
  AlertTriangle,
  Minus,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Sparkles,
  Package,
  Printer,
  ScanBarcode
} from 'lucide-react';
import { Product } from '../types';
import { api } from '../api/client';

interface ProductsManagementProps {
  products: Product[];
  categories: string[];
  currency: string;
  loading: boolean;
  onOpenAddProduct: () => void;
  onOpenPrintModal?: () => void;
  onOpenBarcodeScanner?: () => void;
  onSelectProduct: (productId: number) => void;
  onEditProduct: (product: Product) => void;
  onDeleteProduct: (product: Product) => void;
  onStockUpdated: (productId: number, newTotal: number, newProductCode?: string) => void;
  onError?: (message: string) => void;
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  categoryFilter: string;
  setCategoryFilter: (cat: string) => void;
  expiryFilter: string;
  setExpiryFilter: (expiry: string) => void;
}

export const ProductsManagement: React.FC<ProductsManagementProps> = ({
  products,
  categories,
  currency,
  loading,
  onOpenAddProduct,
  onOpenPrintModal,
  onOpenBarcodeScanner,
  onSelectProduct,
  onEditProduct,
  onDeleteProduct,
  onStockUpdated,
  onError,
  searchQuery,
  setSearchQuery,
  categoryFilter,
  setCategoryFilter,
  expiryFilter,
  setExpiryFilter,
}) => {
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState<number>(40);

  // Default alphabetical sorting (A-Z)
  const [sortBy, setSortBy] = useState<'name' | 'total_quantity' | 'next_expiry_days_left'>('name');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');

  // Inline editable drafts:
  // - totalDrafts: user editing the Total Stock cell directly
  // - adjustDrafts: user typing a relative +/- quantity in Quick Stock Adjust
  const [totalDrafts, setTotalDrafts] = useState<Record<number, string>>({});
  const [adjustDrafts, setAdjustDrafts] = useState<Record<number, string>>({});
  const [adjustingId, setAdjustingId] = useState<number | null>(null);
  const skipBlurKeyRef = useRef<string | null>(null);

  const handleSort = (field: 'name' | 'total_quantity' | 'next_expiry_days_left') => {
    if (sortBy === field) {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
    } else {
      setSortBy(field);
      setSortOrder('asc');
    }
  };

  const clearTotalDraft = (productId: number) => {
    setTotalDrafts((prev) => {
      if (!(productId in prev)) return prev;
      const next = { ...prev };
      delete next[productId];
      return next;
    });
  };

  const clearAdjustDraft = (productId: number) => {
    setAdjustDrafts((prev) => {
      if (!(productId in prev)) return prev;
      const next = { ...prev };
      delete next[productId];
      return next;
    });
  };

  const focusNextInput = (field: 'total' | 'adjust', currentRowIndex: number) => {
    const nextEl = document.querySelector<HTMLInputElement>(
      `input[data-stock-field="${field}"][data-row-index="${currentRowIndex + 1}"]`
    );
    if (nextEl) {
      nextEl.focus();
      nextEl.select();
    }
  };

  // Commit direct Total Stock edit (on Enter or Blur)
  const commitTotalStock = async (product: Product) => {
    const raw = totalDrafts[product.id];
    if (raw === undefined) return;
    const trimmed = raw.trim();
    clearTotalDraft(product.id);

    if (trimmed === '') return;
    const parsed = parseInt(trimmed, 10);
    if (isNaN(parsed) || parsed < 0) {
      if (onError) onError('Total stock must be a whole number (0 or greater).');
      return;
    }
    if (parsed === product.total_quantity) return;

    setAdjustingId(product.id);
    try {
      const res = await api.setExactStock(product.id, parsed);
      if (!res.unchanged) {
        onStockUpdated(product.id, res.newTotal, res.newProductCode);
      }
    } catch (err: any) {
      if (onError) onError(err.message || 'Error updating total stock');
    } finally {
      setAdjustingId(null);
    }
  };

  // Commit Quick Stock Adjust typed number (on Enter or Blur)
  // Supports positive numbers (e.g. "5" or "+5" -> adds 5) and negative numbers (e.g. "-3" -> subtracts 3)
  const commitQuickAdjustInput = async (product: Product) => {
    const raw = adjustDrafts[product.id];
    if (raw === undefined) return;
    const trimmed = raw.trim();
    clearAdjustDraft(product.id);

    if (trimmed === '' || trimmed === '+' || trimmed === '-') return;
    const delta = parseInt(trimmed, 10);
    if (isNaN(delta) || delta === 0) return;

    if (delta < 0 && product.total_quantity < Math.abs(delta)) {
      if (onError) {
        onError(`Cannot reduce ${Math.abs(delta)} units: only ${product.total_quantity} units available in stock.`);
      }
      return;
    }

    setAdjustingId(product.id);
    try {
      const res = await api.quickAdjustStock(product.id, delta);
      if (!res.unchanged) {
        onStockUpdated(product.id, res.newTotal, res.newProductCode);
      }
    } catch (err: any) {
      if (onError) onError(err.message || 'Error adjusting stock');
    } finally {
      setAdjustingId(null);
    }
  };

  // Button-driven Quick Stock Adjust (- or +)
  const handleQuickAdjustButton = async (product: Product, deltaSign: 1 | -1) => {
    const raw = (adjustDrafts[product.id] ?? '').trim();
    const parsed = raw === '' ? 1 : Math.abs(parseInt(raw, 10));
    const qty = !isNaN(parsed) && parsed > 0 ? parsed : 1;
    const delta = deltaSign * qty;

    clearAdjustDraft(product.id);

    if (deltaSign === -1 && product.total_quantity < qty) {
      if (onError) {
        onError(`Cannot reduce ${qty} units: only ${product.total_quantity} units available in stock.`);
      }
      return;
    }

    setAdjustingId(product.id);
    try {
      const res = await api.quickAdjustStock(product.id, delta);
      if (!res.unchanged) {
        onStockUpdated(product.id, res.newTotal, res.newProductCode);
      }
    } catch (err: any) {
      if (onError) onError(err.message || 'Error updating stock');
    } finally {
      setAdjustingId(null);
    }
  };

  const filteredProducts = products.filter((p) => {
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      const matchesName = p.name.toLowerCase().includes(q);
      const matchesCode = p.product_code.toLowerCase().includes(q);
      const matchesBarcode = Boolean(p.barcode && p.barcode.toLowerCase().includes(q));
      if (!matchesName && !matchesCode && !matchesBarcode) return false;
    }
    if (categoryFilter !== 'all' && p.category !== categoryFilter) {
      return false;
    }
    if (expiryFilter !== 'all') {
      if (expiryFilter === 'expiring_soon') {
        if (!['expiring_3_months', 'expiring_2_months', 'expiring_1_month', 'expiring_this_month'].includes(p.expiry_status)) {
          return false;
        }
      } else if (p.expiry_status !== expiryFilter) {
        return false;
      }
    }
    return true;
  });

  const sortedProducts = [...filteredProducts].sort((a, b) => {
    const valA = a[sortBy];
    const valB = b[sortBy];
    if (typeof valA === 'string' && typeof valB === 'string') {
      const cmp = valA.localeCompare(valB, undefined, { sensitivity: 'base', numeric: true });
      return sortOrder === 'desc' ? -cmp : cmp;
    }
    if (valA < valB) return sortOrder === 'desc' ? 1 : -1;
    if (valA > valB) return sortOrder === 'desc' ? -1 : 1;
    return 0;
  });

  const effectivePerPage = itemsPerPage === 0 ? Math.max(sortedProducts.length, 1) : itemsPerPage;
  const totalPages = Math.ceil(sortedProducts.length / effectivePerPage) || 1;
  const safeCurrentPage = Math.min(currentPage, totalPages);
  const paginatedProducts = sortedProducts.slice(
    (safeCurrentPage - 1) * effectivePerPage,
    safeCurrentPage * effectivePerPage
  );

  const resetFilters = () => {
    setSearchQuery('');
    setCategoryFilter('all');
    setExpiryFilter('all');
    setCurrentPage(1);
  };

  const hasActiveFilters = searchQuery !== '' || categoryFilter !== 'all' || expiryFilter !== 'all';

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl mx-auto">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Products Management</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Monitor product inventory, track batch expiry schedules, and perform instant inline stock adjustments.
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {onOpenBarcodeScanner && (
            <button
              onClick={onOpenBarcodeScanner}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-sm font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors shadow-2xs whitespace-nowrap cursor-pointer"
              title="Scan barcode using device camera for instant lookup or dispense"
            >
              <ScanBarcode className="w-4 h-4" />
              <span>Scan Barcode</span>
            </button>
          )}
          {onOpenPrintModal && (
            <button
              onClick={onOpenPrintModal}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-sm font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors shadow-2xs cursor-pointer"
              title="Print official inventory audit sheet"
            >
              <Printer className="w-4 h-4 text-blue-600" />
              <span>Print Inventory</span>
            </button>
          )}
          <button
            onClick={onOpenAddProduct}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors shadow-xs cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add Product</span>
          </button>
        </div>
      </div>

      {/* Filter and Search Bar (Stock Status Filter removed as requested) */}
      <div className="bg-white p-4 rounded-xl border border-slate-200/90 shadow-2xs space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {/* Search input */}
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setCurrentPage(1);
              }}
              placeholder="Search by product name, barcode, or code..."
              className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 focus:bg-white"
            />
          </div>

          {/* Category Filter */}
          <div>
            <select
              value={categoryFilter}
              onChange={(e) => {
                setCategoryFilter(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full py-2 px-3 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
            >
              <option value="all">All Categories</option>
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          {/* Expiry Status Filter */}
          <div className="flex items-center gap-2">
            <select
              value={expiryFilter}
              onChange={(e) => {
                setExpiryFilter(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full py-2 px-3 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
            >
              <option value="all">All Expiry Statuses</option>
              <option value="expiring_soon">Expiring Soon (≤ 3 Months)</option>
              <option value="expiring_1_month">Expiring in 1 Month</option>
              <option value="expiring_2_months">Expiring in 2 Months</option>
              <option value="expiring_3_months">Expiring in 3 Months</option>
              <option value="expired">Expired</option>
              <option value="good">Good (&gt; 3 Months)</option>
            </select>

            {hasActiveFilters && (
              <button
                onClick={resetFilters}
                className="p-2 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg shrink-0 transition-colors"
                title="Reset filters"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Products Table Card */}
      <div className="bg-white rounded-xl border border-slate-200/90 shadow-2xs overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-slate-400">Loading products...</div>
        ) : sortedProducts.length === 0 ? (
          <div className="p-12 text-center text-slate-500">
            <Package className="w-10 h-10 text-slate-300 mx-auto mb-3" />
            <h3 className="text-base font-semibold text-slate-800">No products found</h3>
            <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
              {hasActiveFilters
                ? 'Try adjusting your search query or category filters.'
                : 'Start by adding your first product to the inventory.'}
            </p>
            {hasActiveFilters ? (
              <button
                onClick={resetFilters}
                className="mt-4 px-3.5 py-1.5 text-xs font-semibold text-blue-600 bg-blue-50 rounded-lg hover:bg-blue-100"
              >
                Clear all filters
              </button>
            ) : (
              <button
                onClick={onOpenAddProduct}
                className="mt-4 px-4 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700"
              >
                Add New Product
              </button>
            )}
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50/80 text-slate-500 uppercase tracking-wider border-b border-slate-200/80">
                  <tr>
                    <th className="py-3 px-4 font-semibold w-12 text-center">#</th>
                    <th
                      onClick={() => handleSort('name')}
                      className="py-3 px-4 font-semibold cursor-pointer hover:text-slate-800 select-none"
                    >
                      <div className="flex items-center gap-1.5">
                        <span>Product Name</span>
                        <span className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 font-bold text-[10px] border border-blue-200/70">
                          {sortBy === 'name' ? (sortOrder === 'asc' ? 'A–Z' : 'Z–A') : 'A–Z'}
                        </span>
                        <ArrowUpDown className="w-3 h-3 text-slate-400" />
                      </div>
                    </th>
                    <th className="py-3 px-4 font-semibold">Category</th>
                    <th
                      onClick={() => handleSort('total_quantity')}
                      className="py-3 px-4 font-semibold text-right cursor-pointer hover:text-slate-800 select-none"
                    >
                      <div className="flex items-center justify-end gap-1.5">
                        <span>Total Stock</span>
                        <ArrowUpDown className="w-3 h-3 text-slate-400" />
                      </div>
                    </th>
                    <th
                      onClick={() => handleSort('next_expiry_days_left')}
                      className="py-3 px-4 font-semibold cursor-pointer hover:text-slate-800 select-none"
                    >
                      <div className="flex items-center gap-1.5">
                        <span>Nearest Expiry</span>
                        <ArrowUpDown className="w-3 h-3 text-slate-400" />
                      </div>
                    </th>
                    {/* INLINE ACTION STEPPER BOX */}
                    <th className="py-3 px-4 font-semibold text-center w-64 bg-blue-50/50">
                      <div className="flex items-center justify-center gap-1.5 text-blue-900 font-bold">
                        <Sparkles className="w-3.5 h-3.5 text-blue-600" />
                        <span>Quick Stock Adjust (+ / -)</span>
                      </div>
                    </th>
                    <th className="py-3 px-4 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paginatedProducts.map((p, index) => {
                    const rowNumber = (safeCurrentPage - 1) * effectivePerPage + index + 1;
                    const isAdjusting = adjustingId === p.id;
                    const totalInputVal =
                      totalDrafts[p.id] !== undefined ? totalDrafts[p.id] : String(p.total_quantity);
                    const adjustInputVal = adjustDrafts[p.id] ?? '';
                    const buttonQtyPreview = (() => {
                      const n = Math.abs(parseInt(adjustInputVal.trim(), 10));
                      return !isNaN(n) && n > 0 ? n : 1;
                    })();

                    // Expiry badge indicator
                    let expiryBadge = null;
                    if (p.has_expired_batches) {
                      expiryBadge = (
                        <span className="inline-flex items-center gap-1 text-[11px] text-rose-600 font-medium">
                          <AlertTriangle className="w-3 h-3" />
                          <span>Expired batch</span>
                        </span>
                      );
                    }

                    return (
                      <tr key={p.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-3.5 px-4 text-center text-slate-400 font-mono text-[11px]">
                          {rowNumber}
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-3">
                            <div className="w-9 h-9 rounded-lg bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-600 shrink-0 font-bold text-xs">
                              {p.name.charAt(0)}
                            </div>
                            <div className="min-w-0">
                              <button
                                onClick={() => onSelectProduct(p.id)}
                                className="font-semibold text-slate-900 hover:text-blue-600 text-left truncate block max-w-sm transition-colors cursor-pointer"
                              >
                                {p.name}
                              </button>
                              <div className="flex items-center gap-2 text-[11px] text-slate-400 mt-0.5 font-mono flex-wrap">
                                <span>{p.product_code}</span>
                                {p.barcode && (
                                  <>
                                    <span>·</span>
                                    <span>EAN: {p.barcode}</span>
                                  </>
                                )}
                                {p.selling_price && (
                                  <>
                                    <span>·</span>
                                    <span>{p.selling_price.toLocaleString()} {currency}</span>
                                  </>
                                )}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-4">
                          <span className="text-slate-600">{p.category}</span>
                        </td>

                        {/* DIRECTLY EDITABLE TOTAL STOCK (Press Enter or move to next product to save) */}
                        <td className="py-2.5 px-4 text-right">
                          <div className="flex justify-end">
                            <input
                              type="text"
                              inputMode="numeric"
                              data-stock-field="total"
                              data-row-index={index}
                              disabled={isAdjusting}
                              value={totalInputVal}
                              aria-label={`Edit total stock for ${p.name}`}
                              title="Click to edit Total Stock directly. Press Enter or move to another product to save."
                              onFocus={(e) => {
                                setTotalDrafts((prev) => ({
                                  ...prev,
                                  [p.id]: String(p.total_quantity)
                                }));
                                e.currentTarget.select();
                              }}
                              onChange={(e) => {
                                const cleaned = e.target.value.replace(/[^\d]/g, '');
                                setTotalDrafts((prev) => ({ ...prev, [p.id]: cleaned }));
                              }}
                              onBlur={() => {
                                const key = `total:${p.id}`;
                                if (skipBlurKeyRef.current === key) {
                                  skipBlurKeyRef.current = null;
                                  return;
                                }
                                commitTotalStock(p);
                              }}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  skipBlurKeyRef.current = `total:${p.id}`;
                                  commitTotalStock(p);
                                  focusNextInput('total', index);
                                } else if (e.key === 'Escape') {
                                  skipBlurKeyRef.current = `total:${p.id}`;
                                  clearTotalDraft(p.id);
                                  e.currentTarget.blur();
                                }
                              }}
                              className="w-20 text-right py-1.5 px-2.5 text-sm font-bold tabular-nums bg-white border border-slate-200 hover:border-blue-400 focus:border-blue-600 focus:ring-2 focus:ring-blue-500/20 rounded-lg text-slate-900 focus:outline-none transition-colors disabled:opacity-50"
                            />
                          </div>
                        </td>

                        <td className="py-3.5 px-4">
                          <div className="font-medium text-slate-700 tabular-nums">
                            {p.next_expiry}
                          </div>
                          {expiryBadge}
                        </td>

                        {/* INLINE QUICK STOCK ADJUST (+ / - OR TYPE & PRESS ENTER / MOVE AWAY) */}
                        <td className="py-2.5 px-4 bg-blue-50/30">
                          <div className="flex items-center justify-center gap-1">
                            {/* MINUS BUTTON */}
                            <button
                              type="button"
                              disabled={isAdjusting || p.total_quantity <= 0}
                              onMouseDown={(e) => e.preventDefault()}
                              onClick={() => handleQuickAdjustButton(p, -1)}
                              title={`Reduce stock by ${buttonQtyPreview} unit(s)`}
                              className="w-7 h-7 flex items-center justify-center rounded-lg bg-white border border-slate-300 hover:bg-rose-50 hover:border-rose-300 hover:text-rose-600 disabled:opacity-40 transition-colors font-bold text-slate-700 shadow-2xs cursor-pointer"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>

                            {/* EDITABLE QUICK ADJUST NUMBER INPUT BOX */}
                            <input
                              type="text"
                              inputMode="numeric"
                              data-stock-field="adjust"
                              data-row-index={index}
                              disabled={isAdjusting}
                              value={adjustInputVal}
                              placeholder="± 0"
                              aria-label={`Quick adjust stock for ${p.name}`}
                              title="Type + or - quantity (e.g. 5 or -3) and press Enter or move to another product to update Total Stock immediately."
                              onChange={(e) => {
                                // Allow optional leading + or - followed by digits
                                const raw = e.target.value;
                                if (/^[+-]?\d*$/.test(raw)) {
                                  setAdjustDrafts((prev) => ({ ...prev, [p.id]: raw }));
                                }
                              }}
                              onBlur={() => {
                                const key = `adjust:${p.id}`;
                                if (skipBlurKeyRef.current === key) {
                                  skipBlurKeyRef.current = null;
                                  return;
                                }
                                commitQuickAdjustInput(p);
                              }}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  skipBlurKeyRef.current = `adjust:${p.id}`;
                                  commitQuickAdjustInput(p);
                                  focusNextInput('adjust', index);
                                } else if (e.key === 'Escape') {
                                  skipBlurKeyRef.current = `adjust:${p.id}`;
                                  clearAdjustDraft(p.id);
                                  e.currentTarget.blur();
                                }
                              }}
                              className="w-16 text-center py-1 px-1.5 text-xs font-bold tabular-nums bg-white border border-slate-300 hover:border-blue-400 focus:border-blue-600 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 text-slate-900 placeholder:text-slate-400 placeholder:font-normal"
                            />

                            {/* PLUS BUTTON */}
                            <button
                              type="button"
                              disabled={isAdjusting}
                              onMouseDown={(e) => e.preventDefault()}
                              onClick={() => handleQuickAdjustButton(p, 1)}
                              title={`Add ${buttonQtyPreview} unit(s) to stock`}
                              className="w-7 h-7 flex items-center justify-center rounded-lg bg-blue-600 border border-blue-600 text-white hover:bg-blue-700 disabled:opacity-40 transition-colors font-bold shadow-2xs cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          {isAdjusting && (
                            <div className="text-[10px] text-blue-600 text-center mt-1 animate-pulse font-medium">
                              Updating...
                            </div>
                          )}
                        </td>

                        {/* ROW ACTIONS: VIEW, EDIT, DELETE */}
                        <td className="py-3.5 px-4 text-right">
                          <div className="flex items-center justify-end gap-1">
                            <button
                              onClick={() => onSelectProduct(p.id)}
                              className="p-1.5 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded-md transition-colors cursor-pointer"
                              title="View Batches & Stock Details"
                            >
                              <Eye className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => onEditProduct(p)}
                              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:text-blue-700 bg-slate-100 hover:bg-blue-50 rounded-md transition-colors cursor-pointer"
                              title="Edit Product Details"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                              <span className="hidden xl:inline">Edit</span>
                            </button>
                            <button
                              onClick={() => onDeleteProduct(p)}
                              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-rose-600 hover:text-white bg-rose-50 hover:bg-rose-600 rounded-md transition-colors cursor-pointer"
                              title="Delete Product"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span className="hidden xl:inline">Delete</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Pagination & Display Size Controls */}
            <div className="px-5 py-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
              <div className="flex items-center gap-3">
                <span>
                  Showing <span className="font-semibold text-slate-800">{(safeCurrentPage - 1) * effectivePerPage + 1}</span> to{' '}
                  <span className="font-semibold text-slate-800">
                    {Math.min(safeCurrentPage * effectivePerPage, sortedProducts.length)}
                  </span>{' '}
                  of <span className="font-semibold text-slate-800">{sortedProducts.length}</span> products (sorted{' '}
                  {sortBy === 'name' ? (sortOrder === 'asc' ? 'A–Z' : 'Z–A') : sortBy})
                </span>
                <select
                  value={itemsPerPage}
                  onChange={(e) => {
                    setItemsPerPage(parseInt(e.target.value, 10));
                    setCurrentPage(1);
                  }}
                  className="py-1 px-2 text-xs bg-slate-50 border border-slate-200 rounded-md text-slate-700 focus:outline-none focus:border-blue-500"
                >
                  <option value={15}>15 / page</option>
                  <option value={40}>40 / page</option>
                  <option value={0}>Show All</option>
                </select>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  disabled={safeCurrentPage === 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  className="p-1.5 rounded border border-slate-200 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="px-2 font-medium text-slate-700">
                  Page {safeCurrentPage} of {totalPages}
                </span>
                <button
                  disabled={safeCurrentPage >= totalPages}
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  className="p-1.5 rounded border border-slate-200 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
