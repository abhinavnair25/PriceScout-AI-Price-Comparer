export type CurrencyCode = 'INR' | 'USD';

export type SearchInputMode = 'text' | 'image' | 'url';

export type ActiveTab = 'search' | 'alerts' | 'watchlist' | 'history';

export interface ProductOverview {
  title: string;
  brand: string;
  category: string;
  keyFeatures: string[];
  summary: string;
  typicalMrp: number | null;
  lowestPrice: number | null;
  highestPrice: number | null;
  currency: CurrencyCode;
  identifiedFrom: SearchInputMode;
  sourceUrl?: string;
}

export interface StoreListing {
  id: string;
  store: string;
  productTitle: string;
  price: number;
  originalPrice: number | null;
  discountPercent: number | null;
  inStock: boolean;
  accessible: boolean;
  deliveryEstimate: string;
  sellerRating: number | null;
  reviewCount: number | null;
  bankOffer: string | null;
  url: string;
  notes: string;
  pricePriorityRank: number;
  isCheapestAccessible: boolean;
  isLowestOverall: boolean;
}

export interface AlternativeProduct {
  id: string;
  title: string;
  brand: string;
  estimatedPrice: number;
  currency: CurrencyCode;
  rating: number | null;
  reviewCount: number | null;
  bestStore: string;
  url: string;
  sharedFeatures: string[];
  whyBetter: string;
  priceDifference: number | null;
}

export interface GroundedSource {
  url: string;
  title: string;
}

export interface SearchResponse {
  product: ProductOverview;
  listings: StoreListing[];
  alternatives: AlternativeProduct[];
  sources: GroundedSource[];
  searchedAt: string;
  dataMode?: 'live' | 'estimated';
  dataNotice?: string;
}

export interface PricePoint {
  price: number;
  recordedAt: string;
}

export type AlertStatus = 'watching' | 'dropped' | 'paused';

export interface PriceAlertRecord {
  id: string;
  ownerId: string;
  productTitle: string;
  brand: string;
  category: string;
  currency: CurrencyCode;
  initialPrice: number;
  currentPrice: number;
  targetPrice: number;
  lowestSeenPrice: number;
  bestStore: string;
  productUrl: string;
  priceHistory: PricePoint[];
  status: AlertStatus;
  lastCheckedAt: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface WatchlistRecord {
  id: string;
  ownerId: string;
  productTitle: string;
  brand: string;
  category: string;
  currency: CurrencyCode;
  lowestPrice: number;
  highestPrice: number;
  bestStore: string;
  bestUrl: string;
  listingCount: number;
  keyFeatures: string[];
  alternativeTitle: string;
  createdAt?: unknown;
}

export interface SearchHistoryRecord {
  id: string;
  ownerId: string;
  query: string;
  inputType: SearchInputMode;
  currency: CurrencyCode;
  lowestPrice: number;
  bestStore: string;
  resultCount: number;
  createdAt?: unknown;
}

export interface PriceCheckResponse {
  productTitle: string;
  latestPrice: number | null;
  store: string;
  url: string;
  inStock: boolean;
  note: string;
  checkedAt: string;
  sources: GroundedSource[];
}
