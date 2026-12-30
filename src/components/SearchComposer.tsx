import { useRef, useState } from 'react';
import type { ChangeEvent, DragEvent, FormEvent } from 'react';
import { Camera, Link2, Search, Upload, X } from 'lucide-react';
import type { CurrencyCode, SearchInputMode } from '../types';

interface SearchComposerProps {
  mode: SearchInputMode;
  onModeChange: (mode: SearchInputMode) => void;
  query: string;
  onQueryChange: (value: string) => void;
  url: string;
  onUrlChange: (value: string) => void;
  imagePreview: string | null;
  imageName: string | null;
  onImageSelected: (file: File) => void;
  onImageClear: () => void;
  currency: CurrencyCode;
  onCurrencyChange: (currency: CurrencyCode) => void;
  isLoading: boolean;
  onSubmit: () => void;
  validationError: string | null;
}

export function SearchComposer({
  mode,
  onModeChange,
  query,
  onQueryChange,
  url,
  onUrlChange,
  imagePreview,
  imageName,
  onImageSelected,
  onImageClear,
  currency,
  onCurrencyChange,
  isLoading,
  onSubmit,
  validationError,
}: SearchComposerProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleFormSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!isLoading) onSubmit();
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) onImageSelected(file);
    e.target.value = '';
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) onImageSelected(file);
  };

  const tabs: Array<{ id: SearchInputMode; label: string; icon: typeof Search }> = [
    { id: 'text', label: 'Product name', icon: Search },
    { id: 'image', label: 'Photo upload', icon: Camera },
    { id: 'url', label: 'Product link', icon: Link2 },
  ];

  return (
    <form
      onSubmit={handleFormSubmit}
      className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div
          role="tablist"
          aria-label="Search input method"
          className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg"
        >
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = mode === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onModeChange(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 ${
                  active
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>

        <div
          role="group"
          aria-label="Currency region"
          className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg"
        >
          {(['INR', 'USD'] as const).map((code) => (
            <button
              key={code}
              type="button"
              onClick={() => onCurrencyChange(code)}
              className={`px-2.5 py-1 text-xs font-mono font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 ${
                currency === code
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {code === 'INR' ? 'INR ₹' : 'USD $'}
            </button>
          ))}
        </div>
      </div>

      {mode === 'text' && (
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => onQueryChange(e.target.value)}
              placeholder="Enter product name, model, or brand (e.g. Sony WH-1000XM5)"
              aria-label="Product name"
              className="w-full h-12 pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-teal-700 transition-colors"
            />
          </div>
          <button
            type="submit"
            disabled={isLoading}
            className="h-12 px-6 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 disabled:bg-teal-700/60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
          >
            {isLoading ? 'Searching stores…' : 'Compare prices'}
          </button>
        </div>
      )}

      {mode === 'url' && (
        <div className="flex flex-col gap-3">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Link2 className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="url"
                value={url}
                onChange={(e) => onUrlChange(e.target.value)}
                placeholder="Paste a link from Flipkart, Amazon, Myntra, Ajio, or any store"
                aria-label="Product link"
                className="w-full h-12 pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-teal-700 transition-colors"
              />
            </div>
            <button
              type="submit"
              disabled={isLoading}
              className="h-12 px-6 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 disabled:bg-teal-700/60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
            >
              {isLoading ? 'Checking link…' : 'Compare prices'}
            </button>
          </div>
          <input
            type="text"
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            placeholder="Optional: preferred size, storage, or color (e.g. 256 GB, Size UK 9)"
            aria-label="Optional variant preference"
            className="w-full h-10 px-3.5 text-xs text-slate-700 placeholder:text-slate-400 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-teal-700 transition-colors"
          />
        </div>
      )}

      {mode === 'image' && (
        <div className="flex flex-col gap-3">
          {!imagePreview ? (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  fileInputRef.current?.click();
                }
              }}
              className={`border border-dashed rounded-lg p-6 text-center transition-colors cursor-pointer ${
                isDragging
                  ? 'border-teal-700 bg-teal-50/50'
                  : 'border-slate-300 bg-slate-50 hover:border-slate-400'
              }`}
            >
              <Upload className="w-5 h-5 text-slate-500 mx-auto mb-2" />
              <p className="text-sm font-medium text-slate-800">
                Drop a product photo here, or click to browse
              </p>
              <p className="text-xs text-slate-500 mt-1">
                JPEG, PNG, WebP, or GIF up to 4 MB
              </p>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                onChange={handleFileChange}
                className="hidden"
              />
            </div>
          ) : (
            <div className="flex items-center gap-4 p-3 bg-slate-50 border border-slate-200 rounded-lg">
              <img
                src={imagePreview}
                alt="Uploaded product preview"
                className="w-16 h-16 object-cover rounded-md border border-slate-200 bg-white shrink-0"
              />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-slate-900 truncate">
                  {imageName || 'Selected product image'}
                </p>
                <p className="text-xs text-slate-500 mt-0.5">
                  Ready to identify and compare prices across stores
                </p>
              </div>
              <button
                type="button"
                onClick={onImageClear}
                aria-label="Remove uploaded image"
                className="p-2 text-slate-500 hover:text-slate-800 rounded-md hover:bg-slate-200/70 transition-colors cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          <div className="flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              value={query}
              onChange={(e) => onQueryChange(e.target.value)}
              placeholder="Optional clue: brand, color, or variant to narrow the match"
              aria-label="Optional image clue"
              className="flex-1 h-11 px-3.5 text-sm text-slate-900 placeholder:text-slate-400 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-teal-700 transition-colors"
            />
            <button
              type="submit"
              disabled={isLoading}
              className="h-11 px-6 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 disabled:bg-teal-700/60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
            >
              {isLoading ? 'Identifying product…' : 'Find lowest price'}
            </button>
          </div>
        </div>
      )}

      {validationError && (
        <p role="alert" className="text-xs text-red-700 mt-3">
          {validationError}
        </p>
      )}
    </form>
  );
}
