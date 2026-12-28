import { BoardData } from '../types';
import { isCellOccupied } from './summaryMetrics';

export type CutLayoutOrientation = 'single' | 'vertical' | 'horizontal' | 'grid';

export interface BoardCutPlacementSummary {
  key: string;
  name: string;
  code: string;
  tray: string;
  fronts: number;
  cols: number[];
  rows: number[];
  orientation: CutLayoutOrientation;
  orientationLabel: string;
  orientationShort: string;
  orientationCompact: string;
  zoneLabel: string;
}

export interface BoardPlacementAnalysis {
  colsCount: number;
  rowsCount: number;
  totalSlots: number;
  totalOccupiedFronts: number;
  uniqueCutsCount: number;
  cuts: BoardCutPlacementSummary[];
  byTray: Record<string, number>;
  trayBadges: Array<[string, number]>;
  traySummaryCompact: string;
}

const TRAY_ORDER = ['B-3', 'B-2', 'B-4', 'ATM', 'VÁC', 'PCT', 'KIT'] as const;

function extractDoorNum(raw: string): string | null {
  const m = raw.match(/(?:\(Porta\s*|\(P|^Porta\s*|^P)(\d+)/i);
  return m ? m[1] : null;
}

function extractColNum(raw: string, ci: number): number {
  const m = raw.match(/^(?:Col\.?\s*|F)(\d+)/i);
  return m ? Number(m[1]) : ci + 1;
}

function formatCompactColLabel(board: BoardData, ci: number): string {
  const raw = (board.cols[ci]?.s || '').trim();
  // Explicit door slot: Porta 1 · A or P1-A
  const humanSlot = raw.match(/^Porta\s*(\d+)\s*[·\-–]\s*([A-Z0-9]+)$/i);
  if (humanSlot) {
    return `Porta ${humanSlot[1]} · ${humanSlot[2].toUpperCase()}`;
  }
  const legacySlot = raw.match(/^P(\d+)\s*[-–·]\s*([A-Z0-9]+)$/i);
  if (legacySlot) {
    return `Porta ${legacySlot[1]} · ${legacySlot[2].toUpperCase()}`;
  }
  // Column with door in parentheses: Col. 19 (Porta 20) or F19 (P20)
  const doorNum = extractDoorNum(raw);
  const colNum = extractColNum(raw, ci);
  if (doorNum && /\((?:Porta|P)\s*\d+\)/i.test(raw)) {
    return `Porta ${doorNum} (Col. ${colNum})`;
  }
  return `Col. ${colNum}`;
}

function formatCompactRowLabel(board: BoardData, ri: number): string {
  const raw = (board.rows[ri]?.n || '').trim();
  if (!raw) return `Linha ${ri + 1}`;
  if (/^BASE/i.test(raw)) return 'Base';
  const linhaMatch = raw.match(/^Linha\s*(.+)$/i);
  if (linhaMatch) return `Linha ${linhaMatch[1].trim()}`;
  const lMatch = raw.match(/^L(\d+)$/i);
  if (lMatch) return `Linha ${lMatch[1]}`;
  const pratMatch = raw.match(/^PRAT\.?\s*(.+)$/i);
  if (pratMatch) return `Linha ${pratMatch[1].trim()}`;
  return raw;
}

function formatContiguousColRange(board: BoardData, cols: number[]): string {
  if (!cols.length) return '---';
  if (cols.length === 1) return formatCompactColLabel(board, cols[0]);
  const first = cols[0];
  const last = cols[cols.length - 1];
  const contiguous = last - first + 1 === cols.length;
  const firstRaw = (board.cols[first]?.s || '').trim();
  const lastRaw = (board.cols[last]?.s || '').trim();
  const sameDoor =
    extractDoorNum(firstRaw) !== null &&
    extractDoorNum(firstRaw) === extractDoorNum(lastRaw);
  const firstCol = extractColNum(firstRaw, first);
  const lastCol = extractColNum(lastRaw, last);
  if (contiguous) {
    if (/^(?:Porta\s*|P)\d+\s*[·\-–]\s*[A-Z]/i.test(firstRaw) && !sameDoor) {
      return `${formatCompactColLabel(board, first)} a ${formatCompactColLabel(board, last)}`;
    }
    if (sameDoor) {
      const door = extractDoorNum(firstRaw);
      return `Porta ${door} (Col. ${firstCol}–${lastCol})`;
    }
    return `Col. ${firstCol}–${lastCol}`;
  }
  if (cols.length <= 2) {
    return cols.map((c) => formatCompactColLabel(board, c)).join(', ');
  }
  return `Col. ${cols.map((c) => extractColNum((board.cols[c]?.s || '').trim(), c)).join(', ')}`;
}

function formatContiguousRowRange(board: BoardData, rows: number[]): string {
  if (!rows.length) return '---';
  if (rows.length === 1) return formatCompactRowLabel(board, rows[0]);
  const first = rows[0];
  const last = rows[rows.length - 1];
  const contiguous = last - first + 1 === rows.length;
  if (contiguous) {
    const firstLbl = formatCompactRowLabel(board, first);
    const lastLbl = formatCompactRowLabel(board, last);
    const lastShort = lastLbl.replace(/^Linha\s+/i, '');
    return `${firstLbl}–${lastShort}`;
  }
  if (rows.length <= 3) {
    const firstLbl = formatCompactRowLabel(board, rows[0]);
    const rest = rows.slice(1).map((r) => formatCompactRowLabel(board, r).replace(/^Linha\s+/i, ''));
    return `${firstLbl}, ${rest.join(', ')}`;
  }
  return `${formatCompactRowLabel(board, first)} a ${formatCompactRowLabel(board, last)}`;
}

function formatExactRowNum(board: BoardData, ri: number): string {
  const raw = (board.rows[ri]?.n || '').trim();
  if (!raw) return `L${ri + 1}`;
  if (/^BASE/i.test(raw)) return 'Base';
  const linhaMatch = raw.match(/^Linha\s*(\d+)$/i);
  if (linhaMatch) return `L${linhaMatch[1]}`;
  const lMatch = raw.match(/^L(\d+)$/i);
  if (lMatch) return `L${lMatch[1]}`;
  const pratMatch = raw.match(/^PRAT\.?\s*(\d+)$/i);
  if (pratMatch) return `L${pratMatch[1]}`;
  return formatCompactRowLabel(board, ri);
}

function formatRowIndexRangesShort(board: BoardData, rowIndices: number[]): string {
  if (!rowIndices.length) return '';
  const sorted = Array.from(new Set(rowIndices)).sort((a, b) => a - b);
  const ranges: string[] = [];
  let start = sorted[0];
  let end = sorted[0];
  for (let i = 1; i < sorted.length; i += 1) {
    if (sorted[i] === end + 1) {
      end = sorted[i];
    } else {
      ranges.push(
        start === end
          ? formatExactRowNum(board, start)
          : `${formatExactRowNum(board, start)}–${formatExactRowNum(board, end)}`
      );
      start = sorted[i];
      end = sorted[i];
    }
  }
  ranges.push(
    start === end
      ? formatExactRowNum(board, start)
      : `${formatExactRowNum(board, start)}–${formatExactRowNum(board, end)}`
  );
  return ranges.join(', ');
}

function formatDistributedZoneLabel(
  board: BoardData,
  coords: Array<{ ri: number; ci: number }>
): string {
  const byCol = new Map<number, number[]>();
  coords.forEach(({ ri, ci }) => {
    const list = byCol.get(ci);
    if (list) list.push(ri);
    else byCol.set(ci, [ri]);
  });
  const sortedCols = Array.from(byCol.keys()).sort((a, b) => a - b);
  return sortedCols
    .map((ci) => `${formatCompactColLabel(board, ci)}: ${formatRowIndexRangesShort(board, byCol.get(ci)!)}`)
    .join(' · ');
}

export function analyzeBoardPlacements(
  board: BoardData,
  cellFilter?: (name: string, code: string, tray: string, ri: number, ci: number) => boolean
): BoardPlacementAnalysis {
  const colsCount = board.cols.length;
  const rowsCount = board.rows.length;
  const totalSlots = colsCount * rowsCount;

  const grouped = new Map<
    string,
    {
      key: string;
      name: string;
      code: string;
      tray: string;
      fronts: number;
      colsSet: Set<number>;
      rowsSet: Set<number>;
      coords: Array<{ ri: number; ci: number }>;
    }
  >();

  const byTray: Record<string, number> = {};
  let totalOccupiedFronts = 0;

  board.cells.forEach((row, ri) => {
    row.forEach(([rawName, rawCode, rawTray], ci) => {
      if (!isCellOccupied([rawName, rawCode, rawTray])) return;
      if (cellFilter && !cellFilter(rawName, rawCode, rawTray, ri, ci)) return;

      const name = (rawName || '').trim();
      const code = (rawCode || '---').trim();
      const tray = (rawTray || 'B-3').trim();

      totalOccupiedFronts += 1;
      byTray[tray] = (byTray[tray] || 0) + 1;

      const key = `${code}|${name}|${tray}`;
      let entry = grouped.get(key);
      if (!entry) {
        entry = {
          key,
          name,
          code,
          tray,
          fronts: 0,
          colsSet: new Set<number>(),
          rowsSet: new Set<number>(),
          coords: [],
        };
        grouped.set(key, entry);
      }
      entry.fronts += 1;
      entry.colsSet.add(ci);
      entry.rowsSet.add(ri);
      entry.coords.push({ ri, ci });
    });
  });

  const cuts: BoardCutPlacementSummary[] = Array.from(grouped.values()).map((item) => {
    const cols = Array.from(item.colsSet).sort((a, b) => a - b);
    const rows = Array.from(item.rowsSet).sort((a, b) => a - b);

    const isContiguousCols = cols.length > 0 && cols[cols.length - 1] - cols[0] + 1 === cols.length;
    const isContiguousRows = rows.length > 0 && rows[rows.length - 1] - rows[0] + 1 === rows.length;
    const isSolidRectangle =
      cols.length > 1 &&
      rows.length > 1 &&
      isContiguousCols &&
      isContiguousRows &&
      item.fronts === cols.length * rows.length;

    let orientation: CutLayoutOrientation = 'single';
    let orientationLabel = '1 frente';
    let orientationShort = '1 frt';
    let orientationCompact = '1f';
    let zoneLabel = `${formatContiguousColRange(board, cols)} • ${formatContiguousRowRange(board, rows)}`;

    if (item.fronts > 1) {
      if (cols.length === 1 && rows.length > 1) {
        orientation = 'vertical';
        orientationLabel = `${item.fronts} frentes na vertical`;
        orientationShort = `${item.fronts} em pé (Vertical)`;
        orientationCompact = `${item.fronts}V`;
        if (!isContiguousRows) {
          zoneLabel = `${formatCompactColLabel(board, cols[0])}: ${formatRowIndexRangesShort(board, rows)}`;
        }
      } else if (rows.length === 1 && cols.length > 1) {
        orientation = 'horizontal';
        orientationLabel = `${item.fronts} frentes na horizontal`;
        orientationShort = `${item.fronts} lado a lado (Horizontal)`;
        orientationCompact = `${item.fronts}H`;
      } else if (isSolidRectangle) {
        orientation = 'grid';
        orientationLabel = `${item.fronts} frentes (${cols.length} col. × ${rows.length} lin.)`;
        orientationShort = `${item.fronts} frt (${cols.length} col.×${rows.length} lin.)`;
        orientationCompact = `${item.fronts} (${cols.length}×${rows.length})`;
      } else {
        orientation = 'grid';
        orientationLabel = `${item.fronts} frentes distribuídas`;
        orientationShort = `${item.fronts} frt (distribuído)`;
        orientationCompact = `${item.fronts}D`;
        zoneLabel = formatDistributedZoneLabel(board, item.coords);
      }
    }

    return {
      key: item.key,
      name: item.name,
      code: item.code,
      tray: item.tray,
      fronts: item.fronts,
      cols,
      rows,
      orientation,
      orientationLabel,
      orientationShort,
      orientationCompact,
      zoneLabel,
    };
  });

  const trayBadges: Array<[string, number]> = [];
  TRAY_ORDER.forEach((t) => {
    if (byTray[t] > 0) trayBadges.push([t, byTray[t]]);
  });
  Object.keys(byTray)
    .filter((k) => !TRAY_ORDER.includes(k as (typeof TRAY_ORDER)[number]) && byTray[k] > 0)
    .sort()
    .forEach((k) => trayBadges.push([k, byTray[k]]));

  const traySummaryCompact = trayBadges.map(([t, cnt]) => `${t}:${cnt}`).join(' ');

  return {
    colsCount,
    rowsCount,
    totalSlots,
    totalOccupiedFronts,
    uniqueCutsCount: cuts.length,
    cuts,
    byTray,
    trayBadges,
    traySummaryCompact: traySummaryCompact || '---',
  };
}

export function buildSyncedSummaryInfo(board: BoardData): [string, string, string, string][] {
  const analysis = analyzeBoardPlacements(board);
  const rows: [string, string, string, string][] = analysis.cuts.map((cut) => [
    cut.zoneLabel,
    `${cut.name} (${cut.orientationLabel})`,
    cut.code,
    cut.tray,
  ]);

  rows.push([
    'TOTAL BIFEIRA',
    `${analysis.totalOccupiedFronts}/${analysis.totalSlots} frentes • ${analysis.uniqueCutsCount} cortes`,
    `${analysis.colsCount}×${analysis.rowsCount}`,
    analysis.traySummaryCompact,
  ]);

  return rows;
}
