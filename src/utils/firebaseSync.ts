import { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { CatalogItem, CompletedStoreRecord, StoreInfo, StoreState } from '../types';
import { MAX_CUSTOM_STORES, sanitizeStoreInfoEntry } from './customStores';
import {
  buildMediaRef,
  collectMediaIdsFromRawStoreDoc,
  computeMediaId,
  extractMediaIdFromRef,
  extractMimeTypeFromDataUrl,
  hydrateRawStoreDocMedia,
  indexLocalMediaById,
  MAX_CLOUD_MEDIA_CHARS,
  transformStoreMediaAsync,
} from './mediaRef';
import { compressDataUrlToMaxChars } from './photoUtils';
import { isValidStoreId, safeGetStorage, STORAGE_KEYS } from './storageKeys';
import {
  decodeStoreFromFirestore,
  encodeStoreForFirestore,
  reconcileStoreCompletion,
  stripUndefinedDeep,
} from './storeCodec';

const BOOTSTRAP_ADMIN_EMAIL = 'jobsonmaster1@gmail.com';
const knownExistingDocPaths = new Set<string>();
const lastSyncedSignatures = new Map<string, string>();
const resolvedMediaCache = new Map<string, string>();
const inFlightMediaUploads = new Map<
  string,
  Promise<{ ref: string | null; quotaExceeded?: boolean }>
>();
const inFlightPathWrites = new Map<string, Promise<unknown>>();

export interface CloudWorkspacePreferences {
  lastStoreId?: string;
  crestSrc?: string | null;
  customStores?: StoreInfo[];
}

export interface CloudWorkspaceSnapshot {
  stores: Record<string, StoreState>;
  storeUpdatedAtMs: Record<string, number>;
  completedRecords: CompletedStoreRecord[];
  customCatalog: CatalogItem[];
  preferences: CloudWorkspacePreferences;
}

export function clearCloudSyncCaches(): void {
  knownExistingDocPaths.clear();
  lastSyncedSignatures.clear();
  resolvedMediaCache.clear();
  inFlightMediaUploads.clear();
  inFlightPathWrites.clear();
}

async function runSerializedWrite<T>(path: string, task: () => Promise<T>): Promise<T> {
  const prev = inFlightPathWrites.get(path) ?? Promise.resolve();
  const next = prev.catch(() => undefined).then(task);
  const tracked = next.finally(() => {
    if (inFlightPathWrites.get(path) === tracked) {
      inFlightPathWrites.delete(path);
    }
  });
  inFlightPathWrites.set(path, tracked);
  return next;
}

function isQuotaError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return msg.includes('Quota exceeded') || msg.includes('resource-exhausted');
}

function extractUpdatedAtMs(rawDoc: unknown): number {
  if (!rawDoc || typeof rawDoc !== 'object') return 0;
  const updatedAt = (rawDoc as { updatedAt?: { toMillis?: () => number; seconds?: number } }).updatedAt;
  if (!updatedAt || typeof updatedAt !== 'object') return 0;
  if (typeof updatedAt.toMillis === 'function') {
    return updatedAt.toMillis();
  }
  if (typeof updatedAt.seconds === 'number') {
    return updatedAt.seconds * 1000;
  }
  return 0;
}

async function ensureCloudMediaAsset(
  user: User,
  rawDataUrl: string
): Promise<{ ref: string | null; quotaExceeded?: boolean }> {
  if (!rawDataUrl || !rawDataUrl.startsWith('data:image/')) {
    return { ref: null };
  }

  let finalDataUrl = rawDataUrl;
  if (finalDataUrl.length > MAX_CLOUD_MEDIA_CHARS) {
    finalDataUrl = await compressDataUrlToMaxChars(finalDataUrl, 560_000);
  }
  if (finalDataUrl.length > MAX_CLOUD_MEDIA_CHARS) {
    return { ref: null };
  }

  const mediaId = computeMediaId(finalDataUrl);
  const path = `users/${user.uid}/media/${mediaId}`;
  const cacheKey = `${user.uid}/${mediaId}`;
  resolvedMediaCache.set(cacheKey, finalDataUrl);

  if (knownExistingDocPaths.has(path)) {
    return { ref: buildMediaRef(mediaId) };
  }

  const activeUpload = inFlightMediaUploads.get(cacheKey);
  if (activeUpload) {
    return activeUpload;
  }

  const uploadPromise = (async (): Promise<{ ref: string | null; quotaExceeded?: boolean }> => {
    if (knownExistingDocPaths.has(path)) {
      return { ref: buildMediaRef(mediaId) };
    }

    const ref = doc(db, 'users', user.uid, 'media', mediaId);
    let alreadyExists = false;
    try {
      const existing = await getDoc(ref);
      alreadyExists = existing.exists();
    } catch (err) {
      if (isQuotaError(err)) {
        return { ref: null, quotaExceeded: true };
      }
      console.warn('[Adonai Cloud] Leitura de mídia falhou; mantendo foto local:', path, err);
      return { ref: null };
    }

    if (alreadyExists) {
      knownExistingDocPaths.add(path);
      return { ref: buildMediaRef(mediaId) };
    }

    try {
      await setDoc(
        ref,
        stripUndefinedDeep({
          ownerId: user.uid,
          mediaId,
          mimeType: extractMimeTypeFromDataUrl(finalDataUrl),
          dataUrl: finalDataUrl,
          byteLength: finalDataUrl.length,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
      knownExistingDocPaths.add(path);
      return { ref: buildMediaRef(mediaId) };
    } catch (err) {
      if (isQuotaError(err)) {
        return { ref: null, quotaExceeded: true };
      }
      console.warn('[Adonai Cloud] Upload de mídia falhou; salvando planograma mesmo assim:', path, err);
      return { ref: null };
    }
  })().finally(() => {
    if (inFlightMediaUploads.get(cacheKey) === uploadPromise) {
      inFlightMediaUploads.delete(cacheKey);
    }
  });

  inFlightMediaUploads.set(cacheKey, uploadPromise);
  return uploadPromise;
}

async function fetchMissingMediaAssets(
  uid: string,
  mediaIds: string[],
  targetMap: Map<string, string>
): Promise<void> {
  const missing: string[] = [];
  for (const id of mediaIds) {
    if (!id || !isValidStoreId(id)) continue;
    if (targetMap.has(id)) continue;
    const cached = resolvedMediaCache.get(`${uid}/${id}`);
    if (cached) {
      targetMap.set(id, cached);
      continue;
    }
    missing.push(id);
  }

  if (missing.length === 0) return;

  const CHUNK_SIZE = 10;
  for (let i = 0; i < missing.length; i += CHUNK_SIZE) {
    const chunk = missing.slice(i, i + CHUNK_SIZE);
    await Promise.all(
      chunk.map(async (id) => {
        const path = `users/${uid}/media/${id}`;
        try {
          const snap = await getDoc(doc(db, 'users', uid, 'media', id));
          if (snap.exists()) {
            knownExistingDocPaths.add(path);
            const dataUrl = snap.data()?.dataUrl;
            if (typeof dataUrl === 'string' && dataUrl.startsWith('data:image/')) {
              resolvedMediaCache.set(`${uid}/${id}`, dataUrl);
              targetMap.set(id, dataUrl);
            }
          }
        } catch (err) {
          if (isQuotaError(err)) return;
          handleFirestoreError(err, OperationType.GET, path);
        }
      })
    );
  }
}

export async function ensureUserProfile(user: User): Promise<void> {
  if (!user.uid || !isValidStoreId(user.uid) || !user.email || !user.emailVerified) {
    return;
  }
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(ref);
    const displayName = (
      user.displayName ||
      user.email.split('@')[0] ||
      'Técnico Adonai'
    ).slice(0, 140);
    const email = user.email.slice(0, 200);
    const photoURL = (user.photoURL || '').slice(0, 1000);

    if (!snap.exists()) {
      const role = email.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL ? 'admin' : 'technician';
      await setDoc(
        ref,
        stripUndefinedDeep({
          uid: user.uid,
          displayName,
          email,
          photoURL,
          role,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
      knownExistingDocPaths.add(path);
      return;
    }

    knownExistingDocPaths.add(path);
    const existing = snap.data();
    if (
      existing.displayName !== displayName ||
      existing.email !== email ||
      (existing.photoURL || '') !== photoURL
    ) {
      await updateDoc(
        ref,
        stripUndefinedDeep({
          displayName,
          email,
          photoURL,
          updatedAt: serverTimestamp(),
        })
      );
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function loadCloudWorkspaceSnapshot(
  uid: string,
  loadLocalStore: (storeId: string) => StoreState
): Promise<CloudWorkspaceSnapshot> {
  if (!isValidStoreId(uid)) {
    return {
      stores: {},
      storeUpdatedAtMs: {},
      completedRecords: [],
      customCatalog: [],
      preferences: {},
    };
  }

  const storesPath = `users/${uid}/stores`;
  const completedPath = `users/${uid}/completedStores`;
  const catalogPath = `users/${uid}/settings/catalog`;
  const prefsPath = `users/${uid}/settings/preferences`;

  try {
    const [storesSnap, completedSnap, catalogSnap, prefsSnap] = await Promise.all([
      getDocs(query(collection(db, 'users', uid, 'stores'), limit(100))),
      getDocs(query(collection(db, 'users', uid, 'completedStores'), limit(100))),
      getDoc(doc(db, 'users', uid, 'settings', 'catalog')),
      getDoc(doc(db, 'users', uid, 'settings', 'preferences')),
    ]);

    const completedRecords: CompletedStoreRecord[] = [];
    completedSnap.forEach((docSnap) => {
      const storeId = docSnap.id;
      const docPath = `${completedPath}/${storeId}`;
      knownExistingDocPaths.add(docPath);
      const data = docSnap.data();
      if (
        data &&
        typeof data.storeId === 'string' &&
        typeof data.storeName === 'string' &&
        data.metrics
      ) {
        completedRecords.push({
          id: String(data.id || `done_${storeId}`),
          storeId: data.storeId,
          storeName: data.storeName,
          storeAddr: String(data.storeAddr || ''),
          completedAt: String(data.completedAt || ''),
          completedBy: String(data.completedBy || ''),
          notes: String(data.notes || ''),
          gerente: String(data.gerente || ''),
          pereciveis: String(data.pereciveis || ''),
          encarregado: String(data.encarregado || ''),
          acougueiro: String(data.acougueiro || ''),
          metrics: data.metrics,
        });
      }
    });
    completedRecords.sort((a, b) => b.completedAt.localeCompare(a.completedAt));

    const localMediaMap = new Map<string, string>();
    const localCrest = safeGetStorage(STORAGE_KEYS.crest);
    if (localCrest && localCrest.startsWith('data:image/')) {
      localMediaMap.set(computeMediaId(localCrest), localCrest);
    }

    const rawStoreEntries: Array<{
      storeId: string;
      rawDoc: Record<string, unknown>;
      localLive: StoreState;
      updatedAtMs: number;
    }> = [];
    const referencedMediaIds = new Set<string>();

    storesSnap.forEach((docSnap) => {
      const storeId = docSnap.id;
      if (!isValidStoreId(storeId)) return;
      const docPath = `${storesPath}/${storeId}`;
      knownExistingDocPaths.add(docPath);
      const rawDoc = docSnap.data() as Record<string, unknown>;
      const localLive = loadLocalStore(storeId);
      indexLocalMediaById(localLive, localMediaMap);
      collectMediaIdsFromRawStoreDoc(rawDoc).forEach((id) => referencedMediaIds.add(id));
      rawStoreEntries.push({
        storeId,
        rawDoc,
        localLive,
        updatedAtMs: extractUpdatedAtMs(rawDoc),
      });
    });

    const rawPrefs = prefsSnap.exists()
      ? (prefsSnap.data() as Record<string, unknown>)
      : null;
    if (rawPrefs) {
      knownExistingDocPaths.add(prefsPath);
      const crestMediaId = extractMediaIdFromRef(
        typeof rawPrefs.crestSrc === 'string' ? rawPrefs.crestSrc : null
      );
      if (crestMediaId) {
        referencedMediaIds.add(crestMediaId);
      }
    }

    await fetchMissingMediaAssets(uid, [...referencedMediaIds], localMediaMap);

    const stores: Record<string, StoreState> = {};
    const storeUpdatedAtMs: Record<string, number> = {};
    for (const entry of rawStoreEntries) {
      const hydratedRaw = hydrateRawStoreDocMedia(entry.rawDoc, localMediaMap);
      const decoded = decodeStoreFromFirestore(hydratedRaw, entry.storeId, entry.localLive);
      stores[entry.storeId] = reconcileStoreCompletion(
        decoded,
        entry.storeId,
        completedRecords
      );
      storeUpdatedAtMs[entry.storeId] = entry.updatedAtMs;
    }

    let customCatalog: CatalogItem[] = [];
    if (catalogSnap.exists()) {
      knownExistingDocPaths.add(catalogPath);
      const rawItems = catalogSnap.data()?.customItems;
      if (Array.isArray(rawItems)) {
        customCatalog = rawItems.filter(
          (item): item is CatalogItem =>
            Boolean(item) &&
            typeof item === 'object' &&
            typeof item.c === 'string' &&
            typeof item.n === 'string' &&
            typeof item.t === 'string' &&
            typeof item.p === 'string'
        );
      }
    }

    const preferences: CloudWorkspacePreferences = {};
    if (rawPrefs) {
      if (typeof rawPrefs.lastStoreId === 'string' && isValidStoreId(rawPrefs.lastStoreId)) {
        preferences.lastStoreId = rawPrefs.lastStoreId;
      }
      if (typeof rawPrefs.crestSrc === 'string' && rawPrefs.crestSrc.length > 0) {
        const crestId = extractMediaIdFromRef(rawPrefs.crestSrc);
        if (crestId) {
          const resolvedCrest = localMediaMap.get(crestId);
          if (resolvedCrest) preferences.crestSrc = resolvedCrest;
        } else {
          preferences.crestSrc = rawPrefs.crestSrc;
        }
      }
      if (Array.isArray(rawPrefs.customStores)) {
        const seen = new Set<string>();
        const parsedCustomStores: StoreInfo[] = [];
        for (const item of rawPrefs.customStores) {
          const clean = sanitizeStoreInfoEntry(item);
          if (!clean || seen.has(clean.id)) continue;
          seen.add(clean.id);
          parsedCustomStores.push(clean);
          if (parsedCustomStores.length >= MAX_CUSTOM_STORES) break;
        }
        preferences.customStores = parsedCustomStores;
      }
    }

    return { stores, storeUpdatedAtMs, completedRecords, customCatalog, preferences };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, storesPath);
  }
}

function diagnoseStoreWorkspaceForRules(
  payload: Record<string, unknown>,
  existingData: Record<string, unknown> | null,
  userId: string,
  storeId: string,
  phase: 'create' | 'update' | 'fallback_set'
): string[] {
  const issues: string[] = [];
  const idRe = /^[a-zA-Z0-9_-]+$/;
  if (!idRe.test(userId) || userId.length > 128) issues.push(`invalid userId format`);
  if (!idRe.test(storeId) || storeId.length > 128) issues.push(`invalid storeId: ${storeId}`);
  if (payload.ownerId !== userId) issues.push(`ownerId != userId`);
  if (payload.storeId !== storeId) issues.push(`storeId != path storeId`);

  const merged: Record<string, unknown> =
    phase === 'update' && existingData ? { ...existingData, ...payload } : payload;

  const allowedTop = new Set([
    'ownerId', 'storeId', 'bovSyncWithPb', 'summarySyncWithBoard', 'osSource',
    'boards', 'photos', 'boardFrames', 'boardLayout',
    'osMeta', 'osTasks', 'osChecks', 'doorLabels',
    'bookTitle', 'bookNotes', 'bookExtras', 'cutSheets', 'islands', 'butcherCounter',
    'completion', 'mediaClipped', 'createdAt', 'updatedAt',
  ]);
  const extraTop = Object.keys(merged).filter((k) => !allowedTop.has(k));
  if (extraTop.length > 0) {
    issues.push(`extra top keys: ${extraTop.join(', ')}`);
  }
  const requiredTop = ['ownerId', 'storeId', 'boards', 'photos', 'osMeta', 'osTasks'];
  const missingTop = requiredTop.filter((k) => !(k in merged));
  if (missingTop.length > 0) {
    issues.push(`missing top keys: ${missingTop.join(', ')}`);
  }
  if ((phase === 'update' || phase === 'fallback_set') && existingData) {
    for (const imm of ['ownerId', 'storeId']) {
      if (imm in existingData && existingData[imm] !== payload[imm]) {
        issues.push(`immutable ${imm} differs (existing=${typeof existingData[imm]}:${String(existingData[imm])}, next=${String(payload[imm])})`);
      }
    }
    if (!('createdAt' in existingData)) {
      issues.push('existing doc missing createdAt');
    } else if (!existingData.createdAt || typeof existingData.createdAt !== 'object') {
      issues.push(`existing createdAt type=${typeof existingData.createdAt}`);
    }
  }
  for (const boolKey of ['bovSyncWithPb', 'summarySyncWithBoard', 'mediaClipped']) {
    if (boolKey in merged && typeof merged[boolKey] !== 'boolean') {
      issues.push(`${boolKey} not bool`);
    }
  }
  for (const mapKey of ['osMeta', 'osChecks', 'doorLabels', 'completion']) {
    if (mapKey in merged && (!merged[mapKey] || typeof merged[mapKey] !== 'object' || Array.isArray(merged[mapKey]))) {
      issues.push(`${mapKey} not map`);
    }
  }
  const validOsSources = new Set(['pa', 'pb', 'bov', 'sui', 'ave', 'atm']);
  if ('osSource' in merged && !validOsSources.has(String(merged.osSource))) {
    issues.push(`invalid osSource: ${String(merged.osSource)}`);
  }
  const boardKeys = new Set(['pa', 'pb', 'bov', 'sui', 'ave']);
  for (const mapKey of ['boards', 'photos', 'boardFrames', 'boardLayout', 'bookNotes']) {
    const m = merged[mapKey];
    if (m && typeof m === 'object' && !Array.isArray(m)) {
      const bad = Object.keys(m as Record<string, unknown>).filter((k) => !boardKeys.has(k));
      if (bad.length > 0) issues.push(`${mapKey} extra keys: ${bad.join(', ')}`);
    } else if (mapKey === 'boards' || mapKey === 'photos' || mapKey in merged) {
      issues.push(`${mapKey} not map`);
    }
  }
  if (Array.isArray(merged.osTasks) && merged.osTasks.length > 500) {
    issues.push(`osTasks.length=${merged.osTasks.length}>500`);
  }
  if (typeof merged.bookTitle === 'string' && merged.bookTitle.length > 200) {
    issues.push(`bookTitle.length=${merged.bookTitle.length}>200`);
  }
  if (Array.isArray(merged.bookExtras) && merged.bookExtras.length > 80) {
    issues.push(`bookExtras.length=${merged.bookExtras.length}>80`);
  }
  if (Array.isArray(merged.cutSheets) && merged.cutSheets.length > 200) {
    issues.push(`cutSheets.length=${merged.cutSheets.length}>200`);
  }
  if (Array.isArray(merged.islands)) {
    if (merged.islands.length > 30) issues.push(`islands.length=${merged.islands.length}>30`);
    if (merged.islands.length > 0 && merged.islands[0] && typeof merged.islands[0] === 'object') {
      const i0 = merged.islands[0] as Record<string, unknown>;
      const ia = new Set([
        'id', 'number', 'title', 'subtitle', 'color',
        'baysPerSide', 'baySizeM', 'hasHead1', 'hasHead2', 'hasAerial',
        'head1Label', 'head2Label', 'notes', 'items',
      ]);
      const extraI = Object.keys(i0).filter((k) => !ia.has(k));
      if (extraI.length > 0) issues.push(`islands[0] extra: ${extraI.join(', ')}`);
      if (Array.isArray(i0.items) && i0.items.length > 120) {
        issues.push(`islands[0].items.length=${i0.items.length}>120`);
      }
    }
  }
  if (merged.butcherCounter && typeof merged.butcherCounter === 'object') {
    const bc = merged.butcherCounter as Record<string, unknown>;
    const bcReq = [
      'preset', 'title', 'subtitle', 'scalesCount', 'hasTicketDispenser',
      'hasAerial', 'aerialBays', 'modules', 'corner',
    ];
    const bcAllowed = new Set([...bcReq, 'lowerAcrylic', 'notes']);
    const bcExtra = Object.keys(bc).filter((k) => !bcAllowed.has(k));
    const bcMissing = bcReq.filter((k) => !(k in bc));
    if (bcExtra.length > 0) issues.push(`bc extra: ${bcExtra.join(', ')}`);
    if (bcMissing.length > 0) issues.push(`bc missing: ${bcMissing.join(', ')}`);
    if (bc.preset !== '36_4x3x3' && bc.preset !== '25_5x5') {
      issues.push(`bc.preset=${String(bc.preset)}`);
    }
    if (typeof bc.title !== 'string' || bc.title.length < 1 || bc.title.length > 90) {
      issues.push(`bc.title len=${typeof bc.title === 'string' ? bc.title.length : typeof bc.title}`);
    }
    if (typeof bc.subtitle !== 'string' || bc.subtitle.length > 120) {
      issues.push(`bc.subtitle len=${typeof bc.subtitle === 'string' ? bc.subtitle.length : typeof bc.subtitle}`);
    }
    if (typeof bc.scalesCount !== 'number' || !Number.isInteger(bc.scalesCount) || bc.scalesCount < 1 || bc.scalesCount > 8) {
      issues.push(`bc.scalesCount=${String(bc.scalesCount)}`);
    }
    if ('notes' in bc && (typeof bc.notes !== 'string' || bc.notes.length > 280)) {
      issues.push(`bc.notes invalid`);
    }
    if (Array.isArray(bc.aerialBays)) {
      if (bc.aerialBays.length > 6) issues.push(`bc.aerialBays.length=${bc.aerialBays.length}>6`);
      if (bc.aerialBays.length > 0 && bc.aerialBays[0] && typeof bc.aerialBays[0] === 'object') {
        const b0 = bc.aerialBays[0] as Record<string, unknown>;
        const bKeys = ['id', 'title', 'hooks', 'baseItems'];
        const bExtra = Object.keys(b0).filter((k) => !bKeys.includes(k));
        if (bExtra.length > 0) issues.push(`bc.aerialBays[0] extra: ${bExtra.join(', ')}`);
        if (Array.isArray(b0.hooks) && b0.hooks.length > 40) issues.push(`bc.aerialBays[0].hooks=${b0.hooks.length}>40`);
        if (Array.isArray(b0.baseItems) && b0.baseItems.length > 40) issues.push(`bc.aerialBays[0].baseItems=${b0.baseItems.length}>40`);
      }
    }
    if ('hasTicketDispenser' in bc && typeof bc.hasTicketDispenser !== 'boolean') {
      issues.push('bc.hasTicketDispenser not bool');
    }
    if ('hasAerial' in bc && typeof bc.hasAerial !== 'boolean') {
      issues.push('bc.hasAerial not bool');
    }
    if (Array.isArray(bc.modules)) {
      if (bc.modules.length < 1 || bc.modules.length > 8) issues.push(`bc.modules.length=${bc.modules.length}`);
      if (bc.modules[0] && typeof bc.modules[0] === 'object') {
        const m0 = bc.modules[0] as Record<string, unknown>;
        const mKeys = ['id', 'title', 'subtitle', 'color', 'cols', 'rows', 'trays'];
        const mExtra = Object.keys(m0).filter((k) => !mKeys.includes(k));
        if (mExtra.length > 0) issues.push(`bc.modules[0] extra: ${mExtra.join(', ')}`);
        if (!Number.isInteger(m0.cols) || Number(m0.cols) < 1 || Number(m0.cols) > 8) issues.push(`bc.modules[0].cols=${String(m0.cols)}`);
        if (!Number.isInteger(m0.rows) || Number(m0.rows) < 1 || Number(m0.rows) > 6) issues.push(`bc.modules[0].rows=${String(m0.rows)}`);
        if (!m0.trays || typeof m0.trays !== 'object' || Array.isArray(m0.trays)) issues.push('bc.modules[0].trays not map');
      }
    }
    if ('lowerAcrylic' in bc) {
      const la = bc.lowerAcrylic as Record<string, unknown>;
      const laReq = ['enabled', 'leftTitle', 'rightTitle', 'leftItems', 'rightItems'];
      const laAllowed = [...laReq, 'sections'];
      if (!la || typeof la !== 'object') {
        issues.push('bc.lowerAcrylic not map');
      } else {
        const laExtra = Object.keys(la).filter((k) => !laAllowed.includes(k));
        const laMissing = laReq.filter((k) => !(k in la));
        if (laExtra.length > 0) issues.push(`bc.lowerAcrylic extra: ${laExtra.join(', ')}`);
        if (laMissing.length > 0) issues.push(`bc.lowerAcrylic missing: ${laMissing.join(', ')}`);
        if (typeof la.enabled !== 'boolean') issues.push('bc.lowerAcrylic.enabled not bool');
        if (typeof la.leftTitle !== 'string' || la.leftTitle.length < 1 || la.leftTitle.length > 64) {
          issues.push(`bc.lowerAcrylic.leftTitle len=${typeof la.leftTitle === 'string' ? la.leftTitle.length : typeof la.leftTitle}`);
        }
        if (typeof la.rightTitle !== 'string' || la.rightTitle.length < 1 || la.rightTitle.length > 64) {
          issues.push(`bc.lowerAcrylic.rightTitle len=${typeof la.rightTitle === 'string' ? la.rightTitle.length : typeof la.rightTitle}`);
        }
        if (Array.isArray(la.leftItems) && la.leftItems.length > 20) issues.push(`bc.lowerAcrylic.leftItems=${la.leftItems.length}>20`);
        if (Array.isArray(la.rightItems) && la.rightItems.length > 20) issues.push(`bc.lowerAcrylic.rightItems=${la.rightItems.length}>20`);
        if ('sections' in la && (!Array.isArray(la.sections) || la.sections.length > 10)) {
          issues.push(`bc.lowerAcrylic.sections invalid`);
        }
      }
    }
    if (bc.corner && typeof bc.corner === 'object') {
      const co = bc.corner as Record<string, unknown>;
      const coKeys = ['enabled', 'title', 'hasTicketPanel', 'hooks', 'baseItems', 'cubas', 'sideModules'];
      const coExtra = Object.keys(co).filter((k) => !coKeys.includes(k));
      if (coExtra.length > 0) issues.push(`bc.corner extra: ${coExtra.join(', ')}`);
      if (typeof co.enabled !== 'boolean') issues.push('bc.corner.enabled not bool');
      if (typeof co.hasTicketPanel !== 'boolean') issues.push('bc.corner.hasTicketPanel not bool');
      if (typeof co.title !== 'string' || co.title.length < 1 || co.title.length > 64) {
        issues.push(`bc.corner.title len=${typeof co.title === 'string' ? co.title.length : typeof co.title}`);
      }
      if (Array.isArray(co.hooks) && co.hooks.length > 40) issues.push(`bc.corner.hooks=${co.hooks.length}>40`);
      if (Array.isArray(co.baseItems) && co.baseItems.length > 40) issues.push(`bc.corner.baseItems=${co.baseItems.length}>40`);
      if (Array.isArray(co.cubas) && co.cubas.length > 40) issues.push(`bc.corner.cubas=${co.cubas.length}>40`);
      if ('sideModules' in co && (!Array.isArray(co.sideModules) || co.sideModules.length > 6)) {
        issues.push(`bc.corner.sideModules invalid`);
      }
    }
  }
  return issues;
}

export async function syncStoreToCloud(
  user: User,
  storeId: string,
  state: StoreState
): Promise<{ synced: boolean; mediaClipped: boolean; quotaExceeded?: boolean }> {
  if (
    !user.uid ||
    !user.emailVerified ||
    !isValidStoreId(user.uid) ||
    !isValidStoreId(storeId)
  ) {
    return { synced: false, mediaClipped: false };
  }

  let quotaHit = false;
  let unuploadedMediaClipped = false;
  const preparedState = await transformStoreMediaAsync(state, async (dataUrl) => {
    const res = await ensureCloudMediaAsset(user, dataUrl);
    if (res.quotaExceeded) quotaHit = true;
    if (!res.ref) {
      unuploadedMediaClipped = true;
      return null;
    }
    return res.ref;
  });

  const path = `users/${user.uid}/stores/${storeId}`;
  return runSerializedWrite(path, async () => {
    const payload = encodeStoreForFirestore(preparedState, storeId, user.uid);
    const mediaClipped = payload.mediaClipped || unuploadedMediaClipped;
    if (mediaClipped !== payload.mediaClipped) {
      payload.mediaClipped = mediaClipped;
    }

    const sig = JSON.stringify(payload);
    if (lastSyncedSignatures.get(path) === sig) {
      return { synced: !quotaHit, mediaClipped, quotaExceeded: quotaHit };
    }

    const ref = doc(db, 'users', user.uid, 'stores', storeId);
    let lastPhase: 'create' | 'update' | 'fallback_set' = 'create';
    let lastExistingData: Record<string, unknown> | null = null;
    try {
      let exists = knownExistingDocPaths.has(path);
      if (!exists) {
        const snap = await getDoc(ref);
        exists = snap.exists();
        if (exists) {
          knownExistingDocPaths.add(path);
          lastExistingData = (snap.data() as Record<string, unknown>) ?? null;
        }
      }

      if (exists) {
        lastPhase = 'update';
        try {
          await updateDoc(
            ref,
            stripUndefinedDeep({
              ...payload,
              updatedAt: serverTimestamp(),
            })
          );
        } catch (updateErr) {
          const code = String((updateErr as { code?: string })?.code || '').toLowerCase();
          const msg = String(updateErr instanceof Error ? updateErr.message : updateErr).toLowerCase();
          if (code.includes('not-found') || msg.includes('no document to update')) {
            lastPhase = 'create';
            knownExistingDocPaths.delete(path);
            await setDoc(
              ref,
              stripUndefinedDeep({
                ...payload,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              })
            );
            knownExistingDocPaths.add(path);
          } else if (code.includes('permission-denied') || msg.includes('insufficient permissions')) {
            const currentSnap = await getDoc(ref);
            if (!currentSnap.exists()) {
              lastPhase = 'create';
              knownExistingDocPaths.delete(path);
              await setDoc(
                ref,
                stripUndefinedDeep({
                  ...payload,
                  createdAt: serverTimestamp(),
                  updatedAt: serverTimestamp(),
                })
              );
              knownExistingDocPaths.add(path);
            } else {
              lastPhase = 'fallback_set';
              const existingData = (currentSnap.data() as Record<string, unknown>) ?? {};
              lastExistingData = existingData;
              const preservedOwner =
                typeof existingData.ownerId === 'string' && existingData.ownerId
                  ? existingData.ownerId
                  : user.uid;
              const preservedStore =
                typeof existingData.storeId === 'string' && existingData.storeId
                  ? existingData.storeId
                  : storeId;
              const preservedCreatedAt = existingData.createdAt ?? serverTimestamp();
              await setDoc(
                ref,
                stripUndefinedDeep({
                  ...payload,
                  ownerId: preservedOwner,
                  storeId: preservedStore,
                  createdAt: preservedCreatedAt,
                  updatedAt: serverTimestamp(),
                })
              );
              knownExistingDocPaths.add(path);
            }
          } else {
            throw updateErr;
          }
        }
      } else {
        lastPhase = 'create';
        await setDoc(
          ref,
          stripUndefinedDeep({
            ...payload,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          })
        );
        knownExistingDocPaths.add(path);
      }
      lastSyncedSignatures.set(path, sig);
      return { synced: true, mediaClipped, quotaExceeded: quotaHit };
    } catch (err) {
      if (isQuotaError(err)) {
        return { synced: false, mediaClipped, quotaExceeded: true };
      }
      const errCode = String((err as { code?: string })?.code || 'unknown');
      if (errCode.includes('permission-denied') && lastExistingData && payload.butcherCounter) {
        let touchOk = false;
        try {
          await updateDoc(ref, { updatedAt: serverTimestamp() });
          touchOk = true;
        } catch {
          touchOk = false;
        }
        if (touchOk) {
          let bcAllowed = false;
          try {
            await updateDoc(
              ref,
              stripUndefinedDeep({
                butcherCounter: payload.butcherCounter,
                updatedAt: serverTimestamp(),
              })
            );
            bcAllowed = true;
          } catch {
            bcAllowed = false;
          }
          if (!bcAllowed) {
            // Live Firestore rules rejected only `butcherCounter`: sync all remaining store fields so
            // boards, OS, labels, islands, photos, book, and cutSheets stay backed up without crashing.
            // Keep `butcherCounter` intact in localStorage/IndexedDB so no user edit is lost.
            const { butcherCounter: _omitBc, ...payloadWithoutBc } = payload;
            try {
              await updateDoc(
                ref,
                stripUndefinedDeep({
                  ...payloadWithoutBc,
                  updatedAt: serverTimestamp(),
                })
              );
              console.warn(
                '[Adonai Cloud] Regras ativas do Firestore recusaram apenas `butcherCounter`; demais dados da loja foram sincronizados e o balcão permanece salvo localmente.',
                path
              );
              return { synced: true, mediaClipped, quotaExceeded: quotaHit };
            } catch {
              // Fall through to structured error reporting below if even payloadWithoutBc fails.
            }
          }
        }
      }
      const diag = diagnoseStoreWorkspaceForRules(
        payload as unknown as Record<string, unknown>,
        lastExistingData,
        user.uid,
        storeId,
        lastPhase
      );
      const diagPayload = {
        phase: lastPhase,
        code: errCode,
        issues: diag,
        existingKeys: lastExistingData ? Object.keys(lastExistingData) : null,
        payloadSizeBytes: sig.length,
      };
      console.error(
        '[Adonai Cloud] Diagnóstico da escrita Firestore:',
        JSON.stringify({ path, ...diagPayload })
      );
      const baseMsg = err instanceof Error ? err.message : String(err);
      handleFirestoreError(
        new Error(`${baseMsg} | diag=${JSON.stringify(diagPayload)}`),
        OperationType.WRITE,
        path
      );
    }
  });
}

async function writeDocWithNotFoundFallback(
  path: string,
  ref: ReturnType<typeof doc>,
  payload: Record<string, unknown>
): Promise<void> {
  let exists = knownExistingDocPaths.has(path);
  if (!exists) {
    const snap = await getDoc(ref);
    exists = snap.exists();
    if (exists) knownExistingDocPaths.add(path);
  }

  if (exists) {
    try {
      await updateDoc(
        ref,
        stripUndefinedDeep({
          ...payload,
          updatedAt: serverTimestamp(),
        })
      );
      return;
    } catch (updateErr) {
      const code = String((updateErr as { code?: string })?.code || '').toLowerCase();
      const msg = String(updateErr instanceof Error ? updateErr.message : updateErr).toLowerCase();
      if (code.includes('not-found') || msg.includes('no document to update')) {
        knownExistingDocPaths.delete(path);
      } else {
        throw updateErr;
      }
    }
  }

  await setDoc(
    ref,
    stripUndefinedDeep({
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );
  knownExistingDocPaths.add(path);
}

export async function syncCompletedStoreToCloud(
  user: User,
  record: CompletedStoreRecord
): Promise<{ synced: boolean; quotaExceeded?: boolean }> {
  if (
    !user.uid ||
    !user.emailVerified ||
    !isValidStoreId(user.uid) ||
    !isValidStoreId(record.storeId)
  ) {
    return { synced: false };
  }
  const path = `users/${user.uid}/completedStores/${record.storeId}`;
  return runSerializedWrite(path, async () => {
    const payload = {
      id: String(record.id || `done_${record.storeId}`).slice(0, 140),
      ownerId: user.uid,
      storeId: record.storeId,
      storeName: String(record.storeName || '').slice(0, 160),
      storeAddr: String(record.storeAddr || '').slice(0, 240),
      completedAt: String(record.completedAt || new Date().toISOString()).slice(0, 64),
      completedBy: String(record.completedBy || '').slice(0, 140),
      notes: String(record.notes || '').slice(0, 1000),
      gerente: String(record.gerente || '').slice(0, 140),
      pereciveis: String(record.pereciveis || '').slice(0, 140),
      encarregado: String(record.encarregado || '').slice(0, 140),
      acougueiro: String(record.acougueiro || '').slice(0, 140),
      metrics: record.metrics,
    };

    const ref = doc(db, 'users', user.uid, 'completedStores', record.storeId);
    try {
      await writeDocWithNotFoundFallback(path, ref, payload);
      return { synced: true };
    } catch (err) {
      if (isQuotaError(err)) {
        return { synced: false, quotaExceeded: true };
      }
      handleFirestoreError(err, OperationType.WRITE, path);
    }
  });
}

export async function deleteCompletedStoreFromCloud(
  user: User,
  storeId: string
): Promise<void> {
  if (
    !user.uid ||
    !user.emailVerified ||
    !isValidStoreId(user.uid) ||
    !isValidStoreId(storeId)
  ) {
    return;
  }
  const path = `users/${user.uid}/completedStores/${storeId}`;
  return runSerializedWrite(path, async () => {
    try {
      await deleteDoc(doc(db, 'users', user.uid, 'completedStores', storeId));
      knownExistingDocPaths.delete(path);
    } catch (err) {
      if (isQuotaError(err)) return;
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  });
}

export async function syncCustomCatalogToCloud(
  user: User,
  customItems: CatalogItem[]
): Promise<{ synced: boolean; quotaExceeded?: boolean }> {
  if (!user.uid || !user.emailVerified || !isValidStoreId(user.uid)) {
    return { synced: false };
  }
  const path = `users/${user.uid}/settings/catalog`;
  return runSerializedWrite(path, async () => {
    const payload = {
      ownerId: user.uid,
      customItems: customItems.slice(0, 500).map((item) => ({
        c: String(item.c || ''),
        n: String(item.n || ''),
        t: String(item.t || ''),
        p: String(item.p || ''),
      })),
    };

    const ref = doc(db, 'users', user.uid, 'settings', 'catalog');
    try {
      await writeDocWithNotFoundFallback(path, ref, payload);
      return { synced: true };
    } catch (err) {
      if (isQuotaError(err)) {
        return { synced: false, quotaExceeded: true };
      }
      handleFirestoreError(err, OperationType.WRITE, path);
    }
  });
}

export async function syncPreferencesToCloud(
  user: User,
  prefs: CloudWorkspacePreferences
): Promise<{ synced: boolean; quotaExceeded?: boolean }> {
  if (!user.uid || !user.emailVerified || !isValidStoreId(user.uid)) {
    return { synced: false };
  }

  let storedCrestSrc: string | undefined;
  if (typeof prefs.crestSrc === 'string' && prefs.crestSrc.length > 0) {
    if (prefs.crestSrc.startsWith('data:image/')) {
      const uploaded = await ensureCloudMediaAsset(user, prefs.crestSrc);
      if (uploaded.quotaExceeded) {
        return { synced: false, quotaExceeded: true };
      }
      if (uploaded.ref) {
        storedCrestSrc = uploaded.ref;
      }
    } else if (prefs.crestSrc.length <= 750_000) {
      storedCrestSrc = prefs.crestSrc;
    }
  } else if (prefs.crestSrc === '' || prefs.crestSrc === null) {
    storedCrestSrc = '';
  }

  const sanitizedCustomStores = Array.isArray(prefs.customStores)
    ? prefs.customStores
        .map((s) => sanitizeStoreInfoEntry(s))
        .filter((s): s is StoreInfo => Boolean(s))
        .slice(0, MAX_CUSTOM_STORES)
        .map((s) => ({
          id: s.id,
          name: s.name,
          addr: s.addr,
          ...(s.osCode ? { osCode: s.osCode } : {}),
        }))
    : undefined;

  const path = `users/${user.uid}/settings/preferences`;
  return runSerializedWrite(path, async () => {
    const validLastStoreId =
      prefs.lastStoreId && isValidStoreId(prefs.lastStoreId) ? prefs.lastStoreId : undefined;
    const payload: Record<string, unknown> = {
      ownerId: user.uid,
      ...(validLastStoreId !== undefined ? { lastStoreId: validLastStoreId } : {}),
      ...(storedCrestSrc !== undefined ? { crestSrc: storedCrestSrc } : {}),
      ...(sanitizedCustomStores !== undefined ? { customStores: sanitizedCustomStores } : {}),
    };

    // Compare per field so alternating partial updates never falsely skip a write
    const fieldEntries: Array<[string, string]> = [];
    if (validLastStoreId !== undefined) {
      fieldEntries.push([`${path}#lastStoreId`, JSON.stringify(validLastStoreId)]);
    }
    if (storedCrestSrc !== undefined) {
      fieldEntries.push([`${path}#crestSrc`, JSON.stringify(storedCrestSrc)]);
    }
    if (sanitizedCustomStores !== undefined) {
      fieldEntries.push([`${path}#customStores`, JSON.stringify(sanitizedCustomStores)]);
    }
    if (
      fieldEntries.length > 0 &&
      fieldEntries.every(([key, val]) => lastSyncedSignatures.get(key) === val)
    ) {
      return { synced: true };
    }

    const ref = doc(db, 'users', user.uid, 'settings', 'preferences');
    try {
      await writeDocWithNotFoundFallback(path, ref, payload);
      fieldEntries.forEach(([key, val]) => lastSyncedSignatures.set(key, val));
      return { synced: true };
    } catch (err) {
      if (isQuotaError(err)) {
        return { synced: false, quotaExceeded: true };
      }
      handleFirestoreError(err, OperationType.WRITE, path);
    }
  });
}
