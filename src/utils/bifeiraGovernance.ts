import { BoardData, CatalogItem, CellTuple, RowDef } from '../types';
import { analyzeBoardPlacements } from './boardSummarySync';
import {
  buildDoorHeaderStyle,
  getSectorContrastText,
  getSectorPresetByColor,
  normalizeSectorHex,
} from './sectorColors';
import { isCellOccupied, isMissingOrPendingCode } from './summaryMetrics';

export type LineClassName =
  | 'Topo'
  | 'Olhos'
  | 'Cinturão'
  | 'Média'
  | 'Inferior'
  | 'Base';

export interface LineLevelInfo {
  rowIndex: number;
  lineNumber: number;
  lineCode: string; // Linha 1..Linha 6
  lineClass: string; // Topo, Olhos, Cinturão, Média, Inferior, Base
  lineLabel: string; // e.g. "Linha 1 (Topo)"
  isBase: boolean;
}

export interface SlotCoord {
  rowIndex: number;
  colIndex: number;
  doorNumber: number;
  doorLabel: string; // e.g. "Porta 1" or "Porta 15"
  posLetter: string; // e.g. "A", "B", "C", "D"
  slotCode: string; // e.g. "Porta 1 · A" or "Porta 15 · A"
  line: LineLevelInfo;
  fullAddress: string; // e.g. "Porta 1 · A — Linha 1 (Topo)"
  compactAddress: string; // e.g. "Porta 1 · A · Linha 1"
}

export interface DoorGroup {
  doorNumber: number;
  doorLabel: string; // e.g. "Porta 1" or "Porta 15"
  displayTitle: string; // e.g. "PORTA 1"
  colIndices: number[];
  positions: string[]; // ['A', 'B']
  spanCount: number;
  exceedsTwoPositions: boolean;
  sectorSummary: string;
  colors: string[];
  headerBackground: string;
  headerTextColor: '#0f172a' | '#ffffff';
  sectorBadges: Array<{
    label: string;
    shortLabel: string;
    color: string;
    textColor: '#0f172a' | '#ffffff';
  }>;
}

export type BifeiraConflictType =
  | 'VAC_OUTSIDE_BASE'
  | 'NON_VAC_IN_BASE'
  | 'DOOR_CAPACITY_EXCEEDED'
  | 'EMPTY_SLOT'
  | 'PENDING_CODE'
  | 'TRAY_MISMATCH';

export interface BifeiraConflict {
  id: string;
  type: BifeiraConflictType;
  severity: 'error' | 'warn';
  address: string;
  title: string;
  detail: string;
  rowIndex?: number;
  colIndex?: number;
  doorLabel?: string;
}

export interface BifeiraAuditChecklistItem {
  id: string;
  title: string;
  detail: string;
  status: 'ok' | 'warn';
}

export interface BifeiraGovernanceReport {
  doors: DoorGroup[];
  doorCount: number;
  totalCols: number;
  totalRows: number;
  totalSlots: number;
  occupiedSlots: number;
  occupancyPct: number;
  isEightDoorTwoPosModel: boolean;
  hasSixStandardLines: boolean;
  lines: LineLevelInfo[];
  slotMatrix: SlotCoord[][];
  trayBreakdown: Array<{ tray: string; count: number; pct: number }>;
  conflicts: BifeiraConflict[];
  errorCount: number;
  warnCount: number;
  vacOutsideBaseCount: number;
  nonVacInBaseCount: number;
  overCapacityDoorCount: number;
  emptySlotCount: number;
  pendingCodeCount: number;
  trayMismatchCount: number;
  checklist: BifeiraAuditChecklistItem[];
}

export const CANONICAL_LINE_CLASSES: ReadonlyArray<LineClassName> = [
  'Topo',
  'Olhos',
  'Cinturão',
  'Média',
  'Inferior',
  'Base',
];

export function normalizeTrayToken(tray: string): string {
  const upper = (tray || '').trim().toUpperCase();
  if (upper === 'VAC') return 'VÁC';
  return upper || 'B-3';
}

export function isVacTray(tray: string): boolean {
  return normalizeTrayToken(tray) === 'VÁC';
}

export function resolveLineLevelInfo(
  rowDef: RowDef | undefined,
  rowIndex: number,
  totalRows: number
): LineLevelInfo {
  const lineNumber = rowIndex + 1;
  const lineCode = `Linha ${lineNumber}`;
  const rawSub = (rowDef?.s || '').trim();
  const rawName = (rowDef?.n || '').trim();
  const isExplicitBase = Boolean(rowDef?.b) || /^BASE/i.test(rawName) || /^BASE/i.test(rawSub);

  let lineClass = '';
  if (isExplicitBase) {
    lineClass = 'Base';
  } else if (/TOPO/i.test(rawSub)) {
    lineClass = 'Topo';
  } else if (/OLHO/i.test(rawSub)) {
    lineClass = 'Olhos';
  } else if (/CINT/i.test(rawSub)) {
    lineClass = 'Cinturão';
  } else if (/M[ÉE]D/i.test(rawSub)) {
    lineClass = 'Média';
  } else if (/INF|BAIXA/i.test(rawSub)) {
    lineClass = 'Inferior';
  } else if (totalRows === 6 && rowIndex < CANONICAL_LINE_CLASSES.length) {
    lineClass = CANONICAL_LINE_CLASSES[rowIndex];
  } else if (rowIndex === totalRows - 1) {
    lineClass = 'Base';
  } else if (rowIndex < 5) {
    lineClass = CANONICAL_LINE_CLASSES[rowIndex];
  } else {
    lineClass = rawSub || `Nível ${lineNumber}`;
  }

  return {
    rowIndex,
    lineNumber,
    lineCode,
    lineClass,
    lineLabel: `${lineCode} (${lineClass})`,
    isBase: isExplicitBase || (totalRows >= 5 && rowIndex === totalRows - 1 && lineClass === 'Base'),
  };
}

function parseDoorFromColShort(
  rawShort: string,
  colIndex: number
): { doorKey: string; doorNumber: number; doorLabel: string; explicitPos?: string } {
  const s = (rawShort || '').trim();
  // Format: Porta 1 · A, Porta 2 - B, etc.
  const humanSlotMatch = s.match(/^Porta\s*(\d+)\s*[·\-–|]\s*([A-Z])$/i);
  if (humanSlotMatch) {
    const num = Number(humanSlotMatch[1]);
    return {
      doorKey: `Porta ${num}`,
      doorNumber: num,
      doorLabel: `Porta ${num}`,
      explicitPos: humanSlotMatch[2].toUpperCase(),
    };
  }

  // Format: Col. 1 (Porta 15) or F1 (Porta 15)
  const humanParenDoorMatch = s.match(/\(Porta\s*(\d+)\)/i);
  if (humanParenDoorMatch) {
    const num = Number(humanParenDoorMatch[1]);
    return {
      doorKey: `Porta ${num}`,
      doorNumber: num,
      doorLabel: `Porta ${num}`,
    };
  }

  // Format: Porta 1 alone
  const humanSingleDoorMatch = s.match(/^Porta\s*(\d+)$/i);
  if (humanSingleDoorMatch) {
    const num = Number(humanSingleDoorMatch[1]);
    return {
      doorKey: `Porta ${num}`,
      doorNumber: num,
      doorLabel: `Porta ${num}`,
      explicitPos: 'A',
    };
  }

  // Legacy format: P1-A, P2-B, P8-A, etc.
  const explicitMatch = s.match(/^P(\d+)\s*[-–·]\s*([A-Z])$/i);
  if (explicitMatch) {
    const num = Number(explicitMatch[1]);
    return {
      doorKey: `Porta ${num}`,
      doorNumber: num,
      doorLabel: `Porta ${num}`,
      explicitPos: explicitMatch[2].toUpperCase(),
    };
  }

  // Legacy format: F1 (P15), F2 (P15), F20 (P20)
  const parenDoorMatch = s.match(/\(P(\d+)\)/i);
  if (parenDoorMatch) {
    const num = Number(parenDoorMatch[1]);
    return {
      doorKey: `Porta ${num}`,
      doorNumber: num,
      doorLabel: `Porta ${num}`,
    };
  }

  // Legacy format: P1, P2 alone (1 col = 1 door)
  const singleDoorMatch = s.match(/^P(\d+)$/i);
  if (singleDoorMatch) {
    const num = Number(singleDoorMatch[1]);
    return {
      doorKey: `Porta ${num}`,
      doorNumber: num,
      doorLabel: `Porta ${num}`,
      explicitPos: 'A',
    };
  }

  // Generic Col. 1..n / F1..Fn -> group sequentially in pairs (2 positions A/B per door)
  const virtualDoorNum = Math.floor(colIndex / 2) + 1;
  return {
    doorKey: `Porta ${virtualDoorNum}`,
    doorNumber: virtualDoorNum,
    doorLabel: `Porta ${virtualDoorNum}`,
    explicitPos: colIndex % 2 === 0 ? 'A' : 'B',
  };
}

export function extractBoardDoors(board: BoardData): {
  doors: DoorGroup[];
  colSlots: Array<{
    colIndex: number;
    doorNumber: number;
    doorLabel: string;
    posLetter: string;
    slotCode: string;
  }>;
} {
  const colSlots: Array<{
    colIndex: number;
    doorNumber: number;
    doorLabel: string;
    posLetter: string;
    slotCode: string;
  }> = [];

  const doors: DoorGroup[] = [];
  const letterSeq = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const doorCounter = new Map<string, number>();

  board.cols.forEach((col, ci) => {
    const parsed = parseDoorFromColShort(col?.s || '', ci);
    const seenCount = doorCounter.get(parsed.doorKey) || 0;
    doorCounter.set(parsed.doorKey, seenCount + 1);

    const posLetter =
      parsed.explicitPos || letterSeq[seenCount] || String(seenCount + 1);
    const slotCode = `${parsed.doorLabel} · ${posLetter}`;

    colSlots.push({
      colIndex: ci,
      doorNumber: parsed.doorNumber,
      doorLabel: parsed.doorLabel,
      posLetter,
      slotCode,
    });

    const colColor = normalizeSectorHex(col?.c);
    const lastGroup = doors[doors.length - 1];
    if (lastGroup && lastGroup.doorLabel === parsed.doorLabel) {
      lastGroup.colIndices.push(ci);
      lastGroup.positions.push(posLetter);
      lastGroup.spanCount = lastGroup.colIndices.length;
      lastGroup.exceedsTwoPositions = lastGroup.spanCount > 2;
      lastGroup.colors.push(colColor);
      if (col?.l && !lastGroup.sectorSummary.includes(col.l)) {
        lastGroup.sectorSummary = `${lastGroup.sectorSummary} / ${col.l}`;
      }
    } else {
      doors.push({
        doorNumber: parsed.doorNumber,
        doorLabel: parsed.doorLabel,
        displayTitle: `PORTA ${parsed.doorNumber}`,
        colIndices: [ci],
        positions: [posLetter],
        spanCount: 1,
        exceedsTwoPositions: false,
        sectorSummary: col?.l || `Porta ${parsed.doorNumber}`,
        colors: [colColor],
        headerBackground: colColor,
        headerTextColor: getSectorContrastText(colColor),
        sectorBadges: [],
      });
    }
  });

  doors.forEach((door) => {
    const headerStyle = buildDoorHeaderStyle(door.colors);
    door.headerBackground = headerStyle.background;
    door.headerTextColor = headerStyle.color;
    door.sectorBadges = headerStyle.uniqueColors.map((hex) => {
      const preset = getSectorPresetByColor(hex);
      return {
        label: preset ? preset.label : door.sectorSummary,
        shortLabel: preset ? preset.shortLabel : door.sectorSummary,
        color: hex,
        textColor: getSectorContrastText(hex),
      };
    });
  });

  return { doors, colSlots };
}

export function formatSlotAddress(
  board: BoardData,
  rowIndex: number,
  colIndex: number
): SlotCoord {
  const { colSlots } = extractBoardDoors(board);
  const colMeta = colSlots[colIndex] || {
    colIndex,
    doorNumber: Math.floor(colIndex / 2) + 1,
    doorLabel: `Porta ${Math.floor(colIndex / 2) + 1}`,
    posLetter: colIndex % 2 === 0 ? 'A' : 'B',
    slotCode: `Porta ${Math.floor(colIndex / 2) + 1} · ${colIndex % 2 === 0 ? 'A' : 'B'}`,
  };
  const line = resolveLineLevelInfo(board.rows[rowIndex], rowIndex, board.rows.length);

  return {
    rowIndex,
    colIndex,
    doorNumber: colMeta.doorNumber,
    doorLabel: colMeta.doorLabel,
    posLetter: colMeta.posLetter,
    slotCode: colMeta.slotCode,
    line,
    fullAddress: `${colMeta.slotCode} — ${line.lineLabel}`,
    compactAddress: `${colMeta.slotCode} · ${line.lineCode}`,
  };
}

export function validateSingleCellPlacement(
  board: BoardData,
  rowIndex: number,
  colIndex: number,
  cell: CellTuple,
  catalog?: CatalogItem[]
): BifeiraConflict[] {
  const conflicts: BifeiraConflict[] = [];
  const [rawName, rawCode, rawTray] = cell;
  const slot = formatSlotAddress(board, rowIndex, colIndex);
  const name = (rawName || '').trim();
  const code = (rawCode || '').trim() || '---';
  const tray = normalizeTrayToken(rawTray || 'B-3');

  if (!isCellOccupied([name, code, tray])) {
    conflicts.push({
      id: `empty-${rowIndex}-${colIndex}`,
      type: 'EMPTY_SLOT',
      severity: 'warn',
      address: slot.fullAddress,
      title: `Furo sem item em ${slot.fullAddress}`,
      detail: 'Slot vazio na bifeira. Preencher com SKU correspondente à linha e porta.',
      rowIndex,
      colIndex,
      doorLabel: slot.doorLabel,
    });
    return conflicts;
  }

  if (isVacTray(tray) && !slot.line.isBase) {
    const isTop = slot.line.lineNumber <= 2;
    conflicts.push({
      id: `vac-nonbase-${rowIndex}-${colIndex}`,
      type: 'VAC_OUTSIDE_BASE',
      severity: isTop ? 'error' : 'warn',
      address: slot.fullAddress,
      title: `VÁC fora da Base (${slot.line.lineLabel})`,
      detail: `${name} (${code}) está com embalagem VÁC em ${slot.fullAddress}. Peças a vácuo devem ocupar exclusivamente a Linha 6 (Base).`,
      rowIndex,
      colIndex,
      doorLabel: slot.doorLabel,
    });
  }

  if (!isVacTray(tray) && slot.line.isBase) {
    conflicts.push({
      id: `nonvac-base-${rowIndex}-${colIndex}`,
      type: 'NON_VAC_IN_BASE',
      severity: 'warn',
      address: slot.fullAddress,
      title: `${tray} na Base (Linha ${rowIndex + 1}) sem ser VÁC`,
      detail: `${name} (${tray}) em ${slot.fullAddress}. A Linha Base é exclusiva para VÁC, salvo exceção aprovada (ex.: Kit/Moída de alto giro).`,
      rowIndex,
      colIndex,
      doorLabel: slot.doorLabel,
    });
  }

  if (code !== 'EAN*' && isMissingOrPendingCode(code)) {
    conflicts.push({
      id: `code-${rowIndex}-${colIndex}`,
      type: 'PENDING_CODE',
      severity: 'warn',
      address: slot.fullAddress,
      title: `Código pendente em ${slot.fullAddress}`,
      detail: `${name} está com código "${code}". Regularizar código PLU no cadastro antes da impressão.`,
      rowIndex,
      colIndex,
      doorLabel: slot.doorLabel,
    });
  }

  if (catalog && code && code !== '---' && code !== 'EAN*' && !code.includes('*')) {
    const catItem = catalog.find((c) => c.c.trim().toLowerCase() === code.toLowerCase());
    if (catItem && normalizeTrayToken(catItem.t) !== tray) {
      conflicts.push({
        id: `tray-mismatch-${rowIndex}-${colIndex}`,
        type: 'TRAY_MISMATCH',
        severity: 'warn',
        address: slot.fullAddress,
        title: `Divergência de embalagem em ${slot.fullAddress}`,
        detail: `${name} (${code}) usa ${tray} na bifeira, mas o catálogo registra ${catItem.t}.`,
        rowIndex,
        colIndex,
        doorLabel: slot.doorLabel,
      });
    }
  }

  return conflicts;
}

export function validateBifeiraGovernance(
  board: BoardData,
  catalog?: CatalogItem[]
): BifeiraGovernanceReport {
  const { doors, colSlots } = extractBoardDoors(board);
  const lines = board.rows.map((rw, ri) =>
    resolveLineLevelInfo(rw, ri, board.rows.length)
  );
  const conflicts: BifeiraConflict[] = [];

  // 1. Check door capacity (> 2 horizontal positions per door)
  let overCapacityDoorCount = 0;
  doors.forEach((door) => {
    if (door.exceedsTwoPositions) {
      overCapacityDoorCount += 1;
      conflicts.push({
        id: `door-cap-${door.doorLabel}`,
        type: 'DOOR_CAPACITY_EXCEEDED',
        severity: 'warn',
        address: `${door.doorLabel} (${door.positions.join('·')})`,
        title: `Porta ${door.doorLabel} com ${door.spanCount} posições`,
        detail: `${door.displayTitle} possui ${door.spanCount} frentes horizontais (${door.positions.join(', ')}) — excede o padrão rígido de 2 posições (A e B) por porta.`,
        doorLabel: door.doorLabel,
      });
    }
  });

  // 2. Build slotMatrix and evaluate every cell
  let vacOutsideBaseCount = 0;
  let nonVacInBaseCount = 0;
  let emptySlotCount = 0;
  let pendingCodeCount = 0;
  let trayMismatchCount = 0;

  const slotMatrix: SlotCoord[][] = board.rows.map((rw, ri) => {
    const line = lines[ri];
    const rowCells = board.cells[ri] || [];
    return board.cols.map((_col, ci) => {
      const cm = colSlots[ci];
      const slot: SlotCoord = {
        rowIndex: ri,
        colIndex: ci,
        doorNumber: cm.doorNumber,
        doorLabel: cm.doorLabel,
        posLetter: cm.posLetter,
        slotCode: cm.slotCode,
        line,
        fullAddress: `${cm.slotCode} — ${line.lineLabel}`,
        compactAddress: `${cm.slotCode} · ${line.lineCode}`,
      };

      const rawCell = rowCells[ci] || ['Vazio', '---', 'B-3'];
      const cellConflicts = validateSingleCellPlacement(board, ri, ci, rawCell, catalog);
      cellConflicts.forEach((cf) => {
        conflicts.push(cf);
        if (cf.type === 'VAC_OUTSIDE_BASE') vacOutsideBaseCount += 1;
        else if (cf.type === 'NON_VAC_IN_BASE') nonVacInBaseCount += 1;
        else if (cf.type === 'EMPTY_SLOT') emptySlotCount += 1;
        else if (cf.type === 'PENDING_CODE') pendingCodeCount += 1;
        else if (cf.type === 'TRAY_MISMATCH') trayMismatchCount += 1;
      });

      return slot;
    });
  });

  const placement = analyzeBoardPlacements(board);
  const totalSlots = board.cols.length * board.rows.length;
  const occupancyPct =
    totalSlots > 0 ? Math.round((placement.totalOccupiedFronts / totalSlots) * 100) : 0;

  const trayBreakdown = placement.trayBadges.map(([tray, count]) => ({
    tray,
    count,
    pct:
      placement.totalOccupiedFronts > 0
        ? Math.round((count / placement.totalOccupiedFronts) * 100)
        : 0,
  }));

  const isEightDoorTwoPosModel =
    doors.length === 8 &&
    board.cols.length === 16 &&
    doors.every((d) => d.spanCount === 2);

  const hasSixStandardLines =
    lines.length === 6 &&
    lines[0].lineClass === 'Topo' &&
    lines[1].lineClass === 'Olhos' &&
    lines[2].lineClass === 'Cinturão' &&
    lines[3].lineClass === 'Média' &&
    lines[4].lineClass === 'Inferior' &&
    lines[5].isBase;

  const errorCount = conflicts.filter((c) => c.severity === 'error').length;
  const warnCount = conflicts.filter((c) => c.severity === 'warn').length;

  const checklist: BifeiraAuditChecklistItem[] = [
    {
      id: 'chk-estrutura',
      title: `Estrutura física (${doors.length} portas · ${board.cols.length} frentes/linha × ${board.rows.length} linhas)`,
      detail:
        overCapacityDoorCount === 0
          ? 'Todas as portas operam dentro do limite de 2 posições horizontais (A e B).'
          : `${overCapacityDoorCount} porta(s) excedem 2 posições horizontais; revisar ou aplicar modelo 8×2.`,
      status: overCapacityDoorCount === 0 ? 'ok' : 'warn',
    },
    {
      id: 'chk-base-vac',
      title: 'Regra da Linha 6 (Base exclusiva VÁC) e Linhas 1–5',
      detail:
        vacOutsideBaseCount === 0 && nonVacInBaseCount === 0
          ? 'Nenhuma peça VÁC acima da Base; Linha 6 (Base) 100% dedicada a peças a vácuo.'
          : `${vacOutsideBaseCount} item(ns) VÁC fora da Base e ${nonVacInBaseCount} não-VÁC na Linha 6 (Base).`,
      status: vacOutsideBaseCount === 0 && nonVacInBaseCount === 0 ? 'ok' : 'warn',
    },
    {
      id: 'chk-furos',
      title: 'Exposição Zero Furos & Precificação em Canaletas',
      detail:
        emptySlotCount === 0
          ? `100% dos ${totalSlots} espaços ocupados. Conferir etiquetas por Porta e validade PEPS.`
          : `${emptySlotCount} espaço(s) vazio(s) detectado(s). Preencher ou justificar ruptura com Encarregado.`,
      status: emptySlotCount === 0 ? 'ok' : 'warn',
    },
    {
      id: 'chk-codigos',
      title: 'Cadastro, Embalagens (B-2/B-3/B-4/ATM/PCT/KIT/VÁC) & Códigos PLU',
      detail:
        pendingCodeCount === 0 && trayMismatchCount === 0
          ? '100% dos SKUs com código PLU válido e embalagem alinhada ao cadastro Adonai.'
          : `${pendingCodeCount} código(s) pendente(s) e ${trayMismatchCount} divergência(s) de embalagem.`,
      status: pendingCodeCount === 0 && trayMismatchCount === 0 ? 'ok' : 'warn',
    },
  ];

  return {
    doors,
    doorCount: doors.length,
    totalCols: board.cols.length,
    totalRows: board.rows.length,
    totalSlots,
    occupiedSlots: placement.totalOccupiedFronts,
    occupancyPct,
    isEightDoorTwoPosModel,
    hasSixStandardLines,
    lines,
    slotMatrix,
    trayBreakdown,
    conflicts,
    errorCount,
    warnCount,
    vacOutsideBaseCount,
    nonVacInBaseCount,
    overCapacityDoorCount,
    emptySlotCount,
    pendingCodeCount,
    trayMismatchCount,
    checklist,
  };
}

/**
 * Generates the official Adonai 8-Door × 2-Position (16 fronts × 6 levels = 96 slots)
 * Bifeira planogram with strict adherence to L1 Topo..L5 Inferior + L6 Base (100% VÁC)
 * and 100% valid Adonai catalog SKUs (no pending codes, no empty slots, 0 conflicts).
 */
export function buildEightDoorBifeiraBoard(storeLabel?: string): BoardData {
  const cols = [
    { l: 'Pão de Alho', s: 'Porta 1 · A', c: '#b45309', cm: 35 },
    { l: 'Queijo Coalho', s: 'Porta 1 · B', c: '#854d0e', cm: 35 },
    { l: 'Kits Churrasco', s: 'Porta 2 · A', c: '#c2410c', cm: 35 },
    { l: 'Kits Churrasco', s: 'Porta 2 · B', c: '#c2410c', cm: 35 },
    { l: 'Bife Nobre', s: 'Porta 3 · A', c: '#991b1b', cm: 35 },
    { l: 'Bife Nobre', s: 'Porta 3 · B', c: '#991b1b', cm: 35 },
    { l: 'Bife Diário', s: 'Porta 4 · A', c: '#0e223d', cm: 35 },
    { l: 'Bife Diário', s: 'Porta 4 · B', c: '#0e223d', cm: 35 },
    { l: 'Esp. B-4', s: 'Porta 5 · A', c: '#1e3a8a', cm: 35 },
    { l: 'Esp. B-4', s: 'Porta 5 · B', c: '#1e3a8a', cm: 35 },
    { l: 'Praticidade', s: 'Porta 6 · A', c: '#6b21a8', cm: 35 },
    { l: 'Praticidade', s: 'Porta 6 · B', c: '#6b21a8', cm: 35 },
    { l: 'Moída & B-2', s: 'Porta 7 · A', c: '#111827', cm: 35 },
    { l: 'Moída & B-2', s: 'Porta 7 · B', c: '#111827', cm: 35 },
    { l: 'ATM Reserva', s: 'Porta 8 · A', c: '#111827', cm: 35 },
    { l: 'ATM Reserva', s: 'Porta 8 · B', c: '#111827', cm: 35 },
  ];

  const rows: RowDef[] = [
    { n: 'Linha 1', s: 'TOPO' },
    { n: 'Linha 2', s: 'OLHOS' },
    { n: 'Linha 3', s: 'CINTURÃO' },
    { n: 'Linha 4', s: 'MÉDIA' },
    { n: 'Linha 5', s: 'INFERIOR' },
    { n: 'Linha 6', s: 'BASE (VÁC)', b: 1 },
  ];

  // 6 rows × 16 cols (8 doors × 2 positions A/B)
  // L1..L5: Zero VÁC; L6 Base: 100% VÁC
  const cells: CellTuple[][] = [
    // L1 (Topo)
    [
      ['Pão de Alho', 'EAN*', 'PCT'],
      ['Queijo Coalho', 'EAN*', 'PCT'],
      ['Kit Churrasco Adonai', '3142', 'KIT'],
      ['Kit Churrasco c/Cerv', '1329', 'KIT'],
      ['Bife Filé Mignon', '5123', 'B-3'],
      ['Bife de Picanha', '805', 'B-3'],
      ['Bife de Alcatra', '5112', 'B-3'],
      ['Bife Contra Filé', '4828', 'B-3'],
      ['Bombom Alcatra', '5114', 'B-4'],
      ['Palha Lagarto', '5593', 'B-4'],
      ['Medalhão Alcatra', '5115', 'B-2'],
      ['Medalhão Mignon', '5122', 'B-2'],
      ['Moída Patinho Esp.', '5098', 'B-2'],
      ['Moída Dianteiro', '5135', 'B-2'],
      ['Alcatra Extra Limpo', '5479', 'ATM'],
      ['Filé Mignon Reserva', '3161', 'ATM'],
    ],
    // L2 (Olhos)
    [
      ['Bife Filé Mignon', '5123', 'B-3'],
      ['Bife de Picanha', '805', 'B-3'],
      ['Bife Contra Filé', '4828', 'B-3'],
      ['Bife Ancho', '4829', 'B-3'],
      ['Bife de Alcatra', '5112', 'B-3'],
      ['Bife Coxão Mole', '5092', 'B-3'],
      ['Bife de Patinho', '5100', 'B-3'],
      ['Bife Paris', '5137', 'B-3'],
      ['Stretto L.Plano', '5591', 'B-4'],
      ['Bife Borboleta', '5136', 'B-4'],
      ['Strogonoff Alcatra', '5116', 'B-2'],
      ['Strogonoff Mignon', '5121', 'B-2'],
      ['Moída Patinho Esp.', '5098', 'B-2'],
      ['Moída Pá', '5141', 'B-2'],
      ['Patinho Extra Limpo', '5478', 'ATM'],
      ['Coxão Mole Reserva', '3200', 'ATM'],
    ],
    // L3 (Cinturão)
    [
      ['Baby Beef Alcatra', '5113', 'B-3'],
      ['Bife Chorizo', '4830', 'B-3'],
      ['Bife Contra Filé', '4828', 'B-3'],
      ['Contra Filé Grill', '5480', 'B-3'],
      ['Bife de Alcatra', '5112', 'B-3'],
      ['Bife Coxão Mole', '5092', 'B-3'],
      ['Duck Beef', '5101', 'B-3'],
      ['Bife de Panela', '5106', 'B-3'],
      ['Flat Beef Cx.Mole', '5594', 'B-4'],
      ['Flan Beef', '5102', 'B-4'],
      ['Bife p/ Rolê', '5104', 'B-2'],
      ['Strogonoff de Chã', '5095', 'B-2'],
      ['Moída Dianteiro', '5135', 'B-2'],
      ['Moída Pá', '5141', 'B-2'],
      ['Medalhão Extra Limpo', '5477', 'ATM'],
      ['Strogonoff Extra Limpo', '5476', 'ATM'],
    ],
    // L4 (Média)
    [
      ['Bife de Tiras', '5483', 'B-3'],
      ['Bife Chorizo', '4830', 'B-3'],
      ['Bife Lagarto', '5103', 'B-3'],
      ['Contra Filé Grill', '5480', 'B-3'],
      ['Bife Chã Light', '5090', 'B-3'],
      ['Bife Milanesa', '5091', 'B-3'],
      ['Bife à Mineira', '5146', 'B-3'],
      ['Pá / Paleta', '5128', 'B-3'],
      ['Maminha Sanfonada', '5117', 'B-4'],
      ['Bife de Maminha', '5118', 'B-4'],
      ['Carne de Sol', '5096', 'B-2'],
      ['Bola da Pá', '5139', 'B-2'],
      ['Strog. à Francesa', '5094', 'B-2'],
      ['Strog. Pá Diant.', '5138', 'B-2'],
      ['Patinho Cubo E.L.', '5474', 'ATM'],
      ['Patinho Moído E.L.', '5473', 'ATM'],
    ],
    // L5 (Inferior)
    [
      ['C.Filé Chuleta', '5086', 'B-3'],
      ['Assado Tiras', '651', 'B-3'],
      ['Carne Esp.Churras', '5140', 'B-3'],
      ['Brochete Traz', '5093', 'B-3'],
      ['Acém / Jardineira', '5132', 'B-3'],
      ['Cubos Sopa', '5133', 'B-3'],
      ['Ossobuco', '5084', 'B-3'],
      ['Rabada E.L.', '5486', 'B-3'],
      ['Assado Campestre', '5134', 'B-4'],
      ['Músculo 1ª', '5107', 'B-4'],
      ['Peixinho Sanf.', '5142', 'B-4'],
      ['Bananinha C.Filé', '5233', 'B-2'],
      ['Moída Dianteiro', '5135', 'B-2'],
      ['Moída Pá', '5141', 'B-2'],
      ['Acém Moído E.L.', '5475', 'ATM'],
      ['Strog. Cx.Mole Res.', '3205', 'ATM'],
    ],
    // L6 (Base — 100% VÁC)
    [
      ['Costela Tiras', '3861', 'VÁC'],
      ['Costela Diant.', '5127', 'VÁC'],
      ['Picanha Traz', '5083', 'VÁC'],
      ['Picanha Maturatta', '4343', 'VÁC'],
      ['Contra Filé Peça', '152', 'VÁC'],
      ['Alcatra Peça', '136', 'VÁC'],
      ['Cx.Mole Peça', '157', 'VÁC'],
      ['Patinho Peça', '163', 'VÁC'],
      ['Maminha Maturatta', '1957', 'VÁC'],
      ['Fraldinha Bov.', '161', 'VÁC'],
      ['Cupim Bovino', '1501', 'VÁC'],
      ['Fralda Est.92', '5555', 'VÁC'],
      ['Lagarto Peça', '162', 'VÁC'],
      ['Capa de Filé', '3461', 'VÁC'],
      ['Acém Peça', '165', 'VÁC'],
      ['Pá Peça', '173', 'VÁC'],
    ],
  ];

  const board: BoardData = {
    title: `Prancha B • Bifeira Oficial 8 Portas × 2 Posições (16 Frentes × 6 Linhas)${storeLabel ? ` — ${storeLabel}` : ''}`,
    badge: '8 Portas • 16 Frentes × 6 Linhas (5,60m)',
    theme: 'theme-bov',
    cols,
    rows,
    cells,
    info: [],
  };

  board.info = [];
  return board;
}

export function formatBifeiraCommunicationBrief(
  board: BoardData,
  storeName: string,
  catalog?: CatalogItem[]
): string {
  const report = validateBifeiraGovernance(board, catalog);
  const linesOut: string[] = [];

  linesOut.push(`PLANOGRAMA & MAPA OPERACIONAL DA BIFEIRA — ${storeName.toUpperCase()}`);
  linesOut.push(
    `Estrutura: ${report.doorCount} portas · ${report.totalCols} frentes/linha × ${report.totalRows} linhas (${report.occupiedSlots}/${report.totalSlots} slots ocupados · ${report.occupancyPct}%)`
  );
  linesOut.push('');
  linesOut.push('1. CLASSIFICAÇÃO DAS LINHAS:');
  report.lines.forEach((l) => {
    linesOut.push(`- ${l.lineLabel}${l.isBase ? ' [EXCLUSIVO VÁC]' : ''}`);
  });

  linesOut.push('');
  linesOut.push('2. GRADE POR PORTA E LINHA (Porta · Posição — Linha):');
  report.slotMatrix.forEach((rowSlots, ri) => {
    const lineInfo = report.lines[ri];
    linesOut.push(`\n[${lineInfo.lineLabel}]`);
    rowSlots.forEach((slot, ci) => {
      const cell = board.cells[ri]?.[ci] || ['Vazio', '---', 'B-3'];
      const [name, code, tray] = cell;
      linesOut.push(`• ${slot.fullAddress} -> ${name} | Cód. ${code} | ${tray}`);
    });
  });

  linesOut.push('');
  linesOut.push('3. RESUMO DE OCUPAÇÃO E FRENTES POR EMBALAGEM:');
  report.trayBreakdown.forEach((tb) => {
    linesOut.push(`- ${tb.tray}: ${tb.count} frentes (${tb.pct}%)`);
  });

  linesOut.push('');
  linesOut.push('4. CONFLITOS & VALIDAÇÃO DE CAPACIDADE:');
  if (report.conflicts.length === 0) {
    linesOut.push('- Nenhum conflito detectado. Planograma 100% conforme.');
  } else {
    report.conflicts.forEach((cf) => {
      linesOut.push(`- [${cf.severity === 'error' ? 'CRÍTICO' : 'ATENÇÃO'}] ${cf.address}: ${cf.detail}`);
    });
  }

  linesOut.push('');
  linesOut.push('5. CHECKLIST CURTO DE REPOSIÇÃO / AUDITORIA (AÇOUGUE):');
  report.checklist.forEach((chk) => {
    linesOut.push(`☐ ${chk.title}: ${chk.detail}`);
  });

  return linesOut.join('\n');
}
