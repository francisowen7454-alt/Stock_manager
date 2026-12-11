import React, { useState } from 'react';
import {
  Search,
  Plus,
  Filter,
  Eye,
  Edit2,
  Trash2,
  Layers,
  MapPin,
  Building,
  CheckCircle2,
  AlertCircle,
  Clock,
  X,
  Check,
  RotateCcw,
  Printer
} from 'lucide-react';
import { Asset, AppSettings } from '../types';
import { api } from '../api/client';

interface AssetsManagementProps {
  assets: Asset[];
  settings: AppSettings;
  loading: boolean;
  onRefresh: () => void;
  onOpenAddAsset: () => void;
  onOpenPrintModal?: () => void;
}

export const AssetsManagement: React.FC<AssetsManagementProps> = ({
  assets,
  settings,
  loading,
  onRefresh,
  onOpenAddAsset,
  onOpenPrintModal
}) => {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [conditionFilter, setConditionFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [locationFilter, setLocationFilter] = useState('all');

  // Selected asset for View / Edit / Quick Condition
  const [viewAsset, setViewAsset] = useState<Asset | null>(null);
  const [editAsset, setEditAsset] = useState<Asset | null>(null);
  const [quickUpdateAsset, setQuickUpdateAsset] = useState<Asset | null>(null);
  const [deleteConfirmAsset, setDeleteConfirmAsset] = useState<Asset | null>(null);

  // Form state for editing
  const [editName, setEditName] = useState('');
  const [editCategory, setEditCategory] = useState('');
  const [editQuantity, setEditQuantity] = useState<number>(1);
  const [editCondition, setEditCondition] = useState<'Good' | 'Fair' | 'Damaged' | 'Unusable'>('Good');
  const [editStatus, setEditStatus] = useState<'Available' | 'In Use' | 'Under Review' | 'Retired'>('Available');
  const [editManufacturer, setEditManufacturer] = useState('');
  const [editModel, setEditModel] = useState('');
  const [editSerial, setEditSerial] = useState('');
  const [editLocation, setEditLocation] = useState('');
  const [editDepartment, setEditDepartment] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Quick condition/location update form
  const [quickCondition, setQuickCondition] = useState<string>('Good');
  const [quickLocation, setQuickLocation] = useState<string>('');
  const [quickStatus, setQuickStatus] = useState<string>('Available');
  const [quickNotes, setQuickNotes] = useState<string>('');

  const openEditModal = (asset: Asset) => {
    setEditAsset(asset);
    setEditName(asset.name);
    setEditCategory(asset.category);
    setEditQuantity(asset.quantity);
    setEditCondition(asset.condition);
    setEditStatus(asset.status);
    setEditManufacturer(asset.manufacturer || '');
    setEditModel(asset.model || '');
    setEditSerial(asset.serial_number || '');
    setEditLocation(asset.assigned_location || '');
    setEditDepartment(asset.assigned_department || '');
    setEditNotes(asset.notes || '');
    setEditDescription(asset.description || '');
    setFormError(null);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editAsset) return;
    setSubmitting(true);
    setFormError(null);

    try {
      await api.updateAsset(editAsset.id, {
        name: editName,
        category: editCategory,
        quantity: editQuantity,
        condition: editCondition,
        status: editStatus,
        manufacturer: editManufacturer,
        model: editModel,
        serial_number: editSerial,
        assigned_location: editLocation,
        assigned_department: editDepartment,
        notes: editNotes,
        description: editDescription
      });
      setEditAsset(null);
      onRefresh();
    } catch (err: any) {
      setFormError(err.message || 'Failed to update asset');
    } finally {
      setSubmitting(false);
    }
  };

  const openQuickUpdate = (asset: Asset) => {
    setQuickUpdateAsset(asset);
    setQuickCondition(asset.condition);
    setQuickLocation(asset.assigned_location || settings.storage_locations[0] || 'Main Office');
    setQuickStatus(asset.status);
    setQuickNotes(asset.notes || '');
    setFormError(null);
  };

  const handleSaveQuickUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickUpdateAsset) return;
    setSubmitting(true);

    try {
      await api.updateAssetConditionLocation(quickUpdateAsset.id, {
        condition: quickCondition,
        assigned_location: quickLocation,
        status: quickStatus,
        notes: quickNotes
      });
      setQuickUpdateAsset(null);
      onRefresh();
    } catch (err: any) {
      setFormError(err.message || 'Failed to update asset');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteConfirmAsset) return;
    try {
      await api.deleteAsset(deleteConfirmAsset.id);
      setDeleteConfirmAsset(null);
      onRefresh();
    } catch (err: any) {
      alert(err.message || 'Failed to delete asset');
    }
  };

  // Filter logic
  const filteredAssets = assets.filter((a) => {
    if (search) {
      const q = search.toLowerCase();
      const match =
        a.name.toLowerCase().includes(q) ||
        (a.manufacturer && a.manufacturer.toLowerCase().includes(q)) ||
        (a.model && a.model.toLowerCase().includes(q)) ||
        (a.serial_number && a.serial_number.toLowerCase().includes(q)) ||
        (a.assigned_location && a.assigned_location.toLowerCase().includes(q)) ||
        (a.assigned_department && a.assigned_department.toLowerCase().includes(q));
      if (!match) return false;
    }
    if (categoryFilter !== 'all' && a.category !== categoryFilter) return false;
    if (conditionFilter !== 'all' && a.condition !== conditionFilter) return false;
    if (statusFilter !== 'all' && a.status !== statusFilter) return false;
    if (locationFilter !== 'all' && a.assigned_location !== locationFilter) return false;
    return true;
  });

  const resetFilters = () => {
    setSearch('');
    setCategoryFilter('all');
    setConditionFilter('all');
    setStatusFilter('all');
    setLocationFilter('all');
  };

  const hasActiveFilters =
    search !== '' ||
    categoryFilter !== 'all' ||
    conditionFilter !== 'all' ||
    statusFilter !== 'all' ||
    locationFilter !== 'all';

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Assets Management</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Register and manage office equipment, furniture, clinical hardware, and appliances.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {onOpenPrintModal && (
            <button
              onClick={onOpenPrintModal}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-sm font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors shadow-2xs cursor-pointer"
              title="Print official assets register"
            >
              <Printer className="w-4 h-4 text-blue-600" />
              <span>Print Assets</span>
            </button>
          )}
          <button
            onClick={onOpenAddAsset}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors shadow-xs cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add Asset</span>
          </button>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200/90 shadow-2xs space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {/* Search */}
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search asset, model, serial..."
              className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 focus:bg-white"
            />
          </div>

          {/* Category */}
          <div>
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="w-full py-2 px-3 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
            >
              <option value="all">All Categories</option>
              {settings.asset_categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          {/* Condition */}
          <div>
            <select
              value={conditionFilter}
              onChange={(e) => setConditionFilter(e.target.value)}
              className="w-full py-2 px-3 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
            >
              <option value="all">All Conditions</option>
              <option value="Good">Good</option>
              <option value="Fair">Fair</option>
              <option value="Damaged">Damaged</option>
              <option value="Unusable">Unusable</option>
            </select>
          </div>

          {/* Status */}
          <div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full py-2 px-3 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
            >
              <option value="all">All Statuses</option>
              <option value="Available">Available</option>
              <option value="In Use">In Use</option>
              <option value="Under Review">Under Review</option>
              <option value="Retired">Retired</option>
            </select>
          </div>

          {/* Location */}
          <div className="flex items-center gap-2">
            <select
              value={locationFilter}
              onChange={(e) => setLocationFilter(e.target.value)}
              className="w-full py-2 px-3 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
            >
              <option value="all">All Locations</option>
              {settings.storage_locations.map((l) => (
                <option key={l} value={l}>
                  {l}
                </option>
              ))}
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

      {/* Asset List / Table */}
      <div className="bg-white rounded-xl border border-slate-200/90 shadow-2xs overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-slate-400">Loading assets...</div>
        ) : filteredAssets.length === 0 ? (
          <div className="p-12 text-center text-slate-500">
            <Layers className="w-10 h-10 text-slate-300 mx-auto mb-3" />
            <h3 className="text-base font-semibold text-slate-800">No assets found</h3>
            <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
              {hasActiveFilters
                ? 'Try adjusting your search criteria or filter options.'
                : 'Register your first office equipment or furniture item.'}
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
                onClick={onOpenAddAsset}
                className="mt-4 px-4 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700"
              >
                Add First Asset
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50/80 text-slate-500 uppercase tracking-wider border-b border-slate-200/80">
                <tr>
                  <th className="py-3 px-4 font-semibold w-12 text-center">#</th>
                  <th className="py-3 px-4 font-semibold">Asset Name & Details</th>
                  <th className="py-3 px-4 font-semibold">Category</th>
                  <th className="py-3 px-4 font-semibold text-right">Qty</th>
                  <th className="py-3 px-4 font-semibold">Condition</th>
                  <th className="py-3 px-4 font-semibold">Status</th>
                  <th className="py-3 px-4 font-semibold">Location / Dept</th>
                  <th className="py-3 px-4 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredAssets.map((asset, index) => {
                  let conditionBadge = 'bg-emerald-50 text-emerald-700 border-emerald-200';
                  if (asset.condition === 'Fair') conditionBadge = 'bg-amber-50 text-amber-700 border-amber-200';
                  if (asset.condition === 'Damaged') conditionBadge = 'bg-rose-50 text-rose-700 border-rose-200';
                  if (asset.condition === 'Unusable') conditionBadge = 'bg-red-100 text-red-800 border-red-300';

                  let statusBadge = 'bg-blue-50 text-blue-700 border-blue-200';
                  if (asset.status === 'In Use') statusBadge = 'bg-emerald-50 text-emerald-700 border-emerald-200';
                  if (asset.status === 'Under Review') statusBadge = 'bg-amber-50 text-amber-700 border-amber-200';
                  if (asset.status === 'Retired') statusBadge = 'bg-slate-100 text-slate-600 border-slate-200';

                  return (
                    <tr key={asset.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3.5 px-4 text-center text-slate-400 font-mono text-[11px]">
                        {index + 1}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-slate-900">{asset.name}</div>
                        {(asset.manufacturer || asset.model) && (
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            {[asset.manufacturer, asset.model].filter(Boolean).join(' · ')}
                          </div>
                        )}
                        {asset.serial_number && (
                          <div className="text-[10px] text-slate-400 font-mono">
                            SN: {asset.serial_number}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-slate-600">{asset.category}</td>
                      <td className="py-3.5 px-4 text-right font-bold text-slate-900 tabular-nums">
                        {asset.quantity}
                      </td>
                      <td className="py-3.5 px-4">
                        <span className={`inline-flex px-2 py-0.5 rounded text-[11px] font-semibold border ${conditionBadge}`}>
                          {asset.condition}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        <span className={`inline-flex px-2 py-0.5 rounded text-[11px] font-semibold border ${statusBadge}`}>
                          {asset.status}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-medium text-slate-800">{asset.assigned_location || 'Unassigned'}</div>
                        {asset.assigned_department && (
                          <div className="text-[11px] text-slate-500">{asset.assigned_department}</div>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => setViewAsset(asset)}
                            className="p-1.5 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded-md transition-colors"
                            title="View Asset Details"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => openQuickUpdate(asset)}
                            className="p-1.5 text-slate-500 hover:text-emerald-600 hover:bg-emerald-50 rounded-md transition-colors"
                            title="Update Condition & Location"
                          >
                            <MapPin className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => openEditModal(asset)}
                            className="p-1.5 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-md transition-colors"
                            title="Edit Asset"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => setDeleteConfirmAsset(asset)}
                            className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-md transition-colors"
                            title="Delete Asset"
                          >
                            <Trash2 className="w-4 h-4" />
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

      {/* VIEW ASSET MODAL */}
      {viewAsset && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-lg overflow-hidden border border-slate-200 animate-in fade-in zoom-in-95 duration-150">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50/70">
              <h2 className="text-base font-bold text-slate-900">Asset Profile</h2>
              <button
                onClick={() => setViewAsset(null)}
                className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 space-y-4 text-xs">
              <div>
                <h3 className="text-base font-bold text-slate-900">{viewAsset.name}</h3>
                <p className="text-slate-500 text-xs mt-0.5">{viewAsset.category}</p>
              </div>

              <div className="grid grid-cols-2 gap-3 p-3 bg-slate-50 rounded-lg border border-slate-200">
                <div>
                  <span className="text-slate-400 block mb-0.5">Current Condition</span>
                  <span className="font-bold text-slate-800">{viewAsset.condition}</span>
                </div>
                <div>
                  <span className="text-slate-400 block mb-0.5">Operational Status</span>
                  <span className="font-bold text-slate-800">{viewAsset.status}</span>
                </div>
                <div>
                  <span className="text-slate-400 block mb-0.5">Quantity Registered</span>
                  <span className="font-bold text-slate-800">{viewAsset.quantity} units</span>
                </div>
                <div>
                  <span className="text-slate-400 block mb-0.5">Assigned Location</span>
                  <span className="font-bold text-slate-800">{viewAsset.assigned_location || 'Not Assigned'}</span>
                </div>
              </div>

              <div className="space-y-2">
                <div>
                  <span className="text-slate-400 block">Manufacturer / Model</span>
                  <span className="text-slate-800 font-medium">
                    {[viewAsset.manufacturer, viewAsset.model].filter(Boolean).join(' - ') || 'N/A'}
                  </span>
                </div>
                {viewAsset.serial_number && (
                  <div>
                    <span className="text-slate-400 block">Serial Number</span>
                    <span className="text-slate-800 font-mono">{viewAsset.serial_number}</span>
                  </div>
                )}
                {viewAsset.assigned_department && (
                  <div>
                    <span className="text-slate-400 block">Assigned Department / Responsible Person</span>
                    <span className="text-slate-800 font-medium">{viewAsset.assigned_department}</span>
                  </div>
                )}
                {viewAsset.description && (
                  <div>
                    <span className="text-slate-400 block">Description</span>
                    <p className="text-slate-700 leading-relaxed mt-0.5">{viewAsset.description}</p>
                  </div>
                )}
                {viewAsset.notes && (
                  <div>
                    <span className="text-slate-400 block">Operational Notes</span>
                    <p className="text-slate-700 leading-relaxed mt-0.5">{viewAsset.notes}</p>
                  </div>
                )}
              </div>
            </div>
            <div className="px-6 py-3 border-t border-slate-200 bg-slate-50/50 flex justify-between">
              <button
                onClick={() => {
                  const target = viewAsset;
                  setViewAsset(null);
                  openEditModal(target);
                }}
                className="px-3.5 py-1.5 text-xs font-semibold text-blue-600 bg-blue-50 rounded-lg hover:bg-blue-100"
              >
                Edit Asset
              </button>
              <button
                onClick={() => setViewAsset(null)}
                className="px-4 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* QUICK UPDATE CONDITION & LOCATION MODAL */}
      {quickUpdateAsset && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-md overflow-hidden border border-slate-200 animate-in fade-in zoom-in-95 duration-150">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50/70">
              <div>
                <h2 className="text-base font-bold text-slate-900">Update Condition & Location</h2>
                <p className="text-xs text-slate-500 mt-0.5 truncate">{quickUpdateAsset.name}</p>
              </div>
              <button
                onClick={() => setQuickUpdateAsset(null)}
                className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveQuickUpdate} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Current Condition <span className="text-red-500">*</span>
                </label>
                <select
                  value={quickCondition}
                  onChange={(e) => setQuickCondition(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                >
                  <option value="Good">Good</option>
                  <option value="Fair">Fair</option>
                  <option value="Damaged">Damaged</option>
                  <option value="Unusable">Unusable</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Operational Status <span className="text-red-500">*</span>
                </label>
                <select
                  value={quickStatus}
                  onChange={(e) => setQuickStatus(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                >
                  <option value="Available">Available</option>
                  <option value="In Use">In Use</option>
                  <option value="Under Review">Under Review</option>
                  <option value="Retired">Retired</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Assigned Location <span className="text-red-500">*</span>
                </label>
                <select
                  value={quickLocation}
                  onChange={(e) => setQuickLocation(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                >
                  {settings.storage_locations.map((loc) => (
                    <option key={loc} value={loc}>
                      {loc}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Status Notes <span className="text-slate-400 font-normal">(Optional)</span>
                </label>
                <input
                  type="text"
                  value={quickNotes}
                  onChange={(e) => setQuickNotes(e.target.value)}
                  placeholder="e.g. Relocated to Room 2 following refurbishment"
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                />
              </div>

              <div className="pt-4 border-t border-slate-100 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setQuickUpdateAsset(null)}
                  className="px-4 py-2 text-xs font-medium text-slate-600 hover:text-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-2 px-5 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50 transition-colors shadow-xs"
                >
                  <Check className="w-4 h-4" />
                  <span>Save Updates</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* FULL EDIT ASSET MODAL */}
      {editAsset && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-xl overflow-hidden border border-slate-200 animate-in fade-in zoom-in-95 duration-150 max-h-[90vh] flex flex-col">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50/70">
              <h2 className="text-base font-bold text-slate-900">Edit Asset Details</h2>
              <button
                onClick={() => setEditAsset(null)}
                className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {formError && (
              <div className="mx-6 mt-4 p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-lg">
                {formError}
              </div>
            )}

            <form onSubmit={handleSaveEdit} className="p-6 space-y-4 overflow-y-auto flex-1">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Asset Name <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Category <span className="text-red-500">*</span>
                  </label>
                  <select
                    value={editCategory}
                    onChange={(e) => setEditCategory(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                  >
                    {settings.asset_categories.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Quantity <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={editQuantity}
                    onChange={(e) => setEditQuantity(parseInt(e.target.value, 10) || 1)}
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 tabular-nums"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Current Condition <span className="text-red-500">*</span>
                  </label>
                  <select
                    value={editCondition}
                    onChange={(e) => setEditCondition(e.target.value as any)}
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                  >
                    <option value="Good">Good</option>
                    <option value="Fair">Fair</option>
                    <option value="Damaged">Damaged</option>
                    <option value="Unusable">Unusable</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Operational Status <span className="text-red-500">*</span>
                  </label>
                  <select
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value as any)}
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                  >
                    <option value="Available">Available</option>
                    <option value="In Use">In Use</option>
                    <option value="Under Review">Under Review</option>
                    <option value="Retired">Retired</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Manufacturer / Brand <span className="text-slate-400 font-normal">(Optional)</span>
                  </label>
                  <input
                    type="text"
                    value={editManufacturer}
                    onChange={(e) => setEditManufacturer(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Model Number <span className="text-slate-400 font-normal">(Optional)</span>
                  </label>
                  <input
                    type="text"
                    value={editModel}
                    onChange={(e) => setEditModel(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Serial Number <span className="text-slate-400 font-normal">(Optional)</span>
                  </label>
                  <input
                    type="text"
                    value={editSerial}
                    onChange={(e) => setEditSerial(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 font-mono"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Assigned Location <span className="text-slate-400 font-normal">(Optional)</span>
                  </label>
                  <select
                    value={editLocation}
                    onChange={(e) => setEditLocation(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                  >
                    {settings.storage_locations.map((loc) => (
                      <option key={loc} value={loc}>
                        {loc}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Assigned Department / Responsible Person <span className="text-slate-400 font-normal">(Optional)</span>
                  </label>
                  <input
                    type="text"
                    value={editDepartment}
                    onChange={(e) => setEditDepartment(e.target.value)}
                    placeholder="e.g. Clinical Nursing / Front Desk Administration"
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Operational Notes <span className="text-slate-400 font-normal">(Optional)</span>
                  </label>
                  <textarea
                    rows={2}
                    value={editNotes}
                    onChange={(e) => setEditNotes(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 resize-none"
                  />
                </div>
              </div>

              <div className="pt-4 border-t border-slate-100 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setEditAsset(null)}
                  className="px-4 py-2 text-xs font-medium text-slate-600 hover:text-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-2 px-5 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50 transition-colors shadow-xs"
                >
                  <Check className="w-4 h-4" />
                  <span>{submitting ? 'Saving...' : 'Save Changes'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DELETE CONFIRMATION DIALOG */}
      {deleteConfirmAsset && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-sm p-6 border border-slate-200 animate-in fade-in zoom-in-95 duration-150 space-y-4">
            <div className="w-10 h-10 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center mx-auto">
              <Trash2 className="w-5 h-5" />
            </div>
            <div className="text-center">
              <h3 className="text-base font-bold text-slate-900">Delete Asset Record</h3>
              <p className="text-xs text-slate-500 mt-1">
                Are you sure you want to remove <span className="font-semibold text-slate-800">{deleteConfirmAsset.name}</span> from the asset register?
              </p>
            </div>
            <div className="flex items-center gap-3 pt-2">
              <button
                onClick={() => setDeleteConfirmAsset(null)}
                className="flex-1 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                onClick={handleDelete}
                className="flex-1 py-2 text-xs font-semibold text-white bg-rose-600 rounded-lg hover:bg-rose-700 shadow-xs"
              >
                Confirm Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
