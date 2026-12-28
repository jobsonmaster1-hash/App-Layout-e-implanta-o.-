import React, { useMemo, useState } from 'react';
import { trayClass } from '../data/adonaiData';
import { BoardData, CatalogItem, StoreInfo } from '../types';
import {
  formatBifeiraCommunicationBrief,
  validateBifeiraGovernance,
} from '../utils/bifeiraGovernance';
import {
  collectBoardSectorLegend,
  getSectorContrastText,
  normalizeSectorHex,
} from '../utils/sectorColors';

interface BifeiraCommunicationPanelProps {
  board: BoardData;
  store: StoreInfo;
  catalog: CatalogItem[];
  onApplyEightDoorTemplate?: () => void;
  onOpenCellModal: (rowIndex: number, colIndex: number) => void;
  onNotify: (msg: string) => void;
  onClose: () => void;
}

export const BifeiraCommunicationPanel: React.FC<BifeiraCommunicationPanelProps> = ({
  board,
  store,
  catalog,
  onApplyEightDoorTemplate,
  onOpenCellModal,
  onNotify,
  onClose,
}) => {
  const [showSlotMatrix, setShowSlotMatrix] = useState<boolean>(true);
  const report = useMemo(
    () => validateBifeiraGovernance(board, catalog),
    [board, catalog]
  );
  const sectorLegend = useMemo(() => collectBoardSectorLegend(board.cols), [board.cols]);

  const handleCopyBrief = async () => {
    const text = formatBifeiraCommunicationBrief(board, store.name, catalog);
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        onNotify('📋 Planograma, resumo de embalagens e checklist copiados!');
        return;
      }
    } catch {
      // Fallback below
    }
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    document.body.removeChild(ta);
    onNotify('📋 Planograma, resumo de embalagens e checklist copiados!');
  };

  return (
    <section
      className="bifeira-comm-panel no-print"
      data-testid="bifeira-comm-panel"
      aria-label="Comunicação, Regras Rígidas e Auditoria da Bifeira"
    >
      <div className="bcomm-hdr">
        <div className="bcomm-hdr-title">
          <span className="bcomm-kicker">
            ASSISTENTE TÉCNICO DE MERCHANDISING &amp; COMUNICAÇÃO DA BIFEIRA • {store.name.toUpperCase()}
          </span>
          <h3>
            Mapa Operacional por Porta &amp; Linha ({report.doorCount} Portas · {report.totalCols}{' '}
            Frentes/Linha × {report.totalRows} Linhas)
          </h3>
          <p>
            Endereçamento padrão <code>Porta · Posição — Linha</code> · Capacidade alvo: 2
            posições por porta (A e B) · Linha 6 (Base) exclusiva para peças a vácuo (VÁC).
          </p>
        </div>

        <div className="bcomm-hdr-actions">
          {onApplyEightDoorTemplate && (
            <button
              type="button"
              className={`btn ${report.isEightDoorTwoPosModel ? 'btn-green' : 'btn-gold'}`}
              data-testid="apply-8door-bifeira-btn"
              onClick={onApplyEightDoorTemplate}
              title="Padronizar a Bifeira no formato 8 Portas × 2 Posições (16 Frentes × 6 Linhas, Linha 6 Base 100% VÁC)"
            >
              {report.isEightDoorTwoPosModel
                ? '✓ Padrão 8 Portas × 2 Pos. Ativo'
                : '📐 Aplicar Modelo 8 Portas × 2 Pos. (16 Frt.)'}
            </button>
          )}
          <button
            type="button"
            className="btn btn-pb"
            data-testid="copy-bifeira-brief-btn"
            onClick={() => void handleCopyBrief()}
          >
            📋 Copiar Grade &amp; Checklist
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => setShowSlotMatrix((prev) => !prev)}
          >
            {showSlotMatrix ? '🙈 Ocultar Grade Porta × Linha' : '📊 Ver Grade Porta × Linha'}
          </button>
          <button
            type="button"
            className="btn btn-red"
            onClick={onClose}
            aria-label="Fechar painel de comunicação da bifeira"
          >
            ✖ Fechar
          </button>
        </div>
      </div>

      <div className="bcomm-top-grid">
        <div className="bcomm-card">
          <div className="bcomm-card-hdr">
            <strong>1. Classificação das Linhas (Linha 1–6)</strong>
            <span className={`bcomm-pill ${report.hasSixStandardLines ? 'ok' : 'warn'}`}>
              {report.hasSixStandardLines ? '✓ 6 Linhas Padrão' : `${report.totalRows} Linhas`}
            </span>
          </div>
          <div className="bcomm-lines-list">
            {report.lines.map((line) => {
              const rowCells = board.cells[line.rowIndex] || [];
              const occ = rowCells.filter(
                (c) => c && c[0] && c[0].trim() !== '' && c[0] !== 'Vazio' && c[0] !== '---'
              ).length;
              return (
                <div key={line.rowIndex} className={`bcomm-line-chip ${line.isBase ? 'is-base' : ''}`}>
                  <strong>{line.lineLabel}</strong>
                  <span>
                    {occ}/{report.totalCols} frentes
                    {line.isBase ? ' • Exclusivo VÁC' : ''}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="bcomm-card">
          <div className="bcomm-card-hdr">
            <strong>2. Ocupação &amp; Frentes por Embalagem</strong>
            <span className="bcomm-pill ok">
              {report.occupiedSlots}/{report.totalSlots} ({report.occupancyPct}%)
            </span>
          </div>
          <div className="bcomm-tray-grid">
            {report.trayBreakdown.map((item) => (
              <div key={item.tray} className="bcomm-tray-box">
                <span className={`sum-tray-chip ${trayClass(item.tray)}`}>{item.tray}</span>
                <strong>{item.count} frt.</strong>
                <small>{item.pct}%</small>
              </div>
            ))}
          </div>
        </div>

        <div className="bcomm-card">
          <div className="bcomm-card-hdr">
            <strong>3. Validação &amp; Conflitos de Capacidade</strong>
            <span
              className={`bcomm-pill ${
                report.conflicts.length === 0
                  ? 'ok'
                  : report.errorCount > 0
                    ? 'err'
                    : 'warn'
              }`}
            >
              {report.conflicts.length === 0
                ? '✓ 0 Conflitos'
                : `${report.conflicts.length} Alerta(s)`}
            </span>
          </div>
          {report.conflicts.length === 0 ? (
            <div className="bcomm-clean-msg">
              ✓ Nenhuma peça VÁC fora da Linha 6 (Base), todas as portas com até 2 posições (A/B) e
              zero furos na exposição.
            </div>
          ) : (
            <ul className="bcomm-conflicts-list">
              {report.conflicts.slice(0, 8).map((cf) => (
                <li
                  key={cf.id}
                  className={cf.severity === 'error' ? 'is-err' : 'is-warn'}
                >
                  <div>
                    <strong>{cf.address}</strong> — {cf.title}
                    <small>{cf.detail}</small>
                  </div>
                  {typeof cf.rowIndex === 'number' && typeof cf.colIndex === 'number' && (
                    <button
                      type="button"
                      className="btn btn-pb"
                      style={{ padding: '2px 7px', fontSize: '10px', flexShrink: 0 }}
                      onClick={() => onOpenCellModal(cf.rowIndex!, cf.colIndex!)}
                    >
                      Corrigir
                    </button>
                  )}
                </li>
              ))}
              {report.conflicts.length > 8 && (
                <li className="bcomm-more-conflicts">
                  + {report.conflicts.length - 8} alerta(s) adicional(is) — use “Copiar Grade &amp;
                  Checklist” para ver a lista completa.
                </li>
              )}
            </ul>
          )}
        </div>
      </div>

      {showSlotMatrix && (
        <div className="bcomm-matrix-card">
          <div className="bcomm-card-hdr">
            <strong>
              4. Grade Completa por Porta e Linha — Clique em qualquer slot para editar
            </strong>
            <span className="bcomm-matrix-hint">
              Formato: <code>Porta · Posição — Linha (Classe)</code>
            </span>
          </div>
          {sectorLegend.length > 0 && (
            <div className="bcomm-sector-legend" data-testid="bcomm-sector-legend">
              <span className="bcomm-sector-legend-title">Cores por Setor:</span>
              {sectorLegend.map((item) => (
                <span
                  key={item.hex}
                  className="bcomm-sector-chip"
                  style={{ background: item.hex, color: item.textHex }}
                >
                  <strong>{item.label}</strong>
                  <small>{item.count} pos.</small>
                </span>
              ))}
            </div>
          )}
          <div className="bcomm-table-scroll">
            <table className="bcomm-slot-table">
              <thead>
                <tr>
                  <th rowSpan={2} className="bcomm-line-th">
                    Linha
                  </th>
                  {report.doors.map((door) => (
                    <th
                      key={door.doorLabel}
                      colSpan={door.spanCount}
                      className={`bcomm-door-th ${door.exceedsTwoPositions ? 'is-over' : ''}`}
                      style={{
                        background: door.headerBackground,
                        color: door.headerTextColor,
                      }}
                    >
                      {door.displayTitle} ({door.positions.join('·')})
                      {door.exceedsTwoPositions ? ` ⚠ ${door.spanCount} pos.` : ''}
                    </th>
                  ))}
                </tr>
                <tr>
                  {report.slotMatrix[0]?.map((slot) => {
                    const colColor = normalizeSectorHex(board.cols[slot.colIndex]?.c);
                    const colText = getSectorContrastText(colColor);
                    const colLabel = board.cols[slot.colIndex]?.l || '';
                    return (
                      <th
                        key={slot.colIndex}
                        className="bcomm-pos-th"
                        style={{
                          background: colColor,
                          color: colText,
                        }}
                        title={`${slot.slotCode} — ${colLabel}`}
                      >
                        <span className="bcomm-pos-code">{slot.slotCode}</span>
                        {colLabel && <span className="bcomm-pos-sector">{colLabel}</span>}
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {report.lines.map((line, ri) => (
                  <tr key={line.rowIndex} className={line.isBase ? 'is-base-row' : ''}>
                    <th scope="row" className="bcomm-line-cell">
                      <strong>{line.lineCode}</strong>
                      <span>{line.lineClass}</span>
                    </th>
                    {report.slotMatrix[ri].map((slot, ci) => {
                      const [name, code, tray] = board.cells[ri]?.[ci] || [
                        'Vazio',
                        '---',
                        'B-3',
                      ];
                      const hasConflict = report.conflicts.some(
                        (c) => c.rowIndex === ri && c.colIndex === ci
                      );
                      return (
                        <td
                          key={ci}
                          className={`bcomm-slot-td ${hasConflict ? 'has-conflict' : ''}`}
                        >
                          <button
                            type="button"
                            className="bcomm-slot-btn"
                            onClick={() => onOpenCellModal(ri, ci)}
                            title={`${slot.fullAddress} → ${name} (Cód. ${code} • ${tray})`}
                          >
                            <span className="bcomm-slot-coord">{slot.compactAddress}</span>
                            <span className="bcomm-slot-name">{name}</span>
                            <span className="bcomm-slot-meta">
                              <em>{code}</em>
                              <strong className={`sum-tray-chip ${trayClass(tray)}`}>{tray}</strong>
                            </span>
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <div className="bcomm-checklist-card">
        <div className="bcomm-card-hdr">
          <strong>5. Checklist Curto de Reposição &amp; Auditoria para o Açougue</strong>
          <span className="bcomm-matrix-hint">Leitura rápida de balcão antes da abertura</span>
        </div>
        <div className="bcomm-checklist-grid">
          {report.checklist.map((chk) => (
            <div
              key={chk.id}
              className={`bcomm-chk-item ${chk.status === 'ok' ? 'is-ok' : 'is-warn'}`}
            >
              <strong>
                {chk.status === 'ok' ? '☑' : '⚠'} {chk.title}
              </strong>
              <small>{chk.detail}</small>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};
