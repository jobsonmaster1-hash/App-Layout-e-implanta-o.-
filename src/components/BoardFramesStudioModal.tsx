import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  BoardData,
  BoardExtraFrame,
  BoardKey,
  EpsonPaperKey,
  MosaicSheetsCount,
  PhotoFitMode,
  PhotoState,
  StoreInfo,
} from '../types';
import { compressImageFile, computePhotoImgStyle } from '../utils/photoUtils';
import {
  buildPaperPageCss,
  EPSON_PAPER_SPECS,
  getMosaicLayout,
  MosaicOrientationMode,
} from '../utils/printHelpers';
import { exportElementToMosaicPdf, triggerNativePrintWithFallback } from '../utils/printPdf';

export type StudioPrintTarget = 'all_extras' | 'triptych' | 'main' | string;

interface BoardFramesStudioModalProps {
  open: boolean;
  initialTarget?: StudioPrintTarget;
  initialPaper?: EpsonPaperKey;
  boardKey: BoardKey;
  board: BoardData;
  store: StoreInfo;
  crestSrc: string | null;
  mainPhoto: PhotoState;
  frames: BoardExtraFrame[];
  onUpdateMainPhoto: (next: PhotoState) => void;
  onUpdateFrame: (frameId: string, next: BoardExtraFrame) => void;
  onAddFrame: () => void;
  onRemoveFrame: (frameId: string) => void;
  onClose: () => void;
  onNotify: (msg: string) => void;
}

const EPSON_PAPERS: EpsonPaperKey[] = ['a5', 'b5', 'a4', 'b4', 'tabloid', 'a3'];

const SHEET_OPTIONS: Array<{ count: MosaicSheetsCount; short: string; desc: string }> = [
  { count: 1, short: '1 Folha', desc: '1×1 • Quadro Único' },
  { count: 2, short: '2 Folhas', desc: '2×1 • Painel Duplo' },
  { count: 4, short: '4 Folhas', desc: '2×2 • Painel Grande' },
  { count: 6, short: '6 Folhas', desc: '3×2 • Super Mural' },
];

interface PreviewPhotoBoxProps {
  photo: PhotoState;
  alt: string;
  emptyLabel: string;
  className?: string;
}

const PreviewPhotoBox: React.FC<PreviewPhotoBoxProps> = ({
  photo,
  alt,
  emptyLabel,
  className = '',
}) => {
  const boxRef = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState<{ w: number; h: number }>({ w: 600, h: 400 });

  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) {
        setSize({ w: r.width, h: r.height });
      }
    };
    measure();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(measure);
      ro.observe(el);
      return () => ro.disconnect();
    }
    return undefined;
  }, []);

  const imgStyle = useMemo(() => computePhotoImgStyle(photo, size.w, size.h), [photo, size.w, size.h]);

  return (
    <div ref={boxRef} className={`studio-canvas-img-box ${photo.src ? 'has-photo' : 'is-empty'} ${className}`}>
      {photo.src ? (
        <img src={photo.src} alt={alt} style={imgStyle} referrerPolicy="no-referrer" />
      ) : (
        <div className="studio-canvas-empty">
          <span>🖼️</span>
          <strong>{emptyLabel}</strong>
          <small>Carregue uma imagem no painel ao lado</small>
        </div>
      )}
    </div>
  );
};

export const BoardFramesStudioModal: React.FC<BoardFramesStudioModalProps> = ({
  open,
  initialTarget = 'all_extras',
  initialPaper = 'a4',
  boardKey,
  board,
  store,
  crestSrc,
  mainPhoto,
  frames,
  onUpdateMainPhoto,
  onUpdateFrame,
  onAddFrame,
  onRemoveFrame,
  onClose,
  onNotify,
}) => {
  const [printTarget, setPrintTarget] = useState<StudioPrintTarget>(initialTarget);
  const [sheets, setSheets] = useState<MosaicSheetsCount>(4);
  const [paperKey, setPaperKey] = useState<EpsonPaperKey>(initialPaper);
  const [orientationMode, setOrientationMode] = useState<MosaicOrientationMode>('auto');
  const [frameStyle, setFrameStyle] = useState<'framed' | 'clean'>('framed');
  const [mosaicFit, setMosaicFit] = useState<'contain' | 'cover'>('contain');
  const [showCutLines, setShowCutLines] = useState<boolean>(true);
  const [generatingPdf, setGeneratingPdf] = useState<boolean>(false);

  const canvasRef = useRef<HTMLDivElement | null>(null);
  const printPortalRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (open) {
      setPrintTarget(initialTarget);
      setPaperKey(initialPaper);
    }
  }, [open, initialTarget, initialPaper]);

  // Keep selected print target valid when frames are added or removed
  useEffect(() => {
    if (!open) return;
    if (printTarget === 'main') return;
    if (printTarget === 'all_extras') {
      if (frames.length === 0) setPrintTarget('main');
      else if (frames.length === 1) setPrintTarget(frames[0].id);
      return;
    }
    if (printTarget === 'triptych') {
      if (frames.length === 0) setPrintTarget('main');
      return;
    }
    if (!frames.some((f) => f.id === printTarget)) {
      setPrintTarget(frames[0]?.id || 'main');
    }
  }, [open, frames, printTarget]);

  useEffect(() => {
    const onAfterPrint = () => {
      document.body.classList.remove('printing-frames-studio');
      if (printPortalRef.current) {
        printPortalRef.current.innerHTML = '';
      }
    };
    window.addEventListener('afterprint', onAfterPrint);
    return () => {
      window.removeEventListener('afterprint', onAfterPrint);
      document.body.classList.remove('printing-frames-studio');
    };
  }, []);

  const layout = useMemo(
    () => getMosaicLayout(sheets, orientationMode, paperKey),
    [sheets, orientationMode, paperKey]
  );

  // Canvas aspect ratio matches the chosen mosaic surface
  const canvasDims = useMemo(() => {
    const baseW = 1200;
    const ratio = layout.totalWidthMm / layout.totalHeightMm;
    return {
      w: baseW,
      h: Math.round(baseW / ratio),
    };
  }, [layout.totalHeightMm, layout.totalWidthMm]);

  if (!open) return null;

  const handleUpload = async (
    slot: 'main' | string,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const src = await compressImageFile(file, 1600, 0.88);
      const nextPhoto: PhotoState = {
        src,
        x: 0,
        y: 0,
        zoom: 1,
        stretchX: 1,
        stretchY: 1,
        rot90: 0,
        tilt: 0,
        fit: 'cover',
        locked: false,
      };
      if (slot === 'main') {
        onUpdateMainPhoto(nextPhoto);
      } else {
        const curr = frames.find((f) => f.id === slot);
        if (curr) {
          onUpdateFrame(slot, { ...curr, photo: nextPhoto });
        }
      }
      onNotify('🖼️ Imagem carregada no quadro!');
    } catch {
      onNotify('❌ Não foi possível processar esta imagem.');
    }
  };

  const updateSlotFit = (slot: 'main' | string, fit: PhotoFitMode) => {
    if (slot === 'main') {
      onUpdateMainPhoto(
        fit === 'fill'
          ? { ...mainPhoto, fit: 'fill', x: 0, y: 0, zoom: 1, stretchX: 1, stretchY: 1, tilt: 0 }
          : { ...mainPhoto, fit }
      );
      return;
    }
    const curr = frames.find((f) => f.id === slot);
    if (!curr) return;
    onUpdateFrame(slot, {
      ...curr,
      photo:
        fit === 'fill'
          ? { ...curr.photo, fit: 'fill', x: 0, y: 0, zoom: 1, stretchX: 1, stretchY: 1, tilt: 0 }
          : { ...curr.photo, fit },
    });
  };

  const updateSlotRotate = (slot: 'main' | string) => {
    if (slot === 'main') {
      onUpdateMainPhoto({ ...mainPhoto, rot90: (((mainPhoto.rot90 || 0) + 90) % 360 + 360) % 360 });
      return;
    }
    const curr = frames.find((f) => f.id === slot);
    if (!curr) return;
    onUpdateFrame(slot, {
      ...curr,
      photo: { ...curr.photo, rot90: (((curr.photo.rot90 || 0) + 90) % 360 + 360) % 360 },
    });
  };

  const handleDownloadMosaicPdf = async () => {
    const el = canvasRef.current;
    if (!el || generatingPdf) return;
    setGeneratingPdf(true);
    onNotify(`📄 Gerando PDF (${layout.label})...`);
    try {
      const cleanStore = (store.id || 'loja').replace(/[^a-z0-9_-]+/gi, '_').toLowerCase();
      const safeTarget = printTarget.replace(/[^a-z0-9_-]+/gi, '_').toLowerCase();
      const filename = `adonai_${cleanStore}_${boardKey}_quadros_${safeTarget}_${sheets}${paperKey}.pdf`;
      await exportElementToMosaicPdf({
        element: el,
        widthPx: canvasDims.w,
        heightPx: canvasDims.h,
        filename,
        sheets,
        orientationMode,
        paperKey,
        fitMode: mosaicFit,
      });
      onNotify(`✅ PDF ${layout.paperLabel} / Mosaico baixado: ${filename}`);
    } catch (err) {
      console.error(err);
      onNotify('❌ Erro ao gerar PDF dos quadros.');
    } finally {
      setGeneratingPdf(false);
    }
  };

  const handlePrintMosaic = () => {
    const orig = canvasRef.current;
    const portal = printPortalRef.current;
    if (orig && portal) {
      portal.innerHTML = '';
      const tileW = layout.tileWidthMm;
      const tileH = layout.tileHeightMm;
      const rect = orig.getBoundingClientRect();
      const baseWpx = rect.width || canvasDims.w;
      const baseHpx = rect.height || canvasDims.h;
      const pxPerMm = 3.7795275591;
      const totalWpx = layout.totalWidthMm * pxPerMm;
      const totalHpx = layout.totalHeightMm * pxPerMm;
      const sc =
        mosaicFit === 'cover'
          ? Math.max(totalWpx / baseWpx, totalHpx / baseHpx)
          : Math.min(totalWpx / baseWpx, totalHpx / baseHpx);
      const renderedWmm = (baseWpx * sc) / pxPerMm;
      const renderedHmm = (baseHpx * sc) / pxPerMm;
      const padXmm = (layout.totalWidthMm - renderedWmm) / 2;
      const padYmm = (layout.totalHeightMm - renderedHmm) / 2;

      for (let r = 0; r < layout.rows; r++) {
        for (let c = 0; c < layout.cols; c++) {
          const num = r * layout.cols + c + 1;
          const tile = document.createElement('div');
          tile.className = 'mosaic-tile';
          tile.style.width = `${tileW}mm`;
          tile.style.height = `${tileH}mm`;

          const clone = orig.cloneNode(true) as HTMLElement;
          clone.querySelectorAll('.no-print,.mosaic-overlay').forEach((el) => el.remove());
          clone.style.width = `${baseWpx}px`;
          clone.style.height = `${baseHpx}px`;
          clone.style.maxWidth = 'none';
          clone.style.position = 'absolute';
          clone.style.left = `${padXmm - c * tileW}mm`;
          clone.style.top = `${padYmm - r * tileH}mm`;
          clone.style.transform = `scale(${sc})`;
          clone.style.transformOrigin = 'top left';

          const badge = document.createElement('div');
          badge.className = 'mosaic-tile-badge';
          badge.textContent = `QUADROS ${layout.cols}×${layout.rows} • FOLHA ${num}/${layout.totalPages} ${layout.paperLabel}`;

          tile.appendChild(clone);
          tile.appendChild(badge);
          portal.appendChild(tile);
        }
      }
      document.body.classList.add('printing-frames-studio');
    }

    let styleEl = document.getElementById('dynamic-page-style') as HTMLStyleElement | null;
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = 'dynamic-page-style';
      document.head.appendChild(styleEl);
    }
    styleEl.textContent = buildPaperPageCss(layout.paperKey, layout.tileOrientation, layout.marginMm);
    triggerNativePrintWithFallback(() => {
      document.body.classList.remove('printing-frames-studio');
      if (printPortalRef.current) {
        printPortalRef.current.innerHTML = '';
      }
      onNotify(`📄 Impressão direta bloqueada — baixando PDF ${layout.paperLabel} / Mosaico...`);
      void handleDownloadMosaicPdf();
    });
  };

  const singleFrame =
    printTarget !== 'all_extras' && printTarget !== 'triptych' && printTarget !== 'main'
      ? frames.find((f) => f.id === printTarget) || null
      : null;

  const targetTitle = singleFrame
    ? singleFrame.title || 'Quadro Complementar'
    : printTarget === 'all_extras'
      ? `Quadros Complementares (${frames.length})`
      : printTarget === 'triptych'
        ? `Projeto Completo • ${board.title} + ${frames.length} ${frames.length === 1 ? 'Quadro' : 'Quadros'}`
        : `Imagem Principal • ${board.title}`;

  const contentLayoutClass =
    printTarget === 'main' || singleFrame
      ? 'target-single'
      : printTarget === 'all_extras'
        ? `target-extras-grid extras-${Math.min(4, Math.max(1, frames.length))}`
        : `target-triptych-grid triptych-${Math.min(4, Math.max(1, frames.length))}`;

  return (
    <div className="modal-backdrop open no-print" onClick={onClose}>
      <div
        className="modal studio-frames-modal"
        data-testid="frames-studio-modal"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-hdr" style={{ background: '#0e223d', color: '#fff' }}>
          <div>
            <h3 style={{ color: '#fff' }}>
              🖼️ Quadros &amp; Impressão Epson L15160 / Mosaico — {store.name}
            </h3>
            <small style={{ color: '#ffd400', fontWeight: 700 }}>
              {board.title} · Imagem Principal + {frames.length}{' '}
              {frames.length === 1 ? 'Quadro Complementar' : 'Quadros Complementares'} em 1, 2, 4 ou 6 folhas ({layout.paperLabel})
            </small>
          </div>
          <button type="button" className="btn" onClick={onClose}>
            ✖ Fechar
          </button>
        </div>

        <div className="studio-frames-body">
          {/* Left column: Slots editor + Print / Mosaic configuration */}
          <aside className="studio-frames-sidebar">
            <div className="studio-panel-block">
              <label className="studio-block-lbl">1. O que deseja montar / imprimir:</label>
              <div className="studio-target-grid">
                {frames.map((frame, idx) => (
                  <button
                    key={frame.id}
                    type="button"
                    className={`btn ${printTarget === frame.id ? 'active-std' : ''}`}
                    data-testid={`studio-target-q${idx + 1}`}
                    onClick={() => setPrintTarget(frame.id)}
                  >
                    🖼️ {frame.title ? frame.title.split('•')[0].trim() : `Quadro ${idx + 1}`}
                  </button>
                ))}
                {frames.length >= 2 && (
                  <button
                    type="button"
                    className={`btn ${printTarget === 'all_extras' ? 'active-std' : ''}`}
                    data-testid="studio-target-both"
                    onClick={() => setPrintTarget('all_extras')}
                  >
                    🖼️🖼️ {frames.length} Quadros Juntos
                  </button>
                )}
                {frames.length >= 1 && (
                  <button
                    type="button"
                    className={`btn ${printTarget === 'triptych' ? 'active-std' : ''}`}
                    data-testid="studio-target-triptych"
                    onClick={() => setPrintTarget('triptych')}
                  >
                    🥩 Principal + {frames.length} {frames.length === 1 ? 'Quadro' : 'Quadros'}
                  </button>
                )}
                <button
                  type="button"
                  className={`btn is-full ${printTarget === 'main' ? 'active-std' : ''}`}
                  data-testid="studio-target-main"
                  onClick={() => setPrintTarget('main')}
                >
                  📷 Só Imagem Principal
                </button>
              </div>
            </div>

            <div className="studio-panel-block">
              <label className="studio-block-lbl">2. Papel Epson L15160 &amp; Mosaico (Folhas):</label>
              <div className="studio-paper-pills" data-testid="studio-paper-pills">
                {EPSON_PAPERS.map((pk) => {
                  const p = EPSON_PAPER_SPECS[pk];
                  return (
                    <button
                      key={pk}
                      type="button"
                      data-testid={`studio-paper-${pk}`}
                      className={`btn ${paperKey === pk ? 'active-std' : ''}`}
                      style={{ padding: '4px 7px', fontSize: '10.5px' }}
                      onClick={() => setPaperKey(pk)}
                      title={p.label}
                    >
                      {p.shortLabel}
                    </button>
                  );
                })}
              </div>
              <div className="studio-sheets-grid">
                {SHEET_OPTIONS.map((opt) => (
                  <button
                    key={opt.count}
                    type="button"
                    data-testid={`studio-sheets-${opt.count}`}
                    className={`studio-sheet-btn ${sheets === opt.count ? 'is-active' : ''}`}
                    onClick={() => setSheets(opt.count)}
                  >
                    <strong>
                      {opt.short} {layout.paperLabel}
                    </strong>
                    <span>{opt.desc}</span>
                  </button>
                ))}
              </div>

              <div className="studio-inline-opts">
                <div>
                  <label htmlFor="studio-orient-select">Orientação ({layout.paperLabel}):</label>
                  <select
                    id="studio-orient-select"
                    value={orientationMode}
                    onChange={(e) => setOrientationMode(e.target.value as MosaicOrientationMode)}
                  >
                    <option value="auto">Automática ({layout.tileOrientation === 'portrait' ? 'Retrato' : 'Paisagem'})</option>
                    <option value="landscape">Paisagem (Deitada)</option>
                    <option value="portrait">Retrato (Em Pé)</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="studio-style-select">Acabamento:</label>
                  <select
                    id="studio-style-select"
                    value={frameStyle}
                    onChange={(e) => setFrameStyle(e.target.value as 'framed' | 'clean')}
                  >
                    <option value="framed">Com Moldura Adonai</option>
                    <option value="clean">Foto Limpa (Sem Cabeçalho)</option>
                  </select>
                </div>
              </div>

              <div className="studio-inline-opts">
                <div>
                  <label htmlFor="studio-fit-select">Encaixe no Mosaico:</label>
                  <select
                    id="studio-fit-select"
                    value={mosaicFit}
                    onChange={(e) => setMosaicFit(e.target.value as 'contain' | 'cover')}
                  >
                    <option value="contain">Proporcional (Sem corte)</option>
                    <option value="cover">Preencher Folhas (Borda a Borda)</option>
                  </select>
                </div>
                <label className="studio-check-toggle">
                  <input
                    type="checkbox"
                    checked={showCutLines}
                    onChange={(e) => setShowCutLines(e.target.checked)}
                  />
                  <span>Mostrar linhas de corte {layout.paperLabel}</span>
                </label>
              </div>
            </div>

            <div className="studio-panel-block">
              <div className="studio-block-hdr-row">
                <label className="studio-block-lbl">
                  3. Quadros Complementares ({frames.length}/4):
                </label>
                {frames.length < 4 && (
                  <button
                    type="button"
                    className="btn btn-green"
                    data-testid="studio-add-frame-btn"
                    style={{ padding: '4px 9px', fontSize: '11px' }}
                    onClick={onAddFrame}
                  >
                    ➕ Adicionar Quadro
                  </button>
                )}
              </div>

              {frames.length === 0 ? (
                <div className="studio-empty-frames-hint">
                  Nenhum quadro complementar nesta prancha. Clique em <b>➕ Adicionar Quadro</b> para incluir um novo quadro.
                </div>
              ) : (
                frames.map((frame, idx) => (
                  <div key={frame.id} className="studio-slot-editor" data-testid={`studio-slot-editor-${idx + 1}`}>
                    <div className="studio-slot-top">
                      <strong>Quadro {idx + 1}</strong>
                      <div className="bar-group">
                        <label className="pt-btn" style={{ background: '#0f766e' }}>
                          📷 Foto
                          <input type="file" accept="image/*" hidden onChange={(e) => void handleUpload(frame.id, e)} />
                        </label>
                        <button type="button" className="pt-btn" onClick={() => updateSlotRotate(frame.id)}>
                          ↻90°
                        </button>
                        <button
                          type="button"
                          className={`pt-btn ${frame.photo.fit === 'cover' ? 'fit-on' : ''}`}
                          onClick={() => updateSlotFit(frame.id, 'cover')}
                        >
                          Cobrir
                        </button>
                        <button
                          type="button"
                          className={`pt-btn ${frame.photo.fit === 'contain' ? 'fit-on' : ''}`}
                          onClick={() => updateSlotFit(frame.id, 'contain')}
                        >
                          Inteira
                        </button>
                        <button
                          type="button"
                          className="pt-btn"
                          style={{ background: '#991b1b' }}
                          data-testid={`studio-remove-frame-${idx + 1}`}
                          title={`Remover Quadro ${idx + 1}`}
                          onClick={() => onRemoveFrame(frame.id)}
                        >
                          🗑️ Remover
                        </button>
                      </div>
                    </div>
                    <input
                      type="text"
                      aria-label={`Título Quadro ${idx + 1}`}
                      value={frame.title}
                      onChange={(e) => onUpdateFrame(frame.id, { ...frame, title: e.target.value })}
                      placeholder={`Título do Quadro ${idx + 1}...`}
                    />
                    <input
                      type="text"
                      aria-label={`Subtítulo Quadro ${idx + 1}`}
                      value={frame.subtitle}
                      onChange={(e) => onUpdateFrame(frame.id, { ...frame, subtitle: e.target.value })}
                      placeholder="Subtítulo ou legenda..."
                    />
                  </div>
                ))
              )}

              {/* Main Photo quick controls */}
              <div className="studio-slot-editor">
                <div className="studio-slot-top">
                  <strong>Imagem Principal ({mainPhoto.src ? 'Carregada' : 'Vazia'})</strong>
                  <div className="bar-group">
                    <label className="pt-btn" style={{ background: '#0f766e' }}>
                      📷 Foto
                      <input type="file" accept="image/*" hidden onChange={(e) => void handleUpload('main', e)} />
                    </label>
                    <button
                      type="button"
                      className={`pt-btn ${mainPhoto.fit === 'cover' ? 'fit-on' : ''}`}
                      onClick={() => updateSlotFit('main', 'cover')}
                    >
                      Cobrir
                    </button>
                    <button
                      type="button"
                      className={`pt-btn ${mainPhoto.fit === 'contain' ? 'fit-on' : ''}`}
                      onClick={() => updateSlotFit('main', 'contain')}
                    >
                      Inteira
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </aside>

          {/* Right column: Live A4 Mosaic Preview & Export */}
          <div className="studio-frames-stage">
            <div className="studio-stage-topbar">
              <div>
                <strong>Prévia do Painel: {layout.label}</strong>
                <span>
                  {layout.cols} col. × {layout.rows} linha(s) · Medida final aprox. ~{layout.approxCmWidth}×{layout.approxCmHeight} cm
                </span>
              </div>
              <div className="bar-group">
                <button
                  type="button"
                  className="btn btn-gold"
                  onClick={handlePrintMosaic}
                >
                  🖨️ Imprimir ({sheets} {layout.paperLabel})
                </button>
                <button
                  type="button"
                  className="btn btn-green"
                  data-testid="studio-download-pdf"
                  disabled={generatingPdf}
                  onClick={() => void handleDownloadMosaicPdf()}
                >
                  {generatingPdf
                    ? '⏳ Gerando PDF...'
                    : `📄 Baixar PDF (${sheets} ${sheets === 1 ? 'folha' : 'folhas'} ${layout.paperLabel})`}
                </button>
              </div>
            </div>

            <div className="studio-preview-scroll">
              <div
                ref={canvasRef}
                className={`studio-export-canvas ${frameStyle === 'clean' ? 'is-clean' : ''}`}
                style={{
                  aspectRatio: `${layout.totalWidthMm} / ${layout.totalHeightMm}`,
                }}
              >
                {frameStyle === 'framed' && (
                  <div className="studio-canvas-hdr">
                    <div className="studio-canvas-brand">
                      <div className="crest" style={{ width: '34px', height: '34px', fontSize: '7.5px' }}>
                        {crestSrc ? <img src={crestSrc} alt="Brasão Adonai" /> : <>BRASÃO<br />ADONAI</>}
                      </div>
                      <div>
                        <strong>ADONAI SUPERMERCADOS</strong>
                        <span>{store.name} · {board.title}</span>
                      </div>
                    </div>
                    <div className="studio-canvas-title">
                      <strong>{targetTitle}</strong>
                      <small>{layout.label}</small>
                    </div>
                  </div>
                )}

                <div className={`studio-canvas-content ${contentLayoutClass}`}>
                  {singleFrame && (
                    <div className="studio-frame-unit">
                      <PreviewPhotoBox
                        photo={singleFrame.photo}
                        alt={singleFrame.title || 'Quadro Complementar'}
                        emptyLabel={singleFrame.title || 'Quadro Complementar'}
                      />
                      {frameStyle === 'framed' && (
                        <div className="studio-frame-caption">
                          <strong>{singleFrame.title || 'Quadro Complementar'}</strong>
                          {singleFrame.subtitle && <span>{singleFrame.subtitle}</span>}
                        </div>
                      )}
                    </div>
                  )}

                  {printTarget === 'main' && (
                    <div className="studio-frame-unit">
                      <PreviewPhotoBox
                        photo={mainPhoto}
                        alt={board.title}
                        emptyLabel="Imagem Principal da Prancha"
                      />
                      {frameStyle === 'framed' && (
                        <div className="studio-frame-caption">
                          <strong>Imagem Principal — {board.title}</strong>
                          <span>{store.name}</span>
                        </div>
                      )}
                    </div>
                  )}

                  {printTarget === 'all_extras' &&
                    frames.map((frame, idx) => (
                      <div key={frame.id} className="studio-frame-unit">
                        <PreviewPhotoBox
                          photo={frame.photo}
                          alt={frame.title || `Quadro ${idx + 1}`}
                          emptyLabel={frame.title || `Quadro ${idx + 1}`}
                        />
                        {frameStyle === 'framed' && (
                          <div className="studio-frame-caption">
                            <strong>{frame.title || `Quadro ${idx + 1}`}</strong>
                            {frame.subtitle && <span>{frame.subtitle}</span>}
                          </div>
                        )}
                      </div>
                    ))}

                  {printTarget === 'triptych' && (
                    <>
                      <div className="studio-frame-unit is-primary">
                        <PreviewPhotoBox
                          photo={mainPhoto}
                          alt={board.title}
                          emptyLabel="Imagem Principal da Prancha"
                        />
                        {frameStyle === 'framed' && (
                          <div className="studio-frame-caption">
                            <strong>Principal · {board.title}</strong>
                            <span>Visão Geral do Balcão</span>
                          </div>
                        )}
                      </div>
                      {frames.map((frame, idx) => (
                        <div key={frame.id} className="studio-frame-unit">
                          <PreviewPhotoBox
                            photo={frame.photo}
                            alt={frame.title || `Quadro ${idx + 1}`}
                            emptyLabel={frame.title || `Quadro ${idx + 1}`}
                          />
                          {frameStyle === 'framed' && (
                            <div className="studio-frame-caption">
                              <strong>{frame.title || `Quadro ${idx + 1}`}</strong>
                              {frame.subtitle && <span>{frame.subtitle}</span>}
                            </div>
                          )}
                        </div>
                      ))}
                    </>
                  )}
                </div>

                {showCutLines && (
                  <div
                    className="mosaic-overlay no-print"
                    style={{
                      gridTemplateColumns: `repeat(${layout.cols}, 1fr)`,
                      gridTemplateRows: `repeat(${layout.rows}, 1fr)`,
                    }}
                  >
                    {Array.from({ length: layout.totalPages }).map((_, idx) => (
                      <div key={idx} className="mosaic-overlay-cell">
                        <span>
                          Folha {idx + 1}/{layout.totalPages} {layout.paperLabel}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
      {typeof document !== 'undefined' &&
        createPortal(
          <div ref={printPortalRef} className="frames-print-portal mosaic-print-only" />,
          document.body
        )}
    </div>
  );
};
