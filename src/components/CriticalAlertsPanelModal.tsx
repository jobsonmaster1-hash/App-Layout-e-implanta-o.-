import React, { useEffect, useMemo, useState } from 'react';
import { trayClass } from '../data/adonaiData';
import { BoardKey } from '../types';
import { ConsolidatedActiveBoardsAlertsReport } from '../utils/realtimeAlerts';

interface CriticalAlertsPanelModalProps {
  open: boolean;
  storeName: string;
  report: ConsolidatedActiveBoardsAlertsReport;
  initialTab?: 'critical' | 'pending';
  onClose: () => void;
  onOpenBoardCell: (boardKey: BoardKey, rowIndex: number, colIndex: number) => void;
  onOpenBoardOnly: (boardKey: BoardKey) => void;
  onOpenButcherList: () => void;
  onNormalizeItem: (item: { code: string; name: string; tray: string }) => void;
}

export const CriticalAlertsPanelModal: React.FC<CriticalAlertsPanelModalProps> = ({
  open,
  storeName,
  report,
  initialTab = 'critical',
  onClose,
  onOpenBoardCell,
  onOpenBoardOnly,
  onOpenButcherList,
  onNormalizeItem,
}) => {
  const [tab, setTab] = useState<'critical' | 'pending'>(initialTab);
  const [boardFilter, setBoardFilter] = useState<BoardKey | 'ALL'>('ALL');
  const [search, setSearch] = useState('');

  useEffect(() => {
    if (open) {
      setTab(initialTab);
      setBoardFilter('ALL');
      setSearch('');
    }
  }, [open, initialTab]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const normalizedQuery = search.trim().toLowerCase();

  const filteredCriticalItems = useMemo(() => {
    return report.criticalItems.filter((item) => {
      if (boardFilter !== 'ALL' && item.boardKey !== boardFilter) return false;
      if (!normalizedQuery) return true;
      return (
        item.code.toLowerCase().includes(normalizedQuery) ||
        item.name.toLowerCase().includes(normalizedQuery) ||
        item.boardLabel.toLowerCase().includes(normalizedQuery)
      );
    });
  }, [report.criticalItems, boardFilter, normalizedQuery]);

  const filteredUnplaced = useMemo(() => {
    if (boardFilter !== 'ALL') return [];
    return report.unplacedCriticalTasks.filter((task) => {
      if (!normalizedQuery) return true;
      return (
        task.code.toLowerCase().includes(normalizedQuery) ||
        task.name.toLowerCase().includes(normalizedQuery) ||
        task.zone.toLowerCase().includes(normalizedQuery)
      );
    });
  }, [report.unplacedCriticalTasks, boardFilter, normalizedQuery]);

  const filteredPendingItems = useMemo(() => {
    return report.pendingCodeItems.filter((item) => {
      if (boardFilter !== 'ALL' && item.boardKey !== boardFilter) return false;
      if (!normalizedQuery) return true;
      return (
        item.code.toLowerCase().includes(normalizedQuery) ||
        item.name.toLowerCase().includes(normalizedQuery) ||
        item.boardLabel.toLowerCase().includes(normalizedQuery)
      );
    });
  }, [report.pendingCodeItems, boardFilter, normalizedQuery]);

  if (!open) return null;

  return (
    <div
      className="modal-backdrop open no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="critical-alerts-panel-title"
      data-testid="critical-alerts-modal"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal alerts-panel-modal" onClick={(e) => e.stopPropagation()}>
        <div className="apm-header">
          <div>
            <span className="apm-kicker">PAINEL CONSOLIDADO • PRANCHAS ATIVAS</span>
            <h2 id="critical-alerts-panel-title">
              Ruptura &amp; Estoque Crítico — {storeName}
            </h2>
            <p className="apm-subtitle">
              <strong data-testid="apm-critical-summary">
                {report.totalCriticalItems} {report.totalCriticalItems === 1 ? 'item crítico' : 'itens críticos'}
              </strong>
              {' · '}
              <span>
                {report.totalCriticalFronts} {report.totalCriticalFronts === 1 ? 'frente' : 'frentes'}
              </span>
              {' · '}
              <span>
                {report.totalCriticalBoards}{' '}
                {report.totalCriticalBoards === 1 ? 'prancha afetada' : 'pranchas afetadas'}
              </span>
              {' · '}
              <span>{report.totalPendingCodeItems} sem código</span>
            </p>
          </div>
          <button
            type="button"
            className="btn"
            data-testid="apm-close-btn"
            onClick={onClose}
            aria-label="Fechar painel consolidado"
          >
            ✕ Fechar
          </button>
        </div>

        <div className="apm-controls">
          <div className="apm-tabs" role="tablist" aria-label="Tipo de alerta consolidado">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'critical'}
              data-testid="apm-tab-critical"
              className={`apm-tab-btn is-crit ${tab === 'critical' ? 'is-active' : ''}`}
              onClick={() => setTab('critical')}
            >
              Ruptura &amp; Crítico ({report.totalCriticalItems})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'pending'}
              data-testid="apm-tab-pending"
              className={`apm-tab-btn is-pend ${tab === 'pending' ? 'is-active' : ''}`}
              onClick={() => setTab('pending')}
            >
              Códigos Pendentes ({report.totalPendingCodeItems})
            </button>
          </div>

          <input
            type="search"
            className="apm-search-input"
            data-testid="apm-search-input"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filtrar por código PLU, corte ou prancha..."
            aria-label="Filtrar alertas por código ou nome"
          />
        </div>

        <div className="apm-board-filters" role="group" aria-label="Filtrar por prancha ativa">
          <button
            type="button"
            className={`apm-board-btn ${boardFilter === 'ALL' ? 'is-active' : ''}`}
            data-testid="apm-board-filter-ALL"
            onClick={() => setBoardFilter('ALL')}
          >
            Todas as Pranchas (
            {tab === 'critical' ? report.totalCriticalItems : report.totalPendingCodeItems})
          </button>
          {report.perBoard.map((b) => {
            const count = tab === 'critical' ? b.criticalItemsCount : b.pendingCodeItemsCount;
            return (
              <button
                key={b.boardKey}
                type="button"
                className={`apm-board-btn ${boardFilter === b.boardKey ? 'is-active' : ''} ${
                  count > 0 ? 'has-items' : ''
                }`}
                data-testid={`apm-board-filter-${b.boardKey}`}
                onClick={() => setBoardFilter(b.boardKey)}
              >
                {b.boardLabel} ({count})
              </button>
            );
          })}
        </div>

        <div className="apm-body" data-testid="apm-list-body">
          {tab === 'critical' ? (
            filteredCriticalItems.length === 0 && filteredUnplaced.length === 0 ? (
              <div className="apm-empty" data-testid="apm-empty-state">
                <strong>Nenhum produto em ruptura ou estoque crítico</strong>
                <p>
                  {boardFilter === 'ALL'
                    ? 'Todas as pranchas ativas estão com abastecimento regular no momento.'
                    : 'Esta prancha não possui itens em ruptura ou saldo crítico no filtro atual.'}
                </p>
              </div>
            ) : (
              <div className="apm-list">
                {filteredCriticalItems.map((item) => {
                  const tc = trayClass(item.tray);
                  const previewPos = item.positions.slice(0, 2);
                  const extraPosCount = item.positions.length - previewPos.length;
                  return (
                    <div
                      key={item.id}
                      className="apm-row is-critical"
                      data-testid={`apm-item-${item.boardKey}-${item.code}`}
                    >
                      <div className="apm-row-main">
                        <div className="apm-row-top">
                          <span className="apm-code-badge">{item.code}</span>
                          <strong className="apm-cut-name">{item.name}</strong>
                          <span className={`sum-tray-chip ${tc}`}>{item.tray}</span>
                          <span className="apm-board-tag">{item.boardLabel}</span>
                          <span className="apm-reason-tag">
                            {item.criticalReason || 'Estoque crítico'}
                          </span>
                          {item.pendingCode && (
                            <span className="apm-pending-tag">SEM CÓD.</span>
                          )}
                        </div>
                        <div className="apm-row-meta">
                          <span>
                            <b>{item.fronts}</b> {item.fronts === 1 ? 'frente' : 'frentes'}
                          </span>
                          <span className="apm-positions-inline">
                            {previewPos.map((p, idx) => (
                              <button
                                key={`${p.rowIndex}-${p.colIndex}`}
                                type="button"
                                className="apm-pos-btn"
                                onClick={() =>
                                  onOpenBoardCell(item.boardKey, p.rowIndex, p.colIndex)
                                }
                                title={`Abrir posição ${p.slotAddress} em ${item.boardLabel}`}
                              >
                                {p.slotAddress}
                                {idx < previewPos.length - 1 ? '' : ''}
                              </button>
                            ))}
                            {extraPosCount > 0 && (
                              <small className="apm-extra-pos">+{extraPosCount} pos.</small>
                            )}
                          </span>
                        </div>
                      </div>
                      <div className="apm-row-actions">
                        <button
                          type="button"
                          className="btn btn-pb"
                          data-testid={`apm-open-${item.boardKey}-${item.code}`}
                          onClick={() =>
                            onOpenBoardCell(
                              item.boardKey,
                              item.firstRowIndex,
                              item.firstColIndex
                            )
                          }
                        >
                          📍 Abrir na Prancha
                        </button>
                        <button
                          type="button"
                          className="btn btn-green"
                          data-testid={`apm-normalize-${item.boardKey}-${item.code}`}
                          onClick={() =>
                            onNormalizeItem({
                              code: item.code,
                              name: item.name,
                              tray: item.tray,
                            })
                          }
                        >
                          ✅ Normalizar
                        </button>
                      </div>
                    </div>
                  );
                })}

                {filteredUnplaced.map((task, idx) => {
                  const tc = trayClass(task.tray);
                  return (
                    <div
                      key={`unplaced-${task.id || task.code}-${idx}`}
                      className="apm-row is-critical is-unplaced"
                      data-testid={`apm-unplaced-${task.code}`}
                    >
                      <div className="apm-row-main">
                        <div className="apm-row-top">
                          <span className="apm-code-badge">{task.code}</span>
                          <strong className="apm-cut-name">{task.name}</strong>
                          <span className={`sum-tray-chip ${tc}`}>{task.tray}</span>
                          <span className="apm-board-tag is-os">OS / Lista ({task.zone})</span>
                          <span className="apm-reason-tag">{task.criticalReason}</span>
                        </div>
                        <div className="apm-row-meta">
                          <span>
                            <b>{task.fronts}</b> {task.fronts === 1 ? 'frente' : 'frentes'} • Não
                            posicionado nas pranchas ativas
                          </span>
                        </div>
                      </div>
                      <div className="apm-row-actions">
                        <button
                          type="button"
                          className="btn"
                          onClick={() => {
                            onClose();
                            onOpenButcherList();
                          }}
                        >
                          📋 Ver na Lista
                        </button>
                        <button
                          type="button"
                          className="btn btn-green"
                          onClick={() =>
                            onNormalizeItem({
                              code: task.code,
                              name: task.name,
                              tray: task.tray,
                            })
                          }
                        >
                          ✅ Normalizar
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )
          ) : filteredPendingItems.length === 0 ? (
            <div className="apm-empty">
              <strong>Nenhum código pendente nas pranchas selecionadas</strong>
              <p>Todos os cortes ativos possuem código PLU válido ou EAN* cadastrado.</p>
            </div>
          ) : (
            <div className="apm-list">
              {filteredPendingItems.map((item) => {
                const tc = trayClass(item.tray);
                const previewPos = item.positions.slice(0, 2);
                const extraPosCount = item.positions.length - previewPos.length;
                return (
                  <div
                    key={item.id}
                    className={`apm-row ${item.criticalStock ? 'is-critical' : 'is-pending'}`}
                  >
                    <div className="apm-row-main">
                      <div className="apm-row-top">
                        <span className="apm-code-badge is-pending">{item.code}</span>
                        <strong className="apm-cut-name">{item.name}</strong>
                        <span className={`sum-tray-chip ${tc}`}>{item.tray}</span>
                        <span className="apm-board-tag">{item.boardLabel}</span>
                        {item.criticalStock && (
                          <span className="apm-reason-tag">
                            {item.criticalReason || 'Estoque crítico'}
                          </span>
                        )}
                      </div>
                      <div className="apm-row-meta">
                        <span>
                          <b>{item.fronts}</b> {item.fronts === 1 ? 'frente' : 'frentes'}
                        </span>
                        <span className="apm-positions-inline">
                          {previewPos.map((p) => (
                            <button
                              key={`${p.rowIndex}-${p.colIndex}`}
                              type="button"
                              className="apm-pos-btn"
                              onClick={() =>
                                onOpenBoardCell(item.boardKey, p.rowIndex, p.colIndex)
                              }
                            >
                              {p.slotAddress}
                            </button>
                          ))}
                          {extraPosCount > 0 && (
                            <small className="apm-extra-pos">+{extraPosCount} pos.</small>
                          )}
                        </span>
                      </div>
                    </div>
                    <div className="apm-row-actions">
                      <button
                        type="button"
                        className="btn btn-pb"
                        onClick={() =>
                          onOpenBoardCell(
                            item.boardKey,
                            item.firstRowIndex,
                            item.firstColIndex
                          )
                        }
                      >
                        🏷️ Regularizar Código
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="apm-footer">
          <div className="apm-footer-boards">
            {report.perBoard.map((b) => (
              <button
                key={b.boardKey}
                type="button"
                className="apm-footer-board-link"
                onClick={() => {
                  onClose();
                  onOpenBoardOnly(b.boardKey);
                }}
              >
                {b.boardLabel}: <b>{b.criticalItemsCount}</b> crít.
              </button>
            ))}
          </div>
          <button
            type="button"
            className="btn"
            onClick={() => {
              onClose();
              onOpenButcherList();
            }}
          >
            🔪 Abrir Modo Açougueiro
          </button>
        </div>
      </div>
    </div>
  );
};
