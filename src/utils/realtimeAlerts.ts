import { BoardData, BoardKey, CatalogItem, OSTask } from '../types';
import { formatSlotAddress } from './bifeiraGovernance';
import { ButcherProcessTask, ButcherTaskMap } from './butcherTaskMap';
import { classifyMeatProduct, MEAT_CATEGORIES, MeatCategory } from './categoryEmoji';
import {
  buildUnifiedMasterMemory,
  getMasterCodeByExact,
  scoreMemoryMatch,
} from './masterCodeMemory';
import { isCellOccupied, isPendingBoardCode } from './summaryMetrics';

export interface StockCriticalEvaluation {
  isCritical: boolean;
  kind: 'ruptura' | 'low_stock' | null;
  reason?: string;
}

export interface CellRealtimeAlert {
  rowIndex: number;
  colIndex: number;
  slotAddress: string;
  key: string;
  name: string;
  code: string;
  tray: string;
  pendingCode: boolean;
  criticalStock: boolean;
  criticalKind: 'ruptura' | 'low_stock' | null;
  criticalReason?: string;
  hasAnyAlert: boolean;
  severity: 'critical' | 'warning' | 'ok';
}

export interface BoardRealtimeAlertsReport {
  byCoordKey: Map<string, CellRealtimeAlert>;
  criticalCutKeys: Set<string>;
  criticalReasonByCutKey: Map<string, string>;
  alerts: CellRealtimeAlert[];
  criticalStockCount: number;
  pendingCodeCount: number;
  bothCount: number;
  totalAlertSlots: number;
}

export interface ButcherTaskAlertInfo {
  pendingCode: boolean;
  criticalStock: boolean;
  criticalKind: 'ruptura' | 'low_stock' | null;
  criticalReason?: string;
  hasAnyAlert: boolean;
  severity: 'critical' | 'warning' | 'ok';
}

export interface ButcherListAlertsSummary {
  criticalStockCount: number;
  rupturaCount: number;
  lowStockCount: number;
  pendingCodeCount: number;
  bothCount: number;
  totalAlertTasks: number;
}

export interface ConsolidatedAlertSlot {
  rowIndex: number;
  colIndex: number;
  slotAddress: string;
}

export interface ConsolidatedBoardAlertItem {
  id: string;
  boardKey: BoardKey;
  boardLabel: string;
  cutKey: string;
  code: string;
  name: string;
  tray: string;
  fronts: number;
  positions: ConsolidatedAlertSlot[];
  firstRowIndex: number;
  firstColIndex: number;
  criticalStock: boolean;
  criticalKind: 'ruptura' | 'low_stock' | null;
  criticalReason?: string;
  pendingCode: boolean;
}

export interface ConsolidatedUnplacedCriticalTask {
  id?: string;
  zone: string;
  code: string;
  name: string;
  tray: string;
  fronts: number;
  criticalKind: 'ruptura' | 'low_stock';
  criticalReason: string;
  status: OSTask['status'];
}

export interface ConsolidatedBoardSummary {
  boardKey: BoardKey;
  boardLabel: string;
  criticalItemsCount: number;
  criticalFrontsCount: number;
  pendingCodeItemsCount: number;
  pendingCodeFrontsCount: number;
}

export interface ConsolidatedActiveBoardsAlertsReport {
  activeBoards: Array<{ boardKey: BoardKey; boardLabel: string }>;
  perBoard: ConsolidatedBoardSummary[];
  criticalItems: ConsolidatedBoardAlertItem[];
  pendingCodeItems: ConsolidatedBoardAlertItem[];
  unplacedCriticalTasks: ConsolidatedUnplacedCriticalTask[];
  totalCriticalItems: number;
  totalCriticalFronts: number;
  totalCriticalBoards: number;
  totalPendingCodeItems: number;
  totalPendingCodeFronts: number;
}

export interface CodeLookupPlacement {
  boardKey: BoardKey;
  boardLabel: string;
  rowIndex: number;
  colIndex: number;
  slotAddress: string;
}

export interface CodeLookupMatch {
  code: string;
  name: string;
  tray: string;
  protein: string;
  emoji: string;
  category: MeatCategory;
  categoryLabel: string;
  isRevisar: boolean;
  officialName?: string;
  inUserCatalog: boolean;
  source: 'catalog' | 'board' | 'both' | 'master';
  placements: CodeLookupPlacement[];
  criticalStock: boolean;
  criticalReason?: string;
  pendingCode: boolean;
  score: number;
}

export function buildAlertCutKey(code: string, name: string, tray: string): string {
  return `${String(code || '').trim().toUpperCase()}|${String(name || '').trim().toUpperCase()}|${String(tray || '').trim().toUpperCase()}`;
}

export function buildAlertNameTrayKey(name: string, tray: string): string {
  return `${String(name || '').trim().toUpperCase()}|${String(tray || '').trim().toUpperCase()}`;
}

export function coordKey(rowIndex: number, colIndex: number): string {
  return `${rowIndex}:${colIndex}`;
}

const CRITICAL_KEYWORD_RE = /\b(cr[ií]tic[oa]|zerad[oa]|sem\s+estoque|em\s+falta|faltando|acabou)\b/i;

/**
 * Evaluates whether an operational quantity / status signals critical stock.
 * Rule alignment:
 * - Status === 'Ruptura' is always critical.
 * - Explicit critical text ("crítico", "zerado", "sem estoque", "falta") is critical unless already marked Abastecido/Conferido.
 * - Numeric qty of 0 (any unit) or < 2 trays/units ("1", "1 bdj", "1 bandeja", "0,5 bdj") is critical unless Abastecido/Conferido.
 */
export function isCriticalStockQuantity(
  producedQty?: string,
  meta?: string,
  status?: OSTask['status']
): StockCriticalEvaluation {
  if (status === 'Ruptura') {
    return {
      isCritical: true,
      kind: 'ruptura',
      reason: 'Ruptura no balcão',
    };
  }

  const isDone = status === 'Abastecido' || status === 'Conferido';
  if (isDone) {
    return { isCritical: false, kind: null };
  }

  const candidates = [producedQty, meta]
    .map((v) => String(v || '').trim())
    .filter(Boolean);

  for (const raw of candidates) {
    if (CRITICAL_KEYWORD_RE.test(raw)) {
      return {
        isCritical: true,
        kind: 'low_stock',
        reason: 'Estoque crítico',
      };
    }

    // Parse leading decimal/integer with optional unit
    const numMatch = raw.match(/^(\d+(?:[.,]\d+)?)\s*([a-zA-Zçãõáéíóú]*)$/i);
    if (numMatch) {
      const val = Number(numMatch[1].replace(',', '.'));
      const unit = (numMatch[2] || '').toLowerCase();
      if (!Number.isNaN(val)) {
        if (val === 0) {
          return {
            isCritical: true,
            kind: 'low_stock',
            reason: 'Estoque zerado (0)',
          };
        }
        const isCountableTrayUnit =
          !unit || /^(bdj|band|bandeja|bandejas|un|und|unid|fr|frt|pc|pç|pct)$/i.test(unit);
        if (isCountableTrayUnit && val > 0 && val < 2) {
          return {
            isCritical: true,
            kind: 'low_stock',
            reason: `Saldo crítico (${raw})`,
          };
        }
      }
    }
  }

  return { isCritical: false, kind: null };
}

export function evaluateButcherTaskAlert(
  task: Pick<ButcherProcessTask, 'code' | 'status' | 'producedQty' | 'meta' | 'needsCodeAttention'>
): ButcherTaskAlertInfo {
  const pendingCode = Boolean(task.needsCodeAttention) || isPendingBoardCode(task.code);
  const stockEval = isCriticalStockQuantity(task.producedQty, task.meta, task.status);
  const criticalStock = stockEval.isCritical;
  const hasAnyAlert = pendingCode || criticalStock;
  const severity: ButcherTaskAlertInfo['severity'] = criticalStock
    ? 'critical'
    : pendingCode
      ? 'warning'
      : 'ok';

  return {
    pendingCode,
    criticalStock,
    criticalKind: stockEval.kind,
    criticalReason: stockEval.reason,
    hasAnyAlert,
    severity,
  };
}

export function summarizeButcherListAlerts(taskMap: ButcherTaskMap): ButcherListAlertsSummary {
  let criticalStockCount = 0;
  let rupturaCount = 0;
  let lowStockCount = 0;
  let pendingCodeCount = 0;
  let bothCount = 0;
  let totalAlertTasks = 0;

  for (const stage of taskMap.stages) {
    for (const task of stage.tasks) {
      const info = evaluateButcherTaskAlert(task);
      if (info.criticalStock) {
        criticalStockCount += 1;
        if (info.criticalKind === 'ruptura') rupturaCount += 1;
        else lowStockCount += 1;
      }
      if (info.pendingCode) pendingCodeCount += 1;
      if (info.criticalStock && info.pendingCode) bothCount += 1;
      if (info.hasAnyAlert) totalAlertTasks += 1;
    }
  }

  return {
    criticalStockCount,
    rupturaCount,
    lowStockCount,
    pendingCodeCount,
    bothCount,
    totalAlertTasks,
  };
}

function buildCriticalTaskLookups(osTasks: OSTask[]) {
  const taskStockByExactKey = new Map<string, StockCriticalEvaluation>();
  const taskStockByCode = new Map<string, StockCriticalEvaluation>();
  const taskStockByNameTray = new Map<string, StockCriticalEvaluation>();
  const criticalCutKeys = new Set<string>();
  const criticalReasonByCutKey = new Map<string, string>();
  const criticalTasks: Array<{ task: OSTask; evalRes: StockCriticalEvaluation }> = [];

  for (const task of osTasks) {
    const evalRes = isCriticalStockQuantity(task.producedQty, task.meta, task.status);
    if (!evalRes.isCritical) continue;

    const code = String(task.code || '---').trim() || '---';
    const name = String(task.name || '').trim();
    const tray = String(task.tray || 'B-3').trim() || 'B-3';
    const exactKey = buildAlertCutKey(code, name, tray);
    const fallbackKey = buildAlertNameTrayKey(name, tray);

    taskStockByExactKey.set(exactKey, evalRes);
    if (!isPendingBoardCode(code) && !taskStockByCode.has(code.toUpperCase())) {
      taskStockByCode.set(code.toUpperCase(), evalRes);
    }
    if (!taskStockByNameTray.has(fallbackKey)) {
      taskStockByNameTray.set(fallbackKey, evalRes);
    }
    criticalCutKeys.add(exactKey);
    criticalReasonByCutKey.set(exactKey, evalRes.reason || 'Estoque crítico');
    criticalTasks.push({ task, evalRes });
  }

  return {
    taskStockByExactKey,
    taskStockByCode,
    taskStockByNameTray,
    criticalCutKeys,
    criticalReasonByCutKey,
    criticalTasks,
  };
}

export function evaluateBoardCellAlerts(
  board: BoardData,
  osTasks: OSTask[] = []
): BoardRealtimeAlertsReport {
  const {
    taskStockByExactKey,
    taskStockByCode,
    taskStockByNameTray,
    criticalCutKeys,
    criticalReasonByCutKey,
  } = buildCriticalTaskLookups(osTasks);

  const byCoordKey = new Map<string, CellRealtimeAlert>();
  const alerts: CellRealtimeAlert[] = [];
  let criticalStockCount = 0;
  let pendingCodeCount = 0;
  let bothCount = 0;

  board.cells.forEach((row, ri) => {
    row.forEach((rawCell, ci) => {
      if (!isCellOccupied(rawCell)) return;
      const name = String(rawCell[0] || '').trim();
      const code = String(rawCell[1] || '').trim() || '---';
      const tray = String(rawCell[2] || '').trim() || 'B-3';

      const exactKey = buildAlertCutKey(code, name, tray);
      const fallbackKey = buildAlertNameTrayKey(name, tray);
      const pendingCode = isPendingBoardCode(code);
      const stockEval =
        taskStockByExactKey.get(exactKey) ||
        (!pendingCode ? taskStockByCode.get(code.toUpperCase()) : undefined) ||
        taskStockByNameTray.get(fallbackKey);
      const criticalStock = Boolean(stockEval?.isCritical);

      if (!pendingCode && !criticalStock) return;

      const slotAddress = formatSlotAddress(board, ri, ci).fullAddress;
      const item: CellRealtimeAlert = {
        rowIndex: ri,
        colIndex: ci,
        slotAddress,
        key: exactKey,
        name,
        code,
        tray,
        pendingCode,
        criticalStock,
        criticalKind: stockEval?.kind || null,
        criticalReason: stockEval?.reason,
        hasAnyAlert: true,
        severity: criticalStock ? 'critical' : 'warning',
      };

      if (criticalStock) {
        criticalStockCount += 1;
        criticalCutKeys.add(exactKey);
        if (stockEval?.reason) criticalReasonByCutKey.set(exactKey, stockEval.reason);
      }
      if (pendingCode) pendingCodeCount += 1;
      if (criticalStock && pendingCode) bothCount += 1;

      byCoordKey.set(coordKey(ri, ci), item);
      alerts.push(item);
    });
  });

  // Sort critical stock first, then pending code
  alerts.sort((a, b) => {
    if (a.criticalStock !== b.criticalStock) return a.criticalStock ? -1 : 1;
    if (a.rowIndex !== b.rowIndex) return a.rowIndex - b.rowIndex;
    return a.colIndex - b.colIndex;
  });

  return {
    byCoordKey,
    criticalCutKeys,
    criticalReasonByCutKey,
    alerts,
    criticalStockCount,
    pendingCodeCount,
    bothCount,
    totalAlertSlots: alerts.length,
  };
}

export function getActiveBoardsDescriptors(
  bovSyncWithPb = true
): Array<{ boardKey: BoardKey; boardLabel: string }> {
  const list: Array<{ boardKey: BoardKey; boardLabel: string }> = [
    { boardKey: 'pa', boardLabel: 'Prancha A' },
    {
      boardKey: 'pb',
      boardLabel: bovSyncWithPb ? 'Prancha B / Bifeira' : 'Prancha B',
    },
  ];
  if (!bovSyncWithPb) {
    list.push({ boardKey: 'bov', boardLabel: 'Bifeira' });
  }
  list.push(
    { boardKey: 'sui', boardLabel: 'Suínos' },
    { boardKey: 'ave', boardLabel: 'Aves' }
  );
  return list;
}

/**
 * Consolidates all products in ruptura / critical stock (plus pending codes)
 * across all active boards and unplaced OS tasks.
 */
export function collectActiveBoardsCriticalAlerts(
  boards: Record<BoardKey, BoardData>,
  osTasks: OSTask[] = [],
  options: { bovSyncWithPb?: boolean } = {}
): ConsolidatedActiveBoardsAlertsReport {
  const bovSyncWithPb = options.bovSyncWithPb !== false;
  const activeBoards = getActiveBoardsDescriptors(bovSyncWithPb);
  const { criticalTasks } = buildCriticalTaskLookups(osTasks);
  const matchedTaskKeys = new Set<string>();

  const criticalItems: ConsolidatedBoardAlertItem[] = [];
  const pendingCodeItems: ConsolidatedBoardAlertItem[] = [];
  const perBoard: ConsolidatedBoardSummary[] = [];

  for (const { boardKey, boardLabel } of activeBoards) {
    const board = boards[boardKey];
    if (!board) continue;

    const report = evaluateBoardCellAlerts(board, osTasks);
    const critGrouped = new Map<string, ConsolidatedBoardAlertItem>();
    const pendGrouped = new Map<string, ConsolidatedBoardAlertItem>();

    for (const alert of report.alerts) {
      if (alert.criticalStock) {
        matchedTaskKeys.add(alert.key);
        matchedTaskKeys.add(buildAlertNameTrayKey(alert.name, alert.tray));
        if (!alert.pendingCode) matchedTaskKeys.add(`CODE:${alert.code.trim().toUpperCase()}`);

        const existing = critGrouped.get(alert.key);
        if (existing) {
          existing.fronts += 1;
          existing.positions.push({
            rowIndex: alert.rowIndex,
            colIndex: alert.colIndex,
            slotAddress: alert.slotAddress,
          });
        } else {
          critGrouped.set(alert.key, {
            id: `${boardKey}::crit::${alert.key}`,
            boardKey,
            boardLabel,
            cutKey: alert.key,
            code: alert.code,
            name: alert.name,
            tray: alert.tray,
            fronts: 1,
            positions: [
              {
                rowIndex: alert.rowIndex,
                colIndex: alert.colIndex,
                slotAddress: alert.slotAddress,
              },
            ],
            firstRowIndex: alert.rowIndex,
            firstColIndex: alert.colIndex,
            criticalStock: true,
            criticalKind: alert.criticalKind,
            criticalReason: alert.criticalReason,
            pendingCode: alert.pendingCode,
          });
        }
      }

      if (alert.pendingCode) {
        const existingPend = pendGrouped.get(alert.key);
        if (existingPend) {
          existingPend.fronts += 1;
          existingPend.positions.push({
            rowIndex: alert.rowIndex,
            colIndex: alert.colIndex,
            slotAddress: alert.slotAddress,
          });
        } else {
          pendGrouped.set(alert.key, {
            id: `${boardKey}::pend::${alert.key}`,
            boardKey,
            boardLabel,
            cutKey: alert.key,
            code: alert.code,
            name: alert.name,
            tray: alert.tray,
            fronts: 1,
            positions: [
              {
                rowIndex: alert.rowIndex,
                colIndex: alert.colIndex,
                slotAddress: alert.slotAddress,
              },
            ],
            firstRowIndex: alert.rowIndex,
            firstColIndex: alert.colIndex,
            criticalStock: alert.criticalStock,
            criticalKind: alert.criticalKind,
            criticalReason: alert.criticalReason,
            pendingCode: true,
          });
        }
      }
    }

    const boardCritList = Array.from(critGrouped.values()).sort((a, b) => {
      if (a.criticalKind !== b.criticalKind) {
        return a.criticalKind === 'ruptura' ? -1 : 1;
      }
      return a.name.localeCompare(b.name, 'pt-BR');
    });
    const boardPendList = Array.from(pendGrouped.values()).sort((a, b) =>
      a.name.localeCompare(b.name, 'pt-BR')
    );

    criticalItems.push(...boardCritList);
    pendingCodeItems.push(...boardPendList);

    perBoard.push({
      boardKey,
      boardLabel,
      criticalItemsCount: boardCritList.length,
      criticalFrontsCount: report.criticalStockCount,
      pendingCodeItemsCount: boardPendList.length,
      pendingCodeFrontsCount: report.pendingCodeCount,
    });
  }

  const unplacedCriticalTasks: ConsolidatedUnplacedCriticalTask[] = [];
  for (const { task, evalRes } of criticalTasks) {
    const code = String(task.code || '---').trim() || '---';
    const name = String(task.name || '').trim();
    const tray = String(task.tray || 'B-3').trim() || 'B-3';
    const exactKey = buildAlertCutKey(code, name, tray);
    const fallbackKey = buildAlertNameTrayKey(name, tray);
    const codeKey = !isPendingBoardCode(code) ? `CODE:${code.toUpperCase()}` : '';
    if (
      matchedTaskKeys.has(exactKey) ||
      matchedTaskKeys.has(fallbackKey) ||
      (codeKey && matchedTaskKeys.has(codeKey))
    ) {
      continue;
    }
    unplacedCriticalTasks.push({
      id: task.id,
      zone: task.zone || 'Sem posição na prancha',
      code,
      name,
      tray,
      fronts: task.fronts || 1,
      criticalKind: evalRes.kind || 'low_stock',
      criticalReason: evalRes.reason || 'Estoque crítico',
      status: task.status,
    });
  }

  const totalCriticalFronts = perBoard.reduce((acc, b) => acc + b.criticalFrontsCount, 0);
  const totalCriticalBoards = perBoard.filter((b) => b.criticalItemsCount > 0).length;
  const totalPendingCodeFronts = perBoard.reduce((acc, b) => acc + b.pendingCodeFrontsCount, 0);

  return {
    activeBoards,
    perBoard,
    criticalItems,
    pendingCodeItems,
    unplacedCriticalTasks,
    totalCriticalItems: criticalItems.length + unplacedCriticalTasks.length,
    totalCriticalFronts,
    totalCriticalBoards,
    totalPendingCodeItems: pendingCodeItems.length,
    totalPendingCodeFronts,
  };
}

/**
 * Looks up products by PLU code (or name fallback) across the catalog and active boards,
 * returning board placements and real-time critical stock status.
 */
export function lookupProductByCodeQuery(
  rawQuery: string,
  catalog: CatalogItem[],
  boards: Record<BoardKey, BoardData>,
  osTasks: OSTask[] = [],
  options: { bovSyncWithPb?: boolean; limit?: number; includeMasterMemory?: boolean } = {}
): CodeLookupMatch[] {
  const q = String(rawQuery || '').trim();
  if (!q) return [];

  const bovSyncWithPb = options.bovSyncWithPb !== false;
  const includeMasterMemory = Boolean(options.includeMasterMemory);
  const limit = options.limit ?? 10;
  const activeBoards = getActiveBoardsDescriptors(bovSyncWithPb);
  const { taskStockByExactKey, taskStockByCode, taskStockByNameTray } =
    buildCriticalTaskLookups(osTasks);

  const placementsByCode = new Map<string, CodeLookupPlacement[]>();
  const placementsByNameTray = new Map<string, CodeLookupPlacement[]>();
  const boardOnlyEntries = new Map<
    string,
    { name: string; code: string; tray: string; protein: string }
  >();

  for (const { boardKey, boardLabel } of activeBoards) {
    const board = boards[boardKey];
    if (!board) continue;
    const proteinGuess =
      boardKey === 'sui' ? 'Suínos' : boardKey === 'ave' ? 'Aves' : 'Bovinos';

    board.cells.forEach((row, ri) => {
      row.forEach((cell, ci) => {
        if (!isCellOccupied(cell)) return;
        const name = String(cell[0] || '').trim();
        const code = String(cell[1] || '').trim() || '---';
        const tray = String(cell[2] || '').trim() || 'B-3';
        const placement: CodeLookupPlacement = {
          boardKey,
          boardLabel,
          rowIndex: ri,
          colIndex: ci,
          slotAddress: formatSlotAddress(board, ri, ci).fullAddress,
        };

        if (!isPendingBoardCode(code)) {
          const ck = code.toUpperCase();
          const list = placementsByCode.get(ck) || [];
          list.push(placement);
          placementsByCode.set(ck, list);
        }
        const ntKey = buildAlertNameTrayKey(name, tray);
        const ntList = placementsByNameTray.get(ntKey) || [];
        ntList.push(placement);
        placementsByNameTray.set(ntKey, ntList);

        const boardEntryKey = `${code.toUpperCase()}|${ntKey}`;
        if (!boardOnlyEntries.has(boardEntryKey)) {
          boardOnlyEntries.set(boardEntryKey, { name, code, tray, protein: proteinGuess });
        }
      });
    });
  }

  const seenKeys = new Set<string>();
  const results: CodeLookupMatch[] = [];

  const pushCandidate = (
    item: {
      c: string;
      n: string;
      t: string;
      p: string;
      officialName?: string;
      isRevisar?: boolean;
      category?: MeatCategory;
      emoji?: string;
    },
    originKind: 'catalog' | 'board' | 'master'
  ) => {
    const codeClean = item.c.trim() || '---';
    const nameClean = item.n.trim();
    const trayClean = item.t.trim() || 'B-3';

    const officialFallback =
      item.officialName ??
      (!isPendingBoardCode(codeClean) ? getMasterCodeByExact(codeClean)?.name : undefined);
    const classified = classifyMeatProduct(nameClean, item.p);
    const category = item.category ?? classified.category;
    const catMeta = MEAT_CATEGORIES[category];
    const emoji = item.emoji ?? catMeta.emoji;
    const officialRevisar = officialFallback
      ? classifyMeatProduct(officialFallback).isRevisar
      : false;
    const isRevisar = Boolean(item.isRevisar || classified.isRevisar || officialRevisar);

    const baseScore = scoreMemoryMatch(
      q,
      codeClean,
      nameClean,
      officialFallback,
      `${category} ${catMeta.label}`
    );
    if (baseScore <= 0) return;

    const dedupeKey = !isPendingBoardCode(codeClean)
      ? `CODE:${codeClean.toUpperCase()}`
      : `NT:${buildAlertNameTrayKey(nameClean, trayClean)}`;
    if (seenKeys.has(dedupeKey)) return;
    seenKeys.add(dedupeKey);

    const codePlacements = !isPendingBoardCode(codeClean)
      ? placementsByCode.get(codeClean.toUpperCase()) || []
      : [];
    const ntPlacements = placementsByNameTray.get(buildAlertNameTrayKey(nameClean, trayClean)) || [];
    const placements = codePlacements.length > 0 ? codePlacements : ntPlacements;

    const exactKey = buildAlertCutKey(codeClean, nameClean, trayClean);
    const stockEval =
      taskStockByExactKey.get(exactKey) ||
      (!isPendingBoardCode(codeClean) ? taskStockByCode.get(codeClean.toUpperCase()) : undefined) ||
      taskStockByNameTray.get(buildAlertNameTrayKey(nameClean, trayClean));

    const source: CodeLookupMatch['source'] =
      originKind === 'catalog'
        ? placements.length > 0
          ? 'both'
          : 'catalog'
        : originKind === 'board'
          ? 'board'
          : 'master';

    // Prioridade: correspondência em prancha/catálogo ativo desempata à frente da base bruta
    const tieBoost = source === 'both' ? 20 : source === 'catalog' ? 12 : source === 'board' ? 10 : 0;

    results.push({
      code: codeClean,
      name: nameClean,
      tray: trayClean,
      protein: item.p || catMeta.proteinGroup,
      emoji,
      category,
      categoryLabel: catMeta.label,
      isRevisar,
      officialName: officialFallback,
      inUserCatalog: originKind === 'catalog',
      source,
      placements,
      criticalStock: Boolean(stockEval?.isCritical),
      criticalReason: stockEval?.reason,
      pendingCode: isPendingBoardCode(codeClean),
      score: baseScore + tieBoost,
    });
  };

  for (const catItem of catalog) {
    pushCandidate(catItem, 'catalog');
  }
  for (const bItem of boardOnlyEntries.values()) {
    pushCandidate({ c: bItem.code, n: bItem.name, t: bItem.tray, p: bItem.protein }, 'board');
  }
  if (includeMasterMemory) {
    const unified = buildUnifiedMasterMemory(catalog);
    for (const mItem of unified) {
      if (mItem.inUserCatalog) continue;
      pushCandidate(
        {
          c: mItem.c,
          n: mItem.n,
          t: mItem.t,
          p: mItem.p,
          officialName: mItem.officialName,
          isRevisar: mItem.isRevisar,
          category: mItem.category,
          emoji: mItem.emoji,
        },
        'master'
      );
    }
  }

  results.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.name.localeCompare(b.name, 'pt-BR');
  });

  return results.slice(0, limit);
}

