import { useEffect } from 'react';
import { X } from 'lucide-react';
import { CurrencySymbol, Garment } from '../types';
import { formatMoney } from '../lib/validation';
import { GarmentVisual } from './GarmentVisual';

interface SizePickerModalProps {
  garment: Garment | null;
  currency: CurrencySymbol;
  cartQuantities: Record<string, number>;
  onSelectSize: (garment: Garment, size: string) => void;
  onClose: () => void;
}

export function SizePickerModal({
  garment,
  currency,
  cartQuantities,
  onSelectSize,
  onClose,
}: SizePickerModalProps) {
  useEffect(() => {
    if (!garment) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [garment, onClose]);

  if (!garment) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="size-picker-title"
    >
      <div
        className="w-full max-w-md overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 p-5">
          <div className="flex items-center gap-3.5 min-w-0">
            <GarmentVisual
              imageUrl={garment.imageUrl}
              name={garment.name}
              category={garment.category}
              color={garment.color}
              compact
              className="h-14 w-16 shrink-0 rounded-lg"
            />
            <div className="min-w-0">
              <p className="text-xs text-slate-500">
                {garment.category} · {garment.color} ·{' '}
                <span className="font-mono">{garment.sku}</span>
              </p>
              <h2
                id="size-picker-title"
                className="mt-0.5 truncate text-base font-semibold text-slate-900"
              >
                {garment.name}
              </h2>
              <p className="mt-0.5 font-mono text-sm font-semibold text-slate-900 tabular-nums">
                {formatMoney(garment.price, currency)}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close size picker"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5">
          <p className="text-xs font-medium text-slate-600">Select a size to add to ticket</p>
          <div className="mt-3 grid grid-cols-3 gap-2.5">
            {garment.sizes.map((size) => {
              const onHand = garment.sizeStock[size] ?? 0;
              const inCart = cartQuantities[`${garment.id}::${size}`] ?? 0;
              const remaining = Math.max(0, onHand - inCart);
              const disabled = remaining <= 0;
              const isLow = remaining > 0 && remaining <= 2;

              return (
                <button
                  key={size}
                  type="button"
                  disabled={disabled}
                  onClick={() => {
                    onSelectSize(garment, size);
                    onClose();
                  }}
                  className={`flex flex-col items-center justify-center rounded-lg border px-3 py-3 text-center transition-all ${
                    disabled
                      ? 'cursor-not-allowed border-slate-200 bg-slate-50 text-slate-400'
                      : 'border-slate-200 bg-white text-slate-900 hover:border-slate-900 hover:bg-slate-900 hover:text-white active:scale-[0.98]'
                  }`}
                >
                  <span className="font-display text-base font-semibold">{size}</span>
                  <span
                    className={`mt-0.5 text-[11px] tabular-nums ${
                      disabled
                        ? 'text-slate-400'
                        : isLow
                        ? 'text-amber-700 group-hover:text-amber-200'
                        : 'text-slate-500'
                    }`}
                  >
                    {disabled ? 'Out of stock' : `${remaining} left`}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
