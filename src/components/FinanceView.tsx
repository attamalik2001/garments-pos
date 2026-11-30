import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Banknote,
  Calendar,
  CheckCircle2,
  Edit3,
  FolderPlus,
  Lock,
  Plus,
  Receipt,
  RotateCcw,
  Search,
  Trash2,
  Unlock,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import {
  DailyCashBalance,
  ExpenseCategory,
  ExpensePaymentMethod,
  ExpenseRecord,
  Garment,
  StaffMember,
  StaffPayType,
  StaffStatus,
  StoreSettings,
  TransactionRecord,
} from '../types';
import { formatMoney } from '../lib/validation';
import {
  createExpense,
  createExpenseCategory,
  createStaffMember,
  DEFAULT_EXPENSE_CATEGORIES,
  deleteDailyCashBalance,
  deleteExpense,
  deleteExpenseCategory,
  deleteStaffMember,
  fetchTransactionLineItems,
  saveDailyCashBalance,
  toggleStaffStatus,
  updateExpense,
  updateStaffMember,
} from '../lib/posService';

interface FinanceViewProps {
  ownerId: string;
  transactions: TransactionRecord[];
  garmentsById: Map<string, Garment>;
  expenses: ExpenseRecord[];
  customCategories: ExpenseCategory[];
  staffMembers: StaffMember[];
  dailyBalances: DailyCashBalance[];
  loading: boolean;
  settings: StoreSettings;
  onNotify: (message: string) => void;
}

type FinancePeriod = 'all' | 'today' | '7d' | '30d' | 'month' | 'year' | 'custom';
type FinanceTab = 'overview' | 'dailyCash' | 'staff';

const PERIOD_OPTIONS: { id: Exclude<FinancePeriod, 'custom'>; label: string }[] = [
  { id: 'all', label: 'All Time' },
  { id: 'today', label: 'Today' },
  { id: '7d', label: 'Last 7 Days' },
  { id: '30d', label: 'Last 30 Days' },
  { id: 'month', label: 'This Month' },
  { id: 'year', label: 'This Year' },
];

const PAYMENT_METHOD_LABELS: Record<ExpensePaymentMethod, string> = {
  cash: 'Cash',
  bank: 'Bank Transfer',
  card: 'Card',
  mobile: 'Mobile Wallet',
};

const PAY_TYPE_LABELS: Record<StaffPayType, string> = {
  daily: 'Daily',
  weekly: 'Weekly',
  monthly: 'Monthly',
  percentage: '% on Sale',
};

function toLocalDateStr(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatReadableDate(iso: string): string {
  const parts = iso.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return iso;
  return new Date(parts[0], parts[1] - 1, parts[2]).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function formatSignedMoney(amount: number, currency: StoreSettings['currency']): string {
  if (amount < 0) return `-${formatMoney(Math.abs(amount), currency)}`;
  return formatMoney(amount, currency);
}

function parseIsoToLocalMidnightMs(iso: string): number | null {
  const parts = iso.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return null;
  return new Date(parts[0], parts[1] - 1, parts[2], 0, 0, 0, 0).getTime();
}

function getPeriodBounds(
  period: FinancePeriod,
  customStartDate: string,
  customEndDate: string
): {
  startIso: string | null;
  endIso: string | null;
  label: string;
  rangeText: string;
  daysInPeriod: number | null;
  monthsInPeriod: number | null;
  invalidRange: boolean;
} {
  const now = new Date();
  const todayIso = toLocalDateStr(now);

  if (period === 'custom') {
    const startIso = customStartDate || null;
    const endIso = customEndDate || null;
    const invalidRange = Boolean(startIso && endIso && startIso > endIso);
    let rangeText = 'All recorded sales and expenses';
    if (startIso && endIso) {
      rangeText =
        startIso === endIso
          ? formatReadableDate(startIso)
          : `${formatReadableDate(startIso)} – ${formatReadableDate(endIso)}`;
    } else if (startIso) {
      rangeText = `From ${formatReadableDate(startIso)}`;
    } else if (endIso) {
      rangeText = `Through ${formatReadableDate(endIso)}`;
    }

    let daysInPeriod: number | null = null;
    let monthsInPeriod: number | null = null;
    if (startIso && endIso && !invalidRange) {
      const sMs = parseIsoToLocalMidnightMs(startIso);
      const eMs = parseIsoToLocalMidnightMs(endIso);
      if (sMs !== null && eMs !== null) {
        daysInPeriod = Math.floor((eMs - sMs) / 86400000) + 1;
        monthsInPeriod = daysInPeriod / 30;
      }
    }

    return {
      startIso,
      endIso,
      label: 'Custom Range',
      rangeText,
      daysInPeriod,
      monthsInPeriod,
      invalidRange,
    };
  }

  if (period === 'all') {
    return {
      startIso: null,
      endIso: null,
      label: 'All Time',
      rangeText: 'All recorded sales and expenses',
      daysInPeriod: null,
      monthsInPeriod: null,
      invalidRange: false,
    };
  }
  if (period === 'today') {
    return {
      startIso: todayIso,
      endIso: todayIso,
      label: 'Today',
      rangeText: formatReadableDate(todayIso),
      daysInPeriod: 1,
      monthsInPeriod: 1 / 30,
      invalidRange: false,
    };
  }
  if (period === '7d') {
    const start = new Date(now);
    start.setDate(now.getDate() - 6);
    const startIso = toLocalDateStr(start);
    return {
      startIso,
      endIso: todayIso,
      label: 'Last 7 Days',
      rangeText: `${formatReadableDate(startIso)} – ${formatReadableDate(todayIso)}`,
      daysInPeriod: 7,
      monthsInPeriod: 7 / 30,
      invalidRange: false,
    };
  }
  if (period === '30d') {
    const start = new Date(now);
    start.setDate(now.getDate() - 29);
    const startIso = toLocalDateStr(start);
    return {
      startIso,
      endIso: todayIso,
      label: 'Last 30 Days',
      rangeText: `${formatReadableDate(startIso)} – ${formatReadableDate(todayIso)}`,
      daysInPeriod: 30,
      monthsInPeriod: 1,
      invalidRange: false,
    };
  }
  if (period === 'month') {
    const start = new Date(now.getFullYear(), now.getMonth(), 1);
    const startIso = toLocalDateStr(start);
    const daysElapsed = now.getDate();
    return {
      startIso,
      endIso: todayIso,
      label: 'This Month',
      rangeText: `${formatReadableDate(startIso)} – ${formatReadableDate(todayIso)}`,
      daysInPeriod: daysElapsed,
      monthsInPeriod: 1,
      invalidRange: false,
    };
  }
  // This Year
  const start = new Date(now.getFullYear(), 0, 1);
  const startIso = toLocalDateStr(start);
  const diffMs =
    new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() - start.getTime();
  const daysElapsed = Math.floor(diffMs / 86400000) + 1;
  const monthsElapsed = now.getMonth() + 1;
  return {
    startIso,
    endIso: todayIso,
    label: 'This Year',
    rangeText: `${formatReadableDate(startIso)} – ${formatReadableDate(todayIso)}`,
    daysInPeriod: daysElapsed,
    monthsInPeriod: monthsElapsed,
    invalidRange: false,
  };
}

function estimateStaffPayForPeriod(
  staff: StaffMember,
  period: FinancePeriod,
  periodNetSales: number,
  daysInPeriod: number | null,
  monthsInPeriod: number | null
): { amount: number; basisNote: string } {
  if (staff.payType === 'percentage') {
    const calc = Math.round((periodNetSales * (staff.payRate / 100)) * 100) / 100;
    return {
      amount: calc,
      basisNote: `${staff.payRate}% of period sales`,
    };
  }

  if (period === 'all' || daysInPeriod === null || monthsInPeriod === null) {
    return {
      amount: staff.payRate,
      basisNote: `Base ${PAY_TYPE_LABELS[staff.payType].toLowerCase()} rate`,
    };
  }

  if (staff.payType === 'daily') {
    const calc = Math.round(staff.payRate * daysInPeriod * 100) / 100;
    return {
      amount: calc,
      basisNote: `${daysInPeriod} ${daysInPeriod === 1 ? 'day' : 'days'}`,
    };
  }

  if (staff.payType === 'weekly') {
    const weeks = daysInPeriod / 7;
    const calc = Math.round(staff.payRate * weeks * 100) / 100;
    return {
      amount: calc,
      basisNote: `${weeks.toFixed(weeks % 1 === 0 ? 0 : 1)} wk`,
    };
  }

  // monthly
  if (period === 'month') {
    return {
      amount: staff.payRate,
      basisNote: '1 month',
    };
  }
  if (period === 'year') {
    const calc = Math.round(staff.payRate * monthsInPeriod * 100) / 100;
    return {
      amount: calc,
      basisNote: `${monthsInPeriod} ${monthsInPeriod === 1 ? 'month' : 'months'}`,
    };
  }
  const calc = Math.round(staff.payRate * monthsInPeriod * 100) / 100;
  return {
    amount: calc,
    basisNote: `Prorated (${daysInPeriod}d)`,
  };
}

export function FinanceView({
  ownerId,
  transactions,
  garmentsById,
  expenses,
  customCategories,
  staffMembers,
  dailyBalances,
  loading,
  settings,
  onNotify,
}: FinanceViewProps) {
  const todayIso = toLocalDateStr(new Date());

  const [period, setPeriod] = useState<FinancePeriod>('month');
  const [customStartDate, setCustomStartDate] = useState('');
  const [customEndDate, setCustomEndDate] = useState('');
  const [activeTab, setActiveTab] = useState<FinanceTab>('overview');

  // Daily Opening & Closing Cash Drawer state
  const [cashDate, setCashDate] = useState(todayIso);
  const [openingInput, setOpeningInput] = useState('0');
  const [cashInInput, setCashInInput] = useState('0');
  const [cashOutInput, setCashOutInput] = useState('0');
  const [actualClosingInput, setActualClosingInput] = useState('');
  const [cashNoteInput, setCashNoteInput] = useState('');
  const [savingCashDay, setSavingCashDay] = useState(false);
  const [cashError, setCashError] = useState<string | null>(null);

  // Expense filters
  const [expenseSearch, setExpenseSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');

  // Category creation inline
  const [showCategoryManager, setShowCategoryManager] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [savingCategory, setSavingCategory] = useState(false);

  // Add / Edit Expense Modal
  const [expenseModalOpen, setExpenseModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<ExpenseRecord | null>(null);
  const [expCategory, setExpCategory] = useState('Rent of Shop');
  const [expTitle, setExpTitle] = useState('');
  const [expAmount, setExpAmount] = useState('');
  const [expDate, setExpDate] = useState(toLocalDateStr(new Date()));
  const [expMethod, setExpMethod] = useState<ExpensePaymentMethod>('cash');
  const [expStaffId, setExpStaffId] = useState('');
  const [expNote, setExpNote] = useState('');
  const [inlineNewCat, setInlineNewCat] = useState('');
  const [showInlineNewCat, setShowInlineNewCat] = useState(false);
  const [savingExpense, setSavingExpense] = useState(false);
  const [expenseFormError, setExpenseFormError] = useState<string | null>(null);

  // Add / Edit Staff Modal
  const [staffModalOpen, setStaffModalOpen] = useState(false);
  const [editingStaff, setEditingStaff] = useState<StaffMember | null>(null);
  const [staffName, setStaffName] = useState('');
  const [staffRole, setStaffRole] = useState('Sales Associate');
  const [staffPhone, setStaffPhone] = useState('');
  const [staffPayType, setStaffPayType] = useState<StaffPayType>('monthly');
  const [staffPayRate, setStaffPayRate] = useState('');
  const [staffStatus, setStaffStatus] = useState<StaffStatus>('active');
  const [staffNotes, setStaffNotes] = useState('');
  const [savingStaff, setSavingStaff] = useState(false);
  const [staffFormError, setStaffFormError] = useState<string | null>(null);

  // Legacy COGS fallback cache (matches SalesView behavior)
  const [legacyCosts, setLegacyCosts] = useState<Record<string, number>>({});
  const fetchedLegacyIdsRef = useRef<Set<string>>(new Set());

  const currency = settings.currency;

  useEffect(() => {
    const missing = transactions.filter(
      (tx) => typeof tx.totalCost !== 'number' && !fetchedLegacyIdsRef.current.has(tx.id)
    );
    if (missing.length === 0) return;

    let cancelled = false;
    for (const tx of missing) fetchedLegacyIdsRef.current.add(tx.id);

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

  // Combined deduplicated expense categories (defaults + custom)
  const allCategories = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    for (const name of DEFAULT_EXPENSE_CATEGORIES) {
      const key = name.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        list.push(name);
      }
    }
    for (const cat of customCategories) {
      const key = cat.name.trim().toLowerCase();
      if (key && !seen.has(key)) {
        seen.add(key);
        list.push(cat.name.trim());
      }
    }
    return list;
  }, [customCategories]);

  const periodBounds = useMemo(
    () => getPeriodBounds(period, customStartDate, customEndDate),
    [period, customStartDate, customEndDate]
  );

  const handleSelectPreset = (preset: Exclude<FinancePeriod, 'custom'>) => {
    setPeriod(preset);
    setCustomStartDate('');
    setCustomEndDate('');
  };

  const handleCustomStartChange = (val: string) => {
    setCustomStartDate(val);
    setPeriod(val || customEndDate ? 'custom' : 'all');
  };

  const handleCustomEndChange = (val: string) => {
    setCustomEndDate(val);
    setPeriod(customStartDate || val ? 'custom' : 'all');
  };

  // Filter transactions for selected period
  const periodTransactions = useMemo(() => {
    if (periodBounds.invalidRange) return [];
    return transactions.filter((tx) => {
      const txDate = toLocalDateStr(tx.createdAt ? tx.createdAt.toDate() : new Date());
      if (periodBounds.startIso && txDate < periodBounds.startIso) return false;
      if (periodBounds.endIso && txDate > periodBounds.endIso) return false;
      return true;
    });
  }, [transactions, periodBounds]);

  // Filter expenses for selected period
  const periodExpenses = useMemo(() => {
    if (periodBounds.invalidRange) return [];
    return expenses.filter((exp) => {
      if (periodBounds.startIso && exp.expenseDate < periodBounds.startIso) return false;
      if (periodBounds.endIso && exp.expenseDate > periodBounds.endIso) return false;
      return true;
    });
  }, [expenses, periodBounds]);

  // Filter daily cash balances for selected period
  const periodDailyBalances = useMemo(() => {
    if (periodBounds.invalidRange) return [];
    return dailyBalances.filter((b) => {
      if (periodBounds.startIso && b.balanceDate < periodBounds.startIso) return false;
      if (periodBounds.endIso && b.balanceDate > periodBounds.endIso) return false;
      return true;
    });
  }, [dailyBalances, periodBounds]);

  // Daily cash drawer helpers for any selected date
  const selectedDayRecord = useMemo(
    () => dailyBalances.find((b) => b.balanceDate === cashDate) ?? null,
    [dailyBalances, cashDate]
  );

  const previousDayClosing = useMemo(() => {
    const prev = dailyBalances.find((b) => b.balanceDate < cashDate);
    if (!prev) return null;
    const amount =
      typeof prev.actualClosing === 'number' ? prev.actualClosing : prev.expectedClosing;
    return { date: prev.balanceDate, amount: Math.max(0, Math.round(amount * 100) / 100) };
  }, [dailyBalances, cashDate]);

  // Sync cash drawer inputs whenever cashDate or saved record changes
  useEffect(() => {
    setCashError(null);
    if (selectedDayRecord) {
      setOpeningInput(String(selectedDayRecord.openingBalance));
      setCashInInput(String(selectedDayRecord.cashIn));
      setCashOutInput(String(selectedDayRecord.cashOut));
      setActualClosingInput(
        typeof selectedDayRecord.actualClosing === 'number'
          ? String(selectedDayRecord.actualClosing)
          : ''
      );
      setCashNoteInput(selectedDayRecord.note);
    } else {
      setOpeningInput(previousDayClosing ? String(previousDayClosing.amount) : '0');
      setCashInInput('0');
      setCashOutInput('0');
      setActualClosingInput('');
      setCashNoteInput('');
    }
  }, [cashDate, selectedDayRecord?.id, selectedDayRecord?.updatedAt?.toMillis()]);

  // Live POS cash sales, non-cash sales, and cash expenses for cashDate
  const selectedDayLiveFlow = useMemo(() => {
    let cashSales = 0;
    let nonCashSales = 0;
    let cashSaleCount = 0;
    let cashExpenses = 0;
    let cashExpenseCount = 0;

    for (const tx of transactions) {
      if (tx.status !== 'completed') continue;
      const d = toLocalDateStr(tx.createdAt ? tx.createdAt.toDate() : new Date());
      if (d !== cashDate) continue;
      if (tx.paymentMethod === 'cash') {
        cashSales += tx.total;
        cashSaleCount += 1;
      } else {
        nonCashSales += tx.total;
      }
    }

    for (const exp of expenses) {
      if (exp.expenseDate !== cashDate) continue;
      if (exp.paymentMethod === 'cash') {
        cashExpenses += exp.amount;
        cashExpenseCount += 1;
      }
    }

    const openingVal = Math.max(0, Number.parseFloat(openingInput) || 0);
    const cashInVal = Math.max(0, Number.parseFloat(cashInInput) || 0);
    const cashOutVal = Math.max(0, Number.parseFloat(cashOutInput) || 0);

    const expectedClosing =
      Math.round((openingVal + cashSales + cashInVal - cashExpenses - cashOutVal) * 100) / 100;

    const hasActual = actualClosingInput.trim() !== '' && Number.isFinite(Number(actualClosingInput));
    const actualVal = hasActual ? Number.parseFloat(actualClosingInput) : null;
    const variance =
      actualVal !== null ? Math.round((actualVal - expectedClosing) * 100) / 100 : null;

    return {
      cashSales: Math.round(cashSales * 100) / 100,
      nonCashSales: Math.round(nonCashSales * 100) / 100,
      cashSaleCount,
      cashExpenses: Math.round(cashExpenses * 100) / 100,
      cashExpenseCount,
      openingVal,
      cashInVal,
      cashOutVal,
      expectedClosing,
      actualVal,
      variance,
    };
  }, [transactions, expenses, cashDate, openingInput, cashInInput, cashOutInput, actualClosingInput]);

  // Today's quick summary for banner
  const todayCashSummary = useMemo(() => {
    const rec = dailyBalances.find((b) => b.balanceDate === todayIso) ?? null;
    let todayCashSales = 0;
    let todayCashExpenses = 0;
    for (const tx of transactions) {
      if (tx.status !== 'completed' || tx.paymentMethod !== 'cash') continue;
      const d = toLocalDateStr(tx.createdAt ? tx.createdAt.toDate() : new Date());
      if (d === todayIso) todayCashSales += tx.total;
    }
    for (const exp of expenses) {
      if (exp.expenseDate === todayIso && exp.paymentMethod === 'cash') {
        todayCashExpenses += exp.amount;
      }
    }
    const opening = rec?.openingBalance ?? 0;
    const expected =
      Math.round(
        (opening + todayCashSales + (rec?.cashIn ?? 0) - todayCashExpenses - (rec?.cashOut ?? 0)) *
          100
      ) / 100;
    return {
      record: rec,
      opening,
      expected,
      actual: rec?.actualClosing,
      status: rec?.status ?? null,
    };
  }, [dailyBalances, transactions, expenses, todayIso]);

  const handleSaveCashDay = async (targetStatus: 'open' | 'closed') => {
    setCashError(null);
    const parsedOpening = Number.parseFloat(openingInput);
    const parsedCashIn = Number.parseFloat(cashInInput || '0');
    const parsedCashOut = Number.parseFloat(cashOutInput || '0');

    if (!Number.isFinite(parsedOpening) || parsedOpening < 0) {
      setCashError('Opening balance must be 0 or greater.');
      return;
    }
    if (!Number.isFinite(parsedCashIn) || parsedCashIn < 0) {
      setCashError('Extra cash in must be 0 or greater.');
      return;
    }
    if (!Number.isFinite(parsedCashOut) || parsedCashOut < 0) {
      setCashError('Cash out / deposit must be 0 or greater.');
      return;
    }

    let actualClosing: number | null = null;
    let variance: number | null = null;
    if (targetStatus === 'closed') {
      const parsedActual = Number.parseFloat(actualClosingInput);
      if (!Number.isFinite(parsedActual) || parsedActual < 0) {
        setCashError('Enter the counted Actual Closing Cash before closing the day.');
        return;
      }
      actualClosing = Math.round(parsedActual * 100) / 100;
      variance = Math.round((actualClosing - selectedDayLiveFlow.expectedClosing) * 100) / 100;
    }

    setSavingCashDay(true);
    try {
      await saveDailyCashBalance(ownerId, selectedDayRecord?.id ?? null, {
        balanceDate: cashDate,
        openingBalance: parsedOpening,
        cashSales: selectedDayLiveFlow.cashSales,
        nonCashSales: selectedDayLiveFlow.nonCashSales,
        cashExpenses: selectedDayLiveFlow.cashExpenses,
        cashIn: parsedCashIn,
        cashOut: parsedCashOut,
        expectedClosing: selectedDayLiveFlow.expectedClosing,
        actualClosing,
        variance,
        status: targetStatus,
        note: cashNoteInput,
      });
      onNotify(
        targetStatus === 'closed'
          ? `Closed cash drawer for ${formatReadableDate(cashDate)}.`
          : `Saved opening balance for ${formatReadableDate(cashDate)}.`
      );
    } catch (err) {
      setCashError(err instanceof Error ? err.message : 'Could not save daily cash balance.');
    } finally {
      setSavingCashDay(false);
    }
  };

  const handleDeleteCashDay = async (bal: DailyCashBalance) => {
    try {
      await deleteDailyCashBalance(bal.id);
      onNotify(`Deleted cash balance record for ${formatReadableDate(bal.balanceDate)}.`);
    } catch {
      onNotify('Could not delete cash balance record.');
    }
  };

  // Core P&L metrics
  const pnl = useMemo(() => {
    let grossSalesRevenue = 0;
    let netSalesExTax = 0;
    let totalTax = 0;
    let totalDiscounts = 0;
    let totalCogs = 0;
    let grossProfit = 0;
    let completedSalesCount = 0;

    for (const tx of periodTransactions) {
      if (tx.status !== 'completed') continue;
      completedSalesCount += 1;
      grossSalesRevenue += tx.total;
      totalTax += tx.taxAmount;
      totalDiscounts += tx.discountAmount;
      const exTax = Math.max(0, tx.subtotal - tx.discountAmount);
      netSalesExTax += exTax;

      if (typeof tx.totalCost === 'number' && typeof tx.grossProfit === 'number') {
        totalCogs += tx.totalCost;
        grossProfit += tx.grossProfit;
      } else {
        const cost = legacyCosts[tx.id] ?? 0;
        totalCogs += cost;
        grossProfit += exTax - cost;
      }
    }

    let totalExpenses = 0;
    let staffSalaryExpenses = 0;
    const categoryTotals = new Map<string, { amount: number; count: number }>();
    const paidByStaffId = new Map<string, number>();

    for (const exp of periodExpenses) {
      totalExpenses += exp.amount;
      const prev = categoryTotals.get(exp.category) ?? { amount: 0, count: 0 };
      prev.amount += exp.amount;
      prev.count += 1;
      categoryTotals.set(exp.category, prev);

      if (exp.category === 'Salaries of Staff' || exp.staffId) {
        staffSalaryExpenses += exp.amount;
      }
      if (exp.staffId) {
        paidByStaffId.set(exp.staffId, (paidByStaffId.get(exp.staffId) ?? 0) + exp.amount);
      }
    }

    const netIncome = Math.round((grossProfit - totalExpenses) * 100) / 100;
    const grossMarginPct = netSalesExTax > 0 ? (grossProfit / netSalesExTax) * 100 : 0;
    const netMarginPct = netSalesExTax > 0 ? (netIncome / netSalesExTax) * 100 : 0;

    const categoryBreakdown = Array.from(categoryTotals.entries())
      .map(([category, data]) => ({
        category,
        amount: Math.round(data.amount * 100) / 100,
        count: data.count,
        sharePct: totalExpenses > 0 ? (data.amount / totalExpenses) * 100 : 0,
      }))
      .sort((a, b) => b.amount - a.amount);

    return {
      grossSalesRevenue: Math.round(grossSalesRevenue * 100) / 100,
      netSalesExTax: Math.round(netSalesExTax * 100) / 100,
      totalTax: Math.round(totalTax * 100) / 100,
      totalDiscounts: Math.round(totalDiscounts * 100) / 100,
      totalCogs: Math.round(totalCogs * 100) / 100,
      grossProfit: Math.round(grossProfit * 100) / 100,
      totalExpenses: Math.round(totalExpenses * 100) / 100,
      staffSalaryExpenses: Math.round(staffSalaryExpenses * 100) / 100,
      netIncome,
      grossMarginPct,
      netMarginPct,
      completedSalesCount,
      categoryBreakdown,
      paidByStaffId,
    };
  }, [periodTransactions, periodExpenses, legacyCosts]);

  // Filtered expenses list for table
  const filteredExpenses = useMemo(() => {
    const q = expenseSearch.trim().toLowerCase();
    return periodExpenses.filter((exp) => {
      if (categoryFilter !== 'All' && exp.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        exp.title.toLowerCase().includes(q) ||
        exp.category.toLowerCase().includes(q) ||
        exp.note.toLowerCase().includes(q) ||
        (exp.staffName ?? '').toLowerCase().includes(q)
      );
    });
  }, [periodExpenses, categoryFilter, expenseSearch]);

  // Staff payroll summaries
  const staffSummary = useMemo(() => {
    let activeCount = 0;
    let commissionStaffCount = 0;
    let estimatedPeriodTotal = 0;

    for (const s of staffMembers) {
      if (s.status !== 'active') continue;
      activeCount += 1;
      if (s.payType === 'percentage') commissionStaffCount += 1;
      const est = estimateStaffPayForPeriod(
        s,
        period,
        pnl.netSalesExTax,
        periodBounds.daysInPeriod,
        periodBounds.monthsInPeriod
      );
      estimatedPeriodTotal += est.amount;
    }

    return {
      activeCount,
      commissionStaffCount,
      estimatedPeriodTotal: Math.round(estimatedPeriodTotal * 100) / 100,
    };
  }, [staffMembers, period, pnl.netSalesExTax, periodBounds]);

  // Modal openers
  const openAddExpenseModal = (preset?: {
    category?: string;
    title?: string;
    amount?: number;
    staffId?: string;
  }) => {
    setEditingExpense(null);
    setExpCategory(preset?.category ?? allCategories[0] ?? 'Rent of Shop');
    setExpTitle(preset?.title ?? '');
    setExpAmount(preset?.amount && preset.amount > 0 ? String(preset.amount) : '');
    setExpDate(toLocalDateStr(new Date()));
    setExpMethod('cash');
    setExpStaffId(preset?.staffId ?? '');
    setExpNote('');
    setShowInlineNewCat(false);
    setInlineNewCat('');
    setExpenseFormError(null);
    setExpenseModalOpen(true);
  };

  const openEditExpenseModal = (exp: ExpenseRecord) => {
    setEditingExpense(exp);
    setExpCategory(exp.category);
    setExpTitle(exp.title);
    setExpAmount(String(exp.amount));
    setExpDate(exp.expenseDate);
    setExpMethod(exp.paymentMethod);
    setExpStaffId(exp.staffId ?? '');
    setExpNote(exp.note);
    setShowInlineNewCat(false);
    setInlineNewCat('');
    setExpenseFormError(null);
    setExpenseModalOpen(true);
  };

  const handleSaveExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    setExpenseFormError(null);

    const parsedAmount = Number.parseFloat(expAmount);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setExpenseFormError('Please enter an expense amount greater than 0.');
      return;
    }

    let finalCategory = expCategory.trim();
    if (showInlineNewCat && inlineNewCat.trim()) {
      finalCategory = inlineNewCat.trim().slice(0, 60);
    }
    if (!finalCategory) {
      setExpenseFormError('Please select or enter an expense category.');
      return;
    }

    const finalTitle = expTitle.trim() || finalCategory;

    setSavingExpense(true);
    try {
      // Save new category automatically if created inline and not already present
      const exists = allCategories.some(
        (c) => c.toLowerCase() === finalCategory.toLowerCase()
      );
      if (!exists) {
        await createExpenseCategory(ownerId, finalCategory);
      }

      if (editingExpense) {
        await updateExpense(editingExpense.id, {
          category: finalCategory,
          title: finalTitle,
          amount: parsedAmount,
          expenseDate: expDate,
          paymentMethod: expMethod,
          note: expNote,
        });
        onNotify(`Updated expense "${finalTitle}".`);
      } else {
        const linkedStaff = expStaffId
          ? staffMembers.find((s) => s.id === expStaffId)
          : undefined;
        await createExpense(ownerId, {
          category: finalCategory,
          title: finalTitle,
          amount: parsedAmount,
          expenseDate: expDate,
          paymentMethod: expMethod,
          staffId: linkedStaff?.id,
          staffName: linkedStaff?.name,
          note: expNote,
        });
        onNotify(`Recorded ${formatMoney(parsedAmount, currency)} under ${finalCategory}.`);
      }
      setExpenseModalOpen(false);
    } catch (err) {
      setExpenseFormError(err instanceof Error ? err.message : 'Failed to save expense.');
    } finally {
      setSavingExpense(false);
    }
  };

  const handleDeleteExpense = async (exp: ExpenseRecord) => {
    try {
      await deleteExpense(exp.id);
      onNotify(`Deleted expense "${exp.title}".`);
    } catch {
      onNotify('Could not delete expense.');
    }
  };

  const handleAddCustomCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newCategoryName.trim();
    if (!trimmed) return;
    if (allCategories.some((c) => c.toLowerCase() === trimmed.toLowerCase())) {
      onNotify(`Category "${trimmed}" already exists.`);
      return;
    }
    setSavingCategory(true);
    try {
      await createExpenseCategory(ownerId, trimmed);
      setNewCategoryName('');
      onNotify(`Added category "${trimmed}".`);
    } finally {
      setSavingCategory(false);
    }
  };

  const handleRemoveCustomCategory = async (cat: ExpenseCategory) => {
    try {
      await deleteExpenseCategory(cat.id);
      if (categoryFilter === cat.name) setCategoryFilter('All');
      onNotify(`Removed custom category "${cat.name}".`);
    } catch {
      onNotify('Could not remove category.');
    }
  };

  // Staff modal openers
  const openAddStaffModal = () => {
    setEditingStaff(null);
    setStaffName('');
    setStaffRole('Sales Associate');
    setStaffPhone('');
    setStaffPayType('monthly');
    setStaffPayRate('');
    setStaffStatus('active');
    setStaffNotes('');
    setStaffFormError(null);
    setStaffModalOpen(true);
  };

  const openEditStaffModal = (staff: StaffMember) => {
    setEditingStaff(staff);
    setStaffName(staff.name);
    setStaffRole(staff.role);
    setStaffPhone(staff.phone);
    setStaffPayType(staff.payType);
    setStaffPayRate(String(staff.payRate));
    setStaffStatus(staff.status);
    setStaffNotes(staff.notes);
    setStaffFormError(null);
    setStaffModalOpen(true);
  };

  const handleSaveStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    setStaffFormError(null);

    if (!staffName.trim()) {
      setStaffFormError('Please enter the staff member name.');
      return;
    }
    const parsedRate = Number.parseFloat(staffPayRate);
    if (!Number.isFinite(parsedRate) || parsedRate < 0) {
      setStaffFormError('Please enter a valid salary rate or percentage.');
      return;
    }
    if (staffPayType === 'percentage' && parsedRate > 100) {
      setStaffFormError('Sales percentage must be between 0% and 100%.');
      return;
    }

    setSavingStaff(true);
    try {
      const payload = {
        name: staffName.trim(),
        role: staffRole.trim() || 'Sales Associate',
        phone: staffPhone.trim(),
        payType: staffPayType,
        payRate: parsedRate,
        status: staffStatus,
        notes: staffNotes.trim(),
      };
      if (editingStaff) {
        await updateStaffMember(editingStaff.id, payload);
        onNotify(`Updated staff record for ${payload.name}.`);
      } else {
        await createStaffMember(ownerId, payload);
        onNotify(`Added ${payload.name} to staff roster.`);
      }
      setStaffModalOpen(false);
    } catch (err) {
      setStaffFormError(err instanceof Error ? err.message : 'Failed to save staff member.');
    } finally {
      setSavingStaff(false);
    }
  };

  const handleToggleStaffStatus = async (staff: StaffMember) => {
    const next: StaffStatus = staff.status === 'active' ? 'inactive' : 'active';
    try {
      await toggleStaffStatus(staff.id, next);
      onNotify(`${staff.name} marked ${next}.`);
    } catch {
      onNotify('Could not update staff status.');
    }
  };

  const handleDeleteStaff = async (staff: StaffMember) => {
    try {
      await deleteStaffMember(staff.id);
      onNotify(`Removed ${staff.name} from staff list.`);
    } catch {
      onNotify('Could not delete staff member.');
    }
  };

  const handleRecordSalaryForStaff = (staff: StaffMember) => {
    const est = estimateStaffPayForPeriod(
      staff,
      period,
      pnl.netSalesExTax,
      periodBounds.daysInPeriod,
      periodBounds.monthsInPeriod
    );
    openAddExpenseModal({
      category: 'Salaries of Staff',
      title: `${staff.name} — Salary (${periodBounds.label})`,
      amount: est.amount > 0 ? est.amount : staff.payType === 'percentage' ? 0 : staff.payRate,
      staffId: staff.id,
    });
  };

  const formatStaffRate = (staff: StaffMember) => {
    if (staff.payType === 'percentage') {
      return `${staff.payRate}% of sales`;
    }
    const suffix =
      staff.payType === 'daily' ? '/ day' : staff.payType === 'weekly' ? '/ week' : '/ month';
    return `${formatMoney(staff.payRate, currency)} ${suffix}`;
  };

  return (
    <div className="mx-auto w-full max-w-[1440px] px-4 py-6 sm:px-6">
      {/* Page Header & Actions */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Profit, Expenses &amp; Staff Payroll
          </h1>
          <p className="mt-1 flex items-center gap-1.5 text-sm text-slate-600">
            <Calendar className="h-3.5 w-3.5 text-slate-400" />
            <span>{periodBounds.rangeText}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={openAddStaffModal}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 transition-colors hover:border-slate-300 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <UserPlus className="h-3.5 w-3.5" />
            <span>Add Staff</span>
          </button>
          <button
            type="button"
            onClick={() => openAddExpenseModal()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Expense</span>
          </button>
        </div>
      </div>

      {/* Time Period Filter Bar + Between Dates */}
      <div className="mt-5 flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-1 overflow-x-auto rounded-lg bg-slate-100 p-1">
          {PERIOD_OPTIONS.map((opt) => {
            const active = period === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => handleSelectPreset(opt.id)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-slate-500 whitespace-nowrap">
            Between dates:
          </span>
          <label className="inline-flex items-center gap-1.5 text-xs text-slate-600">
            <span>From</span>
            <input
              type="date"
              value={customStartDate}
              onChange={(e) => handleCustomStartChange(e.target.value)}
              className={`rounded-lg border px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-slate-900 focus:outline-none ${
                period === 'custom' && customStartDate
                  ? 'border-slate-900 bg-slate-50'
                  : 'border-slate-200 bg-white'
              }`}
            />
          </label>
          <label className="inline-flex items-center gap-1.5 text-xs text-slate-600">
            <span>To</span>
            <input
              type="date"
              value={customEndDate}
              onChange={(e) => handleCustomEndChange(e.target.value)}
              className={`rounded-lg border px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-slate-900 focus:outline-none ${
                period === 'custom' && customEndDate
                  ? 'border-slate-900 bg-slate-50'
                  : 'border-slate-200 bg-white'
              }`}
            />
          </label>
          {(customStartDate || customEndDate) && (
            <button
              type="button"
              onClick={() => handleSelectPreset('all')}
              className="inline-flex items-center gap-1 rounded-md px-2 py-1.5 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-900 whitespace-nowrap"
            >
              <X className="h-3.5 w-3.5" />
              <span>Clear</span>
            </button>
          )}
        </div>
      </div>

      {periodBounds.invalidRange && (
        <div className="mt-3 rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-700">
          Start date cannot be later than end date. Adjust the &ldquo;From&rdquo; or &ldquo;To&rdquo;
          date to see figures.
        </div>
      )}

      {/* Today's Opening & Closing Quick Status Bar */}
      <div className="mt-4 flex flex-col gap-3 rounded-xl border border-slate-200 bg-white px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-1.5 text-xs">
          <div className="flex items-center gap-2">
            {todayCashSummary.status === 'closed' ? (
              <Lock className="h-4 w-4 text-emerald-700" />
            ) : (
              <Unlock className="h-4 w-4 text-slate-500" />
            )}
            <span className="font-semibold text-slate-900">
              Today&apos;s Cash Drawer ({formatReadableDate(todayIso)}):
            </span>
            <span
              className={
                todayCashSummary.status === 'closed'
                  ? 'font-medium text-emerald-700'
                  : todayCashSummary.status === 'open'
                    ? 'font-medium text-amber-700'
                    : 'text-slate-500'
              }
            >
              {todayCashSummary.status === 'closed'
                ? 'Closed'
                : todayCashSummary.status === 'open'
                  ? 'Open'
                  : 'Opening not set'}
            </span>
          </div>
          <div className="font-mono text-slate-700 tabular-nums">
            <span className="font-sans text-slate-500">Opening: </span>
            <span className="font-semibold text-slate-900">
              {formatMoney(todayCashSummary.opening, currency)}
            </span>
          </div>
          <div className="font-mono text-slate-700 tabular-nums">
            <span className="font-sans text-slate-500">
              {todayCashSummary.status === 'closed' ? 'Actual Closing: ' : 'Expected Closing: '}
            </span>
            <span className="font-semibold text-slate-900">
              {formatMoney(
                todayCashSummary.status === 'closed' && typeof todayCashSummary.actual === 'number'
                  ? todayCashSummary.actual
                  : todayCashSummary.expected,
                currency
              )}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            setCashDate(todayIso);
            setActiveTab('dailyCash');
          }}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900 hover:underline underline-offset-4 whitespace-nowrap shrink-0"
        >
          <span>
            {todayCashSummary.status === 'closed'
              ? 'View Closing Summary'
              : todayCashSummary.status === 'open'
                ? 'Close Today’s Drawer'
                : 'Set Opening Balance'}
          </span>
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* 4-Metric Financial KPI Strip */}
      <div className="mt-5 grid grid-cols-1 divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x">
        <div className="p-5 sm:border-b sm:border-slate-200 lg:border-b-0">
          <p className="text-xs font-medium text-slate-500">Sales Revenue ({periodBounds.label})</p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {formatMoney(pnl.grossSalesRevenue, currency)}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {pnl.completedSalesCount} {pnl.completedSalesCount === 1 ? 'sale' : 'sales'} · COGS{' '}
            {formatMoney(pnl.totalCogs, currency)}
          </p>
        </div>

        <div className="p-5 sm:border-b sm:border-l sm:border-slate-200 lg:border-b-0 lg:border-l-0">
          <p className="text-xs font-medium text-slate-500">Gross Profit</p>
          <p
            className={`mt-1.5 font-mono text-2xl font-bold tabular-nums ${
              pnl.grossProfit >= 0 ? 'text-slate-900' : 'text-red-700'
            }`}
          >
            {formatSignedMoney(pnl.grossProfit, currency)}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {pnl.grossMarginPct.toFixed(1)}% gross margin (sales ex-tax minus cost)
          </p>
        </div>

        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Operating Expenses</p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-amber-800 tabular-nums">
            {formatMoney(pnl.totalExpenses, currency)}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {periodExpenses.length} {periodExpenses.length === 1 ? 'entry' : 'entries'} ·{' '}
            {pnl.categoryBreakdown.length}{' '}
            {pnl.categoryBreakdown.length === 1 ? 'category' : 'categories'}
          </p>
        </div>

        <div className="p-5 sm:border-l sm:border-slate-200 lg:border-l-0">
          <p className="text-xs font-medium text-slate-500">Net Income (After Expenses)</p>
          <p
            className={`mt-1.5 font-mono text-2xl font-bold tabular-nums ${
              pnl.netIncome >= 0 ? 'text-emerald-700' : 'text-red-700'
            }`}
          >
            {formatSignedMoney(pnl.netIncome, currency)}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {pnl.netMarginPct.toFixed(1)}% net margin · Profit − Expenses
          </p>
        </div>
      </div>

      {/* Section Switcher: Overview & Expenses vs Daily Cash vs Staff & Salaries */}
      <div className="mt-6 flex items-center justify-between gap-4 border-b border-slate-200">
        <div className="flex items-center gap-6 overflow-x-auto">
          <button
            type="button"
            onClick={() => setActiveTab('overview')}
            className={`relative pb-3 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'overview'
                ? 'text-slate-900'
                : 'text-slate-500 hover:text-slate-900'
            }`}
          >
            Profit &amp; Loss + Expenses
            {activeTab === 'overview' && (
              <span className="absolute inset-x-0 bottom-0 h-0.5 bg-slate-900" />
            )}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('dailyCash')}
            className={`relative pb-3 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'dailyCash'
                ? 'text-slate-900'
                : 'text-slate-500 hover:text-slate-900'
            }`}
          >
            Daily Opening &amp; Closing ({periodDailyBalances.length})
            {activeTab === 'dailyCash' && (
              <span className="absolute inset-x-0 bottom-0 h-0.5 bg-slate-900" />
            )}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('staff')}
            className={`relative pb-3 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'staff'
                ? 'text-slate-900'
                : 'text-slate-500 hover:text-slate-900'
            }`}
          >
            Staff &amp; Salaries ({staffMembers.length})
            {activeTab === 'staff' && (
              <span className="absolute inset-x-0 bottom-0 h-0.5 bg-slate-900" />
            )}
          </button>
        </div>

        {activeTab === 'overview' && (
          <button
            type="button"
            onClick={() => setShowCategoryManager((v) => !v)}
            className="mb-2 inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 whitespace-nowrap shrink-0"
          >
            <FolderPlus className="h-3.5 w-3.5" />
            <span>{showCategoryManager ? 'Hide Categories' : 'Manage Categories'}</span>
          </button>
        )}
      </div>

      {/* Optional Custom Expense Categories Drawer */}
      {activeTab === 'overview' && showCategoryManager && (
        <div className="mt-4 rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-display text-sm font-semibold text-slate-900">
                Expense Categories
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Built-in garment shop categories plus any custom categories you add.
              </p>
            </div>
            <form
              onSubmit={handleAddCustomCategory}
              className="flex items-center gap-2"
            >
              <input
                type="text"
                value={newCategoryName}
                onChange={(e) => setNewCategoryName(e.target.value)}
                maxLength={60}
                placeholder="e.g. Tailoring, Generator Fuel..."
                className="w-56 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
              />
              <button
                type="submit"
                disabled={savingCategory || !newCategoryName.trim()}
                className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Category</span>
              </button>
            </form>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 border-t border-slate-100 pt-4 sm:grid-cols-2">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Built-in Categories
              </p>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-700">
                {DEFAULT_EXPENSE_CATEGORIES.join(' · ')}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Your Custom Categories ({customCategories.length})
              </p>
              {customCategories.length === 0 ? (
                <p className="mt-1.5 text-xs text-slate-400">
                  No custom categories yet. Add one above or directly while logging an expense.
                </p>
              ) : (
                <ul className="mt-1.5 divide-y divide-slate-100">
                  {customCategories.map((cat) => (
                    <li
                      key={cat.id}
                      className="flex items-center justify-between py-1.5 text-xs text-slate-800"
                    >
                      <span>{cat.name}</span>
                      <button
                        type="button"
                        onClick={() => handleRemoveCustomCategory(cat)}
                        className="text-slate-400 hover:text-red-700"
                        title={`Delete ${cat.name}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 1: OVERVIEW & EXPENSES */}
      {activeTab === 'overview' && (
        <div className="mt-5 space-y-6">
          {/* P&L Waterfall + Category Breakdown */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* Net Income Statement */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-5">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h2 className="font-display text-sm font-semibold text-slate-900">
                  Net Income Statement
                </h2>
                <span className="text-xs text-slate-500">{periodBounds.label}</span>
              </div>

              <dl className="mt-3 space-y-2.5 text-sm">
                <div className="flex items-center justify-between">
                  <dt className="text-slate-600">Net Sales (ex. Tax &amp; Discounts)</dt>
                  <dd className="font-mono font-medium text-slate-900 tabular-nums">
                    {formatMoney(pnl.netSalesExTax, currency)}
                  </dd>
                </div>
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <dt>Tax Collected (excluded from profit)</dt>
                  <dd className="font-mono tabular-nums">{formatMoney(pnl.totalTax, currency)}</dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="text-slate-600">Less: Cost of Goods Sold (COGS)</dt>
                  <dd className="font-mono text-slate-700 tabular-nums">
                    -{formatMoney(pnl.totalCogs, currency)}
                  </dd>
                </div>

                <div className="flex items-center justify-between border-t border-slate-200 pt-2.5 font-medium">
                  <dt className="text-slate-900">Gross Profit</dt>
                  <dd className="font-mono text-slate-900 tabular-nums">
                    {formatSignedMoney(pnl.grossProfit, currency)}
                  </dd>
                </div>

                <div className="flex items-center justify-between">
                  <dt className="text-slate-600">Less: Shop &amp; Staff Expenses</dt>
                  <dd className="font-mono text-amber-800 tabular-nums">
                    -{formatMoney(pnl.totalExpenses, currency)}
                  </dd>
                </div>

                <div className="flex items-baseline justify-between border-t-2 border-slate-900 pt-3">
                  <dt className="font-display text-base font-bold text-slate-900">Net Income</dt>
                  <dd
                    className={`font-mono text-lg font-bold tabular-nums ${
                      pnl.netIncome >= 0 ? 'text-emerald-700' : 'text-red-700'
                    }`}
                  >
                    {formatSignedMoney(pnl.netIncome, currency)}
                  </dd>
                </div>
              </dl>

              {staffSummary.activeCount > 0 && (
                <div className="mt-4 border-t border-slate-100 pt-3 text-xs text-slate-500">
                  <div className="flex items-center justify-between">
                    <span>Est. Staff Payroll ({periodBounds.label})</span>
                    <span className="font-mono font-medium text-slate-700 tabular-nums">
                      {formatMoney(staffSummary.estimatedPeriodTotal, currency)}
                    </span>
                  </div>
                  <div className="mt-1 flex items-center justify-between">
                    <span>Salaries Recorded in Expenses</span>
                    <span className="font-mono text-slate-700 tabular-nums">
                      {formatMoney(pnl.staffSalaryExpenses, currency)}
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* Expense Breakdown by Category */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-7">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h2 className="font-display text-sm font-semibold text-slate-900">
                  Expenses by Category
                </h2>
                <span className="font-mono text-xs font-semibold text-slate-700 tabular-nums">
                  Total: {formatMoney(pnl.totalExpenses, currency)}
                </span>
              </div>

              {pnl.categoryBreakdown.length === 0 ? (
                <div className="py-10 text-center">
                  <Wallet className="mx-auto h-7 w-7 text-slate-300" />
                  <p className="mt-2 text-sm font-medium text-slate-700">
                    No expenses recorded for {periodBounds.label.toLowerCase()}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Use the quick buttons below to log shop rent, electricity, internet, or staff
                    salaries.
                  </p>
                  <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                    {['Rent of Shop', 'Electricity Bill', 'Internet', 'Salaries of Staff'].map(
                      (quickCat) => (
                        <button
                          key={quickCat}
                          type="button"
                          onClick={() => openAddExpenseModal({ category: quickCat })}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:border-slate-900 hover:bg-slate-900 hover:text-white transition-colors whitespace-nowrap"
                        >
                          <Plus className="h-3 w-3" />
                          <span>{quickCat}</span>
                        </button>
                      )
                    )}
                  </div>
                </div>
              ) : (
                <div className="mt-4 space-y-3.5">
                  {pnl.categoryBreakdown.map((item) => (
                    <div key={item.category}>
                      <div className="flex items-baseline justify-between gap-3 text-xs">
                        <div className="min-w-0 truncate font-medium text-slate-900">
                          {item.category}{' '}
                          <span className="font-normal text-slate-400">
                            · {item.count} {item.count === 1 ? 'entry' : 'entries'}
                          </span>
                        </div>
                        <div className="flex shrink-0 items-baseline gap-2.5 font-mono tabular-nums">
                          <span className="text-slate-500">{item.sharePct.toFixed(1)}%</span>
                          <span className="font-semibold text-slate-900">
                            {formatMoney(item.amount, currency)}
                          </span>
                        </div>
                      </div>
                      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full bg-slate-900"
                          style={{ width: `${Math.max(2, Math.min(100, item.sharePct))}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Quick Expense Shortcuts + Expense Register Table */}
          <div className="rounded-xl border border-slate-200 bg-white">
            <div className="flex flex-col gap-3 border-b border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-sm font-semibold text-slate-900">
                  Expense Log ({filteredExpenses.length})
                </h2>
                <span className="hidden text-slate-300 sm:inline">|</span>
                <div className="flex flex-wrap items-center gap-1.5">
                  {['Rent of Shop', 'Electricity Bill', 'Internet', 'Salaries of Staff'].map(
                    (preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => openAddExpenseModal({ category: preset })}
                        className="rounded-md border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-600 hover:border-slate-900 hover:text-slate-900 transition-colors whitespace-nowrap"
                      >
                        + {preset}
                      </button>
                    )
                  )}
                </div>
              </div>

              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={expenseSearch}
                    onChange={(e) => setExpenseSearch(e.target.value)}
                    placeholder="Search expenses..."
                    className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none sm:w-48"
                  />
                </div>
                <select
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 focus:border-slate-900 focus:outline-none"
                >
                  <option value="All">All Categories</option>
                  {allCategories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {loading ? (
              <div className="p-8 text-center text-xs text-slate-500">Loading financial data...</div>
            ) : filteredExpenses.length === 0 ? (
              <div className="px-6 py-12 text-center">
                <Receipt className="mx-auto h-7 w-7 text-slate-300" />
                <p className="mt-2 text-sm font-medium text-slate-800">
                  {periodExpenses.length === 0
                    ? `No expenses in ${periodBounds.label}`
                    : 'No expenses match your filter'}
                </p>
                <button
                  type="button"
                  onClick={() => openAddExpenseModal()}
                  className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add First Expense</span>
                </button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      <th className="px-4 py-2.5">Date</th>
                      <th className="px-4 py-2.5">Category</th>
                      <th className="px-4 py-2.5">Description</th>
                      <th className="px-4 py-2.5">Paid Via</th>
                      <th className="px-4 py-2.5 text-right">Amount</th>
                      <th className="px-4 py-2.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredExpenses.map((exp) => (
                      <tr key={exp.id} className="hover:bg-slate-50/60">
                        <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-slate-600 tabular-nums">
                          {formatReadableDate(exp.expenseDate)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-xs font-medium text-slate-900">
                          {exp.category}
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-medium text-slate-900">{exp.title}</p>
                          {(exp.staffName || exp.note) && (
                            <p className="mt-0.5 text-xs text-slate-500">
                              {[exp.staffName ? `Staff: ${exp.staffName}` : '', exp.note]
                                .filter(Boolean)
                                .join(' · ')}
                            </p>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-600">
                          {PAYMENT_METHOD_LABELS[exp.paymentMethod] ?? exp.paymentMethod}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right font-mono text-sm font-semibold text-slate-900 tabular-nums">
                          {formatMoney(exp.amount, currency)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditExpenseModal(exp)}
                              title="Edit expense"
                              className="rounded p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-900"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteExpense(exp)}
                              title="Delete expense"
                              className="rounded p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-700"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: DAILY OPENING & CLOSING BALANCE */}
      {activeTab === 'dailyCash' && (
        <div className="mt-5 space-y-6">
          {/* Active Day Opening & Closing Form + Live Reconciliation */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* Left: Opening & Closing Inputs */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-7">
              <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="font-display text-base font-semibold text-slate-900">
                    Cash Drawer Reconciliation
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Set the daily opening cash float and record the counted closing balance at end
                    of day.
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <input
                    type="date"
                    value={cashDate}
                    onChange={(e) => setCashDate(e.target.value || todayIso)}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono text-xs text-slate-900 focus:border-slate-900 focus:outline-none"
                  />
                  {cashDate !== todayIso && (
                    <button
                      type="button"
                      onClick={() => setCashDate(todayIso)}
                      className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900 whitespace-nowrap"
                    >
                      Today
                    </button>
                  )}
                </div>
              </div>

              {cashError && (
                <p className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  {cashError}
                </p>
              )}

              <div className="mt-4 space-y-4">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-xs font-medium text-slate-700">
                      Opening Balance ({currency})
                    </label>
                    {previousDayClosing && (
                      <button
                        type="button"
                        onClick={() => setOpeningInput(String(previousDayClosing.amount))}
                        className="text-xs font-medium text-slate-600 underline underline-offset-2 hover:text-slate-900"
                      >
                        Use {formatReadableDate(previousDayClosing.date)} closing (
                        {formatMoney(previousDayClosing.amount, currency)})
                      </button>
                    )}
                  </div>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    max="10000000"
                    value={openingInput}
                    onChange={(e) => setOpeningInput(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm font-semibold text-slate-900 tabular-nums focus:border-slate-900 focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="text-xs font-medium text-slate-700">
                      Extra Cash In ({currency})
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      max="10000000"
                      value={cashInInput}
                      onChange={(e) => setCashInInput(e.target.value)}
                      placeholder="0.00"
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 tabular-nums focus:border-slate-900 focus:outline-none"
                    />
                    <p className="mt-1 text-[11px] text-slate-400">
                      Drawer top-up or customer cash payment
                    </p>
                  </div>
                  <div>
                    <label className="text-xs font-medium text-slate-700">
                      Cash Out / Bank Deposit ({currency})
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      max="10000000"
                      value={cashOutInput}
                      onChange={(e) => setCashOutInput(e.target.value)}
                      placeholder="0.00"
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 tabular-nums focus:border-slate-900 focus:outline-none"
                    />
                    <p className="mt-1 text-[11px] text-slate-400">
                      Cash deposited to bank or owner withdrawal
                    </p>
                  </div>
                </div>

                <div className="border-t border-slate-100 pt-4">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-xs font-medium text-slate-700">
                      Actual Counted Closing Cash ({currency})
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        setActualClosingInput(
                          String(Math.max(0, selectedDayLiveFlow.expectedClosing))
                        )
                      }
                      className="text-xs font-medium text-slate-600 underline underline-offset-2 hover:text-slate-900"
                    >
                      Match expected ({formatMoney(selectedDayLiveFlow.expectedClosing, currency)})
                    </button>
                  </div>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    max="10000000"
                    value={actualClosingInput}
                    onChange={(e) => setActualClosingInput(e.target.value)}
                    placeholder="Enter physical cash counted at closing..."
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm font-semibold text-slate-900 tabular-nums focus:border-slate-900 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="text-xs font-medium text-slate-700">Closing Note (optional)</label>
                  <input
                    type="text"
                    value={cashNoteInput}
                    onChange={(e) => setCashNoteInput(e.target.value)}
                    maxLength={200}
                    placeholder="e.g. Verified by manager, deposited excess cash to bank..."
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4">
                  <button
                    type="button"
                    disabled={savingCashDay}
                    onClick={() => handleSaveCashDay('open')}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
                  >
                    {selectedDayRecord?.status === 'closed' ? (
                      <>
                        <RotateCcw className="h-3.5 w-3.5" />
                        <span>Reopen Day</span>
                      </>
                    ) : (
                      <>
                        <Unlock className="h-3.5 w-3.5" />
                        <span>
                          {selectedDayRecord ? 'Update Opening Balance' : 'Save Opening Balance'}
                        </span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    disabled={savingCashDay}
                    onClick={() => handleSaveCashDay('closed')}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
                  >
                    <Lock className="h-3.5 w-3.5" />
                    <span>
                      {savingCashDay
                        ? 'Saving...'
                        : selectedDayRecord?.status === 'closed'
                          ? 'Update Closing Balance'
                          : 'Close Day & Save'}
                    </span>
                  </button>
                </div>
              </div>
            </div>

            {/* Right: Live Cash Formula Summary */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-5">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h2 className="font-display text-sm font-semibold text-slate-900">
                  Live Cash Summary · {formatReadableDate(cashDate)}
                </h2>
                <span
                  className={`text-xs font-medium ${
                    selectedDayRecord?.status === 'closed'
                      ? 'text-emerald-700'
                      : selectedDayRecord?.status === 'open'
                        ? 'text-amber-700'
                        : 'text-slate-400'
                  }`}
                >
                  {selectedDayRecord?.status === 'closed'
                    ? 'Closed'
                    : selectedDayRecord?.status === 'open'
                      ? 'Open'
                      : 'Not saved yet'}
                </span>
              </div>

              <dl className="mt-4 space-y-2.5 text-sm">
                <div className="flex items-center justify-between">
                  <dt className="text-slate-600">Opening Balance</dt>
                  <dd className="font-mono font-medium text-slate-900 tabular-nums">
                    {formatMoney(selectedDayLiveFlow.openingVal, currency)}
                  </dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="text-slate-600">
                    + Cash Sales ({selectedDayLiveFlow.cashSaleCount})
                  </dt>
                  <dd className="font-mono font-medium text-emerald-700 tabular-nums">
                    +{formatMoney(selectedDayLiveFlow.cashSales, currency)}
                  </dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="text-slate-600">+ Extra Cash In</dt>
                  <dd className="font-mono text-slate-800 tabular-nums">
                    +{formatMoney(selectedDayLiveFlow.cashInVal, currency)}
                  </dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="text-slate-600">
                    − Cash Expenses ({selectedDayLiveFlow.cashExpenseCount})
                  </dt>
                  <dd className="font-mono text-amber-800 tabular-nums">
                    -{formatMoney(selectedDayLiveFlow.cashExpenses, currency)}
                  </dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="text-slate-600">− Cash Out / Bank Deposit</dt>
                  <dd className="font-mono text-amber-800 tabular-nums">
                    -{formatMoney(selectedDayLiveFlow.cashOutVal, currency)}
                  </dd>
                </div>

                <div className="flex items-baseline justify-between border-t-2 border-slate-900 pt-3">
                  <dt className="font-display text-sm font-bold text-slate-900">
                    Expected Closing Cash
                  </dt>
                  <dd className="font-mono text-lg font-bold text-slate-900 tabular-nums">
                    {formatSignedMoney(selectedDayLiveFlow.expectedClosing, currency)}
                  </dd>
                </div>

                {selectedDayLiveFlow.actualVal !== null && selectedDayLiveFlow.variance !== null && (
                  <div className="mt-3 space-y-2 rounded-lg border border-slate-200 bg-slate-50/80 p-3 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-600">Actual Counted Cash</span>
                      <span className="font-mono font-semibold text-slate-900 tabular-nums">
                        {formatMoney(selectedDayLiveFlow.actualVal, currency)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between border-t border-slate-200 pt-2">
                      <span className="font-medium text-slate-700">Over / Short Variance</span>
                      <span
                        className={`inline-flex items-center gap-1 font-mono font-semibold tabular-nums ${
                          selectedDayLiveFlow.variance === 0
                            ? 'text-emerald-700'
                            : selectedDayLiveFlow.variance > 0
                              ? 'text-emerald-700'
                              : 'text-red-700'
                        }`}
                      >
                        {selectedDayLiveFlow.variance === 0 ? (
                          <>
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            <span>Exact Match</span>
                          </>
                        ) : selectedDayLiveFlow.variance > 0 ? (
                          `+${formatMoney(selectedDayLiveFlow.variance, currency)} Over`
                        ) : (
                          `-${formatMoney(Math.abs(selectedDayLiveFlow.variance), currency)} Short`
                        )}
                      </span>
                    </div>
                  </div>
                )}
              </dl>

              <div className="mt-4 border-t border-slate-100 pt-3 text-xs text-slate-500">
                <div className="flex items-center justify-between">
                  <span>Non-Cash Sales on this day (Card / Mobile / Credit)</span>
                  <span className="font-mono font-medium text-slate-700 tabular-nums">
                    {formatMoney(selectedDayLiveFlow.nonCashSales, currency)}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Daily Opening & Closing History Table */}
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
              <div>
                <h2 className="font-display text-sm font-semibold text-slate-900">
                  Daily Opening &amp; Closing History ({periodDailyBalances.length})
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Filtered by {periodBounds.label} ({periodBounds.rangeText}). Click any day to load
                  or edit its reconciliation.
                </p>
              </div>
            </div>

            {periodDailyBalances.length === 0 ? (
              <div className="px-6 py-12 text-center">
                <Banknote className="mx-auto h-7 w-7 text-slate-300" />
                <p className="mt-2 text-sm font-medium text-slate-800">
                  No daily cash balances recorded for {periodBounds.label.toLowerCase()}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Save today&apos;s opening balance above to begin daily till tracking.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      <th className="px-4 py-2.5">Date</th>
                      <th className="px-4 py-2.5">Status</th>
                      <th className="px-4 py-2.5 text-right">Opening</th>
                      <th className="px-4 py-2.5 text-right">Cash Sales</th>
                      <th className="px-4 py-2.5 text-right">Cash Exp.</th>
                      <th className="px-4 py-2.5 text-right">Expected</th>
                      <th className="px-4 py-2.5 text-right">Actual Closing</th>
                      <th className="px-4 py-2.5 text-right">Variance</th>
                      <th className="px-4 py-2.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {periodDailyBalances.map((bal) => {
                      const isSelected = bal.balanceDate === cashDate;
                      return (
                        <tr
                          key={bal.id}
                          onClick={() => setCashDate(bal.balanceDate)}
                          className={`cursor-pointer transition-colors ${
                            isSelected ? 'bg-slate-50' : 'hover:bg-slate-50/70'
                          }`}
                        >
                          <td className="whitespace-nowrap px-4 py-3 font-mono text-xs font-medium text-slate-900 tabular-nums">
                            {formatReadableDate(bal.balanceDate)}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-xs font-medium">
                            <span
                              className={
                                bal.status === 'closed' ? 'text-emerald-700' : 'text-amber-700'
                              }
                            >
                              {bal.status === 'closed' ? 'Closed' : 'Open'}
                            </span>
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-right font-mono text-xs text-slate-800 tabular-nums">
                            {formatMoney(bal.openingBalance, currency)}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-right font-mono text-xs text-emerald-700 tabular-nums">
                            +{formatMoney(bal.cashSales, currency)}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-right font-mono text-xs text-amber-800 tabular-nums">
                            -{formatMoney(bal.cashExpenses, currency)}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-right font-mono text-xs font-medium text-slate-900 tabular-nums">
                            {formatSignedMoney(bal.expectedClosing, currency)}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-right font-mono text-xs font-semibold text-slate-900 tabular-nums">
                            {typeof bal.actualClosing === 'number'
                              ? formatMoney(bal.actualClosing, currency)
                              : '—'}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-right font-mono text-xs font-medium tabular-nums">
                            {typeof bal.variance === 'number' ? (
                              <span
                                className={
                                  bal.variance === 0
                                    ? 'text-emerald-700'
                                    : bal.variance > 0
                                      ? 'text-emerald-700'
                                      : 'text-red-700'
                                }
                              >
                                {bal.variance === 0
                                  ? '0.00'
                                  : bal.variance > 0
                                    ? `+${formatMoney(bal.variance, currency)}`
                                    : `-${formatMoney(Math.abs(bal.variance), currency)}`}
                              </span>
                            ) : (
                              <span className="text-slate-400">—</span>
                            )}
                          </td>
                          <td
                            className="whitespace-nowrap px-4 py-3 text-right"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => setCashDate(bal.balanceDate)}
                                title="Edit day"
                                className="rounded p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-900"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteCashDay(bal)}
                                title="Delete record"
                                className="rounded p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-700"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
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
      )}

      {/* TAB 3: STAFF & SALARIES */}
      {activeTab === 'staff' && (
        <div className="mt-5 space-y-5">
          {/* Staff Payroll Summary Strip */}
          <div className="grid grid-cols-1 divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white sm:grid-cols-3 sm:divide-x sm:divide-y-0">
            <div className="p-4">
              <p className="text-xs font-medium text-slate-500">Active Staff</p>
              <p className="mt-1 font-mono text-xl font-bold text-slate-900 tabular-nums">
                {staffSummary.activeCount}{' '}
                <span className="font-sans text-xs font-normal text-slate-500">
                  of {staffMembers.length} total ({staffSummary.commissionStaffCount} commission)
                </span>
              </p>
            </div>
            <div className="p-4">
              <p className="text-xs font-medium text-slate-500">
                Estimated Payroll ({periodBounds.label})
              </p>
              <p className="mt-1 font-mono text-xl font-bold text-slate-900 tabular-nums">
                {formatMoney(staffSummary.estimatedPeriodTotal, currency)}
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                Includes daily, weekly, monthly &amp; live % on sales
              </p>
            </div>
            <div className="p-4">
              <p className="text-xs font-medium text-slate-500">
                Salaries Paid ({periodBounds.label})
              </p>
              <p className="mt-1 font-mono text-xl font-bold text-emerald-700 tabular-nums">
                {formatMoney(pnl.staffSalaryExpenses, currency)}
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                Deducted from Net Income via Expenses
              </p>
            </div>
          </div>

          {/* Staff Table */}
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
              <div>
                <h2 className="font-display text-sm font-semibold text-slate-900">
                  Shop Staff &amp; Salary Roster
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Track daily, weekly, monthly, or sales-commission pay. Click Record Salary to log
                  a payout directly into expenses.
                </p>
              </div>
              <button
                type="button"
                onClick={openAddStaffModal}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                <UserPlus className="h-3.5 w-3.5" />
                <span>Add Staff Member</span>
              </button>
            </div>

            {staffMembers.length === 0 ? (
              <div className="px-6 py-14 text-center">
                <Users className="mx-auto h-8 w-8 text-slate-300" />
                <h3 className="mt-3 text-sm font-semibold text-slate-900">
                  No staff members added yet
                </h3>
                <p className="mx-auto mt-1 max-w-md text-xs text-slate-500">
                  Add your sales associates, cashiers, or tailors with daily, weekly, monthly, or
                  percentage-on-sale salaries.
                </p>
                <button
                  type="button"
                  onClick={openAddStaffModal}
                  className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  <span>Add First Staff Member</span>
                </button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      <th className="px-4 py-2.5">Staff Member</th>
                      <th className="px-4 py-2.5">Pay Type</th>
                      <th className="px-4 py-2.5">Salary / Rate</th>
                      <th className="px-4 py-2.5 text-right">Est. ({periodBounds.label})</th>
                      <th className="px-4 py-2.5 text-right">Paid ({periodBounds.label})</th>
                      <th className="px-4 py-2.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {staffMembers.map((staff) => {
                      const est = estimateStaffPayForPeriod(
                        staff,
                        period,
                        pnl.netSalesExTax,
                        periodBounds.daysInPeriod,
                        periodBounds.monthsInPeriod
                      );
                      const paid = pnl.paidByStaffId.get(staff.id) ?? 0;
                      const isInactive = staff.status === 'inactive';

                      return (
                        <tr
                          key={staff.id}
                          className={isInactive ? 'bg-slate-50/60 opacity-65' : 'hover:bg-slate-50/60'}
                        >
                          <td className="px-4 py-3">
                            <div className="flex items-baseline gap-2">
                              <span className="font-medium text-slate-900">{staff.name}</span>
                              <span
                                className={`text-[11px] font-medium ${
                                  isInactive ? 'text-slate-400' : 'text-emerald-700'
                                }`}
                              >
                                · {isInactive ? 'Inactive' : 'Active'}
                              </span>
                            </div>
                            <p className="mt-0.5 text-xs text-slate-500">
                              {[staff.role, staff.phone].filter(Boolean).join(' · ')}
                            </p>
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-xs font-medium text-slate-700">
                            {PAY_TYPE_LABELS[staff.payType]}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 font-mono text-xs font-semibold text-slate-900 tabular-nums">
                            {formatStaffRate(staff)}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-right">
                            <p className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
                              {formatMoney(est.amount, currency)}
                            </p>
                            <p className="text-[11px] text-slate-500">{est.basisNote}</p>
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-right font-mono text-sm text-emerald-700 tabular-nums">
                            {formatMoney(paid, currency)}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleRecordSalaryForStaff(staff)}
                                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 hover:border-slate-900 hover:bg-slate-900 hover:text-white transition-colors whitespace-nowrap"
                              >
                                <Banknote className="h-3.5 w-3.5" />
                                <span>Record Salary</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => openEditStaffModal(staff)}
                                title="Edit staff"
                                className="rounded p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-900"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleToggleStaffStatus(staff)}
                                title={isInactive ? 'Mark active' : 'Mark inactive'}
                                className="rounded p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-900"
                              >
                                {isInactive ? (
                                  <UserCheck className="h-3.5 w-3.5" />
                                ) : (
                                  <UserMinus className="h-3.5 w-3.5" />
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteStaff(staff)}
                                title="Delete staff member"
                                className="rounded p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-700"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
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
      )}

      {/* ADD / EDIT EXPENSE MODAL */}
      {expenseModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <h2 className="font-display text-base font-semibold text-slate-900">
                {editingExpense ? 'Edit Expense' : 'Record Shop Expense'}
              </h2>
              <button
                type="button"
                onClick={() => setExpenseModalOpen(false)}
                className="rounded p-1 text-slate-400 hover:text-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveExpense} className="space-y-4 p-5">
              {expenseFormError && (
                <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  {expenseFormError}
                </p>
              )}

              <div>
                <div className="flex items-center justify-between">
                  <label className="text-xs font-medium text-slate-700">Expense Category</label>
                  <button
                    type="button"
                    onClick={() => setShowInlineNewCat((v) => !v)}
                    className="text-xs font-medium text-slate-600 underline underline-offset-2 hover:text-slate-900"
                  >
                    {showInlineNewCat ? 'Choose existing' : '+ Add new category'}
                  </button>
                </div>

                {showInlineNewCat ? (
                  <input
                    type="text"
                    value={inlineNewCat}
                    onChange={(e) => setInlineNewCat(e.target.value)}
                    maxLength={60}
                    placeholder="Enter new category name (e.g. Tailoring)"
                    required
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                  />
                ) : (
                  <select
                    value={expCategory}
                    onChange={(e) => setExpCategory(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                  >
                    {allCategories.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              {!editingExpense &&
                (expCategory === 'Salaries of Staff' || expStaffId) &&
                staffMembers.length > 0 && (
                  <div>
                    <label className="text-xs font-medium text-slate-700">
                      Link to Staff Member (optional)
                    </label>
                    <select
                      value={expStaffId}
                      onChange={(e) => {
                        const id = e.target.value;
                        setExpStaffId(id);
                        const found = staffMembers.find((s) => s.id === id);
                        if (found && !expTitle.trim()) {
                          setExpTitle(`${found.name} — Salary`);
                        }
                      }}
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                    >
                      <option value="">General Staff Payroll</option>
                      {staffMembers.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name} ({formatStaffRate(s)})
                        </option>
                      ))}
                    </select>
                  </div>
                )}

              <div>
                <label className="text-xs font-medium text-slate-700">Description</label>
                <input
                  type="text"
                  value={expTitle}
                  onChange={(e) => setExpTitle(e.target.value)}
                  maxLength={120}
                  placeholder="e.g. November Shop Rent or Electricity Bill"
                  required
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium text-slate-700">
                    Amount ({currency})
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    max="10000000"
                    value={expAmount}
                    onChange={(e) => setExpAmount(e.target.value)}
                    placeholder="0.00"
                    required
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 tabular-nums focus:border-slate-900 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-700">Date</label>
                  <input
                    type="date"
                    value={expDate}
                    onChange={(e) => setExpDate(e.target.value)}
                    required
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-medium text-slate-700">Payment Method</label>
                <div className="mt-1.5 grid grid-cols-4 gap-1.5">
                  {(['cash', 'bank', 'card', 'mobile'] as ExpensePaymentMethod[]).map((method) => (
                    <button
                      key={method}
                      type="button"
                      onClick={() => setExpMethod(method)}
                      className={`rounded-lg border py-2 text-xs font-medium transition-colors ${
                        expMethod === method
                          ? 'border-slate-900 bg-slate-900 text-white'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {method === 'bank'
                        ? 'Bank'
                        : method.charAt(0).toUpperCase() + method.slice(1)}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="text-xs font-medium text-slate-700">Note (optional)</label>
                <input
                  type="text"
                  value={expNote}
                  onChange={(e) => setExpNote(e.target.value)}
                  maxLength={200}
                  placeholder="Receipt #, landlord name, meter reading..."
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => setExpenseModalOpen(false)}
                  className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingExpense}
                  className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
                >
                  {savingExpense
                    ? 'Saving...'
                    : editingExpense
                      ? 'Save Changes'
                      : 'Record Expense'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ADD / EDIT STAFF MODAL */}
      {staffModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <h2 className="font-display text-base font-semibold text-slate-900">
                {editingStaff ? 'Edit Staff Member' : 'Add Staff Member'}
              </h2>
              <button
                type="button"
                onClick={() => setStaffModalOpen(false)}
                className="rounded p-1 text-slate-400 hover:text-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveStaff} className="space-y-4 p-5">
              {staffFormError && (
                <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  {staffFormError}
                </p>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="text-xs font-medium text-slate-700">Full Name</label>
                  <input
                    type="text"
                    value={staffName}
                    onChange={(e) => setStaffName(e.target.value)}
                    maxLength={80}
                    placeholder="e.g. Ayesha Khan"
                    required
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-700">Role</label>
                  <input
                    type="text"
                    value={staffRole}
                    onChange={(e) => setStaffRole(e.target.value)}
                    maxLength={60}
                    placeholder="e.g. Sales Associate, Tailor"
                    required
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-medium text-slate-700">Salary Basis</label>
                <div className="mt-1.5 grid grid-cols-4 gap-1.5">
                  {(['daily', 'weekly', 'monthly', 'percentage'] as StaffPayType[]).map((type) => (
                    <button
                      key={type}
                      type="button"
                      onClick={() => setStaffPayType(type)}
                      className={`rounded-lg border py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                        staffPayType === type
                          ? 'border-slate-900 bg-slate-900 text-white'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {type === 'percentage'
                        ? '% Sale'
                        : type.charAt(0).toUpperCase() + type.slice(1)}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium text-slate-700">
                    {staffPayType === 'percentage'
                      ? 'Commission (% of Net Sales)'
                      : `Salary Rate (${currency})`}
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    max={staffPayType === 'percentage' ? '100' : '10000000'}
                    value={staffPayRate}
                    onChange={(e) => setStaffPayRate(e.target.value)}
                    placeholder={staffPayType === 'percentage' ? 'e.g. 5' : '0.00'}
                    required
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 tabular-nums focus:border-slate-900 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-700">Phone (optional)</label>
                  <input
                    type="text"
                    value={staffPhone}
                    onChange={(e) => setStaffPhone(e.target.value)}
                    maxLength={32}
                    placeholder="Phone number"
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-medium text-slate-700">Notes (optional)</label>
                <input
                  type="text"
                  value={staffNotes}
                  onChange={(e) => setStaffNotes(e.target.value)}
                  maxLength={200}
                  placeholder="Shift timings, payout day, bonus notes..."
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => setStaffModalOpen(false)}
                  className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingStaff}
                  className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
                >
                  {savingStaff
                    ? 'Saving...'
                    : editingStaff
                      ? 'Save Changes'
                      : 'Add Staff Member'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
