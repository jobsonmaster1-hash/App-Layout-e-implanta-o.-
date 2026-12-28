import React, { useMemo, useState } from 'react';
import { BoardData, BoardKey, OSMeta, OSTask, StoreInfo } from '../types';
import { BifeiraVisualCell } from '../utils/bifeiraVisualMap';
import {
  buildButcherTaskMap,
  ButcherProcessTask,
  formatCompactPositions,
  isTaskDone,
  isTaskOpen,
} from '../utils/butcherTaskMap';
import { ChainStageKey, FullChainAlignmentReport } from '../utils/chainAlignment';
import {
  getOsSourceLabel,
  isAtmCellMatch,
  PranchaBAlignmentReport,
} from '../utils/osAlignment';
import {
  evaluateButcherTaskAlert,
  summarizeButcherListAlerts,
} from '../utils/realtimeAlerts';
import { BifeiraVisualMap } from './BifeiraVisualMap';
import { ChainAlignmentStrip } from './ChainAlignmentStrip';

interface ButcherListViewProps {
  board: BoardData;
  store: StoreInfo;
  osMeta: OSMeta;
  osTasks: OSTask[];
  osChecks: Record<string, boolean>;
  alignment: PranchaBAlignmentReport;
  chainAlignment?: FullChainAlignmentReport;
  osSource?: BoardKey | 'atm';
  bovSyncWithPb?: boolean;
  onMetaChange?: (next: OSMeta) => void;
  onUpdateTaskStatus: (
    code: string,
    name: string,
    tray: string,
    nextStatus: OSTask['status'],
    manual?: boolean,
    id?: string
  ) => void;
  onUpdateTaskMeta?: (
    code: string,
    name: string,
    tray: string,
    nextMeta: string,
    manual?: boolean,
    id?: string
  ) => void;
  onUpdateTaskFields?: (
    code: string,
    name: string,
    tray: string,
    patch: Partial<OSTask>,
    manual?: boolean,
    id?: string
  ) => void;
  onCompleteStage: (
    items: Array<{ id?: string; code: string; name: string; tray: string; manual?: boolean }>
  ) => void;
  onResetStatusesToOpen?: () => void;
  onToggleCheck: (id: string, checked: boolean) => void;
  onSyncWithPranchaB: () => void;
  onSyncAllViews?: () => void;
  onNavigateChainStage?: (stage: ChainStageKey) => void;
  onGoToPranchaB: () => void;
  onGoToOS: () => void;
  onGoToTechMirror?: () => void;
  onGoToLabels?: () => void;
  onOpenAlertsPanel?: () => void;
  onPrint?: () => void;
  onExportPdf?: () => void;
}

type StatusFilter =
  | 'ALL'
  | 'ALERTS'
  | 'OPEN'
  | 'RUPTURA'
  | 'PENDING_CODE'
  | 'IN_PROGRESS'
  | 'DONE';

interface ButcherSheetRow {
  stageNumber: number;
  stageWindow: string;
  stageTitle: string;
  task: ButcherProcessTask;
}

const BUTCHER_ROWS_PER_A4 = 18;

const SOURCE_NAMES: Record<BoardKey | 'atm', string> = {
  pa: 'Prancha A',
  pb: 'Prancha B / Bifeira',
  bov: 'Bifeira (Bovinos)',
  sui: 'Suínos',
  ave: 'Aves',
  atm: 'ATM & Moída (Bifeira)',
};

const QUICK_STATUS_BUTTONS: Array<{
  label: string;
  status: OSTask['status'];
  tone: string;
}> = [
  { label: 'Aberto', status: 'Em Aberto', tone: 'open' },
  { label: 'Ruptura', status: 'Ruptura', tone: 'ruptura' },
  { label: 'Prod.', status: 'Em Produção', tone: 'prod' },
  { label: 'OK', status: 'Conferido', tone: 'done' },
];

const STAGE_EXEC_CUES: Record<number, { label: string; cue: string; color: string }> = {
  1: {
    label: 'E1 • Abertura',
    cue: 'Validar frio (0–4 °C), PEPS e rupturas críticas',
    color: '#0e223d',
  },
  2: {
    label: 'E2 • Base Vácuo (L6)',
    cue: 'Recompor peças a vácuo, selagem e preço',
    color: '#92400e',
  },
  3: {
    label: 'E3 • Bifeira Diária (B-3)',
    cue: 'Priorizar rupturas; toalete Extra Limpo',
    color: '#1e3a8a',
  },
  4: {
    label: 'E4 • Especiais & Práticos (B-4 / B-2)',
    cue: 'Cortes finos, strogonoff e moídas do giro',
    color: '#991b1b',
  },
  5: {
    label: 'E5 • ATM & Fechamento',
    cue: 'Alinhar bandejas ATM e conferir entrega final',
    color: '#111827',
  },
};

function chunkRows<T>(items: T[], size: number): T[][] {
  if (items.length === 0) return [[]];
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

function formatBrDate(isoDate?: string): string {
  const val = (isoDate || '').trim();
  if (!val) return '';
  const m = val.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (m) return `${m[3]}/${m[2]}/${m[1]}`;
  return val;
}

function formatShortBrDate(isoDate?: string): string {
  const val = (isoDate || '').trim();
  if (!val) return '';
  const m = val.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (m) return `${m[3]}/${m[2]}`;
  return val;
}

export const ButcherListView: React.FC<ButcherListViewProps> = ({
  board,
  store,
  osMeta,
  osTasks,
  alignment,
  chainAlignment,
  osSource = 'pb',
  bovSyncWithPb = true,
  onMetaChange,
  onUpdateTaskStatus,
  onUpdateTaskMeta,
  onUpdateTaskFields,
  onResetStatusesToOpen,
  onSyncWithPranchaB,
  onSyncAllViews,
  onNavigateChainStage,
  onGoToPranchaB,
  onGoToOS,
  onGoToTechMirror,
  onGoToLabels,
  onOpenAlertsPanel,
  onPrint,
  onExportPdf,
}) => {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [highlightedCutKey, setHighlightedCutKey] = useState<string | null>(null);
  const [penBlankMode, setPenBlankMode] = useState<boolean>(true);
  const [bellMenuOpen, setBellMenuOpen] = useState<boolean>(false);

  const isAtmOnly = osSource === 'atm';
  const gerenteNivel: 'G1' | 'G2' = osMeta.gerenteNivel === 'G2' ? 'G2' : 'G1';

  const updateMetaField = <K extends keyof OSMeta>(field: K, value: OSMeta[K]) => {
    if (onMetaChange) {
      onMetaChange({ ...osMeta, [field]: value });
    }
  };

  const taskMap = useMemo(
    () =>
      buildButcherTaskMap(board, osTasks, osMeta, alignment, {
        isAtmOnly,
        osSource,
        bovSyncWithPb,
      }),
    [board, osTasks, osMeta, alignment, isAtmOnly, osSource, bovSyncWithPb]
  );

  const alertsSummary = useMemo(() => summarizeButcherListAlerts(taskMap), [taskMap]);

  const atmCellFilter = useMemo(() => {
    if (!isAtmOnly) return undefined;
    return (cell: [string, string, string], ri: number, ci: number) =>
      isAtmCellMatch(board, cell[0], cell[1], cell[2], ri, ci);
  }, [board, isAtmOnly]);

  const matchesFilter = (task: ButcherProcessTask): boolean => {
    const info = evaluateButcherTaskAlert(task);
    if (statusFilter === 'ALERTS') return info.hasAnyAlert;
    if (statusFilter === 'OPEN') return isTaskOpen(task.status);
    if (statusFilter === 'RUPTURA') return info.criticalStock;
    if (statusFilter === 'PENDING_CODE') return info.pendingCode;
    if (statusFilter === 'IN_PROGRESS') return task.status === 'Em Produção';
    if (statusFilter === 'DONE') return isTaskDone(task.status);
    return true;
  };

  const flatFilteredRows: ButcherSheetRow[] = useMemo(() => {
    const out: ButcherSheetRow[] = [];
    taskMap.stages.forEach((stage) => {
      stage.tasks.filter(matchesFilter).forEach((task) => {
        out.push({
          stageNumber: stage.stepNumber,
          stageWindow: stage.timeWindow,
          stageTitle: stage.title,
          task,
        });
      });
    });
    return out;
  }, [taskMap.stages, statusFilter]);

  const taskPages = useMemo(
    () => chunkRows(flatFilteredRows, BUTCHER_ROWS_PER_A4),
    [flatFilteredRows]
  );

  // Compact pen footer fits neatly below up to 18 rows on an A4 sheet
  const lastChunkLen = taskPages[taskPages.length - 1]?.length || 0;
  const needsExtraSignSheet = lastChunkLen > 18;
  const totalSheets = 1 + taskPages.length + (needsExtraSignSheet ? 1 : 0);

  const handleJumpToCutKey = (cutKey: string) => {
    setStatusFilter('ALL');
    setHighlightedCutKey(cutKey);
    requestAnimationFrame(() => {
      const targetRow = document.querySelector<HTMLElement>(
        `[data-butcher-cut-key="${CSS.escape(cutKey)}"]`
      );
      targetRow?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  };

  const handleVisualCellClick = (cell: BifeiraVisualCell) => {
    if (!cell.occupied) return;
    handleJumpToCutKey(cell.key);
  };

  const isPbAlignedMode =
    osSource === 'pb' || (osSource === 'bov' && bovSyncWithPb);

  const traySummary = useMemo(() => {
    const counts: Record<string, number> = {};
    flatFilteredRows.forEach(({ task }) => {
      const t = task.tray || 'B-3';
      counts[t] = (counts[t] || 0) + task.fronts;
    });
    return Object.entries(counts).sort((a, b) => b[1] - a[1]);
  }, [flatFilteredRows]);

  const updateTaskField = (task: ButcherProcessTask, patch: Partial<OSTask>) => {
    if (onUpdateTaskFields) {
      onUpdateTaskFields(task.code, task.name, task.tray, patch, task.manual, task.id);
      return;
    }
    if (patch.status) {
      onUpdateTaskStatus(task.code, task.name, task.tray, patch.status, task.manual, task.id);
    } else if (typeof patch.meta === 'string' && onUpdateTaskMeta) {
      onUpdateTaskMeta(task.code, task.name, task.tray, patch.meta, task.manual, task.id);
    }
  };

  const renderManualFooterBox = () => (
    <footer className="os-footer butcher-sign-footer is-a4-tight" data-testid="butcher-sign-footer">
      <div className="butcher-notes-box">
        <strong>Anotações de Campo / Ocorrências do Turno (Preenchimento Manual):</strong>
        <div className="butcher-lined-row" />
        <div className="butcher-lined-row" />
        <div className="butcher-lined-row" />
      </div>
      <div className="os-signs os-signs-4">
        <div className="sign-box is-operator-primary">
          Profissional Resp. do Dia
          <small>{osMeta.acougueiro?.trim() || '\u00a0'}</small>
          <small className="sign-meta-line">Data ___/___ • Hora ___:___</small>
        </div>
        <div className="sign-box">
          Encarregado do Açougue
          <small>{osMeta.encarregado?.trim() || '\u00a0'}</small>
          <small className="sign-meta-line">Visto • ___/___ ___:___</small>
        </div>
        <div className="sign-box">
          Gerente de Perecíveis
          <small>{osMeta.pereciveis?.trim() || '\u00a0'}</small>
          <small className="sign-meta-line">Visto • ___/___ ___:___</small>
        </div>
        <div className="sign-box">
          Gerente da Loja ({gerenteNivel})
          <small>{osMeta.gerente?.trim() || '\u00a0'}</small>
          <small className="sign-meta-line">Visto • ___/___ ___:___</small>
        </div>
      </div>
    </footer>
  );

  return (
    <div className="list-sheet is-multi-a4" data-testid="butcher-task-map">
      {/* Screen-only Navigation & Controls */}
      <section className="os-doc-role-bar no-print" aria-label="Navegação dos 3 documentos operacionais">
        <div className="os-doc-role-steps">
          <button
            type="button"
            className="os-doc-pill is-link"
            onClick={onGoToOS}
            title="Abrir Ordem de Serviço (OS)"
          >
            <span>1. Ordem de Serviço (OS)</span>
            <small>Planejamento Gerencial &amp; Equipe</small>
          </button>
          <span className="os-doc-arrow" aria-hidden="true">
            →
          </span>
          <div className="os-doc-pill is-current" aria-current="page">
            <span>2. Modo Açougueiro (Atual)</span>
            <small>Registro de Campo • {totalSheets} Folhas A4</small>
          </div>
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
              title="Exibe o Guia de Execução limpo, sem botões automáticos, pronto para uso na tarefa e impressão"
            >
              ✍️ Guia p/ Caneta
            </button>
            <button
              type="button"
              className={`pen-mode-btn ${!penBlankMode ? 'is-active' : ''}`}
              onClick={() => setPenBlankMode(false)}
              title="Exibe os controles digitais para editar status, datas e quantidades no aplicativo"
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
          <div className="butcher-bell-anchor">
            <button
              type="button"
              className={`alert-bell-btn is-compact ${
                alertsSummary.criticalStockCount > 0
                  ? 'is-critical'
                  : alertsSummary.pendingCodeCount > 0
                    ? 'is-warning'
                    : 'is-ok'
              } ${bellMenuOpen ? 'is-open' : ''}`}
              data-testid="butcher-alerts-bell"
              aria-expanded={bellMenuOpen}
              onClick={() => setBellMenuOpen((v) => !v)}
              title={`Alertas da listagem: ${alertsSummary.criticalStockCount} estoque crítico, ${alertsSummary.pendingCodeCount} sem código`}
              aria-label={`Alertas em tempo real (${alertsSummary.criticalStockCount} críticos, ${alertsSummary.pendingCodeCount} sem código)`}
            >
              <span className="alert-bell-icon" aria-hidden="true">
                🔔
              </span>
              {(alertsSummary.criticalStockCount > 0 || alertsSummary.pendingCodeCount > 0) && (
                <span className="alert-bell-badge" data-testid="butcher-alerts-bell-count">
                  {alertsSummary.criticalStockCount > 0
                    ? alertsSummary.criticalStockCount
                    : alertsSummary.pendingCodeCount}
                </span>
              )}
            </button>
            {bellMenuOpen && (
              <div
                className="alert-bell-popover"
                data-testid="butcher-bell-popover"
                role="region"
                aria-label="Resumo rápido de alertas do açougue"
              >
                <div className="abp-head">
                  <strong>Alertas da Listagem</strong>
                  <small>
                    {alertsSummary.criticalStockCount}{' '}
                    {alertsSummary.criticalStockCount === 1 ? 'crítico' : 'críticos'} ·{' '}
                    {alertsSummary.pendingCodeCount} sem cód.
                  </small>
                </div>
                <div className="abp-filters">
                  <button
                    type="button"
                    className={`abp-filter-btn ${statusFilter === 'ALL' ? 'is-active' : ''}`}
                    onClick={() => {
                      setStatusFilter('ALL');
                      setBellMenuOpen(false);
                    }}
                  >
                    Todos ({taskMap.totalTasks})
                  </button>
                  <button
                    type="button"
                    className={`abp-filter-btn is-crit ${statusFilter === 'RUPTURA' ? 'is-active' : ''}`}
                    data-testid="bla-filter-critical"
                    onClick={() => {
                      setStatusFilter((prev) => (prev === 'RUPTURA' ? 'ALL' : 'RUPTURA'));
                      setBellMenuOpen(false);
                    }}
                  >
                    Est. Crítico ({alertsSummary.criticalStockCount})
                  </button>
                  <button
                    type="button"
                    className={`abp-filter-btn is-pend ${statusFilter === 'PENDING_CODE' ? 'is-active' : ''}`}
                    data-testid="bla-filter-pending"
                    onClick={() => {
                      setStatusFilter((prev) =>
                        prev === 'PENDING_CODE' ? 'ALL' : 'PENDING_CODE'
                      );
                      setBellMenuOpen(false);
                    }}
                  >
                    Cód. Pend. ({alertsSummary.pendingCodeCount})
                  </button>
                </div>
                {onOpenAlertsPanel && (
                  <button
                    type="button"
                    className="btn btn-pb abp-panel-btn"
                    data-testid="butcher-open-consolidated-btn"
                    onClick={() => {
                      setBellMenuOpen(false);
                      onOpenAlertsPanel();
                    }}
                  >
                    Painel Consolidado (Todas Pranchas)
                  </button>
                )}
              </div>
            )}
          </div>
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
            activeStage="acougueiro"
            onNavigate={onNavigateChainStage}
            onSyncAll={onSyncAllViews || onSyncWithPranchaB}
          />
        </div>
      )}

      {statusFilter !== 'ALL' && (
        <div className="butcher-active-filter-strip no-print" data-testid="butcher-active-filter-strip">
          <span>
            Filtro ativo:{' '}
            <b>
              {statusFilter === 'RUPTURA'
                ? 'Estoque Crítico / Ruptura'
                : statusFilter === 'PENDING_CODE'
                  ? 'Código Pendente'
                  : statusFilter === 'ALERTS'
                    ? 'Todos os Alertas'
                    : statusFilter}
            </b>{' '}
            ({flatFilteredRows.length} cortes)
          </span>
          <button
            type="button"
            className="btn"
            style={{ padding: '2px 8px', fontSize: '10.5px' }}
            onClick={() => setStatusFilter('ALL')}
          >
            Mostrar Todos
          </button>
        </div>
      )}

      {/* Screen-only Filter & Reset Bar (Digital Mode Only) */}
      {!penBlankMode && (
      <div className="butcher-kpi-strip no-print" role="group" aria-label="Filtros por situação" style={{ marginBottom: '10px' }}>
        <button
          type="button"
          className={`butcher-kpi-card kpi-all ${statusFilter === 'ALL' ? 'is-active' : ''}`}
          aria-pressed={statusFilter === 'ALL'}
          onClick={() => setStatusFilter('ALL')}
        >
          <span className="butcher-kpi-val">{taskMap.totalTasks}</span>
          <span className="butcher-kpi-lbl">Todas</span>
        </button>
        <button
          type="button"
          className={`butcher-kpi-card kpi-open ${statusFilter === 'OPEN' ? 'is-active' : ''}`}
          aria-pressed={statusFilter === 'OPEN'}
          onClick={() => setStatusFilter('OPEN')}
        >
          <span className="butcher-kpi-val">{taskMap.openTasks}</span>
          <span className="butcher-kpi-lbl">⬜ Em Aberto</span>
        </button>
        <button
          type="button"
          className={`butcher-kpi-card kpi-ruptura ${statusFilter === 'RUPTURA' ? 'is-active' : ''}`}
          aria-pressed={statusFilter === 'RUPTURA'}
          onClick={() => setStatusFilter('RUPTURA')}
        >
          <span className="butcher-kpi-val">{alertsSummary.criticalStockCount}</span>
          <span className="butcher-kpi-lbl">🔴 Est. Crítico</span>
        </button>
        <button
          type="button"
          className={`butcher-kpi-card kpi-pending ${statusFilter === 'PENDING_CODE' ? 'is-active' : ''}`}
          aria-pressed={statusFilter === 'PENDING_CODE'}
          onClick={() => setStatusFilter('PENDING_CODE')}
        >
          <span className="butcher-kpi-val">{alertsSummary.pendingCodeCount}</span>
          <span className="butcher-kpi-lbl">🏷️ Cód. Pend.</span>
        </button>
        <button
          type="button"
          className={`butcher-kpi-card kpi-prod ${statusFilter === 'IN_PROGRESS' ? 'is-active' : ''}`}
          aria-pressed={statusFilter === 'IN_PROGRESS'}
          onClick={() => setStatusFilter('IN_PROGRESS')}
        >
          <span className="butcher-kpi-val">{taskMap.inProductionTasks}</span>
          <span className="butcher-kpi-lbl">🔪 Produção</span>
        </button>
        <button
          type="button"
          className={`butcher-kpi-card kpi-done ${statusFilter === 'DONE' ? 'is-active' : ''}`}
          aria-pressed={statusFilter === 'DONE'}
          onClick={() => setStatusFilter('DONE')}
        >
          <span className="butcher-kpi-val">{taskMap.doneTasks}</span>
          <span className="butcher-kpi-lbl">✅ Concluídas</span>
        </button>

        <div className="butcher-kpi-toggles">
          {isPbAlignedMode && !alignment.itemsMatch && (
            <button
              type="button"
              className="btn btn-pb"
              onClick={onSyncWithPranchaB}
            >
              🔄 Sincronizar Mapa
            </button>
          )}
          {onResetStatusesToOpen && (
            <button
              type="button"
              className="btn"
              data-testid="butcher-reset-open-btn"
              onClick={onResetStatusesToOpen}
              title="Limpa os status para Em Aberto para nova folha diária em branco"
            >
              ⬜ Nova Folha (Em Aberto)
            </button>
          )}
        </div>
      </div>
      )}

      {/* Screen-only Digital Operator Pre-fill Card (Digital Mode Only) */}
      {!penBlankMode && onMetaChange && (
        <section className="tech-card no-print" style={{ marginBottom: '12px' }}>
          <div className="tech-card-hdr">
            <div>
              <h3>Identificação do Turno (Preenchimento Digital ou Físico)</h3>
              <p>
                Os campos abaixo podem ser preenchidos previamente em sistema ou mantidos em aberto
                para registro operacional em folha impressa.
              </p>
            </div>
            <span className="os-align-badge ok" data-testid="butcher-progress-text">
              {taskMap.doneTasks}/{taskMap.totalTasks} concluídas • {taskMap.rupturaTasks} em ruptura
            </span>
          </div>
          <div className="butcher-day-inputs">
            <div className="os-field">
              <label htmlFor="butcher-op-beefdate">Data de Fabricação (Bifes)</label>
              <input
                id="butcher-op-beefdate"
                type="date"
                value={osMeta.beefDate || ''}
                onChange={(e) => updateMetaField('beefDate', e.target.value)}
              />
            </div>
            <div className="os-field">
              <label htmlFor="butcher-op-date">Data do Turno</label>
              <input
                id="butcher-op-date"
                type="date"
                value={osMeta.date}
                onChange={(e) => updateMetaField('date', e.target.value)}
              />
            </div>
            <div className="os-field">
              <label htmlFor="butcher-op-shift">Turno</label>
              <select
                id="butcher-op-shift"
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
              <label htmlFor="butcher-op-name">Profissional Responsável</label>
              <input
                id="butcher-op-name"
                type="text"
                placeholder="Registro em campo (opcional)"
                value={osMeta.acougueiro}
                onChange={(e) => updateMetaField('acougueiro', e.target.value)}
              />
            </div>
            <div className="os-field">
              <label htmlFor="butcher-op-start">Hora Início</label>
              <input
                id="butcher-op-start"
                type="time"
                value={osMeta.startTime || ''}
                onChange={(e) => updateMetaField('startTime', e.target.value)}
              />
            </div>
            <div className="os-field">
              <label htmlFor="butcher-op-end">Hora Entrega</label>
              <input
                id="butcher-op-end"
                type="time"
                value={osMeta.endTime || ''}
                onChange={(e) => updateMetaField('endTime', e.target.value)}
              />
            </div>
            <div className="os-field" style={{ gridColumn: 'span 2' }}>
              <label htmlFor="butcher-op-encarregado">Encarregado / Conferente</label>
              <input
                id="butcher-op-encarregado"
                type="text"
                placeholder="Registro em campo (opcional)"
                value={osMeta.encarregado}
                onChange={(e) => updateMetaField('encarregado', e.target.value)}
              />
            </div>
          </div>
        </section>
      )}

      {/* ==================== FOLHA 1 DE N (A4) — MAPA DO COTIDIANO & LACUNAS ==================== */}
      <article
        className={`a4-doc-sheet a4-butcher-sheet ${penBlankMode ? 'is-pen-blank' : ''}`}
        data-a4-page={1}
      >
        <div className="list-hdr a4-compact-hdr is-butcher-cover">
          <div className="butcher-hdr-left">
            <span className="butcher-kicker">
              CONTROLE OPERACIONAL DIÁRIO • ADONAI SUPERMERCADOS
            </span>
            <strong className="butcher-cover-title">
              GUIA DE EXECUÇÃO DA BIFEIRA — CONTROLE DIÁRIO
            </strong>
            <div className="butcher-hdr-sub">
              {store.name} • {SOURCE_NAMES[osSource]} • {taskMap.pbTotalFronts} Frentes • OS{' '}
              {osMeta.num || '_______'}
            </div>
          </div>
          <div className="butcher-hdr-right">
            <strong>Folha 1 de {totalSheets} (A4)</strong>
            <span>Turno: {osMeta.shift || '___________'}</span>
            <span>Resp.: Jobson Alves · Kadu Oliveira</span>
          </div>
        </div>

        {/* Manual Fill-in Box for Pen Entry */}
        <section className="butcher-manual-form-box" aria-label="Identificação operacional do turno">
          <div className="butcher-manual-form-title">
            <span>IDENTIFICAÇÃO OPERACIONAL DO TURNO</span>
            <small>Preenchimento manual à caneta ou pré-definido em sistema</small>
          </div>
          <div className="butcher-manual-grid">
            <div className="butcher-blank-field is-highlight">
              <span>Data de Fabricação (Bifes):</span>
              <strong>
                {(!penBlankMode && formatBrDate(osMeta.beefDate)) || '____ / ____ / ______'}
              </strong>
            </div>
            <div className="butcher-blank-field">
              <span>Data do Turno / Conferência:</span>
              <strong>
                {(!penBlankMode && formatBrDate(osMeta.date)) || '____ / ____ / ______'}
              </strong>
            </div>
            <div className="butcher-blank-field">
              <span>Início / Entrega do Balcão:</span>
              <strong>
                {!penBlankMode && osMeta.startTime ? osMeta.startTime : '___:___'} às{' '}
                {!penBlankMode && osMeta.endTime ? osMeta.endTime : '___:___'}
              </strong>
            </div>
            <div className="butcher-blank-field">
              <span>Profissional Responsável:</span>
              <strong className="butcher-sign-line">
                {osMeta.acougueiro?.trim() || '\u00a0'}
              </strong>
            </div>
            <div className="butcher-blank-field">
              <span>Encarregado / Conferente:</span>
              <strong className="butcher-sign-line">
                {osMeta.encarregado?.trim() || '\u00a0'}
              </strong>
            </div>
            <div className="butcher-blank-field">
              <span>Turno Executado:</span>
              <div className="pen-shift-options">
                <span className="pen-check-item">
                  <span
                    className={`pen-box ${!penBlankMode && /Manhã/i.test(osMeta.shift) ? 'is-checked' : ''}`}
                    aria-hidden="true"
                  />
                  Manhã
                </span>
                <span className="pen-check-item">
                  <span
                    className={`pen-box ${!penBlankMode && /Tarde/i.test(osMeta.shift) ? 'is-checked' : ''}`}
                    aria-hidden="true"
                  />
                  Tarde
                </span>
                <span className="pen-check-item">
                  <span
                    className={`pen-box ${!penBlankMode && /FDS/i.test(osMeta.shift) ? 'is-checked' : ''}`}
                    aria-hidden="true"
                  />
                  FDS
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* Daily Task Roadmap */}
        <section className="butcher-roadmap-card" aria-label="Sequência operacional diária">
          <div className="butcher-roadmap-hdr">
            <strong>SEQUÊNCIA OPERACIONAL DIÁRIA (ETAPAS 1 A 5)</strong>
            <span>Assinalar conclusão por etapa</span>
          </div>
          <div className="butcher-roadmap-grid">
            {taskMap.stages.map((st) => (
              <div
                key={st.id}
                className="butcher-roadmap-step"
                style={{ borderTopColor: st.accentColor }}
              >
                <div className="butcher-roadmap-top">
                  <span style={{ background: st.accentColor }}>Etapa {st.stepNumber}</span>
                  <small>{st.timeWindow.replace(/\s*–\s*/g, '–')}</small>
                </div>
                <strong>{st.title}</strong>
                <p>
                  {st.totalTasks} cortes • {st.totalFronts} frt.
                </p>
                <div className="butcher-roadmap-checks">
                  <span className="pen-check-item is-sm">
                    <span className="pen-box is-sm" aria-hidden="true" />
                    Lido
                  </span>
                  <span className="pen-check-item is-sm">
                    <span className="pen-box is-sm" aria-hidden="true" />
                    Feito
                  </span>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Quick Operational Rules */}
        <div className="butcher-quick-guide is-a4-tight" data-testid="butcher-quick-guide">
          <div className="butcher-guide-card">
            <span className="butcher-guide-step">1. Ruptura (SIM / NÃO)</span>
            <small>
              Saldo abaixo de 2 bandejas ou vazio: marcar <b>SIM</b> à caneta e avisar a liderança.
            </small>
          </div>
          <div className="butcher-guide-card">
            <span className="butcher-guide-step">2. Quantidade Feita</span>
            <small>
              Anotar o número produzido no turno e marcar <b>kg</b> ou <b>bdj</b>.
            </small>
          </div>
          <div className="butcher-guide-card">
            <span className="butcher-guide-step">3. Data dos Bifes</span>
            <small>
              Informar dia e mês de fabricação do lote (PEPS / rastreabilidade).
            </small>
          </div>
          <div className="butcher-guide-card">
            <span className="butcher-guide-step">4. OK &amp; Visto</span>
            <small>
              Concluído no balcão: marcar <b>OK</b> e rubricar no campo de visto.
            </small>
          </div>
        </div>

        {/* Always-visible Visual Map for floor reference */}
        <div className="butcher-visual-map-wrap is-a4-tight">
          <BifeiraVisualMap
            board={board}
            osTasks={osTasks}
            cellFilter={atmCellFilter}
            onCellClick={handleVisualCellClick}
            onGoToBoard={onGoToPranchaB}
            compact
            cleanPaper={penBlankMode}
            title={`Mapa de Referência de Exposição — ${SOURCE_NAMES[osSource]}`}
            subtitle="Endereçamento por porta, posição e linha para conferência e reposição."
          />
        </div>

        {/* Packaging Totals Summary */}
        <div className="butcher-tray-strip">
          <span>RESUMO DE FRENTES DO DIA:</span>
          {traySummary.map(([tray, fronts]) => (
            <span key={tray} className="tech-tray-chip">
              <span className={`tray-badge ${tray}`}>{tray}</span>
              <strong>{fronts} fr.</strong>
            </span>
          ))}
          <span style={{ marginLeft: 'auto', fontSize: '9.5px', fontWeight: 800 }}>
            Total: {flatFilteredRows.length} cortes • Folhas 2–{totalSheets}: registro individual
          </span>
        </div>

        <footer className="a4-sheet-footer">
          <span>
            Adonai Supermercados • Modo Açougueiro (Folha de Campo) • {store.name}
          </span>
          <strong>
            Folha 1 de {totalSheets} • A4 (210 × 297 mm)
          </strong>
        </footer>
      </article>

      {/* ==================== FOLHAS 2..K (A4) — REGISTRO INDIVIDUAL DE CAMPO ==================== */}
      {taskPages.map((pageRows, pageIdx) => {
        const sheetNum = 2 + pageIdx;
        const startItem = pageIdx * BUTCHER_ROWS_PER_A4 + 1;
        const endItem = startItem + pageRows.length - 1;
        const isLastTaskPage = pageIdx === taskPages.length - 1;
        const pageStageNums = Array.from(new Set(pageRows.map((r) => r.stageNumber))).sort(
          (a, b) => a - b
        );
        return (
          <article
            key={`butcher-page-${pageIdx}`}
            className={`a4-doc-sheet a4-butcher-sheet ${penBlankMode ? 'is-pen-blank' : ''}`}
            data-a4-page={sheetNum}
            data-testid={pageIdx === 0 ? 'butcher-stage-1' : undefined}
          >
            <header className="a4-mini-hdr is-butcher">
              <div className="a4-mini-left">
                <span className="a4-mini-kicker">
                  GUIA DE EXECUÇÃO DA BIFEIRA — CONTROLE DE CAMPO
                </span>
                <h3>
                  Itens {startItem}–{endItem} de {flatFilteredRows.length} • {store.name}
                </h3>
              </div>
              <div className="a4-mini-right">
                <strong>Folha {sheetNum} de {totalSheets} (A4) • {SOURCE_NAMES[osSource]}</strong>
                <small>
                  Data Bife: {(!penBlankMode && formatBrDate(osMeta.beefDate)) || '___/___/___'} |
                  Prof.: {osMeta.acougueiro?.trim() || '____________'}
                </small>
              </div>
            </header>

            {pageStageNums.length > 0 && (
              <div className="butcher-stage-cue-bar" aria-label="Orientação das etapas desta folha">
                {pageStageNums.map((num) => {
                  const info = STAGE_EXEC_CUES[num];
                  if (!info) return null;
                  return (
                    <span key={num} className="butcher-stage-cue-chip">
                      <b style={{ background: info.color }}>{info.label}</b>
                      <span>{info.cue}</span>
                    </span>
                  );
                })}
              </div>
            )}

            <div className="a4-table-scroll">
            <table className="butcher-task-table is-a4-manual">
              <thead>
                <tr>
                  <th style={{ width: '4.5%', textAlign: 'center' }}>Et.</th>
                  <th style={{ width: '17%' }}>Posição (Porta / Linha)</th>
                  <th style={{ width: '23.5%' }}>Corte, Cód. &amp; Emb.</th>
                  <th style={{ width: '14%', textAlign: 'center' }}>Ruptura?</th>
                  <th style={{ width: '15.5%', textAlign: 'center' }}>Qtd. Feita</th>
                  <th style={{ width: '10.5%', textAlign: 'center' }}>Data Bife</th>
                  <th style={{ width: '15%', textAlign: 'center' }}>OK / Visto</th>
                </tr>
              </thead>
              <tbody>
                {pageRows.map(({ stageNumber, task }) => {
                  const isHighlighted = highlightedCutKey === task.key;
                  const beefDateText = formatShortBrDate(task.beefDate || osMeta.beefDate);
                  const compactPositions = formatCompactPositions(task.positions);
                  const taskAlert = evaluateButcherTaskAlert(task);
                  const isRuptura = !penBlankMode && task.status === 'Ruptura';
                  const isNotRuptura =
                    !penBlankMode && task.status !== 'Ruptura' && task.status !== 'Em Aberto';
                  const isDone = !penBlankMode && isTaskDone(task.status);
                  const isProd = !penBlankMode && task.status === 'Em Produção';
                  const qtyDisplay = !penBlankMode ? task.producedQty || task.meta || '' : '';
                  const dateDisplay = !penBlankMode ? beefDateText : '';
                  return (
                    <tr
                      key={task.key}
                      data-butcher-cut-key={task.key}
                      className={[
                        isDone ? 'is-done-row' : '',
                        isRuptura ? 'is-ruptura-row' : '',
                        taskAlert.criticalStock ? 'is-live-critical' : '',
                        taskAlert.pendingCode ? 'is-live-pending-code' : '',
                        isHighlighted ? 'is-map-highlighted' : '',
                      ]
                        .filter(Boolean)
                        .join(' ')}
                    >
                      <td className="tech-num">
                        <strong>E{stageNumber}</strong>
                      </td>
                      <td className="butcher-pos-cell is-compact">
                        {compactPositions.map((line, lineIdx) => (
                          <span key={lineIdx} className="butcher-pos-line">
                            {line}
                          </span>
                        ))}
                        <small>
                          {task.fronts} frt. • {task.orientationShort}
                        </small>
                      </td>
                      <td className="butcher-cut-cell">
                        <div className="butcher-cut-name is-compact">
                          {task.name}
                          {task.manual && <span className="origin-tag is-manual">MANUAL</span>}
                        </div>
                        <div className="butcher-cut-meta-row">
                          <span
                            className={`list-code ${taskAlert.pendingCode ? 'is-pending-code' : ''}`}
                          >
                            {task.code}
                          </span>
                          <span className={`list-tray tray-badge ${task.tray}`}>{task.tray}</span>
                          {task.meta && !penBlankMode && (
                            <small className="butcher-meta-hint">Meta: {task.meta}</small>
                          )}
                        </div>
                        {taskAlert.hasAnyAlert && (
                          <div className="butcher-row-alert-tags no-print">
                            {taskAlert.criticalStock && (
                              <span
                                className="butcher-alert-tag is-crit"
                                title={taskAlert.criticalReason || 'Estoque Crítico'}
                              >
                                🔴 {taskAlert.criticalKind === 'ruptura' ? 'EST. CRÍTICO (RUPTURA)' : 'EST. CRÍTICO'}
                              </span>
                            )}
                            {taskAlert.pendingCode && (
                              <span
                                className="butcher-alert-tag is-pend"
                                title="Código PLU pendente ou provisório"
                              >
                                ⚠️ CÓD. PEND.
                              </span>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="butcher-manual-blank-cell">
                        <div className="butcher-quick-actions no-print">
                          <button
                            type="button"
                            className={`butcher-qbtn tone-ruptura ${task.status === 'Ruptura' ? 'is-active' : ''}`}
                            onClick={() => updateTaskField(task, { status: 'Ruptura' })}
                          >
                            Sim
                          </button>
                          <button
                            type="button"
                            className={`butcher-qbtn tone-done ${task.status !== 'Ruptura' && task.status !== 'Em Aberto' ? 'is-active' : ''}`}
                            onClick={() => updateTaskField(task, { status: 'Conferido' })}
                          >
                            Não
                          </button>
                        </div>
                        <div className="butcher-write-checks">
                          <span className="pen-check-item">
                            <span
                              className={`pen-box ${isRuptura ? 'is-checked is-ruptura' : ''}`}
                              aria-hidden="true"
                            />
                            SIM
                          </span>
                          <span className="pen-check-item">
                            <span
                              className={`pen-box ${isNotRuptura ? 'is-checked' : ''}`}
                              aria-hidden="true"
                            />
                            NÃO
                          </span>
                        </div>
                      </td>
                      <td className="butcher-manual-blank-cell">
                        <input
                          type="text"
                          className="butcher-inline-input no-print"
                          aria-label={`Quantidade feita para ${task.name}`}
                          placeholder="Kg / Bdj"
                          value={task.producedQty || task.meta || ''}
                          onChange={(e) =>
                            updateTaskField(task, {
                              producedQty: e.target.value,
                              meta: e.target.value,
                            })
                          }
                        />
                        <div className="butcher-write-qty">
                          <span className="pen-write-line">{qtyDisplay || '\u00a0'}</span>
                          <div className="pen-unit-row">
                            <span className="pen-check-item is-xs">
                              <span className="pen-box is-xs" aria-hidden="true" />
                              kg
                            </span>
                            <span className="pen-check-item is-xs">
                              <span className="pen-box is-xs" aria-hidden="true" />
                              bdj
                            </span>
                          </div>
                        </div>
                      </td>
                      <td className="butcher-manual-blank-cell">
                        <input
                          type="date"
                          className="butcher-inline-input no-print"
                          aria-label={`Data do bife para ${task.name}`}
                          value={task.beefDate || ''}
                          onChange={(e) => updateTaskField(task, { beefDate: e.target.value })}
                        />
                        <span className="butcher-write-blank">
                          {dateDisplay || '___ / ___'}
                        </span>
                      </td>
                      <td className="butcher-manual-blank-cell">
                        <div className="butcher-quick-actions no-print">
                          {QUICK_STATUS_BUTTONS.map((btn) => (
                            <button
                              key={btn.status}
                              type="button"
                              className={`butcher-qbtn tone-${btn.tone} ${task.status === btn.status ? 'is-active' : ''}`}
                              onClick={() => updateTaskField(task, { status: btn.status })}
                            >
                              {btn.label}
                            </button>
                          ))}
                        </div>
                        <div className="butcher-write-visto">
                          <div className="pen-visto-top">
                            <span className="pen-check-item is-xs">
                              <span
                                className={`pen-box is-xs ${isDone ? 'is-checked' : ''}`}
                                aria-hidden="true"
                              />
                              OK
                            </span>
                            <span className="pen-check-item is-xs">
                              <span
                                className={`pen-box is-xs ${isProd ? 'is-checked' : ''}`}
                                aria-hidden="true"
                              />
                              Prod.
                            </span>
                          </div>
                          <span className="pen-initial-line">Visto:</span>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {pageRows.length === 0 && (
                  <tr>
                    <td colSpan={7} style={{ textAlign: 'center', padding: '18px', color: '#64748b' }}>
                      Nenhum corte encontrado para o filtro selecionado.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
            </div>

            {isLastTaskPage && !needsExtraSignSheet && renderManualFooterBox()}

            <footer className="a4-sheet-footer">
              <span>
                Registro operacional: Data de Fabricação (Bifes), Ruptura (Sim/Não), Qtd. Produzida
                e Visto • {store.name}
              </span>
              <strong>
                Folha {sheetNum} de {totalSheets} • A4 (210 × 297 mm)
              </strong>
            </footer>
          </article>
        );
      })}

      {needsExtraSignSheet && (
        <article
          className={`a4-doc-sheet a4-butcher-sheet ${penBlankMode ? 'is-pen-blank' : ''}`}
          data-a4-page={totalSheets}
        >
          <header className="a4-mini-hdr is-butcher">
            <div>
              <span className="a4-mini-kicker">
                MODO AÇOUGUEIRO — FECHAMENTO DO TURNO, OCORRÊNCIAS &amp; ASSINATURAS
              </span>
              <h3>Fechamento Diário — {store.name}</h3>
            </div>
            <div className="a4-mini-right">
              <strong>Folha {totalSheets} de {totalSheets} (A4)</strong>
              <small>OS {osMeta.num || '_______'}</small>
            </div>
          </header>

          {renderManualFooterBox()}

          <footer className="a4-sheet-footer">
            <span>
              Adonai Supermercados • Fechamento do Modo Açougueiro • {store.name}
            </span>
            <strong>
              Folha {totalSheets} de {totalSheets} • A4 (210 × 297 mm)
            </strong>
          </footer>
        </article>
      )}
    </div>
  );
};
