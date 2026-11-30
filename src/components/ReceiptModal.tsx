import { useEffect, useState } from 'react';
import { Printer, RotateCcw, X } from 'lucide-react';
import { ReceiptModalData, StoreSettings } from '../types';
import { formatMoney } from '../lib/validation';

interface ReceiptModalProps {
  data: ReceiptModalData | null;
  settings: StoreSettings;
  onClose: () => void;
  onRefund?: (data: ReceiptModalData) => Promise<void>;
}

export function ReceiptModal({ data, settings, onClose, onRefund }: ReceiptModalProps) {
  const [confirmingRefund, setConfirmingRefund] = useState(false);
  const [refunding, setRefunding] = useState(false);

  useEffect(() => {
    setConfirmingRefund(false);
    setRefunding(false);
  }, [data?.transaction.id]);

  useEffect(() => {
    if (!data) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [data, onClose]);

  if (!data) return null;

  const { transaction, items } = data;
  const currency = settings.currency;
  const dateObj = transaction.createdAt ? transaction.createdAt.toDate() : new Date();
  const formattedDate = dateObj.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });

  const paymentLabel =
    transaction.paymentMethod === 'cash'
      ? 'Cash'
      : transaction.paymentMethod === 'card'
      ? 'Card'
      : transaction.paymentMethod === 'credit'
      ? 'Credit (Ledger)'
      : 'Mobile Pay';

  const handleRefundConfirm = async () => {
    if (!onRefund) return;
    setRefunding(true);
    try {
      await onRefund(data);
      setConfirmingRefund(false);
    } finally {
      setRefunding(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="receipt-modal-title"
    >
      <div
        className="flex max-h-[90vh] w-full max-w-md flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="no-print flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div>
            <h2 id="receipt-modal-title" className="text-base font-semibold text-slate-900">
              Sale Receipt
            </h2>
            <p className="font-mono text-xs text-slate-500">{transaction.receiptNumber}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close receipt"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div id="printable-receipt" className="overflow-y-auto px-6 py-6">
          <div className="text-center">
            <p className="font-display text-lg font-bold text-slate-900">{settings.storeName}</p>
            {settings.address && (
              <p className="mt-0.5 text-xs text-slate-500">{settings.address}</p>
            )}
            {settings.phone && <p className="text-xs text-slate-500">{settings.phone}</p>}
          </div>

          <div className="my-4 border-y border-dashed border-slate-300 py-3 text-xs text-slate-600">
            <div className="flex justify-between">
              <span>Receipt</span>
              <span className="font-mono font-medium text-slate-900">
                {transaction.receiptNumber}
              </span>
            </div>
            <div className="mt-1 flex justify-between">
              <span>Date</span>
              <span className="tabular-nums">{formattedDate}</span>
            </div>
            <div className="mt-1 flex justify-between">
              <span>Payment</span>
              <span>{paymentLabel}</span>
            </div>
            {transaction.customerName && (
              <div className="mt-1 flex justify-between">
                <span>Customer</span>
                <span className="font-medium text-slate-900">{transaction.customerName}</span>
              </div>
            )}
            <div className="mt-1 flex justify-between">
              <span>Status</span>
              <span
                className={
                  transaction.status === 'refunded'
                    ? 'font-medium text-red-700'
                    : 'font-medium text-emerald-700'
                }
              >
                {transaction.status === 'refunded' ? 'Refunded' : 'Paid'}
              </span>
            </div>
          </div>

          <div className="space-y-2.5">
            {items.map((item) => (
              <div key={item.id} className="flex items-start justify-between gap-3 text-sm">
                <div className="min-w-0">
                  <p className="font-medium text-slate-900">{item.name}</p>
                  <p className="text-xs text-slate-500 tabular-nums">
                    Size {item.size} · {item.color} · {item.qty} ×{' '}
                    {formatMoney(item.unitPrice, currency)}
                  </p>
                </div>
                <span className="shrink-0 font-mono text-sm text-slate-900 tabular-nums">
                  {formatMoney(item.lineTotal, currency)}
                </span>
              </div>
            ))}
          </div>

          <div className="mt-5 space-y-1.5 border-t border-dashed border-slate-300 pt-4 text-sm">
            <div className="flex justify-between text-slate-600">
              <span>Subtotal</span>
              <span className="font-mono tabular-nums">
                {formatMoney(transaction.subtotal, currency)}
              </span>
            </div>
            {transaction.discountAmount > 0 && (
              <div className="flex justify-between text-emerald-700">
                <span>
                  Discount
                  {transaction.discountType === 'percent' ? ` (${transaction.discountValue}%)` : ''}
                </span>
                <span className="font-mono tabular-nums">
                  -{formatMoney(transaction.discountAmount, currency)}
                </span>
              </div>
            )}
            <div className="flex justify-between text-slate-600">
              <span>Tax ({transaction.taxRate}%)</span>
              <span className="font-mono tabular-nums">
                {formatMoney(transaction.taxAmount, currency)}
              </span>
            </div>
            <div className="flex justify-between border-t border-slate-200 pt-2.5 text-base font-semibold text-slate-900">
              <span>Total</span>
              <span className="font-mono tabular-nums">
                {formatMoney(transaction.total, currency)}
              </span>
            </div>
            {transaction.paymentMethod === 'cash' && (
              <>
                <div className="flex justify-between pt-1 text-xs text-slate-600">
                  <span>Cash Tendered</span>
                  <span className="font-mono tabular-nums">
                    {formatMoney(transaction.amountTendered, currency)}
                  </span>
                </div>
                <div className="flex justify-between text-xs font-medium text-slate-900">
                  <span>Change Due</span>
                  <span className="font-mono tabular-nums">
                    {formatMoney(transaction.changeDue, currency)}
                  </span>
                </div>
              </>
            )}
          </div>

          {settings.receiptFooter && (
            <p className="mt-6 border-t border-slate-100 pt-4 text-center text-xs leading-relaxed text-slate-500">
              {settings.receiptFooter}
            </p>
          )}
        </div>

        <div className="no-print border-t border-slate-200 bg-slate-50 px-5 py-4">
          {confirmingRefund ? (
            <div className="flex items-center justify-between gap-3">
              <p className="text-xs text-slate-700">
                Refund sale and restore {transaction.itemCount} item(s) to stock?
              </p>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setConfirmingRefund(false)}
                  disabled={refunding}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleRefundConfirm}
                  disabled={refunding}
                  className="rounded-lg bg-red-700 px-3 py-2 text-xs font-medium text-white hover:bg-red-800 disabled:opacity-60 whitespace-nowrap"
                >
                  {refunding ? 'Refunding...' : 'Confirm Refund'}
                </button>
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-3">
              {onRefund && transaction.status === 'completed' ? (
                <button
                  type="button"
                  onClick={() => setConfirmingRefund(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-red-700 transition-colors hover:bg-red-50 whitespace-nowrap shrink-0"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Refund &amp; Restock
                </button>
              ) : (
                <div />
              )}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-800 transition-colors hover:bg-slate-100 whitespace-nowrap shrink-0"
                >
                  <Printer className="h-3.5 w-3.5" />
                  Print Receipt
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0"
                >
                  Done
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
