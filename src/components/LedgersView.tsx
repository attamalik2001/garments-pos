import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  BookOpen,
  Download,
  Pencil,
  Phone,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  LedgerEntry,
  LedgerEntryType,
  LedgerParty,
  LedgerPaymentMethod,
  PartyType,
  StoreSettings,
} from '../types';
import {
  addLedgerEntry,
  createLedgerParty,
  deleteLedgerEntry,
  deleteLedgerParty,
  subscribeLedgerEntries,
  updateLedgerPartyProfile,
} from '../lib/posService';
import { formatMoney } from '../lib/validation';

interface LedgersViewProps {
  ownerId: string;
  parties: LedgerParty[];
  loadingParties: boolean;
  settings: StoreSettings;
  canManageParties?: boolean;
  onNotify: (msg: string) => void;
  onFatalError: (err: Error) => void;
}

function getTodayIso(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;
}

function formatSignedMoney(amount: number, currency: StoreSettings['currency']): string {
  if (amount < 0) return `-${formatMoney(Math.abs(amount), currency)}`;
  return formatMoney(amount, currency);
}

export function LedgersView({
  ownerId,
  parties,
  loadingParties,
  settings,
  canManageParties = true,
  onNotify,
  onFatalError,
}: LedgersViewProps) {
  const [activeTab, setActiveTab] = useState<PartyType>('customer');
  const [search, setSearch] = useState('');
  const [unsettledOnly, setUnsettledOnly] = useState(false);
  const [selectedPartyId, setSelectedPartyId] = useState<string | null>(null);

  // Selected party entries synced in real time
  const [entries, setEntries] = useState<LedgerEntry[]>([]);
  const [loadingEntries, setLoadingEntries] = useState(false);

  // Add / Edit Party modal
  const [partyModalOpen, setPartyModalOpen] = useState(false);
  const [editingParty, setEditingParty] = useState<LedgerParty | null>(null);
  const [partyName, setPartyName] = useState('');
  const [partyPhone, setPartyPhone] = useState('');
  const [partyAddress, setPartyAddress] = useState('');
  const [partyNotes, setPartyNotes] = useState('');
  const [openingBalance, setOpeningBalance] = useState('');
  const [savingParty, setSavingParty] = useState(false);

  // Inline Add Ledger Entry form
  const [entryFormType, setEntryFormType] = useState<LedgerEntryType | null>(null);
  const [entryAmount, setEntryAmount] = useState('');
  const [entryMethod, setEntryMethod] = useState<LedgerPaymentMethod>('cash');
  const [entryDate, setEntryDate] = useState(getTodayIso());
  const [entryRef, setEntryRef] = useState('');
  const [entryNote, setEntryNote] = useState('');
  const [savingEntry, setSavingEntry] = useState(false);

  // Confirmations
  const [confirmDeleteParty, setConfirmDeleteParty] = useState(false);
  const [deletingParty, setDeletingParty] = useState(false);
  const [deletingEntryId, setDeletingEntryId] = useState<string | null>(null);

  const currency = settings.currency;

  const customers = useMemo(() => parties.filter((p) => p.type === 'customer'), [parties]);
  const suppliers = useMemo(() => parties.filter((p) => p.type === 'supplier'), [parties]);

  const summary = useMemo(() => {
    const receivables = customers.reduce((sum, c) => sum + Math.max(0, c.balance), 0);
    const payables = suppliers.reduce((sum, s) => sum + Math.max(0, s.balance), 0);
    const activeCustomersWithDue = customers.filter((c) => c.balance > 0).length;
    const activeSuppliersWithDue = suppliers.filter((s) => s.balance > 0).length;
    return {
      receivables,
      payables,
      netPosition: receivables - payables,
      activeCustomersWithDue,
      activeSuppliersWithDue,
    };
  }, [customers, suppliers]);

  const visibleParties = useMemo(() => {
    const list = activeTab === 'customer' ? customers : suppliers;
    const q = search.trim().toLowerCase();
    return list.filter((p) => {
      if (unsettledOnly && Math.abs(p.balance) < 0.01) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.phone.toLowerCase().includes(q) ||
        p.address.toLowerCase().includes(q)
      );
    });
  }, [activeTab, customers, suppliers, search, unsettledOnly]);

  const selectedParty = useMemo(
    () => parties.find((p) => p.id === selectedPartyId && p.type === activeTab) ?? null,
    [parties, selectedPartyId, activeTab]
  );

  // Auto-select first party in active tab if current selection is absent
  useEffect(() => {
    if (selectedParty) return;
    const list = activeTab === 'customer' ? customers : suppliers;
    if (list.length > 0) {
      setSelectedPartyId(list[0].id);
    } else {
      setSelectedPartyId(null);
    }
  }, [activeTab, customers, suppliers, selectedParty]);

  const onFatalErrorRef = useRef(onFatalError);
  useEffect(() => {
    onFatalErrorRef.current = onFatalError;
  }, [onFatalError]);

  // Subscribe to entries for selected party
  useEffect(() => {
    if (!selectedParty) {
      setEntries([]);
      setLoadingEntries(false);
      return;
    }
    setLoadingEntries(true);
    setEntryFormType(null);
    setConfirmDeleteParty(false);

    const unsub = subscribeLedgerEntries(
      ownerId,
      selectedParty.id,
      (list) => {
        setEntries(list);
        setLoadingEntries(false);
      },
      (err) => onFatalErrorRef.current(err)
    );
    return () => unsub();
  }, [ownerId, selectedParty?.id]);

  const openAddPartyModal = (type: PartyType) => {
    setActiveTab(type);
    setEditingParty(null);
    setPartyName('');
    setPartyPhone('');
    setPartyAddress('');
    setPartyNotes('');
    setOpeningBalance('');
    setPartyModalOpen(true);
  };

  const openEditPartyModal = (party: LedgerParty) => {
    setEditingParty(party);
    setPartyName(party.name);
    setPartyPhone(party.phone);
    setPartyAddress(party.address);
    setPartyNotes(party.notes);
    setOpeningBalance('');
    setPartyModalOpen(true);
  };

  const handleSaveParty = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!partyName.trim() || savingParty) return;
    setSavingParty(true);
    try {
      if (editingParty) {
        await updateLedgerPartyProfile(editingParty.id, {
          name: partyName,
          phone: partyPhone,
          address: partyAddress,
          notes: partyNotes,
        });
        onNotify(`Updated ${editingParty.type} "${partyName.trim()}".`);
      } else {
        const newId = await createLedgerParty(ownerId, {
          type: activeTab,
          name: partyName,
          phone: partyPhone,
          address: partyAddress,
          notes: partyNotes,
          openingBalance: parseFloat(openingBalance) || 0,
        });
        setSelectedPartyId(newId);
        onNotify(
          `Added ${activeTab === 'customer' ? 'customer' : 'supplier'} "${partyName.trim()}".`
        );
      }
      setPartyModalOpen(false);
    } finally {
      setSavingParty(false);
    }
  };

  const openEntryForm = (type: LedgerEntryType) => {
    setEntryFormType(type);
    setEntryAmount('');
    setEntryMethod(type === 'charge' ? 'credit' : 'cash');
    setEntryDate(getTodayIso());
    setEntryRef('');
    setEntryNote('');
  };

  const handleSaveEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedParty || !entryFormType || savingEntry) return;
    const amt = parseFloat(entryAmount);
    if (!Number.isFinite(amt) || amt <= 0) return;
    setSavingEntry(true);
    try {
      await addLedgerEntry(ownerId, selectedParty, {
        entryType: entryFormType,
        amount: amt,
        paymentMethod: entryMethod,
        reference: entryRef,
        note: entryNote,
        entryDate,
      });
      setEntryFormType(null);
      setEntryAmount('');
      setEntryRef('');
      setEntryNote('');
      onNotify(
        entryFormType === 'charge'
          ? selectedParty.type === 'customer'
            ? 'Recorded credit sale on customer ledger.'
            : 'Recorded supplier purchase bill.'
          : selectedParty.type === 'customer'
          ? 'Recorded customer payment received.'
          : 'Recorded supplier payment made.'
      );
    } finally {
      setSavingEntry(false);
    }
  };

  const handleDeleteEntry = async (entry: LedgerEntry) => {
    if (!selectedParty || deletingEntryId) return;
    setDeletingEntryId(entry.id);
    try {
      await deleteLedgerEntry(selectedParty, entry);
      onNotify('Entry reversed and balance updated.');
    } finally {
      setDeletingEntryId(null);
    }
  };

  const handleDeleteParty = async () => {
    if (!selectedParty || deletingParty) return;
    setDeletingParty(true);
    try {
      const removedName = selectedParty.name;
      await deleteLedgerParty(ownerId, selectedParty.id);
      setConfirmDeleteParty(false);
      setSelectedPartyId(null);
      onNotify(`Removed "${removedName}" ledger.`);
    } finally {
      setDeletingParty(false);
    }
  };

  const handleExportStatementCsv = () => {
    if (!selectedParty) return;
    const isCustomer = selectedParty.type === 'customer';
    const headers = [
      'Date',
      'Type',
      'Reference',
      'Method',
      'Notes',
      isCustomer ? 'Credit Sale (+)' : 'Purchase Bill (+)',
      isCustomer ? 'Payment Received (-)' : 'Payment Paid (-)',
      'Balance After',
    ];
    const rows = entries.map((e) => [
      e.entryDate,
      e.entryType === 'charge'
        ? isCustomer
          ? 'Credit Sale'
          : 'Purchase Bill'
        : isCustomer
        ? 'Payment Received'
        : 'Payment Made',
      `"${e.reference.replace(/"/g, '""')}"`,
      e.paymentMethod,
      `"${e.note.replace(/"/g, '""')}"`,
      e.entryType === 'charge' ? e.amount.toFixed(2) : '',
      e.entryType === 'payment' ? e.amount.toFixed(2) : '',
      e.balanceAfter.toFixed(2),
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const safeName = selectedParty.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    a.href = url;
    a.download = `ledger-${safeName}-${getTodayIso()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const isCustomerTab = activeTab === 'customer';

  return (
    <div className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 sm:px-6 space-y-6">
      {/* Unboxed Accounting Summary Strip */}
      <div className="grid grid-cols-2 divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white sm:grid-cols-4 sm:divide-x sm:divide-y-0">
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Customer Receivables</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold text-emerald-700 tabular-nums">
            {formatMoney(summary.receivables, currency)}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {summary.activeCustomersWithDue} with balance due
          </p>
        </div>

        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Supplier Payables</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold text-amber-700 tabular-nums">
            {formatMoney(summary.payables, currency)}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {summary.activeSuppliersWithDue} to pay
          </p>
        </div>

        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Net Ledger Position</p>
          <p
            className={`mt-1.5 font-mono text-2xl font-semibold tabular-nums ${
              summary.netPosition < 0 ? 'text-red-700' : 'text-slate-900'
            }`}
          >
            {formatSignedMoney(summary.netPosition, currency)}
          </p>
          <p className="mt-1 text-xs text-slate-500">Receivables minus payables</p>
        </div>

        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Active Accounts</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {parties.length}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {customers.length} customers · {suppliers.length} suppliers
          </p>
        </div>
      </div>

      {/* Master-Detail Ledger Workspace */}
      <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
        {/* Left Accounts List */}
        <aside className="w-full shrink-0 rounded-xl border border-slate-200 bg-white lg:w-[370px] xl:w-[390px]">
          <div className="border-b border-slate-200 p-4 space-y-3">
            {/* Customers / Suppliers Switcher */}
            <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setActiveTab('customer')}
                className={`rounded-md py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                  isCustomerTab
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Customers ({customers.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('supplier')}
                className={`rounded-md py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                  !isCustomerTab
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Suppliers ({suppliers.length})
              </button>
            </div>

            {/* Search & Add */}
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={`Search ${isCustomerTab ? 'customers' : 'suppliers'}...`}
                  className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-8 pr-7 text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch('')}
                    aria-label="Clear search"
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={() => openAddPartyModal(activeTab)}
                className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-2 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add</span>
              </button>
            </div>

            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>{visibleParties.length} account(s)</span>
              <label className="inline-flex cursor-pointer items-center gap-1.5 select-none">
                <input
                  type="checkbox"
                  checked={unsettledOnly}
                  onChange={(e) => setUnsettledOnly(e.target.checked)}
                  className="rounded border-slate-300 text-slate-900 focus:ring-0"
                />
                <span>With balance only</span>
              </label>
            </div>
          </div>

          <div className="max-h-[540px] divide-y divide-slate-100 overflow-y-auto">
            {loadingParties ? (
              <div className="space-y-3 p-4">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} className="h-12 animate-pulse rounded-lg bg-slate-100" />
                ))}
              </div>
            ) : visibleParties.length === 0 ? (
              <div className="px-5 py-12 text-center">
                <p className="text-sm font-medium text-slate-700">
                  No {isCustomerTab ? 'customers' : 'suppliers'} found
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {search || unsettledOnly
                    ? 'Try clearing your filter.'
                    : isCustomerTab
                    ? 'Add regular or credit customers to track receivables.'
                    : 'Add fabric mills and garment vendors to track payables.'}
                </p>
                {!search && !unsettledOnly && (
                  <button
                    type="button"
                    onClick={() => openAddPartyModal(activeTab)}
                    className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add First {isCustomerTab ? 'Customer' : 'Supplier'}
                  </button>
                )}
              </div>
            ) : (
              visibleParties.map((party) => {
                const isSelected = selectedParty?.id === party.id;
                const balStatus =
                  party.balance > 0
                    ? isCustomerTab
                      ? 'To receive'
                      : 'To pay'
                    : party.balance < 0
                    ? 'Advance'
                    : 'Settled';

                return (
                  <button
                    key={party.id}
                    type="button"
                    onClick={() => setSelectedPartyId(party.id)}
                    className={`flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors ${
                      isSelected ? 'bg-slate-100/90' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-900">{party.name}</p>
                      <p className="mt-0.5 truncate text-xs text-slate-500">
                        {party.phone || party.address || `${party.entryCount} entries`}
                      </p>
                    </div>
                    <div className="text-right shrink-0 tabular-nums">
                      <p
                        className={`font-mono text-sm font-semibold ${
                          party.balance > 0
                            ? isCustomerTab
                              ? 'text-emerald-700'
                              : 'text-amber-700'
                            : party.balance < 0
                            ? 'text-slate-700'
                            : 'text-slate-400'
                        }`}
                      >
                        {formatSignedMoney(party.balance, currency)}
                      </p>
                      <p className="text-[11px] text-slate-500">{balStatus}</p>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* Right Account Statement Detail */}
        <section className="flex-1 min-w-0">
          {!selectedParty ? (
            <div className="rounded-xl border border-slate-200 bg-white px-6 py-20 text-center">
              <BookOpen className="mx-auto h-9 w-9 text-slate-400" />
              <h2 className="mt-4 text-base font-semibold text-slate-900">
                Select or create a {isCustomerTab ? 'customer' : 'supplier'} ledger
              </h2>
              <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-500">
                {isCustomerTab
                  ? 'Keep track of credit sales, cash payments received, and printable account statements for every customer.'
                  : 'Log wholesale garment purchase bills, track supplier payments, and see exact payable balances at a glance.'}
              </p>
              <button
                type="button"
                onClick={() => openAddPartyModal(activeTab)}
                className="mt-5 inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" />
                Add {isCustomerTab ? 'Customer' : 'Supplier'}
              </button>
            </div>
          ) : (
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              {/* Party Profile Header */}
              <div className="flex flex-col gap-4 border-b border-slate-200 p-5 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-slate-500">
                    {selectedParty.type === 'customer' ? 'Customer Account' : 'Supplier Account'}
                  </p>
                  <h2 className="mt-0.5 truncate font-display text-xl font-bold text-slate-900">
                    {selectedParty.name}
                  </h2>
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                    {selectedParty.phone && (
                      <span className="inline-flex items-center gap-1">
                        <Phone className="h-3 w-3" />
                        {selectedParty.phone}
                      </span>
                    )}
                    {selectedParty.address && <span>{selectedParty.address}</span>}
                    {selectedParty.notes && (
                      <span className="text-slate-600">· {selectedParty.notes}</span>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {confirmDeleteParty ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteParty(false)}
                        className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={deletingParty}
                        onClick={handleDeleteParty}
                        className="rounded-md bg-red-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-800 disabled:opacity-60"
                      >
                        {deletingParty ? 'Deleting...' : 'Confirm Delete'}
                      </button>
                    </div>
                  ) : (
                    <>
                      {entries.length > 0 && (
                        <button
                          type="button"
                          onClick={handleExportStatementCsv}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                        >
                          <Download className="h-3.5 w-3.5" />
                          Export CSV
                        </button>
                      )}
                      {canManageParties && (
                        <>
                          <button
                            type="button"
                            onClick={() => openEditPartyModal(selectedParty)}
                            aria-label="Edit account details"
                            className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteParty(true)}
                            aria-label="Delete account"
                            className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-400 hover:border-red-200 hover:bg-red-50 hover:text-red-700"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </>
                      )}
                    </>
                  )}
                </div>
              </div>

              {/* Account Totals Bar */}
              <div className="grid grid-cols-3 divide-x divide-slate-200 border-b border-slate-200 bg-slate-50/60">
                <div className="p-4">
                  <p className="text-xs text-slate-500">
                    {selectedParty.type === 'customer' ? 'Total Billed' : 'Total Purchased'}
                  </p>
                  <p className="mt-1 font-mono text-base font-semibold text-slate-900 tabular-nums">
                    {formatMoney(selectedParty.totalBilled, currency)}
                  </p>
                </div>
                <div className="p-4">
                  <p className="text-xs text-slate-500">
                    {selectedParty.type === 'customer' ? 'Total Received' : 'Total Paid'}
                  </p>
                  <p className="mt-1 font-mono text-base font-semibold text-slate-900 tabular-nums">
                    {formatMoney(selectedParty.totalPaid, currency)}
                  </p>
                </div>
                <div className="p-4">
                  <p className="text-xs text-slate-500">
                    {selectedParty.balance > 0
                      ? selectedParty.type === 'customer'
                        ? 'Balance Due (Receivable)'
                        : 'Balance Due (Payable)'
                      : selectedParty.balance < 0
                      ? 'Advance Balance'
                      : 'Current Balance'}
                  </p>
                  <p
                    className={`mt-1 font-mono text-base font-bold tabular-nums ${
                      selectedParty.balance > 0
                        ? selectedParty.type === 'customer'
                          ? 'text-emerald-700'
                          : 'text-amber-700'
                        : 'text-slate-900'
                    }`}
                  >
                    {formatSignedMoney(selectedParty.balance, currency)}
                  </p>
                </div>
              </div>

              {/* Quick Entry Action Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
                <span className="text-xs font-medium text-slate-600">
                  Account Statement ({entries.length}{' '}
                  {entries.length === 1 ? 'entry' : 'entries'})
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      entryFormType === 'charge'
                        ? setEntryFormType(null)
                        : openEntryForm('charge')
                    }
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                      entryFormType === 'charge'
                        ? 'border-slate-900 bg-slate-900 text-white'
                        : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
                    }`}
                  >
                    <ArrowUpRight className="h-3.5 w-3.5" />
                    <span>
                      {selectedParty.type === 'customer' ? 'Record Credit Sale' : 'Record Purchase Bill'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      entryFormType === 'payment'
                        ? setEntryFormType(null)
                        : openEntryForm('payment')
                    }
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                      entryFormType === 'payment'
                        ? 'bg-emerald-800 text-white'
                        : 'bg-slate-900 text-white hover:bg-slate-800'
                    }`}
                  >
                    <ArrowDownLeft className="h-3.5 w-3.5" />
                    <span>
                      {selectedParty.type === 'customer' ? 'Receive Payment' : 'Record Payment Paid'}
                    </span>
                  </button>
                </div>
              </div>

              {/* Inline New Entry Form */}
              {entryFormType && (
                <form
                  onSubmit={handleSaveEntry}
                  className="border-b border-slate-200 bg-slate-50 p-5 space-y-4"
                >
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-slate-900">
                      {entryFormType === 'charge'
                        ? selectedParty.type === 'customer'
                          ? `New Credit Sale — ${selectedParty.name}`
                          : `New Purchase Bill — ${selectedParty.name}`
                        : selectedParty.type === 'customer'
                        ? `Receive Payment from ${selectedParty.name}`
                        : `Record Payment to ${selectedParty.name}`}
                    </h3>
                    <button
                      type="button"
                      onClick={() => setEntryFormType(null)}
                      className="text-xs text-slate-500 hover:text-slate-900"
                    >
                      Cancel
                    </button>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    <div>
                      <label className="block text-xs font-medium text-slate-700">
                        Amount ({currency})
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0.01"
                        max="10000000"
                        required
                        autoFocus
                        value={entryAmount}
                        onChange={(e) => setEntryAmount(e.target.value)}
                        placeholder="0.00"
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 tabular-nums focus:border-slate-900 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700">Date</label>
                      <input
                        type="date"
                        required
                        value={entryDate}
                        onChange={(e) => setEntryDate(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-slate-900 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700">Method</label>
                      <select
                        value={entryMethod}
                        onChange={(e) => setEntryMethod(e.target.value as LedgerPaymentMethod)}
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-slate-900 focus:outline-none"
                      >
                        <option value="cash">Cash</option>
                        <option value="bank">Bank Transfer</option>
                        <option value="mobile">Mobile Wallet</option>
                        <option value="card">Card</option>
                        <option value="credit">On Account / Credit</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700">
                        Invoice / Ref #
                      </label>
                      <input
                        type="text"
                        maxLength={40}
                        value={entryRef}
                        onChange={(e) => setEntryRef(e.target.value)}
                        placeholder="INV-204"
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-slate-900 focus:outline-none"
                      />
                    </div>

                    <div className="sm:col-span-2 lg:col-span-4">
                      <label className="block text-xs font-medium text-slate-700">
                        Notes / Description
                      </label>
                      <div className="mt-1 flex flex-col gap-2 sm:flex-row">
                        <input
                          type="text"
                          maxLength={200}
                          value={entryNote}
                          onChange={(e) => setEntryNote(e.target.value)}
                          placeholder={
                            entryFormType === 'charge'
                              ? selectedParty.type === 'customer'
                                ? 'e.g., 2x Linen Dresses, paid later'
                                : 'e.g., 50x Cotton Oxford Shirts batch delivery'
                              : 'e.g., Partial cash settlement'
                          }
                          className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
                        />
                        <button
                          type="submit"
                          disabled={savingEntry}
                          className="rounded-lg bg-slate-900 px-5 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap shrink-0"
                        >
                          {savingEntry ? 'Saving...' : 'Save Entry'}
                        </button>
                      </div>
                    </div>
                  </div>
                </form>
              )}

              {/* Ledger Statement Table */}
              {loadingEntries ? (
                <div className="space-y-3 p-5">
                  {Array.from({ length: 3 }).map((_, i) => (
                    <div key={i} className="h-10 animate-pulse rounded bg-slate-100" />
                  ))}
                </div>
              ) : entries.length === 0 ? (
                <div className="px-6 py-14 text-center text-sm text-slate-500">
                  No ledger entries recorded for {selectedParty.name} yet.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                        <th className="py-2.5 pl-5 pr-3">Date</th>
                        <th className="px-3 py-2.5">Particulars</th>
                        <th className="px-3 py-2.5">Method</th>
                        <th className="px-3 py-2.5 text-right">
                          {selectedParty.type === 'customer' ? 'Credit Sale (+)' : 'Purchase (+)'}
                        </th>
                        <th className="px-3 py-2.5 text-right">
                          {selectedParty.type === 'customer' ? 'Received (-)' : 'Paid (-)'}
                        </th>
                        <th className="px-3 py-2.5 text-right">Balance</th>
                        <th className="py-2.5 pl-2 pr-4 text-right" aria-label="Actions" />
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-sm">
                      {entries.map((entry) => {
                        const isCharge = entry.entryType === 'charge';
                        const typeLabel = isCharge
                          ? selectedParty.type === 'customer'
                            ? 'Credit Sale'
                            : 'Purchase Bill'
                          : selectedParty.type === 'customer'
                          ? 'Payment Received'
                          : 'Payment Paid';

                        return (
                          <tr key={entry.id} className="hover:bg-slate-50/70">
                            <td className="py-3 pl-5 pr-3 font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                              {entry.entryDate}
                            </td>
                            <td className="max-w-xs px-3 py-3">
                              <p className="text-xs font-medium text-slate-900">
                                {typeLabel}
                                {entry.reference && (
                                  <span className="ml-1.5 font-mono font-normal text-slate-500">
                                    · {entry.reference}
                                  </span>
                                )}
                              </p>
                              {entry.note && (
                                <p className="mt-0.5 truncate text-xs text-slate-500">
                                  {entry.note}
                                </p>
                              )}
                            </td>
                            <td className="px-3 py-3 text-xs capitalize text-slate-600 whitespace-nowrap">
                              {entry.paymentMethod}
                            </td>
                            <td className="px-3 py-3 text-right font-mono text-xs font-medium text-slate-900 tabular-nums whitespace-nowrap">
                              {isCharge ? formatMoney(entry.amount, currency) : '—'}
                            </td>
                            <td className="px-3 py-3 text-right font-mono text-xs font-medium text-emerald-700 tabular-nums whitespace-nowrap">
                              {!isCharge ? formatMoney(entry.amount, currency) : '—'}
                            </td>
                            <td className="px-3 py-3 text-right font-mono text-xs font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                              {formatSignedMoney(entry.balanceAfter, currency)}
                            </td>
                            <td className="py-3 pl-2 pr-4 text-right whitespace-nowrap">
                              {canManageParties && (
                                <button
                                  type="button"
                                  disabled={deletingEntryId === entry.id}
                                  onClick={() => handleDeleteEntry(entry)}
                                  title="Reverse and delete entry"
                                  aria-label="Delete entry"
                                  className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-700 disabled:opacity-40"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </section>
      </div>

      {/* Add / Edit Customer or Supplier Modal */}
      {partyModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[2px]"
          onClick={() => setPartyModalOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="party-modal-title"
        >
          <div
            className="w-full max-w-md overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <h2 id="party-modal-title" className="text-base font-semibold text-slate-900">
                {editingParty
                  ? `Edit ${editingParty.type === 'customer' ? 'Customer' : 'Supplier'}`
                  : `Add New ${isCustomerTab ? 'Customer' : 'Supplier'}`}
              </h2>
              <button
                type="button"
                onClick={() => setPartyModalOpen(false)}
                aria-label="Close dialog"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveParty} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  {isCustomerTab ? 'Customer Name' : 'Supplier / Mill Name'}
                </label>
                <input
                  type="text"
                  required
                  maxLength={80}
                  autoFocus
                  value={partyName}
                  onChange={(e) => setPartyName(e.target.value)}
                  placeholder={
                    isCustomerTab ? 'e.g., Ayesha Khan' : 'e.g., Crescent Textile Traders'
                  }
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">Phone Number</label>
                <input
                  type="text"
                  maxLength={32}
                  value={partyPhone}
                  onChange={(e) => setPartyPhone(e.target.value)}
                  placeholder="e.g., 0300-1234567"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Address / City
                </label>
                <input
                  type="text"
                  maxLength={200}
                  value={partyAddress}
                  onChange={(e) => setPartyAddress(e.target.value)}
                  placeholder="Optional street or market location"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">Notes</label>
                <input
                  type="text"
                  maxLength={200}
                  value={partyNotes}
                  onChange={(e) => setPartyNotes(e.target.value)}
                  placeholder={
                    isCustomerTab
                      ? 'e.g., Wholesale buyer · Net 15 days'
                      : 'e.g., Denim & cotton twill vendor'
                  }
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                />
              </div>

              {!editingParty && (
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Opening Balance Due ({currency}, optional)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    max="10000000"
                    value={openingBalance}
                    onChange={(e) => setOpeningBalance(e.target.value)}
                    placeholder="0.00"
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 font-mono text-sm text-slate-900 tabular-nums focus:border-slate-900 focus:outline-none"
                  />
                </div>
              )}

              <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => setPartyModalOpen(false)}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingParty}
                  className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-60"
                >
                  {savingParty ? 'Saving...' : editingParty ? 'Save Changes' : 'Create Ledger'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
