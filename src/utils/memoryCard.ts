import { STORES } from '../data/adonaiData';
import {
  BoardKey,
  CatalogItem,
  CompletedStoreRecord,
  StoreInfo,
  StoreState,
} from '../types';
import { computeStoreReadinessMetrics } from './completedStores';
import { MAX_CUSTOM_STORES, sanitizeStoreInfoEntry } from './customStores';
import { isValidStoreId, measureLocalStorageBytes } from './storageKeys';
import { reconcileStoreCompletion } from './storeCodec';
import { normalizeStoreState } from './storeNormalize';

const DB_NAME = 'adonai_memory_card_v1';
const DB_VERSION = 1;
const KV_STORE = 'kv';
const CHECKPOINT_STORE = 'checkpoints';
const MAX_CHECKPOINTS = 20;
const MAX_AUTO_CHECKPOINTS = 8;

const BOARD_KEYS: BoardKey[] = ['pa', 'pb', 'bov', 'sui', 'ave'];

export interface MemoryCardStoreMeta {
  storeId: string;
  updatedAtMs: number;
  updatedAtIso: string;
}

export interface MemoryCardArchive {
  version: 1;
  app: 'adonai-planograma';
  exportedAt: string;
  lastStoreId: string;
  crestSrc: string | null;
  customCatalog: CatalogItem[];
  customStores?: StoreInfo[];
  stores: Record<string, StoreState>;
  completedRecords: CompletedStoreRecord[];
  storeUpdatedAt?: Record<string, number>;
}

export interface MemoryCheckpoint {
  id: string;
  createdAt: string;
  label: string;
  kind: 'manual' | 'auto';
  activeStoreId: string;
  storeIds: string[];
  completedCount: number;
  totalFrontsActive: number;
  payloadSizeBytes: number;
  archive: MemoryCardArchive;
}

export interface MemoryCardStats {
  savedStoreCount: number;
  completedCount: number;
  customCatalogCount: number;
  totalPhotosCount: number;
  totalCutSheetsCount: number;
  payloadSizeBytes: number;
}

export interface MemoryCardHydratedState {
  supported: boolean;
  stores: Record<string, StoreState>;
  storeMeta: Record<string, MemoryCardStoreMeta>;
  completedRecords: CompletedStoreRecord[] | null;
  customCatalog: CatalogItem[] | null;
  customStores: StoreInfo[] | null;
  crestSrc: string | null | undefined;
  lastStoreId: string | null;
  checkpoints: MemoryCheckpoint[];
}

export interface MemoryCardDiagnostics {
  idbAvailable: boolean;
  localStorageBytes: number;
  idbUsageBytes: number | null;
  idbQuotaBytes: number | null;
  checkpointsCount: number;
  savedStoresCount: number;
}

export interface StoreCardSummary {
  storeId: string;
  storeName: string;
  hasCustomSaved: boolean;
  isCompleted: boolean;
  updatedAtMs: number;
  totalFronts: number;
  occupancyPercent: number;
  photoCount: number;
  cutSheetCount: number;
  osDoneCount: number;
  osTotalCount: number;
}

export function countStoreMediaAssets(state: StoreState): number {
  let count = 0;
  for (const key of BOARD_KEYS) {
    if (state.photos?.[key]?.src) count += 1;
    const frames = state.boardFrames?.[key];
    if (Array.isArray(frames)) {
      frames.forEach((f) => {
        if (f?.photo?.src) count += 1;
      });
    }
  }
  if (Array.isArray(state.bookExtras)) {
    count += state.bookExtras.filter((e) => Boolean(e?.src)).length;
  }
  if (Array.isArray(state.cutSheets)) {
    count += state.cutSheets.filter((c) => Boolean(c?.photoSrc)).length;
  }
  return count;
}

/**
 * Resolves whether cloud data should overwrite a local store copy without silent data loss.
 * Local dirty edits are always protected; if timestamps exist and local is strictly newer, keep local.
 */
export function shouldCloudOverwriteLocal(params: {
  hasLocalDirtyFlag: boolean;
  hasPendingCloudWrite: boolean;
  localUpdatedAtMs: number;
  cloudUpdatedAtMs: number;
}): boolean {
  if (params.hasLocalDirtyFlag || params.hasPendingCloudWrite) {
    return false;
  }
  if (
    params.localUpdatedAtMs > 0 &&
    params.cloudUpdatedAtMs > 0 &&
    params.localUpdatedAtMs > params.cloudUpdatedAtMs + 2000
  ) {
    return false;
  }
  return true;
}

export function buildMemoryCardArchive(input: {
  lastStoreId: string;
  crestSrc: string | null;
  customCatalog: CatalogItem[];
  customStores?: StoreInfo[];
  stores: Record<string, StoreState>;
  completedRecords: CompletedStoreRecord[];
  storeUpdatedAt?: Record<string, number>;
  exportedAt?: string;
}): MemoryCardArchive {
  const safeCompleted = (input.completedRecords || []).map((rec) => ({
    ...rec,
    snapshot: rec.snapshot
      ? normalizeStoreState(rec.snapshot, rec.storeId)
      : undefined,
  }));

  const normalizedStores: Record<string, StoreState> = {};
  Object.entries(input.stores || {}).forEach(([storeId, rawState]) => {
    if (!isValidStoreId(storeId)) return;
    normalizedStores[storeId] = reconcileStoreCompletion(
      normalizeStoreState(rawState, storeId),
      storeId,
      safeCompleted
    );
  });

  const cleanCatalog = (input.customCatalog || [])
    .filter(
      (item): item is CatalogItem =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof item.c === 'string' &&
        typeof item.n === 'string' &&
        typeof item.t === 'string' &&
        typeof item.p === 'string'
    )
    .slice(0, 500);

  const cleanCustomStores = (input.customStores || [])
    .map((s) => sanitizeStoreInfoEntry(s))
    .filter((s): s is StoreInfo => Boolean(s))
    .slice(0, MAX_CUSTOM_STORES);

  return {
    version: 1,
    app: 'adonai-planograma',
    exportedAt: input.exportedAt || new Date().toISOString(),
    lastStoreId: isValidStoreId(input.lastStoreId) ? input.lastStoreId : 'cachamorra',
    crestSrc: typeof input.crestSrc === 'string' && input.crestSrc ? input.crestSrc : null,
    customCatalog: cleanCatalog,
    ...(cleanCustomStores.length > 0 ? { customStores: cleanCustomStores } : {}),
    stores: normalizedStores,
    completedRecords: safeCompleted,
    storeUpdatedAt: input.storeUpdatedAt ? { ...input.storeUpdatedAt } : {},
  };
}

export function computeArchiveStats(archive: MemoryCardArchive): MemoryCardStats {
  const storeList = Object.values(archive.stores || {});
  let totalPhotosCount = 0;
  let totalCutSheetsCount = 0;
  storeList.forEach((st) => {
    totalPhotosCount += countStoreMediaAssets(st);
    totalCutSheetsCount += Array.isArray(st.cutSheets) ? st.cutSheets.length : 0;
  });

  let payloadSizeBytes = 0;
  try {
    payloadSizeBytes = new TextEncoder().encode(JSON.stringify(archive)).length;
  } catch {
    payloadSizeBytes = 0;
  }

  return {
    savedStoreCount: storeList.length,
    completedCount: (archive.completedRecords || []).length,
    customCatalogCount: (archive.customCatalog || []).length,
    totalPhotosCount,
    totalCutSheetsCount,
    payloadSizeBytes,
  };
}

export type ParsedBackupPayload =
  | { kind: 'memory_card'; archive: MemoryCardArchive }
  | {
      kind: 'single_store';
      storeId: string;
      state: StoreState;
      completedRecord?: CompletedStoreRecord;
    };

export function parseMemoryCardImport(
  rawTextOrObj: string | unknown,
  fallbackStoreId: string
): ParsedBackupPayload | null {
  let parsed: unknown = rawTextOrObj;
  if (typeof rawTextOrObj === 'string') {
    try {
      parsed = JSON.parse(rawTextOrObj);
    } catch {
      return null;
    }
  }
  if (!parsed || typeof parsed !== 'object') return null;
  const obj = parsed as Record<string, unknown>;

  // Full Memory Card Archive format
  if (obj.app === 'adonai-planograma' && obj.stores && typeof obj.stores === 'object') {
    const rawStores = obj.stores as Record<string, unknown>;
    const rawCompleted = Array.isArray(obj.completedRecords)
      ? (obj.completedRecords as CompletedStoreRecord[])
      : [];
    const rawCatalog = Array.isArray(obj.customCatalog)
      ? (obj.customCatalog as CatalogItem[])
      : [];
    const rawCustomStores = Array.isArray(obj.customStores)
      ? (obj.customStores as StoreInfo[])
      : [];
    const archive = buildMemoryCardArchive({
      lastStoreId:
        typeof obj.lastStoreId === 'string' && isValidStoreId(obj.lastStoreId)
          ? obj.lastStoreId
          : fallbackStoreId,
      crestSrc: typeof obj.crestSrc === 'string' ? obj.crestSrc : null,
      customCatalog: rawCatalog,
      customStores: rawCustomStores,
      stores: rawStores as Record<string, StoreState>,
      completedRecords: rawCompleted,
      storeUpdatedAt:
        obj.storeUpdatedAt && typeof obj.storeUpdatedAt === 'object'
          ? (obj.storeUpdatedAt as Record<string, number>)
          : undefined,
      exportedAt: typeof obj.exportedAt === 'string' ? obj.exportedAt : undefined,
    });
    return { kind: 'memory_card', archive };
  }

  // Legacy single-store or concluded-store JSON format
  if (obj.state && typeof obj.state === 'object') {
    const sid =
      typeof obj.store === 'string' && isValidStoreId(obj.store)
        ? obj.store
        : fallbackStoreId;
    const state = normalizeStoreState(obj.state, sid);
    const maybeRec =
      obj.record && typeof obj.record === 'object'
        ? (obj.record as CompletedStoreRecord)
        : undefined;
    return { kind: 'single_store', storeId: sid, state, completedRecord: maybeRec };
  }

  return null;
}

export function buildCheckpointRecord(input: {
  label: string;
  kind: 'manual' | 'auto';
  activeStoreId: string;
  archive: MemoryCardArchive;
}): MemoryCheckpoint {
  const activeState = input.archive.stores[input.activeStoreId];
  const metrics = activeState ? computeStoreReadinessMetrics(activeState) : null;
  const stats = computeArchiveStats(input.archive);
  const now = new Date();
  return {
    id: `chk_${now.getTime()}_${Math.random().toString(36).slice(2, 7)}`,
    createdAt: now.toISOString(),
    label: input.label.trim() || (input.kind === 'manual' ? 'Ponto Manual' : 'Backup Automático'),
    kind: input.kind,
    activeStoreId: input.activeStoreId,
    storeIds: Object.keys(input.archive.stores),
    completedCount: input.archive.completedRecords.length,
    totalFrontsActive: metrics?.totalFronts || 0,
    payloadSizeBytes: stats.payloadSizeBytes,
    archive: input.archive,
  };
}

export function trimCheckpointsList(list: MemoryCheckpoint[]): MemoryCheckpoint[] {
  const sorted = [...list].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const manuals: MemoryCheckpoint[] = [];
  const autos: MemoryCheckpoint[] = [];
  for (const item of sorted) {
    if (item.kind === 'manual') manuals.push(item);
    else autos.push(item);
  }
  const keptAutos = autos.slice(0, MAX_AUTO_CHECKPOINTS);
  return [...manuals, ...keptAutos]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, MAX_CHECKPOINTS);
}

export function buildStoreCardSummaries(input: {
  storesList?: StoreInfo[];
  storesCache: Record<string, StoreState>;
  storeMeta: Record<string, MemoryCardStoreMeta>;
  completedRecords: CompletedStoreRecord[];
  loadFallbackStore: (storeId: string) => { state: StoreState; hasSavedKey: boolean; updatedAtMs: number };
}): StoreCardSummary[] {
  const completedIds = new Set(input.completedRecords.map((r) => r.storeId));
  const list = input.storesList && input.storesList.length > 0 ? input.storesList : STORES;
  return list.map((store) => {
    const cached = input.storesCache[store.id];
    const fallback = cached ? null : input.loadFallbackStore(store.id);
    const state = cached || fallback!.state;
    const hasCustomSaved = Boolean(cached) || Boolean(fallback?.hasSavedKey);
    const updatedAtMs =
      input.storeMeta[store.id]?.updatedAtMs || fallback?.updatedAtMs || 0;
    const metrics = computeStoreReadinessMetrics(state);
    return {
      storeId: store.id,
      storeName: store.name,
      hasCustomSaved,
      isCompleted: completedIds.has(store.id) || Boolean(state.completion?.completed),
      updatedAtMs,
      totalFronts: metrics.totalFronts,
      occupancyPercent: metrics.occupancyPercent,
      photoCount: metrics.photoCount,
      cutSheetCount: metrics.cutSheetCount || 0,
      osDoneCount: metrics.osDoneCount,
      osTotalCount: metrics.osTotalCount,
    };
  });
}

// ===============================================================
// IndexedDB Driver (Safe Browser Persistence with Offline Capacity)
// ===============================================================

function isIndexedDbSupported(): boolean {
  try {
    return typeof window !== 'undefined' && 'indexedDB' in window && Boolean(window.indexedDB);
  } catch {
    return false;
  }
}

function openMemoryCardDb(): Promise<IDBDatabase | null> {
  if (!isIndexedDbSupported()) return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(KV_STORE)) {
          db.createObjectStore(KV_STORE);
        }
        if (!db.objectStoreNames.contains(CHECKPOINT_STORE)) {
          db.createObjectStore(CHECKPOINT_STORE, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function runIdbTransaction<T>(
  mode: IDBTransactionMode,
  storeNames: string[],
  executor: (tx: IDBTransaction, resolve: (v: T) => void) => void,
  fallbackValue: T
): Promise<T> {
  return openMemoryCardDb().then((db) => {
    if (!db) return fallbackValue;
    return new Promise<T>((resolve) => {
      try {
        const tx = db.transaction(storeNames, mode);
        tx.onerror = () => {
          db.close();
          resolve(fallbackValue);
        };
        tx.onabort = () => {
          db.close();
          resolve(fallbackValue);
        };
        tx.oncomplete = () => {
          db.close();
        };
        executor(tx, resolve);
      } catch {
        db.close();
        resolve(fallbackValue);
      }
    });
  });
}

export async function idbSaveStore(
  storeId: string,
  state: StoreState,
  updatedAtMs: number = Date.now()
): Promise<boolean> {
  if (!isValidStoreId(storeId)) return false;
  const meta: MemoryCardStoreMeta = {
    storeId,
    updatedAtMs,
    updatedAtIso: new Date(updatedAtMs).toISOString(),
  };
  return runIdbTransaction<boolean>(
    'readwrite',
    [KV_STORE],
    (tx, resolve) => {
      const store = tx.objectStore(KV_STORE);
      store.put(state, `store:${storeId}`);
      store.put(meta, `store_meta:${storeId}`);
      tx.oncomplete = () => resolve(true);
    },
    false
  );
}

export async function idbSaveCompletedRecords(
  records: CompletedStoreRecord[]
): Promise<boolean> {
  return runIdbTransaction<boolean>(
    'readwrite',
    [KV_STORE],
    (tx, resolve) => {
      tx.objectStore(KV_STORE).put(records, 'completed_records');
      tx.oncomplete = () => resolve(true);
    },
    false
  );
}

export async function idbSaveGlobals(globals: {
  crestSrc?: string | null;
  customCatalog?: CatalogItem[];
  customStores?: StoreInfo[];
  lastStoreId?: string;
}): Promise<boolean> {
  return runIdbTransaction<boolean>(
    'readwrite',
    [KV_STORE],
    (tx, resolve) => {
      const kv = tx.objectStore(KV_STORE);
      if (globals.crestSrc !== undefined) kv.put(globals.crestSrc, 'crest_src');
      if (globals.customCatalog !== undefined) kv.put(globals.customCatalog, 'custom_catalog');
      if (globals.customStores !== undefined) kv.put(globals.customStores, 'custom_stores');
      if (globals.lastStoreId !== undefined) kv.put(globals.lastStoreId, 'last_store');
      tx.oncomplete = () => resolve(true);
    },
    false
  );
}

export async function idbReadAllMemoryState(): Promise<MemoryCardHydratedState> {
  const empty: MemoryCardHydratedState = {
    supported: isIndexedDbSupported(),
    stores: {},
    storeMeta: {},
    completedRecords: null,
    customCatalog: null,
    customStores: null,
    crestSrc: undefined,
    lastStoreId: null,
    checkpoints: [],
  };
  if (!empty.supported) return empty;

  return runIdbTransaction<MemoryCardHydratedState>(
    'readonly',
    [KV_STORE, CHECKPOINT_STORE],
    (tx, resolve) => {
      const kv = tx.objectStore(KV_STORE);
      const chkStore = tx.objectStore(CHECKPOINT_STORE);

      const result: MemoryCardHydratedState = { ...empty, stores: {}, storeMeta: {} };
      const kvKeysReq = kv.getAllKeys();
      const kvValsReq = kv.getAll();
      const chkReq = chkStore.getAll();

      tx.oncomplete = () => {
        const keys = (kvKeysReq.result || []) as string[];
        const vals = (kvValsReq.result || []) as unknown[];
        keys.forEach((k, idx) => {
          const val = vals[idx];
          if (typeof k !== 'string') return;
          if (k.startsWith('store:')) {
            const sid = k.slice('store:'.length);
            if (isValidStoreId(sid) && val && typeof val === 'object') {
              result.stores[sid] = normalizeStoreState(val, sid);
            }
          } else if (k.startsWith('store_meta:')) {
            const sid = k.slice('store_meta:'.length);
            if (isValidStoreId(sid) && val && typeof val === 'object') {
              result.storeMeta[sid] = val as MemoryCardStoreMeta;
            }
          } else if (k === 'completed_records' && Array.isArray(val)) {
            result.completedRecords = val as CompletedStoreRecord[];
          } else if (k === 'custom_catalog' && Array.isArray(val)) {
            result.customCatalog = val as CatalogItem[];
          } else if (k === 'custom_stores' && Array.isArray(val)) {
            result.customStores = val
              .map((entry) => sanitizeStoreInfoEntry(entry))
              .filter((entry): entry is StoreInfo => Boolean(entry));
          } else if (k === 'crest_src') {
            result.crestSrc = typeof val === 'string' ? val : null;
          } else if (k === 'last_store' && typeof val === 'string') {
            result.lastStoreId = val;
          }
        });

        const rawCheckpoints = Array.isArray(chkReq.result)
          ? (chkReq.result as MemoryCheckpoint[])
          : [];
        result.checkpoints = [...rawCheckpoints].sort((a, b) =>
          b.createdAt.localeCompare(a.createdAt)
        );
        resolve(result);
      };
    },
    empty
  );
}

export async function idbSaveCheckpoint(
  checkpoint: MemoryCheckpoint
): Promise<MemoryCheckpoint[]> {
  const existing = await runIdbTransaction<MemoryCheckpoint[]>(
    'readonly',
    [CHECKPOINT_STORE],
    (tx, resolve) => {
      const req = tx.objectStore(CHECKPOINT_STORE).getAll();
      req.onsuccess = () =>
        resolve(Array.isArray(req.result) ? (req.result as MemoryCheckpoint[]) : []);
    },
    []
  );

  const trimmed = trimCheckpointsList([
    checkpoint,
    ...existing.filter((x) => x.id !== checkpoint.id),
  ]);

  await runIdbTransaction<boolean>(
    'readwrite',
    [CHECKPOINT_STORE],
    (tx, resolve) => {
      const store = tx.objectStore(CHECKPOINT_STORE);
      store.clear();
      trimmed.forEach((item) => store.put(item));
      tx.oncomplete = () => resolve(true);
    },
    false
  );

  return trimmed;
}

export async function idbDeleteCheckpoint(id: string): Promise<MemoryCheckpoint[]> {
  await runIdbTransaction<boolean>(
    'readwrite',
    [CHECKPOINT_STORE],
    (tx, resolve) => {
      tx.objectStore(CHECKPOINT_STORE).delete(id);
      tx.oncomplete = () => resolve(true);
    },
    false
  );

  return runIdbTransaction<MemoryCheckpoint[]>(
    'readonly',
    [CHECKPOINT_STORE],
    (tx, resolve) => {
      const req = tx.objectStore(CHECKPOINT_STORE).getAll();
      req.onsuccess = () => {
        const list = Array.isArray(req.result) ? (req.result as MemoryCheckpoint[]) : [];
        resolve([...list].sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
      };
    },
    []
  );
}

export async function getMemoryCardDiagnostics(
  checkpointsCount: number,
  savedStoresCount: number
): Promise<MemoryCardDiagnostics> {
  let idbUsageBytes: number | null = null;
  let idbQuotaBytes: number | null = null;
  try {
    if (
      typeof navigator !== 'undefined' &&
      navigator.storage &&
      typeof navigator.storage.estimate === 'function'
    ) {
      const est = await navigator.storage.estimate();
      if (typeof est.usage === 'number') idbUsageBytes = est.usage;
      if (typeof est.quota === 'number') idbQuotaBytes = est.quota;
    }
  } catch {
    // Storage estimation unsupported in restricted context
  }

  return {
    idbAvailable: isIndexedDbSupported(),
    localStorageBytes: measureLocalStorageBytes(),
    idbUsageBytes,
    idbQuotaBytes,
    checkpointsCount,
    savedStoresCount,
  };
}
