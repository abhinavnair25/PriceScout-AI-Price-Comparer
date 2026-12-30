import { useState } from 'react';
import type { FormEvent } from 'react';
import { X } from 'lucide-react';
import type { CurrencyCode } from '../types';
import { formatPrice } from '../lib/format';

interface AlertModalProps {
  productTitle: string;
  currentPrice: number;
  bestStore: string;
  currency: CurrencyCode;
  isSaving: boolean;
  onClose: () => void;
  onConfirm: (targetPrice: number) => void;
}

export function AlertModal({
  productTitle,
  currentPrice,
  bestStore,
  currency,
  isSaving,
  onClose,
  onConfirm,
}: AlertModalProps) {
  const defaultTarget = Math.max(1, Math.round(currentPrice * 0.9));
  const [targetInput, setTargetInput] = useState(String(defaultTarget));
  const [error, setError] = useState<string | null>(null);

  const presets = [5, 10, 15, 20];

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const numeric = Math.round(Number(targetInput));
    if (!Number.isFinite(numeric) || numeric <= 0) {
      setError('Enter a valid target price greater than zero.');
      return;
    }
    setError(null);
    onConfirm(numeric);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="alert-modal-title"
    >
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-6 shadow-lg">
        <div className="flex items-start justify-between gap-4 mb-4">
          <div>
            <h2 id="alert-modal-title" className="text-lg font-semibold text-slate-900">
              Set price drop alert
            </h2>
            <p className="text-xs text-slate-500 mt-1 line-clamp-2">{productTitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center justify-between py-3 px-4 bg-slate-50 border border-slate-200 rounded-lg mb-5">
          <span className="text-xs text-slate-600">Current lowest ({bestStore})</span>
          <span className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
            {formatPrice(currentPrice, currency)}
          </span>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="target-price-input" className="block text-xs font-medium text-slate-700 mb-1.5">
              Alert me when price reaches ({currency === 'INR' ? '₹' : '$'})
            </label>
            <input
              id="target-price-input"
              type="number"
              min="1"
              step="1"
              value={targetInput}
              onChange={(e) => setTargetInput(e.target.value)}
              className="w-full h-11 px-3.5 font-mono text-sm text-slate-900 bg-white border border-slate-300 rounded-lg tabular-nums focus:outline-none focus:border-teal-700"
            />
            {error && <p className="text-xs text-red-700 mt-1.5">{error}</p>}
          </div>

          <div className="flex items-center gap-2">
            {presets.map((pct) => {
              const value = Math.max(1, Math.round(currentPrice * (1 - pct / 100)));
              const selected = Number(targetInput) === value;
              return (
                <button
                  key={pct}
                  type="button"
                  onClick={() => setTargetInput(String(value))}
                  className={`flex-1 py-1.5 text-xs font-mono rounded-md border transition-colors cursor-pointer ${
                    selected
                      ? 'bg-teal-50 border-teal-700 text-teal-800 font-medium'
                      : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
                  }`}
                >
                  -{pct}%
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-600 hover:text-slate-900 rounded-lg transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="px-5 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 disabled:bg-teal-700/60 rounded-lg transition-colors cursor-pointer"
            >
              {isSaving ? 'Saving…' : 'Create alert'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
