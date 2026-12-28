import React from 'react';
import { StudioSummary } from '../utils/summaryMetrics';

interface TopSummaryBarProps {
  summary: StudioSummary;
  storeName: string;
  completedCount: number;
  totalStoresCount: number;
  isCurrentStoreCompleted: boolean;
  alertBell?: {
    criticalItems: number;
    pendingCodeItems: number;
  };
  onOpenAlertsPanel?: () => void;
  onOpenCatalog: (filter: 'all' | 'uncoded') => void;
  onOpenBook: () => void;
  onOpenCompleted: () => void;
}

const BOARD_LABELS: Record<string, string> = {
  pa: '🐟 Prancha A',
  pb: '🥩 Prancha B',
  bov: '🐂 Bifeira (Bovinos)',
  sui: '🐷 Suínos',
  ave: '🐔 Aves',
};

export const TopSummaryBar: React.FC<TopSummaryBarProps> = ({
  summary,
  storeName,
  completedCount,
  totalStoresCount,
  isCurrentStoreCompleted,
  alertBell,
  onOpenAlertsPanel,
  onOpenCatalog,
  onOpenBook,
  onOpenCompleted,
}) => {
  const { totalCatalogItems, uncodedCatalogCount, catalogByProtein, activeBoard, allBoards } =
    summary;
  const activeName = BOARD_LABELS[summary.activeBoardKey] || 'Prancha';
  const occColor =
    activeBoard.percent >= 90 ? '#22c55e' : activeBoard.percent >= 60 ? '#f59e0b' : '#ef4444';
  const hasUncoded = uncodedCatalogCount > 0 || activeBoard.uncodedPositions > 0;
  const critCount = alertBell?.criticalItems ?? 0;
  const pendCount = alertBell?.pendingCodeItems ?? 0;
  const bellTotal = critCount > 0 ? critCount : pendCount;
  const bellTone = critCount > 0 ? 'is-critical' : pendCount > 0 ? 'is-warning' : 'is-ok';

  return (
    <section className="summary-bar no-print" aria-label="Painel resumo em tempo real">
      <div className="summary-bar-left">
        <span className="summary-store-tag" title={storeName}>
          📊 RESUMO AO VIVO
        </span>

        <button
          type="button"
          className="summary-kpi summary-kpi-btn"
          data-testid="summary-card-catalog"
          onClick={() => onOpenCatalog('all')}
          title="Abrir catálogo completo"
        >
          <span className="summary-kpi-lbl">📚 Itens cadastrados</span>
          <strong className="summary-kpi-val" data-testid="summary-total-catalog">
            {totalCatalogItems}
          </strong>
          <span className="summary-kpi-sub">
            🐂 {catalogByProtein.Bovinos} Bov • 🐷 {catalogByProtein.Suínos} Suí • 🐔{' '}
            {catalogByProtein.Aves} Ave
          </span>
        </button>

        <button
          type="button"
          className={`summary-kpi summary-kpi-btn ${hasUncoded ? 'is-warn' : 'is-ok'}`}
          data-testid="summary-card-uncoded"
          onClick={() => onOpenCatalog('uncoded')}
          title="Filtrar produtos sem código no catálogo"
        >
          <span className="summary-kpi-lbl">
            {hasUncoded ? '⚠️ Sem código' : '✅ Sem código'}
          </span>
          <strong className="summary-kpi-val" data-testid="summary-uncoded-catalog">
            {uncodedCatalogCount}
          </strong>
          <span className="summary-kpi-sub" data-testid="summary-uncoded-board">
            {activeBoard.uncodedPositions} na {activeName}
          </span>
        </button>

        <button
          type="button"
          className={`summary-kpi summary-kpi-btn ${isCurrentStoreCompleted ? 'is-ok' : ''}`}
          data-testid="summary-card-completed"
          onClick={onOpenCompleted}
          title="Abrir Lojas Concluídas e layouts salvos"
        >
          <span className="summary-kpi-lbl">🏆 Concluídas</span>
          <strong className="summary-kpi-val" data-testid="summary-completed-count">
            {completedCount}/{totalStoresCount}
          </strong>
          <span className="summary-kpi-sub">
            {isCurrentStoreCompleted ? '✅ Loja atual entregue' : '⏳ Em implantação'}
          </span>
        </button>
      </div>

      <div className="summary-bar-right">
        <button
          type="button"
          className="summary-kpi summary-kpi-btn summary-kpi-occ"
          data-testid="summary-occupancy-block"
          onClick={onOpenBook}
          title="Abrir Álbum / Book de Implantação desta loja"
        >
          <div className="summary-occ-text">
            <span className="summary-kpi-lbl">🗄️ Ocupação ({activeName})</span>
            <strong className="summary-kpi-val" data-testid="summary-active-occupancy">
              {activeBoard.percent}% ({activeBoard.occupied}/{activeBoard.total})
            </strong>
            <span className="summary-kpi-sub" data-testid="summary-all-occupancy">
              Loja: {allBoards.occupied}/{allBoards.total} ({allBoards.percent}%)
            </span>
          </div>
          <div
            className="summary-occ-track"
            role="progressbar"
            aria-label={`Ocupação de prateleiras ${activeName}`}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={activeBoard.percent}
          >
            <div
              className="summary-occ-fill"
              style={{ width: `${activeBoard.percent}%`, backgroundColor: occColor }}
            />
          </div>
        </button>

        {onOpenAlertsPanel && (
          <button
            type="button"
            className={`alert-bell-btn ${bellTone}`}
            data-testid="top-alerts-bell"
            onClick={onOpenAlertsPanel}
            title={
              critCount > 0
                ? `${critCount} produto(s) em ruptura ou estoque crítico nas pranchas ativas • Clique para abrir painel consolidado`
                : pendCount > 0
                  ? `${pendCount} produto(s) com código pendente • Clique para ver painel`
                  : 'Alertas em tempo real: sem estoque crítico nas pranchas ativas'
            }
            aria-label={`Painel consolidado de alertas (${critCount} críticos, ${pendCount} sem código)`}
          >
            <span className="alert-bell-icon" aria-hidden="true">
              🔔
            </span>
            {bellTotal > 0 && (
              <span className="alert-bell-badge" data-testid="top-alerts-bell-count">
                {bellTotal}
              </span>
            )}
          </button>
        )}
      </div>
    </section>
  );
};
