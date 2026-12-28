import { BoardData, BoardKey, CatalogItem, CellTuple } from '../types';

export interface ShelfOccupancy {
  name: string;
  label: string;
  occupied: number;
  total: number;
  percent: number;
}

export interface BoardOccupancySummary {
  occupied: number;
  total: number;
  empty: number;
  percent: number;
  uncodedPositions: number;
  uncodedUniqueProducts: number;
  byShelf: ShelfOccupancy[];
}

export interface BoardBreakdownItem {
  key: BoardKey;
  title: string;
  shortLabel: string;
  occupied: number;
  total: number;
  percent: number;
  uncodedPositions: number;
}

export interface StudioSummary {
  totalCatalogItems: number;
  uncodedCatalogCount: number;
  catalogByProtein: {
    Bovinos: number;
    Suínos: number;
    Aves: number;
    Diversos: number;
  };
  activeBoardKey: BoardKey;
  activeBoard: BoardOccupancySummary;
  allBoards: {
    occupied: number;
    total: number;
    empty: number;
    percent: number;
    uncodedPositions: number;
  };
  perBoard: BoardBreakdownItem[];
}

const BOARD_SHORT_LABELS: Record<BoardKey, string> = {
  pa: 'Prancha A',
  pb: 'Prancha B',
  bov: 'Bifeira',
  sui: 'Suínos',
  ave: 'Aves',
};

export function isMissingOrPendingCode(code: string): boolean {
  const trimmed = (code || '').trim();
  if (!trimmed || trimmed === '---') return true;
  if (trimmed.includes('*')) return true;
  if (/^(EAN|CRIAR|SEM|S\/C|N\/A)$/i.test(trimmed)) return true;
  return false;
}

/**
 * Checks whether a board/OS product code actually requires regularization.
 * Exempts "EAN*" which represents industrialized barcode-on-package SKUs
 * (e.g. Pão de Alho, Queijo Coalho, Peixes em pacote).
 */
export function isPendingBoardCode(code: string): boolean {
  const trimmed = (code || '').trim().toUpperCase();
  if (trimmed === 'EAN*') return false;
  return isMissingOrPendingCode(code);
}

export function isCellOccupied(cell: CellTuple | undefined): boolean {
  if (!cell) return false;
  const name = (cell[0] || '').trim();
  return name.length > 0 && name !== 'Vazio' && name !== '---';
}

export function computeBoardOccupancy(board: BoardData): BoardOccupancySummary {
  const colsCount = board.cols.length;
  let occupied = 0;
  let total = 0;
  let uncodedPositions = 0;
  const uncodedNames = new Set<string>();

  const byShelf: ShelfOccupancy[] = board.rows.map((row, rIdx) => {
    const rowCells = board.cells[rIdx] || [];
    const shelfTotal = Math.max(colsCount, rowCells.length);
    let shelfOccupied = 0;

    for (let cIdx = 0; cIdx < shelfTotal; cIdx += 1) {
      const cell = rowCells[cIdx];
      if (isCellOccupied(cell)) {
        shelfOccupied += 1;
        if (isMissingOrPendingCode(cell[1])) {
          uncodedPositions += 1;
          uncodedNames.add((cell[0] || '').trim());
        }
      }
    }

    occupied += shelfOccupied;
    total += shelfTotal;

    return {
      name: row.n,
      label: row.s,
      occupied: shelfOccupied,
      total: shelfTotal,
      percent: shelfTotal > 0 ? Math.round((shelfOccupied / shelfTotal) * 100) : 0,
    };
  });

  const empty = Math.max(0, total - occupied);
  const percent = total > 0 ? Math.round((occupied / total) * 100) : 0;

  return {
    occupied,
    total,
    empty,
    percent,
    uncodedPositions,
    uncodedUniqueProducts: uncodedNames.size,
    byShelf,
  };
}

export function computeStudioSummary(
  catalog: CatalogItem[],
  boards: Record<BoardKey, BoardData>,
  activeBoardKey: BoardKey
): StudioSummary {
  const catalogByProtein = {
    Bovinos: 0,
    Suínos: 0,
    Aves: 0,
    Diversos: 0,
  };

  let uncodedCatalogCount = 0;
  for (const item of catalog) {
    if (isMissingOrPendingCode(item.c)) {
      uncodedCatalogCount += 1;
    }
    if (item.p === 'Bovinos') catalogByProtein.Bovinos += 1;
    else if (item.p === 'Suínos') catalogByProtein.Suínos += 1;
    else if (item.p === 'Aves') catalogByProtein.Aves += 1;
    else catalogByProtein.Diversos += 1;
  }

  const boardKeys: BoardKey[] = ['pa', 'pb', 'bov', 'sui', 'ave'];
  let allOccupied = 0;
  let allTotal = 0;
  let allUncoded = 0;
  let activeBoard = computeBoardOccupancy(boards[activeBoardKey]);

  const perBoard: BoardBreakdownItem[] = boardKeys.map((key) => {
    const b = boards[key];
    const occ = key === activeBoardKey ? activeBoard : computeBoardOccupancy(b);
    if (key === activeBoardKey) {
      activeBoard = occ;
    }
    allOccupied += occ.occupied;
    allTotal += occ.total;
    allUncoded += occ.uncodedPositions;
    return {
      key,
      title: b.title,
      shortLabel: key === 'bov' ? `Bifeira (${b.cols.length} Cols)` : BOARD_SHORT_LABELS[key],
      occupied: occ.occupied,
      total: occ.total,
      percent: occ.percent,
      uncodedPositions: occ.uncodedPositions,
    };
  });

  return {
    totalCatalogItems: catalog.length,
    uncodedCatalogCount,
    catalogByProtein,
    activeBoardKey,
    activeBoard,
    allBoards: {
      occupied: allOccupied,
      total: allTotal,
      empty: Math.max(0, allTotal - allOccupied),
      percent: allTotal > 0 ? Math.round((allOccupied / allTotal) * 100) : 0,
      uncodedPositions: allUncoded,
    },
    perBoard,
  };
}
