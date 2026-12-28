import React, { useMemo } from 'react';
import { BoardData, OSTask } from '../types';
import { BifeiraVisualCell, buildBifeiraVisualMap } from '../utils/bifeiraVisualMap';

interface BifeiraVisualMapProps {
  board: BoardData;
  osTasks: OSTask[];
  title?: string;
  subtitle?: string;
  cellFilter?: (cell: [string, string, string], ri: number, ci: number) => boolean;
  onCellClick?: (cell: BifeiraVisualCell) => void;
  onGoToBoard?: () => void;
  compact?: boolean;
  mode?: 'live' | 'blueprint';
  cleanPaper?: boolean;
}

const STATUS_BADGE_TEXT: Record<BifeiraVisualCell['status'], string> = {
  EMPTY: 'FURO',
  RUPTURA: 'RUPT',
  PROD: 'PROD',
  DONE: 'OK',
  PENDING: 'PEND',
  OPEN: '',
};

export const BifeiraVisualMap: React.FC<BifeiraVisualMapProps> = ({
  board,
  osTasks,
  title = 'Mapa Ilustrativo da Bifeira (Auditoria Zero Furos)',
  subtitle,
  cellFilter,
  onCellClick,
  onGoToBoard,
  compact = false,
  mode = 'live',
  cleanPaper = false,
}) => {
  const isBlueprint = mode === 'blueprint';
  const model = useMemo(
    () => buildBifeiraVisualMap(board, isBlueprint || cleanPaper ? [] : osTasks, { cellFilter }),
    [board, isBlueprint, cleanPaper, osTasks, cellFilter]
  );

  return (
    <section
      className={`bifeira-visual-map ${compact ? 'is-compact' : ''} ${
        model.gapCount > 0 ? 'has-gaps' : 'no-gaps'
      }`}
      data-testid="bifeira-visual-map"
      aria-label="Mapa Ilustrativo da Bifeira"
    >
      <div className="bvm-header">
        <div>
          <div className="bvm-title-row">
            <strong>🗺️ {title}</strong>
            <span
              className={`bvm-gap-status ${isBlueprint || model.gapCount === 0 ? 'ok' : 'warn'}`}
            >
              {isBlueprint
                ? '✓ Padrão Premium • 100% Planejado'
                : model.gapCount === 0
                  ? '✓ Zero Furos no Balcão'
                  : `⚠️ ${model.gapCount} ${model.gapCount === 1 ? 'Furo' : 'Furos'} / Vazio`}
            </span>
          </div>
          <p className="bvm-sub">
            {subtitle ||
              `${model.boardTitle} • ${model.doors.length} portas · ${model.colHeaders.length} posições × ${model.rows.length} linhas (Linha 1–${model.rows.length}) • Endereçamento Porta · Posição — Linha`}
          </p>
        </div>
        {onGoToBoard && !cleanPaper && (
          <button
            type="button"
            className="btn btn-pb no-print"
            style={{ padding: '4px 9px', fontSize: '10.5px' }}
            onClick={onGoToBoard}
          >
            ✏️ Ajustar na Prancha
          </button>
        )}
      </div>

      <div className="bvm-metrics-strip" aria-label="Resumo do mapa ilustrativo">
        <span className="bvm-metric">
          Portas: <b>{model.doors.length}</b> · Frentes:{' '}
          <b>
            {isBlueprint
              ? `${model.totalSlots}/${model.totalSlots} (Padrão)`
              : `${model.occupiedSlots}/${model.totalSlots}`}
          </b>
        </span>
        {isBlueprint ? (
          <>
            <span className="bvm-metric is-ok">
              Linhas: <b>1–{model.rows.length} (Topo → Base VÁC)</b>
            </span>
            <span className="bvm-metric is-ok">
              Status: <b>✓ Padrão Premium Vigente</b>
            </span>
          </>
        ) : cleanPaper ? (
          <>
            <span className="bvm-metric is-ok">
              Linhas: <b>1–{model.rows.length} (Topo → Base VÁC)</b>
            </span>
            <span className={`bvm-metric ${model.gapCount > 0 ? 'is-danger' : 'is-ok'}`}>
              Furos: <b>{model.gapCount}</b>
            </span>
            {model.ruleConflictCount > 0 && (
              <span className="bvm-metric is-warn">
                Alertas VÁC/Base: <b>{model.ruleConflictCount}</b>
              </span>
            )}
            <span className="bvm-metric">
              Rupturas (caneta): <b>____</b>
            </span>
          </>
        ) : (
          <>
            <span className={`bvm-metric ${model.gapCount > 0 ? 'is-danger' : 'is-ok'}`}>
              Furos: <b>{model.gapCount}</b>
            </span>
            <span className={`bvm-metric ${model.rupturaCount > 0 ? 'is-danger' : ''}`}>
              Ruptura: <b>{model.rupturaCount}</b>
            </span>
            <span className={`bvm-metric ${model.inProdCount > 0 ? 'is-prod' : ''}`}>
              Produção: <b>{model.inProdCount}</b>
            </span>
            <span className="bvm-metric is-ok">
              OK / Abast.: <b>{model.doneCount}</b>
            </span>
            {model.ruleConflictCount > 0 && (
              <span
                className="bvm-metric is-warn"
                title="Itens VÁC fora da Base ou não-VÁC na Linha Base"
              >
                Regras VÁC/Base: <b>{model.ruleConflictCount} alerta(s)</b>
              </span>
            )}
            {model.pendingCodeCount > 0 && (
              <span className="bvm-metric is-warn">
                Cód. pendentes: <b>{model.pendingCodeCount}</b>
              </span>
            )}
          </>
        )}
      </div>

      {!isBlueprint && model.emptyGaps.length > 0 && (
        <div className="bvm-gaps-alert" data-testid="bvm-gaps-alert">
          <strong>⚠️ Atenção — Furos detectados no mapa:</strong>{' '}
          {model.emptyGaps
            .slice(0, 12)
            .map((g) => g.slotAddress)
            .join(' · ')}
          {model.emptyGaps.length > 12 ? ` (+${model.emptyGaps.length - 12} mais)` : ''}
        </div>
      )}

      <div className="bvm-grid-scroll">
        <table className="bvm-grid-table">
          <thead>
            <tr className="bvm-door-tr">
              <th className="bvm-corner-th bvm-door-corner">Portas</th>
              {model.doors.map((door) => (
                <th
                  key={door.doorLabel}
                  colSpan={door.spanCount}
                  className={`bvm-door-th ${door.exceedsTwoPositions ? 'is-over' : ''}`}
                  style={{
                    background: door.headerBackground,
                    color: door.headerTextColor,
                  }}
                  title={`${door.displayTitle} (${door.positions.join(' · ')}) — ${door.sectorSummary}`}
                >
                  <span>{door.displayTitle}</span>
                  <small>
                    {door.positions.join('·')}
                    {door.exceedsTwoPositions ? ` (${door.spanCount} pos.)` : ''}
                  </small>
                </th>
              ))}
            </tr>
            <tr>
              <th className="bvm-corner-th">Linha</th>
              {model.colHeaders.map((col) => {
                const posMatch = col.slotCode.match(/[·\-]\s*([A-Z0-9]+)$/i);
                const compactCol = posMatch
                  ? `${posMatch[1].toUpperCase()} · Col. ${col.colIndex + 1}`
                  : `Col. ${col.colIndex + 1}`;
                return (
                  <th
                    key={col.colIndex}
                    className={`bvm-col-th ${col.hasGap ? 'has-gap' : ''}`}
                    style={{
                      background: col.color,
                      color: col.textColor,
                    }}
                    title={`${col.slotCode} (Col. ${col.colIndex + 1}) — ${col.subLabel}`}
                  >
                    <span className="bvm-col-num">{compactCol}</span>
                    {col.subLabel && <span className="bvm-col-sub">{col.subLabel}</span>}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {model.rows.map((row) => (
              <tr key={row.rowIndex} className={row.isBase ? 'bvm-base-row' : ''}>
                <th className="bvm-row-th" scope="row">
                  <span className="bvm-row-name">{row.lineCode}</span>
                  <span className="bvm-row-hint">{row.lineClass.toUpperCase()}</span>
                </th>
                {row.cells.map((cell) => {
                  const statusClass = isBlueprint || cleanPaper
                    ? 'is-blueprint'
                    : `is-${cell.status.toLowerCase()}`;
                  const trayClass = cell.tray ? `tray-${cell.tray}` : 'tray-empty';
                  const clickable = Boolean(
                    !isBlueprint && onCellClick && cell.occupied && !cell.filteredOut
                  );
                  const showCodeWarn = !isBlueprint && !cleanPaper && cell.needsCodeAttention;
                  const showConflict = !isBlueprint && !cleanPaper && cell.hasRuleConflict;
                  const badgeText = isBlueprint || cleanPaper ? '' : STATUS_BADGE_TEXT[cell.status];
                  return (
                    <td
                      key={`${row.rowIndex}-${cell.colIndex}`}
                      className={`bvm-cell ${statusClass} ${trayClass} ${
                        !isBlueprint && cell.filteredOut ? 'is-dimmed' : ''
                      } ${showCodeWarn ? 'has-code-warn' : ''} ${
                        showConflict ? 'has-rule-conflict' : ''
                      } ${clickable ? 'is-clickable' : ''}`}
                      title={
                        isBlueprint
                          ? `${cell.slotAddress}: ${cell.name} (Cód. ${cell.code} • ${cell.tray})`
                          : cell.occupied
                            ? `${cell.slotAddress}: ${cell.name} (Cód. ${cell.code} • ${cell.tray}) — ${cell.rawStatus || 'Em Aberto'}${cell.conflictTitle ? ` • ⚠ ${cell.conflictTitle}` : ''}`
                            : `${cell.slotAddress}: Espaço vazio (FURO)`
                      }
                    >
                      {clickable ? (
                        <button
                          type="button"
                          className="bvm-cell-btn"
                          onClick={() => onCellClick?.(cell)}
                          aria-label={`${cell.slotAddress}: ${cell.name} (${cell.tray})`}
                        >
                          <span className="bvm-cell-name">{cell.shortName}</span>
                          <span className="bvm-cell-meta">
                            <span>{cell.code}</span>
                            {badgeText ? (
                              <strong className="bvm-cell-state">{badgeText}</strong>
                            ) : (
                              <span>{cell.tray}</span>
                            )}
                          </span>
                        </button>
                      ) : (
                        <div className="bvm-cell-inner">
                          <span className="bvm-cell-name">
                            {cell.occupied ? cell.shortName : isBlueprint ? '—' : 'FURO'}
                          </span>
                          <span className="bvm-cell-meta">
                            <span>
                              {cell.occupied
                                ? isBlueprint && cell.needsCodeAttention
                                  ? 'PLU'
                                  : cell.code
                                : isBlueprint
                                  ? 'PADRÃO'
                                  : 'VAZIO'}
                            </span>
                            {badgeText ? (
                              <strong className="bvm-cell-state">{badgeText}</strong>
                            ) : (
                              <span>{cell.tray}</span>
                            )}
                          </span>
                        </div>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="bvm-legend">
        {isBlueprint ? (
          <>
            <span>
              <i className="bvm-dot is-done" /> Referência Oficial Padrão Premium
            </span>
            <span>
              <b>B-2</b> Prep. • <b>B-3</b> Bife Diário • <b>B-4</b> Especial • <b>ATM</b> Extra Limpo • <b>VÁC</b> Peça
            </span>
          </>
        ) : cleanPaper ? (
          <>
            <span>
              <b>Legenda de campo (caneta):</b> Circule ou risque em vermelho itens em <b>Ruptura</b> • <b>✓</b> abastecido
            </span>
            <span>
              <b>B-2</b> Prep. • <b>B-3</b> Bife • <b>B-4</b> Esp. • <b>ATM</b> E.L. • <b>VÁC</b> Peça
            </span>
          </>
        ) : (
          <>
            <span>
              <i className="bvm-dot is-empty" /> Furo / Vazio
            </span>
            <span>
              <i className="bvm-dot is-ruptura" /> Ruptura
            </span>
            <span>
              <i className="bvm-dot is-prod" /> Em Produção
            </span>
            <span>
              <i className="bvm-dot is-done" /> Abastecido / OK
            </span>
            <span>
              <i className="bvm-dot is-warn" /> Cód.* / Regra VÁC-Base
            </span>
          </>
        )}
        <span className="bvm-legend-right">
          Linha 1 (Topo) → Linha 5 (Inferior) (Bandejas/PCT/KIT) • <b>Linha 6 (Base)</b> (Exclusivo VÁC)
        </span>
      </div>
    </section>
  );
};
