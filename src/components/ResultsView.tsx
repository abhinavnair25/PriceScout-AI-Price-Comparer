import { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Bell,
  Bookmark,
  Check,
  Search,
} from 'lucide-react';
import type { AlternativeProduct, SearchResponse, StoreListing } from '../types';
import {
  formatCompactCount,
  formatPrice,
  getSafeExternalUrl,
  getStoreBucket,
} from '../lib/format';

type SortOption = 'priority' | 'price_asc' | 'price_desc' | 'discount' | 'reviews';
type StoreFilter =
  | 'All'
  | 'Flipkart'
  | 'Amazon'
  | 'Myntra'
  | 'Ajio'
  | 'Nykaa'
  | 'Purplle'
  | 'Plum'
  | 'Tira'
  | 'Others';

interface ResultsViewProps {
  result: SearchResponse;
  isSaved: boolean;
  onOpenAlertModal: (listing: StoreListing) => void;
  onSaveWatchlist: () => void;
  onCompareAlternative: (alt: AlternativeProduct) => void;
  onRetryLive: () => void;
  isSavingWatchlist: boolean;
}

export function ResultsView({
  result,
  isSaved,
  onOpenAlertModal,
  onSaveWatchlist,
  onCompareAlternative,
  onRetryLive,
  isSavingWatchlist,
}: ResultsViewProps) {
  const { product, listings, alternatives, sources } = result;
  const [sortBy, setSortBy] = useState<SortOption>('priority');
  const [storeFilter, setStoreFilter] = useState<StoreFilter>('All');
  const [inStockOnly, setInStockOnly] = useState(false);

  const cheapestAccessible = useMemo(
    () => listings.find((l) => l.isCheapestAccessible) ?? listings[0] ?? null,
    [listings]
  );

  const availableBuckets = useMemo(() => {
    const present = new Set<StoreFilter>(['All']);
    for (const l of listings) {
      present.add(getStoreBucket(l.store));
    }
    const order: StoreFilter[] = [
      'All',
      'Flipkart',
      'Amazon',
      'Myntra',
      'Ajio',
      'Nykaa',
      'Purplle',
      'Plum',
      'Tira',
      'Others',
    ];
    return order.filter((b) => present.has(b));
  }, [listings]);

  const filteredAndSorted = useMemo(() => {
    let list = [...listings];
    if (storeFilter !== 'All') {
      list = list.filter((l) => getStoreBucket(l.store) === storeFilter);
    }
    if (inStockOnly) {
      list = list.filter((l) => l.inStock);
    }

    list.sort((a, b) => {
      switch (sortBy) {
        case 'price_asc':
          return a.price - b.price;
        case 'price_desc':
          return b.price - a.price;
        case 'discount':
          return (b.discountPercent ?? 0) - (a.discountPercent ?? 0);
        case 'reviews':
          return (b.reviewCount ?? 0) - (a.reviewCount ?? 0);
        case 'priority':
        default:
          return a.pricePriorityRank - b.pricePriorityRank;
      }
    });
    return list;
  }, [listings, storeFilter, inStockOnly, sortBy]);

  const potentialSpread =
    product.highestPrice && product.lowestPrice && product.highestPrice > product.lowestPrice
      ? product.highestPrice - product.lowestPrice
      : null;

  const priorityUrl = getSafeExternalUrl(cheapestAccessible?.url);

  return (
    <div className="space-y-10">
      {result.dataMode === 'estimated' && (
        <div
          role="note"
          className="bg-amber-50/70 border border-amber-200 rounded-xl px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <p className="text-xs text-amber-900 leading-relaxed max-w-3xl">
            <span className="font-semibold">Reference price estimates</span>
            {' · '}
            {result.dataNotice ||
              'Live Google Search quota is unavailable on your current API plan. Click any store button to verify the exact checkout price on the retailer site.'}
          </p>
          <button
            type="button"
            onClick={onRetryLive}
            className="text-xs font-medium text-amber-900 underline underline-offset-2 whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-center"
          >
            Try live search
          </button>
        </div>
      )}

      {/* Product Overview Header */}
      <section className="border-b border-slate-200 pb-8">
        <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-6">
          <div className="max-w-3xl">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 mb-2">
              <span>{product.brand}</span>
              <span aria-hidden="true">·</span>
              <span>{product.category}</span>
              <span aria-hidden="true">·</span>
              <span>
                {result.dataMode === 'estimated'
                  ? 'Reference estimates'
                  : product.identifiedFrom === 'image'
                    ? 'Matched from photo'
                    : product.identifiedFrom === 'url'
                      ? 'Matched from link'
                      : 'Live web search'}
              </span>
            </div>

            <h2 className="text-2xl sm:text-3xl font-semibold text-slate-900 tracking-tight text-balance">
              {product.title}
            </h2>

            {product.summary && (
              <p className="text-sm text-slate-600 leading-relaxed mt-3 max-w-2xl">
                {product.summary}
              </p>
            )}

            {product.keyFeatures.length > 0 && (
              <p className="text-xs text-slate-500 mt-3 leading-relaxed">
                {product.keyFeatures.join(' · ')}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            {cheapestAccessible && (
              <button
                type="button"
                onClick={() => onOpenAlertModal(cheapestAccessible)}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Bell className="w-4 h-4" />
                Set price alert
              </button>
            )}
            <button
              type="button"
              onClick={onSaveWatchlist}
              disabled={isSaved || isSavingWatchlist}
              className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                isSaved
                  ? 'bg-slate-100 border-slate-200 text-slate-600'
                  : 'bg-white border-slate-200 text-slate-800 hover:border-slate-300 hover:bg-slate-50'
              }`}
            >
              {isSaved ? <Check className="w-4 h-4 text-teal-700" /> : <Bookmark className="w-4 h-4" />}
              {isSaved ? 'Saved' : isSavingWatchlist ? 'Saving…' : 'Save to watchlist'}
            </button>
          </div>
        </div>

        {/* Clean 4-column price overview strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-6 mt-8 pt-6 border-t border-slate-100">
          <div>
            <p className="text-xs text-slate-500">Lowest accessible price</p>
            <p className="font-mono text-2xl font-semibold text-teal-800 tabular-nums mt-1">
              {formatPrice(product.lowestPrice, product.currency)}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Typical MRP</p>
            <p className="font-mono text-2xl font-medium text-slate-900 tabular-nums mt-1">
              {formatPrice(product.typicalMrp, product.currency)}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Highest listing</p>
            <p className="font-mono text-2xl font-medium text-slate-900 tabular-nums mt-1">
              {formatPrice(product.highestPrice, product.currency)}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Spread across {listings.length} stores</p>
            <p className="font-mono text-2xl font-medium text-slate-900 tabular-nums mt-1">
              {potentialSpread ? formatPrice(potentialSpread, product.currency) : '—'}
            </p>
          </div>
        </div>
      </section>

      {/* Priority Pick: Cheapest & Accessible */}
      {cheapestAccessible && (
        <section className="bg-white border border-teal-700/25 rounded-xl p-6 sm:p-7">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-6">
            <div className="min-w-0">
              <p className="text-xs font-medium text-teal-800 mb-1.5">
                Priority pick · Cheapest accessible listing
              </p>
              <h3 className="text-xl font-semibold text-slate-900">
                {cheapestAccessible.store}
              </h3>
              <p className="text-sm text-slate-600 mt-1 line-clamp-2">
                {cheapestAccessible.productTitle}
              </p>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 mt-2.5">
                <span>{cheapestAccessible.inStock ? 'In stock' : 'Limited stock'}</span>
                <span aria-hidden="true">·</span>
                <span>{cheapestAccessible.deliveryEstimate}</span>
                {cheapestAccessible.sellerRating && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{cheapestAccessible.sellerRating} / 5 rating</span>
                  </>
                )}
                {cheapestAccessible.reviewCount && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">
                      {formatCompactCount(cheapestAccessible.reviewCount)} reviews
                    </span>
                  </>
                )}
              </div>
              {cheapestAccessible.bankOffer && (
                <p className="text-xs text-teal-800 mt-2">
                  Offer: {cheapestAccessible.bankOffer}
                </p>
              )}
            </div>

            <div className="flex flex-col sm:flex-row md:flex-col items-start sm:items-center md:items-end gap-3 shrink-0">
              <div className="md:text-right">
                <p className="font-mono text-3xl font-semibold text-slate-900 tabular-nums">
                  {formatPrice(cheapestAccessible.price, product.currency)}
                </p>
                {cheapestAccessible.originalPrice && (
                  <p className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
                    <span className="line-through mr-2">
                      {formatPrice(cheapestAccessible.originalPrice, product.currency)}
                    </span>
                    {cheapestAccessible.discountPercent
                      ? `${cheapestAccessible.discountPercent}% off`
                      : ''}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-2.5">
                {priorityUrl && (
                  <a
                    href={priorityUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
                  >
                    Go to {cheapestAccessible.store}
                    <ArrowUpRight className="w-4 h-4" />
                  </a>
                )}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Full Store Comparison List */}
      <section>
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 mb-5">
          <div>
            <h3 className="text-lg font-semibold text-slate-900">
              Store price comparison
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Sorted to prioritize the cheapest in-stock, easily accessible option first
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label htmlFor="sort-select" className="text-xs text-slate-500">
              Sort
            </label>
            <select
              id="sort-select"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              className="h-9 px-3 text-xs font-medium text-slate-800 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700 cursor-pointer"
            >
              <option value="priority">Cheapest &amp; accessible</option>
              <option value="price_asc">Price: low to high</option>
              <option value="price_desc">Price: high to low</option>
              <option value="discount">Highest discount</option>
              <option value="reviews">Most reviews</option>
            </select>

            <button
              type="button"
              onClick={() => setInStockOnly((v) => !v)}
              aria-pressed={inStockOnly}
              className={`h-9 px-3 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                inStockOnly
                  ? 'bg-teal-50 border-teal-700 text-teal-800'
                  : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300'
              }`}
            >
              In stock only
            </button>
          </div>
        </div>

        {/* Interactive store filter tabs */}
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit mb-5">
          {availableBuckets.map((bucket) => (
            <button
              key={bucket}
              type="button"
              onClick={() => setStoreFilter(bucket)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                storeFilter === bucket
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {bucket}
            </button>
          ))}
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {filteredAndSorted.length === 0 ? (
            <div className="p-10 text-center">
              <p className="text-sm text-slate-600">No listings match the selected filter.</p>
              <button
                type="button"
                onClick={() => {
                  setStoreFilter('All');
                  setInStockOnly(false);
                }}
                className="mt-3 text-xs font-medium text-teal-700 hover:underline cursor-pointer"
              >
                Reset filters
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {filteredAndSorted.map((listing) => {
                const safeHref = getSafeExternalUrl(listing.url);
                return (
                  <div
                    key={listing.id}
                    className="p-5 flex flex-col md:flex-row md:items-center gap-4 md:gap-6 hover:bg-slate-50/70 transition-colors"
                  >
                    <div className="w-8 font-mono text-xs text-slate-400 tabular-nums shrink-0 hidden sm:block">
                      {String(listing.pricePriorityRank).padStart(2, '0')}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className="text-sm font-semibold text-slate-900">
                          {listing.store}
                        </span>
                        {listing.isCheapestAccessible && (
                          <>
                            <span aria-hidden="true" className="text-slate-300">·</span>
                            <span className="text-xs font-medium text-teal-800">
                              Cheapest accessible
                            </span>
                          </>
                        )}
                        {!listing.inStock && (
                          <>
                            <span aria-hidden="true" className="text-slate-300">·</span>
                            <span className="text-xs font-medium text-amber-800">
                              Out of stock
                            </span>
                          </>
                        )}
                        {listing.inStock && !listing.accessible && (
                          <>
                            <span aria-hidden="true" className="text-slate-300">·</span>
                            <span className="text-xs font-medium text-amber-800">
                              Limited access
                            </span>
                          </>
                        )}
                      </div>

                      <p className="text-xs text-slate-600 mt-1 line-clamp-1">
                        {listing.productTitle}
                      </p>

                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 mt-1.5">
                        <span>{listing.deliveryEstimate}</span>
                        {listing.sellerRating && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums">{listing.sellerRating}/5</span>
                          </>
                        )}
                        {listing.reviewCount && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums">
                              {formatCompactCount(listing.reviewCount)} reviews
                            </span>
                          </>
                        )}
                        {listing.bankOffer && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-teal-800">{listing.bankOffer}</span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center justify-between md:justify-end gap-5 shrink-0">
                      <div className="md:text-right">
                        <p className="font-mono text-lg font-semibold text-slate-900 tabular-nums">
                          {formatPrice(listing.price, product.currency)}
                        </p>
                        {(listing.originalPrice || listing.discountPercent) && (
                          <p className="font-mono text-xs text-slate-500 tabular-nums">
                            {listing.originalPrice && (
                              <span className="line-through mr-1.5">
                                {formatPrice(listing.originalPrice, product.currency)}
                              </span>
                            )}
                            {listing.discountPercent ? `${listing.discountPercent}% off` : ''}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onOpenAlertModal(listing)}
                          aria-label={`Set price alert for ${listing.store}`}
                          className="p-2 text-slate-500 hover:text-teal-800 hover:bg-teal-50 rounded-lg border border-slate-200 transition-colors cursor-pointer"
                        >
                          <Bell className="w-4 h-4" />
                        </button>
                        {safeHref && (
                          <a
                            href={safeHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-3.5 py-2 text-xs font-medium text-slate-800 bg-white hover:bg-slate-900 hover:text-white border border-slate-200 hover:border-slate-900 rounded-lg transition-colors whitespace-nowrap shrink-0"
                          >
                            View
                            <ArrowUpRight className="w-3.5 h-3.5" />
                          </a>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Better Alternatives with Same Features & More Reviews */}
      {alternatives.length > 0 && (
        <section>
          <div className="mb-5">
            <h3 className="text-lg font-semibold text-slate-900">
              Better options with similar features &amp; more reviews
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Alternative models matched on core features with stronger buyer review volume
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {alternatives.map((alt) => {
              const safeHref = getSafeExternalUrl(alt.url);
              const savesMoney = alt.priceDifference !== null && alt.priceDifference < 0;
              const costsMore = alt.priceDifference !== null && alt.priceDifference > 0;
              return (
                <article
                  key={alt.id}
                  className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between hover:-translate-y-0.5 transition-transform"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-500 mb-2">
                      <span>{alt.brand}</span>
                      <span className="tabular-nums">
                        {alt.rating ? `${alt.rating}/5` : ''}
                        {alt.rating && alt.reviewCount ? ' · ' : ''}
                        {alt.reviewCount ? `${formatCompactCount(alt.reviewCount)} reviews` : ''}
                      </span>
                    </div>

                    <h4 className="text-base font-semibold text-slate-900 leading-snug">
                      {alt.title}
                    </h4>

                    <p className="text-xs text-slate-600 mt-2 leading-relaxed">
                      {alt.whyBetter}
                    </p>

                    {alt.sharedFeatures.length > 0 && (
                      <p className="text-xs text-slate-500 mt-3">
                        Shared: {alt.sharedFeatures.join(' · ')}
                      </p>
                    )}
                  </div>

                  <div className="mt-5 pt-4 border-t border-slate-100">
                    <div className="flex items-baseline justify-between gap-2 mb-3">
                      <span className="font-mono text-lg font-semibold text-slate-900 tabular-nums">
                        {formatPrice(alt.estimatedPrice, alt.currency)}
                      </span>
                      <span
                        className={`font-mono text-xs tabular-nums ${
                          savesMoney ? 'text-teal-800 font-medium' : 'text-slate-500'
                        }`}
                      >
                        {savesMoney
                          ? `Save ${formatPrice(Math.abs(alt.priceDifference!), alt.currency)}`
                          : costsMore
                            ? `+${formatPrice(alt.priceDifference!, alt.currency)}`
                            : alt.bestStore}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onCompareAlternative(alt)}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Search className="w-3.5 h-3.5" />
                        Compare
                      </button>
                      {safeHref && (
                        <a
                          href={safeHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center justify-center gap-1 px-3 py-2 text-xs font-medium text-teal-800 border border-teal-700/30 hover:bg-teal-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
                        >
                          {alt.bestStore}
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        </a>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {/* Grounded Web Sources */}
      {sources.length > 0 && (
        <section className="pt-6 border-t border-slate-200">
          <h3 className="text-xs font-medium text-slate-500 mb-3">
            Sources consulted during this search
          </h3>
          <div className="flex flex-wrap gap-x-5 gap-y-2">
            {sources.slice(0, 10).map((src) => {
              const safeHref = getSafeExternalUrl(src.url);
              if (!safeHref) return null;
              return (
                <a
                  key={safeHref}
                  href={safeHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs text-slate-600 hover:text-teal-800 hover:underline transition-colors truncate max-w-[260px]"
                >
                  {src.title}
                </a>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
