import { useEffect, useMemo, useRef, useState } from 'react';
import { BarChart3, Calendar, Download, ReceiptText, Search, X } from 'lucide-react';
import { Garment, PaymentMethod, StoreSettings, TransactionRecord } from '../types';
import { formatMoney } from '../lib/validation';
import { fetchTransactionLineItems } from '../lib/posService';

interface SalesViewProps {
  ownerId: string;
  transactions: TransactionRecord[];
  garmentsById: Map<string, Garment>;
  loading: boolean;
  settings: StoreSettings;
  onInspectTransaction: (tx: TransactionRecord) => Promise<void>;
  onGoToRegister: () => void;
}

type DatePreset = 'all' | 'today' | '7d' | '30d' | 'month' | 'custom';

function toLocalDateInput(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function parseLocalStartMs(dateStr: string): number | null {
  if (!dateStr) return null;
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return null;
  return new Date(parts[0], parts[1] - 1, parts[2], 0, 0, 0, 0).getTime();
}

function parseLocalEndMs(dateStr: string): number | null {
  if (!dateStr) return null;
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return null;
  return new Date(parts[0], parts[1] - 1, parts[2], 23, 59, 59, 999).getTime();
}

function formatReadableRange(startDate: string, endDate: string): string {
  const fmt = (s: string) => {
    const ms = parseLocalStartMs(s);
    if (ms === null) return s;
    return new Date(ms).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  };
  if (startDate && endDate) {
    return startDate === endDate ? fmt(startDate) : `${fmt(startDate)} – ${fmt(endDate)}`;
  }
  if (startDate) return `From ${fmt(startDate)}`;
  if (endDate) return `Through ${fmt(endDate)}`;
  return 'All Time';
}

function formatSignedMoney(amount: number, currency: StoreSettings['currency']): string {
  if (amount < 0) return `-${formatMoney(Math.abs(amount), currency)}`;
  return formatMoney(amount, currency);
}

export function SalesView({
  ownerId,
  transactions,
  garmentsById,
  loading,
  settings,
  onInspectTransaction,
  onGoToRegister,
}: SalesViewProps) {
  const [search, setSearch] = useState('');
  const [paymentFilter, setPaymentFilter] = useState<'all' | PaymentMethod>('all');
  const [datePreset, setDatePreset] = useState<DatePreset>('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [showReportPanel, setShowReportPanel] = useState(true);
  const [loadingReceiptId, setLoadingReceiptId] = useState<string | null>(null);
  const [legacyCosts, setLegacyCosts] = useState<Record<string, number>>({});
  const fetchedLegacyIdsRef = useRef<Set<string>>(new Set());

  const currency = settings.currency;

  // Resolve COGS for any earlier transactions saved before totalCost/grossProfit were persisted
  useEffect(() => {
    const missing = transactions.filter(
      (tx) =>
        typeof tx.totalCost !== 'number' && !fetchedLegacyIdsRef.current.has(tx.id)
    );
    if (missing.length === 0) return;

    let cancelled = false;
    for (const tx of missing) {
      fetchedLegacyIdsRef.current.add(tx.id);
    }

    void Promise.all(
      missing.map(async (tx) => {
        try {
          const items = await fetchTransactionLineItems(ownerId, tx.id);
          const cost = items.reduce((sum, item) => {
            const unitCost =
              typeof item.unitCost === 'number'
                ? item.unitCost
                : garmentsById.get(item.garmentId)?.cost ?? 0;
            return sum + unitCost * item.qty;
          }, 0);
          return [tx.id, Math.round(cost * 100) / 100] as const;
        } catch {
          return null;
        }
      })
    ).then((entries) => {
      if (cancelled) return;
      const updates: Record<string, number> = {};
      for (const entry of entries) {
        if (entry) updates[entry[0]] = entry[1];
      }
      if (Object.keys(updates).length > 0) {
        setLegacyCosts((prev) => ({ ...prev, ...updates }));
      }
    });

    return () => {
      cancelled = true;
    };
  }, [ownerId, transactions, garmentsById]);

  const getTransactionCostAndProfit = (tx: TransactionRecord): { cost: number; profit: number } => {
    const netExTax = Math.max(0, tx.subtotal - tx.discountAmount);
    if (typeof tx.totalCost === 'number' && typeof tx.grossProfit === 'number') {
      return { cost: tx.totalCost, profit: tx.grossProfit };
    }
    const cost = legacyCosts[tx.id] ?? 0;
    const profit = Math.round((netExTax - cost) * 100) / 100;
    return { cost, profit };
  };

  const applyDatePreset = (preset: Exclude<DatePreset, 'custom'>) => {
    setDatePreset(preset);
    const now = new Date();
    const todayStr = toLocalDateInput(now);

    if (preset === 'all') {
      setStartDate('');
      setEndDate('');
      return;
    }
    if (preset === 'today') {
      setStartDate(todayStr);
      setEndDate(todayStr);
      return;
    }
    if (preset === '7d') {
      const from = new Date(now);
      from.setDate(now.getDate() - 6);
      setStartDate(toLocalDateInput(from));
      setEndDate(todayStr);
      return;
    }
    if (preset === '30d') {
      const from = new Date(now);
      from.setDate(now.getDate() - 29);
      setStartDate(toLocalDateInput(from));
      setEndDate(todayStr);
      return;
    }
    if (preset === 'month') {
      const firstOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
      setStartDate(toLocalDateInput(firstOfMonth));
      setEndDate(todayStr);
    }
  };

  const handleStartDateChange = (val: string) => {
    setStartDate(val);
    setDatePreset(val || endDate ? 'custom' : 'all');
  };

  const handleEndDateChange = (val: string) => {
    setEndDate(val);
    setDatePreset(startDate || val ? 'custom' : 'all');
  };

  const rangeBounds = useMemo(() => {
    const startMs = parseLocalStartMs(startDate);
    const endMs = parseLocalEndMs(endDate);
    const invalidRange = startMs !== null && endMs !== null && startMs > endMs;
    return { startMs, endMs, invalidRange };
  }, [startDate, endDate]);

  // Transactions within the selected date range
  const dateScopedTransactions = useMemo(() => {
    if (rangeBounds.invalidRange) return [];
    return transactions.filter((tx) => {
      const ms = tx.createdAt?.toMillis() ?? Date.now();
      if (rangeBounds.startMs !== null && ms < rangeBounds.startMs) return false;
      if (rangeBounds.endMs !== null && ms > rangeBounds.endMs) return false;
      return true;
    });
  }, [transactions, rangeBounds]);

  // Report summary & breakdown computed for the selected date range
  const report = useMemo(() => {
    let netRevenue = 0;
    let netSalesExTax = 0;
    let totalCost = 0;
    let totalProfit = 0;
    let refundedAmount = 0;
    let completedCount = 0;
    let refundedCount = 0;
    let totalPieces = 0;
    let totalDiscounts = 0;
    let totalTax = 0;

    const byPayment: Record<PaymentMethod, { count: number; total: number }> = {
      card: { count: 0, total: 0 },
      cash: { count: 0, total: 0 },
      mobile: { count: 0, total: 0 },
      credit: { count: 0, total: 0 },
    };

    const byDayMap = new Map<
      string,
      {
        dateKey: string;
        label: string;
        salesCount: number;
        refundCount: number;
        pieces: number;
        discounts: number;
        tax: number;
        netRevenue: number;
        profit: number;
      }
    >();

    for (const tx of dateScopedTransactions) {
      const d = tx.createdAt ? tx.createdAt.toDate() : new Date();
      const dateKey = toLocalDateInput(d);
      const dayEntry = byDayMap.get(dateKey) ?? {
        dateKey,
        label: d.toLocaleDateString('en-US', {
          weekday: 'short',
          month: 'short',
          day: 'numeric',
          year: 'numeric',
        }),
        salesCount: 0,
        refundCount: 0,
        pieces: 0,
        discounts: 0,
        tax: 0,
        netRevenue: 0,
        profit: 0,
      };

      if (tx.status === 'completed') {
        const { cost, profit } = getTransactionCostAndProfit(tx);
        const exTax = Math.max(0, tx.subtotal - tx.discountAmount);
        completedCount++;
        netRevenue += tx.total;
        netSalesExTax += exTax;
        totalCost += cost;
        totalProfit += profit;
        totalPieces += tx.itemCount;
        totalDiscounts += tx.discountAmount;
        totalTax += tx.taxAmount;
        byPayment[tx.paymentMethod].count += 1;
        byPayment[tx.paymentMethod].total += tx.total;

        dayEntry.salesCount += 1;
        dayEntry.pieces += tx.itemCount;
        dayEntry.discounts += tx.discountAmount;
        dayEntry.tax += tx.taxAmount;
        dayEntry.netRevenue += tx.total;
        dayEntry.profit += profit;
      } else {
        refundedCount++;
        refundedAmount += tx.total;
        dayEntry.refundCount += 1;
      }

      byDayMap.set(dateKey, dayEntry);
    }

    const dailyRows = Array.from(byDayMap.values()).sort((a, b) =>
      b.dateKey.localeCompare(a.dateKey)
    );

    const profitMarginPct =
      netSalesExTax > 0 ? Math.round((totalProfit / netSalesExTax) * 1000) / 10 : 0;

    return {
      netRevenue,
      totalCost,
      totalProfit,
      profitMarginPct,
      refundedAmount,
      completedCount,
      refundedCount,
      totalPieces,
      totalDiscounts,
      totalTax,
      avgBasket: completedCount > 0 ? netRevenue / completedCount : 0,
      avgProfit: completedCount > 0 ? totalProfit / completedCount : 0,
      byPayment,
      dailyRows,
    };
  }, [dateScopedTransactions, legacyCosts]);

  // Further filter by search query and payment method for the transaction ledger table
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return dateScopedTransactions.filter((tx) => {
      if (paymentFilter !== 'all' && tx.paymentMethod !== paymentFilter) return false;
      if (!q) return true;
      return (
        tx.receiptNumber.toLowerCase().includes(q) ||
        tx.itemSummary.toLowerCase().includes(q)
      );
    });
  }, [dateScopedTransactions, search, paymentFilter]);

  const handleOpenReceipt = async (tx: TransactionRecord) => {
    setLoadingReceiptId(tx.id);
    try {
      await onInspectTransaction(tx);
    } finally {
      setLoadingReceiptId(null);
    }
  };

  const handleExportCsv = () => {
    const headers = [
      'Receipt Number',
      'Date',
      'Status',
      'Payment Method',
      'Items',
      'Pieces',
      'Subtotal',
      'Discount',
      'Tax',
      'Total',
      'Cost (COGS)',
      'Gross Profit',
    ];
    const rows = filtered.map((tx) => {
      const dt = tx.createdAt ? tx.createdAt.toDate().toISOString() : '';
      const { cost, profit } = getTransactionCostAndProfit(tx);
      return [
        tx.receiptNumber,
        dt,
        tx.status,
        tx.paymentMethod,
        `"${tx.itemSummary.replace(/"/g, '""')}"`,
        String(tx.itemCount),
        tx.subtotal.toFixed(2),
        tx.discountAmount.toFixed(2),
        tx.taxAmount.toFixed(2),
        tx.total.toFixed(2),
        tx.status === 'refunded' ? '0.00' : cost.toFixed(2),
        tx.status === 'refunded' ? '0.00' : profit.toFixed(2),
      ];
    });
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const rangeSlug =
      startDate && endDate
        ? `${startDate}-to-${endDate}`
        : startDate
        ? `from-${startDate}`
        : endDate
        ? `until-${endDate}`
        : new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `loom-ledger-sales-report-${rangeSlug}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const periodLabel = formatReadableRange(startDate, endDate);

  return (
    <div className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 sm:px-6 space-y-6">
      {/* Date Range Report Controls */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
        <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Calendar className="h-4 w-4 text-slate-500" />
              <span>Sales Report Period</span>
            </div>
            <span className="text-xs text-slate-500">· {periodLabel}</span>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Quick Range Presets */}
            <div className="flex items-center gap-1 overflow-x-auto rounded-lg bg-slate-100 p-1">
              {(
                [
                  { id: 'all', label: 'All Time' },
                  { id: 'today', label: 'Today' },
                  { id: '7d', label: 'Last 7 Days' },
                  { id: '30d', label: 'Last 30 Days' },
                  { id: 'month', label: 'This Month' },
                ] as const
              ).map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyDatePreset(preset.id)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    datePreset === preset.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>

            {/* Custom Between Dates Inputs */}
            <div className="flex flex-wrap items-center gap-2">
              <label className="flex items-center gap-1.5 text-xs text-slate-600">
                <span>From</span>
                <input
                  type="date"
                  value={startDate}
                  max={endDate || undefined}
                  onChange={(e) => handleStartDateChange(e.target.value)}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-slate-900 focus:outline-none"
                />
              </label>
              <label className="flex items-center gap-1.5 text-xs text-slate-600">
                <span>To</span>
                <input
                  type="date"
                  value={endDate}
                  min={startDate || undefined}
                  onChange={(e) => handleEndDateChange(e.target.value)}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-slate-900 focus:outline-none"
                />
              </label>
              {(startDate || endDate) && (
                <button
                  type="button"
                  onClick={() => applyDatePreset('all')}
                  className="rounded-md px-2 py-1.5 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-900 whitespace-nowrap"
                >
                  Reset
                </button>
              )}
            </div>
          </div>
        </div>

        {rangeBounds.invalidRange && (
          <p className="mt-3 text-xs font-medium text-red-700" role="alert">
            Start date must be on or before the end date to generate a report.
          </p>
        )}
      </div>

      {/* Period Summary Metrics Strip */}
      <div className="grid grid-cols-2 divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white sm:grid-cols-3 lg:grid-cols-5 lg:divide-x lg:divide-y-0">
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Net Revenue</p>
          <p className="mt-1.5 font-mono text-xl font-semibold text-slate-900 tabular-nums sm:text-2xl">
            {formatMoney(report.netRevenue, currency)}
          </p>
          {report.refundedAmount > 0 ? (
            <p className="mt-1 text-xs text-red-700 tabular-nums">
              {formatMoney(report.refundedAmount, currency)} refunded ({report.refundedCount})
            </p>
          ) : (
            <p className="mt-1 text-xs text-slate-500 tabular-nums">
              Cost {formatMoney(report.totalCost, currency)}
            </p>
          )}
        </div>

        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Gross Profit</p>
          <p
            className={`mt-1.5 font-mono text-xl font-semibold tabular-nums sm:text-2xl ${
              report.totalProfit < 0
                ? 'text-red-700'
                : report.totalProfit > 0
                ? 'text-emerald-700'
                : 'text-slate-900'
            }`}
          >
            {formatSignedMoney(report.totalProfit, currency)}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            Margin {report.profitMarginPct}% · ex-tax
          </p>
        </div>

        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Completed Sales</p>
          <p className="mt-1.5 font-mono text-xl font-semibold text-slate-900 tabular-nums sm:text-2xl">
            {report.completedCount}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {report.totalPieces} {report.totalPieces === 1 ? 'piece' : 'pieces'} sold
          </p>
        </div>

        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Average Basket</p>
          <p className="mt-1.5 font-mono text-xl font-semibold text-slate-900 tabular-nums sm:text-2xl">
            {formatMoney(report.avgBasket, currency)}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            Avg profit {formatSignedMoney(report.avgProfit, currency)}
          </p>
        </div>

        <div className="col-span-2 p-5 sm:col-span-1">
          <p className="text-xs font-medium text-slate-500">Tax Collected</p>
          <p className="mt-1.5 font-mono text-xl font-semibold text-slate-900 tabular-nums sm:text-2xl">
            {formatMoney(report.totalTax, currency)}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            Discounts {formatMoney(report.totalDiscounts, currency)}
          </p>
        </div>
      </div>

      {/* Period Report Breakdown (Payment Split + Daily Summary) */}
      {dateScopedTransactions.length > 0 && (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
            <div className="flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-slate-500" />
              <h2 className="text-sm font-semibold text-slate-900">
                Report Breakdown · {periodLabel}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setShowReportPanel((v) => !v)}
              className="text-xs font-medium text-slate-600 hover:text-slate-900 whitespace-nowrap"
            >
              {showReportPanel ? 'Hide Breakdown' : 'Show Breakdown'}
            </button>
          </div>

          {showReportPanel && (
            <div className="grid grid-cols-1 divide-y divide-slate-200 lg:grid-cols-12 lg:divide-x lg:divide-y-0">
              {/* Payment Method Split */}
              <div className="p-5 lg:col-span-4 space-y-4">
                <h3 className="text-xs font-semibold text-slate-700">Payment Method Split</h3>
                <div className="space-y-3.5">
                  {(
                    [
                      { key: 'card', label: 'Card' },
                      { key: 'cash', label: 'Cash' },
                      { key: 'mobile', label: 'Mobile Pay' },
                      { key: 'credit', label: 'Customer Ledger' },
                    ] as const
                  ).map(({ key, label }) => {
                    const entry = report.byPayment[key];
                    const share =
                      report.netRevenue > 0
                        ? Math.round((entry.total / report.netRevenue) * 100)
                        : 0;
                    return (
                      <div key={key} className="space-y-1.5">
                        <div className="flex items-baseline justify-between gap-2 text-xs">
                          <span className="font-medium text-slate-800">
                            {label}{' '}
                            <span className="font-normal text-slate-500">
                              ({entry.count} {entry.count === 1 ? 'sale' : 'sales'})
                            </span>
                          </span>
                          <span className="font-mono font-medium text-slate-900 tabular-nums">
                            {formatMoney(entry.total, currency)} · {share}%
                          </span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                          <div
                            className="h-full rounded-full bg-slate-900 transition-all duration-200"
                            style={{ width: `${share}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Daily Summary Table */}
              <div className="lg:col-span-8 overflow-x-auto">
                <table className="w-full border-collapse text-left">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                      <th className="py-2.5 pl-5 pr-4">Date</th>
                      <th className="px-3 py-2.5 text-right">Sales</th>
                      <th className="px-3 py-2.5 text-right">Pieces</th>
                      <th className="px-3 py-2.5 text-right">Discounts</th>
                      <th className="px-3 py-2.5 text-right">Net Revenue</th>
                      <th className="py-2.5 pl-3 pr-5 text-right">Profit</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {report.dailyRows.map((day) => (
                      <tr key={day.dateKey} className="hover:bg-slate-50/70">
                        <td className="py-2.5 pl-5 pr-4 font-medium text-slate-800 whitespace-nowrap">
                          {day.label}
                          {day.refundCount > 0 && (
                            <span className="ml-2 font-normal text-red-700">
                              · {day.refundCount} refunded
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono text-slate-700 tabular-nums">
                          {day.salesCount}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono text-slate-700 tabular-nums">
                          {day.pieces}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono text-slate-600 tabular-nums">
                          {formatMoney(day.discounts, currency)}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono font-medium text-slate-900 tabular-nums">
                          {formatMoney(day.netRevenue, currency)}
                        </td>
                        <td
                          className={`py-2.5 pl-3 pr-5 text-right font-mono font-semibold tabular-nums ${
                            day.profit < 0
                              ? 'text-red-700'
                              : day.profit > 0
                              ? 'text-emerald-700'
                              : 'text-slate-600'
                          }`}
                        >
                          {formatSignedMoney(day.profit, currency)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Search, Payment Filter & CSV Export Toolbar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-1 flex-wrap items-center gap-3">
          <div className="relative min-w-[240px] flex-1 max-w-sm">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search receipt # or garment..."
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

          <div className="flex items-center gap-1 rounded-lg bg-slate-200/70 p-1">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'card', label: 'Card' },
                { id: 'cash', label: 'Cash' },
                { id: 'mobile', label: 'Mobile' },
                { id: 'credit', label: 'Ledger' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setPaymentFilter(opt.id)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  paymentFilter === opt.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {filtered.length > 0 && (
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            Export Report CSV
          </button>
        )}
      </div>

      {/* Transactions Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        {loading ? (
          <div className="divide-y divide-slate-100 p-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="flex items-center justify-between py-4">
                <div className="h-4 w-32 animate-pulse rounded bg-slate-200" />
                <div className="h-4 w-56 animate-pulse rounded bg-slate-200" />
                <div className="h-4 w-20 animate-pulse rounded bg-slate-200" />
              </div>
            ))}
          </div>
        ) : transactions.length === 0 ? (
          <div className="px-6 py-16 text-center">
            <ReceiptText className="mx-auto h-9 w-9 text-slate-400" />
            <h3 className="mt-4 text-base font-semibold text-slate-900">No sales recorded yet</h3>
            <p className="mt-1 text-sm text-slate-500">
              Completed transactions from the register will appear here with printable receipts.
            </p>
            <button
              type="button"
              onClick={onGoToRegister}
              className="mt-5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap"
            >
              Open Register
            </button>
          </div>
        ) : filtered.length === 0 ? (
          <div className="px-6 py-14 text-center text-sm text-slate-500">
            <p>No sales found for {periodLabel}.</p>
            {(startDate || endDate || search || paymentFilter !== 'all') && (
              <button
                type="button"
                onClick={() => {
                  applyDatePreset('all');
                  setSearch('');
                  setPaymentFilter('all');
                }}
                className="mt-2 text-xs font-medium text-slate-700 underline underline-offset-4 hover:text-slate-900"
              >
                Show all transactions
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                  <th className="py-3 pl-5 pr-4">Receipt</th>
                  <th className="px-4 py-3">Date &amp; Time</th>
                  <th className="px-4 py-3">Items Sold</th>
                  <th className="px-4 py-3">Payment</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Total</th>
                  <th className="px-4 py-3 text-right">Profit</th>
                  <th className="py-3 pl-4 pr-5 text-right">Receipt</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filtered.map((tx) => {
                  const dateLabel = tx.createdAt
                    ? tx.createdAt.toDate().toLocaleString('en-US', {
                        month: 'short',
                        day: 'numeric',
                        year: 'numeric',
                        hour: 'numeric',
                        minute: '2-digit',
                      })
                    : 'Just now';
                  const payLabel =
                    tx.paymentMethod === 'cash'
                      ? 'Cash'
                      : tx.paymentMethod === 'card'
                      ? 'Card'
                      : tx.paymentMethod === 'credit'
                      ? tx.customerName
                        ? `Ledger · ${tx.customerName}`
                        : 'Customer Ledger'
                      : 'Mobile Pay';
                  const { profit } = getTransactionCostAndProfit(tx);

                  return (
                    <tr key={tx.id} className="transition-colors hover:bg-slate-50/80">
                      <td className="py-3.5 pl-5 pr-4 font-mono text-xs font-medium text-slate-900 whitespace-nowrap">
                        {tx.receiptNumber}
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-600 tabular-nums whitespace-nowrap">
                        {dateLabel}
                      </td>
                      <td className="max-w-sm px-4 py-3.5">
                        <p className="truncate text-sm text-slate-800">{tx.itemSummary}</p>
                        <p className="text-xs text-slate-500 tabular-nums">
                          {tx.itemCount} {tx.itemCount === 1 ? 'piece' : 'pieces'}
                          {tx.discountAmount > 0 &&
                            ` · Discount -${formatMoney(tx.discountAmount, currency)}`}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-700 whitespace-nowrap">
                        {payLabel}
                      </td>
                      <td className="px-4 py-3.5 text-xs font-medium whitespace-nowrap">
                        <span
                          className={
                            tx.status === 'refunded' ? 'text-red-700' : 'text-emerald-700'
                          }
                        >
                          {tx.status === 'refunded' ? 'Refunded' : 'Paid'}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono text-sm font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                        <span
                          className={
                            tx.status === 'refunded' ? 'line-through text-slate-400' : ''
                          }
                        >
                          {formatMoney(tx.total, currency)}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono text-sm font-medium tabular-nums whitespace-nowrap">
                        {tx.status === 'refunded' ? (
                          <span className="text-slate-400">—</span>
                        ) : (
                          <span
                            className={
                              profit < 0
                                ? 'text-red-700'
                                : profit > 0
                                ? 'text-emerald-700'
                                : 'text-slate-600'
                            }
                          >
                            {formatSignedMoney(profit, currency)}
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 pl-4 pr-5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          disabled={loadingReceiptId === tx.id}
                          onClick={() => handleOpenReceipt(tx)}
                          className="rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-slate-300 hover:bg-slate-50 disabled:opacity-60"
                        >
                          {loadingReceiptId === tx.id ? 'Opening...' : 'View'}
                        </button>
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
  );
}
