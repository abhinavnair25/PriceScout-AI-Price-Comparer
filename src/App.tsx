import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import type { User } from 'firebase/auth';
import { ArrowUpRight, Headphones, Footprints, Watch } from 'lucide-react';
import type {
  ActiveTab,
  AlertStatus,
  AlternativeProduct,
  CurrencyCode,
  PriceAlertRecord,
  PriceCheckResponse,
  SearchHistoryRecord,
  SearchInputMode,
  SearchResponse,
  StoreListing,
  WatchlistRecord,
} from './types';
import {
  auth,
  createPriceAlert,
  deletePriceAlert,
  deleteSearchHistoryEntry,
  deleteWatchlistItem,
  fetchPriceAlerts,
  fetchSearchHistory,
  fetchWatchlist,
  recordSearchHistory,
  saveToWatchlist,
  signInWithGoogle,
  signOutUser,
  updateAlertAfterCheck,
  updateAlertStatus,
  updateAlertTarget,
} from './lib/firebase';
import { SearchComposer } from './components/SearchComposer';
import { ResultsView } from './components/ResultsView';
import { AlertsView } from './components/AlertsView';
import { WatchlistView } from './components/WatchlistView';
import { HistoryView } from './components/HistoryView';
import { AlertModal } from './components/AlertModal';

const HERO_IMAGE = '/src/assets/images/hero_price_comparison_1798104395015.jpg';

const FEATURED_LOOKUPS = [
  {
    title: 'Sony WH-1000XM5 Wireless Headphones',
    category: 'Audio hardware',
    query: 'Sony WH-1000XM5 wireless noise cancelling headphones',
    stores: 'Amazon.in · Flipkart · Croma · Reliance Digital',
    image: '/src/assets/images/cat_electronics_1798104393446.jpg',
    fallbackIcon: Headphones,
  },
  {
    title: 'ASICS Gel-Kayano / Classic Runners',
    category: 'Footwear',
    query: 'ASICS Gel-Lyte III men sneakers',
    stores: 'Myntra · Ajio · Flipkart · Amazon.in',
    image: '/src/assets/images/cat_sneakers_1798104394135.jpg',
    fallbackIcon: Footprints,
  },
  {
    title: 'Apple Watch Series 10 GPS 46mm',
    category: 'Wearables',
    query: 'Apple Watch Series 10 GPS 46mm',
    stores: 'Amazon.in · Flipkart · Croma · Vijay Sales',
    image: '/src/assets/images/cat_smartwatch_1798104394387.jpg',
    fallbackIcon: Watch,
  },
];

interface AlertDraft {
  productTitle: string;
  brand: string;
  category: string;
  currency: CurrencyCode;
  currentPrice: number;
  bestStore: string;
  productUrl: string;
}

interface ToastState {
  message: string;
  tone: 'info' | 'success' | 'error';
}

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('search');
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);

  // Search form state
  const [mode, setMode] = useState<SearchInputMode>('text');
  const [query, setQuery] = useState('');
  const [urlInput, setUrlInput] = useState('');
  const [currency, setCurrency] = useState<CurrencyCode>('INR');
  const [imageBase64, setImageBase64] = useState<string | null>(null);
  const [imageMimeType, setImageMimeType] = useState<string | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [imageName, setImageName] = useState<string | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);

  // Results state
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [directLinks, setDirectLinks] = useState<Array<{ store: string; url: string }>>([]);
  const [detectedQuery, setDetectedQuery] = useState<string | null>(null);
  const [result, setResult] = useState<SearchResponse | null>(null);
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [failedCardImages, setFailedCardImages] = useState<Record<string, boolean>>({});

  // Firebase persisted state
  const [alerts, setAlerts] = useState<PriceAlertRecord[]>([]);
  const [watchlist, setWatchlist] = useState<WatchlistRecord[]>([]);
  const [history, setHistory] = useState<SearchHistoryRecord[]>([]);
  const [checkingIds, setCheckingIds] = useState<Record<string, boolean>>({});
  const [isSavingWatchlist, setIsSavingWatchlist] = useState(false);
  const [isSavingAlert, setIsSavingAlert] = useState(false);

  // Modal & toast
  const [alertDraft, setAlertDraft] = useState<AlertDraft | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);

  const showToast = useCallback((message: string, tone: ToastState['tone'] = 'info') => {
    setToast({ message, tone });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 4000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  // Load user data when signed in
  useEffect(() => {
    if (!authReady) return;
    if (!user?.uid) {
      setAlerts([]);
      setWatchlist([]);
      setHistory([]);
      return;
    }

    const uid = user.uid;
    let active = true;
    Promise.all([
      fetchPriceAlerts(uid),
      fetchWatchlist(uid),
      fetchSearchHistory(uid),
    ])
      .then(([loadedAlerts, loadedWatch, loadedHistory]) => {
        if (!active) return;
        setAlerts(loadedAlerts);
        setWatchlist(loadedWatch);
        setHistory(loadedHistory);
      })
      .catch(() => {
        if (!active) return;
        showToast('Could not load saved items right now.', 'error');
      });

    return () => {
      active = false;
    };
  }, [authReady, user?.uid, showToast]);

  const handleSignIn = async () => {
    try {
      await signInWithGoogle();
      showToast('Signed in. Your alerts and watchlist now sync automatically.', 'success');
    } catch {
      showToast('Sign-in was cancelled or could not complete.', 'error');
    }
  };

  const handleSignOut = async () => {
    try {
      await signOutUser();
      showToast('Signed out.', 'info');
    } catch {
      showToast('Could not sign out right now.', 'error');
    }
  };

  const handleImageSelected = (file: File) => {
    const allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
    if (!allowed.includes(file.type)) {
      setValidationError('Please choose a JPEG, PNG, WebP, or GIF image.');
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      setValidationError('Image must be smaller than 4 MB.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = dataUrl.indexOf(',');
      if (commaIdx === -1) {
        setValidationError('Could not read the selected image.');
        return;
      }
      setValidationError(null);
      setImagePreview(dataUrl);
      setImageBase64(dataUrl.slice(commaIdx + 1));
      setImageMimeType(file.type);
      setImageName(file.name);
    };
    reader.readAsDataURL(file);
  };

  const handleImageClear = () => {
    setImageBase64(null);
    setImageMimeType(null);
    setImagePreview(null);
    setImageName(null);
  };

  const runSearch = useCallback(
    async (overrides?: {
      mode?: SearchInputMode;
      query?: string;
      url?: string;
      currency?: CurrencyCode;
      forceLive?: boolean;
    }) => {
      const targetMode = overrides?.mode ?? mode;
      const targetQuery = (overrides?.query ?? query).trim();
      const targetUrl = (overrides?.url ?? urlInput).trim();
      const targetCurrency = overrides?.currency ?? currency;
      const forceLive = overrides?.forceLive === true;

      if (targetMode === 'text' && !targetQuery) {
        setValidationError('Enter a product name, brand, or model to search.');
        return;
      }
      if (targetMode === 'url') {
        try {
          const parsed = new URL(targetUrl);
          if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
            setValidationError('Paste a valid link starting with https:// or http://.');
            return;
          }
        } catch {
          setValidationError('Paste a valid product URL from any online store.');
          return;
        }
      }
      if (targetMode === 'image' && (!imageBase64 || !imageMimeType)) {
        setValidationError('Upload a product photo first.');
        return;
      }

      setValidationError(null);
      setSearchError(null);
      setDirectLinks([]);
      setDetectedQuery(null);
      setActiveTab('search');
      setIsSearching(true);

      try {
        const res = await fetch('/api/search', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            mode: targetMode,
            query: targetQuery,
            url: targetMode === 'url' ? targetUrl : undefined,
            imageBase64: targetMode === 'image' ? imageBase64 : undefined,
            imageMimeType: targetMode === 'image' ? imageMimeType : undefined,
            currency: targetCurrency,
            ...(forceLive ? { forceLive: true } : {}),
          }),
        });

        const data = (await res.json()) as SearchResponse & {
          error?: string;
          directLinks?: Array<{ store: string; url: string }>;
          detectedQuery?: string;
        };
        if (!res.ok) {
          setSearchError(data.error || 'Could not search stores right now.');
          if (Array.isArray(data.directLinks) && data.directLinks.length > 0) {
            setDirectLinks(data.directLinks);
          }
          if (data.detectedQuery) {
            setDetectedQuery(data.detectedQuery);
          }
          return;
        }

        setResult(data);

        // Save search history if signed in
        if (user?.uid) {
          const cheapest = data.listings.find((l) => l.isCheapestAccessible) ?? data.listings[0];
          const historyQuery =
            targetMode === 'text'
              ? targetQuery
              : targetMode === 'url'
                ? data.product.title || targetUrl
                : data.product.title;
          recordSearchHistory({
            ownerId: user.uid,
            query: historyQuery,
            inputType: targetMode,
            currency: targetCurrency,
            lowestPrice: cheapest?.price ?? data.product.lowestPrice ?? 0,
            bestStore: cheapest?.store ?? 'Online Store',
            resultCount: data.listings.length,
          })
            .then((saved) => setHistory((prev) => [saved, ...prev].slice(0, 30)))
            .catch(() => {
              // non-blocking history write
            });
        }
      } catch {
        setSearchError('Network error while checking store prices. Please try again.');
      } finally {
        setIsSearching(false);
      }
    },
    [mode, query, urlInput, currency, imageBase64, imageMimeType, user?.uid]
  );

  const handleQuickSearch = (sampleQuery: string) => {
    setMode('text');
    setQuery(sampleQuery);
    void runSearch({ mode: 'text', query: sampleQuery });
  };

  const handleCompareAlternative = (alt: AlternativeProduct) => {
    setMode('text');
    setQuery(alt.title);
    void runSearch({ mode: 'text', query: alt.title, currency: alt.currency });
  };

  const openAlertForListing = async (listing: StoreListing) => {
    if (!result) return;
    if (!user) {
      showToast('Sign in with Google to save price drop alerts.', 'info');
      await handleSignIn();
      return;
    }
    setAlertDraft({
      productTitle: result.product.title,
      brand: result.product.brand,
      category: result.product.category,
      currency: result.product.currency,
      currentPrice: listing.price,
      bestStore: listing.store,
      productUrl: listing.url,
    });
  };

  const handleConfirmAlert = async (targetPrice: number) => {
    if (!user || !alertDraft) return;
    setIsSavingAlert(true);
    try {
      const created = await createPriceAlert({
        ownerId: user.uid,
        productTitle: alertDraft.productTitle,
        brand: alertDraft.brand,
        category: alertDraft.category,
        currency: alertDraft.currency,
        currentPrice: alertDraft.currentPrice,
        targetPrice,
        bestStore: alertDraft.bestStore,
        productUrl: alertDraft.productUrl,
      });
      setAlerts((prev) => [created, ...prev]);
      setAlertDraft(null);
      showToast('Price drop alert saved.', 'success');
    } catch {
      showToast('Could not save this price alert. Please try again.', 'error');
    } finally {
      setIsSavingAlert(false);
    }
  };

  const handleSaveWatchlist = async () => {
    if (!result) return;
    if (!user) {
      showToast('Sign in with Google to save items to your watchlist.', 'info');
      await handleSignIn();
      return;
    }
    const cheapest = result.listings.find((l) => l.isCheapestAccessible) ?? result.listings[0];
    if (!cheapest) return;
    setIsSavingWatchlist(true);
    try {
      const saved = await saveToWatchlist({
        ownerId: user.uid,
        productTitle: result.product.title,
        brand: result.product.brand,
        category: result.product.category,
        currency: result.product.currency,
        lowestPrice: cheapest.price,
        highestPrice: result.product.highestPrice ?? cheapest.price,
        bestStore: cheapest.store,
        bestUrl: cheapest.url,
        listingCount: result.listings.length,
        keyFeatures: result.product.keyFeatures,
        alternativeTitle: result.alternatives[0]?.title ?? '',
      });
      setWatchlist((prev) => [saved, ...prev]);
      showToast('Added to your watchlist.', 'success');
    } catch {
      showToast('Could not save to your watchlist.', 'error');
    } finally {
      setIsSavingWatchlist(false);
    }
  };

  const handleCheckAlertPrice = async (alert: PriceAlertRecord) => {
    setCheckingIds((prev) => ({ ...prev, [alert.id]: true }));
    try {
      const res = await fetch('/api/check-price', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productTitle: alert.productTitle,
          store: alert.bestStore,
          currency: alert.currency,
          currentPrice: alert.currentPrice,
        }),
      });
      const data = (await res.json()) as PriceCheckResponse & { error?: string };
      if (!res.ok || !data.latestPrice) {
        showToast(data.error || 'Could not refresh the latest price.', 'error');
        return;
      }

      const updates = await updateAlertAfterCheck(
        alert,
        data.latestPrice,
        data.store,
        data.url
      );

      setAlerts((prev) =>
        prev.map((a) => (a.id === alert.id ? { ...a, ...updates } : a))
      );

      if (data.latestPrice <= alert.targetPrice) {
        showToast(`Target reached for ${alert.productTitle} at ${data.store}.`, 'success');
      } else if (data.latestPrice < alert.currentPrice) {
        showToast(`Price dropped on ${alert.productTitle}.`, 'success');
      } else {
        showToast(`Updated price from ${data.store}.`, 'info');
      }
    } catch {
      showToast('Failed to check live price.', 'error');
    } finally {
      setCheckingIds((prev) => {
        const next = { ...prev };
        delete next[alert.id];
        return next;
      });
    }
  };

  const handleCheckAllAlerts = async () => {
    const active = alerts.filter((a) => a.status !== 'paused');
    for (const alert of active) {
      await handleCheckAlertPrice(alert);
    }
  };

  const handleUpdateAlertTarget = async (alert: PriceAlertRecord, targetPrice: number) => {
    try {
      const updated = await updateAlertTarget(
        alert.id,
        targetPrice,
        alert.currentPrice,
        alert.status
      );
      setAlerts((prev) =>
        prev.map((a) => (a.id === alert.id ? { ...a, ...updated } : a))
      );
      showToast('Target price updated.', 'success');
    } catch {
      showToast('Could not update target price.', 'error');
    }
  };

  const handleToggleAlertStatus = async (alert: PriceAlertRecord, nextStatus: AlertStatus) => {
    try {
      await updateAlertStatus(alert.id, nextStatus);
      setAlerts((prev) =>
        prev.map((a) => (a.id === alert.id ? { ...a, status: nextStatus } : a))
      );
    } catch {
      showToast('Could not update alert status.', 'error');
    }
  };

  const handleDeleteAlert = async (alertId: string) => {
    try {
      await deletePriceAlert(alertId);
      setAlerts((prev) => prev.filter((a) => a.id !== alertId));
      showToast('Alert removed.', 'info');
    } catch {
      showToast('Could not delete alert.', 'error');
    }
  };

  const handleDeleteWatchlist = async (id: string) => {
    try {
      await deleteWatchlistItem(id);
      setWatchlist((prev) => prev.filter((w) => w.id !== id));
      showToast('Removed from watchlist.', 'info');
    } catch {
      showToast('Could not remove item.', 'error');
    }
  };

  const handleDeleteHistory = async (id: string) => {
    try {
      await deleteSearchHistoryEntry(id);
      setHistory((prev) => prev.filter((h) => h.id !== id));
    } catch {
      showToast('Could not delete history entry.', 'error');
    }
  };

  const isCurrentSaved = Boolean(
    result &&
      watchlist.some(
        (w) => w.productTitle.toLowerCase() === result.product.title.toLowerCase()
      )
  );

  const navItems: Array<{ id: ActiveTab; label: string }> = [
    { id: 'search', label: 'Search' },
    { id: 'alerts', label: 'Alerts' },
    { id: 'watchlist', label: 'Watchlist' },
    { id: 'history', label: 'History' },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[#F8F9FA] text-slate-900">
      {/* Strict 3-zone Top Bar Contract */}
      <header className="sticky top-0 z-40 bg-[#F8F9FA]/95 backdrop-blur-sm border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => {
              setActiveTab('search');
              setResult(null);
              setSearchError(null);
            }}
            className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
          >
            PriceScout
          </button>

          <nav
            aria-label="Primary navigation"
            className="hidden sm:flex items-center gap-6"
          >
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`py-1 text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'text-slate-900 border-teal-700'
                      : 'text-slate-600 border-transparent hover:text-slate-900'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center shrink-0">
            {user ? (
              <button
                type="button"
                onClick={handleSignOut}
                title={`Signed in as ${user.email ?? 'Google user'}. Click to sign out.`}
                className="px-4 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-200 hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {user.displayName ? `${user.displayName.split(' ')[0]} · Sign out` : 'Sign out'}
              </button>
            ) : (
              <button
                type="button"
                onClick={handleSignIn}
                className="px-4 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Sign in
              </button>
            )}
          </div>
        </div>

        {/* Compact mobile tab row */}
        <nav
          aria-label="Mobile navigation"
          className="flex sm:hidden items-center justify-around border-t border-slate-200/70 px-2 h-11"
        >
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`px-3 py-1.5 text-xs font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'text-slate-900 border-teal-700'
                    : 'text-slate-600 border-transparent'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-5 sm:px-8 py-10 sm:py-12">
        {activeTab === 'search' && (
          <div className="space-y-12">
            {!result && !isSearching ? (
              <>
                {/* Split Storefront Hero */}
                <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
                  <div className="lg:col-span-7 flex flex-col justify-center">
                    <p className="text-xs font-medium text-teal-800 mb-3">
                      Flipkart · Amazon · Myntra · Ajio · Nykaa · Purplle · Plum · Tira
                    </p>
                    <h1
                      className="font-display text-3xl sm:text-5xl font-bold text-slate-900 tracking-tight leading-[1.08] text-balance"
                    >
                      Find the lowest accessible price across every store
                    </h1>
                    <p className="text-base text-slate-600 leading-relaxed mt-4 max-w-xl">
                      Search by product name, upload a photo, or paste any shopping link. We rank in-stock, easily accessible listings by price, flag drop targets, and surface better-reviewed alternatives.
                    </p>

                    <div className="mt-7">
                      <SearchComposer
                        mode={mode}
                        onModeChange={(next) => {
                          setMode(next);
                          setValidationError(null);
                        }}
                        query={query}
                        onQueryChange={setQuery}
                        url={urlInput}
                        onUrlChange={setUrlInput}
                        imagePreview={imagePreview}
                        imageName={imageName}
                        onImageSelected={handleImageSelected}
                        onImageClear={handleImageClear}
                        currency={currency}
                        onCurrencyChange={setCurrency}
                        isLoading={isSearching}
                        onSubmit={() => void runSearch()}
                        validationError={validationError}
                      />
                    </div>
                  </div>

                  <div className="lg:col-span-5">
                    <div className="h-64 sm:h-80 lg:h-full w-full rounded-xl overflow-hidden border border-slate-200 bg-slate-200">
                      {!heroImgFailed ? (
                        <img
                          src={HERO_IMAGE}
                          alt="Curated everyday essentials including wireless headphones, running shoe, titanium smartwatch, and sunglasses on stone"
                          referrerPolicy="no-referrer"
                          onError={() => setHeroImgFailed(true)}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-slate-100 to-slate-200 p-8 text-center">
                          <p className="font-display text-lg font-semibold text-slate-700">
                            Compare live prices across major retailers
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                </section>

                {searchError && (
                  <div
                    role="alert"
                    className="bg-white border border-red-200 rounded-xl p-5 space-y-4"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <p className="text-sm text-red-800 leading-relaxed">{searchError}</p>
                      <button
                        type="button"
                        onClick={() => void runSearch()}
                        className="text-xs font-medium text-red-800 underline whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-center"
                      >
                        Retry
                      </button>
                    </div>
                    {directLinks.length > 0 && (
                      <div className="pt-3 border-t border-slate-100">
                        <p className="text-xs text-slate-600 mb-2.5">
                          Open store search results directly{detectedQuery ? ` for “${detectedQuery}”` : ''}:
                        </p>
                        <div className="flex flex-wrap gap-2">
                          {directLinks.map((link) => (
                            <a
                              key={link.store}
                              href={link.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-800 bg-slate-50 hover:bg-slate-900 hover:text-white border border-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
                            >
                              {link.store}
                              <ArrowUpRight className="w-3.5 h-3.5" />
                            </a>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Featured Live Comparisons (3-column uniform grid) */}
                <section className="pt-4">
                  <div className="flex items-end justify-between gap-4 mb-6">
                    <div>
                      <h2 className="text-xl font-semibold text-slate-900 tracking-tight">
                        Quick price comparisons
                      </h2>
                      <p className="text-sm text-slate-600 mt-1">
                        Run a live multi-store search on popular categories.
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    {FEATURED_LOOKUPS.map((item) => {
                      const FallbackIcon = item.fallbackIcon;
                      const failed = !!failedCardImages[item.title];
                      return (
                        <button
                          key={item.title}
                          type="button"
                          onClick={() => handleQuickSearch(item.query)}
                          className="group text-left bg-white border border-slate-200 rounded-xl overflow-hidden hover:-translate-y-0.5 transition-transform cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
                        >
                          <div className="aspect-[4/3] w-full bg-slate-100 overflow-hidden">
                            {!failed ? (
                              <img
                                src={item.image}
                                alt={item.title}
                                referrerPolicy="no-referrer"
                                onError={() =>
                                  setFailedCardImages((prev) => ({ ...prev, [item.title]: true }))
                                }
                                className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
                              />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-slate-100 to-slate-200">
                                <FallbackIcon className="w-10 h-10 text-slate-400" />
                              </div>
                            )}
                          </div>
                          <div className="p-5">
                            <p className="text-xs text-slate-500">{item.category}</p>
                            <h3 className="text-base font-semibold text-slate-900 mt-1 flex items-center justify-between gap-2">
                              <span className="truncate">{item.title}</span>
                              <ArrowUpRight className="w-4 h-4 text-slate-400 group-hover:text-teal-700 transition-colors shrink-0" />
                            </h3>
                            <p className="text-xs text-slate-500 mt-1.5 truncate">
                              {item.stores}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </section>
              </>
            ) : (
              <div className="space-y-8">
                <SearchComposer
                  mode={mode}
                  onModeChange={(next) => {
                    setMode(next);
                    setValidationError(null);
                  }}
                  query={query}
                  onQueryChange={setQuery}
                  url={urlInput}
                  onUrlChange={setUrlInput}
                  imagePreview={imagePreview}
                  imageName={imageName}
                  onImageSelected={handleImageSelected}
                  onImageClear={handleImageClear}
                  currency={currency}
                  onCurrencyChange={setCurrency}
                  isLoading={isSearching}
                  onSubmit={() => void runSearch()}
                  validationError={validationError}
                />

                {searchError && (
                  <div
                    role="alert"
                    className="bg-white border border-red-200 rounded-xl p-5 space-y-4"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <p className="text-sm text-red-800 leading-relaxed">{searchError}</p>
                      <button
                        type="button"
                        onClick={() => void runSearch()}
                        className="text-xs font-medium text-red-800 underline whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-center"
                      >
                        Retry
                      </button>
                    </div>
                    {directLinks.length > 0 && (
                      <div className="pt-3 border-t border-slate-100">
                        <p className="text-xs text-slate-600 mb-2.5">
                          Open store search results directly{detectedQuery ? ` for “${detectedQuery}”` : ''}:
                        </p>
                        <div className="flex flex-wrap gap-2">
                          {directLinks.map((link) => (
                            <a
                              key={link.store}
                              href={link.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-800 bg-slate-50 hover:bg-slate-900 hover:text-white border border-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
                            >
                              {link.store}
                              <ArrowUpRight className="w-3.5 h-3.5" />
                            </a>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {isSearching && (
                  <div className="space-y-6" aria-busy="true" aria-label="Searching online stores">
                    <div className="bg-white border border-slate-200 rounded-xl p-7">
                      <p className="text-sm font-medium text-teal-800">
                        Searching Flipkart, Amazon, Myntra, Ajio, Nykaa, Purplle, Plum, and more…
                      </p>
                      <p className="text-xs text-slate-500 mt-1">
                        Checking live stock accessibility, sorting by lowest price, and comparing higher-reviewed alternatives.
                      </p>
                      <div className="mt-6 space-y-3 animate-pulse">
                        <div className="h-5 bg-slate-200 rounded w-2/3" />
                        <div className="h-4 bg-slate-100 rounded w-1/2" />
                        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 pt-4">
                          <div className="h-12 bg-slate-100 rounded" />
                          <div className="h-12 bg-slate-100 rounded" />
                          <div className="h-12 bg-slate-100 rounded" />
                          <div className="h-12 bg-slate-100 rounded" />
                        </div>
                      </div>
                    </div>

                    <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100 animate-pulse">
                      {[1, 2, 3, 4].map((row) => (
                        <div key={row} className="p-5 flex items-center justify-between gap-6">
                          <div className="space-y-2 flex-1">
                            <div className="h-4 bg-slate-200 rounded w-1/4" />
                            <div className="h-3 bg-slate-100 rounded w-2/3" />
                          </div>
                          <div className="h-6 bg-slate-200 rounded w-24" />
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {!isSearching && result && (
                  <ResultsView
                    result={result}
                    isSaved={isCurrentSaved}
                    onOpenAlertModal={(listing) => void openAlertForListing(listing)}
                    onSaveWatchlist={() => void handleSaveWatchlist()}
                    onCompareAlternative={handleCompareAlternative}
                    onRetryLive={() => void runSearch({ forceLive: true })}
                    isSavingWatchlist={isSavingWatchlist}
                  />
                )}
              </div>
            )}
          </div>
        )}

        {activeTab === 'alerts' && (
          <AlertsView
            alerts={alerts}
            isSignedIn={Boolean(user)}
            onSignIn={() => void handleSignIn()}
            checkingIds={checkingIds}
            onCheckPrice={(alert) => void handleCheckAlertPrice(alert)}
            onCheckAll={() => void handleCheckAllAlerts()}
            onUpdateTarget={(alert, target) => void handleUpdateAlertTarget(alert, target)}
            onToggleStatus={(alert, next) => void handleToggleAlertStatus(alert, next)}
            onDelete={(id) => void handleDeleteAlert(id)}
            onSearchProduct={handleQuickSearch}
          />
        )}

        {activeTab === 'watchlist' && (
          <WatchlistView
            items={watchlist}
            isSignedIn={Boolean(user)}
            onSignIn={() => void handleSignIn()}
            onSearchProduct={handleQuickSearch}
            onCreateAlertFromItem={(item) =>
              setAlertDraft({
                productTitle: item.productTitle,
                brand: item.brand,
                category: item.category,
                currency: item.currency,
                currentPrice: item.lowestPrice,
                bestStore: item.bestStore,
                productUrl: item.bestUrl,
              })
            }
            onDelete={(id) => void handleDeleteWatchlist(id)}
          />
        )}

        {activeTab === 'history' && (
          <HistoryView
            entries={history}
            isSignedIn={Boolean(user)}
            onSignIn={() => void handleSignIn()}
            onRunSearch={handleQuickSearch}
            onDelete={(id) => void handleDeleteHistory(id)}
          />
        )}
      </main>

      <footer className="border-t border-slate-200 bg-white mt-12">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 py-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
          <span>PriceScout · Cross-store price comparison &amp; drop alerts</span>
          <span>Live prices verified from public retail listings</span>
        </div>
      </footer>

      {alertDraft && (
        <AlertModal
          productTitle={alertDraft.productTitle}
          currentPrice={alertDraft.currentPrice}
          bestStore={alertDraft.bestStore}
          currency={alertDraft.currency}
          isSaving={isSavingAlert}
          onClose={() => setAlertDraft(null)}
          onConfirm={(target) => void handleConfirmAlert(target)}
        />
      )}

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-5 right-5 z-50 px-4 py-3 text-xs font-medium rounded-lg shadow-lg border max-w-sm ${
            toast.tone === 'success'
              ? 'bg-teal-900 text-white border-teal-800'
              : toast.tone === 'error'
                ? 'bg-red-900 text-white border-red-800'
                : 'bg-slate-900 text-white border-slate-800'
          }`}
        >
          {toast.message}
        </div>
      )}
    </div>
  );
}
