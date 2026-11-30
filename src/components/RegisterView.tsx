import React, { useMemo, useState } from 'react';
import {
  Banknote,
  BookOpen,
  CreditCard,
  LayoutGrid,
  List,
  Minus,
  PauseCircle,
  Plus,
  RotateCcw,
  Search,
  ShoppingBag,
  Smartphone,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  CartItem,
  DiscountType,
  Garment,
  GarmentCategory,
  HeldOrder,
  LedgerParty,
  PaymentMethod,
  StoreSettings,
} from '../types';
import { formatMoney, GARMENT_CATEGORIES } from '../lib/validation';
import { GarmentVisual } from './GarmentVisual';

interface RegisterViewProps {
  garments: Garment[];
  loadingGarments: boolean;
  settings: StoreSettings;
  cart: CartItem[];
  heldOrders: HeldOrder[];
  customers: LedgerParty[];
  seeding: boolean;
  checkingOut: boolean;
  onSelectGarment: (garment: Garment) => void;
  onUpdateCartQty: (key: string, delta: number) => void;
  onRemoveCartItem: (key: string) => void;
  onClearCart: () => void;
  onParkOrder: (label: string) => Promise<void>;
  onRecallOrder: (order: HeldOrder) => Promise<void>;
  onCheckout: (params: {
    paymentMethod: PaymentMethod;
    discountType: DiscountType;
    discountValue: number;
    discountAmount: number;
    subtotal: number;
    taxAmount: number;
    total: number;
    amountTendered: number;
    changeDue: number;
    customer?: LedgerParty | null;
  }) => Promise<void>;
  onSeedCatalog: () => Promise<void>;
  onOpenAddGarment: () => void;
  onOpenLedgers: () => void;
}

export function RegisterView({
  garments,
  loadingGarments,
  settings,
  cart,
  heldOrders,
  customers,
  seeding,
  checkingOut,
  onSelectGarment,
  onUpdateCartQty,
  onRemoveCartItem,
  onClearCart,
  onParkOrder,
  onRecallOrder,
  onCheckout,
  onSeedCatalog,
  onOpenAddGarment,
  onOpenLedgers,
}: RegisterViewProps) {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<'All' | GarmentCategory>('All');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('card');
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [discountType, setDiscountType] = useState<DiscountType>('none');
  const [discountValue, setDiscountValue] = useState<number>(0);
  const [customDiscountInput, setCustomDiscountInput] = useState('');
  const [cashTenderInput, setCashTenderInput] = useState('');
  const [showParkInput, setShowParkInput] = useState(false);
  const [parkLabel, setParkLabel] = useState('');
  const [parking, setParking] = useState(false);
  const [showHeldDrawer, setShowHeldDrawer] = useState(false);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>(() => {
    try {
      const saved = window.localStorage.getItem('loom_register_view_mode');
      return saved === 'list' ? 'list' : 'grid';
    } catch {
      return 'grid';
    }
  });

  const handleViewModeChange = (mode: 'grid' | 'list') => {
    setViewMode(mode);
    try {
      window.localStorage.setItem('loom_register_view_mode', mode);
    } catch {
      // Ignore storage errors in restricted contexts
    }
  };

  const currency = settings.currency;

  const cartQtyByGarment = useMemo(() => {
    const map: Record<string, number> = {};
    for (const item of cart) {
      map[item.garmentId] = (map[item.garmentId] ?? 0) + item.qty;
    }
    return map;
  }, [cart]);

  const filteredGarments = useMemo(() => {
    const q = search.trim().toLowerCase();
    return garments.filter((g) => {
      if (category !== 'All' && g.category !== category) return false;
      if (!q) return true;
      return (
        g.name.toLowerCase().includes(q) ||
        g.sku.toLowerCase().includes(q) ||
        g.color.toLowerCase().includes(q) ||
        g.category.toLowerCase().includes(q)
      );
    });
  }, [garments, search, category]);

  const subtotal = useMemo(
    () => cart.reduce((sum, item) => sum + item.unitPrice * item.qty, 0),
    [cart]
  );

  const discountAmount = useMemo(() => {
    if (discountType === 'none' || subtotal <= 0) return 0;
    if (discountType === 'percent') {
      const pct = Math.min(100, Math.max(0, discountValue));
      return Math.round(subtotal * (pct / 100) * 100) / 100;
    }
    return Math.min(subtotal, Math.max(0, Math.round(discountValue * 100) / 100));
  }, [discountType, discountValue, subtotal]);

  const taxableAmount = Math.max(0, subtotal - discountAmount);
  const taxAmount = Math.round(taxableAmount * (settings.taxRate / 100) * 100) / 100;
  const total = Math.round((taxableAmount + taxAmount) * 100) / 100;

  const parsedTender = parseFloat(cashTenderInput);
  const effectiveTender =
    paymentMethod === 'cash'
      ? Number.isFinite(parsedTender)
        ? parsedTender
        : total
      : total;
  const changeDue =
    paymentMethod === 'cash' ? Math.max(0, Math.round((effectiveTender - total) * 100) / 100) : 0;
  const cashShort = paymentMethod === 'cash' && Number.isFinite(parsedTender) && parsedTender < total;

  const quickCashBills = useMemo(() => {
    if (total <= 0) return [];
    const bills: number[] = [];
    const candidates =
      currency === 'PKR'
        ? [
            Math.ceil(total / 100) * 100,
            Math.ceil(total / 500) * 500,
            Math.ceil(total / 1000) * 1000,
            1000,
            5000,
            10000,
          ]
        : [
            Math.ceil(total / 5) * 5,
            Math.ceil(total / 10) * 10,
            Math.ceil(total / 20) * 20,
            50,
            100,
            200,
          ];
    for (const c of candidates) {
      if (c >= total && !bills.includes(c) && bills.length < 3) {
        bills.push(c);
      }
    }
    return bills;
  }, [total, currency]);

  const handleBarcodeEnter = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter') return;
    const q = search.trim().toLowerCase();
    if (!q) return;
    const exactMatch = garments.find((g) => g.sku.toLowerCase() === q);
    if (exactMatch && exactMatch.totalStock > 0) {
      onSelectGarment(exactMatch);
      setSearch('');
      return;
    }
    if (filteredGarments.length === 1 && filteredGarments[0].totalStock > 0) {
      onSelectGarment(filteredGarments[0]);
      setSearch('');
    }
  };

  const applyPresetPercent = (pct: number) => {
    if (pct === 0) {
      setDiscountType('none');
      setDiscountValue(0);
      setCustomDiscountInput('');
    } else {
      setDiscountType('percent');
      setDiscountValue(pct);
      setCustomDiscountInput('');
    }
  };

  const handleCustomDiscountChange = (val: string) => {
    setCustomDiscountInput(val);
    const num = parseFloat(val);
    if (!Number.isFinite(num) || num <= 0) {
      setDiscountType('none');
      setDiscountValue(0);
    } else {
      setDiscountType('fixed');
      setDiscountValue(num);
    }
  };

  const selectedCustomer = useMemo(
    () => customers.find((c) => c.id === selectedCustomerId) ?? null,
    [customers, selectedCustomerId]
  );
  const creditCustomerMissing = paymentMethod === 'credit' && !selectedCustomer;

  const handleCompleteSale = async () => {
    if (cart.length === 0 || cashShort || creditCustomerMissing || checkingOut) return;
    await onCheckout({
      paymentMethod,
      discountType,
      discountValue,
      discountAmount,
      subtotal,
      taxAmount,
      total,
      amountTendered: paymentMethod === 'credit' ? 0 : effectiveTender,
      changeDue: paymentMethod === 'credit' ? 0 : changeDue,
      customer: paymentMethod === 'credit' ? selectedCustomer : null,
    });
    setDiscountType('none');
    setDiscountValue(0);
    setCustomDiscountInput('');
    setCashTenderInput('');
  };

  const handleConfirmPark = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cart.length === 0 || parking) return;
    setParking(true);
    try {
      await onParkOrder(parkLabel.trim() || `Fitting Room ${heldOrders.length + 1}`);
      setParkLabel('');
      setShowParkInput(false);
    } finally {
      setParking(false);
    }
  };

  const totalItemsInCart = cart.reduce((s, i) => s + i.qty, 0);

  return (
    <div className="mx-auto flex w-full max-w-[1440px] flex-1 flex-col gap-6 px-4 py-6 sm:px-6 lg:flex-row lg:items-start">
      {/* Left Catalog Workspace */}
      <section className="flex-1 min-w-0">
        {/* Search & Category Toolbar */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={handleBarcodeEnter}
              placeholder="Search garments, color, or scan SKU + Enter..."
              className="w-full rounded-lg border border-slate-200 bg-white py-2.5 pl-10 pr-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center justify-between gap-2 sm:justify-end shrink-0">
            {heldOrders.length > 0 && (
              <button
                type="button"
                onClick={() => setShowHeldDrawer((v) => !v)}
                className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  showHeldDrawer
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                }`}
              >
                <PauseCircle className="h-4 w-4" />
                <span>Held Orders ({heldOrders.length})</span>
              </button>
            )}

            <div
              role="group"
              aria-label="Catalog view layout"
              className="inline-flex items-center rounded-lg border border-slate-200 bg-white p-1 shrink-0"
            >
              <button
                type="button"
                onClick={() => handleViewModeChange('grid')}
                aria-pressed={viewMode === 'grid'}
                title="Grid view"
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  viewMode === 'grid'
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                <span>Grid</span>
              </button>
              <button
                type="button"
                onClick={() => handleViewModeChange('list')}
                aria-pressed={viewMode === 'list'}
                title="List view"
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  viewMode === 'list'
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <List className="h-3.5 w-3.5" />
                <span>List</span>
              </button>
            </div>
          </div>
        </div>

        {/* Category Filter Tabs */}
        <div className="mt-4 flex items-center gap-1 overflow-x-auto rounded-lg bg-slate-200/70 p-1">
          {(['All', ...GARMENT_CATEGORIES] as const).map((cat) => {
            const active = category === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>

        {/* Held Orders Bar (if expanded) */}
        {showHeldDrawer && heldOrders.length > 0 && (
          <div className="mt-4 rounded-xl border border-slate-200 bg-white p-4">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-slate-900">
                Parked &amp; Fitting Room Carts
              </h3>
              <button
                type="button"
                onClick={() => setShowHeldDrawer(false)}
                className="text-xs text-slate-500 hover:text-slate-900"
              >
                Hide
              </button>
            </div>
            <div className="mt-3 divide-y divide-slate-100">
              {heldOrders.map((order) => (
                <div
                  key={order.id}
                  className="flex items-center justify-between gap-4 py-2.5 first:pt-0 last:pb-0"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900">{order.label}</p>
                    <p className="truncate text-xs text-slate-500">
                      {order.itemCount} item(s) · {order.itemSummary}
                    </p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="font-mono text-sm font-medium text-slate-900 tabular-nums">
                      {formatMoney(order.subtotal, currency)}
                    </span>
                    <button
                      type="button"
                      onClick={async () => {
                        await onRecallOrder(order);
                        if (heldOrders.length <= 1) setShowHeldDrawer(false);
                      }}
                      className="inline-flex items-center gap-1 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap"
                    >
                      <RotateCcw className="h-3 w-3" />
                      Recall
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Garment Catalog */}
        <div className="mt-5">
          {loadingGarments ? (
            viewMode === 'list' ? (
              <div className="overflow-hidden rounded-xl border border-slate-200 bg-white divide-y divide-slate-100">
                {Array.from({ length: 6 }).map((_, idx) => (
                  <div key={idx} className="flex items-center justify-between gap-4 px-4 py-3">
                    <div className="flex items-center gap-3.5 min-w-0 flex-1">
                      <div className="h-12 w-14 shrink-0 animate-pulse rounded-md bg-slate-200" />
                      <div className="space-y-2 flex-1">
                        <div className="h-4 w-44 animate-pulse rounded bg-slate-200" />
                        <div className="h-3 w-32 animate-pulse rounded bg-slate-200" />
                      </div>
                    </div>
                    <div className="h-4 w-20 animate-pulse rounded bg-slate-200" />
                  </div>
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {Array.from({ length: 6 }).map((_, idx) => (
                  <div
                    key={idx}
                    className="overflow-hidden rounded-xl border border-slate-200 bg-white"
                  >
                    <div className="aspect-[4/3] animate-pulse bg-slate-200" />
                    <div className="space-y-2 p-4">
                      <div className="h-3 w-24 animate-pulse rounded bg-slate-200" />
                      <div className="h-4 w-40 animate-pulse rounded bg-slate-200" />
                      <div className="h-4 w-16 animate-pulse rounded bg-slate-200" />
                    </div>
                  </div>
                ))}
              </div>
            )
          ) : garments.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white px-6 py-16 text-center">
              <ShoppingBag className="mx-auto h-9 w-9 text-slate-400" />
              <h2 className="mt-4 text-lg font-semibold text-slate-900">
                Your garment rack is empty
              </h2>
              <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-600">
                Load our 10-style boutique starter collection to test checkout right away, or add
                your first garment manually.
              </p>
              <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={onSeedCatalog}
                  disabled={seeding}
                  className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap"
                >
                  <Sparkles className="h-4 w-4" />
                  {seeding ? 'Loading Catalog...' : 'Load Starter Collection (10 Styles)'}
                </button>
                <button
                  type="button"
                  onClick={onOpenAddGarment}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap"
                >
                  <Plus className="h-4 w-4" />
                  Add Garment Manually
                </button>
              </div>
            </div>
          ) : filteredGarments.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white px-6 py-14 text-center">
              <p className="text-sm font-medium text-slate-900">
                No garments match &ldquo;{search || category}&rdquo;
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setCategory('All');
                }}
                className="mt-3 text-xs font-medium text-slate-600 underline underline-offset-4 hover:text-slate-900"
              >
                Reset search and filters
              </button>
            </div>
          ) : viewMode === 'list' ? (
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white divide-y divide-slate-100">
              {filteredGarments.map((garment) => {
                const inCartCount = cartQtyByGarment[garment.id] ?? 0;
                const availableTotal = Math.max(0, garment.totalStock - inCartCount);
                const outOfStock = availableTotal <= 0;
                const isLow =
                  !outOfStock && availableTotal <= garment.lowStockThreshold;
                const availableSizes = garment.sizes.filter(
                  (sz) => (garment.sizeStock[sz] ?? 0) > 0
                );
                const sizeList =
                  availableSizes.length > 0
                    ? availableSizes.join(' ')
                    : garment.sizes.join(' ');

                return (
                  <button
                    key={garment.id}
                    type="button"
                    disabled={outOfStock}
                    onClick={() => onSelectGarment(garment)}
                    className={`group flex w-full items-center justify-between gap-4 px-4 py-3 text-left transition-colors ${
                      outOfStock
                        ? 'cursor-not-allowed bg-slate-50/60 opacity-60'
                        : 'hover:bg-slate-50/90 active:bg-slate-100/80'
                    }`}
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-3.5">
                      <GarmentVisual
                        imageUrl={garment.imageUrl}
                        name={garment.name}
                        category={garment.category}
                        color={garment.color}
                        compact
                        className="h-12 w-14 shrink-0 rounded-md"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline gap-2">
                          <h3 className="truncate font-display text-sm font-semibold text-slate-900">
                            {garment.name}
                          </h3>
                          {inCartCount > 0 && (
                            <span className="shrink-0 text-xs font-medium text-emerald-700 tabular-nums">
                              · {inCartCount} in bag
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 truncate text-xs text-slate-500">
                          {garment.category} · {garment.color} ·{' '}
                          <span className="font-mono text-[11px]">{garment.sku}</span>
                        </p>
                        <div className="mt-1 text-xs tabular-nums md:hidden">
                          {outOfStock ? (
                            <span className="font-medium text-red-700">Out of stock</span>
                          ) : isLow ? (
                            <span className="font-medium text-amber-700">
                              Low · {availableTotal} left · {sizeList}
                            </span>
                          ) : (
                            <span className="text-slate-500">
                              {availableTotal} in stock · {sizeList}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="hidden shrink-0 text-right text-xs tabular-nums md:block">
                      {outOfStock ? (
                        <p className="font-medium text-red-700">Out of stock</p>
                      ) : isLow ? (
                        <p className="font-medium text-amber-700">
                          Low · {availableTotal} left
                        </p>
                      ) : (
                        <p className="text-slate-700">{availableTotal} in stock</p>
                      )}
                      <p className="mt-0.5 font-mono text-[11px] text-slate-500">{sizeList}</p>
                    </div>

                    <div className="flex shrink-0 items-center gap-3">
                      <span className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
                        {formatMoney(garment.price, currency)}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                          outOfStock
                            ? 'border-slate-200 bg-slate-100 text-slate-400'
                            : 'border-slate-200 bg-white text-slate-700 group-hover:border-slate-900 group-hover:bg-slate-900 group-hover:text-white'
                        }`}
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>Add</span>
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {filteredGarments.map((garment) => {
                const inCartCount = cartQtyByGarment[garment.id] ?? 0;
                const availableTotal = Math.max(0, garment.totalStock - inCartCount);
                const outOfStock = availableTotal <= 0;
                const isLow =
                  !outOfStock && availableTotal <= garment.lowStockThreshold;
                const availableSizes = garment.sizes.filter(
                  (sz) => (garment.sizeStock[sz] ?? 0) > 0
                );

                return (
                  <button
                    key={garment.id}
                    type="button"
                    disabled={outOfStock}
                    onClick={() => onSelectGarment(garment)}
                    className={`group flex flex-col overflow-hidden rounded-xl border bg-white text-left transition-all duration-150 ${
                      outOfStock
                        ? 'cursor-not-allowed border-slate-200 opacity-60'
                        : 'border-slate-200 hover:-translate-y-0.5 hover:border-slate-400 hover:shadow-sm active:translate-y-0'
                    }`}
                  >
                    <GarmentVisual
                      imageUrl={garment.imageUrl}
                      name={garment.name}
                      category={garment.category}
                      color={garment.color}
                      className="aspect-[4/3] w-full"
                    />
                    <div className="flex flex-1 flex-col justify-between p-4">
                      <div>
                        <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                          <span className="truncate">
                            {garment.category} · {garment.color}
                          </span>
                          <span className="shrink-0 font-mono text-[11px]">{garment.sku}</span>
                        </div>
                        <h3 className="mt-1 line-clamp-1 font-display text-[15px] font-semibold text-slate-900">
                          {garment.name}
                        </h3>
                      </div>

                      <div className="mt-3 flex items-baseline justify-between gap-2 border-t border-slate-100 pt-2.5">
                        <div className="min-w-0 text-xs tabular-nums">
                          {outOfStock ? (
                            <span className="font-medium text-red-700">Out of stock</span>
                          ) : isLow ? (
                            <span className="font-medium text-amber-700">
                              Low · {availableTotal} left
                            </span>
                          ) : (
                            <span className="truncate text-slate-500">
                              {availableTotal} in stock ·{' '}
                              {availableSizes.length > 0
                                ? availableSizes.join(' ')
                                : garment.sizes.join(' ')}
                            </span>
                          )}
                        </div>
                        <span className="shrink-0 font-mono text-[15px] font-semibold text-slate-900 tabular-nums">
                          {formatMoney(garment.price, currency)}
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Right Sticky Checkout Register */}
      <aside className="w-full shrink-0 rounded-xl border border-slate-200 bg-white lg:sticky lg:top-[80px] lg:w-[400px] xl:w-[420px]">
        {/* Register Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Current Sale</h2>
            <p className="text-xs text-slate-500 tabular-nums">
              {totalItemsInCart === 0
                ? 'Tap a garment to begin'
                : `${totalItemsInCart} ${totalItemsInCart === 1 ? 'piece' : 'pieces'} in bag`}
            </p>
          </div>
          {cart.length > 0 && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setShowParkInput((v) => !v)}
                className="rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                Park
              </button>
              <button
                type="button"
                onClick={onClearCart}
                className="rounded-md px-2.5 py-1.5 text-xs font-medium text-slate-500 hover:bg-red-50 hover:text-red-700 whitespace-nowrap"
              >
                Clear
              </button>
            </div>
          )}
        </div>

        {/* Inline Park Cart Input */}
        {showParkInput && cart.length > 0 && (
          <form
            onSubmit={handleConfirmPark}
            className="flex items-center gap-2 border-b border-slate-200 bg-slate-50 px-5 py-3"
          >
            <input
              type="text"
              maxLength={60}
              value={parkLabel}
              onChange={(e) => setParkLabel(e.target.value)}
              placeholder={`Fitting Room ${heldOrders.length + 1} or customer name`}
              className="flex-1 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-slate-900 focus:outline-none"
              autoFocus
            />
            <button
              type="submit"
              disabled={parking}
              className="rounded-md bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap"
            >
              {parking ? 'Saving...' : 'Save'}
            </button>
          </form>
        )}

        {/* Line Items */}
        <div className="max-h-[300px] overflow-y-auto px-5 py-3">
          {cart.length === 0 ? (
            <div className="py-12 text-center">
              <p className="text-sm font-medium text-slate-500">No items added yet</p>
              <p className="mt-1 text-xs text-slate-400">
                Select garments from the rack or scan a SKU
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {cart.map((item) => (
                <div key={item.key} className="flex items-start justify-between gap-3 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-slate-900">{item.name}</p>
                    <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                      Size {item.size} · {item.color} · {formatMoney(item.unitPrice, currency)}
                    </p>
                    <div className="mt-2 flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onUpdateCartQty(item.key, -1)}
                        aria-label={`Decrease quantity for ${item.name}`}
                        className="flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                      >
                        <Minus className="h-3 w-3" />
                      </button>
                      <span className="w-7 text-center font-mono text-xs font-semibold text-slate-900 tabular-nums">
                        {item.qty}
                      </span>
                      <button
                        type="button"
                        disabled={item.qty >= item.maxStock}
                        onClick={() => onUpdateCartQty(item.key, 1)}
                        aria-label={`Increase quantity for ${item.name}`}
                        className="flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 text-slate-600 hover:bg-slate-100 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-col items-end justify-between gap-2 shrink-0">
                    <span className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
                      {formatMoney(item.unitPrice * item.qty, currency)}
                    </span>
                    <button
                      type="button"
                      onClick={() => onRemoveCartItem(item.key)}
                      aria-label={`Remove ${item.name}`}
                      className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-700"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Discount, Totals & Payment */}
        <div className="border-t border-slate-200 bg-slate-50/70 p-5 space-y-4">
          {/* Quick Discount Selector */}
          <div>
            <div className="flex items-center justify-between text-xs text-slate-600">
              <span className="font-medium">Discount</span>
              {discountAmount > 0 && (
                <span className="font-mono text-emerald-700 tabular-nums">
                  -{formatMoney(discountAmount, currency)}
                </span>
              )}
            </div>
            <div className="mt-2 flex items-center gap-1.5">
              {[0, 5, 10, 15].map((pct) => {
                const isSelected =
                  (pct === 0 && discountType === 'none') ||
                  (discountType === 'percent' && discountValue === pct);
                return (
                  <button
                    key={pct}
                    type="button"
                    onClick={() => applyPresetPercent(pct)}
                    className={`rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                      isSelected
                        ? 'border-slate-900 bg-slate-900 text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                    }`}
                  >
                    {pct === 0 ? 'None' : `${pct}%`}
                  </button>
                );
              })}
              <input
                type="number"
                min="0"
                step="0.01"
                value={customDiscountInput}
                onChange={(e) => handleCustomDiscountChange(e.target.value)}
                placeholder={`${currency} off`}
                aria-label="Custom fixed discount amount"
                className="w-full min-w-[72px] rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-right font-mono text-xs text-slate-900 tabular-nums placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
              />
            </div>
          </div>

          {/* Totals Breakdown */}
          <div className="space-y-1.5 border-t border-slate-200 pt-3 text-sm">
            <div className="flex justify-between text-slate-600">
              <span>Subtotal</span>
              <span className="font-mono tabular-nums">{formatMoney(subtotal, currency)}</span>
            </div>
            {discountAmount > 0 && (
              <div className="flex justify-between text-emerald-700">
                <span>Discount</span>
                <span className="font-mono tabular-nums">
                  -{formatMoney(discountAmount, currency)}
                </span>
              </div>
            )}
            <div className="flex justify-between text-slate-600">
              <span>Tax ({settings.taxRate}%)</span>
              <span className="font-mono tabular-nums">{formatMoney(taxAmount, currency)}</span>
            </div>
            <div className="flex items-baseline justify-between border-t border-slate-200 pt-2.5">
              <span className="font-display text-base font-bold text-slate-900">Total Due</span>
              <span className="font-mono text-xl font-bold text-slate-900 tabular-nums">
                {formatMoney(total, currency)}
              </span>
            </div>
          </div>

          {/* Payment Method Selector */}
          <div className="border-t border-slate-200 pt-3">
            <div className="grid grid-cols-4 gap-1.5">
              {(
                [
                  { id: 'card', label: 'Card', icon: CreditCard },
                  { id: 'cash', label: 'Cash', icon: Banknote },
                  { id: 'mobile', label: 'Mobile', icon: Smartphone },
                  { id: 'credit', label: 'Ledger', icon: BookOpen },
                ] as const
              ).map(({ id, label, icon: Icon }) => {
                const active = paymentMethod === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setPaymentMethod(id)}
                    className={`flex items-center justify-center gap-1 rounded-lg border py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                      active
                        ? 'border-slate-900 bg-slate-900 text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>

            {paymentMethod === 'credit' && (
              <div className="mt-3 rounded-lg border border-slate-200 bg-white p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-medium text-slate-700">Customer Account</label>
                  <button
                    type="button"
                    onClick={onOpenLedgers}
                    className="text-[11px] font-medium text-slate-600 underline underline-offset-2 hover:text-slate-900"
                  >
                    Manage Ledgers
                  </button>
                </div>
                {customers.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    No customer accounts yet. Add a customer in Ledgers to record credit sales.
                  </p>
                ) : (
                  <select
                    value={selectedCustomerId}
                    onChange={(e) => setSelectedCustomerId(e.target.value)}
                    className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900 focus:border-slate-900 focus:outline-none"
                  >
                    <option value="">Select customer...</option>
                    {customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} (Due: {formatMoney(c.balance, currency)})
                      </option>
                    ))}
                  </select>
                )}
              </div>
            )}

            {paymentMethod === 'cash' && cart.length > 0 && (
              <div className="mt-3 space-y-2 rounded-lg border border-slate-200 bg-white p-3">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-medium text-slate-600">Cash Tendered</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={cashTenderInput}
                    onChange={(e) => setCashTenderInput(e.target.value)}
                    placeholder={total.toFixed(2)}
                    className="w-28 rounded-md border border-slate-300 px-2.5 py-1 text-right font-mono text-sm font-medium text-slate-900 tabular-nums focus:border-slate-900 focus:outline-none"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setCashTenderInput(total.toFixed(2))}
                    className="rounded border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap"
                  >
                    Exact
                  </button>
                  {quickCashBills.map((bill) => (
                    <button
                      key={bill}
                      type="button"
                      onClick={() => setCashTenderInput(bill.toFixed(2))}
                      className="rounded border border-slate-200 bg-slate-50 px-2 py-1 font-mono text-[11px] font-medium text-slate-700 hover:bg-slate-100 tabular-nums whitespace-nowrap"
                    >
                      {currency === 'PKR' ? `PKR ${bill.toLocaleString()}` : `${currency}${bill}`}
                    </button>
                  ))}
                </div>
                <div className="flex items-center justify-between border-t border-slate-100 pt-2 text-xs">
                  <span className="text-slate-500">Change Due</span>
                  {cashShort ? (
                    <span className="font-medium text-red-700">Insufficient cash</span>
                  ) : (
                    <span className="font-mono font-semibold text-emerald-700 tabular-nums">
                      {formatMoney(changeDue, currency)}
                    </span>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Primary Complete Sale CTA */}
          <button
            type="button"
            disabled={cart.length === 0 || cashShort || creditCustomerMissing || checkingOut}
            onClick={handleCompleteSale}
            className="w-full rounded-lg bg-slate-900 px-5 py-3.5 text-sm font-semibold text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-500 tabular-nums"
          >
            {checkingOut
              ? 'Processing Sale...'
              : cart.length === 0
              ? 'Add Garments to Charge'
              : creditCustomerMissing
              ? 'Select a Customer Account'
              : paymentMethod === 'credit'
              ? `Charge to Ledger · ${formatMoney(total, currency)}`
              : `Complete Sale · ${formatMoney(total, currency)}`}
          </button>
        </div>
      </aside>
    </div>
  );
}
