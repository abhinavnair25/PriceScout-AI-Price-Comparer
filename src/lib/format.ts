import type { CurrencyCode } from '../types';

export function formatPrice(amount: number | null | undefined, currency: CurrencyCode): string {
  if (amount === null || amount === undefined || !Number.isFinite(amount)) return '—';
  return new Intl.NumberFormat(currency === 'INR' ? 'en-IN' : 'en-US', {
    style: 'currency',
    currency,
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatCompactCount(count: number | null | undefined): string {
  if (!count || !Number.isFinite(count)) return '—';
  if (count >= 100000) return `${(count / 1000).toFixed(0)}k`;
  if (count >= 1000) return `${(count / 1000).toFixed(1).replace(/\.0$/, '')}k`;
  return String(count);
}

export function getSafeExternalUrl(raw: string | undefined | null): string | null {
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function getStoreBucket(
  store: string
): 'Flipkart' | 'Amazon' | 'Myntra' | 'Ajio' | 'Nykaa' | 'Purplle' | 'Plum' | 'Tira' | 'Others' {
  const lower = store.toLowerCase();
  if (lower.includes('flipkart')) return 'Flipkart';
  if (lower.includes('amazon')) return 'Amazon';
  if (lower.includes('myntra')) return 'Myntra';
  if (lower.includes('ajio')) return 'Ajio';
  if (lower.includes('nykaa')) return 'Nykaa';
  if (lower.includes('purplle')) return 'Purplle';
  if (lower.includes('plum')) return 'Plum';
  if (lower.includes('tira')) return 'Tira';
  return 'Others';
}

export function formatRelativeDate(isoOrTimestamp: unknown): string {
  let ms: number | null = null;
  if (typeof isoOrTimestamp === 'string') {
    const parsed = Date.parse(isoOrTimestamp);
    if (!Number.isNaN(parsed)) ms = parsed;
  } else if (
    isoOrTimestamp &&
    typeof isoOrTimestamp === 'object' &&
    'toMillis' in isoOrTimestamp &&
    typeof (isoOrTimestamp as { toMillis: unknown }).toMillis === 'function'
  ) {
    ms = (isoOrTimestamp as { toMillis: () => number }).toMillis();
  }
  if (ms === null) return 'Just now';
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 30) return `${diffDay}d ago`;
  return new Date(ms).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

export function sanitizeDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  const ts = Date.now().toString(36);
  return `${prefix}_${ts}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
}
