import { useState } from 'react';
import {
  ArrowUpRight,
  Pause,
  Play,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import type { AlertStatus, PriceAlertRecord } from '../types';
import {
  formatPrice,
  formatRelativeDate,
  getSafeExternalUrl,
} from '../lib/format';
import { PriceSparkline } from './PriceSparkline';

interface AlertsViewProps {
  alerts: PriceAlertRecord[];
  isSignedIn: boolean;
  onSignIn: () => void;
  checkingIds: Record<string, boolean>;
  onCheckPrice: (alert: PriceAlertRecord) => void;
  onCheckAll: () => void;
  onUpdateTarget: (alert: PriceAlertRecord, targetPrice: number) => void;
  onToggleStatus: (alert: PriceAlertRecord, nextStatus: AlertStatus) => void;
  onDelete: (alertId: string) => void;
  onSearchProduct: (query: string) => void;
}

export function AlertsView({
  alerts,
  isSignedIn,
  onSignIn,
  checkingIds,
  onCheckPrice,
  onCheckAll,
  onUpdateTarget,
  onToggleStatus,
  onDelete,
  onSearchProduct,
}: AlertsViewProps) {
  const [filter, setFilter] = useState<'all' | AlertStatus>('all');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState('');

  if (!isSignedIn) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-12 text-center max-w-xl mx-auto">
        <h2 className="text-xl font-semibold text-slate-900">
          Track price drop alerts across sessions
        </h2>
        <p className="text-sm text-slate-600 mt-2 mb-6 leading-relaxed">
          Sign in with Google to save target prices, run live re-checks across Flipkart, Amazon, Myntra, and Ajio, and keep your drop history synced everywhere.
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

  const droppedCount = alerts.filter((a) => a.status === 'dropped').length;
  const activeCount = alerts.filter((a) => a.status === 'watching').length;
  const totalSavings = alerts.reduce((sum, a) => {
    const diff = a.initialPrice - a.currentPrice;
    return diff > 0 ? sum + diff : sum;
  }, 0);
  const primaryCurrency = alerts[0]?.currency ?? 'INR';

  const filtered = filter === 'all' ? alerts : alerts.filter((a) => a.status === filter);
  const isCheckingAny = Object.values(checkingIds).some(Boolean);

  const commitEdit = (alert: PriceAlertRecord) => {
    const num = Math.round(Number(editValue));
    if (Number.isFinite(num) && num > 0) {
      onUpdateTarget(alert, num);
    }
    setEditingId(null);
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold text-slate-900 tracking-tight">
            Price drop alerts
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            Re-check live retail prices anytime to catch drops below your target.
          </p>
        </div>

        {alerts.length > 0 && (
          <button
            type="button"
            onClick={onCheckAll}
            disabled={isCheckingAny}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 disabled:bg-teal-700/60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${isCheckingAny ? 'animate-spin' : ''}`} />
            {isCheckingAny ? 'Checking prices…' : 'Check all now'}
          </button>
        )}
      </div>

      {/* Summary strip */}
      <div className="grid grid-cols-3 gap-6 py-5 border-y border-slate-200">
        <div>
          <p className="text-xs text-slate-500">Active alerts</p>
          <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums mt-1">
            {activeCount}
          </p>
        </div>
        <div>
          <p className="text-xs text-slate-500">Drops triggered</p>
          <p className="font-mono text-2xl font-semibold text-teal-800 tabular-nums mt-1">
            {droppedCount}
          </p>
        </div>
        <div>
          <p className="text-xs text-slate-500">Observed savings</p>
          <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums mt-1">
            {totalSavings > 0 ? formatPrice(totalSavings, primaryCurrency) : '—'}
          </p>
        </div>
      </div>

      {alerts.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
          <p className="text-base font-medium text-slate-900">No alerts yet</p>
          <p className="text-sm text-slate-500 mt-1">
            Search for a product and select “Set price alert” to start monitoring drops.
          </p>
        </div>
      ) : (
        <>
          <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(['all', 'dropped', 'watching', 'paused'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setFilter(tab)}
                className={`px-3 py-1.5 text-xs font-medium capitalize rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  filter === tab
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>

          <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
            {filtered.map((alert) => {
              const isChecking = !!checkingIds[alert.id];
              const diff = alert.currentPrice - alert.initialPrice;
              const safeHref = getSafeExternalUrl(alert.productUrl);
              const hitTarget = alert.currentPrice <= alert.targetPrice;

              return (
                <div
                  key={alert.id}
                  className="p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center gap-6"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs mb-1.5">
                      <span
                        className={`font-medium ${
                          alert.status === 'dropped'
                            ? 'text-teal-800'
                            : alert.status === 'paused'
                              ? 'text-slate-500'
                              : 'text-slate-700'
                        }`}
                      >
                        {alert.status === 'dropped'
                          ? hitTarget
                            ? 'Target reached'
                            : 'Price dropped'
                          : alert.status === 'paused'
                            ? 'Paused'
                            : 'Watching'}
                      </span>
                      <span aria-hidden="true" className="text-slate-300">·</span>
                      <span className="text-slate-500">{alert.bestStore}</span>
                      <span aria-hidden="true" className="text-slate-300">·</span>
                      <span className="text-slate-500">
                        Checked {formatRelativeDate(alert.lastCheckedAt)}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => onSearchProduct(alert.productTitle)}
                      className="text-left text-base font-semibold text-slate-900 hover:text-teal-800 transition-colors cursor-pointer"
                    >
                      {alert.productTitle}
                    </button>

                    <div className="flex flex-wrap items-center gap-x-5 gap-y-2 mt-3 text-xs text-slate-600">
                      <span>
                        Current{' '}
                        <strong className="font-mono text-slate-900 tabular-nums font-semibold">
                          {formatPrice(alert.currentPrice, alert.currency)}
                        </strong>
                        {diff !== 0 && (
                          <span
                            className={`ml-1.5 font-mono tabular-nums ${
                              diff < 0 ? 'text-teal-800' : 'text-amber-800'
                            }`}
                          >
                            {diff < 0
                              ? `(${formatPrice(diff, alert.currency)})`
                              : `(+${formatPrice(diff, alert.currency)})`}
                          </span>
                        )}
                      </span>

                      <span className="inline-flex items-center gap-1.5">
                        Target{' '}
                        {editingId === alert.id ? (
                          <input
                            type="number"
                            min="1"
                            autoFocus
                            value={editValue}
                            onChange={(e) => setEditValue(e.target.value)}
                            onBlur={() => commitEdit(alert)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') commitEdit(alert);
                              if (e.key === 'Escape') setEditingId(null);
                            }}
                            className="w-24 h-7 px-2 font-mono text-xs border border-teal-700 rounded bg-white text-slate-900 tabular-nums"
                          />
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingId(alert.id);
                              setEditValue(String(alert.targetPrice));
                            }}
                            className="font-mono font-medium text-teal-800 underline decoration-dotted underline-offset-2 tabular-nums cursor-pointer"
                          >
                            {formatPrice(alert.targetPrice, alert.currency)}
                          </button>
                        )}
                      </span>

                      <span>
                        Lowest seen{' '}
                        <span className="font-mono tabular-nums text-slate-800">
                          {formatPrice(alert.lowestSeenPrice, alert.currency)}
                        </span>
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap sm:flex-nowrap items-center justify-between lg:justify-end gap-5 shrink-0">
                    <PriceSparkline
                      points={alert.priceHistory ?? []}
                      targetPrice={alert.targetPrice}
                    />

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onCheckPrice(alert)}
                        disabled={isChecking}
                        aria-label={`Check latest price for ${alert.productTitle}`}
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${isChecking ? 'animate-spin' : ''}`} />
                        {isChecking ? 'Checking…' : 'Check'}
                      </button>

                      {safeHref && (
                        <a
                          href={safeHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`Open ${alert.bestStore}`}
                          className="p-2 text-slate-600 hover:text-slate-900 border border-slate-200 rounded-lg transition-colors"
                        >
                          <ArrowUpRight className="w-4 h-4" />
                        </a>
                      )}

                      <button
                        type="button"
                        onClick={() =>
                          onToggleStatus(
                            alert,
                            alert.status === 'paused'
                              ? alert.currentPrice <= alert.targetPrice
                                ? 'dropped'
                                : 'watching'
                              : 'paused'
                          )
                        }
                        aria-label={alert.status === 'paused' ? 'Resume alert' : 'Pause alert'}
                        className="p-2 text-slate-600 hover:text-slate-900 border border-slate-200 rounded-lg transition-colors cursor-pointer"
                      >
                        {alert.status === 'paused' ? (
                          <Play className="w-4 h-4" />
                        ) : (
                          <Pause className="w-4 h-4" />
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => onDelete(alert.id)}
                        aria-label={`Delete alert for ${alert.productTitle}`}
                        className="p-2 text-slate-500 hover:text-red-700 border border-slate-200 rounded-lg transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
