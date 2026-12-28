import { BoardData, BoardKey, CatalogItem, OSTask, StoreInfo, StoreState } from '../types';
import { buildButcherTaskMap, ButcherTaskMap } from './butcherTaskMap';
import {
  evaluateFullChainAlignment,
  FullChainAlignmentReport,
} from './chainAlignment';
import {
  evaluatePranchaBAlignment,
  getOsSourceLabel,
  isAtmCellMatch,
  PranchaBAlignmentReport,
  resolveActiveBoardKeyForOsSource,
} from './osAlignment';
import { computeBoardOccupancy, isCellOccupied, isPendingBoardCode } from './summaryMetrics';

export interface TechAuditCheckpoint {
  id: string;
  checkId: string;
  category: string;
  criterion: string;
  manualVerificationGuide: string;
  responsibleRoles: string;
}

export const TECH_AUDIT_CHECKPOINTS: ReadonlyArray<TechAuditCheckpoint> = [
  {
    id: 'cp_planograma_bifeira',
    checkId: 'tech_planograma_bifeira',
    category: '1. Arquitetura & Planograma',
    criterion: 'Implantação fiel das 5 pranchas e metragem linear da unidade (Prancha B / Bifeira espelhada).',
    manualVerificationGuide: 'Conferir fisicamente a ordem de colunas (Col. 1..n) e linhas de prateleira em loja.',
    responsibleRoles: 'Técnicos · Gerente G1/G2 · Encarregado',
  },
  {
    id: 'cp_zero_furos',
    checkId: 'tech_zero_furos',
    category: '2. Exposição Zero Furos',
    criterion: 'Ocupação integral do expositor sem ausências operacionais ou substituições não autorizadas.',
    manualVerificationGuide: 'Validar cada posição do Mapa de Referência; justificar em registro de campo eventual falta.',
    responsibleRoles: 'Gerente G1/G2 · Ger. Perecíveis · Encarregado',
  },
  {
    id: 'cp_ruptura_estoque',
    checkId: 'tech_ruptura_estoque',
    category: '3. Ruptura & Câmara Fria',
    criterion: 'Rupturas identificadas em aberto, confrontadas com saldo de câmara e cota de produção.',
    manualVerificationGuide: 'Assinalar em controle operacional itens em Ruptura e definir cota (Kg/Bdj) com a liderança.',
    responsibleRoles: 'Ger. Perecíveis · Encarregado · Profissional do Dia',
  },
  {
    id: 'cp_etiquetas_canaleta',
    checkId: 'tech_etiquetas_canaleta',
    category: '4. Precificação & Canaletas',
    criterion: '100% das etiquetas de porta/canaleta (98×26 mm) alinhadas à bandeja, código PLU e preço vigente.',
    manualVerificationGuide: 'Verificar etiqueta correspondente para cada frente e conferir atualização no PDV/balança.',
    responsibleRoles: 'Gerente G1/G2 · Encarregado',
  },
  {
    id: 'cp_padrao_corte_toalete',
    checkId: 'tech_padrao_corte_toalete',
    category: '5. Toalete & Padronização',
    criterion: 'Toalete Extra Limpo, espessura uniforme, sentido V/H correto e aproveitamento controlado de aparas.',
    manualVerificationGuide: 'Inspecionar bandejas B-2, B-3, B-4 e ATM quanto à apresentação, filme e peso líquido.',
    responsibleRoles: 'Encarregado · Profissional do Dia · Técnicos',
  },
  {
    id: 'cp_peps_rastreabilidade',
    checkId: 'tech_peps_rastreabilidade',
    category: '6. Frio, PEPS & Rastreabilidade',
    criterion: 'Cadeia de frio entre 0 °C e 4 °C, rotação PEPS rigorosa, lote sanitário e data de validade.',
    manualVerificationGuide: 'Auditar temperatura do expositor e conferência documental de rótulos/etiquetas de balança.',
    responsibleRoles: 'Ger. Perecíveis · Encarregado · Profissional do Dia',
  },
  {
    id: 'cp_escala_leitura_acougue',
    checkId: 'tech_escala_leitura_acougue',
    category: '7. Leitura Assistida & Escala',
    criterion: 'Entrega e leitura prática do Modo Açougueiro com o profissional responsável pelo turno.',
    manualVerificationGuide: 'Confirmar que o profissional compreendeu etapas 1–5, metas e marcação manual diária.',
    responsibleRoles: 'Técnicos · Encarregado · Profissional do Dia',
  },
  {
    id: 'cp_aceite_gerencial',
    checkId: 'tech_aceite_gerencial',
    category: '8. Homologação & Aceite',
    criterion: 'Ciência formal, validação presencial e visto conjunto da liderança da unidade no Espelho Técnico.',
    manualVerificationGuide: 'Colher assinaturas nominais de G1/G2, Gerente de Perecíveis, Encarregado e Técnicos.',
    responsibleRoles: 'Gerente G1/G2 · Ger. Perecíveis · Encarregado · Técnicos',
  },
];

export interface BoardMirrorSummary {
  key: BoardKey;
  label: string;
  title: string;
  colsCount: number;
  rowsCount: number;
  meterageCm: number;
  meterageLabel: string;
  occupiedCells: number;
  totalCells: number;
  occupancyPct: number;
  hasMainPhoto: boolean;
  extraFramesCount: number;
  pendingCodesCount: number;
}

export interface TrayDistributionItem {
  tray: string;
  fronts: number;
  pct: number;
}

export interface MirroredTaskRow {
  key: string;
  id?: string;
  stageNumber: number;
  positions: string[];
  code: string;
  name: string;
  tray: string;
  fronts: number;
  orientationShort: string;
  meta: string;
  resp: string;
  status: OSTask['status'];
  manual: boolean;
  fromOsOnly: boolean;
  needsCodeAttention: boolean;
}

export interface TechnicalMirrorReport {
  store: StoreInfo;
  osNum: string;
  osDate: string;
  osShift: string;
  gerenteNivel: 'G1' | 'G2';
  activeOsSource: BoardKey | 'atm';
  activeOsSourceLabel: string;
  activeBoardKey: BoardKey;
  activeBoard: BoardData;
  boardsSummary: BoardMirrorSummary[];
  totalProjectFronts: number;
  totalProjectMeters: string;
  totalOccupiedCells: number;
  totalCells: number;
  overallOccupancyPct: number;
  totalPhotosAttached: number;
  totalCutSheets: number;
  catalogCount: number;
  pendingCodesTotal: number;
  trayDistribution: TrayDistributionItem[];
  alignment: PranchaBAlignmentReport;
  chainAlignment: FullChainAlignmentReport;
  butcherTaskMap: ButcherTaskMap;
  mirroredTasks: MirroredTaskRow[];
  auditDoneCount: number;
  auditTotalCount: number;
  auditPct: number;
  leadershipSignedCount: number;
  isImplantationReady: boolean;
}

const BOARD_KEYS: BoardKey[] = ['pa', 'pb', 'bov', 'sui', 'ave'];

const BOARD_LABELS: Record<BoardKey, string> = {
  pa: 'Prancha A (Aves / Suínos / Peixaria)',
  pb: 'Prancha B (Expositor Principal / Bovinos)',
  bov: 'Bifeira (Bovinos Espelhada)',
  sui: 'Módulo Suínos',
  ave: 'Módulo Aves & Fracionados',
};

const TRAY_ORDER = ['B-3', 'ATM', 'B-2', 'B-4', 'VÁC', 'PCT', 'KIT'] as const;

export function buildTechnicalMirrorReport(
  store: StoreInfo,
  storeState: StoreState,
  catalog: CatalogItem[]
): TechnicalMirrorReport {
  const activeOsSource = storeState.osSource || 'pb';
  const bovSyncWithPb = storeState.bovSyncWithPb !== false;
  const activeBoardKey = resolveActiveBoardKeyForOsSource(activeOsSource, bovSyncWithPb);
  const activeBoard = storeState.boards[activeBoardKey] || storeState.boards.pb;
  const osChecks = storeState.osChecks || {};

  let totalProjectFronts = 0;
  let totalMeterageCm = 0;
  let totalOccupiedCells = 0;
  let totalCells = 0;
  let pendingCodesTotal = 0;
  let mainPhotosCount = 0;
  let extraFramesTotal = 0;

  const boardsSummary: BoardMirrorSummary[] = BOARD_KEYS.map((key) => {
    const board = storeState.boards[key];
    const occ = computeBoardOccupancy(board);
    const meterageCm = board.cols.reduce((acc, col) => acc + (Number(col.cm) || 0), 0);
    const hasMainPhoto = Boolean(storeState.photos?.[key]?.src);
    const extraFrames = (storeState.boardFrames?.[key] || []).filter((f) => Boolean(f.photo?.src));

    let pendingCodesCount = 0;
    board.cells.forEach((row) => {
      row.forEach((cell) => {
        if (isCellOccupied(cell) && isPendingBoardCode(cell[1])) {
          pendingCodesCount += 1;
        }
      });
    });

    totalProjectFronts += board.cols.length;
    totalMeterageCm += meterageCm;
    totalOccupiedCells += occ.occupied;
    totalCells += occ.total;
    pendingCodesTotal += pendingCodesCount;
    if (hasMainPhoto) mainPhotosCount += 1;
    extraFramesTotal += extraFrames.length;

    return {
      key,
      label: BOARD_LABELS[key],
      title: board.title,
      colsCount: board.cols.length,
      rowsCount: board.rows.length,
      meterageCm,
      meterageLabel: `${(meterageCm / 100).toFixed(2).replace('.', ',')} m`,
      occupiedCells: occ.occupied,
      totalCells: occ.total,
      occupancyPct: occ.percent,
      hasMainPhoto,
      extraFramesCount: extraFrames.length,
      pendingCodesCount,
    };
  });

  const bookExtrasCount = (storeState.bookExtras || []).filter((x) => Boolean(x.src)).length;
  const totalPhotosAttached = mainPhotosCount + extraFramesTotal + bookExtrasCount;
  const totalCutSheets = (storeState.cutSheets || []).length;
  const overallOccupancyPct = totalCells > 0 ? Math.round((totalOccupiedCells / totalCells) * 100) : 0;

  const trayCountMap = new Map<string, number>();
  TRAY_ORDER.forEach((t) => trayCountMap.set(t, 0));
  let boardTrayTotal = 0;

  activeBoard.cells.forEach((row, ri) => {
    row.forEach((cell, ci) => {
      if (!isCellOccupied(cell)) return;
      if (activeOsSource === 'atm' && !isAtmCellMatch(activeBoard, cell[0], cell[1], cell[2], ri, ci)) {
        return;
      }
      const tray = (cell[2] || 'B-3').trim().toUpperCase();
      trayCountMap.set(tray, (trayCountMap.get(tray) || 0) + 1);
      boardTrayTotal += 1;
    });
  });

  const trayDistribution: TrayDistributionItem[] = Array.from(trayCountMap.entries())
    .filter(([, fronts]) => fronts > 0)
    .map(([tray, fronts]) => ({
      tray,
      fronts,
      pct: boardTrayTotal > 0 ? Math.round((fronts / boardTrayTotal) * 100) : 0,
    }));

  const alignment = evaluatePranchaBAlignment(
    storeState.boards.pb,
    storeState.osTasks || [],
    storeState.osMeta,
    activeOsSource,
    osChecks,
    bovSyncWithPb
  );

  const butcherTaskMap = buildButcherTaskMap(
    activeBoard,
    storeState.osTasks || [],
    storeState.osMeta,
    alignment,
    {
      isAtmOnly: activeOsSource === 'atm',
      osSource: activeOsSource,
      bovSyncWithPb,
    }
  );

  const mirroredTasks: MirroredTaskRow[] = butcherTaskMap.stages.flatMap((stage) =>
    stage.tasks.map((t) => ({
      key: t.key,
      ...(t.id ? { id: t.id } : {}),
      stageNumber: stage.stepNumber,
      positions: t.positions,
      code: t.code,
      name: t.name,
      tray: t.tray,
      fronts: t.fronts,
      orientationShort: t.orientationShort,
      meta: t.meta,
      resp: t.resp,
      status: t.status,
      manual: Boolean(t.manual),
      fromOsOnly: Boolean(t.fromOsOnly),
      needsCodeAttention: t.needsCodeAttention,
    }))
  );

  const chainAlignment = evaluateFullChainAlignment(storeState, {
    alignment,
    butcherTaskMap,
  });

  const auditDoneCount = TECH_AUDIT_CHECKPOINTS.filter((cp) => Boolean(osChecks[cp.checkId])).length;
  const auditTotalCount = TECH_AUDIT_CHECKPOINTS.length;
  const auditPct = auditTotalCount > 0 ? Math.round((auditDoneCount / auditTotalCount) * 100) : 0;

  const leadershipSignedCount = [
    Boolean((storeState.osMeta.gerente || '').trim()) && Boolean(osChecks.align_g1),
    Boolean((storeState.osMeta.pereciveis || '').trim()) && Boolean(osChecks.align_pereciveis),
    Boolean((storeState.osMeta.encarregado || '').trim()) && Boolean(osChecks.align_encarregado),
  ].filter(Boolean).length;

  const gerenteNivel: 'G1' | 'G2' = storeState.osMeta?.gerenteNivel === 'G2' ? 'G2' : 'G1';

  return {
    store,
    osNum: storeState.osMeta.num || '---',
    osDate: storeState.osMeta.date || '',
    osShift: storeState.osMeta.shift || 'Implantação',
    gerenteNivel,
    activeOsSource,
    activeOsSourceLabel: getOsSourceLabel(activeOsSource, bovSyncWithPb),
    activeBoardKey,
    activeBoard,
    boardsSummary,
    totalProjectFronts,
    totalProjectMeters: `${(totalMeterageCm / 100).toFixed(2).replace('.', ',')} m`,
    totalOccupiedCells,
    totalCells,
    overallOccupancyPct,
    totalPhotosAttached,
    totalCutSheets,
    catalogCount: catalog.length,
    pendingCodesTotal,
    trayDistribution,
    alignment,
    chainAlignment,
    butcherTaskMap,
    mirroredTasks,
    auditDoneCount,
    auditTotalCount,
    auditPct,
    leadershipSignedCount,
    isImplantationReady:
      chainAlignment.allAligned &&
      alignment.itemsMatch &&
      leadershipSignedCount === 3 &&
      auditDoneCount === auditTotalCount,
  };
}
