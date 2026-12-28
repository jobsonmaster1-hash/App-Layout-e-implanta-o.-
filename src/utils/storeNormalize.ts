import {
  createDefaultBoardFrames,
  createDefaultBoardFramesForKey,
  createDefaultBoardLayouts,
  createDefaultPhotos,
  createDefaultStoreState,
  DEF_BOARDS,
  DEFAULT_BOARD_SECTION_VISIBILITY,
} from '../data/adonaiData';
import {
  BoardData,
  BoardExtraFrame,
  BoardKey,
  BoardSectionVisibility,
  CatalogItem,
  OSMeta,
  PhotoState,
  StoreState,
} from '../types';
import { normalizeButcherCounter } from './butcherCounter';
import { syncBifeiraFromPranchaB } from './boardEditor';
import { buildSyncedSummaryInfo } from './boardSummarySync';
import { normalizeCutSheets } from './cutSheets';
import { normalizeDoorLabelsConfig } from './doorLabels';
import { normalizeIslands } from './islands';
import { buildGeneratedOSTasks } from './osAlignment';

const BOARD_KEYS: BoardKey[] = ['pa', 'pb', 'bov', 'sui', 'ave'];

function normalizeBoardInfo(
  rawInfo: unknown,
  fallback: [string, string, string, string][]
): [string, string, string, string][] {
  if (!Array.isArray(rawInfo)) {
    return fallback.map((row) => [...row] as [string, string, string, string]);
  }
  return rawInfo
    .filter((row) => Array.isArray(row))
    .map((row) => [
      String(row[0] ?? ''),
      String(row[1] ?? ''),
      String(row[2] ?? '---'),
      String(row[3] ?? 'B-3'),
    ]);
}

function normalizeBoardLayout(
  candidate: Partial<BoardSectionVisibility> | undefined
): BoardSectionVisibility {
  if (!candidate || typeof candidate !== 'object') {
    return { ...DEFAULT_BOARD_SECTION_VISIBILITY };
  }
  const showPhoto = candidate.showPhoto !== false;
  const showSummary = candidate.showSummary !== false;
  const showGrid = candidate.showGrid !== false;
  if (!showPhoto && !showSummary && !showGrid) {
    return { ...DEFAULT_BOARD_SECTION_VISIBILITY };
  }
  return { showPhoto, showSummary, showGrid };
}

function normalizeBoard(candidate: Partial<BoardData> | undefined, fallback: BoardData): BoardData {
  if (!candidate || !Array.isArray(candidate.cols) || !Array.isArray(candidate.rows) || !Array.isArray(candidate.cells)) {
    return JSON.parse(JSON.stringify(fallback)) as BoardData;
  }
  const colsCount = candidate.cols.length;
  const rows = candidate.rows;
  const cells = rows.map((_, ri) => {
    const row = Array.isArray(candidate.cells?.[ri]) ? candidate.cells[ri] : [];
    return Array.from({ length: colsCount }, (__, ci) => {
      const cell = row[ci];
      if (Array.isArray(cell) && cell.length >= 3) {
        return [String(cell[0] ?? 'Vazio'), String(cell[1] ?? '---'), String(cell[2] ?? 'B-3')] as [
          string,
          string,
          string,
        ];
      }
      return ['Vazio', '---', 'B-3'] as [string, string, string];
    });
  });

  return {
    title: typeof candidate.title === 'string' && candidate.title ? candidate.title : fallback.title,
    badge: typeof candidate.badge === 'string' && candidate.badge ? candidate.badge : fallback.badge,
    theme: typeof candidate.theme === 'string' && candidate.theme ? candidate.theme : fallback.theme,
    cols: candidate.cols,
    rows,
    cells,
    info: normalizeBoardInfo(candidate.info, fallback.info),
  };
}

function normalizePhoto(candidate: Partial<PhotoState> | undefined, fallback: PhotoState): PhotoState {
  if (!candidate || typeof candidate !== 'object') {
    return { ...fallback };
  }
  return {
    src: typeof candidate.src === 'string' ? candidate.src : null,
    x: Number.isFinite(Number(candidate.x)) ? Number(candidate.x) : 0,
    y: Number.isFinite(Number(candidate.y)) ? Number(candidate.y) : 0,
    zoom: Number.isFinite(Number(candidate.zoom)) ? Number(candidate.zoom) : 1,
    stretchX: Number.isFinite(Number(candidate.stretchX)) ? Number(candidate.stretchX) : 1,
    stretchY: Number.isFinite(Number(candidate.stretchY)) ? Number(candidate.stretchY) : 1,
    rot90: Number.isFinite(Number(candidate.rot90)) ? Number(candidate.rot90) : 0,
    tilt: Number.isFinite(Number(candidate.tilt)) ? Number(candidate.tilt) : 0,
    fit: candidate.fit === 'contain' || candidate.fit === 'fill' ? candidate.fit : 'cover',
    locked: Boolean(candidate.locked),
  };
}

export function normalizeStoreState(raw: unknown, storeId: string): StoreState {
  const def = createDefaultStoreState(storeId);
  if (!raw || typeof raw !== 'object') {
    def.osSource = 'pb';
    def.osChecks = {};
    def.osTasks = buildGeneratedOSTasks(def, 'pb');
    def.cutSheets = normalizeCutSheets(undefined);
    def.islands = normalizeIslands(undefined);
    def.butcherCounter = normalizeButcherCounter(undefined);
    return def;
  }

  const parsed = raw as Partial<StoreState>;
  const defaultPhotos = createDefaultPhotos();
  const defaultFrames = createDefaultBoardFrames();
  const defaultLayouts = createDefaultBoardLayouts();

  const boards = {} as Record<BoardKey, BoardData>;
  const photos = {} as Record<BoardKey, PhotoState>;
  const boardFrames = {} as Record<BoardKey, BoardExtraFrame[]>;
  const boardLayout = {} as Record<BoardKey, BoardSectionVisibility>;
  for (const key of BOARD_KEYS) {
    boards[key] = normalizeBoard(parsed.boards?.[key], DEF_BOARDS[key]);
    photos[key] = normalizePhoto(parsed.photos?.[key], defaultPhotos[key]);
    boardLayout[key] = parsed.boardLayout?.[key]
      ? normalizeBoardLayout(parsed.boardLayout[key])
      : { ...defaultLayouts[key] };
    const fallbackList = defaultFrames[key] || createDefaultBoardFramesForKey(key);
    const rawList = parsed.boardFrames?.[key];
    if (Array.isArray(rawList)) {
      boardFrames[key] = (rawList as unknown[])
        .filter((cand): cand is Partial<BoardExtraFrame> => Boolean(cand) && typeof cand === 'object')
        .slice(0, 4)
        .map((cand, idx) => ({
          id: typeof cand.id === 'string' && cand.id ? cand.id : `q${idx + 1}`,
          title:
            typeof cand.title === 'string'
              ? cand.title
              : `Quadro Complementar ${idx + 1}`,
          subtitle: typeof cand.subtitle === 'string' ? cand.subtitle : '',
          photo: normalizePhoto(cand.photo, defaultPhotos[key]),
        }));
    } else {
      boardFrames[key] = fallbackList;
    }
  }

  const rawOsMeta: Partial<OSMeta> =
    parsed.osMeta && typeof parsed.osMeta === 'object' ? (parsed.osMeta as Partial<OSMeta>) : {};
  const osMeta: OSMeta = {
    ...def.osMeta,
    ...rawOsMeta,
    gerenteNivel: rawOsMeta.gerenteNivel === 'G2' ? 'G2' : 'G1',
  };

  const osSource = parsed.osSource || 'pb';
  const osChecks =
    parsed.osChecks && typeof parsed.osChecks === 'object' ? { ...parsed.osChecks } : {};

  const bookTitle = typeof parsed.bookTitle === 'string' ? parsed.bookTitle : undefined;
  const bookNotes: Partial<Record<BoardKey, string>> = {};
  if (parsed.bookNotes && typeof parsed.bookNotes === 'object') {
    for (const key of BOARD_KEYS) {
      const note = parsed.bookNotes[key];
      if (typeof note === 'string') {
        bookNotes[key] = note;
      }
    }
  }

  const bookExtras = Array.isArray(parsed.bookExtras)
    ? parsed.bookExtras
        .filter(
          (item) =>
            Boolean(item) &&
            typeof item === 'object' &&
            typeof item.src === 'string' &&
            item.src.length > 0
        )
        .map((item, idx) => ({
          id: typeof item.id === 'string' && item.id ? item.id : `extra_${idx}`,
          src: String(item.src),
          title: typeof item.title === 'string' ? item.title : 'Registro Fotográfico',
          category:
            item.category === 'Antes' ||
            item.category === 'Depois' ||
            item.category === 'Equipe' ||
            item.category === 'Destaque'
              ? item.category
              : ('Destaque' as const),
          caption: typeof item.caption === 'string' ? item.caption : '',
          createdAt: typeof item.createdAt === 'string' ? item.createdAt : '',
          x: Number.isFinite(Number(item.x)) ? Number(item.x) : 0,
          y: Number.isFinite(Number(item.y)) ? Number(item.y) : 0,
          zoom: Number.isFinite(Number(item.zoom)) ? Number(item.zoom) : 1,
          stretchX: Number.isFinite(Number(item.stretchX)) ? Number(item.stretchX) : 1,
          stretchY: Number.isFinite(Number(item.stretchY)) ? Number(item.stretchY) : 1,
          rot90: Number.isFinite(Number(item.rot90)) ? Number(item.rot90) : 0,
          tilt: Number.isFinite(Number(item.tilt)) ? Number(item.tilt) : 0,
          fit:
            item.fit === 'contain' || item.fit === 'fill'
              ? item.fit
              : ('cover' as const),
        }))
    : [];

  const completion =
    parsed.completion && typeof parsed.completion === 'object'
      ? {
          completed: Boolean(parsed.completion.completed),
          completedAt:
            typeof parsed.completion.completedAt === 'string' ? parsed.completion.completedAt : '',
          completedBy:
            typeof parsed.completion.completedBy === 'string' ? parsed.completion.completedBy : '',
          notes: typeof parsed.completion.notes === 'string' ? parsed.completion.notes : '',
        }
      : undefined;

  const cutSheets = normalizeCutSheets(parsed.cutSheets);
  const islands = normalizeIslands(parsed.islands);
  const butcherCounter = normalizeButcherCounter(parsed.butcherCounter);
  const bovSyncWithPb = parsed.bovSyncWithPb !== false;
  const summarySyncWithBoard = parsed.summarySyncWithBoard !== false;
  const hasExplicitPbInfo =
    Array.isArray(parsed.boards?.pb?.info) && parsed.boards.pb.info.length > 0;
  const hasExplicitBovInfo =
    Array.isArray(parsed.boards?.bov?.info) && parsed.boards.bov.info.length > 0;
  if (parsed.summarySyncWithBoard === true || (!hasExplicitPbInfo && summarySyncWithBoard)) {
    boards.pb = {
      ...boards.pb,
      info: buildSyncedSummaryInfo(boards.pb),
    };
  }
  if (bovSyncWithPb) {
    boards.bov = syncBifeiraFromPranchaB(boards.pb);
  } else if (
    parsed.summarySyncWithBoard === true ||
    (!hasExplicitBovInfo && summarySyncWithBoard)
  ) {
    boards.bov = {
      ...boards.bov,
      info: buildSyncedSummaryInfo(boards.bov),
    };
  }

  const resolvedOsSource =
    osSource === 'bov' && bovSyncWithPb ? 'pb' : osSource;

  const rawOsTasks = Array.isArray(parsed.osTasks)
    ? parsed.osTasks
        .filter((t): t is NonNullable<typeof t> => Boolean(t) && typeof t === 'object')
        .map((t, idx) => ({
          ...t,
          ...(typeof t.id === 'string' && t.id
            ? { id: t.id }
            : t.manual
            ? { id: `man_${idx}_${String(t.code || '').trim()}` }
            : {}),
        }))
    : [];

  const normalizedDoorLabels = parsed.doorLabels
    ? normalizeDoorLabelsConfig(
        parsed.doorLabels,
        resolvedOsSource === 'atm' ? 'pb' : resolvedOsSource
      )
    : undefined;

  const normalized: StoreState = {
    boards,
    bovSyncWithPb,
    summarySyncWithBoard,
    photos,
    boardFrames,
    boardLayout,
    osMeta,
    osTasks: rawOsTasks,
    osSource: resolvedOsSource,
    osChecks,
    ...(normalizedDoorLabels !== undefined ? { doorLabels: normalizedDoorLabels } : {}),
    ...(bookTitle !== undefined ? { bookTitle } : {}),
    bookNotes,
    bookExtras,
    cutSheets,
    islands,
    butcherCounter,
    ...(completion !== undefined ? { completion } : {}),
  };

  if (
    !normalized.osTasks.length ||
    resolvedOsSource === 'pb' ||
    resolvedOsSource === 'bov' ||
    resolvedOsSource === 'pa' ||
    resolvedOsSource === 'sui' ||
    resolvedOsSource === 'ave' ||
    resolvedOsSource === 'atm'
  ) {
    normalized.osTasks = buildGeneratedOSTasks(normalized, resolvedOsSource, true);
  }

  return normalized;
}

export function safeParseCustomCatalog(raw: string | null): CatalogItem[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (x): x is CatalogItem =>
        Boolean(x) &&
        typeof x === 'object' &&
        typeof x.n === 'string' &&
        typeof x.c === 'string' &&
        typeof x.t === 'string' &&
        typeof x.p === 'string'
    );
  } catch {
    return [];
  }
}
