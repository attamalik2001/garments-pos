import { useMemo, useState } from 'react';
import {
  Download,
  PackagePlus,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { Garment, GarmentCategory, StoreSettings } from '../types';
import { formatMoney, GARMENT_CATEGORIES } from '../lib/validation';
import { GarmentVisual } from './GarmentVisual';

interface InventoryViewProps {
  garments: Garment[];
  loading: boolean;
  settings: StoreSettings;
  seeding: boolean;
  canEdit?: boolean;
  onAddGarment: () => void;
  onEditGarment: (garment: Garment) => void;
  onRestockGarment: (garment: Garment) => void;
  onDeleteGarment: (garmentId: string) => Promise<void>;
  onSeedCatalog: () => Promise<void>;
}

type StockFilter = 'all' | 'in' | 'low' | 'out';

export function InventoryView({
  garments,
  loading,
  settings,
  seeding,
  canEdit = true,
  onAddGarment,
  onEditGarment,
  onRestockGarment,
  onDeleteGarment,
  onSeedCatalog,
}: InventoryViewProps) {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'All' | GarmentCategory>('All');
  const [stockFilter, setStockFilter] = useState<StockFilter>('all');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const currency = settings.currency;

  const stats = useMemo(() => {
    let totalUnits = 0;
    let lowCount = 0;
    let outCount = 0;
    let retailValue = 0;

    for (const g of garments) {
      totalUnits += g.totalStock;
      retailValue += g.totalStock * g.price;
      if (g.totalStock === 0) outCount++;
      else if (g.totalStock <= g.lowStockThreshold) lowCount++;
    }
    return {
      styles: garments.length,
      totalUnits,
      alerts: lowCount + outCount,
      lowCount,
      outCount,
      retailValue,
    };
  }, [garments]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return garments.filter((g) => {
      if (categoryFilter !== 'All' && g.category !== categoryFilter) return false;
      if (stockFilter === 'out' && g.totalStock !== 0) return false;
      if (stockFilter === 'low' && (g.totalStock === 0 || g.totalStock > g.lowStockThreshold))
        return false;
      if (stockFilter === 'in' && g.totalStock <= g.lowStockThreshold) return false;
      if (!q) return true;
      return (
        g.name.toLowerCase().includes(q) ||
        g.sku.toLowerCase().includes(q) ||
        g.color.toLowerCase().includes(q)
      );
    });
  }, [garments, search, categoryFilter, stockFilter]);

  const handleExportCsv = () => {
    const headers = [
      'SKU',
      'Garment Name',
      'Category',
      'Color',
      'Retail Price',
      'Unit Cost',
      'Total Stock',
      'Size Breakdown',
    ];
    const rows = filtered.map((g) => [
      g.sku,
      `"${g.name.replace(/"/g, '""')}"`,
      g.category,
      `"${g.color.replace(/"/g, '""')}"`,
      g.price.toFixed(2),
      g.cost.toFixed(2),
      String(g.totalStock),
      `"${g.sizes.map((s) => `${s}:${g.sizeStock[s] ?? 0}`).join(' / ')}"`,
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `loom-ledger-inventory-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDelete = async (id: string) => {
    setDeletingId(id);
    try {
      await onDeleteGarment(id);
      setConfirmDeleteId(null);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 sm:px-6 space-y-6">
      {/* Unboxed Summary Strip */}
      <div className="grid grid-cols-2 divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white sm:grid-cols-4 sm:divide-x sm:divide-y-0">
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Garment Styles</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {stats.styles}
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Units on Hand</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {stats.totalUnits.toLocaleString()}
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Restock Alerts</p>
          <p
            className={`mt-1.5 font-mono text-2xl font-semibold tabular-nums ${
              stats.alerts > 0 ? 'text-amber-700' : 'text-slate-900'
            }`}
          >
            {stats.alerts}
            <span className="ml-2 font-sans text-xs font-normal text-slate-500">
              {stats.lowCount} low · {stats.outCount} out
            </span>
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Retail Stock Value</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {formatMoney(stats.retailValue, currency)}
          </p>
        </div>
      </div>

      {/* Filters & Actions Bar */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-1 flex-wrap items-center gap-3">
          <div className="relative min-w-[240px] flex-1 max-w-sm">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter by style, SKU, or color..."
              className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-10 pr-8 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as 'All' | GarmentCategory)}
            aria-label="Filter by category"
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-slate-900 focus:outline-none"
          >
            <option value="All">All Categories</option>
            {GARMENT_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1 rounded-lg bg-slate-200/70 p-1">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'in', label: 'In Stock' },
                { id: 'low', label: 'Low Stock' },
                { id: 'out', label: 'Out of Stock' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setStockFilter(opt.id)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  stockFilter === opt.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {!canEdit && (
            <span className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-600 whitespace-nowrap">
              View-only (Cashier)
            </span>
          )}
          {garments.length > 0 && (
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </button>
          )}
          {canEdit && (
            <button
              type="button"
              onClick={onAddGarment}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Garment
            </button>
          )}
        </div>
      </div>

      {/* Inventory Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        {loading ? (
          <div className="divide-y divide-slate-100 p-4">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="flex items-center gap-4 py-3.5">
                <div className="h-10 w-12 animate-pulse rounded bg-slate-200" />
                <div className="h-4 w-48 animate-pulse rounded bg-slate-200" />
                <div className="ml-auto h-4 w-24 animate-pulse rounded bg-slate-200" />
              </div>
            ))}
          </div>
        ) : garments.length === 0 ? (
          <div className="px-6 py-16 text-center">
            <h3 className="text-base font-semibold text-slate-900">No garments in inventory yet</h3>
            <p className="mt-1 text-sm text-slate-500">
              {canEdit
                ? 'Add your first garment style or load our curated starter collection.'
                : 'Ask your shop owner or manager to add garments to the catalog.'}
            </p>
            {canEdit && (
              <div className="mt-5 flex items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={onSeedCatalog}
                  disabled={seeding}
                  className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  {seeding ? 'Loading...' : 'Load Starter Collection'}
                </button>
                <button
                  type="button"
                  onClick={onAddGarment}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Garment
                </button>
              </div>
            )}
          </div>
        ) : filtered.length === 0 ? (
          <div className="px-6 py-14 text-center text-sm text-slate-500">
            No garments match your current filters.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                  <th className="py-3 pl-5 pr-4">Garment</th>
                  <th className="px-4 py-3">SKU</th>
                  <th className="px-4 py-3">Sizes &amp; Stock</th>
                  <th className="px-4 py-3 text-right">Price / Cost</th>
                  <th className="px-4 py-3 text-right">On Hand</th>
                  {canEdit && <th className="py-3 pl-4 pr-5 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filtered.map((garment) => {
                  const status =
                    garment.totalStock === 0
                      ? 'out'
                      : garment.totalStock <= garment.lowStockThreshold
                      ? 'low'
                      : 'in';

                  return (
                    <tr key={garment.id} className="transition-colors hover:bg-slate-50/80">
                      <td className="py-3 pl-5 pr-4">
                        <div className="flex items-center gap-3">
                          <GarmentVisual
                            imageUrl={garment.imageUrl}
                            name={garment.name}
                            category={garment.category}
                            color={garment.color}
                            compact
                            className="h-11 w-14 shrink-0 rounded-md"
                          />
                          <div className="min-w-0">
                            <p className="truncate font-medium text-slate-900">{garment.name}</p>
                            <p className="text-xs text-slate-500">
                              {garment.category} · {garment.color}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="px-4 py-3 font-mono text-xs text-slate-600 whitespace-nowrap">
                        {garment.sku}
                      </td>

                      <td className="px-4 py-3">
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 font-mono text-xs tabular-nums">
                          {garment.sizes.map((sz) => {
                            const qty = garment.sizeStock[sz] ?? 0;
                            return (
                              <span
                                key={sz}
                                className={
                                  qty === 0
                                    ? 'text-red-600/80 line-through'
                                    : qty <= 2
                                    ? 'font-medium text-amber-700'
                                    : 'text-slate-700'
                                }
                              >
                                {sz}:{qty}
                              </span>
                            );
                          })}
                        </div>
                      </td>

                      <td className="px-4 py-3 text-right font-mono tabular-nums whitespace-nowrap">
                        <p className="text-sm font-medium text-slate-900">
                          {formatMoney(garment.price, currency)}
                        </p>
                        <p className="text-xs text-slate-500">
                          Cost {formatMoney(garment.cost, currency)}
                        </p>
                      </td>

                      <td className="px-4 py-3 text-right tabular-nums whitespace-nowrap">
                        <p className="font-mono text-sm font-semibold text-slate-900">
                          {garment.totalStock}
                        </p>
                        <p
                          className={`text-xs font-medium ${
                            status === 'out'
                              ? 'text-red-700'
                              : status === 'low'
                              ? 'text-amber-700'
                              : 'text-emerald-700'
                          }`}
                        >
                          {status === 'out'
                            ? 'Out of stock'
                            : status === 'low'
                            ? 'Low stock'
                            : 'In stock'}
                        </p>
                      </td>

                      {canEdit && (
                        <td className="py-3 pl-4 pr-5 text-right whitespace-nowrap">
                          {confirmDeleteId === garment.id ? (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                disabled={deletingId === garment.id}
                                onClick={() => handleDelete(garment.id)}
                                className="rounded bg-red-700 px-2.5 py-1 text-xs font-medium text-white hover:bg-red-800 disabled:opacity-60"
                              >
                                {deletingId === garment.id ? 'Deleting...' : 'Confirm'}
                              </button>
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => onRestockGarment(garment)}
                                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:border-slate-300 hover:bg-slate-50"
                              >
                                <PackagePlus className="h-3.5 w-3.5" />
                                Restock
                              </button>
                              <button
                                type="button"
                                onClick={() => onEditGarment(garment)}
                                aria-label={`Edit ${garment.name}`}
                                className="flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(garment.id)}
                                aria-label={`Delete ${garment.name}`}
                                className="flex h-8 w-8 items-center justify-center rounded-md text-slate-400 hover:bg-red-50 hover:text-red-700"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
