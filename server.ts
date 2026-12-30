import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === 'production';

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

const ALLOWED_IMAGE_MIMES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
]);

const PRIVATE_HOST_PATTERNS = [
  /^localhost$/i,
  /\.local$/i,
  /\.internal$/i,
  /^127\./,
  /^10\./,
  /^192\.168\./,
  /^169\.254\./,
  /^0\./,
  /^172\.(1[6-9]|2\d|3[0-1])\./,
  /^\[?::1\]?$/,
  /^\[?fe80:/i,
  /^\[?fc00:/i,
  /^\[?fd/i,
];

function sanitizeHttpUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 2048) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    const hostname = parsed.hostname;
    if (!hostname) return null;
    if (PRIVATE_HOST_PATTERNS.some((pattern) => pattern.test(hostname))) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

function buildStoreSearchUrl(store: string, query: string, currency: 'INR' | 'USD'): string {
  const q = encodeURIComponent(query.slice(0, 140));
  const lower = store.toLowerCase();
  if (lower.includes('flipkart')) return `https://www.flipkart.com/search?q=${q}`;
  if (lower.includes('amazon')) {
    return currency === 'INR'
      ? `https://www.amazon.in/s?k=${q}`
      : `https://www.amazon.com/s?k=${q}`;
  }
  if (lower.includes('myntra')) return `https://www.myntra.com/${encodeURIComponent(query.trim().toLowerCase().replace(/\s+/g, '-').slice(0, 100))}`;
  if (lower.includes('ajio')) return `https://www.ajio.com/search/?text=${q}`;
  if (lower.includes('croma')) return `https://www.croma.com/searchB?q=${q}%3Arelevance`;
  if (lower.includes('reliance')) return `https://www.reliancedigital.in/search?q=${q}`;
  if (lower.includes('tata') || lower.includes('cliq')) return `https://www.tatacliq.com/search/?searchCategory=all&text=${q}`;
  if (lower.includes('nykaa')) return `https://www.nykaa.com/search/result/?q=${q}`;
  if (lower.includes('purplle')) return `https://www.purplle.com/search?q=${q}`;
  if (lower.includes('plum')) return `https://plumgoodness.com/search?q=${q}`;
  if (lower.includes('tira')) return `https://www.tirabeauty.com/products/?q=${q}`;
  if (lower.includes('sephora')) return `https://sephora.in/search?q=${q}`;
  if (lower.includes('minimalist')) return `https://beminimalist.co/search?q=${q}`;
  if (lower.includes('dot & key') || lower.includes('dotandkey')) return `https://www.dotandkey.com/search?q=${q}`;
  if (lower.includes('foxtale')) return `https://foxtale.in/search?q=${q}`;
  if (lower.includes('mamaearth')) return `https://mamaearth.in/product-search?search=${q}`;
  if (lower.includes('sugar')) return `https://in.sugarcosmetics.com/search?q=${q}`;
  if (lower.includes('smytten')) return `https://smytten.com/search?search_query=${q}`;
  if (lower.includes('foxy')) return `https://www.foxy.in/search?q=${q}`;
  if (lower.includes('maccaron')) return `https://maccaron.in/en/search/?q=${q}`;
  if (lower.includes('vijay')) return `https://www.vijaysales.com/search/${q}`;
  if (lower.includes('best buy') || lower.includes('bestbuy')) return `https://www.bestbuy.com/site/searchpage.jsp?st=${q}`;
  if (lower.includes('walmart')) return `https://www.walmart.com/search?q=${q}`;
  if (lower.includes('target')) return `https://www.target.com/s?searchTerm=${q}`;
  return `https://www.google.com/search?tbm=shop&q=${q}`;
}

function parseJsonFromModelText(text: string): Record<string, unknown> | null {
  const cleaned = text.trim();
  if (!cleaned) return null;

  // Try direct parse first
  try {
    const parsed = JSON.parse(cleaned);
    if (parsed && typeof parsed === 'object') return parsed as Record<string, unknown>;
  } catch {
    // continue
  }

  // Try extracting fenced JSON block
  const fenceMatch = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenceMatch?.[1]) {
    try {
      const parsed = JSON.parse(fenceMatch[1].trim());
      if (parsed && typeof parsed === 'object') return parsed as Record<string, unknown>;
    } catch {
      // continue
    }
  }

  // Try slicing from first { to last }
  const firstBrace = cleaned.indexOf('{');
  const lastBrace = cleaned.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    try {
      const parsed = JSON.parse(cleaned.slice(firstBrace, lastBrace + 1));
      if (parsed && typeof parsed === 'object') return parsed as Record<string, unknown>;
    } catch {
      // continue
    }
  }

  return null;
}

function extractGroundedSources(interaction: {
  steps?: Array<{
    type?: string;
    content?: Array<{
      type?: string;
      annotations?: Array<{
        type?: string;
        url?: string;
        title?: string;
      }>;
    }>;
  }>;
}): Array<{ url: string; title: string }> {
  const seen = new Set<string>();
  const sources: Array<{ url: string; title: string }> = [];
  for (const step of interaction.steps ?? []) {
    if (step.type === 'model_output') {
      for (const block of step.content ?? []) {
        if (block.type === 'text') {
          for (const ann of block.annotations ?? []) {
            if (ann.type === 'url_citation' && ann.url) {
              const safe = sanitizeHttpUrl(ann.url);
              if (safe && !seen.has(safe)) {
                seen.add(safe);
                let label = (ann.title ?? '').trim();
                if (!label) {
                  try {
                    label = new URL(safe).hostname.replace(/^www\./, '');
                  } catch {
                    label = 'Source';
                  }
                }
                sources.push({ url: safe, title: label.slice(0, 120) });
              }
            }
          }
        }
      }
    }
  }
  return sources.slice(0, 20);
}

function toPositiveNumber(val: unknown): number | null {
  if (typeof val === 'number' && Number.isFinite(val) && val > 0) {
    return Math.round(val);
  }
  if (typeof val === 'string') {
    const num = Number(val.replace(/[^\d.]/g, ''));
    if (Number.isFinite(num) && num > 0) return Math.round(num);
  }
  return null;
}

function toNullableNumber(val: unknown): number | null {
  if (typeof val === 'number' && Number.isFinite(val) && val >= 0) return val;
  if (typeof val === 'string') {
    const num = Number(val.replace(/[^\d.]/g, ''));
    if (Number.isFinite(num) && num >= 0) return num;
  }
  return null;
}

function findMatchingGroundedUrl(
  store: string,
  candidateUrl: unknown,
  sources: Array<{ url: string; title: string }>
): string | null {
  const safeCandidate = sanitizeHttpUrl(candidateUrl);
  if (safeCandidate) {
    return safeCandidate;
  }
  const token = store.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (!token) return null;
  const matched = sources.find((s) => {
    try {
      const host = new URL(s.url).hostname.toLowerCase().replace(/[^a-z0-9]/g, '');
      return host.includes(token) || token.includes(host.replace(/com|in|co/g, ''));
    } catch {
      return false;
    }
  });
  return matched ? matched.url : null;
}

const SEARCH_CACHE_TTL_MS = 10 * 60 * 1000;
const SEARCH_CACHE_MAX_ENTRIES = 60;
const searchCache = new Map<string, { expiresAt: number; payload: Record<string, unknown> }>();

function getCachedSearch(key: string): Record<string, unknown> | null {
  const entry = searchCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    searchCache.delete(key);
    return null;
  }
  return entry.payload;
}

function setCachedSearch(key: string, payload: Record<string, unknown>) {
  if (searchCache.size >= SEARCH_CACHE_MAX_ENTRIES) {
    const oldestKey = searchCache.keys().next().value;
    if (oldestKey) searchCache.delete(oldestKey);
  }
  searchCache.set(key, {
    expiresAt: Date.now() + SEARCH_CACHE_TTL_MS,
    payload,
  });
}

const BEAUTY_KEYWORDS = [
  'nykaa', 'purplle', 'plum', 'tira', 'sephora', 'smytten', 'foxy', 'maccaron',
  'minimalist', 'foxtale', 'dot & key', 'dot and key', 'mamaearth', 'sugar cosmetics',
  'cetaphil', 'cerave', 'neutrogena', 'loreal', "l'oreal", 'maybelline', 'lakme',
  'garnier', 'nivea', 'vaseline', 'ponds', 'olay', 'clinique', 'ordinary',
  'serum', 'moisturizer', 'moisturiser', 'sunscreen', 'spf', 'cleanser', 'face wash',
  'facewash', 'toner', 'essence', 'retinol', 'niacinamide', 'vitamin c', 'salicylic',
  'hyaluronic', 'aha', 'bha', 'cream', 'lotion', 'body wash', 'body lotion', 'mist',
  'perfume', 'fragrance', 'eau de', 'deodorant', 'shampoo', 'conditioner', 'hair mask',
  'hair oil', 'lipstick', 'lip gloss', 'lip balm', 'foundation', 'concealer', 'mascara',
  'kajal', 'eyeliner', 'eyeshadow', 'blush', 'compact', 'primer', 'skincare', 'makeup',
  'cosmetic', 'beauty', 'scrub', 'sheet mask', 'peel', 'tint', 'bb cream', 'cc cream',
];

function isBeautyQuery(text: string, url?: string | null): boolean {
  const combined = `${text} ${url ?? ''}`.toLowerCase();
  return BEAUTY_KEYWORDS.some((kw) => combined.includes(kw));
}

function isRateLimitError(err: unknown): boolean {
  const rawMessage = err instanceof Error ? err.message : String(err);
  return (
    rawMessage.includes('RESOURCE_EXHAUSTED') ||
    rawMessage.includes('429') ||
    rawMessage.toLowerCase().includes('quota') ||
    rawMessage.toLowerCase().includes('rate limit')
  );
}

function isPlanQuotaExhausted(err: unknown): boolean {
  const rawMessage = (err instanceof Error ? err.message : String(err)).toLowerCase();
  return (
    rawMessage.includes('exceeded your current quota') ||
    rawMessage.includes('plan and billing')
  );
}

function buildDirectStoreLinks(
  query: string,
  currency: 'INR' | 'USD',
  beautyMode: boolean
): Array<{ store: string; url: string }> {
  const q = query.trim();
  if (!q) return [];
  const stores =
    currency === 'INR'
      ? beautyMode
        ? ['Nykaa', 'Purplle', 'Plum Goodness', 'Tira', 'Myntra', 'Amazon.in', 'Flipkart', 'Ajio']
        : ['Flipkart', 'Amazon.in', 'Myntra', 'Ajio', 'Nykaa', 'Purplle', 'Croma', 'Reliance Digital']
      : ['Amazon.com', 'Best Buy', 'Walmart', 'Target'];
  return stores.map((store) => ({
    store,
    url: buildStoreSearchUrl(store, q, currency),
  }));
}

const GROUNDING_COOLDOWN_MS = 15 * 60 * 1000;
let googleSearchBlockedUntil = 0;

function isGroundingInCooldown(): boolean {
  return Date.now() < googleSearchBlockedUntil;
}

function tripGroundingCooldown() {
  googleSearchBlockedUntil = Date.now() + GROUNDING_COOLDOWN_MS;
}

function clearGroundingCooldown() {
  googleSearchBlockedUntil = 0;
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms);
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

async function runGroundedInteraction(params: {
  input: unknown;
  systemInstruction: string;
  tools: Array<{ type: 'google_search' } | { type: 'url_context' }>;
  forceLive?: boolean;
}) {
  if (params.forceLive) {
    clearGroundingCooldown();
  }
  const usesSearch = params.tools.some((t) => t.type === 'google_search');
  if (usesSearch && isGroundingInCooldown()) {
    const err = new Error('429 You exceeded your current quota, please check your plan and billing details.');
    throw err;
  }

  try {
    const call = ai.interactions.create({
      model: 'gemini-helium',
      input: params.input as never,
      system_instruction: params.systemInstruction,
      tools: params.tools,
      generation_config: { thinking_level: 'low' },
      store: false,
    });
    // Fail fast if google_search hangs retrying a 429 on free tier
    return await (usesSearch ? withTimeout(call, 14000, 'Live search') : call);
  } catch (primaryErr) {
    if (usesSearch && isPlanQuotaExhausted(primaryErr)) {
      tripGroundingCooldown();
      throw primaryErr;
    }
    const rawMsg = primaryErr instanceof Error ? primaryErr.message : String(primaryErr);
    if (usesSearch && rawMsg.includes('timed out')) {
      tripGroundingCooldown();
      throw primaryErr;
    }
    if (isRateLimitError(primaryErr) && !isPlanQuotaExhausted(primaryErr)) {
      console.warn('Primary model hit transient rate limit; retrying with gemini-3.5-flash-lite.');
      await new Promise((resolve) => setTimeout(resolve, 900));
      return ai.interactions.create({
        model: 'gemini-3.5-flash-lite',
        input: params.input as never,
        system_instruction: params.systemInstruction,
        tools: params.tools,
        generation_config: { thinking_level: 'minimal' },
        store: false,
      });
    }
    throw primaryErr;
  }
}

async function runReferenceEstimateInteraction(params: {
  input: unknown;
  systemInstruction: string;
  includeUrlContext: boolean;
}) {
  return ai.interactions.create({
    model: params.includeUrlContext ? 'gemini-helium' : 'gemini-3.5-flash-lite',
    input: params.input as never,
    system_instruction: params.systemInstruction,
    ...(params.includeUrlContext ? { tools: [{ type: 'url_context' as const }] } : {}),
    generation_config: { thinking_level: params.includeUrlContext ? 'low' : 'minimal' },
    store: false,
  });
}

function extractGeminiErrorMessage(err: unknown): { status: number; message: string; code?: string } {
  const rawMessage = err instanceof Error ? err.message : String(err);
  console.error('Gemini search error:', rawMessage.slice(0, 300));
  if (rawMessage.includes('API_KEY_INVALID') || rawMessage.includes('PERMISSION_DENIED') || rawMessage.includes('403')) {
    return {
      status: 403,
      message: 'Please check that your Gemini API key is configured correctly in Settings > Secrets.',
    };
  }
  if (isPlanQuotaExhausted(err)) {
    return {
      status: 429,
      code: 'SEARCH_QUOTA_EXHAUSTED',
      message:
        'Live Google Search quota is exhausted on your current API key plan. Free-tier daily quotas reset around midnight Pacific (1:30 PM IST), or you can switch to a billing-enabled API key in Settings > Secrets for immediate live price comparisons.',
    };
  }
  if (isRateLimitError(err)) {
    return {
      status: 429,
      code: 'RATE_LIMITED',
      message: 'Temporary rate limit reached. Please wait about 60 seconds and try again.',
    };
  }
  return {
    status: 500,
    message: 'Unable to complete the live store search right now. Please try again in a moment.',
  };
}

function normalizeStoreName(store: string): string {
  const s = store.trim();
  const lower = s.toLowerCase();
  if (lower.includes('flipkart')) return 'Flipkart';
  if (lower.includes('amazon.in') || (lower.includes('amazon') && !lower.includes('amazon.com'))) return 'Amazon.in';
  if (lower.includes('amazon.com')) return 'Amazon.com';
  if (lower.includes('myntra')) return 'Myntra';
  if (lower.includes('ajio')) return 'Ajio';
  if (lower.includes('nykaa')) return 'Nykaa';
  if (lower.includes('purplle')) return 'Purplle';
  if (lower.includes('plum')) return 'Plum Goodness';
  if (lower.includes('tira')) return 'Tira';
  if (lower.includes('sephora')) return 'Sephora India';
  if (lower.includes('minimalist')) return 'Minimalist';
  if (lower.includes('dot & key') || lower.includes('dotandkey')) return 'Dot & Key';
  if (lower.includes('foxtale')) return 'Foxtale';
  if (lower.includes('mamaearth')) return 'Mamaearth';
  if (lower.includes('sugar')) return 'Sugar Cosmetics';
  if (lower.includes('smytten')) return 'Smytten';
  if (lower.includes('foxy')) return 'Foxy';
  if (lower.includes('maccaron')) return 'Maccaron';
  if (lower.includes('croma')) return 'Croma';
  if (lower.includes('reliance')) return 'Reliance Digital';
  if (lower.includes('tata') || lower.includes('cliq')) return 'Tata CLiQ';
  if (lower.includes('vijay sales')) return 'Vijay Sales';
  if (lower.includes('meesho')) return 'Meesho';
  return s.slice(0, 60) || 'Online Store';
}

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '6mb' }));

app.post('/api/search', async (req: Request, res: Response) => {
  try {
    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error: 'Live search is not configured yet. Please check Settings > Secrets.',
      });
      return;
    }

    const body = req.body as Record<string, unknown>;
    const mode = body.mode === 'image' || body.mode === 'url' ? body.mode : 'text';
    const currency: 'INR' | 'USD' = body.currency === 'USD' ? 'USD' : 'INR';
    const forceLive = body.forceLive === true;
    const rawQuery = typeof body.query === 'string' ? body.query.trim().slice(0, 300) : '';
    const rawUrl = typeof body.url === 'string' ? body.url.trim().slice(0, 2048) : '';
    const rawImageBase64 = typeof body.imageBase64 === 'string' ? body.imageBase64.trim() : '';
    const rawImageMime = typeof body.imageMimeType === 'string' ? body.imageMimeType.trim().toLowerCase() : '';

    let safeInputUrl: string | null = null;

    if (mode === 'text' && !rawQuery) {
      res.status(400).json({ error: 'Please enter a product name to search.' });
      return;
    }

    if (mode === 'url') {
      safeInputUrl = sanitizeHttpUrl(rawUrl);
      if (!safeInputUrl) {
        res.status(400).json({ error: 'Please enter a valid public product link starting with https:// or http://.' });
        return;
      }
    }

    if (mode === 'image') {
      if (!rawImageBase64 || !ALLOWED_IMAGE_MIMES.has(rawImageMime)) {
        res.status(400).json({ error: 'Please upload a valid JPEG, PNG, WebP, or GIF product photo.' });
        return;
      }
      if (rawImageBase64.length > 5_600_000) {
        res.status(400).json({ error: 'Please upload a product photo smaller than 4 MB.' });
        return;
      }
    }

    const cacheKey =
      mode === 'text'
        ? `text:${currency}:${rawQuery.toLowerCase()}`
        : mode === 'url' && safeInputUrl
          ? `url:${currency}:${safeInputUrl}:${rawQuery.toLowerCase()}`
          : null;

    if (cacheKey && !forceLive) {
      const cached = getCachedSearch(cacheKey);
      if (cached) {
        res.json(cached);
        return;
      }
    }

    const beautyMode = isBeautyQuery(rawQuery, safeInputUrl);
    const storeList =
      currency === 'INR'
        ? beautyMode
          ? 'Nykaa, Purplle, Plum Goodness, Tira, Myntra, Ajio, Amazon.in, Flipkart, Smytten, Foxy, Sephora India, Minimalist, Dot & Key, Foxtale, and official brand stores'
          : 'Flipkart, Amazon.in, Myntra, Ajio, Nykaa, Purplle, Plum Goodness, Tira, Croma, Reliance Digital, Tata CLiQ, Vijay Sales, Meesho, and official brand stores'
        : 'Amazon.com, Sephora, Ulta, Best Buy, Walmart, Target, Nykaa, and official brand stores';

    const currencySymbol = currency === 'INR' ? 'INR (₹)' : 'USD ($)';

    const schemaGuide = `Return ONLY a single valid JSON object (no markdown commentary) with:
{
  "product": {
    "title": "Exact full product name",
    "brand": "Brand name",
    "category": "Short category",
    "keyFeatures": ["feature 1", "feature 2", "feature 3"],
    "summary": "1 concise sentence on product and price spread",
    "typicalMrp": 1999
  },
  "listings": [
    {
      "store": "Nykaa",
      "productTitle": "Exact listing title",
      "price": 499,
      "originalPrice": 699,
      "inStock": true,
      "accessible": true,
      "deliveryEstimate": "2-4 days",
      "sellerRating": 4.5,
      "reviewCount": 8200,
      "bankOffer": "Short offer or null",
      "url": "https://direct-url-if-found",
      "notes": "Short detail"
    }
  ],
  "alternatives": [
    {
      "title": "Different product with same core features and MORE reviews",
      "brand": "Brand name",
      "estimatedPrice": 449,
      "rating": 4.6,
      "reviewCount": 19400,
      "bestStore": "Purplle",
      "url": "https://direct-url-if-found",
      "sharedFeatures": ["feature 1", "feature 2"],
      "whyBetter": "Short concrete reason why this is better"
    }
  ]
}`;

    const systemInstruction = `You are a fast, accurate live e-commerce price comparison analyst.
Use Google Search${mode === 'url' ? ' and URL context' : ''} to find current prices in ${currencySymbol} across ${storeList}.
Rules:
1. Return 4 to 6 store listings matching the product category (for skincare/beauty/haircare/makeup always include Nykaa, Purplle, Plum Goodness, Tira, Myntra, Amazon.in, or Flipkart as applicable; for fashion include Myntra/Ajio/Flipkart/Amazon; for electronics include Amazon/Flipkart/Croma/Reliance Digital).
2. Set "accessible": true only if in stock and easily purchasable from a major retailer.
3. Use real numeric prices in ${currency}; null if optional fields are unknown.
4. Return 2 to 3 "alternatives": different products with matching features and MORE reviews (prefer equal/better rating or lower price).
5. Prefer real URLs from search results. Be concise.
6. ${schemaGuide}`;

    const tools: Array<{ type: 'google_search' } | { type: 'url_context' }> = [
      { type: 'google_search' },
    ];
    if (mode === 'url') {
      tools.push({ type: 'url_context' });
    }

    const promptText =
      mode === 'url'
        ? `Check ${safeInputUrl}. Identify the product and compare current lowest prices in ${currencySymbol} across ${storeList}, prioritizing cheapest accessible stock plus 2-3 higher-reviewed alternatives.${rawQuery ? ` Note: ${rawQuery}` : ''}`
        : mode === 'image'
          ? `Identify this product and compare current lowest prices in ${currencySymbol} across ${storeList}, prioritizing cheapest accessible stock plus 2-3 higher-reviewed alternatives.${rawQuery ? ` Clue: ${rawQuery}` : ''}`
          : `Compare current lowest prices in ${currencySymbol} for "${rawQuery}" across ${storeList}, prioritizing cheapest accessible stock plus 2-3 higher-reviewed alternatives.`;

    const inputContent =
      mode === 'image'
        ? [
            {
              type: 'image' as const,
              mime_type: rawImageMime,
              data: rawImageBase64,
            },
            {
              type: 'text' as const,
              text: promptText,
            },
          ]
        : promptText;

    let dataMode: 'live' | 'estimated' = 'live';
    let dataNotice: string | undefined;
    let interaction;

    try {
      interaction = await runGroundedInteraction({
        input: inputContent,
        systemInstruction,
        tools,
        forceLive,
      });
    } catch (searchErr) {
      const errMsg = searchErr instanceof Error ? searchErr.message : String(searchErr);
      if (isPlanQuotaExhausted(searchErr) || errMsg.includes('timed out')) {
        console.warn('Google Search grounding unavailable on current plan; serving clearly labeled reference estimates.');
        dataMode = 'estimated';
        dataNotice =
          'Reference estimates shown because live Google Search quota is unavailable on your current API plan. Click any store link to verify the live checkout price, or switch to a billing-enabled API key in Settings > Secrets for live search.';

        const estimateSystemInstruction = `You are a helpful e-commerce price comparison analyst.
Live Google Search is currently unavailable, so provide realistic REFERENCE price estimates in ${currencySymbol} based on typical Indian/global MRP and standard marketplace discounting across ${storeList}.
Rules:
1. Return 4 to 6 store listings matching the product category (for skincare/beauty/haircare/makeup always include Nykaa, Purplle, Plum Goodness, Tira, Myntra, Amazon.in, or Flipkart as applicable; for fashion include Myntra/Ajio/Flipkart/Amazon; for electronics include Amazon/Flipkart/Croma/Reliance Digital).
2. Set "accessible": true for major in-stock retailers.
3. Leave "url": "" (the server builds real verified store search links).
4. Return 2 to 3 "alternatives": real, well-known different products with matching features and MORE reviews.
5. Keep summary concise and clearly mention these are typical retail price estimates.
6. ${schemaGuide}`;

        interaction = await runReferenceEstimateInteraction({
          input: inputContent,
          systemInstruction: estimateSystemInstruction,
          includeUrlContext: mode === 'url',
        });
      } else {
        throw searchErr;
      }
    }

    const sources = extractGroundedSources(interaction as Parameters<typeof extractGroundedSources>[0]);
    const parsed = parseJsonFromModelText(interaction.output_text ?? '');

    if (!parsed) {
      res.status(502).json({
        error: 'Could not extract structured price listings for that item. Try a more specific product name or clearer photo.',
      });
      return;
    }

    const rawProduct = (parsed.product ?? {}) as Record<string, unknown>;
    const productTitle =
      typeof rawProduct.title === 'string' && rawProduct.title.trim()
        ? rawProduct.title.trim().slice(0, 180)
        : rawQuery || 'Identified Product';
    const productBrand =
      typeof rawProduct.brand === 'string' && rawProduct.brand.trim()
        ? rawProduct.brand.trim().slice(0, 80)
        : 'Various';
    const productCategory =
      typeof rawProduct.category === 'string' && rawProduct.category.trim()
        ? rawProduct.category.trim().slice(0, 60)
        : 'Product';
    const keyFeatures = Array.isArray(rawProduct.keyFeatures)
      ? rawProduct.keyFeatures
          .filter((f): f is string => typeof f === 'string' && f.trim().length > 0)
          .map((f) => f.trim().slice(0, 100))
          .slice(0, 6)
      : [];
    const summary =
      typeof rawProduct.summary === 'string' && rawProduct.summary.trim()
        ? rawProduct.summary.trim().slice(0, 400)
        : '';
    const typicalMrp = toPositiveNumber(rawProduct.typicalMrp);

    const rawListings = Array.isArray(parsed.listings) ? parsed.listings : [];
    const normalizedListings = rawListings
      .map((item, idx) => {
        if (!item || typeof item !== 'object') return null;
        const entry = item as Record<string, unknown>;
        const price = toPositiveNumber(entry.price);
        if (!price) return null;
        const store = normalizeStoreName(typeof entry.store === 'string' ? entry.store : 'Online Store');
        const originalPrice = toPositiveNumber(entry.originalPrice) ?? typicalMrp;
        const effectiveMrp = originalPrice && originalPrice > price ? originalPrice : null;
        const discountPercent = effectiveMrp
          ? Math.round(((effectiveMrp - price) / effectiveMrp) * 100)
          : null;
        const inStock = entry.inStock !== false;
        const accessible = inStock && entry.accessible !== false;
        const matchedUrl =
          dataMode === 'live'
            ? findMatchingGroundedUrl(store, entry.url, sources)
            : null;
        const url = matchedUrl ?? buildStoreSearchUrl(store, productTitle, currency);

        return {
          id: `listing-${idx + 1}-${store.toLowerCase().replace(/[^a-z0-9]/g, '')}`,
          store,
          productTitle:
            typeof entry.productTitle === 'string' && entry.productTitle.trim()
              ? entry.productTitle.trim().slice(0, 160)
              : productTitle,
          price,
          originalPrice: effectiveMrp,
          discountPercent,
          inStock,
          accessible,
          deliveryEstimate:
            typeof entry.deliveryEstimate === 'string' && entry.deliveryEstimate.trim()
              ? entry.deliveryEstimate.trim().slice(0, 60)
              : inStock
                ? 'Standard delivery'
                : 'Currently unavailable',
          sellerRating: (() => {
            const r = toNullableNumber(entry.sellerRating);
            return r !== null && r > 0 && r <= 5 ? Math.round(r * 10) / 10 : null;
          })(),
          reviewCount: toPositiveNumber(entry.reviewCount),
          bankOffer:
            typeof entry.bankOffer === 'string' && entry.bankOffer.trim() && entry.bankOffer.toLowerCase() !== 'null'
              ? entry.bankOffer.trim().slice(0, 140)
              : null,
          url,
          notes:
            typeof entry.notes === 'string' && entry.notes.trim()
              ? entry.notes.trim().slice(0, 160)
              : '',
          pricePriorityRank: 0,
          isCheapestAccessible: false,
          isLowestOverall: false,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    // Sort prioritizing accessible + in-stock cheapest first, then remaining by price ascending
    normalizedListings.sort((a, b) => {
      if (a.accessible !== b.accessible) return a.accessible ? -1 : 1;
      if (a.inStock !== b.inStock) return a.inStock ? -1 : 1;
      return a.price - b.price;
    });

    const lowestOverallPrice =
      normalizedListings.length > 0
        ? Math.min(...normalizedListings.map((l) => l.price))
        : null;
    const highestPrice =
      normalizedListings.length > 0
        ? Math.max(...normalizedListings.map((l) => l.price))
        : null;
    const cheapestAccessibleIndex = normalizedListings.findIndex((l) => l.accessible);
    const referencePrice =
      cheapestAccessibleIndex >= 0
        ? normalizedListings[cheapestAccessibleIndex].price
        : lowestOverallPrice;

    const rankedListings = normalizedListings.map((listing, idx) => ({
      ...listing,
      pricePriorityRank: idx + 1,
      isCheapestAccessible: idx === cheapestAccessibleIndex,
      isLowestOverall: lowestOverallPrice !== null && listing.price === lowestOverallPrice,
    }));

    const rawAlternatives = Array.isArray(parsed.alternatives) ? parsed.alternatives : [];
    const normalizedAlternatives = rawAlternatives
      .map((item, idx) => {
        if (!item || typeof item !== 'object') return null;
        const entry = item as Record<string, unknown>;
        const title = typeof entry.title === 'string' ? entry.title.trim().slice(0, 160) : '';
        const estimatedPrice = toPositiveNumber(entry.estimatedPrice);
        if (!title || !estimatedPrice) return null;
        const bestStore = normalizeStoreName(
          typeof entry.bestStore === 'string' ? entry.bestStore : 'Amazon.in'
        );
        const matchedUrl =
          dataMode === 'live'
            ? findMatchingGroundedUrl(bestStore, entry.url, sources)
            : null;
        const url = matchedUrl ?? buildStoreSearchUrl(bestStore, title, currency);
        const ratingVal = toNullableNumber(entry.rating);

        return {
          id: `alt-${idx + 1}`,
          title,
          brand:
            typeof entry.brand === 'string' && entry.brand.trim()
              ? entry.brand.trim().slice(0, 80)
              : 'Alternative',
          estimatedPrice,
          currency,
          rating: ratingVal !== null && ratingVal > 0 && ratingVal <= 5 ? Math.round(ratingVal * 10) / 10 : null,
          reviewCount: toPositiveNumber(entry.reviewCount),
          bestStore,
          url,
          sharedFeatures: Array.isArray(entry.sharedFeatures)
            ? entry.sharedFeatures
                .filter((f): f is string => typeof f === 'string' && f.trim().length > 0)
                .map((f) => f.trim().slice(0, 80))
                .slice(0, 5)
            : [],
          whyBetter:
            typeof entry.whyBetter === 'string' && entry.whyBetter.trim()
              ? entry.whyBetter.trim().slice(0, 220)
              : 'Comparable features with stronger customer review volume.',
          priceDifference: referencePrice !== null ? estimatedPrice - referencePrice : null,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null)
      .slice(0, 4);

    const responsePayload = {
      product: {
        title: productTitle,
        brand: productBrand,
        category: productCategory,
        keyFeatures,
        summary,
        typicalMrp,
        lowestPrice: referencePrice,
        highestPrice,
        currency,
        identifiedFrom: mode,
        ...(safeInputUrl ? { sourceUrl: safeInputUrl } : {}),
      },
      listings: rankedListings,
      alternatives: normalizedAlternatives,
      sources,
      searchedAt: new Date().toISOString(),
      dataMode,
      ...(dataNotice ? { dataNotice } : {}),
    };

    if (cacheKey && dataMode === 'live') {
      setCachedSearch(cacheKey, responsePayload);
    }

    res.json(responsePayload);
  } catch (err) {
    const { status, message, code } = extractGeminiErrorMessage(err);
    const body = req.body as Record<string, unknown>;
    const currency: 'INR' | 'USD' = body.currency === 'USD' ? 'USD' : 'INR';
    const rawQuery = typeof body.query === 'string' ? body.query.trim().slice(0, 140) : '';
    const rawMode = body.mode === 'image' || body.mode === 'url' ? body.mode : 'text';
    const rawImageBase64 = typeof body.imageBase64 === 'string' ? body.imageBase64.trim() : '';
    const rawImageMime = typeof body.imageMimeType === 'string' ? body.imageMimeType.trim().toLowerCase() : '';

    let directLinks: Array<{ store: string; url: string }> = [];
    let detectedLabel = '';

    if (code === 'SEARCH_QUOTA_EXHAUSTED') {
      if (rawQuery) {
        directLinks = buildDirectStoreLinks(rawQuery, currency, isBeautyQuery(rawQuery));
        detectedLabel = rawQuery;
      } else if (rawMode === 'image' && rawImageBase64 && ALLOWED_IMAGE_MIMES.has(rawImageMime)) {
        try {
          const identify = await ai.interactions.create({
            model: 'gemini-3.5-flash-lite',
            input: [
              { type: 'image' as const, mime_type: rawImageMime, data: rawImageBase64 },
              { type: 'text' as const, text: 'Return ONLY the exact product brand and name (max 8 words).' },
            ],
            generation_config: { thinking_level: 'minimal' },
            store: false,
          });
          const label = (identify.output_text ?? '').trim().slice(0, 100);
          if (label) {
            detectedLabel = label;
            directLinks = buildDirectStoreLinks(label, currency, isBeautyQuery(label));
          }
        } catch {
          // ignore identification fallback failure
        }
      }
    }

    res.status(status).json({
      error: message,
      ...(code ? { code } : {}),
      ...(detectedLabel ? { detectedQuery: detectedLabel } : {}),
      ...(directLinks.length > 0 ? { directLinks } : {}),
    });
  }
});

app.post('/api/check-price', async (req: Request, res: Response) => {
  try {
    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error: 'Live price checks are not configured yet. Please check Settings > Secrets.',
      });
      return;
    }

    const body = req.body as Record<string, unknown>;
    const productTitle = typeof body.productTitle === 'string' ? body.productTitle.trim().slice(0, 200) : '';
    const store = typeof body.store === 'string' ? body.store.trim().slice(0, 60) : '';
    const currency: 'INR' | 'USD' = body.currency === 'USD' ? 'USD' : 'INR';

    if (!productTitle) {
      res.status(400).json({ error: 'Product title is required to check the latest price.' });
      return;
    }

    const currencyLabel = currency === 'INR' ? 'INR (₹)' : 'USD ($)';
    const beautyMode = isBeautyQuery(productTitle, store);
    const stores =
      currency === 'INR'
        ? beautyMode
          ? 'Nykaa, Purplle, Plum Goodness, Tira, Myntra, Ajio, Amazon.in, Flipkart, Smytten'
          : 'Flipkart, Amazon.in, Myntra, Ajio, Nykaa, Purplle, Plum Goodness, Tira, Croma, Reliance Digital, Tata CLiQ'
        : 'Amazon.com, Sephora, Best Buy, Walmart, Target';

    const interaction = await runGroundedInteraction({
      input: `Check the latest current lowest accessible in-stock price in ${currencyLabel} for "${productTitle}"${store ? ` (including ${store})` : ''} across ${stores}. Return ONLY a JSON object with keys: {"latestPrice": number, "store": string, "url": string, "inStock": boolean, "note": string}.`,
      systemInstruction: 'Return strictly valid JSON only with real current pricing found via Google Search.',
      tools: [{ type: 'google_search' }],
    });

    const sources = extractGroundedSources(interaction as Parameters<typeof extractGroundedSources>[0]);
    const parsed = parseJsonFromModelText(interaction.output_text ?? '');
    if (!parsed) {
      res.status(502).json({ error: 'Could not verify a fresh price right now. Please try again.' });
      return;
    }

    const latestPrice = toPositiveNumber(parsed.latestPrice);
    const resolvedStore = normalizeStoreName(typeof parsed.store === 'string' ? parsed.store : store || 'Online Store');
    const url = findMatchingGroundedUrl(resolvedStore, parsed.url, sources) ?? buildStoreSearchUrl(resolvedStore, productTitle, currency);

    res.json({
      productTitle,
      latestPrice,
      store: resolvedStore,
      url,
      inStock: parsed.inStock !== false,
      note: typeof parsed.note === 'string' ? parsed.note.trim().slice(0, 180) : '',
      checkedAt: new Date().toISOString(),
      sources,
    });
  } catch (err) {
    const { status, message } = extractGeminiErrorMessage(err);
    res.status(status).json({ error: message });
  }
});

async function startServer() {
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`PriceScout server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
