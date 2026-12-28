import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { FORMATS, trayClass } from '../data/adonaiData';
import {
  BoardData,
  BoardExtraFrame,
  BoardKey,
  BoardSectionVisibility,
  CatalogItem,
  EpsonPaperKey,
  FormatKey,
  MosaicSheetsCount,
  OSTask,
  PhotoState,
  StoreInfo,
} from '../types';
import { validateBifeiraGovernance } from '../utils/bifeiraGovernance';
import { clampBatchCount } from '../utils/boardEditor';
import { analyzeBoardPlacements, buildSyncedSummaryInfo } from '../utils/boardSummarySync';
import { ChainStageKey, FullChainAlignmentReport } from '../utils/chainAlignment';
import { getMosaicLayout, getPrintCssVars } from '../utils/printHelpers';
import { PranchaBAlignmentReport } from '../utils/osAlignment';
import {
  buildAlertCutKey,
  coordKey,
  evaluateBoardCellAlerts,
} from '../utils/realtimeAlerts';
import {
  collectBoardSectorLegend,
  getSectorContrastText,
  normalizeSectorHex,
} from '../utils/sectorColors';
import { isPendingBoardCode } from '../utils/summaryMetrics';
import { BifeiraCommunicationPanel } from './BifeiraCommunicationPanel';
import { BoardExtraFrameCard } from './BoardExtraFrameCard';
import { StudioPrintTarget } from './BoardFramesStudioModal';
import { ChainAlignmentStrip } from './ChainAlignmentStrip';
import { PhotoEditorCard } from './PhotoEditorCard';

const BATCH_QTY_OPTIONS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const;

interface PlanogramSlideProps {
  boardKey: BoardKey;
  board: BoardData;
  photo: PhotoState;
  extraFrames: BoardExtraFrame[];
  sectionVisibility?: BoardSectionVisibility;
  store: StoreInfo;
  crestSrc: string | null;
  currentFormat: FormatKey;
  mosaicSheets: MosaicSheetsCount;
  mosaicPaper?: EpsonPaperKey;
  mosaicPreviewOpen: boolean;
  screenScale: number;
  printing: boolean;
  alignment?: PranchaBAlignmentReport;
  chainAlignment?: FullChainAlignmentReport;
  bovSyncWithPb?: boolean;
  summarySynced?: boolean;
  catalog?: CatalogItem[];
  osTasks?: OSTask[];
  onApplyEightDoorBifeira?: () => void;
  onToggleBovSync?: () => void;
  onToggleSummarySync?: () => void;
  onSyncAllViews?: () => void;
  onNavigateChainStage?: (stage: ChainStageKey) => void;
  onOpenOS?: () => void;
  onPhotoChange: (next: PhotoState, persist?: boolean) => void;
  onExtraFrameChange: (frameId: string, next: BoardExtraFrame, persist?: boolean) => void;
  onAddExtraFrame: () => void;
  onRemoveExtraFrame: (frameId: string) => void;
  onOpenFramesStudio: (target?: StudioPrintTarget) => void;
  onToggleSection?: (part: keyof BoardSectionVisibility) => void;
  onOpenSummaryEdit?: () => void;
  onNotify: (msg: string) => void;
  onOpenCellModal: (rowIndex: number, colIndex: number) => void;
  onOpenColModal: (colIndex: number) => void;
  onRenameRow: (rowIndex: number) => void;
  onAddCol: (side: 'left' | 'right', count?: number) => void;
  onRemoveCol: (side: 'left' | 'right', count?: number) => void;
  onAddRow: (position: 'top' | 'bottom', count?: number) => void;
  onRemoveRow: (position: 'top' | 'bottom', count?: number) => void;
  onSaveAll: () => void;
  canUndo?: boolean;
  canRedo?: boolean;
  undoCount?: number;
  redoCount?: number;
  lastUndoLabel?: string;
  lastRedoLabel?: string;
  onUndo?: () => void;
  onRedo?: () => void;
  alertFilter?: 'ALL' | 'CRITICAL' | 'PENDING_CODE';
  pullPlacementActive?: boolean;
}

export const PlanogramSlide: React.FC<PlanogramSlideProps> = ({
  boardKey,
  board,
  photo,
  extraFrames,
  sectionVisibility = { showPhoto: true, showSummary: true, showGrid: true },
  store,
  crestSrc,
  currentFormat,
  mosaicSheets,
  mosaicPaper = 'a4',
  mosaicPreviewOpen,
  screenScale,
  printing,
  alignment,
  chainAlignment,
  bovSyncWithPb = true,
  summarySynced = true,
  catalog,
  osTasks = [],
  onApplyEightDoorBifeira,
  onToggleBovSync,
  onToggleSummarySync,
  onSyncAllViews,
  onNavigateChainStage,
  onOpenOS,
  onPhotoChange,
  onExtraFrameChange,
  onAddExtraFrame,
  onRemoveExtraFrame,
  onOpenFramesStudio,
  onToggleSection,
  onOpenSummaryEdit,
  onNotify,
  onOpenCellModal,
  onOpenColModal,
  onRenameRow,
  onAddCol,
  onRemoveCol,
  onAddRow,
  onRemoveRow,
  onSaveAll,
  canUndo = false,
  canRedo = false,
  undoCount = 0,
  redoCount = 0,
  lastUndoLabel = '',
  lastRedoLabel = '',
  onUndo,
  onRedo,
  alertFilter = 'ALL',
  pullPlacementActive = false,
}) => {
  const slideRef = useRef<HTMLDivElement | null>(null);
  const mosaicContainerRef = useRef<HTMLDivElement | null>(null);
  const [leftColQty, setLeftColQty] = useState<number>(1);
  const [rightColQty, setRightColQty] = useState<number>(1);
  const [topRowQty, setTopRowQty] = useState<number>(1);
  const [bottomRowQty, setBottomRowQty] = useState<number>(1);
  const [commPanelOpen, setCommPanelOpen] = useState<boolean>(false);

  const isBifeiraBoard = boardKey === 'pb' || boardKey === 'bov';
  const isSummarySynced = isBifeiraBoard && summarySynced;
  const boardAnalysis = useMemo(() => analyzeBoardPlacements(board), [board]);
  const boardAlerts = useMemo(
    () => evaluateBoardCellAlerts(board, osTasks),
    [board, osTasks]
  );
  const bifeiraReport = useMemo(
    () => (isBifeiraBoard ? validateBifeiraGovernance(board, catalog) : null),
    [isBifeiraBoard, board, catalog]
  );
  const displayInfo = useMemo(
    () => (isSummarySynced ? buildSyncedSummaryInfo(board) : board.info),
    [isSummarySynced, board]
  );
  const sectorLegend = useMemo(() => collectBoardSectorLegend(board.cols), [board.cols]);

  const { showPhoto, showSummary, showGrid } = sectionVisibility;
  const visibleCount = Number(showPhoto) + Number(showSummary) + Number(showGrid);
  const canRemoveSection = visibleCount > 1;

  const totCm = board.cols.reduce((acc, c) => acc + (parseInt(String(c.cm), 10) || 0), 0);
  const totM = (totCm / 100).toFixed(2).replace('.', ',');
  const colTemplate = `54px repeat(${board.cols.length}, minmax(0, 1fr))`;
  const smallFont = board.cols.length >= 19;
  const cfg = FORMATS[currentFormat];

  const mosaicLayout = getMosaicLayout(mosaicSheets, 'auto', mosaicPaper);

  useLayoutEffect(() => {
    const cont = mosaicContainerRef.current;
    const orig = slideRef.current;
    if (!cont) return;
    if (currentFormat !== 'master' || (!mosaicPreviewOpen && !printing) || !orig) {
      if (cont.childNodes.length > 0) {
        cont.innerHTML = '';
      }
      return;
    }

    cont.innerHTML = '';
    const layout = getMosaicLayout(mosaicSheets, 'auto', mosaicPaper);
    const tileW = layout.tileWidthMm;
    const tileH = layout.tileHeightMm;
    const pxPerMm = 3.7795275591;
    const slideWmm = cfg.w / pxPerMm;
    const slideHmm = cfg.h / pxPerMm;
    const sc = Number(
      Math.min(layout.totalWidthMm / slideWmm, layout.totalHeightMm / slideHmm).toFixed(4)
    );
    const padXmm = (layout.totalWidthMm - slideWmm * sc) / 2;
    const padYmm = (layout.totalHeightMm - slideHmm * sc) / 2;

    const grid = document.createElement('div');
    grid.className = 'mosaic-sheets-preview';

    for (let r = 0; r < layout.rows; r++) {
      for (let c = 0; c < layout.cols; c++) {
        const num = r * layout.cols + c + 1;
        const tile = document.createElement('div');
        tile.className = 'mosaic-tile';
        tile.style.width = `${tileW}mm`;
        tile.style.height = `${tileH}mm`;

        const clone = orig.cloneNode(true) as HTMLElement;
        clone.removeAttribute('id');
        clone.querySelectorAll('[id]').forEach((el) => el.removeAttribute('id'));
        clone.querySelectorAll('.no-print,.mosaic-overlay').forEach((el) => el.remove());
        clone.style.position = 'absolute';
        clone.style.left = `${padXmm - c * tileW}mm`;
        clone.style.top = `${padYmm - r * tileH}mm`;
        clone.style.transform = `scale(${sc})`;
        clone.style.transformOrigin = 'top left';

        const badge = document.createElement('div');
        badge.className = 'mosaic-tile-badge';
        badge.textContent = `🧩 MOSAICO ${layout.cols}×${layout.rows} • FOLHA ${num}/${layout.totalPages} ${layout.paperLabel} (L${r + 1},C${c + 1})`;

        tile.appendChild(clone);
        tile.appendChild(badge);
        grid.appendChild(tile);
      }
    }
    cont.appendChild(grid);
  }, [
    currentFormat,
    mosaicSheets,
    mosaicPaper,
    mosaicPreviewOpen,
    printing,
    board,
    photo,
    extraFrames,
    showPhoto,
    showSummary,
    showGrid,
    store,
    crestSrc,
    cfg.w,
    cfg.h,
  ]);

  const printVars = getPrintCssVars(cfg);

  const wrapStyle = (
    printing && currentFormat !== 'master'
      ? { ...printVars, width: cfg.boxW, height: cfg.boxH }
      : {
          ...printVars,
          width: `${Math.round(cfg.w * screenScale)}px`,
          height: `${Math.round(cfg.h * screenScale)}px`,
        }
  ) as React.CSSProperties;

  const slideStyle = (
    printing && currentFormat !== 'master'
      ? { ...printVars, transform: `scale(${cfg.pZoom})` }
      : { ...printVars, transform: `scale(${screenScale})` }
  ) as React.CSSProperties;

  const slideClasses = [
    'slide',
    board.theme,
    cfg.wide ? 'mode-16x9' : '',
    !showPhoto ? 'no-photo' : '',
    !showSummary ? 'no-summary' : '',
    !showGrid ? 'no-grid' : '',
  ]
    .filter(Boolean)
    .join(' ');

  const extraFramesActive = showPhoto && extraFrames.length > 0;
  const topSectionClasses = [
    'top-section',
    extraFramesActive ? `with-extra-frames extra-count-${Math.min(4, extraFrames.length)}` : '',
    !showPhoto ? 'no-photo' : '',
    !showSummary ? 'no-summary' : '',
    !showGrid ? 'expanded-top' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <>
      <div
        className={`sheet-wrap ${currentFormat === 'master' ? 'print-hide-master' : ''}`}
        id="wrap-active"
        style={wrapStyle}
      >
        <div ref={slideRef} className={slideClasses} id="slide-active" style={slideStyle}>
          {currentFormat === 'master' && (
            <div
              className="mosaic-overlay"
              style={{
                gridTemplateColumns: `repeat(${mosaicLayout.cols}, 1fr)`,
                gridTemplateRows: `repeat(${mosaicLayout.rows}, 1fr)`,
              }}
            >
              {Array.from({ length: mosaicLayout.totalPages }).map((_, idx) => (
                <div key={idx} className="mosaic-overlay-cell">
                  <span>
                    🧩 Folha {idx + 1}/{mosaicLayout.totalPages} {mosaicLayout.paperLabel}
                  </span>
                </div>
              ))}
            </div>
          )}

          <header className="header">
            <div className="brand">
              <div className="crest">
                {crestSrc ? (
                  <img
                    className="crest-img"
                    src={crestSrc}
                    alt="Brasão Adonai"
                    style={{ display: 'block' }}
                  />
                ) : (
                  <span className="crest-txt">
                    BRASÃO
                    <br />
                    ADONAI
                  </span>
                )}
              </div>
              <div className="brand-text">
                <strong>ADONAI</strong>
                <span>MUITO MAIS POR VOCÊ!</span>
              </div>
            </div>
            <div className="title-box">
              <h1>
                {board.title} – {store.name}
              </h1>
              <small>{store.addr}</small>
            </div>
            <div className="header-right-stack">
              <div className="badge-impl">
                {board.cols.length} Frentes • {totM}m
              </div>
              <div className="header-tech-tag" data-testid="slide-top-right-technicians">
                Técnicos: <strong>Jobson Alves</strong> · <strong>Kadu Oliveira</strong>
              </div>
            </div>
          </header>

          {visibleCount < 3 && onToggleSection && (
            <div className="board-hidden-restore-bar no-print" data-testid="board-hidden-blocks-bar">
              <span>🧩 Modo Modular ({visibleCount}/3 blocos ativos nesta prancha):</span>
              <div className="bar-group" style={{ gap: '6px' }}>
                {!showPhoto && (
                  <button
                    type="button"
                    className="btn btn-green"
                    data-testid="restore-photo-section-btn"
                    style={{ padding: '3px 9px', fontSize: '10.5px' }}
                    onClick={() => onToggleSection('showPhoto')}
                  >
                    ➕ Adicionar Foto
                  </button>
                )}
                {!showSummary && (
                  <button
                    type="button"
                    className="btn btn-green"
                    data-testid="restore-summary-section-btn"
                    style={{ padding: '3px 9px', fontSize: '10.5px' }}
                    onClick={() => onToggleSection('showSummary')}
                  >
                    ➕ Adicionar Resumo
                  </button>
                )}
                {!showGrid && (
                  <button
                    type="button"
                    className="btn btn-green"
                    data-testid="restore-grid-section-btn"
                    style={{ padding: '3px 9px', fontSize: '10.5px' }}
                    onClick={() => onToggleSection('showGrid')}
                  >
                    ➕ Adicionar Bandejas
                  </button>
                )}
              </div>
            </div>
          )}

          {(showPhoto || showSummary) && (
            <section className={topSectionClasses}>
              {showPhoto && (
                <>
                  <PhotoEditorCard
                    boardKey={boardKey}
                    photo={photo}
                    colsCount={board.cols.length}
                    rowsCount={board.rows.length}
                    totMeters={totM}
                    slideScale={screenScale}
                    extraFramesCount={extraFrames.length}
                    canRemoveSection={canRemoveSection && Boolean(onToggleSection)}
                    onChange={onPhotoChange}
                    onAddExtraFrame={onAddExtraFrame}
                    onOpenStudio={() =>
                      onOpenFramesStudio(extraFrames.length > 0 ? 'triptych' : 'main')
                    }
                    onRemoveSection={
                      onToggleSection ? () => onToggleSection('showPhoto') : undefined
                    }
                    onNotify={onNotify}
                  />

                  {extraFrames.slice(0, 4).map((ef, idx) => (
                    <BoardExtraFrameCard
                      key={ef.id}
                      frameIndex={idx}
                      frame={ef}
                      slideScale={screenScale}
                      onChange={(next, persist) => onExtraFrameChange(ef.id, next, persist)}
                      onRemoveFrame={() => onRemoveExtraFrame(ef.id)}
                      onOpenStudio={(target) => onOpenFramesStudio(target)}
                      onNotify={onNotify}
                    />
                  ))}
                </>
              )}

              {showSummary && (
                <div className="card right-card" data-testid="board-summary-card">
                  <div className="right-card-hdr">
                    <div className="section-label">
                      Resumo Setorial &amp; Sortimento ({boardAnalysis.totalOccupiedFronts} frentes)
                    </div>
                    <div className="bar-group no-print" style={{ gap: '4px' }}>
                      {onUndo && onRedo && (
                        <div className="undo-redo-group is-compact" role="group" aria-label="Desfazer ou refazer alterações no resumo">
                          <button
                            type="button"
                            className="undo-redo-btn"
                            data-testid="summary-undo-btn"
                            disabled={!canUndo}
                            onClick={onUndo}
                            title={canUndo ? `Desfazer: ${lastUndoLabel} (Ctrl+Z)` : 'Nada para desfazer'}
                            aria-label="Desfazer alteração"
                          >
                            ↩{undoCount > 0 ? <span className="undo-count-badge">{undoCount}</span> : null}
                          </button>
                          <button
                            type="button"
                            className="undo-redo-btn"
                            data-testid="summary-redo-btn"
                            disabled={!canRedo}
                            onClick={onRedo}
                            title={canRedo ? `Refazer: ${lastRedoLabel} (Ctrl+Y)` : 'Nada para refazer'}
                            aria-label="Refazer alteração"
                          >
                            ↪{redoCount > 0 ? <span className="undo-count-badge">{redoCount}</span> : null}
                          </button>
                        </div>
                      )}
                      {isBifeiraBoard && onToggleSummarySync && (
                        <button
                          type="button"
                          className="pt-btn"
                          data-testid="summary-sync-toggle"
                          style={{ background: isSummarySynced ? '#166534' : '#b45309' }}
                          onClick={onToggleSummarySync}
                          title={
                            isSummarySynced
                              ? 'Resumo sincronizado em tempo real com Bifeira & Ordem de Serviço (clique para editar manualmente)'
                              : 'Resumo manual desvinculado (clique para sincronizar com Bifeira & OS)'
                          }
                        >
                          {isSummarySynced ? '🔗 Sinc. Bifeira & OS' : '🔄 Sincronizar c/ OS'}
                        </button>
                      )}
                      {onOpenSummaryEdit && (
                        <button
                          type="button"
                          className="pt-btn"
                          data-testid="edit-summary-btn"
                          style={{ background: '#0e223d' }}
                          onClick={onOpenSummaryEdit}
                          title="Editar linhas do Resumo Setorial & Sortimento"
                        >
                          ✏️ Editar Resumo
                        </button>
                      )}
                      {canRemoveSection && onToggleSection && (
                        <button
                          type="button"
                          className="pt-btn"
                          data-testid="remove-summary-section-btn"
                          style={{ background: '#991b1b' }}
                          onClick={() => onToggleSection('showSummary')}
                          title="Remover o bloco de Resumo desta prancha"
                        >
                          ✖ Resumo
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="summary-live-totals" data-testid="board-summary-totals">
                    <span className="summary-total-main">
                      <b>TOTAL {isBifeiraBoard ? 'BIFEIRA' : 'PRANCHA'}:</b>{' '}
                      {boardAnalysis.totalOccupiedFronts}/{boardAnalysis.totalSlots} frt. (
                      {boardAnalysis.uniqueCutsCount} cortes • {boardAnalysis.colsCount}×
                      {boardAnalysis.rowsCount})
                    </span>
                    <span className="summary-total-trays">
                      {boardAnalysis.trayBadges.map(([trayName, count]) => (
                        <em key={trayName} className={`sum-tray-chip ${trayClass(trayName)}`}>
                          {trayName}: {count}
                        </em>
                      ))}
                    </span>
                  </div>
                  {isBifeiraBoard && chainAlignment && (
                    <div className="no-print" style={{ marginBottom: '4px' }}>
                      <ChainAlignmentStrip
                        chain={chainAlignment}
                        activeStage="resumo"
                        compact
                        onNavigate={onNavigateChainStage}
                        onSyncAll={onSyncAllViews}
                      />
                    </div>
                  )}
                  {(() => {
                    const cutRows = displayInfo.filter(
                      ([a]) => !a.toUpperCase().startsWith('TOTAL')
                    );
                    const totalRows = displayInfo.filter(([a]) =>
                      a.toUpperCase().startsWith('TOTAL')
                    );
                    const gridCols = !showGrid
                      ? cutRows.length > 24
                        ? 2
                        : 1
                      : extraFramesActive
                        ? cutRows.length > 20
                          ? 2
                          : 1
                        : cutRows.length > 60
                          ? 5
                          : cutRows.length > 42
                            ? 4
                            : cutRows.length > 22
                              ? 3
                              : cutRows.length > 10
                                ? 2
                                : 1;
                    const ultraDense = showGrid && cutRows.length > 36;
                    const rowsPerCol = Math.max(1, Math.ceil(cutRows.length / gridCols));
                    const chunks = Array.from({ length: gridCols }, (_, colIdx) =>
                      cutRows.slice(colIdx * rowsPerCol, (colIdx + 1) * rowsPerCol)
                    ).filter((chunk) => chunk.length > 0);

                    const formatCompactDesc = (desc: string): string => {
                      if (!isSummarySynced || gridCols === 1) return desc;
                      return desc
                        .replace(/\s*\(1 frente\)/i, ' (1f)')
                        .replace(/\s*\((\d+)\s+frentes na vertical\)/i, ' ($1V)')
                        .replace(/\s*\((\d+)\s+frentes na horizontal\)/i, ' ($1H)')
                        .replace(/\s*\((\d+)\s+frentes\s*\(([^)]+)\)\)/i, ' ($1·$2)');
                    };

                    if (displayInfo.length === 0) {
                      return (
                        <div className="churrasco-table-wrap">
                          <table className="churrasco-table">
                            <tbody>
                              <tr>
                                <td
                                  colSpan={4}
                                  style={{ textAlign: 'center', color: '#64748b', padding: '10px' }}
                                >
                                  Nenhuma linha cadastrada no Resumo.
                                </td>
                              </tr>
                            </tbody>
                          </table>
                        </div>
                      );
                    }

                    return (
                      <div
                        className={`churrasco-table-wrap ${gridCols > 1 ? `is-multi cols-${gridCols}` : ''} ${ultraDense ? 'is-ultra-dense' : ''}`}
                      >
                        <div className={`churrasco-table-grid cols-${gridCols}`}>
                          {chunks.map((chunk, chunkIdx) => (
                            <table
                              key={chunkIdx}
                              className={`churrasco-table ${gridCols > 1 ? 'is-compact' : ''} ${ultraDense ? 'is-ultra-dense' : ''}`}
                            >
                              <thead>
                                <tr>
                                  <th>Posição</th>
                                  <th>{gridCols > 1 ? 'Corte (V/H)' : 'Descrição / Frentes (V/H)'}</th>
                                  <th>Cód.</th>
                                  <th>Emb.</th>
                                </tr>
                              </thead>
                              <tbody>
                                {chunk.map(([a, d, c, e], idx) => {
                                  const tc = trayClass(e);
                                  const rowPendingCode = isPendingBoardCode(c);
                                  const cleanCutName = d.replace(/\s*\([^)]*\)\s*$/, '').trim();
                                  const rowCritical =
                                    boardAlerts.criticalCutKeys.has(
                                      buildAlertCutKey(c, cleanCutName, e)
                                    ) ||
                                    boardAlerts.alerts.some(
                                      (al) =>
                                        al.criticalStock &&
                                        al.name.trim().toUpperCase() === cleanCutName.toUpperCase() &&
                                        al.tray.trim().toUpperCase() === e.trim().toUpperCase()
                                    );
                                  return (
                                    <tr
                                      key={idx}
                                      className={[
                                        rowCritical ? 'sum-critical-row' : '',
                                        rowPendingCode ? 'sum-pending-row' : '',
                                      ]
                                        .filter(Boolean)
                                        .join(' ')}
                                      title={`${a} — ${d} (${c} • ${e})${rowCritical ? ' • ESTOQUE CRÍTICO' : ''}${rowPendingCode ? ' • CÓDIGO PENDENTE' : ''}`}
                                    >
                                      <td className="sum-pos-cell">
                                        <b>{a}</b>
                                      </td>
                                      <td className="sum-desc-cell">
                                        {formatCompactDesc(d)}
                                        {rowCritical && (
                                          <span className="sum-alert-flag is-crit">CRÍT.</span>
                                        )}
                                      </td>
                                      <td className="sum-code-cell">
                                        <span className={`cut-code ${rowPendingCode ? 'is-pending' : ''}`}>
                                          {c}
                                        </span>
                                      </td>
                                      <td className="sum-tray-cell">
                                        {tc ? (
                                          <span className={`sum-tray-chip ${tc}`}>{e}</span>
                                        ) : (
                                          e
                                        )}
                                      </td>
                                    </tr>
                                  );
                                })}
                                {!isSummarySynced &&
                                  chunkIdx === chunks.length - 1 &&
                                  totalRows.map(([a, d, c, e], idx) => (
                                    <tr key={`tot-${idx}`} className="summary-total-row">
                                      <td>
                                        <b>{a}</b>
                                      </td>
                                      <td>{d}</td>
                                      <td>
                                        <span className="cut-code">{c}</span>
                                      </td>
                                      <td>{e}</td>
                                    </tr>
                                  ))}
                              </tbody>
                            </table>
                          ))}
                        </div>
                      </div>
                    );
                  })()}
                  <div className="rules-strip">
                    <span>
                      <b>TOALETE:</b> Extra Limpo
                    </span>
                    <span>
                      <b>PREÇO:</b> Nada sem preço
                    </span>
                    <span>
                      <b>PEPS</b>
                    </span>
                    <span>
                      <b>RASTREABILIDADE</b>
                    </span>
                  </div>
                </div>
              )}
            </section>
          )}

          {showGrid && (
            <section className="grid-card" data-testid="board-grid-card">
              <div className="board-edit-bar no-print">
                <div className="bar-group" style={{ flexWrap: 'wrap', gap: '5px' }}>
                  {onUndo && onRedo && (
                    <div
                      className="undo-redo-group is-board"
                      data-testid="board-undo-redo-group"
                      role="group"
                      aria-label="Desfazer ou refazer colunas e prateleiras"
                    >
                      <button
                        type="button"
                        className="undo-redo-btn is-labeled"
                        data-testid="board-undo-btn"
                        disabled={!canUndo}
                        onClick={onUndo}
                        title={
                          canUndo
                            ? `Desfazer última ação: ${lastUndoLabel} (Ctrl+Z)`
                            : 'Nenhuma alteração para desfazer ainda'
                        }
                      >
                        <span aria-hidden="true">↩</span> Desfazer
                        {undoCount > 0 ? <span className="undo-count-badge">{undoCount}</span> : null}
                      </button>
                      <button
                        type="button"
                        className="undo-redo-btn is-labeled"
                        data-testid="board-redo-btn"
                        disabled={!canRedo}
                        onClick={onRedo}
                        title={
                          canRedo
                            ? `Refazer: ${lastRedoLabel} (Ctrl+Y)`
                            : 'Nenhuma alteração para refazer'
                        }
                      >
                        <span aria-hidden="true">↪</span> Refazer
                        {redoCount > 0 ? <span className="undo-count-badge">{redoCount}</span> : null}
                      </button>
                    </div>
                  )}
                  <div className="board-ctrl-group" data-testid="ctrl-group-col-left">
                    <span className="board-ctrl-lbl">⬅ Esq.</span>
                    <select
                      className="board-qty-select"
                      aria-label="Quantidade de colunas à esquerda"
                      data-testid="col-left-qty"
                      value={leftColQty}
                      onChange={(e) => setLeftColQty(clampBatchCount(Number(e.target.value)))}
                    >
                      {BATCH_QTY_OPTIONS.map((n) => (
                        <option key={n} value={n}>
                          {n}×
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      className="btn btn-green"
                      data-testid="add-col-left"
                      style={{ padding: '2px 7px', fontSize: '10px' }}
                      onClick={() => onAddCol('left', leftColQty)}
                      title={`Adicionar ${leftColQty} coluna(s) no lado esquerdo`}
                    >
                      ➕ +{leftColQty}
                    </button>
                    <button
                      type="button"
                      className="btn btn-red"
                      data-testid="remove-col-left"
                      style={{ padding: '2px 7px', fontSize: '10px' }}
                      onClick={() => onRemoveCol('left', leftColQty)}
                      title={`Remover ${leftColQty} coluna(s) do lado esquerdo`}
                    >
                      ➖ -{leftColQty}
                    </button>
                  </div>

                  <div className="board-ctrl-group" data-testid="ctrl-group-row-top">
                    <span className="board-ctrl-lbl">⬆ Prat. Cima</span>
                    <select
                      className="board-qty-select"
                      aria-label="Quantidade de prateleiras em cima"
                      data-testid="row-top-qty"
                      value={topRowQty}
                      onChange={(e) => setTopRowQty(clampBatchCount(Number(e.target.value)))}
                    >
                      {BATCH_QTY_OPTIONS.map((n) => (
                        <option key={n} value={n}>
                          {n}×
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      className="btn btn-green"
                      data-testid="add-row-top"
                      style={{ padding: '2px 7px', fontSize: '10px' }}
                      onClick={() => onAddRow('top', topRowQty)}
                      title={`Adicionar ${topRowQty} prateleira(s) em cima (Topo)`}
                    >
                      ➕ +{topRowQty}
                    </button>
                    <button
                      type="button"
                      className="btn btn-warn"
                      data-testid="remove-row-top"
                      style={{ padding: '2px 7px', fontSize: '10px' }}
                      onClick={() => onRemoveRow('top', topRowQty)}
                      title={`Remover ${topRowQty} prateleira(s) de cima (Topo)`}
                    >
                      ➖ -{topRowQty}
                    </button>
                  </div>

                  <div className="board-ctrl-group" data-testid="ctrl-group-row-bottom">
                    <span className="board-ctrl-lbl">⬇ Prat. Baixo</span>
                    <select
                      className="board-qty-select"
                      aria-label="Quantidade de prateleiras embaixo"
                      data-testid="row-bottom-qty"
                      value={bottomRowQty}
                      onChange={(e) => setBottomRowQty(clampBatchCount(Number(e.target.value)))}
                    >
                      {BATCH_QTY_OPTIONS.map((n) => (
                        <option key={n} value={n}>
                          {n}×
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      className="btn btn-green"
                      data-testid="add-row-bottom"
                      style={{ padding: '2px 7px', fontSize: '10px' }}
                      onClick={() => onAddRow('bottom', bottomRowQty)}
                      title={`Adicionar ${bottomRowQty} prateleira(s) embaixo (Base)`}
                    >
                      ➕ +{bottomRowQty}
                    </button>
                    <button
                      type="button"
                      className="btn btn-warn"
                      data-testid="remove-row-bottom"
                      style={{ padding: '2px 7px', fontSize: '10px' }}
                      onClick={() => onRemoveRow('bottom', bottomRowQty)}
                      title={`Remover ${bottomRowQty} prateleira(s) de baixo (Base)`}
                    >
                      ➖ -{bottomRowQty}
                    </button>
                  </div>

                  <div className="board-ctrl-group" data-testid="ctrl-group-col-right">
                    <span className="board-ctrl-lbl">Dir. ➡</span>
                    <select
                      className="board-qty-select"
                      aria-label="Quantidade de colunas à direita"
                      data-testid="col-right-qty"
                      value={rightColQty}
                      onChange={(e) => setRightColQty(clampBatchCount(Number(e.target.value)))}
                    >
                      {BATCH_QTY_OPTIONS.map((n) => (
                        <option key={n} value={n}>
                          {n}×
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      className="btn btn-red"
                      data-testid="remove-col-right"
                      style={{ padding: '2px 7px', fontSize: '10px' }}
                      onClick={() => onRemoveCol('right', rightColQty)}
                      title={`Remover ${rightColQty} coluna(s) do lado direito`}
                    >
                      ➖ -{rightColQty}
                    </button>
                    <button
                      type="button"
                      className="btn btn-green"
                      data-testid="add-col-right"
                      style={{ padding: '2px 7px', fontSize: '10px' }}
                      onClick={() => onAddCol('right', rightColQty)}
                      title={`Adicionar ${rightColQty} coluna(s) no lado direito`}
                    >
                      ➕ +{rightColQty}
                    </button>
                  </div>
                </div>

                <div className="bar-group" style={{ flexWrap: 'wrap', gap: '4px' }}>
                  <span className="board-edit-hint">
                    Clique na <b>célula</b>, <b>cabeçalho</b> ou <b>Linha</b>
                  </span>
                  <button
                    type="button"
                    className="btn btn-save"
                    style={{ padding: '2px 8px', fontSize: '10px' }}
                    onClick={onSaveAll}
                  >
                    💾 Salvar
                  </button>
                  {canRemoveSection && onToggleSection && (
                    <button
                      type="button"
                      className="btn btn-red"
                      data-testid="remove-grid-section-btn"
                      style={{ padding: '2px 8px', fontSize: '10px' }}
                      onClick={() => onToggleSection('showGrid')}
                      title="Remover o bloco de bandejas desta prancha (deixa Foto + Resumo ou Só Foto)"
                    >
                      ✖ Bandejas
                    </button>
                  )}
                  {(boardKey === 'bov' || boardKey === 'pb') && onToggleBovSync && (
                    <button
                      type="button"
                      className={`btn ${bovSyncWithPb ? 'btn-green' : 'btn-warn'}`}
                      style={{ padding: '2px 8px', fontSize: '10px' }}
                      data-testid="bov-pb-sync-toggle"
                      onClick={onToggleBovSync}
                      title={
                        bovSyncWithPb
                          ? 'Prancha B e Bifeira sincronizadas simultaneamente (clique para desvincular)'
                          : 'Bifeira desvinculada da Prancha B (clique para sincronizar simultaneamente)'
                      }
                    >
                      {bovSyncWithPb ? '🔗 Bifeira Sinc. PB' : '🔓 Bifeira Independente'}
                    </button>
                  )}
                  {(boardKey === 'pb' || (boardKey === 'bov' && bovSyncWithPb)) &&
                    alignment &&
                    onOpenOS && (
                      <button
                        type="button"
                        className={`btn ${alignment.itemsMatch ? 'btn-green' : 'btn-warn'}`}
                        style={{ padding: '2px 8px', fontSize: '10px' }}
                        data-testid="pb-os-sync-badge"
                        onClick={onOpenOS}
                        title="Abrir Ordem de Serviço alinhada à Prancha B / Bifeira"
                      >
                        {alignment.itemsMatch
                          ? `🔗 OS Alinhada (${alignment.pbTotalFronts} frentes)`
                          : '⚠️ OS Desalinhada • Alinhar'}
                      </button>
                    )}
                  {isBifeiraBoard && bifeiraReport && (
                    <button
                      type="button"
                      className={`btn ${
                        commPanelOpen
                          ? 'btn-gold'
                          : bifeiraReport.conflicts.length === 0
                            ? 'btn-green'
                            : 'btn-pb'
                      }`}
                      style={{ padding: '2px 8px', fontSize: '10px' }}
                      data-testid="bifeira-comm-toggle-btn"
                      aria-expanded={commPanelOpen}
                      onClick={() => setCommPanelOpen((prev) => !prev)}
                      title="Abrir comunicação por Porta × Linha (Porta · Posição — Linha), regras VÁC/Base, checklist do açougue e modelo 8 portas"
                    >
                      📐 Portas &amp; Regras ({bifeiraReport.doorCount}{' '}
                      {bifeiraReport.doorCount === 1 ? 'Porta' : 'Portas'} •{' '}
                      {bifeiraReport.conflicts.length === 0
                        ? 'OK'
                        : `${bifeiraReport.conflicts.length}⚠`}
                      )
                    </button>
                  )}
                </div>
              </div>

              {isBifeiraBoard && bifeiraReport && (
                <div
                  className="dyn-row door-hdr-row"
                  style={{ gridTemplateColumns: colTemplate }}
                  aria-label="Agrupamento físico por portas da bifeira"
                >
                  <div className="door-hdr-corner" title="Módulos de porta da bifeira">
                    PORTAS
                  </div>
                  {bifeiraReport.doors.map((door) => (
                    <div
                      key={door.doorLabel}
                      className={`door-hdr-group ${door.exceedsTwoPositions ? 'is-over' : ''}`}
                      style={{
                        gridColumn: `span ${door.spanCount}`,
                        background: door.headerBackground,
                        color: door.headerTextColor,
                      }}
                      title={`${door.displayTitle} (${door.positions.join(' · ')}) — ${door.sectorSummary}${door.exceedsTwoPositions ? ' • Atenção: excede 2 posições/porta' : ''}`}
                    >
                      <span>{door.displayTitle}</span>
                      <small style={{ color: door.headerTextColor, opacity: 0.92 }}>
                        ({door.positions.join('·')})
                        {door.exceedsTwoPositions ? ` · ${door.spanCount}p` : ''}
                      </small>
                    </div>
                  ))}
                </div>
              )}

              <div className="dyn-row hdr-row" style={{ gridTemplateColumns: colTemplate }}>
                <div className="grid-corner-ctrl">
                  <div className="grid-corner-btns no-print">
                    <button
                      type="button"
                      title="Adicionar prateleira no topo"
                      aria-label="Adicionar prateleira no topo"
                      onClick={() => onAddRow('top')}
                    >
                      +
                    </button>
                    <button
                      type="button"
                      title="Remover última prateleira"
                      aria-label="Remover última prateleira"
                      onClick={() => onRemoveRow('bottom')}
                    >
                      −
                    </button>
                  </div>
                </div>
                {board.cols.map((col, ci) => {
                  const slotMeta = bifeiraReport?.slotMatrix[0]?.[ci];
                  const colBg = normalizeSectorHex(col.c);
                  const colText = getSectorContrastText(colBg);
                  return (
                    <div
                      key={ci}
                      className="col-hdr"
                      style={{ background: colBg, color: colText }}
                      onClick={() => onOpenColModal(ci)}
                      title={
                        slotMeta
                          ? `${slotMeta.slotCode} (Col. ${ci + 1}) — ${col.l}. Clique para editar coluna.`
                          : `${col.s} — ${col.l}. Clique para editar, mover ou inserir coluna à esquerda/direita`
                      }
                    >
                      <span>{col.l}</span>
                      <small style={{ color: colText, opacity: 0.92 }}>
                        {slotMeta
                          ? `${slotMeta.posLetter} · Col. ${ci + 1}`
                          : col.s}
                      </small>
                    </div>
                  );
                })}
              </div>

              {sectorLegend.length > 0 && (
                <div className="slide-sector-legend" aria-label="Legenda de cores dos setores">
                  <span className="slide-sector-legend-lbl">SETORES:</span>
                  {sectorLegend.map((item) => (
                    <span
                      key={item.hex}
                      className="slide-sector-chip"
                      style={{ background: item.hex, color: item.textHex }}
                    >
                      {item.label}
                      <small>{item.count}</small>
                    </span>
                  ))}
                </div>
              )}

              {board.rows.map((rw, ri) => {
                const lineInfo = bifeiraReport?.lines[ri];
                return (
                  <div key={ri} className="dyn-row" style={{ gridTemplateColumns: colTemplate }}>
                    <div
                      className={`shelf-label ${rw.b ? 'base-lbl' : ''}`}
                      onClick={() => onRenameRow(ri)}
                      title={
                        lineInfo
                          ? `${lineInfo.lineLabel}${lineInfo.isBase ? ' (Exclusivo VÁC)' : ''}. Clique para editar prateleira.`
                          : 'Clique para editar, subir/descer, inserir acima/abaixo ou excluir prateleira'
                      }
                    >
                      {lineInfo ? lineInfo.lineCode : rw.n}
                      <span>{lineInfo ? lineInfo.lineClass.toUpperCase() : rw.s}</span>
                    </div>
                    {board.cells[ri].map(([name, code, tray], ci) => {
                      const cellAlert = boardAlerts.byCoordKey.get(coordKey(ri, ci));
                      const isPendingCode = Boolean(cellAlert?.pendingCode);
                      const isCriticalStock = Boolean(cellAlert?.criticalStock);
                      const isDimmedByAlertFilter =
                        (alertFilter === 'CRITICAL' && !isCriticalStock) ||
                        (alertFilter === 'PENDING_CODE' && !isPendingCode);
                      const slotCoord = bifeiraReport?.slotMatrix[ri]?.[ci];
                      const ruleConflict = bifeiraReport?.conflicts.find(
                        (cf) =>
                          cf.rowIndex === ri &&
                          cf.colIndex === ci &&
                          (cf.type === 'VAC_OUTSIDE_BASE' || cf.type === 'NON_VAC_IN_BASE')
                      );
                      const alertFlagText = isCriticalStock && isPendingCode
                        ? 'CRÍTICO · S/CÓD'
                        : isCriticalStock
                          ? 'EST. CRÍTICO'
                          : isPendingCode
                            ? 'SEM CÓD.'
                            : '';
                      return (
                        <div
                          key={ci}
                          className={[
                            'cell',
                            isPendingCode ? 'alert is-pending-code' : '',
                            isCriticalStock ? 'is-critical-stock' : '',
                            ruleConflict ? 'rule-conflict' : '',
                            isDimmedByAlertFilter ? 'is-alert-dimmed' : '',
                            pullPlacementActive ? 'is-pull-target' : '',
                          ]
                            .filter(Boolean)
                            .join(' ')}
                          onClick={() => onOpenCellModal(ri, ci)}
                          title={
                            slotCoord
                              ? `${slotCoord.fullAddress} → ${name} (Cód. ${code} • ${tray})${
                                  isCriticalStock ? ` • 🔴 ${cellAlert?.criticalReason || 'Estoque Crítico'}` : ''
                                }${isPendingCode ? ' • ⚠️ Código Pendente' : ''}${
                                  ruleConflict ? ` • ⚠ ${ruleConflict.title}` : ''
                                }`
                              : `${name} (${code} • ${tray})${isCriticalStock ? ` • 🔴 ${cellAlert?.criticalReason || 'Estoque Crítico'}` : ''}${isPendingCode ? ' • ⚠️ Código Pendente' : ''}`
                          }
                        >
                          {alertFlagText && (
                            <div
                              className={`cell-alert-strip ${
                                isCriticalStock ? 'is-crit' : 'is-pend'
                              }`}
                            >
                              {alertFlagText}
                            </div>
                          )}
                          <div className="cell-body">
                            <div
                              className="cut-name"
                              style={{ fontSize: smallFont ? '7.6px' : '8px' }}
                            >
                              {name}
                            </div>
                            <div
                              className="cut-code"
                              style={{ fontSize: smallFont ? '7.8px' : '8px' }}
                            >
                              {code}
                            </div>
                          </div>
                          <div className={`tray-bar ${trayClass(tray)}`}>
                            {ruleConflict ? `⚠ ${tray}` : tray}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })}

              <div className="tray-legend">
                <span>
                  <i style={{ background: '#fee2e2', borderColor: '#991b1b' }} />
                  B-2 = Preparação (strog., rolê, moída)
                </span>
                <span>
                  <i style={{ background: '#dbeafe', borderColor: '#1e3a8a' }} />
                  B-3 = Bife diário
                </span>
                <span>
                  <i style={{ background: '#e0e7ff', borderColor: '#312e81' }} />
                  B-4 = Especial/fino
                </span>
                <span>
                  <i style={{ background: '#111827', borderColor: '#ffd400' }} />
                  ATM = Extra Limpo
                </span>
                <span>
                  <i style={{ background: '#fef3c7', borderColor: '#92400e' }} />
                  VÁC = Peça
                </span>
                <span>
                  <i style={{ background: '#dcfce7', borderColor: '#166534' }} />
                  PCT = Congelado/embalado
                </span>
                <span>
                  <i style={{ background: '#fef08a', borderColor: '#713f12' }} />
                  KIT = Combos
                </span>
              </div>
            </section>
          )}

          <footer className="footer-note">
            <span>
              Adonai Supermercados • {board.cols.length} Frentes × {board.rows.length} Níveis ({totM}m)
            </span>
            <span>Padrão Implantação • Muito mais por você!</span>
          </footer>
        </div>
      </div>

      {isBifeiraBoard && commPanelOpen && (
        <BifeiraCommunicationPanel
          board={board}
          store={store}
          catalog={catalog || []}
          onApplyEightDoorTemplate={onApplyEightDoorBifeira}
          onOpenCellModal={onOpenCellModal}
          onNotify={onNotify}
          onClose={() => setCommPanelOpen(false)}
        />
      )}

      <div
        ref={mosaicContainerRef}
        id="mosaic-container"
        className={
          currentFormat === 'master' ? (mosaicPreviewOpen ? '' : 'mosaic-print-only') : 'hidden'
        }
      />
    </>
  );
};

