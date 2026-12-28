import React, { useMemo, useState } from 'react';
import { detectTrayByName } from '../data/adonaiData';
import { BoardData, BoardKey, CatalogItem, OSMeta, OSTask, StoreInfo } from '../types';
import { BifeiraVisualCell, buildBifeiraVisualMap } from '../utils/bifeiraVisualMap';
import { analyzeBoardPlacements } from '../utils/boardSummarySync';
import {
  buildButcherTaskMap,
  ButcherStageId,
  classifyTrayToStage,
} from '../utils/butcherTaskMap';
import { ChainStageKey, FullChainAlignmentReport } from '../utils/chainAlignment';
import {
  getOsSourceLabel,
  isAtmCellMatch,
  OS_CHECKLIST_ITEMS,
  OS_MANUAL_SIGN_TOPICS,
  PranchaBAlignmentReport,
  SUPERVISION_ROLE_GUIDE,
} from '../utils/osAlignment';
import { isPendingBoardCode } from '../utils/summaryMetrics';
import { BifeiraVisualMap } from './BifeiraVisualMap';
import { ChainAlignmentStrip } from './ChainAlignmentStrip';

interface OrderOfServiceProps {
  store: StoreInfo;
  osMeta: OSMeta;
  osTasks: OSTask[];
  osChecks: Record<string, boolean>;
  alignment: PranchaBAlignmentReport;
  chainAlignment?: FullChainAlignmentReport;
  catalog: CatalogItem[];
  alignedBoard?: BoardData;
  osSource?: BoardKey | 'atm';
  bovSyncWithPb?: boolean;
  onMetaChange: (next: OSMeta) => void;
  onTasksChange: (next: OSTask[]) => void;
  onToggleCheck: (id: string, checked: boolean) => void;
  onGenerateOS: (mode: BoardKey | 'atm') => void;
  onSyncAllViews?: () => void;
  onNavigateChainStage?: (stage: ChainStageKey) => void;
  onGoToPranchaB: () => void;
  onGoToButcherList?: () => void;
  onGoToTechMirror?: () => void;
  onGoToLabels?: () => void;
  onPrint?: () => void;
  onExportPdf?: () => void;
}

const SOURCE_LABELS: Record<BoardKey | 'atm', string> = {
  pa: 'Prancha A',
  pb: 'Prancha B',
  atm: 'Só ATM & Moída (Prancha B)',
  bov: 'Bifeira (Bovinos)',
  sui: 'Suínos',
  ave: 'Aves',
};

const MAX_OS_ROWS_PER_A4 = 20;

const STAGE_ORDER: Record<ButcherStageId, number> = {
  'etapa-1-abertura': 1,
  'etapa-2-base-vacuo': 2,
  'etapa-3-bifeira': 3,
  'etapa-4-especiais-praticos': 4,
  'etapa-5-atm-conferencia': 5,
};

const STAGE_SHORT_META: Record<
  ButcherStageId,
  { code: string; label: string; owners: string; color: string }
> = {
  'etapa-1-abertura': {
    code: 'E1',
    label: 'Abertura & Auditoria',
    owners: 'G1/G2 · Perecíveis · Encarregado',
    color: '#0e223d',
  },
  'etapa-2-base-vacuo': {
    code: 'E2',
    label: 'Base Vácuo / PCT / KIT',
    owners: 'Encarregado · Açougueiro',
    color: '#92400e',
  },
  'etapa-3-bifeira': {
    code: 'E3',
    label: 'Bifeira Diária (B-3)',
    owners: 'Açougueiro · Encarregado',
    color: '#1e3a8a',
  },
  'etapa-4-especiais-praticos': {
    code: 'E4',
    label: 'Especiais (B-4) & B-2',
    owners: 'Açougueiro · Perecíveis',
    color: '#991b1b',
  },
  'etapa-5-atm-conferencia': {
    code: 'E5',
    label: 'ATM Extra Limpo & Entrega',
    owners: 'Encarregado · Perecíveis · G1/G2',
    color: '#111827',
  },
};

const TRAY_COLUMNS = ['ATM', 'B-2', 'B-3', 'B-4', 'VÁC', 'PCT', 'KIT'] as const;

const TRAY_STAGE_LABEL: Record<(typeof TRAY_COLUMNS)[number], string> = {
  ATM: 'E5',
  'B-2': 'E4',
  'B-3': 'E3',
  'B-4': 'E4',
  VÁC: 'E2',
  PCT: 'E2',
  KIT: 'E2',
};

const taskRowKeys = new WeakMap<OSTask, string>();
let nextTaskRowSeq = 1;

function getTaskRowKey(task: OSTask): string {
  let key = taskRowKeys.get(task);
  if (!key) {
    key = `os-task-${nextTaskRowSeq++}`;
    taskRowKeys.set(task, key);
  }
  return key;
}

function buildCutMatchKey(code: string, name: string, tray: string): string {
  return `${code.trim()}|${name.trim()}|${tray.trim()}`;
}

/**
 * Distributes rows evenly across the minimum number of A4 pages so the final
 * continuation sheet never ends up sparsely populated (e.g. 78 items -> 20,20,19,19).
 */
function balancedChunkRows<T>(items: T[], maxPerPage: number): T[][] {
  if (items.length === 0) return [[]];
  const pageCount = Math.ceil(items.length / maxPerPage);
  const baseSize = Math.floor(items.length / pageCount);
  const remainder = items.length % pageCount;
  const chunks: T[][] = [];
  let cursor = 0;
  for (let p = 0; p < pageCount; p += 1) {
    const size = baseSize + (p < remainder ? 1 : 0);
    chunks.push(items.slice(cursor, cursor + size));
    cursor += size;
  }
  return chunks;
}

export const OrderOfService: React.FC<OrderOfServiceProps> = ({
  store,
  osMeta,
  osTasks,
  osChecks,
  alignment,
  chainAlignment,
  catalog,
  alignedBoard,
  osSource = 'pb',
  bovSyncWithPb = true,
  onMetaChange,
  onTasksChange,
  onToggleCheck,
  onGenerateOS,
  onSyncAllViews,
  onNavigateChainStage,
  onGoToPranchaB,
  onGoToButcherList,
  onGoToTechMirror,
  onGoToLabels,
  onPrint,
  onExportPdf,
}) => {
  const [filter, setFilter] = useState<string>('ALL');
  const [highlightedCutKey, setHighlightedCutKey] = useState<string | null>(null);
  const [penBlankMode, setPenBlankMode] = useState<boolean>(true);

  const counts = {
    'B-2': 0,
    'B-3': 0,
    'B-4': 0,
    ATM: 0,
    VÁC: 0,
    PCT: 0,
    KIT: 0,
  };
  const cutCountsByTray: Record<(typeof TRAY_COLUMNS)[number], number> = {
    ATM: 0,
    'B-2': 0,
    'B-3': 0,
    'B-4': 0,
    VÁC: 0,
    PCT: 0,
    KIT: 0,
  };
  let totalFronts = 0;
  let rupturaCount = 0;
  let prodCount = 0;
  let doneCount = 0;
  osTasks.forEach((t) => {
    const qty = Number(t.fronts) || 0;
    totalFronts += qty;
    if (t.tray in counts) {
      counts[t.tray as keyof typeof counts] += qty;
      cutCountsByTray[t.tray as (typeof TRAY_COLUMNS)[number]] += 1;
    }
    if (t.status === 'Ruptura') rupturaCount += 1;
    else if (t.status === 'Em Produção') prodCount += 1;
    else if (t.status === 'Conferido' || t.status === 'Abastecido') doneCount += 1;
  });

  const gerenteNivel: 'G1' | 'G2' = osMeta.gerenteNivel === 'G2' ? 'G2' : 'G1';

  const atmCellFilter = useMemo(() => {
    if (!alignedBoard || osSource !== 'atm') return undefined;
    return (cell: [string, string, string], ri: number, ci: number) =>
      isAtmCellMatch(alignedBoard, cell[0], cell[1], cell[2], ri, ci);
  }, [alignedBoard, osSource]);

  const placementAnalysis = useMemo(() => {
    if (!alignedBoard) return null;
    if (atmCellFilter) {
      return analyzeBoardPlacements(alignedBoard, (name, code, tray, ri, ci) =>
        atmCellFilter([name, code, tray], ri, ci)
      );
    }
    return analyzeBoardPlacements(alignedBoard);
  }, [alignedBoard, atmCellFilter]);

  // Exact live position lookup by cut key so stale saved zone text never diverges from the map
  const liveCutByKey = useMemo(() => {
    const map = new Map<
      string,
      { zoneLabel: string; orientationShort: string; fronts: number }
    >();
    placementAnalysis?.cuts.forEach((cut) => {
      const desc =
        cut.fronts > 1 ? `${cut.zoneLabel} (${cut.orientationShort})` : cut.zoneLabel;
      map.set(cut.key, {
        zoneLabel: desc,
        orientationShort: cut.orientationShort,
        fronts: cut.fronts,
      });
    });
    return map;
  }, [placementAnalysis]);

  const visualModel = useMemo(() => {
    if (!alignedBoard) return null;
    return buildBifeiraVisualMap(alignedBoard, osTasks, {
      cellFilter: atmCellFilter,
    });
  }, [alignedBoard, osTasks, atmCellFilter]);

  const taskMap = useMemo(() => {
    if (!alignedBoard) return null;
    return buildButcherTaskMap(alignedBoard, osTasks, osMeta, alignment, {
      cellFilter: atmCellFilter,
      isAtmOnly: osSource === 'atm',
      osSource,
      bovSyncWithPb,
    });
  }, [alignedBoard, osTasks, osMeta, alignment, atmCellFilter, osSource, bovSyncWithPb]);

  const updateMetaField = <K extends keyof OSMeta>(field: K, value: OSMeta[K]) => {
    onMetaChange({ ...osMeta, [field]: value });
  };

  const addManualTask = () => {
    const uid = `man_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    onTasksChange([
      {
        id: uid,
        zone: 'Geral (Manual)',
        code: '---',
        name: 'Nova Tarefa',
        tray: 'B-2',
        fronts: 1,
        meta: '',
        resp: osMeta.acougueiro || '',
        status: 'Em Aberto',
        manual: true,
      },
      ...osTasks,
    ]);
  };

  const clearDoneTasks = () => {
    onTasksChange(osTasks.filter((t) => t.status !== 'Conferido'));
  };

  const updateTask = (idx: number, patch: Partial<OSTask>) => {
    const next = osTasks.map((t, i) => {
      if (i !== idx) return t;
      const prevKey = getTaskRowKey(t);
      const updated = { ...t, ...patch };
      taskRowKeys.set(updated, prevKey);
      return updated;
    });
    onTasksChange(next);
  };

  const updateTaskCode = (idx: number, code: string) => {
    const found = catalog.find((x) => x.c.toLowerCase() === code.trim().toLowerCase());
    if (found) {
      updateTask(idx, { code, name: found.n, tray: found.t });
    } else {
      updateTask(idx, { code });
    }
  };

  const updateTaskName = (idx: number, name: string) => {
    const target = osTasks[idx];
    if (target?.manual && (!target.code || target.code === '---')) {
      updateTask(idx, { name, tray: detectTrayByName(name) });
    } else {
      updateTask(idx, { name });
    }
  };

  const deleteTask = (idx: number) => {
    onTasksChange(osTasks.filter((_, i) => i !== idx));
  };

  const orderedFilteredTasks = useMemo(() => {
    const rows = osTasks
      .map((t, idx) => {
        const stageId = classifyTrayToStage(t.tray || 'B-3', Boolean(t.manual));
        const cutMatchKey = buildCutMatchKey(
          t.code || '---',
          t.name || '',
          t.tray || 'B-3'
        );
        const liveCut = !t.manual ? liveCutByKey.get(cutMatchKey) : undefined;
        return {
          t,
          idx,
          rowKey: getTaskRowKey(t),
          stageId,
          cutMatchKey,
          displayZone: liveCut?.zoneLabel || t.zone,
        };
      })
      .filter(({ t }) => filter === 'ALL' || t.tray === filter);

    return rows.sort((a, b) => {
      const stageDiff = STAGE_ORDER[a.stageId] - STAGE_ORDER[b.stageId];
      if (stageDiff !== 0) return stageDiff;
      return a.idx - b.idx;
    });
  }, [osTasks, filter, liveCutByKey]);

  const taskPages = useMemo(
    () => balancedChunkRows(orderedFilteredTasks, MAX_OS_ROWS_PER_A4),
    [orderedFilteredTasks]
  );

  // Sheet 1 (Cover & Map) + Sheet 2 (Daily Schedule & Integrity Audit, if board exists) + taskPages + Final Sheet (Sign-off)
  const hasSimulationSheet = Boolean(taskMap && visualModel);
  const totalSheets = 1 + (hasSimulationSheet ? 1 : 0) + taskPages.length + 1;
  const firstItemsSheetNum = hasSimulationSheet ? 3 : 2;

  const handleVisualCellClick = (cell: BifeiraVisualCell) => {
    if (!cell.occupied || penBlankMode) return;
    if (filter !== 'ALL' && filter !== cell.tray) {
      setFilter('ALL');
    }
    setHighlightedCutKey(cell.key);
    requestAnimationFrame(() => {
      const targetRow = document.querySelector<HTMLElement>(
        `[data-os-cut-key="${CSS.escape(cell.key)}"]`
      );
      targetRow?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  };

  const leadershipGuide = useMemo(
    () =>
      SUPERVISION_ROLE_GUIDE.filter(
        (s) => s.id === 'gerencia' || s.id === 'pereciveis' || s.id === 'encarregado'
      ),
    []
  );

  const mapGaps = visualModel?.gapCount ?? 0;
  const mapRuleConflicts = visualModel?.ruleConflictCount ?? 0;
  const mapPendingCodeFronts = visualModel?.pendingCodeCount ?? 0;
  const mapPendingCodeCuts =
    placementAnalysis?.cuts.filter((c) => isPendingBoardCode(c.code)).length ?? 0;
  const mapFronts = placementAnalysis?.totalOccupiedFronts ?? totalFronts;
  const mapCuts = placementAnalysis?.uniqueCutsCount ?? osTasks.length;
  const stageTotalFronts = taskMap?.allTasksFronts ?? totalFronts;
  const stageTotalCuts = taskMap?.totalTasks ?? osTasks.length;
  const cutsSynced = mapCuts === osTasks.filter((t) => !t.manual).length;
  const frontsSynced = mapFronts === totalFronts && stageTotalFronts === totalFronts;
  const osPendingCodeCuts = osTasks.filter((t) => !t.manual && isPendingBoardCode(t.code)).length;
  const formatMixPct = (qty: number): string => {
    if (totalFronts <= 0 || qty <= 0) return '0%';
    const pct = (qty / totalFronts) * 100;
    return `${pct.toFixed(1).replace('.', ',')}%`;
  };

  return (
    <div className="os-container is-multi-a4" data-testid="order-of-service">
      {/* Screen-only Navigation & Controls */}
      <section className="os-doc-role-bar no-print" aria-label="Fluxo dos 3 documentos operacionais">
        <div className="os-doc-role-steps">
          <div className="os-doc-pill is-current" aria-current="page">
            <span>1. Ordem de Serviço (Atual)</span>
            <small>Planograma do Cotidiano • {totalSheets} Folhas A4</small>
          </div>
          <span className="os-doc-arrow" aria-hidden="true">
            →
          </span>
          {onGoToButcherList && (
            <button
              type="button"
              className="os-doc-pill is-link"
              onClick={onGoToButcherList}
              title="Abrir Modo Açougueiro para controle operacional diário"
            >
              <span>2. Modo Açougueiro</span>
              <small>Guia de Execução da Bifeira</small>
            </button>
          )}
          <span className="os-doc-arrow" aria-hidden="true">
            →
          </span>
          {onGoToTechMirror && (
            <button
              type="button"
              className="os-doc-pill is-link"
              onClick={onGoToTechMirror}
              title="Abrir Espelho Técnico (Padrão Premium)"
            >
              <span>3. Espelho Técnico</span>
              <small>Padrão Premium • Referência</small>
            </button>
          )}
        </div>
        <div className="os-doc-export-actions">
          <div className="pen-mode-switch" role="group" aria-label="Modo do documento">
            <button
              type="button"
              className={`pen-mode-btn ${penBlankMode ? 'is-active' : ''}`}
              onClick={() => setPenBlankMode(true)}
              title="Exibe o documento limpo, sem botões automáticos, pronto para acompanhamento e preenchimento à caneta"
            >
              ✍️ Guia p/ Caneta
            </button>
            <button
              type="button"
              className={`pen-mode-btn ${!penBlankMode ? 'is-active' : ''}`}
              onClick={() => setPenBlankMode(false)}
              title="Exibe os controles digitais para editar itens, vistos e responsáveis no aplicativo"
            >
              💻 Painel Digital
            </button>
          </div>
          <button type="button" className="btn btn-pb" onClick={onGoToPranchaB}>
            🥩 Ver {getOsSourceLabel(osSource, bovSyncWithPb)}
          </button>
          {onGoToLabels && (
            <button type="button" className="btn btn-gold" onClick={onGoToLabels}>
              🏷️ Etiquetas
            </button>
          )}
          {onExportPdf && (
            <button type="button" className="btn btn-pdf" onClick={onExportPdf}>
              📄 PDF ({totalSheets} A4)
            </button>
          )}
          {onPrint && (
            <button type="button" className="btn btn-print" onClick={onPrint}>
              🖨️ Imprimir ({totalSheets} A4)
            </button>
          )}
        </div>
      </section>

      {chainAlignment && (
        <div className="no-print" style={{ marginBottom: '8px' }}>
          <ChainAlignmentStrip
            chain={chainAlignment}
            activeStage="os"
            onNavigate={onNavigateChainStage}
            onSyncAll={onSyncAllViews || (() => onGenerateOS('pb'))}
          />
        </div>
      )}

      {!penBlankMode && (
        <div className="os-controls no-print" style={{ marginBottom: '8px' }}>
          <div className="bar-group">
            <button type="button" className="btn btn-pa" onClick={() => onGenerateOS('pa')}>
              📏 OS Prancha A
            </button>
            <button type="button" className="btn btn-pb" onClick={() => onGenerateOS('pb')}>
              🥩 OS Prancha B
            </button>
            <button type="button" className="btn btn-green" onClick={() => onGenerateOS('atm')}>
              ⬛ Só ATM &amp; Moída
            </button>
            <button type="button" className="btn btn-bov" onClick={() => onGenerateOS('bov')}>
              🐂 OS Bifeira (Bovinos)
            </button>
            <button type="button" className="btn btn-sui" onClick={() => onGenerateOS('sui')}>
              🐷 OS Suínos
            </button>
            <button type="button" className="btn btn-ave" onClick={() => onGenerateOS('ave')}>
              🐔 OS Aves
            </button>
            <button type="button" className="btn" onClick={addManualTask}>
              ➕ Manual
            </button>
            <button type="button" className="btn" onClick={clearDoneTasks}>
              🧹 Limpar Conferidos
            </button>
          </div>
          <select
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            aria-label="Filtrar por embalagem"
          >
            <option value="ALL">Todas Embalagens</option>
            <option value="ATM">Só ATM</option>
            <option value="B-2">Só B-2</option>
            <option value="B-3">Só B-3</option>
            <option value="B-4">Só B-4</option>
            <option value="VÁC">Só Vácuo</option>
            <option value="PCT">Só PCT</option>
            <option value="KIT">Só KIT</option>
          </select>
        </div>
      )}

      {/* Screen-only Metadata Editor for Management (Digital Mode Only) */}
      {!penBlankMode && (
        <div className="os-meta-grid no-print" style={{ marginBottom: '12px' }}>
          <div className="os-field">
            <label htmlFor="os-num">Protocolo / Nº OS</label>
            <input
              id="os-num"
              type="text"
              value={osMeta.num}
              onChange={(e) => updateMetaField('num', e.target.value)}
            />
          </div>
          <div className="os-field">
            <label htmlFor="os-date">Data do Planejamento</label>
            <input
              id="os-date"
              type="date"
              value={osMeta.date}
              onChange={(e) => updateMetaField('date', e.target.value)}
            />
          </div>
          <div className="os-field">
            <label htmlFor="os-shift">Turno Operacional</label>
            <select
              id="os-shift"
              value={osMeta.shift}
              onChange={(e) => updateMetaField('shift', e.target.value)}
            >
              <option>Manhã • Abertura</option>
              <option>Tarde • Reposição</option>
              <option>FDS / Churrasco</option>
              <option>Implantação</option>
            </select>
          </div>
          <div className="os-field">
            <label htmlFor="os-g1">Gerente da Loja ({gerenteNivel})</label>
            <div className="os-gerente-row">
              <select
                aria-label="Nível da Gerência (G1 ou G2)"
                className="os-nivel-select"
                value={gerenteNivel}
                onChange={(e) => updateMetaField('gerenteNivel', e.target.value as 'G1' | 'G2')}
              >
                <option value="G1">G1</option>
                <option value="G2">G2</option>
              </select>
              <input
                id="os-g1"
                type="text"
                placeholder={`Nome do Gerente ${gerenteNivel}`}
                value={osMeta.gerente}
                onChange={(e) => updateMetaField('gerente', e.target.value)}
              />
            </div>
          </div>
          <div className="os-field">
            <label htmlFor="os-pereciveis">Gerente de Perecíveis</label>
            <input
              id="os-pereciveis"
              type="text"
              placeholder="Nome do Ger. de Perecíveis"
              value={osMeta.pereciveis}
              onChange={(e) => updateMetaField('pereciveis', e.target.value)}
            />
          </div>
          <div className="os-field">
            <label htmlFor="os-encarregado">Encarregado do Açougue</label>
            <input
              id="os-encarregado"
              type="text"
              placeholder="Nome do Encarregado"
              value={osMeta.encarregado}
              onChange={(e) => updateMetaField('encarregado', e.target.value)}
            />
          </div>
          <div className="os-field">
            <label htmlFor="os-acougueiro">Profissional Resp. do Dia</label>
            <input
              id="os-acougueiro"
              type="text"
              placeholder="Açougueiro responsável"
              value={osMeta.acougueiro}
              onChange={(e) => updateMetaField('acougueiro', e.target.value)}
            />
          </div>
          <div className="os-field">
            <label htmlFor="os-obs">Orientações p/ Gerência &amp; Equipe</label>
            <input
              id="os-obs"
              type="text"
              placeholder="Prioridades, avisos de câmara fria ou decisões do turno"
              value={osMeta.obs}
              onChange={(e) => updateMetaField('obs', e.target.value)}
            />
          </div>
        </div>
      )}

      {/* ==================== FOLHA 1 DE N (A4) — PLANEJAMENTO GERENCIAL & MAPA ==================== */}
      <article
        className={`a4-doc-sheet a4-os-sheet ${penBlankMode ? 'is-pen-blank' : ''}`}
        data-a4-page={1}
      >
        <div className="os-header a4-compact-hdr is-os-cover">
          <div className="os-hdr-left">
            <span className="os-hdr-kicker">
              ADONAI SUPERMERCADOS • DOCUMENTO OFICIAL DO GERENTE &amp; ENCARREGADO
            </span>
            <h2>ORDEM DE SERVIÇO — PLANOGRAMA DO COTIDIANO</h2>
            <p>
              <b>{store.name}</b> • Protocolo <b>{osMeta.num || 'OS'}</b> • {store.addr} • Escopo:{' '}
              <b>{SOURCE_LABELS[osSource]}</b>
            </p>
          </div>
          <div className="os-hdr-right">
            <strong>Folha 1 de {totalSheets} (A4)</strong>
            <span>
              Data: {(!penBlankMode && osMeta.date) || '____/____/____'} • {osMeta.shift}
            </span>
            <span className="os-hdr-tech">Técnicos: Jobson Alves · Kadu Oliveira</span>
          </div>
        </div>

        {/* Executive KPI strip for Management */}
        <section className="tech-kpi-grid is-a4-tight" aria-label="Resumo executivo da OS">
          <div className="tech-kpi-box">
            <span>Escopo Planejado</span>
            <strong>
              {osTasks.length} cortes · {totalFronts} frt.
            </strong>
            <small>{getOsSourceLabel(osSource, bovSyncWithPb)}</small>
          </div>
          <div className={`tech-kpi-box ${mapGaps > 0 ? 'is-alert-box' : 'is-gold-ok'}`}>
            <span>Integridade do Mapa</span>
            <strong>
              {mapGaps === 0 ? '0 furos · 100%' : `${mapGaps} furo(s)`}
            </strong>
            <small>
              {mapRuleConflicts === 0 && mapPendingCodeCuts === 0
                ? 'Sem divergências no balcão'
                : `${mapRuleConflicts} alerta(s) base · ${mapPendingCodeCuts} corte(s) sem cód. (${mapPendingCodeFronts} frt.)`}
            </small>
          </div>
          <div className={`tech-kpi-box ${rupturaCount > 0 ? 'is-alert-box' : ''}`}>
            <span>Execução / Rupturas</span>
            <strong>{rupturaCount} em ruptura</strong>
            <small>
              {prodCount} em prod. • {doneCount}/{osTasks.length} concluídos
            </small>
          </div>
          <div className="tech-kpi-box" data-testid="os-alignment-panel">
            <span>Alinhamento Liderança</span>
            <strong data-testid="os-overall-alignment">
              {alignment.fullyAligned
                ? '✓ Homologado'
                : `${alignment.leadership.alignedCheckCount}/3 vistos`}
            </strong>
            <small data-testid="os-pb-sync-status">
              {alignment.itemsMatch && cutsSynced && frontsSynced
                ? '✓ Alinhada à Bifeira'
                : '⚠ Verificar alinhamento'}
            </small>
          </div>
        </section>

        {/* People Involved Card */}
        <section className="os-people-card" aria-label="Equipe e responsáveis envolvidos">
          <div className="os-people-hdr">
            <strong>👥 EQUIPE &amp; ENVOLVIDOS NESTA ORDEM DE SERVIÇO</strong>
            <span>Para ciência conjunta da Gerência, Encarregado e Açougueiros</span>
          </div>
          <div className="os-people-grid">
            <div className="os-person-box">
              <span>Gerência ({gerenteNivel})</span>
              <strong className="os-person-line">{osMeta.gerente?.trim() || '\u00a0'}</strong>
              <small>
                {!penBlankMode && alignment.leadership.g1Ready ? '✓ Ciente' : 'Visto: ______'}
              </small>
            </div>
            <div className="os-person-box">
              <span>Ger. Perecíveis</span>
              <strong className="os-person-line">{osMeta.pereciveis?.trim() || '\u00a0'}</strong>
              <small>
                {!penBlankMode && alignment.leadership.pereciveisReady
                  ? '✓ Ciente'
                  : 'Visto: ______'}
              </small>
            </div>
            <div className="os-person-box">
              <span>Encarregado</span>
              <strong className="os-person-line">{osMeta.encarregado?.trim() || '\u00a0'}</strong>
              <small>
                {!penBlankMode && alignment.leadership.encarregadoReady
                  ? '✓ Ciente'
                  : 'Visto: ______'}
              </small>
            </div>
            <div className="os-person-box">
              <span>Profissional do Dia</span>
              <strong className="os-person-line">{osMeta.acougueiro?.trim() || '\u00a0'}</strong>
              <small>
                {!penBlankMode && alignment.leadership.acougueReady
                  ? '✓ Escalado'
                  : 'Turno: ______'}
              </small>
            </div>
            <div className="os-person-box">
              <span>Implantação Técnica</span>
              <strong>Jobson · Kadu</strong>
              <small>✓ Projeto Espelhado</small>
            </div>
          </div>
          {osMeta.obs?.trim() && (
            <div className="os-obs-banner">
              <b>Diretriz / Prioridade do Dia:</b> {osMeta.obs}
            </div>
          )}
        </section>

        <div className="os-summary-bar is-a4-tight">
          <span>📦 BANDEJAS:</span>
          {TRAY_COLUMNS.map((tray) => (
            <span key={tray} className="os-sum-pill">
              {tray}: <b>{counts[tray]}</b>
            </span>
          ))}
          <span className="os-sum-pill">
            Total: <b>{totalFronts} frt.</b>
          </span>
        </div>

        {alignedBoard && (
          <div className="os-visual-map-wrap is-a4-tight">
            <BifeiraVisualMap
              board={alignedBoard}
              osTasks={osTasks}
              cellFilter={atmCellFilter}
              onCellClick={penBlankMode ? undefined : handleVisualCellClick}
              onGoToBoard={onGoToPranchaB}
              compact
              cleanPaper={penBlankMode}
              title={`Mapa Ilustrativo Oficial da Bifeira (${SOURCE_LABELS[osSource]}) — Visão Gerencial`}
              subtitle={`${store.name} • Conferência exata de furos, rupturas e exposição por porta, posição e linha.`}
            />
          </div>
        )}

        <section className="os-supervision-section is-a4-tight" aria-label="Matriz de supervisão">
          <div className="os-supervision-matrix is-a4-3col">
            {leadershipGuide.map((spec) => (
              <div key={spec.id} className="os-sup-card is-a4-compact">
                <div className="os-sup-head">
                  <strong>{spec.roleTitle}</strong>
                  <span className="os-sup-badge">{spec.badge}</span>
                </div>
                <p className="os-sup-focus">
                  <b>O que acompanhar:</b> {spec.fieldInspectionFocus}
                </p>
              </div>
            ))}
          </div>
        </section>

        <footer className="a4-sheet-footer">
          <span>
            Adonai Supermercados • Ordem de Serviço (Planograma do Cotidiano) • {store.name}
          </span>
          <strong>
            Folha 1 de {totalSheets} • A4 (210 × 297 mm)
          </strong>
        </footer>
      </article>

      {/* ==================== FOLHA 2 DE N (A4) — SIMULADO COMPLETO DE TAREFAS DO COTIDIANO ==================== */}
      {hasSimulationSheet && taskMap && visualModel && (
        <article
          className={`a4-doc-sheet a4-os-sheet ${penBlankMode ? 'is-pen-blank' : ''}`}
          data-a4-page={2}
        >
          <header className="a4-mini-hdr is-os">
            <div>
              <span className="a4-mini-kicker">
                ORDEM DE SERVIÇO — SIMULADO COMPLETO DE TAREFAS DO COTIDIANO
              </span>
              <h3>
                Cronograma Operacional (Etapas 1 a 5) &amp; Auditoria do Planograma • {store.name}
              </h3>
            </div>
            <div className="a4-mini-right">
              <strong>Folha 2 de {totalSheets} (A4)</strong>
              <small>
                OS {osMeta.num || '---'} • {osMeta.shift}
              </small>
            </div>
          </header>

          <section className="os-sim-stages" aria-label="Cronograma completo das tarefas do cotidiano">
            {taskMap.stages.map((stage) => {
              const meta = STAGE_SHORT_META[stage.id];
              return (
                <div key={stage.id} className="os-sim-stage-card">
                  <div className="os-sim-stage-head">
                    <div className="os-sim-stage-title">
                      <span
                        className="os-sim-stage-badge"
                        style={{ backgroundColor: meta.color }}
                      >
                        {meta.code} • {stage.timeWindow}
                      </span>
                      <strong>{stage.title}</strong>
                    </div>
                    <div className="os-sim-stage-stats">
                      <span>
                        {stage.totalTasks} cortes · {stage.totalFronts} frt.
                      </span>
                      <small>{meta.owners}</small>
                    </div>
                  </div>
                  <ul className="os-sim-stage-list">
                    {stage.instructions.map((step, stepIdx) => (
                      <li key={`${stage.id}-step-${stepIdx}`}>
                        <span className="pen-box is-xs" aria-hidden="true" />
                        <span>{step}</span>
                      </li>
                    ))}
                  </ul>
                  <div className="os-sim-stage-foot">
                    <div className="os-sim-checks">
                      <span className="pen-check-item is-xs">
                        <span className="pen-box is-xs" aria-hidden="true" />
                        Iniciado
                      </span>
                      <span className="pen-check-item is-xs">
                        <span className="pen-box is-xs" aria-hidden="true" />
                        Auditado
                      </span>
                      <span className="pen-check-item is-xs">
                        <span className="pen-box is-xs" aria-hidden="true" />
                        Concluído
                      </span>
                    </div>
                    <div className="os-sim-sign">
                      <span>Hora: ___:___</span>
                      <span className="os-sim-visto-line">Visto Enc./Ger.:</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </section>

          <section className="os-sim-audit-grid" aria-label="Auditoria de integridade do planograma">
            <div className="os-sim-panel">
              <div className="os-sim-panel-title">
                <strong>Conferência de Integridade — Mapa × Etapas × Programação</strong>
                <span className={cutsSynced && frontsSynced && mapGaps === 0 ? 'os-sim-ok' : 'os-sim-warn'}>
                  {cutsSynced && frontsSynced && mapGaps === 0
                    ? '✓ ZERO DIVERGÊNCIAS'
                    : '⚠ CONFERIR ITENS'}
                </span>
              </div>
              <div className="a4-table-scroll">
              <table className="os-sim-table">
                <thead>
                  <tr>
                    <th>Indicador Auditado</th>
                    <th style={{ textAlign: 'center' }}>Mapa</th>
                    <th style={{ textAlign: 'center' }}>Etapas</th>
                    <th style={{ textAlign: 'center' }}>Tabela OS</th>
                    <th style={{ textAlign: 'center' }}>Situação</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>Total de cortes (itens distintos)</td>
                    <td style={{ textAlign: 'center' }}>{mapCuts}</td>
                    <td style={{ textAlign: 'center' }}>{stageTotalCuts}</td>
                    <td style={{ textAlign: 'center' }}>{osTasks.length}</td>
                    <td style={{ textAlign: 'center', fontWeight: 800, color: cutsSynced ? '#166534' : '#92400e' }}>
                      {cutsSynced ? '✓ 100%' : 'Verificar'}
                    </td>
                  </tr>
                  <tr>
                    <td>Total de frentes expostas</td>
                    <td style={{ textAlign: 'center' }}>{mapFronts}</td>
                    <td style={{ textAlign: 'center' }}>{stageTotalFronts}</td>
                    <td style={{ textAlign: 'center' }}>{totalFronts}</td>
                    <td style={{ textAlign: 'center', fontWeight: 800, color: frontsSynced ? '#166534' : '#92400e' }}>
                      {frontsSynced ? '✓ 100%' : 'Verificar'}
                    </td>
                  </tr>
                  <tr>
                    <td>Furos / posições vazias no balcão</td>
                    <td style={{ textAlign: 'center' }}>{mapGaps}</td>
                    <td style={{ textAlign: 'center' }}>—</td>
                    <td style={{ textAlign: 'center' }}>—</td>
                    <td style={{ textAlign: 'center', fontWeight: 800, color: mapGaps === 0 ? '#166534' : '#b91c1c' }}>
                      {mapGaps === 0 ? '✓ Zero furos' : `${mapGaps} furo(s)`}
                    </td>
                  </tr>
                  <tr>
                    <td>Cortes sem código (* / CRIAR*)</td>
                    <td style={{ textAlign: 'center' }}>
                      {mapPendingCodeCuts} <small>({mapPendingCodeFronts}f)</small>
                    </td>
                    <td style={{ textAlign: 'center' }}>{taskMap.pendingCodeCount}</td>
                    <td style={{ textAlign: 'center' }}>{osPendingCodeCuts}</td>
                    <td style={{ textAlign: 'center', fontWeight: 800, color: mapPendingCodeCuts === 0 ? '#166534' : '#92400e' }}>
                      {mapPendingCodeCuts === 0 ? '✓ Completo' : `${mapPendingCodeCuts} corte(s)`}
                    </td>
                  </tr>
                  <tr>
                    <td>Conformidade VÁC / Base (Linha 6)</td>
                    <td style={{ textAlign: 'center' }}>{mapRuleConflicts}</td>
                    <td style={{ textAlign: 'center' }}>—</td>
                    <td style={{ textAlign: 'center' }}>—</td>
                    <td style={{ textAlign: 'center', fontWeight: 800, color: mapRuleConflicts === 0 ? '#166534' : '#92400e' }}>
                      {mapRuleConflicts === 0 ? '✓ Conforme' : `${mapRuleConflicts} alerta(s)`}
                    </td>
                  </tr>
                </tbody>
              </table>
              </div>
            </div>

            <div className="os-sim-panel">
              <div className="os-sim-panel-title">
                <strong>Quadro de Mix por Embalagem (Resumo do Cotidiano)</strong>
                <span className="os-sim-ok">Total: {totalFronts} frentes</span>
              </div>
              <div className="a4-table-scroll">
              <table className="os-sim-table">
                <thead>
                  <tr>
                    <th>Métrica</th>
                    {TRAY_COLUMNS.map((tray) => (
                      <th key={tray} style={{ textAlign: 'center' }}>
                        {tray}
                      </th>
                    ))}
                    <th style={{ textAlign: 'center' }}>TOTAL</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>Cortes</td>
                    {TRAY_COLUMNS.map((tray) => (
                      <td key={tray} style={{ textAlign: 'center' }}>
                        {cutCountsByTray[tray]}
                      </td>
                    ))}
                    <td style={{ textAlign: 'center', fontWeight: 800 }}>{osTasks.length}</td>
                  </tr>
                  <tr>
                    <td>Frentes</td>
                    {TRAY_COLUMNS.map((tray) => (
                      <td key={tray} style={{ textAlign: 'center', fontWeight: 700 }}>
                        {counts[tray]}
                      </td>
                    ))}
                    <td style={{ textAlign: 'center', fontWeight: 900 }}>{totalFronts}</td>
                  </tr>
                  <tr>
                    <td>% Mix</td>
                    {TRAY_COLUMNS.map((tray) => (
                      <td key={tray} style={{ textAlign: 'center' }}>
                        {formatMixPct(counts[tray])}
                      </td>
                    ))}
                    <td style={{ textAlign: 'center', fontWeight: 800 }}>
                      {totalFronts > 0 ? '100%' : '0%'}
                    </td>
                  </tr>
                  <tr>
                    <td>Etapa</td>
                    {TRAY_COLUMNS.map((tray) => (
                      <td key={tray} style={{ textAlign: 'center', fontWeight: 800 }}>
                        {TRAY_STAGE_LABEL[tray]}
                      </td>
                    ))}
                    <td style={{ textAlign: 'center' }}>E1–E5</td>
                  </tr>
                </tbody>
              </table>
              </div>
            </div>
          </section>

          <footer className="a4-sheet-footer">
            <span>
              Simulado de Tarefas do Cotidiano • {store.name} • Auditoria Mapa × Etapas × OS
            </span>
            <strong>
              Folha 2 de {totalSheets} • A4 (210 × 297 mm)
            </strong>
          </footer>
        </article>
      )}

      {/* ==================== FOLHAS 3..K (A4) — PROGRAMAÇÃO COMPLETA POR ETAPA ==================== */}
      {taskPages.map((pageRows, pageIdx) => {
        const sheetNum = firstItemsSheetNum + pageIdx;
        const startItem =
          taskPages.slice(0, pageIdx).reduce((sum, rows) => sum + rows.length, 0) + 1;
        const endItem = startItem + pageRows.length - 1;
        const pageFronts = pageRows.reduce((sum, r) => sum + (Number(r.t.fronts) || 0), 0);
        const pageStageIds = Array.from(new Set(pageRows.map((r) => r.stageId)));

        return (
          <article
            key={`os-items-page-${pageIdx}`}
            className={`a4-doc-sheet a4-os-sheet ${penBlankMode ? 'is-pen-blank' : ''}`}
            data-a4-page={sheetNum}
          >
            <header className="a4-mini-hdr is-os">
              <div>
                <span className="a4-mini-kicker">
                  ORDEM DE SERVIÇO — PROGRAMAÇÃO COMPLETA POR ETAPA ({SOURCE_LABELS[osSource]})
                </span>
                <h3>
                  Itens {startItem} a {endItem} de {orderedFilteredTasks.length} • {store.name}
                </h3>
              </div>
              <div className="a4-mini-right">
                <strong>
                  Folha {sheetNum} de {totalSheets} (A4)
                </strong>
                <small>
                  OS {osMeta.num || '---'} • {osMeta.shift}
                </small>
              </div>
            </header>

            <div className="os-stage-cue-bar" aria-label="Etapas presentes nesta folha">
              {pageStageIds.map((sid) => {
                const meta = STAGE_SHORT_META[sid];
                return (
                  <span key={sid} className="os-stage-cue-chip">
                    <b style={{ backgroundColor: meta.color }}>{meta.code}</b>
                    <span>
                      {meta.label} <small>({meta.owners})</small>
                    </span>
                  </span>
                );
              })}
            </div>

            <div className="a4-table-scroll">
            <table className="os-table is-a4-rows">
              <thead>
                <tr>
                  <th style={{ width: '4.5%', textAlign: 'center' }}>Et.</th>
                  <th style={{ width: '21.5%' }}>Posição Exata (Porta / Linha)</th>
                  <th style={{ width: '6.5%', textAlign: 'center' }}>Cód.</th>
                  <th style={{ width: '19%' }}>Corte / Especificação</th>
                  <th style={{ width: '6.5%', textAlign: 'center' }}>Emb.</th>
                  <th style={{ width: '4%', textAlign: 'center' }}>Frt.</th>
                  <th style={{ width: '10.5%', textAlign: 'center' }}>Rupt. / Meta</th>
                  <th style={{ width: '11.5%', textAlign: 'center' }}>Qtd. / Resp.</th>
                  <th style={{ width: '12.5%', textAlign: 'center' }}>Status / Visto</th>
                  <th className="no-print os-del-col" style={{ width: '3.5%' }} />
                </tr>
              </thead>
              <tbody>
                {pageRows.map(({ t, idx, rowKey, stageId, cutMatchKey, displayZone }) => {
                  const isHighlighted = highlightedCutKey === cutMatchKey;
                  const stageMeta = STAGE_SHORT_META[stageId];
                  return (
                    <tr
                      key={rowKey}
                      data-os-cut-key={cutMatchKey}
                      className={[
                        t.status === 'Ruptura' ? 'is-ruptura-row' : '',
                        isHighlighted ? 'is-map-highlighted' : '',
                      ]
                        .filter(Boolean)
                        .join(' ')}
                    >
                      <td style={{ textAlign: 'center' }}>
                        <span
                          className="os-stage-mini-pill"
                          style={{ backgroundColor: stageMeta.color }}
                        >
                          {stageMeta.code}
                        </span>
                      </td>
                      <td>
                        <input
                          className="no-print"
                          type="text"
                          value={t.zone}
                          onChange={(e) => updateTask(idx, { zone: e.target.value })}
                        />
                        <span className="os-print-cell-text">{displayZone}</span>
                      </td>
                      <td>
                        <input
                          className="no-print"
                          type="text"
                          value={t.code}
                          style={{ fontWeight: 800, textAlign: 'center' }}
                          onChange={(e) => updateTaskCode(idx, e.target.value)}
                        />
                        <span
                          className="os-print-cell-text"
                          style={{ fontWeight: 800, textAlign: 'center' }}
                        >
                          {t.code}
                        </span>
                      </td>
                      <td>
                        <input
                          className="no-print"
                          type="text"
                          value={t.name}
                          style={{ fontWeight: 700 }}
                          onChange={(e) => updateTaskName(idx, e.target.value)}
                        />
                        <span className="os-print-cell-text" style={{ fontWeight: 700 }}>
                          {t.name}
                          {t.manual ? ' (MANUAL)' : ''}
                        </span>
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        <select
                          aria-label={`Embalagem de ${t.name}`}
                          className={`os-tray-select tray-badge no-print ${t.tray}`}
                          value={t.tray}
                          onChange={(e) => updateTask(idx, { tray: e.target.value })}
                        >
                          <option value="B-2">B-2</option>
                          <option value="B-3">B-3</option>
                          <option value="B-4">B-4</option>
                          <option value="ATM">ATM</option>
                          <option value="VÁC">VÁC</option>
                          <option value="PCT">PCT</option>
                          <option value="KIT">KIT</option>
                        </select>
                        <span className={`os-print-cell-text tray-badge ${t.tray}`}>{t.tray}</span>
                      </td>
                      <td style={{ textAlign: 'center', fontWeight: 800 }}>{t.fronts}</td>
                      <td>
                        <input
                          className="no-print"
                          type="text"
                          value={t.meta}
                          placeholder="Kg/Bdj"
                          onChange={(e) => updateTask(idx, { meta: e.target.value })}
                        />
                        <div className="os-print-cell-block">
                          <div className="pen-unit-row is-center">
                            <span className="pen-check-item is-xs">
                              <span
                                className={`pen-box is-xs ${!penBlankMode && t.status === 'Ruptura' ? 'is-checked is-ruptura' : ''}`}
                                aria-hidden="true"
                              />
                              S
                            </span>
                            <span className="pen-check-item is-xs">
                              <span
                                className={`pen-box is-xs ${!penBlankMode && t.status !== 'Ruptura' && t.status !== 'Em Aberto' ? 'is-checked' : ''}`}
                                aria-hidden="true"
                              />
                              N
                            </span>
                          </div>
                          <span className="pen-write-line is-sm">
                            {!penBlankMode && t.meta ? t.meta : '\u00a0'}
                          </span>
                        </div>
                      </td>
                      <td>
                        <input
                          className="no-print"
                          type="text"
                          value={t.resp}
                          onChange={(e) => updateTask(idx, { resp: e.target.value })}
                        />
                        <div className="os-print-cell-block">
                          <span className="pen-write-line is-sm">
                            {!penBlankMode && t.resp ? t.resp : '\u00a0'}
                          </span>
                          <small className="pen-mini-caption">kg/bdj • resp.</small>
                        </div>
                      </td>
                      <td>
                        <select
                          className="no-print"
                          value={t.status}
                          onChange={(e) =>
                            updateTask(idx, { status: e.target.value as OSTask['status'] })
                          }
                        >
                          <option value="Em Aberto">Em Aberto</option>
                          <option value="Ruptura">Ruptura</option>
                          <option value="Pendente">Pendente</option>
                          <option value="Em Produção">Em Produção</option>
                          <option value="Abastecido">Abastecido</option>
                          <option value="Conferido">Conferido</option>
                        </select>
                        <div className="os-print-cell-block">
                          <div className="pen-unit-row is-center">
                            <span className="pen-check-item is-xs">
                              <span
                                className={`pen-box is-xs ${!penBlankMode && (t.status === 'Conferido' || t.status === 'Abastecido') ? 'is-checked' : ''}`}
                                aria-hidden="true"
                              />
                              OK
                            </span>
                            <span className="pen-check-item is-xs">
                              <span
                                className={`pen-box is-xs ${!penBlankMode && (t.status === 'Pendente' || t.status === 'Em Produção') ? 'is-checked' : ''}`}
                                aria-hidden="true"
                              />
                              Pend.
                            </span>
                          </div>
                          <span className="pen-initial-line is-sm">Visto:</span>
                        </div>
                      </td>
                      <td className="no-print os-del-col" style={{ textAlign: 'center' }}>
                        <button
                          type="button"
                          className="btn btn-warn"
                          style={{ padding: '2px 6px' }}
                          aria-label={`Remover ${t.name}`}
                          onClick={() => deleteTask(idx)}
                        >
                          ✖
                        </button>
                      </td>
                    </tr>
                  );
                })}
                {pageRows.length === 0 && (
                  <tr>
                    <td colSpan={10} style={{ textAlign: 'center', color: '#64748b', padding: '18px' }}>
                      Nenhum corte cadastrado para este filtro.
                    </td>
                  </tr>
                )}
              </tbody>
              {pageRows.length > 0 && (
                <tfoot>
                  <tr className="os-page-subtotal-row">
                    <td colSpan={5}>
                      Subtotal desta folha (Itens {startItem}–{endItem}):{' '}
                      <b>{pageRows.length} cortes</b>
                    </td>
                    <td style={{ textAlign: 'center', fontWeight: 900 }}>{pageFronts}</td>
                    <td colSpan={3} style={{ textAlign: 'right' }}>
                      Acumulado do planograma: <b>{orderedFilteredTasks.length} cortes</b> ·{' '}
                      <b>{totalFronts} frentes</b>
                    </td>
                    <td className="no-print os-del-col" />
                  </tr>
                </tfoot>
              )}
            </table>
            </div>

            <footer className="a4-sheet-footer">
              <span>
                Programação Operacional da OS • {store.name} • Conferência de Posição Exata
              </span>
              <strong>
                Folha {sheetNum} de {totalSheets} • A4 (210 × 297 mm)
              </strong>
            </footer>
          </article>
        );
      })}

      {/* ==================== FOLHA FINAL (A4) — CIÊNCIA & HOMOLOGAÇÃO GERENCIAL ==================== */}
      <article
        className={`a4-doc-sheet a4-os-sheet ${penBlankMode ? 'is-pen-blank' : ''}`}
        data-a4-page={totalSheets}
      >
        <header className="a4-mini-hdr is-os">
          <div>
            <span className="a4-mini-kicker">
              ORDEM DE SERVIÇO — CIÊNCIA, DECISÕES &amp; HOMOLOGAÇÃO DA LIDERANÇA
            </span>
            <h3>Alinhamento &amp; Vistos Gerenciais — {store.name}</h3>
          </div>
          <div className="a4-mini-right">
            <strong>
              Folha {totalSheets} de {totalSheets} (A4)
            </strong>
            <small>Protocolo {osMeta.num || '---'}</small>
          </div>
        </header>

        <section className="os-visto-section is-a4-tight" data-testid="os-visto-section">
          <div className="os-visto-header">
            <div>
              <strong>Quadro de Visto &amp; Ciência por Tópico (Gerência, Perecíveis &amp; Encarregado)</strong>
              <p>
                Acompanhamento formal da operação com registro de ciência digital ou físico durante
                as rondas de supervisão.
              </p>
            </div>
          </div>
          <div className="a4-table-scroll">
          <table className="os-visto-table is-a4-compact">
            <thead>
              <tr>
                <th style={{ width: '44%' }}>Tópico de Acompanhamento</th>
                <th style={{ width: '21%' }}>Responsáveis</th>
                <th style={{ width: '15%' }}>Status</th>
                <th style={{ width: '20%' }}>Visto / Data</th>
              </tr>
            </thead>
            <tbody>
              {OS_MANUAL_SIGN_TOPICS.map((item) => {
                const checked = Boolean(osChecks[item.checkId]);
                const showChecked = !penBlankMode && checked;
                return (
                  <tr key={item.id} className={showChecked ? 'is-approved' : ''}>
                    <td>
                      <div className="os-visto-topic">{item.topic}</div>
                      <div className="os-visto-guidance">{item.guidance}</div>
                    </td>
                    <td className="os-visto-approvers">{item.approvers}</td>
                    <td>
                      <label className="os-visto-check-label no-print">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => onToggleCheck(item.checkId, e.target.checked)}
                        />
                        <span>{checked ? 'Ciente' : 'Aguardando'}</span>
                      </label>
                      <div className="os-print-cell-block">
                        <span className="pen-check-item">
                          <span
                            className={`pen-box ${showChecked ? 'is-checked' : ''}`}
                            aria-hidden="true"
                          />
                          Ciente
                        </span>
                      </div>
                    </td>
                    <td>
                      <div className="os-visto-pen-box">
                        <span className="pen-initial-line">Visto:</span>
                        <small>Data: ___/___ ___:___</small>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          </div>
        </section>

        <section className="os-close-strip" aria-label="Resumo de fechamento do turno">
          <div className="os-close-box">
            <span>Furos encontrados</span>
            <strong>____</strong>
          </div>
          <div className="os-close-box">
            <span>Rupturas abertas</span>
            <strong>____</strong>
          </div>
          <div className="os-close-box">
            <span>Rupturas sanadas</span>
            <strong>____</strong>
          </div>
          <div className="os-close-box">
            <span>Qtd. total produzida</span>
            <strong>_____ kg/bdj</strong>
          </div>
          <div className="os-close-box">
            <span>Entrega do balcão</span>
            <strong>___:___</strong>
          </div>
        </section>

        <div className="os-footer is-a4-tight">
          <div className="os-checks-title">Validação Presencial de Conformidade (Assinalar à caneta):</div>
          <div className="os-checks-grid">
            {OS_CHECKLIST_ITEMS.map((item) => {
              const checked = Boolean(osChecks[item.id]);
              const showChecked = !penBlankMode && checked;
              return (
                <div key={item.id} className="os-check-card">
                  <label className="os-check-screen no-print">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) => onToggleCheck(item.id, e.target.checked)}
                    />
                    <span>{item.label}</span>
                  </label>
                  <div className="os-print-check-item">
                    <span
                      className={`pen-box ${showChecked ? 'is-checked' : ''}`}
                      aria-hidden="true"
                    />
                    <span>{item.label}</span>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="butcher-notes-box" style={{ marginTop: '10px' }}>
            <strong>Decisões da Reunião / Pendências da Gerência (Anotações):</strong>
            <div className="butcher-lined-row" />
            <div className="butcher-lined-row" />
            <div className="butcher-lined-row" />
            <div className="butcher-lined-row" />
          </div>

          <div className="os-signs" style={{ marginTop: '16px' }}>
            <div className="sign-box">
              Gerência da Loja ({gerenteNivel})
              <small>{osMeta.gerente?.trim() || '\u00a0'}</small>
              <small className="sign-meta-line pen-g-line">
                <span className="pen-check-item is-xs">
                  <span
                    className={`pen-box is-xs ${!penBlankMode && gerenteNivel === 'G1' ? 'is-checked' : ''}`}
                    aria-hidden="true"
                  />
                  G1
                </span>
                <span className="pen-check-item is-xs">
                  <span
                    className={`pen-box is-xs ${!penBlankMode && gerenteNivel === 'G2' ? 'is-checked' : ''}`}
                    aria-hidden="true"
                  />
                  G2
                </span>
                <span>• ___/___ ___:___</span>
              </small>
            </div>
            <div className="sign-box">
              Gerente de Perecíveis
              <small>{osMeta.pereciveis?.trim() || '\u00a0'}</small>
              <small className="sign-meta-line">Visto Manual • ___/___ ___:___</small>
            </div>
            <div className="sign-box">
              Encarregado do Açougue
              <small>{osMeta.encarregado?.trim() || '\u00a0'}</small>
              <small className="sign-meta-line">Visto Manual • ___/___ ___:___</small>
            </div>
          </div>
        </div>

        <footer className="a4-sheet-footer">
          <span>
            Adonai Supermercados • Ciência Gerencial &amp; Encerramento da OS • {store.name}
          </span>
          <strong>
            Folha {totalSheets} de {totalSheets} • A4 (210 × 297 mm)
          </strong>
        </footer>
      </article>
    </div>
  );
};
