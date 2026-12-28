import {
  BoardData,
  BoardKey,
  BoardSectionVisibility,
  ButcherCounterData,
  CutSheetItem,
  DoorLabelsConfig,
  IslandUnit,
  OSTask,
  StoreState,
} from '../types';
import { cloneBoard } from './boardEditor';
import { cloneButcherCounter } from './butcherCounter';
import { cloneIslands } from './islands';

const BOARD_KEYS: BoardKey[] = ['pa', 'pb', 'bov', 'sui', 'ave'];

export const DEFAULT_UNDO_HISTORY_LIMIT = 30;

export interface WorkspaceUndoSnapshot {
  label: string;
  timestamp: number;
  boards: Record<BoardKey, BoardData>;
  boardLayout?: Record<BoardKey, BoardSectionVisibility>;
  osTasks: OSTask[];
  osSource: BoardKey | 'atm';
  osChecks: Record<string, boolean>;
  summarySyncWithBoard: boolean;
  bovSyncWithPb: boolean;
  bookTitle?: string;
  bookNotes: Partial<Record<BoardKey, string>>;
  cutSheets?: CutSheetItem[];
  islands?: IslandUnit[];
  butcherCounter?: ButcherCounterData;
  doorLabels?: DoorLabelsConfig;
}

export interface HistoryStack<T> {
  past: T[];
  future: T[];
  maxSize: number;
}

export function createEmptyHistory<T>(maxSize = DEFAULT_UNDO_HISTORY_LIMIT): HistoryStack<T> {
  return {
    past: [],
    future: [],
    maxSize: Math.max(1, Math.floor(maxSize) || DEFAULT_UNDO_HISTORY_LIMIT),
  };
}

export function pushHistoryEntry<T>(stack: HistoryStack<T>, entry: T): HistoryStack<T> {
  const nextPast = [...stack.past, entry];
  const trimmedPast =
    nextPast.length > stack.maxSize
      ? nextPast.slice(nextPast.length - stack.maxSize)
      : nextPast;
  return {
    past: trimmedPast,
    future: [],
    maxSize: stack.maxSize,
  };
}

export function stepHistoryUndo<T>(
  stack: HistoryStack<T>,
  current: T
): { stack: HistoryStack<T>; value: T | null } {
  if (stack.past.length === 0) {
    return { stack, value: null };
  }
  const value = stack.past[stack.past.length - 1];
  const nextPast = stack.past.slice(0, -1);
  const nextFuture = [...stack.future, current];
  const trimmedFuture =
    nextFuture.length > stack.maxSize
      ? nextFuture.slice(nextFuture.length - stack.maxSize)
      : nextFuture;
  return {
    stack: {
      past: nextPast,
      future: trimmedFuture,
      maxSize: stack.maxSize,
    },
    value,
  };
}

export function stepHistoryRedo<T>(
  stack: HistoryStack<T>,
  current: T
): { stack: HistoryStack<T>; value: T | null } {
  if (stack.future.length === 0) {
    return { stack, value: null };
  }
  const value = stack.future[stack.future.length - 1];
  const nextFuture = stack.future.slice(0, -1);
  const nextPast = [...stack.past, current];
  const trimmedPast =
    nextPast.length > stack.maxSize
      ? nextPast.slice(nextPast.length - stack.maxSize)
      : nextPast;
  return {
    stack: {
      past: trimmedPast,
      future: nextFuture,
      maxSize: stack.maxSize,
    },
    value,
  };
}

function cloneCutSheetsWithoutHeavyMedia(sheets?: CutSheetItem[]): CutSheetItem[] | undefined {
  if (!Array.isArray(sheets)) return undefined;
  return sheets.map((s) => ({
    ...s,
    photoSrc: null,
  }));
}

function cloneDoorLabelsLight(cfg?: DoorLabelsConfig): DoorLabelsConfig | undefined {
  if (!cfg) return undefined;
  return {
    ...cfg,
    customLogoSrc: null,
  };
}

export function captureUndoSnapshot(
  state: StoreState,
  label: string,
  timestamp: number = Date.now()
): WorkspaceUndoSnapshot {
  const boards = {} as Record<BoardKey, BoardData>;
  BOARD_KEYS.forEach((key) => {
    boards[key] = cloneBoard(state.boards[key]);
  });

  const boardLayout = state.boardLayout
    ? (Object.fromEntries(
        BOARD_KEYS.map((key) => [key, { ...state.boardLayout![key] }])
      ) as Record<BoardKey, BoardSectionVisibility>)
    : undefined;

  return {
    label: label.trim() || 'Alteração',
    timestamp,
    boards,
    ...(boardLayout ? { boardLayout } : {}),
    osTasks: (state.osTasks || []).map((t) => ({ ...t })),
    osSource: state.osSource || 'pb',
    osChecks: { ...(state.osChecks || {}) },
    summarySyncWithBoard: state.summarySyncWithBoard !== false,
    bovSyncWithPb: state.bovSyncWithPb !== false,
    ...(state.bookTitle !== undefined ? { bookTitle: state.bookTitle } : {}),
    bookNotes: { ...(state.bookNotes || {}) },
    ...(state.cutSheets !== undefined
      ? { cutSheets: cloneCutSheetsWithoutHeavyMedia(state.cutSheets) }
      : {}),
    ...(state.islands !== undefined ? { islands: cloneIslands(state.islands) } : {}),
    ...(state.butcherCounter !== undefined
      ? { butcherCounter: cloneButcherCounter(state.butcherCounter) }
      : {}),
    ...(state.doorLabels !== undefined
      ? { doorLabels: cloneDoorLabelsLight(state.doorLabels) }
      : {}),
  };
}

/**
 * Restores a compact snapshot onto the live StoreState while preserving
 * heavy media assets (board photos, extra frames, cut sheet photos, custom logos).
 */
export function applyUndoSnapshot(
  current: StoreState,
  snapshot: WorkspaceUndoSnapshot
): StoreState {
  const boards = {} as Record<BoardKey, BoardData>;
  BOARD_KEYS.forEach((key) => {
    boards[key] = cloneBoard(snapshot.boards[key]);
  });

  let restoredCutSheets = current.cutSheets;
  if (snapshot.cutSheets !== undefined) {
    const existingPhotos = new Map<string, string | null>();
    (current.cutSheets || []).forEach((item) => {
      if (item.photoSrc) existingPhotos.set(item.id, item.photoSrc);
    });
    restoredCutSheets = snapshot.cutSheets.map((item) => ({
      ...item,
      photoSrc: existingPhotos.get(item.id) ?? null,
    }));
  }

  const restoredDoorLabels =
    snapshot.doorLabels !== undefined
      ? {
          ...snapshot.doorLabels,
          customLogoSrc: current.doorLabels?.customLogoSrc ?? null,
        }
      : current.doorLabels;

  return {
    ...current,
    boards,
    ...(snapshot.boardLayout ? { boardLayout: snapshot.boardLayout } : {}),
    osTasks: snapshot.osTasks.map((t) => ({ ...t })),
    osSource: snapshot.osSource,
    osChecks: { ...snapshot.osChecks },
    summarySyncWithBoard: snapshot.summarySyncWithBoard,
    bovSyncWithPb: snapshot.bovSyncWithPb,
    ...(snapshot.bookTitle !== undefined ? { bookTitle: snapshot.bookTitle } : {}),
    bookNotes: { ...snapshot.bookNotes },
    ...(restoredCutSheets !== undefined ? { cutSheets: restoredCutSheets } : {}),
    ...(snapshot.islands !== undefined ? { islands: cloneIslands(snapshot.islands) } : {}),
    ...(snapshot.butcherCounter !== undefined
      ? { butcherCounter: cloneButcherCounter(snapshot.butcherCounter) }
      : {}),
    ...(restoredDoorLabels !== undefined ? { doorLabels: restoredDoorLabels } : {}),
  };
}
