import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type {
  AlertStatus,
  CurrencyCode,
  PriceAlertRecord,
  PricePoint,
  SearchHistoryRecord,
  SearchInputMode,
  WatchlistRecord,
} from '../types';
import { getSafeExternalUrl, sanitizeDocId } from './format';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
testConnection();

export async function signInWithGoogle() {
  return signInWithPopup(auth, googleProvider);
}

export async function signOutUser() {
  return signOut(auth);
}

const VALID_ID_REGEX = /^[a-zA-Z0-9_\-]+$/;

function clampStr(val: string, maxLen: number): string {
  return val.trim().slice(0, maxLen);
}

function clampUrl(val: string): string {
  const safe = getSafeExternalUrl(val);
  return (safe ?? 'https://www.google.com/shopping').slice(0, 1000);
}

function toTimestampMs(val: unknown): number {
  if (
    val &&
    typeof val === 'object' &&
    'toMillis' in val &&
    typeof (val as { toMillis: unknown }).toMillis === 'function'
  ) {
    return (val as { toMillis: () => number }).toMillis();
  }
  if (typeof val === 'string') {
    const ms = Date.parse(val);
    return Number.isNaN(ms) ? 0 : ms;
  }
  return 0;
}

// Price Alerts
export async function fetchPriceAlerts(uid: string): Promise<PriceAlertRecord[]> {
  if (!uid || !VALID_ID_REGEX.test(uid)) return [];
  const pathForRead = 'priceAlerts';
  try {
    const q = query(
      collection(db, pathForRead),
      where('ownerId', '==', uid),
      limit(50)
    );
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => ({
      ...(d.data() as Omit<PriceAlertRecord, 'id'>),
      id: d.id,
    }));
    items.sort((a, b) => toTimestampMs(b.updatedAt ?? b.createdAt) - toTimestampMs(a.updatedAt ?? a.createdAt));
    return items;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, pathForRead);
  }
}

export async function createPriceAlert(params: {
  ownerId: string;
  productTitle: string;
  brand: string;
  category: string;
  currency: CurrencyCode;
  currentPrice: number;
  targetPrice: number;
  bestStore: string;
  productUrl: string;
}): Promise<PriceAlertRecord> {
  const id = sanitizeDocId('alert');
  const nowIso = new Date().toISOString().slice(0, 40);
  const currentPrice = Math.max(1, Math.round(params.currentPrice));
  const targetPrice = Math.max(1, Math.round(params.targetPrice));
  const status: AlertStatus = currentPrice <= targetPrice ? 'dropped' : 'watching';
  const priceHistory: PricePoint[] = [{ price: currentPrice, recordedAt: nowIso }];

  const payload = {
    ownerId: clampStr(params.ownerId, 128),
    productTitle: clampStr(params.productTitle, 180),
    brand: clampStr(params.brand || 'Various', 80),
    category: clampStr(params.category || 'Product', 60),
    currency: params.currency === 'USD' ? 'USD' : 'INR',
    initialPrice: currentPrice,
    currentPrice,
    targetPrice,
    lowestSeenPrice: currentPrice,
    bestStore: clampStr(params.bestStore || 'Online Store', 60),
    productUrl: clampUrl(params.productUrl),
    priceHistory,
    status,
    lastCheckedAt: nowIso,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const path = `priceAlerts/${id}`;
  try {
    await setDoc(doc(db, 'priceAlerts', id), payload);
    return {
      ...payload,
      id,
      currency: payload.currency as CurrencyCode,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateAlertAfterCheck(
  alert: PriceAlertRecord,
  nextPrice: number,
  bestStore: string,
  productUrl: string
): Promise<Partial<PriceAlertRecord>> {
  const safePrice = Math.max(1, Math.round(nextPrice));
  const nowIso = new Date().toISOString().slice(0, 40);
  const lowestSeenPrice = Math.min(alert.lowestSeenPrice, safePrice);
  const status: AlertStatus =
    alert.status === 'paused'
      ? 'paused'
      : safePrice <= alert.targetPrice || safePrice < alert.initialPrice
        ? 'dropped'
        : 'watching';

  const trimmedHistory = [...(alert.priceHistory ?? []).slice(-29), { price: safePrice, recordedAt: nowIso }];
  const updates = {
    currentPrice: safePrice,
    lowestSeenPrice,
    bestStore: clampStr(bestStore || alert.bestStore, 60),
    productUrl: clampUrl(productUrl || alert.productUrl),
    priceHistory: trimmedHistory,
    status,
    lastCheckedAt: nowIso,
    updatedAt: serverTimestamp(),
  };

  const path = `priceAlerts/${alert.id}`;
  try {
    await updateDoc(doc(db, 'priceAlerts', alert.id), updates);
    return { ...updates, updatedAt: nowIso };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateAlertTarget(
  alertId: string,
  targetPrice: number,
  currentPrice: number,
  currentStatus: AlertStatus
): Promise<{ targetPrice: number; status: AlertStatus; updatedAt: string }> {
  const safeTarget = Math.max(1, Math.round(targetPrice));
  const status: AlertStatus =
    currentStatus === 'paused'
      ? 'paused'
      : currentPrice <= safeTarget
        ? 'dropped'
        : 'watching';
  const nowIso = new Date().toISOString().slice(0, 40);
  const path = `priceAlerts/${alertId}`;
  try {
    await updateDoc(doc(db, 'priceAlerts', alertId), {
      targetPrice: safeTarget,
      status,
      updatedAt: serverTimestamp(),
    });
    return { targetPrice: safeTarget, status, updatedAt: nowIso };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateAlertStatus(
  alertId: string,
  status: AlertStatus
): Promise<void> {
  const path = `priceAlerts/${alertId}`;
  try {
    await updateDoc(doc(db, 'priceAlerts', alertId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deletePriceAlert(alertId: string): Promise<void> {
  const path = `priceAlerts/${alertId}`;
  try {
    await deleteDoc(doc(db, 'priceAlerts', alertId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// Watchlist
export async function fetchWatchlist(uid: string): Promise<WatchlistRecord[]> {
  if (!uid || !VALID_ID_REGEX.test(uid)) return [];
  const pathForRead = 'watchlist';
  try {
    const q = query(
      collection(db, pathForRead),
      where('ownerId', '==', uid),
      limit(50)
    );
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => ({
      ...(d.data() as Omit<WatchlistRecord, 'id'>),
      id: d.id,
    }));
    items.sort((a, b) => toTimestampMs(b.createdAt) - toTimestampMs(a.createdAt));
    return items;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, pathForRead);
  }
}

export async function saveToWatchlist(params: {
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
}): Promise<WatchlistRecord> {
  const id = sanitizeDocId('watch');
  const nowIso = new Date().toISOString();
  const payload = {
    ownerId: clampStr(params.ownerId, 128),
    productTitle: clampStr(params.productTitle, 180),
    brand: clampStr(params.brand || 'Various', 80),
    category: clampStr(params.category || 'Product', 60),
    currency: params.currency === 'USD' ? 'USD' : 'INR',
    lowestPrice: Math.max(1, Math.round(params.lowestPrice)),
    highestPrice: Math.max(1, Math.round(params.highestPrice)),
    bestStore: clampStr(params.bestStore || 'Online Store', 60),
    bestUrl: clampUrl(params.bestUrl),
    listingCount: Math.max(0, Math.round(params.listingCount)),
    keyFeatures: params.keyFeatures.slice(0, 6).map((f) => clampStr(f, 100)).filter(Boolean),
    alternativeTitle: clampStr(params.alternativeTitle || '', 160),
    createdAt: serverTimestamp(),
  };

  const path = `watchlist/${id}`;
  try {
    await setDoc(doc(db, 'watchlist', id), payload);
    return {
      ...payload,
      id,
      currency: payload.currency as CurrencyCode,
      createdAt: nowIso,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteWatchlistItem(itemId: string): Promise<void> {
  const path = `watchlist/${itemId}`;
  try {
    await deleteDoc(doc(db, 'watchlist', itemId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// Search History
export async function fetchSearchHistory(uid: string): Promise<SearchHistoryRecord[]> {
  if (!uid || !VALID_ID_REGEX.test(uid)) return [];
  const pathForRead = 'searchHistory';
  try {
    const q = query(
      collection(db, pathForRead),
      where('ownerId', '==', uid),
      limit(30)
    );
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => ({
      ...(d.data() as Omit<SearchHistoryRecord, 'id'>),
      id: d.id,
    }));
    items.sort((a, b) => toTimestampMs(b.createdAt) - toTimestampMs(a.createdAt));
    return items;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, pathForRead);
  }
}

export async function recordSearchHistory(params: {
  ownerId: string;
  query: string;
  inputType: SearchInputMode;
  currency: CurrencyCode;
  lowestPrice: number;
  bestStore: string;
  resultCount: number;
}): Promise<SearchHistoryRecord> {
  const id = sanitizeDocId('hist');
  const nowIso = new Date().toISOString();
  const payload = {
    ownerId: clampStr(params.ownerId, 128),
    query: clampStr(params.query || 'Product search', 300),
    inputType: params.inputType,
    currency: params.currency === 'USD' ? 'USD' : 'INR',
    lowestPrice: Math.max(0, Math.round(params.lowestPrice)),
    bestStore: clampStr(params.bestStore || 'Online Store', 60),
    resultCount: Math.max(0, Math.round(params.resultCount)),
    createdAt: serverTimestamp(),
  };

  const path = `searchHistory/${id}`;
  try {
    await setDoc(doc(db, 'searchHistory', id), payload);
    return {
      ...payload,
      id,
      currency: payload.currency as CurrencyCode,
      createdAt: nowIso,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteSearchHistoryEntry(entryId: string): Promise<void> {
  const path = `searchHistory/${entryId}`;
  try {
    await deleteDoc(doc(db, 'searchHistory', entryId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
