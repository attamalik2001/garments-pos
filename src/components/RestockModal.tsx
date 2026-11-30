import React, { useEffect, useState } from 'react';
import { Minus, Plus, X } from 'lucide-react';
import { Garment } from '../types';
import { computeTotalStock } from '../lib/validation';

interface RestockModalProps {
  garment: Garment | null;
  onSave: (garment: Garment, nextSizeStock: Record<string, number>) => Promise<void>;
  onClose: () => void;
}

export function RestockModal({ garment, onSave, onClose }: RestockModalProps) {
  const [draftStock, setDraftStock] = useState<Record<string, number>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!garment) return;
    setDraftStock({ ...garment.sizeStock });
  }, [garment]);

  useEffect(() => {
    if (!garment) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [garment, onClose]);

  if (!garment) return null;

  const bumpAll = (delta: number) => {
    const next: Record<string, number> = {};
    for (const sz of garment.sizes) {
      next[sz] = Math.max(0, (draftStock[sz] ?? 0) + delta);
    }
    setDraftStock(next);
  };

  const adjustSize = (sz: string, delta: number) => {
    setDraftStock({
      ...draftStock,
      [sz]: Math.max(0, (draftStock[sz] ?? 0) + delta),
    });
  };

  const nextTotal = computeTotalStock(draftStock);
  const deltaTotal = nextTotal - garment.totalStock;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSave(garment, draftStock);
      onClose();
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
      aria-labelledby="restock-modal-title"
    >
      <div
        className="w-full max-w-md overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <p className="font-mono text-xs text-slate-500">{garment.sku}</p>
            <h2 id="restock-modal-title" className="mt-0.5 text-base font-semibold text-slate-900">
              Adjust Stock · {garment.name}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close restock dialog"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-600">Quick receive all sizes</span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => bumpAll(5)}
                className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                +5 each
              </button>
              <button
                type="button"
                onClick={() => bumpAll(10)}
                className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                +10 each
              </button>
            </div>
          </div>

          <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
            {garment.sizes.map((sz) => {
              const prev = garment.sizeStock[sz] ?? 0;
              const val = draftStock[sz] ?? 0;
              const diff = val - prev;

              return (
                <div
                  key={sz}
                  className="flex items-center justify-between px-4 py-2.5"
                >
                  <div className="flex items-baseline gap-2.5">
                    <span className="w-10 font-display text-sm font-semibold text-slate-900">
                      {sz}
                    </span>
                    <span className="text-xs text-slate-500 tabular-nums">
                      was {prev}
                      {diff !== 0 && (
                        <span
                          className={
                            diff > 0 ? 'ml-1.5 font-medium text-emerald-700' : 'ml-1.5 font-medium text-red-700'
                          }
                        >
                          ({diff > 0 ? `+${diff}` : diff})
                        </span>
                      )}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => adjustSize(sz, -1)}
                      aria-label={`Decrease ${sz}`}
                      className="flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <input
                      type="number"
                      min={0}
                      max={10000}
                      value={val}
                      onChange={(e) =>
                        setDraftStock({
                          ...draftStock,
                          [sz]: Math.max(0, parseInt(e.target.value, 10) || 0),
                        })
                      }
                      className="w-16 rounded-md border border-slate-300 py-1 text-center font-mono text-sm text-slate-900 tabular-nums focus:border-slate-900 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => adjustSize(sz, 1)}
                      aria-label={`Increase ${sz}`}
                      className="flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex items-center justify-between border-t border-slate-200 pt-4">
            <div className="text-sm text-slate-600 tabular-nums">
              New total:{' '}
              <span className="font-mono font-semibold text-slate-900">{nextTotal} units</span>
              {deltaTotal !== 0 && (
                <span
                  className={
                    deltaTotal > 0 ? 'ml-1.5 text-xs text-emerald-700' : 'ml-1.5 text-xs text-red-700'
                  }
                >
                  ({deltaTotal > 0 ? `+${deltaTotal}` : deltaTotal})
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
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
                className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap"
              >
                {saving ? 'Updating...' : 'Save Stock'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
