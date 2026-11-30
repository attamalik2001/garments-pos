import { CurrencySymbol, GarmentCategory } from '../types';

export const GARMENT_CATEGORIES: GarmentCategory[] = [
  'Tops',
  'Bottoms',
  'Outerwear',
  'Dresses',
  'Accessories',
];

export const CURRENCY_OPTIONS: { symbol: CurrencySymbol; label: string }[] = [
  { symbol: '$', label: 'USD ($)' },
  { symbol: '€', label: 'EUR (€)' },
  { symbol: '£', label: 'GBP (£)' },
  { symbol: '₹', label: 'INR (₹)' },
  { symbol: '₱', label: 'PHP (₱)' },
  { symbol: '¥', label: 'JPY (¥)' },
  { symbol: 'A$', label: 'AUD (A$)' },
  { symbol: 'C$', label: 'CAD (C$)' },
  { symbol: 'PKR', label: 'PKR (Pakistani Rupee)' },
];

export const STANDARD_SIZE_PRESETS: Record<string, string[]> = {
  Apparel: ['XS', 'S', 'M', 'L', 'XL', 'XXL'],
  Waist: ['28', '30', '32', '34', '36'],
  'One Size': ['OS'],
};

// Synchronized verbatim with firebase-blueprint.json & firestore.rules
export const SKU_REGEX = /^[A-Z0-9\-_]+$/;
export const ID_REGEX = /^[a-zA-Z0-9_\-]+$/;
export const MAX_SIZES = 12;

export function sanitizeSku(raw: string): string {
  const cleaned = raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9\-_]/g, '')
    .slice(0, 40);
  return cleaned.length >= 2 ? cleaned : `SKU-${Math.floor(1000 + Math.random() * 9000)}`;
}

export function generateSku(category: GarmentCategory): string {
  const prefixMap: Record<GarmentCategory, string> = {
    Tops: 'TOP',
    Bottoms: 'BTM',
    Outerwear: 'OUT',
    Dresses: 'DRS',
    Accessories: 'ACC',
  };
  const num = Math.floor(100 + Math.random() * 900);
  return `${prefixMap[category]}-${num}`;
}

export function generateReceiptNumber(): string {
  const now = new Date();
  const y = String(now.getFullYear()).slice(-2);
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `LL-${y}${m}${d}-${rand}`;
}

export function generateDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 9);
  const ts = Date.now().toString(36);
  return `${prefix}_${ts}_${rand}`.replace(/[^a-zA-Z0-9_\-]/g, '').slice(0, 64);
}

export function clampNumber(val: number, min: number, max: number, decimals = 2): number {
  if (!Number.isFinite(val)) return min;
  const clamped = Math.min(max, Math.max(min, val));
  const factor = Math.pow(10, decimals);
  return Math.round(clamped * factor) / factor;
}

export function clampInt(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.min(max, Math.max(min, Math.round(val)));
}

export function sanitizeText(val: string, maxLen: number): string {
  return val.trim().slice(0, maxLen);
}

export function formatMoney(amount: number, currency: CurrencySymbol = '$'): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const prefix = currency === 'PKR' ? 'PKR ' : currency;
  return `${prefix}${safe.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function buildItemSummary(
  items: { name: string; size: string; qty: number }[]
): string {
  const summary = items
    .map((item) => `${item.name} (${item.size}) ×${item.qty}`)
    .join(', ');
  if (summary.length <= 240) return summary || 'Garment Sale';
  return `${summary.slice(0, 237)}...`;
}

export function computeTotalStock(sizeStock: Record<string, number>): number {
  return Object.values(sizeStock).reduce((sum, n) => sum + clampInt(n, 0, 10000), 0);
}

export function resolveAssetUrl(url: string): string {
  if (!url) return '';
  if (/^https?:\/\//i.test(url) || url.startsWith('data:') || url.startsWith('blob:')) {
    return url;
  }
  const base = import.meta.env.BASE_URL || '/';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  if (url.startsWith('/')) {
    return `${normalizedBase}${url.slice(1)}`;
  }
  return url;
}
