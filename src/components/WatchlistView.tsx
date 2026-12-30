import { ArrowUpRight, Bell, Search, Trash2 } from 'lucide-react';
import type { WatchlistRecord } from '../types';
import {
  formatPrice,
  formatRelativeDate,
  getSafeExternalUrl,
} from '../lib/format';

interface WatchlistViewProps {
  items: WatchlistRecord[];
  isSignedIn: boolean;
  onSignIn: () => void;
  onSearchProduct: (query: string) => void;
  onCreateAlertFromItem: (item: WatchlistRecord) => void;
  onDelete: (id: string) => void;
}

export function WatchlistView({
  items,
  isSignedIn,
  onSignIn,
  onSearchProduct,
  onCreateAlertFromItem,
  onDelete,
}: WatchlistViewProps) {
  if (!isSignedIn) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-12 text-center max-w-xl mx-auto">
        <h2 className="text-xl font-semibold text-slate-900">
          Keep your saved comparisons together
        </h2>
        <p className="text-sm text-slate-600 mt-2 mb-6 leading-relaxed">
          Sign in with Google to bookmark products you are deciding on and revisit the best store price anytime.
        </p>
        <button
          type="button"
          onClick={onSignIn}
          className="px-5 py-2.5 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors cursor-pointer"
        >
          Sign in with Google
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-semibold text-slate-900 tracking-tight">
          Saved watchlist
        </h2>
        <p className="text-sm text-slate-600 mt-1">
          Re-run price checks or turn any saved product into a price drop alert.
        </p>
      </div>

      {items.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
          <p className="text-base font-medium text-slate-900">Your watchlist is empty</p>
          <p className="text-sm text-slate-500 mt-1">
            Compare a product and select “Save to watchlist” to keep it here.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {items.map((item) => {
            const safeHref = getSafeExternalUrl(item.bestUrl);
            return (
              <article
                key={item.id}
                className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center gap-2 text-xs text-slate-500 mb-2">
                    <span>{item.brand}</span>
                    <span aria-hidden="true">·</span>
                    <span>{item.category}</span>
                    <span aria-hidden="true">·</span>
                    <span>{formatRelativeDate(item.createdAt)}</span>
                  </div>

                  <h3 className="text-base font-semibold text-slate-900 leading-snug">
                    {item.productTitle}
                  </h3>

                  <div className="mt-3 flex items-baseline gap-2.5">
                    <span className="font-mono text-xl font-semibold text-teal-800 tabular-nums">
                      {formatPrice(item.lowestPrice, item.currency)}
                    </span>
                    <span className="text-xs text-slate-500">
                      at {item.bestStore}
                    </span>
                  </div>

                  <p className="text-xs text-slate-500 mt-1 tabular-nums">
                    {item.listingCount} stores compared · High {formatPrice(item.highestPrice, item.currency)}
                  </p>

                  {item.alternativeTitle && (
                    <p className="text-xs text-slate-600 mt-3">
                      Alt pick: {item.alternativeTitle}
                    </p>
                  )}
                </div>

                <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onSearchProduct(item.productTitle)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Search className="w-3.5 h-3.5" />
                      Re-check
                    </button>
                    <button
                      type="button"
                      onClick={() => onCreateAlertFromItem(item)}
                      aria-label={`Set alert for ${item.productTitle}`}
                      className="p-1.5 text-slate-600 hover:text-teal-800 border border-slate-200 rounded-lg transition-colors cursor-pointer"
                    >
                      <Bell className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {safeHref && (
                      <a
                        href={safeHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`Open ${item.bestStore}`}
                        className="p-1.5 text-slate-600 hover:text-slate-900 border border-slate-200 rounded-lg transition-colors"
                      >
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => onDelete(item.id)}
                      aria-label={`Remove ${item.productTitle}`}
                      className="p-1.5 text-slate-500 hover:text-red-700 border border-slate-200 rounded-lg transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
