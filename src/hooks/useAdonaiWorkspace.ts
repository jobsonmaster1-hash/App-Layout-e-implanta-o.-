import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  User,
} from 'firebase/auth';
import {
  auth,
  googleProvider,
  isOfflineOrUnavailableError,
  testFirestoreConnection,
} from '../firebase';
import { BASE_CATALOG, STORES } from '../data/adonaiData';
import {
  BoardData,
  BoardKey,
  CatalogItem,
  CompletedStoreRecord,
  StoreInfo,
  StoreState,
} from '../types';
import {
  mergeStoresList,
  safeParseCustomStores,
  validateNewStoreInput,
} from '../utils/customStores';
import {
  cloneBoard,
  syncBifeiraFromPranchaB,
  syncPranchaBFromBifeira,
} from '../utils/boardEditor';
import { buildSyncedSummaryInfo } from '../utils/boardSummarySync';
import {
  buildCompletedStoreRecord,
  mergeCompletedSnapshotMedia,
  safeParseCompletedStores,
  stripHeavySnapshotMedia,
  upsertCompletedStoreRecord,
} from '../utils/completedStores';
import {
  clearCloudSyncCaches,
  deleteCompletedStoreFromCloud,
  ensureUserProfile,
  loadCloudWorkspaceSnapshot,
  syncCompletedStoreToCloud,
  syncCustomCatalogToCloud,
  syncPreferencesToCloud,
  syncStoreToCloud,
} from '../utils/firebaseSync';
import { buildGeneratedOSTasks } from '../utils/osAlignment';
import {
  buildCheckpointRecord,
  buildMemoryCardArchive,
  buildStoreCardSummaries,
  computeArchiveStats,
  countStoreMediaAssets,
  getMemoryCardDiagnostics,
  idbDeleteCheckpoint,
  idbReadAllMemoryState,
  idbSaveCheckpoint,
  idbSaveCompletedRecords,
  idbSaveGlobals,
  idbSaveStore,
  MemoryCardDiagnostics,
  MemoryCardStats,
  MemoryCardStoreMeta,
  MemoryCheckpoint,
  parseMemoryCardImport,
  shouldCloudOverwriteLocal,
  StoreCardSummary,
} from '../utils/memoryCard';
import { reconcileStoreCompletion } from '../utils/storeCodec';
import { normalizeStoreState, safeParseCustomCatalog } from '../utils/storeNormalize';
import {
  getStoreDirtyKey,
  getStoreStorageKey,
  isValidStoreId,
  readStoreUpdatedAtMs,
  safeGetStorage,
  safeRemoveStorage,
  safeSetStorage,
  STORAGE_KEYS,
  writeStoreUpdatedAtMs,
} from '../utils/storageKeys';
import {
  applyUndoSnapshot,
  captureUndoSnapshot,
  createEmptyHistory,
  HistoryStack,
  pushHistoryEntry,
  stepHistoryRedo,
  stepHistoryUndo,
  WorkspaceUndoSnapshot,
} from '../utils/undoHistory';

export type CloudSyncStatus = 'offline' | 'syncing' | 'synced' | 'error' | 'quota';

function isQuotaMessage(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return msg.includes('Quota exceeded') || msg.includes('resource-exhausted');
}

function classifyCloudErrorStatus(err: unknown): CloudSyncStatus {
  if (isQuotaMessage(err)) return 'quota';
  if (isOfflineOrUnavailableError(err)) return 'offline';
  return 'error';
}

function loadCustomStoresFromStorage(): StoreInfo[] {
  return safeParseCustomStores(safeGetStorage(STORAGE_KEYS.customStores));
}

function resolveInitialStoreId(allStores: StoreInfo[]): string {
  const saved = safeGetStorage(STORAGE_KEYS.lastStore);
  if (saved && isValidStoreId(saved) && allStores.some((s) => s.id === saved)) {
    return saved;
  }
  return 'cachamorra';
}

export function loadStoreFromStorage(id: string): StoreState {
  const safeId = isValidStoreId(id) ? id : 'cachamorra';
  const raw = safeGetStorage(getStoreStorageKey(safeId));
  if (raw) {
    try {
      return normalizeStoreState(JSON.parse(raw), safeId);
    } catch {
      // Fall back to default layout when local JSON is malformed
    }
  }
  return normalizeStoreState(null, safeId);
}

function loadCatalogFromStorage(): CatalogItem[] {
  const custom = safeParseCustomCatalog(safeGetStorage(STORAGE_KEYS.customCatalog));
  return [...BASE_CATALOG, ...custom];
}

function loadCompletedStoresFromStorage(): CompletedStoreRecord[] {
  return safeParseCompletedStores(safeGetStorage(STORAGE_KEYS.completedStores));
}

export interface UpdateStoreOptions {
  immediate?: boolean;
  storeId?: string;
  undoLabel?: string;
}

export function useAdonaiWorkspace() {
  const initialCustomStores = useMemo(() => loadCustomStoresFromStorage(), []);
  const initialAllStores = useMemo(
    () => mergeStoresList(STORES, initialCustomStores),
    [initialCustomStores]
  );
  const initialStoreId = resolveInitialStoreId(initialAllStores);
  const [customStores, setCustomStores] = useState<StoreInfo[]>(initialCustomStores);
  const stores = useMemo(() => mergeStoresList(STORES, customStores), [customStores]);
  const [currentStore, setCurrentStore] = useState<string>(initialStoreId);
  const [completedRecords, setCompletedRecords] = useState<CompletedStoreRecord[]>(() =>
    loadCompletedStoresFromStorage()
  );
  const [storeState, setStoreState] = useState<StoreState>(() => {
    const initial = loadStoreFromStorage(initialStoreId);
    return reconcileStoreCompletion(initial, initialStoreId, loadCompletedStoresFromStorage());
  });
  const [catalog, setCatalog] = useState<CatalogItem[]>(() => loadCatalogFromStorage());
  const [crestSrc, setCrestSrc] = useState<string | null>(() => safeGetStorage(STORAGE_KEYS.crest));
  const [saveLabel, setSaveLabel] = useState<string>('💾 Pronto');
  const [toastMsg, setToastMsg] = useState<string>('');

  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [authBusy, setAuthBusy] = useState<boolean>(false);
  const [cloudStatus, setCloudStatus] = useState<CloudSyncStatus>('offline');

  const [checkpoints, setCheckpoints] = useState<MemoryCheckpoint[]>([]);
  const [memoryCardStats, setMemoryCardStats] = useState<MemoryCardStats>({
    savedStoreCount: 0,
    completedCount: 0,
    customCatalogCount: 0,
    totalPhotosCount: 0,
    totalCutSheetsCount: 0,
    payloadSizeBytes: 0,
  });
  const [memoryCardDiagnostics, setMemoryCardDiagnostics] = useState<MemoryCardDiagnostics>({
    idbAvailable: typeof window !== 'undefined' && 'indexedDB' in window,
    localStorageBytes: 0,
    idbUsageBytes: null,
    idbQuotaBytes: null,
    checkpointsCount: 0,
    savedStoresCount: 0,
  });
  const [memoryCardVersion, setMemoryCardVersion] = useState(0);

  const toastTimerRef = useRef<number | null>(null);
  const persistTimerRef = useRef<number | null>(null);
  const pendingPersistRef = useRef<{ storeId: string; state: StoreState } | null>(null);
  const pendingCloudMapRef = useRef<Map<string, { timer: number | null; state: StoreState }>>(
    new Map()
  );
  const storeStateRef = useRef<StoreState>(storeState);
  const completedRecordsRef = useRef<CompletedStoreRecord[]>(completedRecords);
  const currentStoreRef = useRef<string>(currentStore);
  const customStoresRef = useRef<StoreInfo[]>(customStores);
  const storesRef = useRef<StoreInfo[]>(stores);
  const crestSrcRef = useRef<string | null>(crestSrc);
  const firebaseUserRef = useRef<User | null>(firebaseUser);
  const quotaNotifiedRef = useRef<boolean>(false);
  const idbStoresRef = useRef<Record<string, StoreState>>({});
  const idbStoreMetaRef = useRef<Record<string, MemoryCardStoreMeta>>({});
  const sessionDirtyStoresRef = useRef<Set<string>>(new Set());
  const storeWriteSeqRef = useRef<Map<string, number>>(new Map());
  const inFlightCloudHydrationUidRef = useRef<string | null>(null);
  const memoryCardActiveRef = useRef<boolean>(false);
  const undoStacksRef = useRef<Map<string, HistoryStack<WorkspaceUndoSnapshot>>>(new Map());
  const [historyVersion, setHistoryVersion] = useState(0);

  storeStateRef.current = storeState;
  completedRecordsRef.current = completedRecords;
  currentStoreRef.current = currentStore;
  customStoresRef.current = customStores;
  storesRef.current = stores;
  crestSrcRef.current = crestSrc;
  firebaseUserRef.current = firebaseUser;

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMsg('');
    }, 2600);
  }, []);

  const getLocalTimestampMs = useCallback((storeId: string): number => {
    return Math.max(
      readStoreUpdatedAtMs(storeId),
      idbStoreMetaRef.current[storeId]?.updatedAtMs || 0
    );
  }, []);

  const loadBestLocalStore = useCallback((storeId: string): StoreState => {
    if (storeId === currentStoreRef.current) {
      return storeStateRef.current;
    }
    const idbCopy = idbStoresRef.current[storeId];
    const lsRaw = safeGetStorage(getStoreStorageKey(storeId));
    const lsCopy = loadStoreFromStorage(storeId);
    if (idbCopy && !lsRaw) return idbCopy;
    if (idbCopy) {
      const idbTs = idbStoreMetaRef.current[storeId]?.updatedAtMs || 0;
      const lsTs = readStoreUpdatedAtMs(storeId);
      if (idbTs > lsTs || countStoreMediaAssets(idbCopy) > countStoreMediaAssets(lsCopy)) {
        return idbCopy;
      }
    }
    return lsCopy;
  }, []);

  const buildCurrentArchive = useCallback(() => {
    const storesMap: Record<string, StoreState> = {};
    const updatedMap: Record<string, number> = {};
    storesRef.current.forEach((s) => {
      const hasSaved =
        s.id === currentStoreRef.current ||
        Boolean(idbStoresRef.current[s.id]) ||
        Boolean(safeGetStorage(getStoreStorageKey(s.id)));
      if (!hasSaved) return;
      storesMap[s.id] = loadBestLocalStore(s.id);
      const ts = getLocalTimestampMs(s.id);
      if (ts > 0) updatedMap[s.id] = ts;
    });
    const customCatalog = safeParseCustomCatalog(safeGetStorage(STORAGE_KEYS.customCatalog));
    return buildMemoryCardArchive({
      lastStoreId: currentStoreRef.current,
      crestSrc: crestSrcRef.current,
      customCatalog,
      customStores: customStoresRef.current,
      stores: storesMap,
      completedRecords: completedRecordsRef.current,
      storeUpdatedAt: updatedMap,
    });
  }, [getLocalTimestampMs, loadBestLocalStore]);

  const refreshMemoryCardDiagnostics = useCallback(async () => {
    const archive = buildCurrentArchive();
    const stats = computeArchiveStats(archive);
    setMemoryCardStats((prev) =>
      prev.savedStoreCount === stats.savedStoreCount &&
      prev.completedCount === stats.completedCount &&
      prev.customCatalogCount === stats.customCatalogCount &&
      prev.totalPhotosCount === stats.totalPhotosCount &&
      prev.totalCutSheetsCount === stats.totalCutSheetsCount &&
      prev.payloadSizeBytes === stats.payloadSizeBytes
        ? prev
        : stats
    );
    const diag = await getMemoryCardDiagnostics(
      checkpoints.length,
      stats.savedStoreCount
    );
    setMemoryCardDiagnostics((prev) =>
      prev.idbAvailable === diag.idbAvailable &&
      prev.localStorageBytes === diag.localStorageBytes &&
      prev.idbUsageBytes === diag.idbUsageBytes &&
      prev.idbQuotaBytes === diag.idbQuotaBytes &&
      prev.checkpointsCount === diag.checkpointsCount &&
      prev.savedStoresCount === diag.savedStoresCount
        ? prev
        : diag
    );
  }, [buildCurrentArchive, checkpoints.length]);

  const setMemoryCardActive = useCallback((active: boolean) => {
    memoryCardActiveRef.current = active;
    if (active) {
      setMemoryCardVersion((v) => v + 1);
    }
  }, []);

  const clearDirtyIfUnchanged = useCallback((storeId: string, seqAtStart: number) => {
    const currentSeq = storeWriteSeqRef.current.get(storeId) || 0;
    if (currentSeq === seqAtStart) {
      safeRemoveStorage(getStoreDirtyKey(storeId));
    }
  }, []);

  const writeStoreToStorage = useCallback(
    (next: StoreState, storeId: string, markDirty = true): boolean => {
      const nowMs = Date.now();
      const nextSeq = (storeWriteSeqRef.current.get(storeId) || 0) + 1;
      storeWriteSeqRef.current.set(storeId, nextSeq);
      sessionDirtyStoresRef.current.add(storeId);
      idbStoresRef.current[storeId] = next;
      idbStoreMetaRef.current[storeId] = {
        storeId,
        updatedAtMs: nowMs,
        updatedAtIso: new Date(nowMs).toISOString(),
      };
      writeStoreUpdatedAtMs(storeId, nowMs);

      const result = safeSetStorage(getStoreStorageKey(storeId), JSON.stringify(next));
      const now = new Date().toLocaleTimeString('pt-BR', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });

      if (markDirty) {
        safeSetStorage(getStoreDirtyKey(storeId), String(nowMs));
      }

      if (result.ok) {
        quotaNotifiedRef.current = false;
        const nextLbl = `💾 Salvo ${now}`;
        setSaveLabel((prev) => (prev === nextLbl ? prev : nextLbl));
      } else {
        const nextLbl = `💾 Memory Card ${now}`;
        setSaveLabel((prev) => (prev === nextLbl ? prev : nextLbl));
      }

      void idbSaveStore(storeId, next, nowMs).then((idbOk) => {
        if (idbOk && memoryCardActiveRef.current) {
          setMemoryCardVersion((v) => v + 1);
        }
        if (!result.ok) {
          if (idbOk) {
            if (!quotaNotifiedRef.current) {
              quotaNotifiedRef.current = true;
              showToast(
                result.quotaExceeded
                  ? '💾 Salvo no Memory Card (IndexedDB)! Limite rápido do navegador atingido — seus dados e fotos estão protegidos.'
                  : '💾 Salvo no Memory Card (IndexedDB).'
              );
            }
          } else {
            setSaveLabel(`⚠️ Falha ao salvar ${now}`);
            showToast('⚠️ Não foi possível salvar localmente. Exporte um backup no Memory Card.');
          }
        }
      });

      return result.ok;
    },
    [showToast]
  );

  const runCloudStoreSyncNow = useCallback(
    (state: StoreState, storeId: string) => {
      const activeUser = firebaseUserRef.current;
      if (!activeUser || !activeUser.emailVerified) return;
      const seqAtStart = storeWriteSeqRef.current.get(storeId) || 0;
      setCloudStatus('syncing');
      void syncStoreToCloud(activeUser, storeId, state)
        .then((res) => {
          if (res.quotaExceeded) {
            setCloudStatus('quota');
            showToast('⚠️ Cota diária da nuvem atingida; dados mantidos localmente.');
          } else if (res.synced) {
            clearDirtyIfUnchanged(storeId, seqAtStart);
            if (pendingCloudMapRef.current.size === 0) {
              setCloudStatus('synced');
            }
          }
        })
        .catch((err) => {
          setCloudStatus(classifyCloudErrorStatus(err));
        });
    },
    [clearDirtyIfUnchanged, showToast]
  );

  const scheduleCloudStoreSync = useCallback(
    (next: StoreState, storeId: string, delayMs = 1500) => {
      const user = firebaseUserRef.current;
      if (!user || !user.emailVerified) return;
      const existing = pendingCloudMapRef.current.get(storeId);
      if (existing?.timer !== null && existing?.timer !== undefined) {
        window.clearTimeout(existing.timer);
      }
      if (delayMs <= 0) {
        pendingCloudMapRef.current.delete(storeId);
        runCloudStoreSyncNow(next, storeId);
        return;
      }
      const timer = window.setTimeout(() => {
        const entry = pendingCloudMapRef.current.get(storeId);
        pendingCloudMapRef.current.delete(storeId);
        if (!entry) return;
        runCloudStoreSyncNow(entry.state, storeId);
      }, delayMs);
      pendingCloudMapRef.current.set(storeId, { timer, state: next });
    },
    [runCloudStoreSyncNow]
  );

  const flushPendingPersist = useCallback(() => {
    if (persistTimerRef.current) {
      window.clearTimeout(persistTimerRef.current);
      persistTimerRef.current = null;
    }
    if (pendingPersistRef.current) {
      const pending = pendingPersistRef.current;
      pendingPersistRef.current = null;
      writeStoreToStorage(pending.state, pending.storeId);
    }
    if (pendingCloudMapRef.current.size > 0) {
      const entries = Array.from(pendingCloudMapRef.current.entries());
      pendingCloudMapRef.current.clear();
      entries.forEach(([storeId, entry]) => {
        if (entry.timer !== null) {
          window.clearTimeout(entry.timer);
        }
        runCloudStoreSyncNow(entry.state, storeId);
      });
    }
  }, [runCloudStoreSyncNow, writeStoreToStorage]);

  const persistStore = useCallback(
    (next: StoreState, storeId: string = currentStoreRef.current, immediateCloud = false): boolean => {
      if (persistTimerRef.current) {
        window.clearTimeout(persistTimerRef.current);
        persistTimerRef.current = null;
      }
      pendingPersistRef.current = null;
      const savedLocally = writeStoreToStorage(next, storeId);
      scheduleCloudStoreSync(next, storeId, immediateCloud ? 0 : 1200);
      return savedLocally;
    },
    [scheduleCloudStoreSync, writeStoreToStorage]
  );

  const schedulePersistStore = useCallback(
    (next: StoreState, storeId: string = currentStoreRef.current) => {
      pendingPersistRef.current = { storeId, state: next };
      if (persistTimerRef.current) {
        window.clearTimeout(persistTimerRef.current);
      }
      persistTimerRef.current = window.setTimeout(() => {
        persistTimerRef.current = null;
        const pending = pendingPersistRef.current;
        pendingPersistRef.current = null;
        if (pending) {
          writeStoreToStorage(pending.state, pending.storeId);
        }
      }, 140);
      scheduleCloudStoreSync(next, storeId, 1600);
    },
    [scheduleCloudStoreSync, writeStoreToStorage]
  );

  const pushUndoSnapshotForStore = useCallback(
    (storeId: string, snapshotState: StoreState, label: string) => {
      const existing =
        undoStacksRef.current.get(storeId) || createEmptyHistory<WorkspaceUndoSnapshot>();
      const nextStack = pushHistoryEntry(existing, captureUndoSnapshot(snapshotState, label));
      undoStacksRef.current.set(storeId, nextStack);
      setHistoryVersion((v) => v + 1);
    },
    []
  );

  const updateStoreState = useCallback(
    (
      updater: StoreState | ((prev: StoreState) => StoreState),
      options: UpdateStoreOptions = {}
    ): StoreState => {
      const targetStoreId = options.storeId ?? currentStoreRef.current;
      const prev = storeStateRef.current;
      const next =
        typeof updater === 'function'
          ? (updater as (curr: StoreState) => StoreState)(prev)
          : updater;
      if (next === prev) {
        return prev;
      }
      if (options.undoLabel) {
        pushUndoSnapshotForStore(targetStoreId, prev, options.undoLabel);
      }
      storeStateRef.current = next;
      setStoreState(next);
      if (options.immediate !== false) {
        persistStore(next, targetStoreId);
      } else {
        schedulePersistStore(next, targetStoreId);
      }
      return next;
    },
    [persistStore, pushUndoSnapshotForStore, schedulePersistStore]
  );

  const mutateBoard = useCallback(
    (
      activeBoardKey: BoardKey,
      updater: (board: BoardData) => BoardData,
      undoLabel = 'Alterar quadro'
    ): StoreState => {
      return updateStoreState(
        (prev) => {
          const updatedBoard = updater(cloneBoard(prev.boards[activeBoardKey]));
          const bovSynced = prev.bovSyncWithPb !== false;
          const summarySynced = prev.summarySyncWithBoard !== false;
          const isBifeira = activeBoardKey === 'pb' || activeBoardKey === 'bov';

          const nextBoard =
            isBifeira && summarySynced
              ? { ...updatedBoard, info: buildSyncedSummaryInfo(updatedBoard) }
              : updatedBoard;

          const nextBoards: StoreState['boards'] = {
            ...prev.boards,
            [activeBoardKey]: nextBoard,
          };
          if (bovSynced && activeBoardKey === 'pb') {
            nextBoards.bov = syncBifeiraFromPranchaB(nextBoard);
          } else if (bovSynced && activeBoardKey === 'bov') {
            nextBoards.pb = syncPranchaBFromBifeira(nextBoard, prev.boards.pb);
            if (summarySynced) {
              nextBoards.pb = {
                ...nextBoards.pb,
                info: buildSyncedSummaryInfo(nextBoards.pb),
              };
            }
          }

          const next: StoreState = {
            ...prev,
            boards: nextBoards,
          };

          const currentOsSource = prev.osSource ?? 'pb';
          if (
            (activeBoardKey === 'pb' || (bovSynced && activeBoardKey === 'bov')) &&
            (currentOsSource === 'pb' || currentOsSource === 'bov' || currentOsSource === 'atm')
          ) {
            const targetMode = currentOsSource === 'atm' ? 'atm' : 'pb';
            next.osTasks = buildGeneratedOSTasks(next, targetMode);
            next.osSource = targetMode;
          } else if (activeBoardKey === currentOsSource) {
            next.osTasks = buildGeneratedOSTasks(next, currentOsSource);
            next.osSource = currentOsSource;
          }
          return next;
        },
        { immediate: true, undoLabel }
      );
    },
    [updateStoreState]
  );

  const undo = useCallback((): WorkspaceUndoSnapshot | null => {
    const storeId = currentStoreRef.current;
    const stack = undoStacksRef.current.get(storeId);
    if (!stack || stack.past.length === 0) return null;
    const current = storeStateRef.current;
    const lastEntry = stack.past[stack.past.length - 1];
    const currentSnap = captureUndoSnapshot(current, lastEntry.label);
    const result = stepHistoryUndo(stack, currentSnap);
    if (!result.value) return null;
    undoStacksRef.current.set(storeId, result.stack);
    const restored = applyUndoSnapshot(current, result.value);
    storeStateRef.current = restored;
    setStoreState(restored);
    setHistoryVersion((v) => v + 1);
    persistStore(restored, storeId, false);
    showToast(`↩ Desfeito: ${result.value.label}`);
    return result.value;
  }, [persistStore, showToast]);

  const redo = useCallback((): WorkspaceUndoSnapshot | null => {
    const storeId = currentStoreRef.current;
    const stack = undoStacksRef.current.get(storeId);
    if (!stack || stack.future.length === 0) return null;
    const current = storeStateRef.current;
    const nextEntry = stack.future[stack.future.length - 1];
    const currentSnap = captureUndoSnapshot(current, nextEntry.label);
    const result = stepHistoryRedo(stack, currentSnap);
    if (!result.value) return null;
    undoStacksRef.current.set(storeId, result.stack);
    const restored = applyUndoSnapshot(current, result.value);
    storeStateRef.current = restored;
    setStoreState(restored);
    setHistoryVersion((v) => v + 1);
    persistStore(restored, storeId, false);
    showToast(`↪ Refeito: ${result.value.label}`);
    return result.value;
  }, [persistStore, showToast]);

  const syncAllStoreViews = useCallback((): StoreState => {
    const next = updateStoreState(
      (prev) => {
        const syncedPb: BoardData = {
          ...prev.boards.pb,
          info: buildSyncedSummaryInfo(prev.boards.pb),
        };
        const syncedBov = syncBifeiraFromPranchaB(syncedPb);
        const nextBoards: StoreState['boards'] = {
          ...prev.boards,
          pb: syncedPb,
          bov: syncedBov,
        };
        const targetSource: BoardKey | 'atm' = prev.osSource === 'atm' ? 'atm' : 'pb';
        const updated: StoreState = {
          ...prev,
          bovSyncWithPb: true,
          summarySyncWithBoard: true,
          boards: nextBoards,
          osSource: targetSource,
        };
        updated.osTasks = buildGeneratedOSTasks(updated, targetSource);
        return updated;
      },
      { immediate: true, undoLabel: 'Sincronizar Resumo, Bifeira, OS e Book' }
    );
    showToast(
      `🔗 Cadeia completa sincronizada: Bifeira, Resumo, Açougueiro, OS, Espelho Técnico e Book (${next.osTasks.length} itens)!`
    );
    return next;
  }, [showToast, updateStoreState]);

  const persistCompletedRecords = useCallback(
    (records: CompletedStoreRecord[]): boolean => {
      void idbSaveCompletedRecords(records).then((ok) => {
        if (ok) setMemoryCardVersion((v) => v + 1);
      });
      const fullRes = safeSetStorage(STORAGE_KEYS.completedStores, JSON.stringify(records));
      if (fullRes.ok) return true;
      const compact = stripHeavySnapshotMedia(records);
      safeSetStorage(STORAGE_KEYS.completedStores, JSON.stringify(compact));
      return true;
    },
    []
  );

  const changeStore = useCallback(
    (id: string) => {
      if (id === currentStoreRef.current || !isValidStoreId(id)) return;
      const outgoingId = currentStoreRef.current;
      // Only flush outgoing store when there is genuinely pending data (no spurious save/flicker on browse)
      if (
        pendingPersistRef.current?.storeId === outgoingId ||
        pendingCloudMapRef.current.has(outgoingId)
      ) {
        flushPendingPersist();
      }
      safeSetStorage(STORAGE_KEYS.lastStore, id);
      void idbSaveGlobals({ lastStoreId: id });
      const loaded = reconcileStoreCompletion(
        loadBestLocalStore(id),
        id,
        completedRecordsRef.current
      );
      storeStateRef.current = loaded;
      currentStoreRef.current = id;
      setCurrentStore(id);
      setStoreState(loaded);
      setHistoryVersion((v) => v + 1);
      const activeUser = firebaseUserRef.current;
      if (activeUser?.emailVerified) {
        void syncPreferencesToCloud(activeUser, { lastStoreId: id }).catch((err) => {
          if (isQuotaMessage(err)) setCloudStatus('quota');
        });
      }
    },
    [flushPendingPersist, loadBestLocalStore]
  );

  const createRestorePoint = useCallback(
    async (label?: string, kind: 'manual' | 'auto' = 'manual') => {
      flushPendingPersist();
      const archive = buildCurrentArchive();
      const checkpoint = buildCheckpointRecord({
        label: label?.trim() || `${storesRef.current.find((s) => s.id === currentStoreRef.current)?.name || 'Loja'} • Ponto Manual`,
        kind,
        activeStoreId: currentStoreRef.current,
        archive,
      });
      const nextList = await idbSaveCheckpoint(checkpoint);
      setCheckpoints(nextList);
      setMemoryCardVersion((v) => v + 1);
      if (kind === 'manual') {
        showToast(`💾 Ponto de Restauração "${checkpoint.label}" gravado no Memory Card!`);
      }
      return checkpoint;
    },
    [buildCurrentArchive, flushPendingPersist, showToast]
  );

  const concludeCurrentStore = useCallback(
    (completedBy: string, notes: string) => {
      const storeId = currentStoreRef.current;
      const storeObj = storesRef.current.find((s) => s.id === storeId) || storesRef.current[0];
      const completedAt = new Date().toISOString();
      const updatedState = updateStoreState(
        (prev) => ({
          ...prev,
          completion: {
            completed: true,
            completedAt,
            completedBy: completedBy.trim(),
            notes: notes.trim(),
          },
        }),
        { immediate: true, storeId }
      );

      const rec = buildCompletedStoreRecord(
        storeObj,
        updatedState,
        completedBy,
        notes,
        completedAt
      );
      const nextRecords = upsertCompletedStoreRecord(completedRecordsRef.current, rec);
      completedRecordsRef.current = nextRecords;
      setCompletedRecords(nextRecords);
      persistCompletedRecords(nextRecords);
      void createRestorePoint(`Concluída: ${storeObj.name}`, 'auto');
      const activeUser = firebaseUserRef.current;
      if (activeUser?.emailVerified) {
        void syncCompletedStoreToCloud(activeUser, rec).catch((err) =>
          setCloudStatus(classifyCloudErrorStatus(err))
        );
      }
      showToast(`🏆 ${storeObj.name} salva em Lojas Concluídas & Memory Card!`);
    },
    [createRestorePoint, persistCompletedRecords, showToast, updateStoreState]
  );

  const reopenCurrentStore = useCallback(() => {
    const storeId = currentStoreRef.current;
    const storeObj = storesRef.current.find((s) => s.id === storeId) || storesRef.current[0];
    updateStoreState(
      (prev) => ({
        ...prev,
        completion: {
          completed: false,
          completedAt: prev.completion?.completedAt || '',
          completedBy: prev.completion?.completedBy || '',
          notes: prev.completion?.notes || '',
        },
      }),
      { immediate: true, storeId }
    );
    showToast(`🔓 ${storeObj.name} reaberta para edição.`);
  }, [showToast, updateStoreState]);

  const openCompletedStoreLayout = useCallback(
    (record: CompletedStoreRecord) => {
      if (!isValidStoreId(record.storeId)) return;
      persistStore(storeStateRef.current, currentStoreRef.current);
      safeSetStorage(STORAGE_KEYS.lastStore, record.storeId);
      void idbSaveGlobals({ lastStoreId: record.storeId });
      const liveStored = loadBestLocalStore(record.storeId);
      const targetState = record.snapshot
        ? mergeCompletedSnapshotMedia(
            normalizeStoreState(record.snapshot, record.storeId),
            liveStored
          )
        : liveStored;
      const reconciled = reconcileStoreCompletion(
        targetState,
        record.storeId,
        completedRecordsRef.current
      );
      storeStateRef.current = reconciled;
      currentStoreRef.current = record.storeId;
      setCurrentStore(record.storeId);
      setStoreState(reconciled);
      persistStore(reconciled, record.storeId);
      const activeUser = firebaseUserRef.current;
      if (activeUser?.emailVerified) {
        void syncPreferencesToCloud(activeUser, { lastStoreId: record.storeId }).catch((err) => {
          if (isQuotaMessage(err)) setCloudStatus('quota');
        });
      }
      showToast(`📂 Layout de ${record.storeName} carregado!`);
    },
    [loadBestLocalStore, persistStore, showToast]
  );

  const removeCompletedRecord = useCallback(
    (storeId: string) => {
      const nextRecords = completedRecordsRef.current.filter((r) => r.storeId !== storeId);
      completedRecordsRef.current = nextRecords;
      setCompletedRecords(nextRecords);
      persistCompletedRecords(nextRecords);

      const activeUser = firebaseUserRef.current;
      if (storeId === currentStoreRef.current) {
        updateStoreState(
          (prev) => ({
            ...prev,
            completion: prev.completion ? { ...prev.completion, completed: false } : undefined,
          }),
          { immediate: true, storeId }
        );
      } else {
        const other = loadBestLocalStore(storeId);
        if (other.completion?.completed) {
          const updatedOther: StoreState = {
            ...other,
            completion: { ...other.completion, completed: false },
          };
          writeStoreToStorage(updatedOther, storeId);
          if (activeUser?.emailVerified) {
            scheduleCloudStoreSync(updatedOther, storeId, 120);
          }
        }
      }

      if (activeUser?.emailVerified) {
        void deleteCompletedStoreFromCloud(activeUser, storeId).catch((err) =>
          setCloudStatus(classifyCloudErrorStatus(err))
        );
      }
      showToast('🗑️ Registro removido de Lojas Concluídas.');
    },
    [
      loadBestLocalStore,
      persistCompletedRecords,
      scheduleCloudStoreSync,
      showToast,
      updateStoreState,
      writeStoreToStorage,
    ]
  );

  const addCustomCatalogItem = useCallback(
    (item: CatalogItem) => {
      const codeUp = String(item.c || '').trim().toUpperCase();
      const nameUp = String(item.n || '').trim().toUpperCase();
      const existingCustom = safeParseCustomCatalog(safeGetStorage(STORAGE_KEYS.customCatalog));
      const alreadyCustom = existingCustom.some(
        (x) =>
          String(x.c || '').trim().toUpperCase() === codeUp &&
          String(x.n || '').trim().toUpperCase() === nameUp
      );
      if (alreadyCustom) return;
      const nextCustom = [item, ...existingCustom];
      setCatalog((prev) => {
        const exists = prev.some(
          (x) =>
            String(x.c || '').trim().toUpperCase() === codeUp &&
            String(x.n || '').trim().toUpperCase() === nameUp
        );
        return exists ? prev : [item, ...prev];
      });
      void idbSaveGlobals({ customCatalog: nextCustom });
      safeSetStorage(STORAGE_KEYS.customCatalog, JSON.stringify(nextCustom));
      const activeUser = firebaseUserRef.current;
      if (activeUser?.emailVerified) {
        void syncCustomCatalogToCloud(activeUser, nextCustom).catch((err) =>
          setCloudStatus(classifyCloudErrorStatus(err))
        );
      }
    },
    []
  );

  const addCustomStore = useCallback(
    (candidate: StoreInfo): { ok: true; store: StoreInfo } | { ok: false; error: string } => {
      const validation = validateNewStoreInput(
        { name: candidate.name, addr: candidate.addr, osCode: candidate.osCode || '' },
        storesRef.current
      );
      if (!validation.ok) {
        return validation;
      }
      const newStore = validation.store;
      const nextCustom = [...customStoresRef.current, newStore];
      const nextMerged = mergeStoresList(STORES, nextCustom);
      customStoresRef.current = nextCustom;
      storesRef.current = nextMerged;
      setCustomStores(nextCustom);
      safeSetStorage(STORAGE_KEYS.customStores, JSON.stringify(nextCustom));
      void idbSaveGlobals({ customStores: nextCustom, lastStoreId: newStore.id });

      const outgoingId = currentStoreRef.current;
      if (
        pendingPersistRef.current?.storeId === outgoingId ||
        pendingCloudMapRef.current.has(outgoingId)
      ) {
        flushPendingPersist();
      }

      const freshState = normalizeStoreState(null, newStore.id);
      if (newStore.osCode) {
        freshState.osMeta.num = `OS-${newStore.osCode}-001`;
      }
      storeStateRef.current = freshState;
      currentStoreRef.current = newStore.id;
      setCurrentStore(newStore.id);
      setStoreState(freshState);
      safeSetStorage(STORAGE_KEYS.lastStore, newStore.id);
      persistStore(freshState, newStore.id, true);
      setHistoryVersion((v) => v + 1);
      setMemoryCardVersion((v) => v + 1);

      const activeUser = firebaseUserRef.current;
      if (activeUser?.emailVerified) {
        void syncPreferencesToCloud(activeUser, {
          customStores: nextCustom,
          lastStoreId: newStore.id,
        }).catch((err) => {
          if (isQuotaMessage(err)) setCloudStatus('quota');
        });
      }
      showToast(`🏪 Nova loja "${newStore.name}" adicionada e aberta!`);
      return { ok: true, store: newStore };
    },
    [flushPendingPersist, persistStore, showToast]
  );

  const updateCrest = useCallback(
    (src: string) => {
      crestSrcRef.current = src;
      setCrestSrc(src);
      void idbSaveGlobals({ crestSrc: src });
      safeSetStorage(STORAGE_KEYS.crest, src);
      const activeUser = firebaseUserRef.current;
      if (activeUser?.emailVerified) {
        void syncPreferencesToCloud(activeUser, {
          crestSrc: src,
          lastStoreId: currentStoreRef.current,
        }).catch((err) => {
          if (isQuotaMessage(err)) setCloudStatus('quota');
        });
      }
      showToast('🦁 Brasão salvo no Memory Card!');
    },
    [showToast]
  );

  const applyArchiveSnapshot = useCallback(
    async (
      archive: ReturnType<typeof buildMemoryCardArchive>,
      toastLabel: string,
      createSafetyCheckpointFirst = true
    ) => {
      flushPendingPersist();
      if (createSafetyCheckpointFirst) {
        const preArchive = buildCurrentArchive();
        const safety = buildCheckpointRecord({
          label: 'Segurança Pré-Restauração',
          kind: 'auto',
          activeStoreId: currentStoreRef.current,
          archive: preArchive,
        });
        const updatedList = await idbSaveCheckpoint(safety);
        setCheckpoints(updatedList);
      }

      const nowMs = Date.now();
      for (const [sid, rawState] of Object.entries(archive.stores)) {
        if (!isValidStoreId(sid)) continue;
        const normalized = reconcileStoreCompletion(
          normalizeStoreState(rawState, sid),
          sid,
          archive.completedRecords
        );
        idbStoresRef.current[sid] = normalized;
        const ts = Math.max(nowMs, archive.storeUpdatedAt?.[sid] || nowMs);
        idbStoreMetaRef.current[sid] = {
          storeId: sid,
          updatedAtMs: ts,
          updatedAtIso: new Date(ts).toISOString(),
        };
        writeStoreUpdatedAtMs(sid, ts);
        safeSetStorage(getStoreStorageKey(sid), JSON.stringify(normalized));
        safeSetStorage(getStoreDirtyKey(sid), String(ts));
        await idbSaveStore(sid, normalized, ts);
      }

      completedRecordsRef.current = archive.completedRecords;
      setCompletedRecords(archive.completedRecords);
      persistCompletedRecords(archive.completedRecords);

      if (archive.customCatalog.length > 0) {
        safeSetStorage(STORAGE_KEYS.customCatalog, JSON.stringify(archive.customCatalog));
        setCatalog([...BASE_CATALOG, ...archive.customCatalog]);
      }
      if (archive.customStores && archive.customStores.length > 0) {
        const mergedCustom = mergeStoresList(customStoresRef.current, archive.customStores).filter(
          (s) => !STORES.some((b) => b.id === s.id)
        );
        customStoresRef.current = mergedCustom;
        storesRef.current = mergeStoresList(STORES, mergedCustom);
        setCustomStores(mergedCustom);
        safeSetStorage(STORAGE_KEYS.customStores, JSON.stringify(mergedCustom));
      }
      if (archive.crestSrc) {
        crestSrcRef.current = archive.crestSrc;
        setCrestSrc(archive.crestSrc);
        safeSetStorage(STORAGE_KEYS.crest, archive.crestSrc);
      }
      await idbSaveGlobals({
        crestSrc: archive.crestSrc,
        customCatalog: archive.customCatalog,
        customStores: customStoresRef.current,
        lastStoreId: archive.lastStoreId,
      });

      const targetStoreId = isValidStoreId(archive.lastStoreId)
        ? archive.lastStoreId
        : currentStoreRef.current;
      safeSetStorage(STORAGE_KEYS.lastStore, targetStoreId);
      const nextActiveState = reconcileStoreCompletion(
        archive.stores[targetStoreId] || loadBestLocalStore(targetStoreId),
        targetStoreId,
        archive.completedRecords
      );
      storeStateRef.current = nextActiveState;
      currentStoreRef.current = targetStoreId;
      setCurrentStore(targetStoreId);
      setStoreState(nextActiveState);
      setMemoryCardVersion((v) => v + 1);
      showToast(toastLabel);
    },
    [buildCurrentArchive, flushPendingPersist, loadBestLocalStore, persistCompletedRecords, showToast]
  );

  const restoreFromCheckpoint = useCallback(
    async (checkpointId: string) => {
      const target = checkpoints.find((c) => c.id === checkpointId);
      if (!target) return false;
      await applyArchiveSnapshot(
        target.archive,
        `⏮️ Ponto "${target.label}" restaurado com sucesso!`,
        true
      );
      return true;
    },
    [applyArchiveSnapshot, checkpoints]
  );

  const deleteRestorePoint = useCallback(
    async (checkpointId: string) => {
      const nextList = await idbDeleteCheckpoint(checkpointId);
      setCheckpoints(nextList);
      setMemoryCardVersion((v) => v + 1);
      showToast('🗑️ Ponto de restauração removido.');
    },
    [showToast]
  );

  const exportMemoryCardFile = useCallback(() => {
    flushPendingPersist();
    const archive = buildCurrentArchive();
    const blob = new Blob([JSON.stringify(archive, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const stamp = new Date().toISOString().slice(0, 10);
    a.download = `adonai_memory_card_${stamp}.adonaicard.json`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1200);
    showToast('💾 Memory Card completo exportado (.adonaicard.json)!');
  }, [buildCurrentArchive, flushPendingPersist, showToast]);

  const importMemoryCardBackup = useCallback(
    async (rawText: string): Promise<boolean> => {
      const parsed = parseMemoryCardImport(rawText, currentStoreRef.current);
      if (!parsed) {
        showToast('❌ Arquivo inválido para restauração.');
        return false;
      }
      if (parsed.kind === 'memory_card') {
        await applyArchiveSnapshot(
          parsed.archive,
          `💾 Memory Card restaurado (${Object.keys(parsed.archive.stores).length} loja(s))!`,
          true
        );
        return true;
      }
      const targetId = parsed.storeId;
      const updatedRecords = parsed.completedRecord
        ? upsertCompletedStoreRecord(completedRecordsRef.current, {
            ...parsed.completedRecord,
            snapshot: parsed.state,
          })
        : completedRecordsRef.current;
      if (parsed.completedRecord) {
        completedRecordsRef.current = updatedRecords;
        setCompletedRecords(updatedRecords);
        persistCompletedRecords(updatedRecords);
      }
      const reconciled = reconcileStoreCompletion(parsed.state, targetId, updatedRecords);
      if (targetId === currentStoreRef.current) {
        updateStoreState(reconciled, { immediate: true, storeId: targetId });
      } else {
        writeStoreToStorage(reconciled, targetId, true);
      }
      showToast(`📂 Layout da loja restaurado no Memory Card!`);
      return true;
    },
    [applyArchiveSnapshot, persistCompletedRecords, showToast, updateStoreState, writeStoreToStorage]
  );

  // Hydrate offline Memory Card (IndexedDB) asynchronously on boot without clobbering active session edits
  useEffect(() => {
    let active = true;
    void idbReadAllMemoryState().then((hydrated) => {
      if (!active) return;
      if (hydrated.checkpoints.length > 0) {
        setCheckpoints(hydrated.checkpoints);
      }
      Object.entries(hydrated.storeMeta).forEach(([sid, meta]) => {
        const existingMeta = idbStoreMetaRef.current[sid];
        if (!existingMeta || meta.updatedAtMs > existingMeta.updatedAtMs) {
          idbStoreMetaRef.current[sid] = meta;
        }
      });
      Object.entries(hydrated.stores).forEach(([sid, idbState]) => {
        if (!sessionDirtyStoresRef.current.has(sid)) {
          idbStoresRef.current[sid] = idbState;
        }
      });

      if (hydrated.completedRecords && hydrated.completedRecords.length > 0) {
        const byId = new Map<string, CompletedStoreRecord>();
        hydrated.completedRecords.forEach((r) => byId.set(r.storeId, r));
        completedRecordsRef.current.forEach((localRec) => {
          const idbRec = byId.get(localRec.storeId);
          if (!idbRec) {
            byId.set(localRec.storeId, localRec);
          } else {
            const localSnap = localRec.snapshot;
            const idbSnap = idbRec.snapshot;
            if (
              localRec.completedAt > idbRec.completedAt &&
              (!idbSnap ||
                (localSnap !== undefined &&
                  countStoreMediaAssets(localSnap) >= countStoreMediaAssets(idbSnap)))
            ) {
              byId.set(localRec.storeId, localRec);
            }
          }
        });
        const mergedCompleted = [...byId.values()].sort((a, b) =>
          b.completedAt.localeCompare(a.completedAt)
        );
        completedRecordsRef.current = mergedCompleted;
        setCompletedRecords(mergedCompleted);
      }

      if (hydrated.customCatalog && hydrated.customCatalog.length > 0) {
        const currentCustom = safeParseCustomCatalog(safeGetStorage(STORAGE_KEYS.customCatalog));
        const seen = new Set(currentCustom.map((i) => `${i.c}|${i.n}`));
        const combined = [...currentCustom];
        let addedFromIdb = false;
        hydrated.customCatalog.forEach((item) => {
          const key = `${item.c}|${item.n}`;
          if (!seen.has(key)) {
            seen.add(key);
            combined.push(item);
            addedFromIdb = true;
          }
        });
        if (addedFromIdb) {
          safeSetStorage(STORAGE_KEYS.customCatalog, JSON.stringify(combined));
          setCatalog([...BASE_CATALOG, ...combined]);
        }
      }

      if (hydrated.customStores && hydrated.customStores.length > 0) {
        const currentCustomStores = customStoresRef.current;
        const mergedCustom = mergeStoresList(currentCustomStores, hydrated.customStores).filter(
          (s) => !STORES.some((b) => b.id === s.id)
        );
        if (mergedCustom.length > currentCustomStores.length) {
          customStoresRef.current = mergedCustom;
          storesRef.current = mergeStoresList(STORES, mergedCustom);
          setCustomStores(mergedCustom);
          safeSetStorage(STORAGE_KEYS.customStores, JSON.stringify(mergedCustom));
        }
      }

      if (!crestSrcRef.current && hydrated.crestSrc) {
        crestSrcRef.current = hydrated.crestSrc;
        setCrestSrc(hydrated.crestSrc);
      }

      const activeSid = currentStoreRef.current;
      const idbActive = hydrated.stores[activeSid];
      if (idbActive && !sessionDirtyStoresRef.current.has(activeSid)) {
        const idbTs = hydrated.storeMeta[activeSid]?.updatedAtMs || 0;
        const lsTs = readStoreUpdatedAtMs(activeSid);
        const currentMedia = countStoreMediaAssets(storeStateRef.current);
        const idbMedia = countStoreMediaAssets(idbActive);
        if (idbTs > lsTs + 1000 || (idbMedia > currentMedia && idbTs >= lsTs)) {
          const reconciled = reconcileStoreCompletion(
            idbActive,
            activeSid,
            completedRecordsRef.current
          );
          const curStr = (() => {
            try {
              return JSON.stringify(storeStateRef.current);
            } catch {
              return '';
            }
          })();
          const nextStr = (() => {
            try {
              return JSON.stringify(reconciled);
            } catch {
              return '';
            }
          })();
          if (!curStr || curStr !== nextStr) {
            storeStateRef.current = reconciled;
            setStoreState(reconciled);
          }
        }
      }

      if (memoryCardActiveRef.current) {
        setMemoryCardVersion((v) => v + 1);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!memoryCardActiveRef.current) return;
    void refreshMemoryCardDiagnostics();
  }, [memoryCardVersion, checkpoints.length, currentStore, completedRecords.length, refreshMemoryCardDiagnostics]);

  const syncWithCloudAccount = useCallback(
    async (user: User) => {
      if (!user.emailVerified) return;
      if (inFlightCloudHydrationUidRef.current === user.uid) return;
      inFlightCloudHydrationUidRef.current = user.uid;
      setCloudStatus('syncing');
      try {
        await ensureUserProfile(user);
        const cloudSnap = await loadCloudWorkspaceSnapshot(user.uid, loadBestLocalStore);

        const byId = new Map<string, CompletedStoreRecord>();
        completedRecordsRef.current.forEach((r) => byId.set(r.storeId, r));
        if (cloudSnap.completedRecords.length > 0) {
          cloudSnap.completedRecords.forEach((cr) => {
            const existing = byId.get(cr.storeId);
            if (!existing || cr.completedAt >= existing.completedAt) {
              byId.set(
                cr.storeId,
                existing?.snapshot ? { ...cr, snapshot: existing.snapshot } : cr
              );
            }
          });
        }
        const mergedCompleted = [...byId.values()].sort((a, b) =>
          b.completedAt.localeCompare(a.completedAt)
        );
        if (cloudSnap.completedRecords.length > 0) {
          completedRecordsRef.current = mergedCompleted;
          setCompletedRecords(mergedCompleted);
          persistCompletedRecords(mergedCompleted);
        }

        // Push any locally completed stores missing from cloud completedStores collection
        const cloudCompletedIds = new Set(cloudSnap.completedRecords.map((r) => r.storeId));
        for (const localRec of completedRecordsRef.current) {
          if (!cloudCompletedIds.has(localRec.storeId)) {
            await syncCompletedStoreToCloud(user, localRec).catch(() => undefined);
          }
        }

        // Sync crest, customStores & lastStore preferences between devices without clobbering existing local choices
        const localCrest = crestSrcRef.current || safeGetStorage(STORAGE_KEYS.crest);
        const cloudCustomStores = cloudSnap.preferences.customStores || [];
        const localCustomStores = customStoresRef.current;
        const mergedCustomStores = mergeStoresList(localCustomStores, cloudCustomStores).filter(
          (s) => !STORES.some((b) => b.id === s.id)
        );
        if (mergedCustomStores.length !== localCustomStores.length) {
          customStoresRef.current = mergedCustomStores;
          storesRef.current = mergeStoresList(STORES, mergedCustomStores);
          setCustomStores(mergedCustomStores);
          safeSetStorage(STORAGE_KEYS.customStores, JSON.stringify(mergedCustomStores));
          void idbSaveGlobals({ customStores: mergedCustomStores });
        }
        const needPushPrefs =
          (localCrest && !cloudSnap.preferences.crestSrc) ||
          mergedCustomStores.length > cloudCustomStores.length;
        if (!localCrest && cloudSnap.preferences.crestSrc) {
          crestSrcRef.current = cloudSnap.preferences.crestSrc;
          setCrestSrc(cloudSnap.preferences.crestSrc);
          safeSetStorage(STORAGE_KEYS.crest, cloudSnap.preferences.crestSrc);
          void idbSaveGlobals({ crestSrc: cloudSnap.preferences.crestSrc });
        }
        if (needPushPrefs) {
          await syncPreferencesToCloud(user, {
            ...(localCrest ? { crestSrc: localCrest } : {}),
            ...(mergedCustomStores.length > 0 ? { customStores: mergedCustomStores } : {}),
            lastStoreId: currentStoreRef.current,
          });
        }

        // Merge cloud stores into local storage only when cloud is not stale vs local edits
        const storesToPush = new Set<string>();
        for (const [sid, cloudState] of Object.entries(cloudSnap.stores)) {
          const hasPending = pendingCloudMapRef.current.has(sid);
          const hasDirty = Boolean(safeGetStorage(getStoreDirtyKey(sid)));
          const localTs = getLocalTimestampMs(sid);
          const cloudTs = cloudSnap.storeUpdatedAtMs[sid] || 0;
          if (
            !shouldCloudOverwriteLocal({
              hasLocalDirtyFlag: hasDirty,
              hasPendingCloudWrite: hasPending,
              localUpdatedAtMs: localTs,
              cloudUpdatedAtMs: cloudTs,
            })
          ) {
            storesToPush.add(sid);
            continue;
          }
          const reconciledCloud = reconcileStoreCompletion(cloudState, sid, mergedCompleted);
          idbStoresRef.current[sid] = reconciledCloud;
          if (cloudTs > 0) {
            idbStoreMetaRef.current[sid] = {
              storeId: sid,
              updatedAtMs: cloudTs,
              updatedAtIso: new Date(cloudTs).toISOString(),
            };
            writeStoreUpdatedAtMs(sid, cloudTs);
          }
          void idbSaveStore(sid, reconciledCloud, cloudTs || Date.now());
          safeSetStorage(getStoreStorageKey(sid), JSON.stringify(reconciledCloud));
          if (sid === currentStoreRef.current && !sessionDirtyStoresRef.current.has(sid)) {
            const currentJson = JSON.stringify(storeStateRef.current);
            const cloudJson = JSON.stringify(reconciledCloud);
            if (currentJson !== cloudJson) {
              storeStateRef.current = reconciledCloud;
              setStoreState(reconciledCloud);
            }
          }
        }

        {
          const localCustom = safeParseCustomCatalog(safeGetStorage(STORAGE_KEYS.customCatalog));
          const cloudKeys = new Set(cloudSnap.customCatalog.map((i) => `${i.c}|${i.n}`));
          const seen = new Set(localCustom.map((i) => `${i.c}|${i.n}`));
          const combined = [...localCustom];
          let addedFromCloud = false;
          cloudSnap.customCatalog.forEach((item) => {
            const k = `${item.c}|${item.n}`;
            if (!seen.has(k)) {
              seen.add(k);
              combined.push(item);
              addedFromCloud = true;
            }
          });
          if (addedFromCloud) {
            safeSetStorage(STORAGE_KEYS.customCatalog, JSON.stringify(combined));
            void idbSaveGlobals({ customCatalog: combined });
            setCatalog([...BASE_CATALOG, ...combined]);
          }
          const hasLocalMissingInCloud = localCustom.some((i) => !cloudKeys.has(`${i.c}|${i.n}`));
          if (hasLocalMissingInCloud && combined.length > 0) {
            await syncCustomCatalogToCloud(user, combined).catch(() => undefined);
          }
        }

        // Push any locally dirty stores (including offline edits) and un-synced active store
        storesRef.current.forEach((s) => {
          if (safeGetStorage(getStoreDirtyKey(s.id))) {
            storesToPush.add(s.id);
          }
        });
        const activeSid = currentStoreRef.current;
        if (!cloudSnap.stores[activeSid]) {
          storesToPush.add(activeSid);
        }

        let quotaExceeded = false;
        for (const sid of storesToPush) {
          const rawState = loadBestLocalStore(sid);
          const reconciled = reconcileStoreCompletion(rawState, sid, mergedCompleted);
          if (sid === currentStoreRef.current && reconciled !== storeStateRef.current) {
            const currentJson = JSON.stringify(storeStateRef.current);
            const reconciledJson = JSON.stringify(reconciled);
            if (currentJson !== reconciledJson) {
              storeStateRef.current = reconciled;
              setStoreState(reconciled);
              safeSetStorage(getStoreStorageKey(sid), reconciledJson);
            }
          }
          const seqAtStart = storeWriteSeqRef.current.get(sid) || 0;
          const res = await syncStoreToCloud(user, sid, reconciled);
          if (res.quotaExceeded) {
            quotaExceeded = true;
            break;
          }
          if (res.synced) {
            clearDirtyIfUnchanged(sid, seqAtStart);
          }
        }

        if (memoryCardActiveRef.current) {
          setMemoryCardVersion((v) => v + 1);
        }
        setCloudStatus(quotaExceeded ? 'quota' : 'synced');
      } catch (err) {
        const nextStatus = classifyCloudErrorStatus(err);
        if (nextStatus === 'offline') {
          console.warn('Sem conexão com o Cloud Firestore; operando em modo local.');
        } else {
          console.error('Erro na sincronização inicial Firebase:', err);
        }
        setCloudStatus(nextStatus);
      } finally {
        if (inFlightCloudHydrationUidRef.current === user.uid) {
          inFlightCloudHydrationUidRef.current = null;
        }
      }
    },
    [clearDirtyIfUnchanged, getLocalTimestampMs, loadBestLocalStore, persistCompletedRecords]
  );

  useEffect(() => {
    void testFirestoreConnection();
    const unsub = onAuthStateChanged(auth, (user) => {
      firebaseUserRef.current = user;
      setFirebaseUser(user);
      setAuthReady(true);
      if (user) {
        void syncWithCloudAccount(user);
      } else {
        clearCloudSyncCaches();
        setCloudStatus('offline');
      }
    });
    const onOnline = () => {
      void testFirestoreConnection();
      const activeUser = firebaseUserRef.current;
      if (activeUser?.emailVerified) {
        void syncWithCloudAccount(activeUser);
      }
    };
    window.addEventListener('online', onOnline);
    return () => {
      window.removeEventListener('online', onOnline);
      unsub();
    };
  }, [syncWithCloudAccount]);

  const signInWithGoogle = useCallback(async () => {
    if (authBusy) return;
    setAuthBusy(true);
    try {
      const result = await signInWithPopup(auth, googleProvider);
      showToast(`☁️ Conectado como ${result.user.displayName || result.user.email}!`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (!msg.includes('popup-closed-by-user')) {
        showToast('⚠️ Não foi possível conectar com o Google agora.');
      }
    } finally {
      setAuthBusy(false);
    }
  }, [authBusy, showToast]);

  const signOutGoogle = useCallback(async () => {
    if (authBusy) return;
    flushPendingPersist();
    setAuthBusy(true);
    try {
      await signOut(auth);
      showToast('🔒 Conta desconectada. Modo local ativo.');
    } catch {
      showToast('⚠️ Erro ao sair da conta.');
    } finally {
      setAuthBusy(false);
    }
  }, [authBusy, flushPendingPersist, showToast]);

  const forceCloudSyncNow = useCallback(async () => {
    const user = firebaseUserRef.current;
    if (!user) {
      await signInWithGoogle();
      return;
    }
    setCloudStatus('syncing');
    try {
      const activeSid = currentStoreRef.current;
      const seqAtStart = storeWriteSeqRef.current.get(activeSid) || 0;
      const res = await syncStoreToCloud(user, activeSid, storeStateRef.current);
      if (res.quotaExceeded) {
        setCloudStatus('quota');
        showToast('⚠️ Cota diária da nuvem atingida.');
      } else {
        if (res.synced) {
          clearDirtyIfUnchanged(activeSid, seqAtStart);
        }
        setCloudStatus('synced');
        showToast(
          res.mediaClipped
            ? '☁️ Planograma sincronizado (fotos pesadas mantidas localmente).'
            : '☁️ Dados sincronizados na nuvem com sucesso!'
        );
      }
    } catch (err) {
      const nextStatus = classifyCloudErrorStatus(err);
      setCloudStatus(nextStatus);
      showToast(
        nextStatus === 'offline'
          ? '📴 Sem conexão com a nuvem; alterações salvas localmente.'
          : '❌ Erro ao sincronizar com a nuvem.'
      );
    }
  }, [clearDirtyIfUnchanged, showToast, signInWithGoogle]);

  useEffect(() => {
    const onBeforeUnload = () => flushPendingPersist();
    window.addEventListener('beforeunload', onBeforeUnload);
    window.addEventListener('pagehide', onBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload);
      window.removeEventListener('pagehide', onBeforeUnload);
      flushPendingPersist();
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, [flushPendingPersist]);

  const completedStoreIds = useMemo(
    () => new Set(completedRecords.map((r) => r.storeId)),
    [completedRecords]
  );

  const isCurrentStoreCompleted = useMemo(
    () =>
      storeState.completion !== undefined
        ? Boolean(storeState.completion.completed)
        : completedStoreIds.has(currentStore),
    [completedStoreIds, currentStore, storeState.completion]
  );

  const storeCardSummaries: StoreCardSummary[] = useMemo(() => {
    void memoryCardVersion;
    const cacheCopy: Record<string, StoreState> = {
      ...idbStoresRef.current,
      [currentStore]: storeState,
    };
    return buildStoreCardSummaries({
      storesList: stores,
      storesCache: cacheCopy,
      storeMeta: idbStoreMetaRef.current,
      completedRecords,
      loadFallbackStore: (sid) => ({
        state: loadStoreFromStorage(sid),
        hasSavedKey: Boolean(safeGetStorage(getStoreStorageKey(sid))),
        updatedAtMs: readStoreUpdatedAtMs(sid),
      }),
    });
  }, [memoryCardVersion, stores, currentStore, storeState, completedRecords]);

  const activeHistory = useMemo(() => {
    void historyVersion;
    const stack = undoStacksRef.current.get(currentStore);
    const pastLen = stack?.past.length || 0;
    const futureLen = stack?.future.length || 0;
    return {
      canUndo: pastLen > 0,
      canRedo: futureLen > 0,
      undoCount: pastLen,
      redoCount: futureLen,
      lastUndoLabel: pastLen > 0 ? stack!.past[pastLen - 1].label : '',
      lastRedoLabel: futureLen > 0 ? stack!.future[futureLen - 1].label : '',
    };
  }, [currentStore, historyVersion]);

  return {
    stores,
    customStores,
    currentStore,
    storeState,
    storeStateRef,
    catalog,
    completedRecords,
    completedStoreIds,
    isCurrentStoreCompleted,
    crestSrc,
    saveLabel,
    toastMsg,
    firebaseUser,
    authReady,
    authBusy,
    cloudStatus,
    checkpoints,
    memoryCardStats,
    memoryCardDiagnostics,
    storeCardSummaries,
    canUndo: activeHistory.canUndo,
    canRedo: activeHistory.canRedo,
    undoCount: activeHistory.undoCount,
    redoCount: activeHistory.redoCount,
    lastUndoLabel: activeHistory.lastUndoLabel,
    lastRedoLabel: activeHistory.lastRedoLabel,
    showToast,
    loadBestLocalStore,
    updateStoreState,
    mutateBoard,
    undo,
    redo,
    syncAllStoreViews,
    persistStore,
    schedulePersistStore,
    flushPendingPersist,
    persistCompletedRecords,
    changeStore,
    concludeCurrentStore,
    reopenCurrentStore,
    openCompletedStoreLayout,
    removeCompletedRecord,
    addCustomCatalogItem,
    addCustomStore,
    updateCrest,
    signInWithGoogle,
    signOutGoogle,
    forceCloudSyncNow,
    createRestorePoint,
    restoreFromCheckpoint,
    deleteRestorePoint,
    exportMemoryCardFile,
    importMemoryCardBackup,
    refreshMemoryCardDiagnostics,
    setMemoryCardActive,
  };
}
