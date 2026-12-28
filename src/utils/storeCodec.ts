import {
  BoardData,
  BoardExtraFrame,
  BoardKey,
  BoardSectionVisibility,
  BookExtraPhoto,
  ButcherCounterData,
  CellTuple,
  CompletedStoreRecord,
  CutSheetItem,
  DoorLabelsConfig,
  IslandUnit,
  PhotoState,
  StoreState,
} from '../types';
import { DEF_BOARDS } from '../data/adonaiData';
import { sanitizeButcherCounterForFirestore } from './butcherCounter';
import { mergeCompletedSnapshotMedia } from './completedStores';
import { normalizeDoorLabelsConfig } from './doorLabels';
import { sanitizeIslandsForFirestore } from './islands';
import { normalizeStoreState } from './storeNormalize';

const BOARD_KEYS: BoardKey[] = ['pa', 'pb', 'bov', 'sui', 'ave'];
const MAX_INLINE_IMAGE_BYTES = 75_000;
const MAX_FIRESTORE_DOC_BYTES = 820_000;

export interface FirestoreCellItem {
  name: string;
  code: string;
  tray: string;
}

export interface FirestoreCellRow {
  items: FirestoreCellItem[];
}

export interface FirestoreInfoRow {
  f0: string;
  f1: string;
  f2: string;
  f3: string;
}

export interface FirestoreBoardRecord {
  title: string;
  badge: string;
  theme: string;
  cols: BoardData['cols'];
  rows: BoardData['rows'];
  cellRows: FirestoreCellRow[];
  infoRows: FirestoreInfoRow[];
}

export interface FirestoreStorePayload {
  ownerId: string;
  storeId: string;
  bovSyncWithPb: boolean;
  summarySyncWithBoard: boolean;
  osSource: NonNullable<StoreState['osSource']>;
  boards: Record<BoardKey, FirestoreBoardRecord>;
  photos: Record<BoardKey, PhotoState>;
  boardFrames: Record<BoardKey, BoardExtraFrame[]>;
  boardLayout: Record<BoardKey, BoardSectionVisibility>;
  osMeta: StoreState['osMeta'];
  osTasks: StoreState['osTasks'];
  osChecks: Record<string, boolean>;
  doorLabels?: DoorLabelsConfig;
  bookTitle: string;
  bookNotes: Partial<Record<BoardKey, string>>;
  bookExtras: BookExtraPhoto[];
  cutSheets: CutSheetItem[];
  islands?: IslandUnit[];
  butcherCounter?: ButcherCounterData;
  completion?: StoreState['completion'];
  mediaClipped: boolean;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

export function stripUndefinedDeep<T>(value: T): T {
  if (value === null || value === undefined) return value;
  if (typeof value === 'number') {
    return (Number.isFinite(value) ? value : 0) as T;
  }
  if (Array.isArray(value)) {
    return value
      .filter((item) => item !== undefined && typeof item !== 'function' && typeof item !== 'symbol')
      .map((item) => stripUndefinedDeep(item)) as T;
  }
  if (isPlainObject(value)) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      if (v === undefined || typeof v === 'function' || typeof v === 'symbol') continue;
      out[k] = stripUndefinedDeep(v);
    }
    return out as T;
  }
  // Preserve non-plain instances such as Firestore serverTimestamp() FieldValue sentinels.
  return value;
}

function utf8ByteLength(value: unknown): number {
  const json = JSON.stringify(value);
  return new TextEncoder().encode(json).length;
}

function compactImageSrc(
  src: string | null | undefined,
  forceStrip: boolean,
  perImageLimit = MAX_INLINE_IMAGE_BYTES
): { src: string | null; clipped: boolean } {
  if (!src) return { src: null, clipped: false };
  if (forceStrip) return { src: null, clipped: true };
  if (src.startsWith('data:') && src.length > perImageLimit) {
    return { src: null, clipped: true };
  }
  return { src, clipped: false };
}

export function encodeBoardForFirestore(board: BoardData): FirestoreBoardRecord {
  return {
    title: String(board.title || '').slice(0, 180),
    badge: String(board.badge || '').slice(0, 120),
    theme: String(board.theme || 'theme-bov').slice(0, 60),
    cols: board.cols.map((col) => ({
      l: String(col.l || ''),
      s: String(col.s || ''),
      c: String(col.c || '#111827'),
      cm: Number(col.cm) || 15,
    })),
    rows: board.rows.map((row) => ({
      n: String(row.n || ''),
      s: String(row.s || ''),
      ...(row.b ? { b: Number(row.b) } : {}),
    })),
    cellRows: board.cells.map((row) => ({
      items: row.map(([name, code, tray]) => ({
        name: String(name ?? 'Vazio'),
        code: String(code ?? '---'),
        tray: String(tray ?? 'B-3'),
      })),
    })),
    infoRows: board.info.map((row) => ({
      f0: String(row[0] ?? ''),
      f1: String(row[1] ?? ''),
      f2: String(row[2] ?? '---'),
      f3: String(row[3] ?? 'B-3'),
    })),
  };
}

export function decodeBoardFromFirestore(
  raw: unknown,
  fallback: BoardData
): Partial<BoardData> | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Partial<FirestoreBoardRecord> & Partial<BoardData>;
  const cols = Array.isArray(r.cols) ? r.cols : fallback.cols;
  const rows = Array.isArray(r.rows) ? r.rows : fallback.rows;

  let cells: CellTuple[][] | undefined;
  if (Array.isArray(r.cellRows)) {
    cells = r.cellRows.map((rowObj) => {
      const items = Array.isArray(rowObj?.items) ? rowObj.items : [];
      return items.map((item) => [
        String(item?.name ?? 'Vazio'),
        String(item?.code ?? '---'),
        String(item?.tray ?? 'B-3'),
      ]);
    });
  } else if (Array.isArray(r.cells)) {
    cells = r.cells;
  }

  let info: [string, string, string, string][] | undefined;
  if (Array.isArray(r.infoRows)) {
    info = r.infoRows.map((rowObj) => [
      String(rowObj?.f0 ?? ''),
      String(rowObj?.f1 ?? ''),
      String(rowObj?.f2 ?? '---'),
      String(rowObj?.f3 ?? 'B-3'),
    ]);
  } else if (Array.isArray(r.info)) {
    info = r.info;
  }

  return {
    title: typeof r.title === 'string' ? r.title : fallback.title,
    badge: typeof r.badge === 'string' ? r.badge : fallback.badge,
    theme: typeof r.theme === 'string' ? r.theme : fallback.theme,
    cols,
    rows,
    cells,
    info,
  };
}

function buildPayload(
  state: StoreState,
  storeId: string,
  ownerId: string,
  forceStripAllMedia: boolean
): FirestoreStorePayload {
  let mediaClipped = false;
  const boards = {} as Record<BoardKey, FirestoreBoardRecord>;
  const photos = {} as Record<BoardKey, PhotoState>;
  const boardFrames = {} as Record<BoardKey, BoardExtraFrame[]>;
  const boardLayout = {} as Record<BoardKey, BoardSectionVisibility>;

  for (const key of BOARD_KEYS) {
    boards[key] = encodeBoardForFirestore(state.boards[key]);
    const p = state.photos[key];
    const pCompact = compactImageSrc(p?.src, forceStripAllMedia);
    if (pCompact.clipped) mediaClipped = true;
    photos[key] = {
      src: pCompact.src,
      x: Number(p?.x) || 0,
      y: Number(p?.y) || 0,
      zoom: Number(p?.zoom) || 1,
      stretchX: Number(p?.stretchX) || 1,
      stretchY: Number(p?.stretchY) || 1,
      rot90: Number(p?.rot90) || 0,
      tilt: Number(p?.tilt) || 0,
      fit: p?.fit === 'contain' || p?.fit === 'fill' ? p.fit : 'cover',
      locked: Boolean(p?.locked),
    };

    const rawFrames = state.boardFrames?.[key] || [];
    boardFrames[key] = rawFrames.slice(0, 4).map((frame) => {
      const fCompact = compactImageSrc(frame.photo?.src, forceStripAllMedia);
      if (fCompact.clipped) mediaClipped = true;
      return {
        id: String(frame.id),
        title: String(frame.title || ''),
        subtitle: String(frame.subtitle || ''),
        photo: {
          src: fCompact.src,
          x: Number(frame.photo?.x) || 0,
          y: Number(frame.photo?.y) || 0,
          zoom: Number(frame.photo?.zoom) || 1,
          stretchX: Number(frame.photo?.stretchX) || 1,
          stretchY: Number(frame.photo?.stretchY) || 1,
          rot90: Number(frame.photo?.rot90) || 0,
          tilt: Number(frame.photo?.tilt) || 0,
          fit:
            frame.photo?.fit === 'contain' || frame.photo?.fit === 'fill'
              ? frame.photo.fit
              : 'cover',
          locked: Boolean(frame.photo?.locked),
        },
      };
    });

    const vis = state.boardLayout?.[key];
    boardLayout[key] = {
      showPhoto: vis?.showPhoto !== false,
      showSummary: vis?.showSummary !== false,
      showGrid: vis?.showGrid !== false,
    };
  }

  const cutSheets = (state.cutSheets || []).slice(0, 200).map((cs) => {
    const cCompact = compactImageSrc(cs.photoSrc, forceStripAllMedia, 40_000);
    if (cCompact.clipped) mediaClipped = true;
    return {
      ...cs,
      photoSrc: cCompact.src,
    };
  });

  const bookExtras: BookExtraPhoto[] = [];
  for (const extra of (state.bookExtras || []).slice(0, 80)) {
    const eCompact = compactImageSrc(extra?.src, forceStripAllMedia);
    if (eCompact.clipped || !eCompact.src) {
      mediaClipped = true;
      continue;
    }
    bookExtras.push({
      id: String(extra.id || `extra_${bookExtras.length}`),
      src: eCompact.src,
      title: String(extra.title || 'Registro Fotográfico').slice(0, 140),
      category:
        extra.category === 'Antes' ||
        extra.category === 'Depois' ||
        extra.category === 'Equipe' ||
        extra.category === 'Destaque'
          ? extra.category
          : 'Destaque',
      caption: String(extra.caption || '').slice(0, 400),
      createdAt: String(extra.createdAt || '').slice(0, 40),
      ...(extra.x !== undefined ? { x: Number(extra.x) || 0 } : {}),
      ...(extra.y !== undefined ? { y: Number(extra.y) || 0 } : {}),
      ...(extra.zoom !== undefined ? { zoom: Number(extra.zoom) || 1 } : {}),
      ...(extra.stretchX !== undefined ? { stretchX: Number(extra.stretchX) || 1 } : {}),
      ...(extra.stretchY !== undefined ? { stretchY: Number(extra.stretchY) || 1 } : {}),
      ...(extra.rot90 !== undefined ? { rot90: Number(extra.rot90) || 0 } : {}),
      ...(extra.tilt !== undefined ? { tilt: Number(extra.tilt) || 0 } : {}),
      ...(extra.fit ? { fit: extra.fit } : {}),
    });
  }

  const cleanBookNotes: Partial<Record<BoardKey, string>> = {};
  for (const key of BOARD_KEYS) {
    const note = state.bookNotes?.[key];
    if (typeof note === 'string') {
      cleanBookNotes[key] = note;
    }
  }

  const cleanOsChecks: Record<string, boolean> = {};
  if (state.osChecks && typeof state.osChecks === 'object') {
    for (const [k, v] of Object.entries(state.osChecks)) {
      if (typeof v === 'boolean') {
        cleanOsChecks[k] = v;
      }
    }
  }

  const allowedOsSources = new Set(['pa', 'pb', 'bov', 'sui', 'ave', 'atm']);
  const safeOsSource = (
    allowedOsSources.has(String(state.osSource || 'pb')) ? state.osSource || 'pb' : 'pb'
  ) as NonNullable<StoreState['osSource']>;

  const payload: FirestoreStorePayload = {
    ownerId,
    storeId,
    bovSyncWithPb: state.bovSyncWithPb !== false,
    summarySyncWithBoard: state.summarySyncWithBoard !== false,
    osSource: safeOsSource,
    boards,
    photos,
    boardFrames,
    boardLayout,
    osMeta: {
      num: String(state.osMeta?.num || ''),
      date: String(state.osMeta?.date || ''),
      ...(state.osMeta?.beefDate ? { beefDate: String(state.osMeta.beefDate).slice(0, 40) } : {}),
      shift: String(state.osMeta?.shift || ''),
      ...(state.osMeta?.startTime ? { startTime: String(state.osMeta.startTime).slice(0, 20) } : {}),
      ...(state.osMeta?.endTime ? { endTime: String(state.osMeta.endTime).slice(0, 20) } : {}),
      gerente: String(state.osMeta?.gerente || ''),
      gerenteNivel: state.osMeta?.gerenteNivel === 'G2' ? 'G2' : 'G1',
      pereciveis: String(state.osMeta?.pereciveis || ''),
      encarregado: String(state.osMeta?.encarregado || ''),
      acougueiro: String(state.osMeta?.acougueiro || ''),
      obs: String(state.osMeta?.obs || ''),
    },
    osTasks: (state.osTasks || []).slice(0, 500).map((t) => ({
      ...(t.id ? { id: String(t.id) } : {}),
      zone: String(t.zone || ''),
      code: String(t.code || ''),
      name: String(t.name || ''),
      tray: String(t.tray || ''),
      fronts: Number(t.fronts) || 0,
      meta: String(t.meta || ''),
      ...(t.beefDate ? { beefDate: String(t.beefDate).slice(0, 40) } : {}),
      ...(t.producedQty ? { producedQty: String(t.producedQty).slice(0, 80) } : {}),
      resp: String(t.resp || ''),
      status: t.status,
      ...(t.manual ? { manual: true } : {}),
    })),
    osChecks: cleanOsChecks,
    bookTitle: String(state.bookTitle || '').slice(0, 200),
    bookNotes: cleanBookNotes,
    bookExtras,
    cutSheets,
    islands: sanitizeIslandsForFirestore(state.islands),
    butcherCounter: sanitizeButcherCounterForFirestore(state.butcherCounter),
    mediaClipped,
  };

  if (state.doorLabels) {
    const cleanDoor = normalizeDoorLabelsConfig(
      state.doorLabels,
      state.osSource === 'atm' ? 'pb' : state.osSource || 'pb'
    );
    const logoCompact = compactImageSrc(cleanDoor.customLogoSrc, forceStripAllMedia);
    if (logoCompact.clipped) {
      payload.mediaClipped = true;
    }
    payload.doorLabels = {
      ...cleanDoor,
      customLogoSrc: logoCompact.src,
    };
  }

  if (state.completion) {
    payload.completion = {
      completed: Boolean(state.completion.completed),
      completedAt: String(state.completion.completedAt || ''),
      completedBy: String(state.completion.completedBy || ''),
      notes: String(state.completion.notes || ''),
    };
  }

  return stripUndefinedDeep(payload);
}

export function encodeStoreForFirestore(
  state: StoreState,
  storeId: string,
  ownerId: string,
  maxBytes = MAX_FIRESTORE_DOC_BYTES
): FirestoreStorePayload {
  const firstPass = buildPayload(state, storeId, ownerId, false);
  if (utf8ByteLength(firstPass) <= maxBytes) {
    return firstPass;
  }
  return buildPayload(state, storeId, ownerId, true);
}

export function decodeStoreFromFirestore(
  rawDoc: unknown,
  storeId: string,
  localLiveState?: StoreState | null
): StoreState {
  if (!rawDoc || typeof rawDoc !== 'object') {
    return localLiveState ? normalizeStoreState(localLiveState, storeId) : normalizeStoreState(null, storeId);
  }
  const d = rawDoc as Record<string, unknown>;
  const rawBoards = (d.boards && typeof d.boards === 'object' ? d.boards : {}) as Record<
    string,
    unknown
  >;
  const decodedBoards: Partial<Record<BoardKey, Partial<BoardData>>> = {};
  for (const key of BOARD_KEYS) {
    const decoded = decodeBoardFromFirestore(rawBoards[key], DEF_BOARDS[key]);
    if (decoded) {
      decodedBoards[key] = decoded;
    }
  }

  const normalized = normalizeStoreState(
    {
      ...d,
      boards: decodedBoards,
    },
    storeId
  );

  if (localLiveState && d.mediaClipped === true) {
    return mergeCompletedSnapshotMedia(normalized, localLiveState);
  }
  return normalized;
}

export function reconcileStoreCompletion(
  state: StoreState,
  storeId: string,
  completedRecords: CompletedStoreRecord[]
): StoreState {
  const matchingRecord = completedRecords.find((r) => r.storeId === storeId);
  if (state.completion?.completed && !matchingRecord) {
    return {
      ...state,
      completion: {
        ...state.completion,
        completed: false,
      },
    };
  }
  if (!state.completion && matchingRecord) {
    return {
      ...state,
      completion: {
        completed: true,
        completedAt: matchingRecord.completedAt,
        completedBy: matchingRecord.completedBy,
        notes: matchingRecord.notes,
      },
    };
  }
  return state;
}
