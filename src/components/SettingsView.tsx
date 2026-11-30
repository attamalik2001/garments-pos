import React, { useEffect, useState } from 'react';
import { Check, LogOut, Sparkles } from 'lucide-react';
import { CurrencySymbol, StoreSettings } from '../types';
import { CURRENCY_OPTIONS } from '../lib/validation';

interface SettingsViewProps {
  settings: StoreSettings;
  userEmail: string;
  garmentCount: number;
  seeding: boolean;
  onSaveSettings: (input: {
    storeName: string;
    address: string;
    phone: string;
    taxRate: number;
    currency: CurrencySymbol;
    receiptFooter: string;
    lowStockThreshold: number;
  }) => Promise<void>;
  onSeedCatalog: () => Promise<void>;
  onSignOut: () => Promise<void>;
}

export function SettingsView({
  settings,
  userEmail,
  garmentCount,
  seeding,
  onSaveSettings,
  onSeedCatalog,
  onSignOut,
}: SettingsViewProps) {
  const [storeName, setStoreName] = useState(settings.storeName);
  const [address, setAddress] = useState(settings.address);
  const [phone, setPhone] = useState(settings.phone);
  const [taxRate, setTaxRate] = useState(String(settings.taxRate));
  const [currency, setCurrency] = useState<CurrencySymbol>(settings.currency);
  const [lowStockThreshold, setLowStockThreshold] = useState(
    String(settings.lowStockThreshold)
  );
  const [receiptFooter, setReceiptFooter] = useState(settings.receiptFooter);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    setStoreName(settings.storeName);
    setAddress(settings.address);
    setPhone(settings.phone);
    setTaxRate(String(settings.taxRate));
    setCurrency(settings.currency);
    setLowStockThreshold(String(settings.lowStockThreshold));
    setReceiptFooter(settings.receiptFooter);
  }, [settings]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedNotice(false);
    try {
      await onSaveSettings({
        storeName,
        address,
        phone,
        taxRate: parseFloat(taxRate) || 0,
        currency,
        receiptFooter,
        lowStockThreshold: parseInt(lowStockThreshold, 10) || 5,
      });
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 2500);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-3xl flex-1 px-4 py-8 sm:px-6 space-y-8">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
          Shop Settings
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Configure receipt details, sales tax, and currency preferences for your register.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="rounded-xl border border-slate-200 bg-white p-6 space-y-5"
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700">Shop Name</label>
            <input
              type="text"
              required
              maxLength={80}
              value={storeName}
              onChange={(e) => setStoreName(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700">
              Shop Street Address (shown on receipts)
            </label>
            <input
              type="text"
              maxLength={200}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">Phone Number</label>
            <input
              type="text"
              maxLength={32}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">Currency</label>
            <select
              value={currency}
              onChange={(e) => setCurrency(e.target.value as CurrencySymbol)}
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
            >
              {CURRENCY_OPTIONS.map((opt) => (
                <option key={opt.symbol} value={opt.symbol}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">
              Default Sales Tax Rate (%)
            </label>
            <input
              type="number"
              step="0.01"
              min="0"
              max="30"
              value={taxRate}
              onChange={(e) => setTaxRate(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm text-slate-900 tabular-nums focus:border-slate-900 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">
              Default Low-Stock Alert (units)
            </label>
            <input
              type="number"
              min="1"
              max="500"
              value={lowStockThreshold}
              onChange={(e) => setLowStockThreshold(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm text-slate-900 tabular-nums focus:border-slate-900 focus:outline-none"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700">
              Receipt Return Policy / Footer Note
            </label>
            <textarea
              rows={2}
              maxLength={200}
              value={receiptFooter}
              onChange={(e) => setReceiptFooter(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
            />
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-slate-200 pt-4">
          <div className="text-xs text-emerald-700">
            {savedNotice && (
              <span className="inline-flex items-center gap-1.5 font-medium">
                <Check className="h-3.5 w-3.5" />
                Settings saved
              </span>
            )}
          </div>
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap"
          >
            {saving ? 'Saving...' : 'Save Settings'}
          </button>
        </div>
      </form>

      {/* Catalog & Account Section */}
      <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Starter Garment Collection</h2>
            <p className="mt-1 text-xs text-slate-500">
              You currently have {garmentCount} garment style(s). Add 10 sample apparel styles with
              sizes and stock counts.
            </p>
          </div>
          <button
            type="button"
            onClick={onSeedCatalog}
            disabled={seeding}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            <Sparkles className="h-3.5 w-3.5" />
            {seeding ? 'Adding Styles...' : 'Add Sample Garments'}
          </button>
        </div>

        <div className="flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Signed-In Account</h2>
            <p className="mt-1 text-xs text-slate-500">{userEmail}</p>
          </div>
          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-red-700 hover:bg-red-50 whitespace-nowrap shrink-0"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </div>
      </div>
    </div>
  );
}
