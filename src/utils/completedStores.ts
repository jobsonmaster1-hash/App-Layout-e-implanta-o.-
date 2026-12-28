import {
  BoardKey,
  CompletedStoreMetrics,
  CompletedStoreRecord,
  StoreInfo,
  StoreState,
} from '../types';
import { evaluatePranchaBAlignment } from './osAlignment';
import { computeBoardOccupancy } from './summaryMetrics';

const BOARD_KEYS: BoardKey[] = ['pa', 'pb', 'bov', 'sui', 'ave'];

export function computeStoreReadinessMetrics(storeState: StoreState): CompletedStoreMetrics {
  let totalFronts = 0;
  let totalCm = 0;
  let occupiedCells = 0;
  let totalCells = 0;
  let photoCount = 0;
  let boardPhotoCount = 0;

  for (const key of BOARD_KEYS) {
    const board = storeState.boards[key];
    if (board) {
      totalFronts += board.cols.length;
      totalCm += board.cols.reduce((acc, c) => acc + (parseInt(String(c.cm), 10) || 0), 0);
      const occ = computeBoardOccupancy(board);
      occupiedCells += occ.occupied;
      totalCells += occ.total;
    }
    if (storeState.photos[key]?.src) {
      photoCount += 1;
      boardPhotoCount += 1;
    }
    const frames = storeState.boardFrames?.[key];
    if (Array.isArray(frames)) {
      frames.forEach((f) => {
        if (f?.photo?.src) photoCount += 1;
      });
    }
  }

  const osTotalCount = storeState.osTasks.length;
  const osDoneCount = storeState.osTasks.filter((t) => t.status === 'Conferido').length;
  const alignment = evaluatePranchaBAlignment(
    storeState.boards.pb,
    storeState.osTasks,
    storeState.osMeta,
    storeState.osSource || 'pb',
    storeState.osChecks || {},
    storeState.bovSyncWithPb !== false
  );

  return {
    totalFronts,
    totalMetersStr: (totalCm / 100).toFixed(2).replace('.', ','),
    occupancyPercent: totalCells > 0 ? Math.round((occupiedCells / totalCells) * 100) : 0,
    occupiedCells,
    totalCells,
    photoCount,
    boardPhotoCount,
    extraPhotoCount: Array.isArray(storeState.bookExtras) ? storeState.bookExtras.length : 0,
    cutSheetCount: Array.isArray(storeState.cutSheets) ? storeState.cutSheets.length : 0,
    osDoneCount,
    osTotalCount,
    alignedWithPb: alignment.fullyAligned,
  };
}

export function buildCompletedStoreRecord(
  store: StoreInfo,
  storeState: StoreState,
  completedBy: string,
  notes: string,
  completedAt: string = new Date().toISOString()
): CompletedStoreRecord {
  const metrics = computeStoreReadinessMetrics(storeState);
  const clonedSnapshot = JSON.parse(JSON.stringify(storeState)) as StoreState;
  clonedSnapshot.completion = {
    completed: true,
    completedAt,
    completedBy: completedBy.trim(),
    notes: notes.trim(),
  };

  return {
    id: `done_${store.id}`,
    storeId: store.id,
    storeName: store.name,
    storeAddr: store.addr,
    completedAt,
    completedBy:
      completedBy.trim() ||
      storeState.osMeta.gerente ||
      storeState.osMeta.encarregado ||
      'Equipe Implantação',
    notes: notes.trim(),
    gerente: storeState.osMeta.gerente || '',
    pereciveis: storeState.osMeta.pereciveis || '',
    encarregado: storeState.osMeta.encarregado || '',
    acougueiro: storeState.osMeta.acougueiro || '',
    metrics,
    snapshot: clonedSnapshot,
  };
}

export function upsertCompletedStoreRecord(
  records: CompletedStoreRecord[],
  record: CompletedStoreRecord
): CompletedStoreRecord[] {
  const filtered = records.filter((r) => r.storeId !== record.storeId);
  return [record, ...filtered].sort((a, b) => b.completedAt.localeCompare(a.completedAt));
}

export function stripHeavySnapshotMedia(records: CompletedStoreRecord[]): CompletedStoreRecord[] {
  return records.map((r) => {
    if (!r.snapshot) return r;
    const compactPhotos = { ...r.snapshot.photos };
    const compactFrames = r.snapshot.boardFrames ? { ...r.snapshot.boardFrames } : undefined;
    for (const key of BOARD_KEYS) {
      if (compactPhotos[key]) {
        compactPhotos[key] = { ...compactPhotos[key], src: null };
      }
      const list = compactFrames?.[key];
      if (compactFrames && Array.isArray(list)) {
        compactFrames[key] = list.map((item) => ({
          ...item,
          photo: { ...item.photo, src: null },
        }));
      }
    }
    const compactCutSheets = Array.isArray(r.snapshot.cutSheets)
      ? r.snapshot.cutSheets.map((cs) => ({ ...cs, photoSrc: null }))
      : undefined;
    const compactDoorLabels = r.snapshot.doorLabels
      ? { ...r.snapshot.doorLabels, customLogoSrc: null }
      : undefined;
    return {
      ...r,
      snapshot: {
        ...r.snapshot,
        photos: compactPhotos,
        boardFrames: compactFrames,
        bookExtras: [],
        cutSheets: compactCutSheets,
        ...(compactDoorLabels ? { doorLabels: compactDoorLabels } : {}),
      },
    };
  });
}

export function safeParseCompletedStores(raw: string | null): CompletedStoreRecord[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is CompletedStoreRecord =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof item.storeId === 'string' &&
        typeof item.storeName === 'string' &&
        typeof item.completedAt === 'string' &&
        Boolean(item.metrics) &&
        typeof item.metrics === 'object'
    );
  } catch {
    return [];
  }
}

export function mergeCompletedSnapshotMedia(
  normalizedSnap: StoreState,
  liveStored: StoreState
): StoreState {
  const mergedPhotos = { ...normalizedSnap.photos };
  for (const bk of BOARD_KEYS) {
    if (!mergedPhotos[bk]?.src && liveStored.photos[bk]?.src) {
      mergedPhotos[bk] = liveStored.photos[bk];
    }
  }

  const liveCutSheets = liveStored.cutSheets || [];
  const mergedCutSheets = (normalizedSnap.cutSheets || []).map((cs) => {
    if (cs.photoSrc) return cs;
    const liveMatch =
      liveCutSheets.find((l) => l.id === cs.id) ||
      liveCutSheets.find(
        (l) =>
          l.code.trim().toUpperCase() === cs.code.trim().toUpperCase() &&
          l.name.trim().toUpperCase() === cs.name.trim().toUpperCase()
      );
    return liveMatch?.photoSrc
      ? {
          ...cs,
          photoSrc: liveMatch.photoSrc,
          photoX: cs.photoX ?? liveMatch.photoX,
          photoY: cs.photoY ?? liveMatch.photoY,
          photoZoom: cs.photoZoom ?? liveMatch.photoZoom,
          photoStretchX: cs.photoStretchX ?? liveMatch.photoStretchX,
          photoStretchY: cs.photoStretchY ?? liveMatch.photoStretchY,
          photoRot90: cs.photoRot90 ?? liveMatch.photoRot90,
          photoTilt: cs.photoTilt ?? liveMatch.photoTilt,
          photoFit: cs.photoFit ?? liveMatch.photoFit,
        }
      : cs;
  });

  const mergedFrames = { ...(normalizedSnap.boardFrames || {}) };
  for (const bk of BOARD_KEYS) {
    const snapList = mergedFrames[bk];
    const liveList = liveStored.boardFrames?.[bk];
    if (Array.isArray(snapList) && Array.isArray(liveList)) {
      mergedFrames[bk] = snapList.map((sf, idx) => {
        if (sf.photo?.src) return sf;
        const match =
          liveList.find((lf) => lf.id === sf.id) || liveList[idx];
        return match?.photo?.src ? { ...sf, photo: match.photo } : sf;
      });
    } else if (!snapList && liveList) {
      mergedFrames[bk] = liveList;
    }
  }

  const mergedDoorLabels =
    normalizedSnap.doorLabels &&
    !normalizedSnap.doorLabels.customLogoSrc &&
    liveStored.doorLabels?.customLogoSrc
      ? {
          ...normalizedSnap.doorLabels,
          customLogoSrc: liveStored.doorLabels.customLogoSrc,
        }
      : normalizedSnap.doorLabels;

  return {
    ...normalizedSnap,
    photos: mergedPhotos,
    boardFrames: mergedFrames,
    bookExtras:
      normalizedSnap.bookExtras && normalizedSnap.bookExtras.length > 0
        ? normalizedSnap.bookExtras
        : liveStored.bookExtras,
    cutSheets: mergedCutSheets,
    ...(mergedDoorLabels ? { doorLabels: mergedDoorLabels } : {}),
  };
}
