import { BoardData, BoardKey, CellTuple, ColDef, RowDef } from '../types';

export const MIN_BOARD_COLS = 2;
export const MIN_BOARD_ROWS = 2;
export const MIN_BATCH_COUNT = 1;
export const MAX_BATCH_COUNT = 10;

export function clampBatchCount(count: number): number {
  const n = Math.floor(Number(count) || 1);
  return Math.max(MIN_BATCH_COUNT, Math.min(MAX_BATCH_COUNT, n));
}

export function getDefaultTrayForBoard(boardKey: BoardKey): string {
  if (boardKey === 'pa') return 'VÁC';
  return 'B-3';
}

export function createEmptyCell(boardKey: BoardKey): CellTuple {
  return ['Vazio', '---', getDefaultTrayForBoard(boardKey)];
}

export function cloneBoard(board: BoardData): BoardData {
  return {
    title: board.title,
    badge: board.badge,
    theme: board.theme,
    cols: board.cols.map((col) => ({ ...col })),
    rows: board.rows.map((row) => ({ ...row })),
    cells: board.cells.map((row) => row.map((cell) => [...cell] as CellTuple)),
    info: board.info.map((row) => [...row] as [string, string, string, string]),
  };
}

export function updateBoardCell(
  board: BoardData,
  rowIndex: number,
  colIndex: number,
  value: CellTuple
): BoardData {
  const next = cloneBoard(board);
  if (rowIndex < 0 || rowIndex >= next.cells.length) return next;
  if (colIndex < 0 || colIndex >= next.cols.length) return next;
  next.cells[rowIndex][colIndex] = [...value] as CellTuple;
  return next;
}

export function fillBoardColumn(
  board: BoardData,
  colIndex: number,
  value: CellTuple
): BoardData {
  const next = cloneBoard(board);
  if (colIndex < 0 || colIndex >= next.cols.length) return next;
  next.cells = next.cells.map((row) =>
    row.map((cell, ci) => (ci === colIndex ? ([...value] as CellTuple) : cell))
  );
  return next;
}

export function updateBoardCol(
  board: BoardData,
  colIndex: number,
  nextCol: ColDef
): BoardData {
  const next = cloneBoard(board);
  if (colIndex < 0 || colIndex >= next.cols.length) return next;
  next.cols[colIndex] = { ...nextCol };
  return next;
}

export function moveBoardColumn(
  board: BoardData,
  colIndex: number,
  dir: -1 | 1
): { board: BoardData; nextIndex: number; moved: boolean } {
  const target = colIndex + dir;
  if (colIndex < 0 || colIndex >= board.cols.length || target < 0 || target >= board.cols.length) {
    return { board, nextIndex: colIndex, moved: false };
  }
  const next = cloneBoard(board);
  [next.cols[colIndex], next.cols[target]] = [next.cols[target], next.cols[colIndex]];
  next.cells.forEach((row) => {
    [row[colIndex], row[target]] = [row[target], row[colIndex]];
  });
  return { board: next, nextIndex: target, moved: true };
}

export function duplicateBoardColumn(
  board: BoardData,
  colIndex: number,
  boardKey?: BoardKey
): BoardData {
  const next = cloneBoard(board);
  const safeIndex = Math.max(0, Math.min(next.cols.length - 1, colIndex));
  const srcCol = next.cols[safeIndex];
  next.cols.splice(safeIndex + 1, 0, {
    ...srcCol,
    s: `${srcCol.s}*`,
  });
  next.cells.forEach((row) => {
    const srcCell = row[safeIndex] || ['Vazio', '---', 'B-3'];
    row.splice(safeIndex + 1, 0, [...srcCell] as CellTuple);
  });
  return boardKey ? refreshBoardMeta(next, boardKey) : next;
}

export function deleteBoardColumnAt(
  board: BoardData,
  colIndex: number,
  boardKey?: BoardKey
): { board: BoardData; removed: boolean } {
  if (board.cols.length <= MIN_BOARD_COLS) {
    return { board, removed: false };
  }
  if (colIndex < 0 || colIndex >= board.cols.length) {
    return { board, removed: false };
  }
  const next = cloneBoard(board);
  next.cols.splice(colIndex, 1);
  next.cells.forEach((row) => {
    row.splice(colIndex, 1);
  });
  return {
    board: boardKey ? refreshBoardMeta(next, boardKey) : next,
    removed: true,
  };
}

export function updateBoardRow(
  board: BoardData,
  rowIndex: number,
  nextRow: RowDef
): BoardData {
  const next = cloneBoard(board);
  if (rowIndex < 0 || rowIndex >= next.rows.length) return next;
  next.rows[rowIndex] = { ...nextRow };
  return next;
}

export function syncBifeiraFromPranchaB(pbBoard: BoardData): BoardData {
  const cloned = cloneBoard(pbBoard);
  return {
    title: `Bifeira (${cloned.cols.length} Colunas • Sinc. Prancha B)`,
    badge: `🐂 Bifeira ${cloned.cols.length} Cols`,
    theme: 'theme-bov',
    cols: cloned.cols,
    rows: cloned.rows,
    cells: cloned.cells,
    info: cloned.info,
  };
}

export function syncPranchaBFromBifeira(bovBoard: BoardData, currentPb: BoardData): BoardData {
  const clonedBov = cloneBoard(bovBoard);
  return refreshBoardMeta(
    {
      title: currentPb.title,
      badge: `${clonedBov.cols.length} Frentes × ${clonedBov.rows.length} Níveis`,
      theme: currentPb.theme || 'theme-bov',
      cols: clonedBov.cols,
      rows: clonedBov.rows,
      cells: clonedBov.cells,
      info: clonedBov.info,
    },
    'pb'
  );
}

function nextUniqueColLabel(cols: ColDef[], basePrefix: string): string {
  const existing = new Set(cols.map((c) => (c.s || '').trim().toLowerCase()));
  if (basePrefix === 'Esq.' && !existing.has('esq.')) return 'Esq.';
  let idx = basePrefix === 'F' ? cols.length + 1 : 2;
  while (existing.has(`${basePrefix}${idx}`.toLowerCase())) {
    idx += 1;
  }
  return `${basePrefix}${idx}`;
}

function nextUniqueTopRowLabel(rows: RowDef[]): string {
  const existing = new Set(rows.map((r) => (r.n || '').trim().toLowerCase()));
  if (!existing.has('prat. sup.')) return 'PRAT. SUP.';
  let idx = 2;
  while (existing.has(`prat. sup. ${idx}`.toLowerCase())) {
    idx += 1;
  }
  return `PRAT. SUP. ${idx}`;
}

function refreshBoardMeta(board: BoardData, boardKey: BoardKey): BoardData {
  const colsCount = board.cols.length;
  const rowsCount = board.rows.length;
  const badge =
    boardKey === 'bov'
      ? `🐂 Bifeira ${colsCount} Cols`
      : `${colsCount} Frentes × ${rowsCount} Níveis`;

  let title = board.title;
  if (boardKey === 'pb' && colsCount !== 20 && /15\s*\+\s*5\s*ATM\s*=\s*20/i.test(title)) {
    title = `Prancha B • Cortes Bovinos (${colsCount} Frentes × ${rowsCount} Níveis)`;
  } else if (boardKey === 'pb' && /\(\d+\s*Frentes\s*×\s*\d+\s*Níveis\)/i.test(title)) {
    title = `Prancha B • Cortes Bovinos (${colsCount} Frentes × ${rowsCount} Níveis)`;
  } else if (boardKey === 'pa' && colsCount !== 14 && /Portas?\s*1\s*[–-]\s*14/i.test(title)) {
    title = `Prancha A • ${colsCount} Portas / Frentes (Peixes & Nobres)`;
  } else if (boardKey === 'pa' && /Prancha A • \d+ Portas \/ Frentes/i.test(title)) {
    title = `Prancha A • ${colsCount} Portas / Frentes (Peixes & Nobres)`;
  } else if (boardKey === 'bov' && /Bifeira\s*\(\d+\s*Colunas/i.test(title)) {
    title = `Bifeira (${colsCount} Colunas)`;
  }

  return { ...board, badge, title };
}

export function addBoardColumns(
  board: BoardData,
  boardKey: BoardKey,
  side: 'left' | 'right',
  count = 1
): BoardData {
  const qty = clampBatchCount(count);
  const next = cloneBoard(board);
  for (let i = 0; i < qty; i += 1) {
    if (side === 'left') {
      const refCol = next.cols[0];
      const newCol: ColDef = {
        l: refCol?.l ? `${refCol.l.split(' ')[0]}` : 'Nova Esq.',
        s: nextUniqueColLabel(next.cols, 'Esq.'),
        c: refCol?.c || '#0e223d',
        cm: refCol?.cm || (boardKey === 'pa' ? 50 : 15),
      };
      next.cols.unshift(newCol);
      next.cells.forEach((row) => row.unshift(createEmptyCell(boardKey)));
    } else {
      const refCol = next.cols[next.cols.length - 1];
      const newCol: ColDef = {
        l: 'Nova Dir.',
        s: nextUniqueColLabel(next.cols, 'F'),
        c: refCol?.c || '#111827',
        cm: refCol?.cm || (boardKey === 'pa' ? 50 : 15),
      };
      next.cols.push(newCol);
      next.cells.forEach((row) => row.push(createEmptyCell(boardKey)));
    }
  }
  return refreshBoardMeta(next, boardKey);
}

export function addBoardColumn(
  board: BoardData,
  boardKey: BoardKey,
  side: 'left' | 'right'
): BoardData {
  return addBoardColumns(board, boardKey, side, 1);
}

export function removeBoardColumns(
  board: BoardData,
  side: 'left' | 'right',
  count = 1,
  boardKey?: BoardKey
): { board: BoardData; removedCount: number } {
  const qty = clampBatchCount(count);
  const removable = Math.max(0, board.cols.length - MIN_BOARD_COLS);
  const toRemove = Math.min(qty, removable);
  if (toRemove <= 0) {
    return { board, removedCount: 0 };
  }
  const next = cloneBoard(board);
  for (let i = 0; i < toRemove; i += 1) {
    if (side === 'left') {
      next.cols.shift();
      next.cells.forEach((row) => row.shift());
    } else {
      next.cols.pop();
      next.cells.forEach((row) => row.pop());
    }
  }
  return {
    board: boardKey ? refreshBoardMeta(next, boardKey) : next,
    removedCount: toRemove,
  };
}

export function removeBoardColumn(
  board: BoardData,
  side: 'left' | 'right',
  boardKey?: BoardKey
): { board: BoardData; removed: boolean } {
  const res = removeBoardColumns(board, side, 1, boardKey);
  return { board: res.board, removed: res.removedCount > 0 };
}

export function insertBoardColumnsAt(
  board: BoardData,
  boardKey: BoardKey,
  colIndex: number,
  offset: 0 | 1,
  count = 1
): BoardData {
  const qty = clampBatchCount(count);
  const next = cloneBoard(board);
  const safeIndex = Math.max(0, Math.min(next.cols.length - 1, colIndex));
  const refCol = next.cols[safeIndex];
  const basePos = safeIndex + offset;
  for (let i = 0; i < qty; i += 1) {
    const newCol: ColDef = {
      l: refCol?.l || 'Nova',
      s: nextUniqueColLabel(next.cols, 'F'),
      c: refCol?.c || '#111827',
      cm: refCol?.cm || (boardKey === 'pa' ? 50 : 15),
    };
    const pos = basePos + i;
    next.cols.splice(pos, 0, newCol);
    next.cells.forEach((row) => row.splice(pos, 0, createEmptyCell(boardKey)));
  }
  return refreshBoardMeta(next, boardKey);
}

export function insertBoardColumnAt(
  board: BoardData,
  boardKey: BoardKey,
  colIndex: number,
  offset: 0 | 1
): BoardData {
  return insertBoardColumnsAt(board, boardKey, colIndex, offset, 1);
}

export function addBoardRows(
  board: BoardData,
  boardKey: BoardKey,
  position: 'top' | 'bottom',
  count = 1
): BoardData {
  const qty = clampBatchCount(count);
  const next = cloneBoard(board);
  for (let i = 0; i < qty; i += 1) {
    const newCells = next.cols.map(() => createEmptyCell(boardKey));
    if (position === 'top') {
      const newRow: RowDef = { n: nextUniqueTopRowLabel(next.rows), s: 'TOPO' };
      next.rows.unshift(newRow);
      next.cells.unshift(newCells);
    } else {
      const newRow: RowDef = { n: `PRAT. ${next.rows.length + 1}`, s: 'EXTRA' };
      next.rows.push(newRow);
      next.cells.push(newCells);
    }
  }
  return refreshBoardMeta(next, boardKey);
}

export function addBoardRow(
  board: BoardData,
  boardKey: BoardKey,
  position: 'top' | 'bottom'
): BoardData {
  return addBoardRows(board, boardKey, position, 1);
}

export function removeBoardRows(
  board: BoardData,
  position: 'top' | 'bottom',
  count = 1,
  boardKey?: BoardKey
): { board: BoardData; removedCount: number } {
  const qty = clampBatchCount(count);
  const removable = Math.max(0, board.rows.length - MIN_BOARD_ROWS);
  const toRemove = Math.min(qty, removable);
  if (toRemove <= 0) {
    return { board, removedCount: 0 };
  }
  const next = cloneBoard(board);
  for (let i = 0; i < toRemove; i += 1) {
    if (position === 'top') {
      next.rows.shift();
      next.cells.shift();
    } else {
      next.rows.pop();
      next.cells.pop();
    }
  }
  return {
    board: boardKey ? refreshBoardMeta(next, boardKey) : next,
    removedCount: toRemove,
  };
}

export function removeBoardRow(
  board: BoardData,
  position: 'top' | 'bottom',
  boardKey?: BoardKey
): { board: BoardData; removed: boolean } {
  const res = removeBoardRows(board, position, 1, boardKey);
  return { board: res.board, removed: res.removedCount > 0 };
}

export function insertBoardRowsAt(
  board: BoardData,
  boardKey: BoardKey,
  rowIndex: number,
  offset: 0 | 1,
  count = 1
): BoardData {
  const qty = clampBatchCount(count);
  const next = cloneBoard(board);
  const safeIndex = Math.max(0, Math.min(next.rows.length - 1, rowIndex));
  const basePos = safeIndex + offset;
  for (let i = 0; i < qty; i += 1) {
    const newRow: RowDef = { n: `PRAT. ${next.rows.length + 1}`, s: 'EXTRA' };
    next.rows.splice(basePos + i, 0, newRow);
    next.cells.splice(
      basePos + i,
      0,
      next.cols.map(() => createEmptyCell(boardKey))
    );
  }
  return refreshBoardMeta(next, boardKey);
}

export function insertBoardRowAt(
  board: BoardData,
  boardKey: BoardKey,
  rowIndex: number,
  offset: 0 | 1
): BoardData {
  return insertBoardRowsAt(board, boardKey, rowIndex, offset, 1);
}

export function moveBoardRow(
  board: BoardData,
  rowIndex: number,
  dir: -1 | 1
): { board: BoardData; nextIndex: number; moved: boolean } {
  const target = rowIndex + dir;
  if (target < 0 || target >= board.rows.length) {
    return { board, nextIndex: rowIndex, moved: false };
  }
  const next = cloneBoard(board);
  [next.rows[rowIndex], next.rows[target]] = [next.rows[target], next.rows[rowIndex]];
  [next.cells[rowIndex], next.cells[target]] = [next.cells[target], next.cells[rowIndex]];
  return { board: next, nextIndex: target, moved: true };
}

export function duplicateBoardRow(
  board: BoardData,
  rowIndex: number,
  boardKey?: BoardKey
): BoardData {
  const next = cloneBoard(board);
  const safeIndex = Math.max(0, Math.min(next.rows.length - 1, rowIndex));
  const srcRow = next.rows[safeIndex];
  const srcCells = next.cells[safeIndex] || [];
  next.rows.splice(safeIndex + 1, 0, {
    ...srcRow,
    s: `${srcRow.s}*`,
  });
  next.cells.splice(
    safeIndex + 1,
    0,
    srcCells.map((c) => [...c] as CellTuple)
  );
  return boardKey ? refreshBoardMeta(next, boardKey) : next;
}

export function deleteBoardRowAt(
  board: BoardData,
  rowIndex: number,
  boardKey?: BoardKey
): { board: BoardData; removed: boolean } {
  if (board.rows.length <= MIN_BOARD_ROWS) {
    return { board, removed: false };
  }
  const next = cloneBoard(board);
  if (rowIndex < 0 || rowIndex >= next.rows.length) {
    return { board, removed: false };
  }
  next.rows.splice(rowIndex, 1);
  next.cells.splice(rowIndex, 1);
  return {
    board: boardKey ? refreshBoardMeta(next, boardKey) : next,
    removed: true,
  };
}
