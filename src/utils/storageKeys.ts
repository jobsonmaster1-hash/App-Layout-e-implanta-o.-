export const STORAGE_KEYS = {
  storePrefix: 'adonai_v7_',
  dirtyStoresPrefix: 'adonai_dirty_v7_',
  storeUpdatedPrefix: 'adonai_updated_v7_',
  lastStore: 'adonai_last_store_v7',
  customCatalog: 'adonai_custom_catalog_v7',
  customStores: 'adonai_custom_stores_v7',
  completedStores: 'adonai_completed_v7',
  crest: 'adonai_crest_v7',
} as const;

export interface StorageWriteResult {
  ok: boolean;
  quotaExceeded: boolean;
}

export function getStoreStorageKey(storeId: string): string {
  return `${STORAGE_KEYS.storePrefix}${storeId}`;
}

export function getStoreDirtyKey(storeId: string): string {
  return `${STORAGE_KEYS.dirtyStoresPrefix}${storeId}`;
}

export function getStoreUpdatedAtKey(storeId: string): string {
  return `${STORAGE_KEYS.storeUpdatedPrefix}${storeId}`;
}

export function readStoreUpdatedAtMs(storeId: string): number {
  const raw = safeGetStorage(getStoreUpdatedAtKey(storeId));
  const num = raw ? Number(raw) : 0;
  return Number.isFinite(num) && num > 0 ? num : 0;
}

export function writeStoreUpdatedAtMs(storeId: string, ms: number = Date.now()): void {
  if (!isValidStoreId(storeId)) return;
  safeSetStorage(getStoreUpdatedAtKey(storeId), String(Math.max(0, Math.round(ms))));
}

export function isValidStoreId(storeId: string): boolean {
  return typeof storeId === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(storeId);
}

export function safeGetStorage(key: string): string | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage.getItem(key);
    }
  } catch {
    // Storage access blocked (private mode / sandbox)
  }
  return null;
}

export function safeRemoveStorage(key: string): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(key);
    }
  } catch {
    // Storage access blocked (private mode / sandbox)
  }
}

export function safeSetStorage(key: string, value: string): StorageWriteResult {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(key, value);
      return { ok: true, quotaExceeded: false };
    }
  } catch (err) {
    const isQuota =
      err instanceof DOMException &&
      (err.name === 'QuotaExceededError' ||
        err.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
        err.code === 22 ||
        err.code === 1014);
    return { ok: false, quotaExceeded: isQuota };
  }
  return { ok: false, quotaExceeded: false };
}

export function measureLocalStorageBytes(): number {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return 0;
    let total = 0;
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const k = window.localStorage.key(i);
      if (!k) continue;
      const v = window.localStorage.getItem(k) || '';
      total += (k.length + v.length) * 2;
    }
    return total;
  } catch {
    return 0;
  }
}
