import React, { useState, useEffect } from 'react';
import {
  X,
  Printer,
  Download,
  FileText,
  Boxes,
  Layers,
  Clock,
  ShieldCheck,
  CheckCircle2
} from 'lucide-react';
import { Product, Asset, DashboardData, StoreInfo } from '../types';

interface PrintReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  products: Product[];
  assets: Asset[];
  dashboardData: DashboardData | null;
  storeInfo: StoreInfo | null;
  currency: string;
  defaultReportType?: 'products' | 'assets' | 'expiry';
}

export const PrintReportModal: React.FC<PrintReportModalProps> = ({
  isOpen,
  onClose,
  products,
  assets,
  dashboardData,
  storeInfo,
  currency,
  defaultReportType = 'products'
}) => {
  const [reportType, setReportType] = useState<'products' | 'assets' | 'expiry'>(defaultReportType);

  useEffect(() => {
    if (isOpen) {
      setReportType(defaultReportType);
    }
  }, [isOpen, defaultReportType]);

  if (!isOpen) return null;

  const handlePrint = () => {
    window.print();
  };

  const storeName = storeInfo?.store_name || 'BF Suma Health Store';
  const ownerName = storeInfo?.owner_name || 'Authorized Store Owner';
  const phone = storeInfo?.phone || '';
  const location = storeInfo?.location || '';

  const currentDate = new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  }).format(new Date());

  const totalStockQty = products.reduce((sum, p) => sum + (p.total_quantity || 0), 0);
  const totalAssetsQty = assets.reduce((sum, a) => sum + (a.quantity || 1), 0);

  const expiringBatches = dashboardData?.productsNearingExpiry || [];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-900/60 backdrop-blur-xs print:static print:inset-auto print:block print:p-0 print:bg-white">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden border border-slate-200 print:max-w-none print:max-h-none print:block print:overflow-visible print:shadow-none print:border-0 print:rounded-none">
        {/* Header - Hidden on paper */}
        <div className="no-print px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-900 text-white shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-600 flex items-center justify-center text-white shadow-md shadow-blue-500/20">
              <Printer className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">Print Store Reports &amp; Audit Sheets</h2>
              <p className="text-xs text-slate-300">Official printable sheets for physical stock-taking and audits</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handlePrint}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs rounded-lg transition-colors flex items-center gap-1.5 shadow-sm cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>Print Document (Ctrl+P)</span>
            </button>
            <button
              onClick={onClose}
              className="text-slate-400 hover:text-white p-1.5 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Report Selector Bar - Hidden on paper */}
        <div className="no-print px-6 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-600">
            <span>Select Report Sheet:</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setReportType('products')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
                reportType === 'products'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Boxes className="w-3.5 h-3.5" />
              <span>Products Stock ({products.length})</span>
            </button>
            <button
              onClick={() => setReportType('assets')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
                reportType === 'assets'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Office Assets ({assets.length})</span>
            </button>
            <button
              onClick={() => setReportType('expiry')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
                reportType === 'expiry'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              <span>Expiry Schedule ({expiringBatches.length})</span>
            </button>
          </div>
        </div>

        {/* Printable Document Preview Area */}
        <div className="p-6 sm:p-8 overflow-y-auto flex-1 bg-white text-slate-900 print:p-0 print:overflow-visible">
          {/* Printable Document Header */}
          <div className="border-b-2 border-slate-900 pb-4 mb-6">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-xl sm:text-2xl font-black uppercase tracking-tight text-slate-950">
                    {storeName}
                  </h1>
                </div>
                <p className="text-xs font-semibold text-slate-600 uppercase tracking-wide mt-0.5">
                  Authorized BF Suma Distributor &bull; Health Supplements &amp; Assets Register
                </p>
                {(location || phone) && (
                  <p className="text-xs text-slate-500 mt-1">
                    {location && <span>Location: {location}</span>}
                    {location && phone && <span> &bull; </span>}
                    {phone && <span>Tel: {phone}</span>}
                  </p>
                )}
              </div>
              <div className="text-left sm:text-right shrink-0">
                <span className="inline-block px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider bg-slate-100 border border-slate-300 rounded text-slate-800">
                  {reportType === 'products' && 'Official Stock Inventory Audit'}
                  {reportType === 'assets' && 'Office Assets Registry'}
                  {reportType === 'expiry' && 'Supplement Batch Expiry Schedule'}
                </span>
                <p className="text-[11px] text-slate-500 mt-1.5">
                  Generated: <span className="font-mono font-medium text-slate-800">{currentDate}</span>
                </p>
                <p className="text-[11px] text-slate-500">
                  Store Owner: <span className="font-semibold text-slate-800">{ownerName}</span>
                </p>
              </div>
            </div>
          </div>

          {/* Key Summary KPI Box */}
          <div className="grid grid-cols-3 gap-3 mb-6 p-3 bg-slate-50 rounded-lg border border-slate-200 text-center">
            {reportType === 'products' && (
              <>
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-500 block">Total Product Items</span>
                  <span className="text-base font-bold text-slate-900">{products.length} Items</span>
                </div>
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-500 block">Total Stock Units</span>
                  <span className="text-base font-bold text-blue-700">{totalStockQty.toLocaleString()} Units</span>
                </div>
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-500 block">Inventory State</span>
                  <span className="text-base font-bold text-emerald-700">
                    {products.length === 0 ? 'Empty (Ready for Entry)' : 'Active Stock'}
                  </span>
                </div>
              </>
            )}

            {reportType === 'assets' && (
              <>
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-500 block">Total Asset Records</span>
                  <span className="text-base font-bold text-slate-900">{assets.length}</span>
                </div>
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-500 block">Total Physical Units</span>
                  <span className="text-base font-bold text-indigo-700">{totalAssetsQty}</span>
                </div>
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-500 block">Asset Registry State</span>
                  <span className="text-base font-bold text-slate-700">
                    {assets.length === 0 ? 'Empty (Ready for Entry)' : 'Verified'}
                  </span>
                </div>
              </>
            )}

            {reportType === 'expiry' && (
              <>
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-500 block">Batches Monitored</span>
                  <span className="text-base font-bold text-slate-900">{expiringBatches.length}</span>
                </div>
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-500 block">Expired Batches</span>
                  <span className="text-base font-bold text-rose-700">
                    {dashboardData?.metrics?.expiredCount || 0}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-500 block">Expiring ≤ 3 Months</span>
                  <span className="text-base font-bold text-amber-700">
                    {dashboardData?.metrics?.expiringSoonCount || 0}
                  </span>
                </div>
              </>
            )}
          </div>

          {/* TABLE CONTENT */}
          {reportType === 'products' && (
            <div>
              {products.length === 0 ? (
                <div className="py-12 text-center border border-dashed border-slate-300 rounded-lg p-6">
                  <p className="text-sm font-semibold text-slate-700">Database is Currently Empty</p>
                  <p className="text-xs text-slate-500 mt-1">
                    No products have been added yet. As the store owner, use "Add Product" to enter your genuine BF Suma stock.
                  </p>
                </div>
              ) : (
                <table className="w-full text-left text-xs border border-slate-300">
                  <thead className="bg-slate-100 text-slate-800">
                    <tr>
                      <th className="py-2 px-3 border border-slate-300 font-bold w-10">#</th>
                      <th className="py-2 px-3 border border-slate-300 font-bold">Product Name</th>
                      <th className="py-2 px-3 border border-slate-300 font-bold">Code</th>
                      <th className="py-2 px-3 border border-slate-300 font-bold">Category</th>
                      <th className="py-2 px-3 border border-slate-300 font-bold text-right">In Stock</th>
                      <th className="py-2 px-3 border border-slate-300 font-bold text-right">Selling Price</th>
                      <th className="py-2 px-3 border border-slate-300 font-bold">Physical Count</th>
                    </tr>
                  </thead>
                  <tbody>
                    {products.map((p, idx) => (
                      <tr key={p.id} className="even:bg-slate-50">
                        <td className="py-2 px-3 border border-slate-300 text-slate-500">{idx + 1}</td>
                        <td className="py-2 px-3 border border-slate-300 font-semibold text-slate-900">{p.name}</td>
                        <td className="py-2 px-3 border border-slate-300 font-mono text-[11px] text-slate-700">{p.product_code}</td>
                        <td className="py-2 px-3 border border-slate-300 text-slate-600">{p.category}</td>
                        <td className="py-2 px-3 border border-slate-300 text-right font-bold text-slate-900 tabular-nums">
                          {p.total_quantity}
                        </td>
                        <td className="py-2 px-3 border border-slate-300 text-right font-medium tabular-nums">
                          {p.selling_price ? `${p.selling_price.toLocaleString()} ${currency}` : '-'}
                        </td>
                        <td className="py-2 px-3 border border-slate-300 text-slate-400 w-24">
                          [ &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; ]
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {reportType === 'assets' && (
            <div>
              {assets.length === 0 ? (
                <div className="py-12 text-center border border-dashed border-slate-300 rounded-lg p-6">
                  <p className="text-sm font-semibold text-slate-700">Assets Registry is Currently Empty</p>
                  <p className="text-xs text-slate-500 mt-1">
                    No office equipment or fixtures registered yet. Click "Add Asset" to register store equipment.
                  </p>
                </div>
              ) : (
                <table className="w-full text-left text-xs border border-slate-300">
                  <thead className="bg-slate-100 text-slate-800">
                    <tr>
                      <th className="py-2 px-3 border border-slate-300 font-bold w-10">#</th>
                      <th className="py-2 px-3 border border-slate-300 font-bold">Asset Name</th>
                      <th className="py-2 px-3 border border-slate-300 font-bold">Category</th>
                      <th className="py-2 px-3 border border-slate-300 font-bold text-right">Qty</th>
                      <th className="py-2 px-3 border border-slate-300 font-bold">Condition</th>
                      <th className="py-2 px-3 border border-slate-300 font-bold">Status</th>
                      <th className="py-2 px-3 border border-slate-300 font-bold">Location</th>
                      <th className="py-2 px-3 border border-slate-300 font-bold">Serial / Model</th>
                    </tr>
                  </thead>
                  <tbody>
                    {assets.map((a, idx) => (
                      <tr key={a.id} className="even:bg-slate-50">
                        <td className="py-2 px-3 border border-slate-300 text-slate-500">{idx + 1}</td>
                        <td className="py-2 px-3 border border-slate-300 font-semibold text-slate-900">{a.name}</td>
                        <td className="py-2 px-3 border border-slate-300 text-slate-600">{a.category}</td>
                        <td className="py-2 px-3 border border-slate-300 text-right font-bold tabular-nums">{a.quantity}</td>
                        <td className="py-2 px-3 border border-slate-300 text-slate-700">{a.condition}</td>
                        <td className="py-2 px-3 border border-slate-300 text-slate-700">{a.status}</td>
                        <td className="py-2 px-3 border border-slate-300 text-slate-600">{a.assigned_location || '-'}</td>
                        <td className="py-2 px-3 border border-slate-300 font-mono text-[11px] text-slate-600">
                          {a.serial_number || a.model || '-'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {reportType === 'expiry' && (
            <div>
              {expiringBatches.length === 0 ? (
                <div className="py-12 text-center border border-dashed border-slate-300 rounded-lg p-6">
                  <p className="text-sm font-semibold text-emerald-800">All Product Batches Are Fresh &amp; Healthy</p>
                  <p className="text-xs text-slate-500 mt-1">
                    No batches expiring within the next 3 months or expired.
                  </p>
                </div>
              ) : (
                <table className="w-full text-left text-xs border border-slate-300">
                  <thead className="bg-slate-100 text-slate-800">
                    <tr>
                      <th className="py-2 px-3 border border-slate-300 font-bold w-10">#</th>
                      <th className="py-2 px-3 border border-slate-300 font-bold">Product Name</th>
                      <th className="py-2 px-3 border border-slate-300 font-bold">Batch No.</th>
                      <th className="py-2 px-3 border border-slate-300 font-bold">Expiry Date</th>
                      <th className="py-2 px-3 border border-slate-300 font-bold text-right">Quantity</th>
                      <th className="py-2 px-3 border border-slate-300 font-bold">Expiry Stage</th>
                      <th className="py-2 px-3 border border-slate-300 font-bold">Required Store Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {expiringBatches.map((item, idx) => (
                      <tr key={item.batch_id} className="even:bg-slate-50">
                        <td className="py-2 px-3 border border-slate-300 text-slate-500">{idx + 1}</td>
                        <td className="py-2 px-3 border border-slate-300 font-semibold text-slate-900">{item.product_name}</td>
                        <td className="py-2 px-3 border border-slate-300 font-mono text-[11px] text-slate-700">{item.batch_number}</td>
                        <td className="py-2 px-3 border border-slate-300 font-semibold text-slate-900 tabular-nums">
                          {item.expiry_formatted}
                        </td>
                        <td className="py-2 px-3 border border-slate-300 text-right font-bold tabular-nums">
                          {item.quantity}
                        </td>
                        <td className="py-2 px-3 border border-slate-300 font-medium">
                          {item.status_label}
                        </td>
                        <td className="py-2 px-3 border border-slate-300 text-[11px] text-slate-700">
                          {item.status === 'expired'
                            ? 'QUARANTINE / SAFE DISPOSAL'
                            : 'PRIORITIZE FIRST-OUT DISPENSING'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {/* Audit Verification Signature Block */}
          <div className="mt-8 pt-6 border-t border-slate-300 grid grid-cols-2 gap-8 text-xs text-slate-600">
            <div>
              <p className="font-semibold text-slate-800">Inventory Count Conducted By:</p>
              <div className="mt-6 border-b border-slate-400 w-48"></div>
              <p className="text-[11px] text-slate-500 mt-1">Signature &amp; Date</p>
            </div>
            <div className="text-right">
              <p className="font-semibold text-slate-800">Store Owner / Manager Verification:</p>
              <div className="mt-6 border-b border-slate-400 w-48 ml-auto"></div>
              <p className="text-[11px] text-slate-500 mt-1">{ownerName} &bull; Confirmed</p>
            </div>
          </div>
        </div>

        {/* Footer - Hidden on paper */}
        <div className="no-print px-6 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between shrink-0">
          <span className="text-[11px] text-slate-500">
            Tip: You can print directly to physical paper or "Save as PDF" using your browser print dialog.
          </span>
          <button
            onClick={onClose}
            className="px-4 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
          >
            Close Preview
          </button>
        </div>
      </div>
    </div>
  );
};
