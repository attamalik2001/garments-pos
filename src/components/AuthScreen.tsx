import { useState } from 'react';
import { signInWithPopup } from 'firebase/auth';
import { ArrowRight, CheckCircle2, Layers, ReceiptText, Shirt } from 'lucide-react';
import { auth, googleProvider } from '../lib/firebase';
import { resolveAssetUrl } from '../lib/validation';

export function AuthScreen() {
  const [signingIn, setSigningIn] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSignIn = async () => {
    setSigningIn(true);
    setError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to sign in right now.';
      if (!msg.includes('popup-closed-by-user')) {
        setError('Sign-in was interrupted. Please allow popups and try again.');
      }
    } finally {
      setSigningIn(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f8f9fa] text-slate-900">
      <div className="mx-auto grid min-h-screen max-w-6xl grid-cols-1 items-stretch lg:grid-cols-12">
        <div className="flex flex-col justify-between p-8 sm:p-12 lg:col-span-6 lg:p-16">
          <div>
            <span className="font-display text-lg font-bold tracking-tight text-slate-900">
              Loom &amp; Ledger
            </span>
          </div>

          <div className="my-12 max-w-md">
            <p className="text-xs font-medium text-slate-500">
              Retail POS · Apparel &amp; Garment Shops
            </p>
            <h1 className="mt-3 font-display text-4xl font-bold tracking-tight text-slate-900 [text-wrap:balance] sm:text-5xl">
              Quick checkout and clear size-level stock.
            </h1>
            <p className="mt-4 text-base leading-relaxed text-slate-600">
              Ring up garments in seconds, manage sizes and colorways in one table, and keep every
              sale and restock synced automatically to your shop ledger.
            </p>

            <div className="mt-8 space-y-3 border-t border-slate-200 pt-6 text-sm text-slate-700">
              <div className="flex items-center gap-3">
                <Shirt className="h-4 w-4 shrink-0 text-slate-500" />
                <span>Per-size stock tracking (XS–XXL, waist sizes, one size)</span>
              </div>
              <div className="flex items-center gap-3">
                <ReceiptText className="h-4 w-4 shrink-0 text-slate-500" />
                <span>Fast cash, card, and mobile checkout with printable receipts</span>
              </div>
              <div className="flex items-center gap-3">
                <Layers className="h-4 w-4 shrink-0 text-slate-500" />
                <span>Park fitting-room carts and process instant inventory refunds</span>
              </div>
            </div>

            <div className="mt-9">
              <button
                type="button"
                onClick={handleSignIn}
                disabled={signingIn}
                className="inline-flex w-full items-center justify-center gap-3 rounded-lg bg-slate-900 px-6 py-3.5 text-sm font-medium text-white transition-colors hover:bg-slate-800 disabled:opacity-60 sm:w-auto whitespace-nowrap shrink-0"
              >
                <span>{signingIn ? 'Opening Google Sign-In...' : 'Sign in with Google'}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
              {error && (
                <p className="mt-3 text-sm text-red-700" role="alert">
                  {error}
                </p>
              )}
              <p className="mt-3 flex items-center gap-1.5 text-xs text-slate-500">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" />
                <span>Your inventory and transaction records stay private to your account.</span>
              </p>
            </div>
          </div>

          <p className="text-xs text-slate-500">
            Loom &amp; Ledger Point of Sale · Ready for barcode scanners and thermal receipts
          </p>
        </div>

        <div className="hidden bg-[#eceff2] p-12 lg:col-span-6 lg:flex lg:flex-col lg:justify-center">
          <div className="grid grid-cols-2 gap-4">
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              <img
                src={resolveAssetUrl('/src/assets/images/garment_chore_jacket_1796060148446.jpg')}
                alt="Olive heavyweight twill chore jacket"
                referrerPolicy="no-referrer"
                className="aspect-[4/3] w-full object-cover"
              />
              <div className="p-3.5">
                <p className="text-xs text-slate-500">Outerwear · OUT-101</p>
                <div className="mt-1 flex items-baseline justify-between gap-2">
                  <p className="truncate text-sm font-semibold text-slate-900">
                    Twill Chore Jacket
                  </p>
                  <span className="font-mono text-sm font-medium text-slate-900 tabular-nums">
                    $128.00
                  </span>
                </div>
              </div>
            </div>

            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              <img
                src={resolveAssetUrl('/src/assets/images/garment_oxford_shirt_1796060148676.jpg')}
                alt="White organic cotton Oxford shirt"
                referrerPolicy="no-referrer"
                className="aspect-[4/3] w-full object-cover"
              />
              <div className="p-3.5">
                <p className="text-xs text-slate-500">Tops · TOP-204</p>
                <div className="mt-1 flex items-baseline justify-between gap-2">
                  <p className="truncate text-sm font-semibold text-slate-900">
                    Cotton Oxford Shirt
                  </p>
                  <span className="font-mono text-sm font-medium text-slate-900 tabular-nums">
                    $74.00
                  </span>
                </div>
              </div>
            </div>

            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              <img
                src={resolveAssetUrl('/src/assets/images/garment_selvedge_denim_1796060148523.jpg')}
                alt="Indigo raw selvedge denim"
                referrerPolicy="no-referrer"
                className="aspect-[4/3] w-full object-cover"
              />
              <div className="p-3.5">
                <p className="text-xs text-slate-500">Bottoms · BTM-309</p>
                <div className="mt-1 flex items-baseline justify-between gap-2">
                  <p className="truncate text-sm font-semibold text-slate-900">
                    Selvedge Straight Denim
                  </p>
                  <span className="font-mono text-sm font-medium text-slate-900 tabular-nums">
                    $145.00
                  </span>
                </div>
              </div>
            </div>

            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              <img
                src={resolveAssetUrl('/src/assets/images/garment_linen_dress_1796060150360.jpg')}
                alt="Slate blue belted midi linen dress"
                referrerPolicy="no-referrer"
                className="aspect-[4/3] w-full object-cover"
              />
              <div className="p-3.5">
                <p className="text-xs text-slate-500">Dresses · DRS-402</p>
                <div className="mt-1 flex items-baseline justify-between gap-2">
                  <p className="truncate text-sm font-semibold text-slate-900">
                    Belted Linen Dress
                  </p>
                  <span className="font-mono text-sm font-medium text-slate-900 tabular-nums">
                    $118.00
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
