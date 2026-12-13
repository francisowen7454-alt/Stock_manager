import React, { useState } from 'react';
import { TrendingUp, PieChart as PieChartIcon } from 'lucide-react';
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
} from 'recharts';
import { CategoryTurnoverMetric, CategoryValueDistribution } from '../types';

interface DashboardAnalyticsProps {
  activeCurrency: string;
  totalInventoryValue: number;
  overallTurnoverRate: number;
  valueDistribution: CategoryValueDistribution[];
  turnoverRates: CategoryTurnoverMetric[];
}

const CHART_PALETTE = [
  '#2563eb',
  '#0d9488',
  '#4f46e5',
  '#d97706',
  '#059669',
  '#e11d48',
  '#7c3aed',
  '#0284c7',
];

function shortenCategoryLabel(name: string): string {
  if (name.length <= 20) return name;
  return `${name.slice(0, 18)}…`;
}

export const DashboardAnalytics: React.FC<DashboardAnalyticsProps> = ({
  activeCurrency,
  totalInventoryValue,
  overallTurnoverRate,
  valueDistribution,
  turnoverRates,
}) => {
  const [distributionMode, setDistributionMode] = useState<'value' | 'units'>('value');

  const activeDistributionData = valueDistribution
    .map((item, idx) => ({
      ...item,
      metricValue: distributionMode === 'value' ? item.inventoryValue : item.totalUnits,
      color: CHART_PALETTE[idx % CHART_PALETTE.length],
    }))
    .filter((item) => item.metricValue > 0);

  const hasTurnoverActivity = turnoverRates.some(
    (item) => item.unitsReceived > 0 || item.unitsDispensed > 0 || item.currentStock > 0
  );
  const turnoverChartData = turnoverRates.map((item) => ({
    ...item,
    shortCategory: shortenCategoryLabel(item.category),
  }));

  return (
    <section aria-label="Inventory Visual Analytics" className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-bold text-slate-900">Inventory Analytics</h2>
          <p className="text-xs text-slate-500">
            Live category inventory value distribution and stock turnover performance
          </p>
        </div>
        <div className="flex items-center gap-4 text-xs">
          <div className="bg-white border border-slate-200/90 rounded-lg px-3 py-1.5">
            <span className="text-slate-500">Stock Value: </span>
            <span className="font-bold text-slate-900 tabular-nums">
              {activeCurrency} {totalInventoryValue.toLocaleString()}
            </span>
          </div>
          <div className="bg-white border border-slate-200/90 rounded-lg px-3 py-1.5">
            <span className="text-slate-500">Overall Turnover: </span>
            <span className="font-bold text-slate-900 tabular-nums">{overallTurnoverRate}x</span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Chart 1: Inventory Value Distribution by Product Category */}
        <div className="bg-white rounded-xl border border-slate-200/90 shadow-2xs p-5 flex flex-col">
          <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-slate-100">
            <div className="flex items-start gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                <PieChartIcon className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Inventory Value by Category
                </h3>
                <p className="text-xs text-slate-500">
                  {distributionMode === 'value'
                    ? `Share of stocked inventory value (${activeCurrency})`
                    : 'Share of current stock units across categories'}
                </p>
              </div>
            </div>

            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-[11px] font-semibold">
              <button
                type="button"
                onClick={() => setDistributionMode('value')}
                className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                  distributionMode === 'value'
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                Value ({activeCurrency})
              </button>
              <button
                type="button"
                onClick={() => setDistributionMode('units')}
                className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                  distributionMode === 'units'
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                Units
              </button>
            </div>
          </div>

          {activeDistributionData.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-10 px-4">
              <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-400 flex items-center justify-center mb-2.5">
                <PieChartIcon className="w-5 h-5" />
              </div>
              <p className="text-xs font-semibold text-slate-700">
                {distributionMode === 'value'
                  ? 'No priced stock inventory yet'
                  : 'No stocked units available yet'}
              </p>
              <p className="text-[11px] text-slate-500 mt-1 max-w-xs">
                {distributionMode === 'value'
                  ? 'Add stock quantities and selling prices to products to visualize inventory value distribution by category.'
                  : 'Receive or adjust product stock quantities to view category stock distribution.'}
              </p>
            </div>
          ) : (
            <div className="pt-4 grid grid-cols-1 sm:grid-cols-12 gap-4 items-center flex-1">
              <div className="sm:col-span-6 h-60 min-w-0">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={activeDistributionData}
                      dataKey="metricValue"
                      nameKey="category"
                      cx="50%"
                      cy="50%"
                      innerRadius={52}
                      outerRadius={86}
                      paddingAngle={2}
                    >
                      {activeDistributionData.map((entry) => (
                        <Cell key={entry.category} fill={entry.color} stroke="#ffffff" strokeWidth={2} />
                      ))}
                    </Pie>
                    <Tooltip
                      content={({ active, payload }) => {
                        if (!active || !payload || payload.length === 0) return null;
                        const row = payload[0].payload as (typeof activeDistributionData)[number];
                        return (
                          <div className="bg-slate-900 text-white px-3 py-2 rounded-lg shadow-lg text-xs space-y-0.5 border border-slate-700">
                            <div className="font-bold">{row.category}</div>
                            <div className="text-slate-200 tabular-nums">
                              Value: {activeCurrency} {row.inventoryValue.toLocaleString()} ({row.sharePct}%)
                            </div>
                            <div className="text-slate-300 tabular-nums">
                              Units: {row.totalUnits.toLocaleString()} · {row.totalProductsCount} items
                            </div>
                          </div>
                        );
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>

              <div className="sm:col-span-6 space-y-2 max-h-60 overflow-y-auto pr-1">
                {activeDistributionData.map((item) => (
                  <div key={item.category} className="flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-xs shrink-0"
                        style={{ backgroundColor: item.color }}
                      />
                      <span className="text-slate-700 font-medium truncate" title={item.category}>
                        {item.category}
                      </span>
                    </div>
                    <div className="text-right shrink-0 tabular-nums">
                      <div className="font-bold text-slate-900">
                        {distributionMode === 'value'
                          ? `${activeCurrency} ${item.inventoryValue.toLocaleString()}`
                          : `${item.totalUnits.toLocaleString()} u`}
                      </div>
                      {distributionMode === 'value' && (
                        <div className="text-[10px] text-slate-500">
                          {item.sharePct}% · {item.totalUnits.toLocaleString()} units
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Chart 2: Stock Turnover Rates by Category */}
        <div className="bg-white rounded-xl border border-slate-200/90 shadow-2xs p-5 flex flex-col">
          <div className="flex items-start justify-between gap-3 pb-4 border-b border-slate-100">
            <div className="flex items-start gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                <TrendingUp className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Stock Turnover Rates by Category
                </h3>
                <p className="text-xs text-slate-500">
                  Units dispensed relative to average inventory (turnover ratio)
                </p>
              </div>
            </div>
            <span className="text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded tabular-nums shrink-0">
              Avg {overallTurnoverRate}x
            </span>
          </div>

          {!hasTurnoverActivity || turnoverChartData.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-10 px-4">
              <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-400 flex items-center justify-center mb-2.5">
                <TrendingUp className="w-5 h-5" />
              </div>
              <p className="text-xs font-semibold text-slate-700">No stock movement activity yet</p>
              <p className="text-[11px] text-slate-500 mt-1 max-w-xs">
                Add stock batches or dispense products via FEFO to measure category turnover rates in real time.
              </p>
            </div>
          ) : (
            <div className="pt-4 flex-1 min-w-0">
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={turnoverChartData}
                    layout="vertical"
                    margin={{ top: 4, right: 20, left: 8, bottom: 4 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#e2e8f0" />
                    <XAxis
                      type="number"
                      tick={{ fontSize: 11, fill: '#64748b' }}
                      tickFormatter={(v) => `${v}x`}
                      allowDecimals
                    />
                    <YAxis
                      type="category"
                      dataKey="shortCategory"
                      width={132}
                      tick={{ fontSize: 11, fill: '#334155' }}
                    />
                    <Tooltip
                      cursor={{ fill: '#f8fafc' }}
                      content={({ active, payload }) => {
                        if (!active || !payload || payload.length === 0) return null;
                        const row = payload[0].payload as (typeof turnoverChartData)[number];
                        return (
                          <div className="bg-slate-900 text-white px-3 py-2 rounded-lg shadow-lg text-xs space-y-1 border border-slate-700">
                            <div className="font-bold">{row.category}</div>
                            <div className="text-emerald-300 font-semibold tabular-nums">
                              Turnover Rate: {row.turnoverRate}x ({row.sellThroughRate}% sell-through)
                            </div>
                            <div className="text-slate-300 tabular-nums">
                              Received: {row.unitsReceived.toLocaleString()} · Dispensed:{' '}
                              {row.unitsDispensed.toLocaleString()}
                            </div>
                            <div className="text-slate-400 tabular-nums">
                              Current Stock: {row.currentStock.toLocaleString()} units
                            </div>
                          </div>
                        );
                      }}
                    />
                    <Bar
                      dataKey="turnoverRate"
                      name="Turnover Rate"
                      fill="#0d9488"
                      radius={[0, 6, 6, 0]}
                      barSize={18}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
};

export default DashboardAnalytics;
