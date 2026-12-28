import { BoardData, BoardKey, OSTask, StoreState } from '../types';
import { analyzeBoardPlacements, buildSyncedSummaryInfo } from './boardSummarySync';
import { buildButcherTaskMap, ButcherTaskMap } from './butcherTaskMap';
import {
  evaluatePranchaBAlignment,
  getOsSourceLabel,
  isAtmCellMatch,
  PranchaBAlignmentReport,
  resolveActiveBoardKeyForOsSource,
} from './osAlignment';

export type ChainStageKey = 'bifeira' | 'resumo' | 'acougueiro' | 'os' | 'espelho';

export interface ChainStageStatus {
  key: ChainStageKey;
  label: string;
  itemsCount: number;
  frontsCount: number;
  manualCount: number;
  ok: boolean;
  detail: string;
}

export interface FullChainAlignmentReport {
  activeBoardKey: BoardKey;
  osSource: BoardKey | 'atm';
  sourceLabel: string;
  isAtmOnly: boolean;
  bovSyncWithPb: boolean;
  summarySynced: boolean;
  boardCutsCount: number;
  boardFrontsCount: number;
  manualTasksCount: number;
  extraOsOnlyCount: number;
  expectedOperationalCount: number;
  expectedOperationalFronts: number;
  missingInSummary: string[];
  extraInSummary: string[];
  missingInOs: string[];
  extraInOs: string[];
  mismatchedOsFronts: Array<{ name: string; boardFronts: number; osFronts: number }>;
  missingInButcher: string[];
  missingInMirror: string[];
  links: ChainStageStatus[];
  allAligned: boolean;
  summaryMessage: string;
  mismatches: string[];
}

function makeCutKey(code: string, name: string, tray: string): string {
  return `${code.trim()}|${name.trim()}|${tray.trim()}`;
}

function normalizeSummaryRowCutKey(row: [string, string, string, string]): string {
  const rawDesc = (row[1] || '').trim();
  const cleanName = rawDesc.replace(/\s*\([^)]*\)\s*$/g, '').trim();
  const code = (row[2] || '---').trim();
  const tray = (row[3] || 'B-3').trim();
  return `${code.toUpperCase()}|${cleanName.toUpperCase()}|${tray.toUpperCase()}`;
}

function getTargetBoard(storeState: StoreState): {
  osSource: BoardKey | 'atm';
  activeBoardKey: BoardKey;
  activeBoard: BoardData;
  bovSyncWithPb: boolean;
  isAtmOnly: boolean;
} {
  const osSource = storeState.osSource || 'pb';
  const bovSyncWithPb = storeState.bovSyncWithPb !== false;
  const activeBoardKey = resolveActiveBoardKeyForOsSource(osSource, bovSyncWithPb);
  const activeBoard = storeState.boards[activeBoardKey] || storeState.boards.pb;
  return {
    osSource,
    activeBoardKey,
    activeBoard,
    bovSyncWithPb,
    isAtmOnly: osSource === 'atm',
  };
}

export function evaluateFullChainAlignment(
  storeState: StoreState,
  precomputed?: {
    alignment?: PranchaBAlignmentReport;
    butcherTaskMap?: ButcherTaskMap;
  }
): FullChainAlignmentReport {
  const { osSource, activeBoardKey, activeBoard, bovSyncWithPb, isAtmOnly } =
    getTargetBoard(storeState);
  const osTasks: OSTask[] = storeState.osTasks || [];
  const osChecks = storeState.osChecks || {};
  const isBifeiraBoard = activeBoardKey === 'pb' || activeBoardKey === 'bov';
  const summarySynced = isBifeiraBoard
    ? storeState.summarySyncWithBoard !== false
    : false;

  const boardAnalysis = isAtmOnly
    ? analyzeBoardPlacements(activeBoard, (n, c, t, ri, ci) =>
        isAtmCellMatch(activeBoard, n, c, t, ri, ci)
      )
    : analyzeBoardPlacements(activeBoard);

  const boardCutsMap = new Map<string, { name: string; fronts: number }>();
  boardAnalysis.cuts.forEach((cut) => {
    boardCutsMap.set(cut.key, { name: cut.name, fronts: cut.fronts });
  });

  // 1. Summary (Resumo Setorial) parity against activeBoard
  const summaryRows = (
    summarySynced ? buildSyncedSummaryInfo(activeBoard) : activeBoard.info || []
  ).filter(([label]) => !(label || '').trim().toUpperCase().startsWith('TOTAL'));

  const missingInSummary: string[] = [];
  const extraInSummary: string[] = [];
  let summaryFrontsCount = 0;

  if (summarySynced && !isAtmOnly) {
    summaryFrontsCount = boardAnalysis.totalOccupiedFronts;
  } else if (summarySynced && isAtmOnly) {
    // Synced summary holds the full bifeira; ATM subset is strictly included inside it
    summaryFrontsCount = boardAnalysis.totalOccupiedFronts;
  } else {
    const summaryKeys = new Set<string>();
    summaryRows.forEach((row) => {
      summaryKeys.add(normalizeSummaryRowCutKey(row));
    });
    const fullBoardAnalysis = analyzeBoardPlacements(activeBoard);
    const fullBoardKeys = new Set<string>();
    fullBoardAnalysis.cuts.forEach((cut) => {
      fullBoardKeys.add(makeCutKey(cut.code, cut.name, cut.tray).toUpperCase());
      if (!summaryKeys.has(makeCutKey(cut.code, cut.name, cut.tray).toUpperCase())) {
        missingInSummary.push(cut.name);
      }
    });
    summaryRows.forEach((row) => {
      const k = normalizeSummaryRowCutKey(row);
      if (!fullBoardKeys.has(k)) {
        extraInSummary.push((row[1] || row[0] || 'Item').trim());
      }
    });
    summaryFrontsCount =
      missingInSummary.length === 0 && extraInSummary.length === 0
        ? boardAnalysis.totalOccupiedFronts
        : summaryRows.length;
  }

  const resumoAligned =
    missingInSummary.length === 0 &&
    extraInSummary.length === 0 &&
    (summarySynced || !isBifeiraBoard);

  // 2. OS parity against activeBoard (preserving manual OS tasks as valid additions)
  const manualTasks = osTasks.filter((t) => Boolean(t.manual));
  const nonManualTasks = osTasks.filter((t) => !t.manual);
  const manualTasksCount = manualTasks.length;
  const manualFrontsCount = manualTasks.reduce((sum, t) => sum + (Number(t.fronts) || 1), 0);

  const osCounts = new Map<string, { name: string; fronts: number }>();
  nonManualTasks.forEach((task) => {
    const k = makeCutKey(task.code || '---', task.name || '', task.tray || 'B-3');
    const existing = osCounts.get(k);
    const qty = Number(task.fronts) || 0;
    if (existing) {
      existing.fronts += qty;
    } else {
      osCounts.set(k, { name: (task.name || '').trim(), fronts: qty });
    }
  });

  const missingInOs: string[] = [];
  const mismatchedOsFronts: Array<{ name: string; boardFronts: number; osFronts: number }> = [];
  boardCutsMap.forEach((bCut, k) => {
    const osItem = osCounts.get(k);
    if (!osItem) {
      missingInOs.push(bCut.name);
    } else if (osItem.fronts !== bCut.fronts) {
      mismatchedOsFronts.push({
        name: bCut.name,
        boardFronts: bCut.fronts,
        osFronts: osItem.fronts,
      });
    }
  });

  const extraInOs: string[] = [];
  osCounts.forEach((osItem, k) => {
    if (!boardCutsMap.has(k)) {
      extraInOs.push(osItem.name);
    }
  });

  const osTotalFronts = osTasks.reduce((sum, t) => sum + (Number(t.fronts) || 0), 0);
  const extraOsOnlyCount = extraInOs.length;
  const osAligned =
    missingInOs.length === 0 &&
    extraInOs.length === 0 &&
    mismatchedOsFronts.length === 0;

  // 3. Butcher task map parity (must contain 100% of board cuts AND 100% of OS tasks)
  const alignment =
    precomputed?.alignment ||
    evaluatePranchaBAlignment(
      storeState.boards.pb,
      osTasks,
      storeState.osMeta,
      osSource,
      osChecks,
      bovSyncWithPb
    );
  const butcherTaskMap =
    precomputed?.butcherTaskMap ||
    buildButcherTaskMap(activeBoard, osTasks, storeState.osMeta, alignment, {
      isAtmOnly,
      osSource,
      bovSyncWithPb,
    });

  const butcherKeys = new Set<string>();
  let butcherFrontsCount = 0;
  let butcherManualCount = 0;
  butcherTaskMap.stages.forEach((stage) => {
    stage.tasks.forEach((t) => {
      butcherKeys.add(makeCutKey(t.code || '---', t.name || '', t.tray || 'B-3'));
      butcherFrontsCount += Number(t.fronts) || 0;
      if (t.manual) butcherManualCount += 1;
    });
  });

  const missingInButcher: string[] = [];
  boardCutsMap.forEach((bCut, k) => {
    if (!butcherKeys.has(k)) missingInButcher.push(bCut.name);
  });
  osTasks.forEach((t) => {
    const k = makeCutKey(t.code || '---', t.name || '', t.tray || 'B-3');
    if (!butcherKeys.has(k)) missingInButcher.push(t.name);
  });

  const acougueAligned =
    missingInButcher.length === 0 &&
    butcherManualCount === manualTasksCount &&
    butcherTaskMap.totalTasks === boardCutsMap.size + manualTasksCount + extraOsOnlyCount;

  // 4. Technical Mirror parity (reflects every stage task from butcherTaskMap, matching OS 1:1 when synced)
  const mirrorItemsCount = butcherTaskMap.totalTasks;
  const mirrorFrontsCount = butcherFrontsCount;
  const missingInMirror = [...missingInButcher];
  const espelhoAligned =
    missingInMirror.length === 0 &&
    mirrorItemsCount === butcherTaskMap.totalTasks &&
    mirrorFrontsCount === butcherFrontsCount &&
    osAligned;

  const expectedOperationalCount = boardCutsMap.size + manualTasksCount;
  const expectedOperationalFronts = boardAnalysis.totalOccupiedFronts + manualFrontsCount;
  const sourceLabel = getOsSourceLabel(osSource, bovSyncWithPb);

  const mismatches: string[] = [];
  if (!resumoAligned) {
    if (isBifeiraBoard && !summarySynced) {
      mismatches.push('Resumo Setorial em modo manual (pode divergir da Bifeira)');
    }
    if (missingInSummary.length > 0) {
      mismatches.push(`${missingInSummary.length} corte(s) da Bifeira ausente(s) no Resumo`);
    }
    if (extraInSummary.length > 0) {
      mismatches.push(`${extraInSummary.length} linha(s) do Resumo fora da Bifeira`);
    }
  }
  if (missingInButcher.length > 0) {
    mismatches.push(`${missingInButcher.length} item(ns) ausente(s) no Modo Açougueiro`);
  }
  if (missingInOs.length > 0) {
    mismatches.push(`${missingInOs.length} corte(s) da Bifeira ausente(s) na OS`);
  }
  if (extraInOs.length > 0) {
    mismatches.push(`${extraInOs.length} corte(s) exclusivo(s)/divergente(s) na OS`);
  }
  if (mismatchedOsFronts.length > 0) {
    mismatches.push(`${mismatchedOsFronts.length} corte(s) com contagem de frentes divergente`);
  }

  const allAligned =
    resumoAligned &&
    acougueAligned &&
    osAligned &&
    espelhoAligned;

  const manualSuffix = manualTasksCount > 0 ? ` (+${manualTasksCount} manual)` : '';
  const summaryMessage = allAligned
    ? `Cadeia 100% sincronizada: ${boardCutsMap.size} cortes${manualSuffix} · ${expectedOperationalFronts} frentes idênticas em todas as 5 etapas.`
    : `Atenção: ${mismatches.join(' • ')}. Clique em Sincronizar Cadeia para alinhar tudo.`;

  const links: ChainStageStatus[] = [
    {
      key: 'bifeira',
      label: 'Bifeira',
      itemsCount: boardCutsMap.size,
      frontsCount: boardAnalysis.totalOccupiedFronts,
      manualCount: 0,
      ok: true,
      detail: `${sourceLabel}: ${boardCutsMap.size} cortes • ${boardAnalysis.totalOccupiedFronts} frentes`,
    },
    {
      key: 'resumo',
      label: 'Resumo',
      itemsCount: summarySynced && !isAtmOnly ? boardCutsMap.size : summaryRows.length,
      frontsCount: summaryFrontsCount,
      manualCount: 0,
      ok: resumoAligned,
      detail: resumoAligned
        ? '100% espelhado com a Bifeira'
        : mismatches.find((m) => m.includes('Resumo')) || 'Resumo fora de sincronia',
    },
    {
      key: 'acougueiro',
      label: 'Açougueiro',
      itemsCount: butcherTaskMap.totalTasks,
      frontsCount: butcherFrontsCount,
      manualCount: butcherManualCount,
      ok: acougueAligned && osAligned,
      detail:
        acougueAligned && osAligned
          ? `${butcherTaskMap.totalTasks} itens${manualSuffix} • ${butcherFrontsCount} frt.`
          : 'Existem itens divergentes entre Bifeira, OS e Açougueiro',
    },
    {
      key: 'os',
      label: 'OS',
      itemsCount: osTasks.length,
      frontsCount: osTotalFronts,
      manualCount: manualTasksCount,
      ok: osAligned,
      detail: osAligned
        ? `${osTasks.length} itens${manualSuffix} • ${osTotalFronts} frt.`
        : mismatches.find((m) => m.includes('OS') || m.includes('frentes')) || 'OS desalinhada',
    },
    {
      key: 'espelho',
      label: 'Espelho',
      itemsCount: mirrorItemsCount,
      frontsCount: mirrorFrontsCount,
      manualCount: butcherManualCount,
      ok: espelhoAligned,
      detail: espelhoAligned
        ? `${mirrorItemsCount} itens espelhados • ${mirrorFrontsCount} frt.`
        : 'Espelho Técnico aguardando sincronização com a OS',
    },
  ];

  return {
    activeBoardKey,
    osSource,
    sourceLabel,
    isAtmOnly,
    bovSyncWithPb,
    summarySynced,
    boardCutsCount: boardCutsMap.size,
    boardFrontsCount: boardAnalysis.totalOccupiedFronts,
    manualTasksCount,
    extraOsOnlyCount,
    expectedOperationalCount,
    expectedOperationalFronts,
    missingInSummary,
    extraInSummary,
    missingInOs,
    extraInOs,
    mismatchedOsFronts,
    missingInButcher,
    missingInMirror,
    links,
    allAligned,
    summaryMessage,
    mismatches,
  };
}
