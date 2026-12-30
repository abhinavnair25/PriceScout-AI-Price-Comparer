import { Search, Trash2 } from 'lucide-react';
import type { SearchHistoryRecord } from '../types';
import { formatPrice, formatRelativeDate } from '../lib/format';

interface HistoryViewProps {
  entries: SearchHistoryRecord[];
  isSignedIn: boolean;
  onSignIn: () => void;
  onRunSearch: (query: string) => void;
  onDelete: (id: string) => void;
}

export function HistoryView({
  entries,
  isSignedIn,
  onSignIn,
  onRunSearch,
  onDelete,
}: HistoryViewProps) {
  if (!isSignedIn) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-12 text-center max-w-xl mx-auto">
        <h2 className="text-xl font-semibold text-slate-900">
          Pick up past price searches
        </h2>
        <p className="text-sm text-slate-600 mt-2 mb-6 leading-relaxed">
          Sign in with Google to keep a private log of your recent name, photo, and link comparisons.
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
          Search history
        </h2>
        <p className="text-sm text-slate-600 mt-1">
          Re-run any previous search to refresh store rankings and prices.
        </p>
      </div>

      {entries.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
          <p className="text-base font-medium text-slate-900">No searches recorded yet</p>
          <p className="text-sm text-slate-500 mt-1">
            Completed comparisons will appear here automatically.
          </p>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
          {entries.map((entry) => (
            <div
              key={entry.id}
              className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/70 transition-colors"
            >
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-900 truncate">
                  {entry.query}
                </p>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 mt-1">
                  <span>
                    {entry.inputType === 'image'
                      ? 'Photo search'
                      : entry.inputType === 'url'
                        ? 'Link search'
                        : 'Text search'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{entry.bestStore}</span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">{entry.resultCount} listings</span>
                  <span aria-hidden="true">·</span>
                  <span>{formatRelativeDate(entry.createdAt)}</span>
                </div>
              </div>

              <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0">
                {entry.lowestPrice > 0 && (
                  <span className="font-mono text-sm font-semibold text-teal-800 tabular-nums">
                    {formatPrice(entry.lowestPrice, entry.currency)}
                  </span>
                )}
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onRunSearch(entry.query)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Search className="w-3.5 h-3.5" />
                    Search again
                  </button>
                  <button
                    type="button"
                    onClick={() => onDelete(entry.id)}
                    aria-label={`Delete history item ${entry.query}`}
                    className="p-1.5 text-slate-500 hover:text-red-700 border border-slate-200 rounded-lg transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
