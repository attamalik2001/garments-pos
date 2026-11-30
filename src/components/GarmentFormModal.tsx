import React, { useEffect, useState } from 'react';
import { Plus, RefreshCw, Trash2, X } from 'lucide-react';
import { CurrencySymbol, Garment, GarmentCategory } from '../types';
import { GarmentInput } from '../lib/posService';
import {
  GARMENT_CATEGORIES,
  generateSku,
  MAX_SIZES,
  STANDARD_SIZE_PRESETS,
} from '../lib/validation';

interface GarmentFormModalProps {
  open: boolean;
  editingGarment: Garment | null;
  currency: CurrencySymbol;
  defaultLowStockThreshold: number;
  onSave: (input: GarmentInput, garmentId?: string) => Promise<void>;
  onClose: () => void;
}

export function GarmentFormModal({
  open,
  editingGarment,
  currency,
  defaultLowStockThreshold,
  onSave,
  onClose,
}: GarmentFormModalProps) {
  const [name, setName] = useState('');
  const [sku, setSku] = useState('');
  const [category, setCategory] = useState<GarmentCategory>('Tops');
  const [color, setColor] = useState('');
  const [price, setPrice] = useState('48.00');
  const [cost, setCost] = useState('18.00');
  const [lowStockThreshold, setLowStockThreshold] = useState(String(defaultLowStockThreshold));
  const [imageUrl, setImageUrl] = useState('');
  const [sizes, setSizes] = useState<string[]>(['S', 'M', 'L', 'XL']);
  const [sizeStock, setSizeStock] = useState<Record<string, number>>({
    S: 5,
    M: 8,
    L: 6,
    XL: 4,
  });
  const [customSize, setCustomSize] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setCustomSize('');
    if (editingGarment) {
      setName(editingGarment.name);
      setSku(editingGarment.sku);
      setCategory(editingGarment.category);
      setColor(editingGarment.color);
      setPrice(editingGarment.price.toFixed(2));
      setCost(editingGarment.cost.toFixed(2));
      setLowStockThreshold(String(editingGarment.lowStockThreshold));
      setImageUrl(editingGarment.imageUrl);
      setSizes([...editingGarment.sizes]);
      setSizeStock({ ...editingGarment.sizeStock });
    } else {
      setName('');
      setSku(generateSku('Tops'));
      setCategory('Tops');
      setColor('');
      setPrice('');
      setCost('');
      setLowStockThreshold(String(defaultLowStockThreshold));
      setImageUrl('');
      setSizes(['S', 'M', 'L', 'XL']);
      setSizeStock({ S: 4, M: 6, L: 5, XL: 3 });
    }
  }, [open, editingGarment, defaultLowStockThreshold]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  const applyPreset = (presetKey: string) => {
    const presetSizes = STANDARD_SIZE_PRESETS[presetKey];
    if (!presetSizes) return;
    setSizes([...presetSizes]);
    const nextMap: Record<string, number> = {};
    for (const sz of presetSizes) {
      nextMap[sz] = sizeStock[sz] ?? 4;
    }
    setSizeStock(nextMap);
  };

  const handleAddCustomSize = () => {
    const clean = customSize.trim().toUpperCase().slice(0, 16);
    if (!clean) return;
    if (sizes.includes(clean)) {
      setCustomSize('');
      return;
    }
    if (sizes.length >= MAX_SIZES) {
      setError(`Maximum ${MAX_SIZES} sizes per garment style.`);
      return;
    }
    setSizes([...sizes, clean]);
    setSizeStock({ ...sizeStock, [clean]: 0 });
    setCustomSize('');
    setError(null);
  };

  const handleRemoveSize = (sz: string) => {
    if (sizes.length <= 1) return;
    const nextSizes = sizes.filter((s) => s !== sz);
    const nextStock = { ...sizeStock };
    delete nextStock[sz];
    setSizes(nextSizes);
    setSizeStock(nextStock);
  };

  const parsedPrice = parseFloat(price) || 0;
  const parsedCost = parseFloat(cost) || 0;
  const marginPct =
    parsedPrice > 0 ? Math.round(((parsedPrice - parsedCost) / parsedPrice) * 100) : 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Please enter a garment name.');
      return;
    }
    if (!color.trim()) {
      setError('Please enter a colorway or shade.');
      return;
    }
    if (parsedPrice < 0) {
      setError('Retail price cannot be negative.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onSave(
        {
          sku: sku.trim() || generateSku(category),
          name: name.trim(),
          category,
          color: color.trim(),
          price: parsedPrice,
          cost: parsedCost,
          imageUrl: imageUrl.trim(),
          lowStockThreshold: parseInt(lowStockThreshold, 10) || defaultLowStockThreshold,
          sizes,
          sizeStock,
        },
        editingGarment?.id
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save garment.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="garment-form-title"
    >
      <div
        className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <h2 id="garment-form-title" className="text-base font-semibold text-slate-900">
            {editingGarment ? 'Edit Garment Style' : 'Add New Garment'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close garment form"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="overflow-y-auto px-6 py-5 space-y-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700">Garment Name</label>
              <input
                type="text"
                required
                maxLength={100}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Organic Cotton Oxford Shirt"
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">Category</label>
              <select
                value={category}
                onChange={(e) => {
                  const nextCat = e.target.value as GarmentCategory;
                  setCategory(nextCat);
                  if (!editingGarment) setSku(generateSku(nextCat));
                }}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
              >
                {GARMENT_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">SKU / Barcode</label>
              <div className="mt-1.5 flex gap-2">
                <input
                  type="text"
                  required
                  maxLength={40}
                  value={sku}
                  onChange={(e) => setSku(e.target.value.toUpperCase())}
                  placeholder="TOP-204"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setSku(generateSku(category))}
                  title="Generate SKU"
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                >
                  <RefreshCw className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">Colorway</label>
              <input
                type="text"
                required
                maxLength={40}
                value={color}
                onChange={(e) => setColor(e.target.value)}
                placeholder="e.g., Olive Moss"
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">
                Low-Stock Alert Threshold
              </label>
              <input
                type="number"
                min={0}
                max={500}
                value={lowStockThreshold}
                onChange={(e) => setLowStockThreshold(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm text-slate-900 tabular-nums focus:border-slate-900 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">
                Retail Price ({currency})
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                max="100000"
                required
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                placeholder="74.00"
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm text-slate-900 tabular-nums focus:border-slate-900 focus:outline-none"
              />
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label className="block text-xs font-medium text-slate-700">
                  Unit Cost ({currency})
                </label>
                {parsedPrice > 0 && (
                  <span className="text-xs text-slate-500 tabular-nums">
                    Margin {marginPct}%
                  </span>
                )}
              </div>
              <input
                type="number"
                step="0.01"
                min="0"
                max="100000"
                value={cost}
                onChange={(e) => setCost(e.target.value)}
                placeholder="28.00"
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm text-slate-900 tabular-nums focus:border-slate-900 focus:outline-none"
              />
            </div>
          </div>

          <div className="border-t border-slate-200 pt-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-medium text-slate-700">
                Sizes &amp; Stock Quantities
              </label>
              <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
                {Object.keys(STANDARD_SIZE_PRESETS).map((presetKey) => (
                  <button
                    key={presetKey}
                    type="button"
                    onClick={() => applyPreset(presetKey)}
                    className="rounded-md px-2.5 py-1 text-xs font-medium text-slate-600 transition-colors hover:bg-white hover:text-slate-900 whitespace-nowrap"
                  >
                    {presetKey}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {sizes.map((sz) => (
                <div
                  key={sz}
                  className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2"
                >
                  <span className="font-display text-sm font-semibold text-slate-900">{sz}</span>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      min={0}
                      max={10000}
                      aria-label={`Stock for size ${sz}`}
                      value={sizeStock[sz] ?? 0}
                      onChange={(e) =>
                        setSizeStock({
                          ...sizeStock,
                          [sz]: Math.max(0, parseInt(e.target.value, 10) || 0),
                        })
                      }
                      className="w-16 rounded-md border border-slate-300 bg-white px-2 py-1 text-right font-mono text-sm text-slate-900 tabular-nums focus:border-slate-900 focus:outline-none"
                    />
                    {sizes.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveSize(sz)}
                        aria-label={`Remove size ${sz}`}
                        className="p-1 text-slate-400 hover:text-red-700"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-3 flex items-center gap-2">
              <input
                type="text"
                maxLength={16}
                value={customSize}
                onChange={(e) => setCustomSize(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddCustomSize();
                  }
                }}
                placeholder="Add custom size (e.g., 3XL, 38)"
                className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
              />
              <button
                type="button"
                onClick={handleAddCustomSize}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Size
              </button>
            </div>
          </div>

          {error && (
            <p className="text-sm text-red-700" role="alert">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-slate-900 px-5 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap"
            >
              {saving ? 'Saving...' : editingGarment ? 'Save Changes' : 'Add Garment'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
