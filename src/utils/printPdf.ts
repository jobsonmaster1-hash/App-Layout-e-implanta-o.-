import { jsPDF } from 'jspdf';
import { domToCanvas } from 'modern-screenshot';
import { FORMATS } from '../data/adonaiData';
import { EpsonPaperKey, FormatKey, MosaicSheetsCount, SectionKey } from '../types';
import {
  AvoidBreakRange,
  buildPdfFilename,
  findCleanPortraitBreakY,
  getMosaicLayout,
  getPageSpec,
  getPortraitPageSpec,
  isPortraitSection,
  MosaicLayout,
  MosaicOrientationMode,
} from './printHelpers';

function collectPortraitAvoidRanges(
  target: HTMLElement,
  canvasHeight: number,
  sliceHeightPx: number
): AvoidBreakRange[] {
  const targetRect = target.getBoundingClientRect();
  if (targetRect.height <= 0) return [];
  const scaleY = canvasHeight / targetRect.height;
  const maxBlockPx = sliceHeightPx * 0.65;
  const ranges: AvoidBreakRange[] = [];

  const pushRange = (topPx: number, bottomPx: number, customMaxPx: number = maxBlockPx) => {
    const startY = Math.max(0, Math.floor(topPx));
    const endY = Math.min(canvasHeight, Math.ceil(bottomPx));
    if (endY > startY && endY - startY <= customMaxPx) {
      ranges.push({ startY, endY });
    }
  };

  target
    .querySelectorAll<HTMLElement>(
      'tr, .bifeira-visual-map, .os-visto-section, .os-supervision-section, .os-proof-strip, .butcher-day-operator-bar, .butcher-stage-supervision, .butcher-quick-guide, .butcher-stage-focus, .butcher-stage-hdr, .butcher-process-guide, .butcher-sync-card, .os-footer, .tech-card, .tech-kpi-grid, .tech-sign-footer, .label-card, .list-shelf, .book-cover, .book-chapter-card, .book-extra-card, .book-sign-footer, .completed-store-card, .completed-header-card, .islands-header-card, .island-card, .counter-canopy, .counter-service-bar, .counter-aerial-bay, .counter-module-card, .counter-acrylic-side, .counter-corner-col, .counter-notes-bar, .cm-hero-banner, .cm-kpi-strip, .cm-sector-bar-wrap, .cm-service-bar, .cm-aerial-bay, .cm-mod-box, .cm-acrylic-col, .cm-corner-box, .cm-notes-strip, .cm-sign-footer, .cfe-blueprint-frame, .cfe-summary-strip'
    )
    .forEach((el) => {
      const r = el.getBoundingClientRect();
      pushRange((r.top - targetRect.top) * scaleY, (r.bottom - targetRect.top) * scaleY);
    });

  target.querySelectorAll<HTMLElement>('.cut-sheet-page').forEach((el) => {
    const r = el.getBoundingClientRect();
    pushRange(
      (r.top - targetRect.top) * scaleY,
      (r.bottom - targetRect.top) * scaleY,
      sliceHeightPx * 0.98
    );
  });

  target.querySelectorAll<HTMLElement>('.cut-sheet-hero, .cut-sheet-assembly').forEach((el) => {
    const r = el.getBoundingClientRect();
    pushRange(
      (r.top - targetRect.top) * scaleY,
      (r.bottom - targetRect.top) * scaleY,
      sliceHeightPx * 0.85
    );
  });

  // Never leave a table <thead> orphaned from its first body row
  target.querySelectorAll<HTMLTableElement>('table').forEach((table) => {
    const thead = table.querySelector('thead');
    const firstRow = table.querySelector('tbody tr');
    if (thead && firstRow) {
      const topR = thead.getBoundingClientRect();
      const botR = firstRow.getBoundingClientRect();
      pushRange((topR.top - targetRect.top) * scaleY, (botR.bottom - targetRect.top) * scaleY);
    }
  });

  // Keep each stage header + process guide + table thead + first row together when it fits cleanly
  target.querySelectorAll<HTMLElement>('.butcher-stage-card').forEach((card) => {
    const hdr = card.querySelector<HTMLElement>('.butcher-stage-hdr');
    const guide = card.querySelector<HTMLElement>('.butcher-process-guide');
    const firstRow = card.querySelector<HTMLElement>('.butcher-task-table tbody tr');
    if (hdr && guide) {
      const topY = (hdr.getBoundingClientRect().top - targetRect.top) * scaleY;
      const guideBottomY = (guide.getBoundingClientRect().bottom - targetRect.top) * scaleY;
      pushRange(topY, guideBottomY);
      if (firstRow) {
        const firstRowBottomY = (firstRow.getBoundingClientRect().bottom - targetRect.top) * scaleY;
        pushRange(topY, firstRowBottomY);
      }
    }
  });

  return ranges;
}

export interface PdfExportOptions {
  storeId: string;
  section: SectionKey;
  format: FormatKey;
  mosaicSheets: MosaicSheetsCount;
  mosaicOrientation?: MosaicOrientationMode;
  paperKey?: EpsonPaperKey;
  portraitPaper?: EpsonPaperKey;
}

function shouldIncludeNode(node: Node): boolean {
  if (!(node instanceof Element)) return true;
  if (
    node.classList.contains('no-print') ||
    node.classList.contains('lock-pill') ||
    node.classList.contains('mosaic-overlay') ||
    node.classList.contains('board-hidden-restore-bar')
  ) {
    return false;
  }
  return true;
}

function findTargetElement(section: SectionKey): HTMLElement | null {
  if (!isPortraitSection(section)) {
    return document.getElementById('slide-active');
  }
  if (section === 'islands') return document.querySelector<HTMLElement>('.islands-container');
  if (section === 'counter') return document.querySelector<HTMLElement>('.counter-container');
  if (section === 'os') return document.querySelector<HTMLElement>('.os-container');
  if (section === 'cat') return document.querySelector<HTMLElement>('.cat-container');
  if (section === 'list') return document.querySelector<HTMLElement>('.list-sheet');
  if (section === 'tech') return document.querySelector<HTMLElement>('.tech-mirror-sheet');
  if (section === 'labels') return document.querySelector<HTMLElement>('.labels-sheet');
  if (section === 'book') return document.querySelector<HTMLElement>('.book-container');
  if (section === 'completed') return document.querySelector<HTMLElement>('.completed-container');
  return null;
}

function renderCanvasToMosaicPdf(
  sourceCanvas: HTMLCanvasElement,
  layout: MosaicLayout,
  filename: string,
  fitMode: 'contain' | 'cover' = 'contain'
): void {
  const pageW = layout.pageWidthMm;
  const pageH = layout.pageHeightMm;
  const offsetX = (pageW - layout.tileWidthMm) / 2;
  const offsetY = (pageH - layout.tileHeightMm) / 2;
  const pdfFormat: 'a4' | [number, number] =
    layout.paperKey === 'a4' ? 'a4' : [pageW, pageH];

  // Virtual master canvas matching exact mosaic aspect ratio so all tiles align cleanly
  const masterRatio = layout.totalWidthMm / layout.totalHeightMm;
  const targetTilePxW = Math.min(1800, Math.max(900, Math.round(sourceCanvas.width / Math.max(1, layout.cols)) * 1.15));
  const masterW = Math.max(1, Math.round(targetTilePxW * layout.cols));
  const masterH = Math.max(1, Math.round(masterW / masterRatio));

  const masterCanvas = document.createElement('canvas');
  masterCanvas.width = masterW;
  masterCanvas.height = masterH;
  const masterCtx = masterCanvas.getContext('2d');
  if (!masterCtx) {
    throw new Error('Falha ao preparar composição do mosaico.');
  }

  masterCtx.fillStyle = '#ffffff';
  masterCtx.fillRect(0, 0, masterW, masterH);

  const scale =
    fitMode === 'cover'
      ? Math.max(masterW / sourceCanvas.width, masterH / sourceCanvas.height)
      : Math.min(masterW / sourceCanvas.width, masterH / sourceCanvas.height);
  const drawW = sourceCanvas.width * scale;
  const drawH = sourceCanvas.height * scale;
  const drawX = (masterW - drawW) / 2;
  const drawY = (masterH - drawH) / 2;
  masterCtx.drawImage(sourceCanvas, drawX, drawY, drawW, drawH);

  const pdf = new jsPDF({
    orientation: layout.tileOrientation,
    unit: 'mm',
    format: pdfFormat,
  });

  const tileWpx = masterW / layout.cols;
  const tileHpx = masterH / layout.rows;
  const tileCanvas = document.createElement('canvas');
  tileCanvas.width = Math.max(1, Math.round(tileWpx));
  tileCanvas.height = Math.max(1, Math.round(tileHpx));
  const ctx = tileCanvas.getContext('2d');
  if (!ctx) {
    throw new Error('Falha ao preparar páginas do mosaico.');
  }

  for (let r = 0; r < layout.rows; r++) {
    for (let c = 0; c < layout.cols; c++) {
      const num = r * layout.cols + c + 1;
      if (num > 1) {
        pdf.addPage(pdfFormat, layout.tileOrientation);
      }
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, tileCanvas.width, tileCanvas.height);
      ctx.drawImage(
        masterCanvas,
        c * tileWpx,
        r * tileHpx,
        tileWpx,
        tileHpx,
        0,
        0,
        tileCanvas.width,
        tileCanvas.height
      );
      const dataUrl = tileCanvas.toDataURL('image/jpeg', 0.94);
      pdf.addImage(dataUrl, 'JPEG', offsetX, offsetY, layout.tileWidthMm, layout.tileHeightMm);

      pdf.setDrawColor(100, 116, 139);
      pdf.setLineWidth(0.25);
      pdf.rect(offsetX, offsetY, layout.tileWidthMm, layout.tileHeightMm);

      pdf.setFontSize(7.5);
      pdf.setTextColor(71, 85, 105);
      pdf.text(
        `MOSAICO ${layout.cols}x${layout.rows} (${layout.totalPages} ${layout.paperLabel}) • FOLHA ${num}/${layout.totalPages} (L${r + 1}, C${c + 1})`,
        offsetX,
        pageH - 2
      );
    }
  }

  pdf.save(filename);
}

async function waitForFontsReady(): Promise<void> {
  if (typeof document !== 'undefined' && document.fonts && 'ready' in document.fonts) {
    try {
      await document.fonts.ready;
    } catch {
      // Ignore font loading rejections in restricted browsers
    }
  }
}

export async function exportElementToMosaicPdf(opts: {
  element: HTMLElement;
  widthPx: number;
  heightPx: number;
  filename: string;
  sheets: MosaicSheetsCount;
  orientationMode?: MosaicOrientationMode;
  paperKey?: EpsonPaperKey;
  fitMode?: 'contain' | 'cover';
}): Promise<string> {
  await waitForFontsReady();
  const layout = getMosaicLayout(opts.sheets, opts.orientationMode || 'auto', opts.paperKey || 'a4');
  const captureScale = Math.min(2.6, Math.max(2, Math.max(layout.cols, layout.rows) * 0.95));
  const canvas = await domToCanvas(opts.element, {
    width: opts.widthPx,
    height: opts.heightPx,
    scale: captureScale,
    backgroundColor: '#ffffff',
    filter: shouldIncludeNode,
    style: {
      transform: 'none',
      borderRadius: '0',
      boxShadow: 'none',
    },
  });
  renderCanvasToMosaicPdf(canvas, layout, opts.filename, opts.fitMode || 'contain');
  return opts.filename;
}

export async function exportCurrentViewToPdf(opts: PdfExportOptions): Promise<string> {
  const target = findTargetElement(opts.section);
  if (!target) {
    throw new Error('Conteúdo de impressão não encontrado na tela.');
  }

  await waitForFontsReady();

  const paperKey = opts.paperKey || 'a4';
  const filename =
    opts.format === 'master' && !isPortraitSection(opts.section)
      ? `adonai_${(opts.storeId || 'loja').replace(/[^a-z0-9_-]+/gi, '_').toLowerCase()}_${opts.section}_mosaico_${opts.mosaicSheets}${paperKey}.pdf`
      : buildPdfFilename(opts.storeId, opts.section, opts.format);

  if (!isPortraitSection(opts.section)) {
    const cfg = FORMATS[opts.format];
    const isMaster = opts.format === 'master';
    const layout = getMosaicLayout(opts.mosaicSheets, opts.mosaicOrientation || 'auto', paperKey);
    const captureScale = isMaster
      ? Math.min(2.4, Math.max(2.2, Math.max(layout.cols, layout.rows) * 0.85))
      : 2.5;

    const canvas = await domToCanvas(target, {
      width: cfg.w,
      height: cfg.h,
      scale: captureScale,
      backgroundColor: '#ffffff',
      filter: shouldIncludeNode,
      style: {
        transform: 'none',
        borderRadius: '0',
        boxShadow: 'none',
      },
    });

    if (isMaster) {
      renderCanvasToMosaicPdf(canvas, layout, filename, 'contain');
      return filename;
    }

    const spec = getPageSpec(opts.section, opts.format);
    const pdf = new jsPDF({
      orientation: spec.orientation,
      unit: 'mm',
      format: [spec.widthMm, spec.heightMm],
    });
    const maxW = spec.widthMm - spec.marginMm * 2;
    const maxH = spec.heightMm - spec.marginMm * 2;
    const ratio = Math.min(maxW / canvas.width, maxH / canvas.height);
    const drawW = canvas.width * ratio;
    const drawH = canvas.height * ratio;
    const x = (spec.widthMm - drawW) / 2;
    const y = (spec.heightMm - drawH) / 2;

    // Lossless PNG preserves razor-sharp micro-typography in planogram tables and badges
    const dataUrl = canvas.toDataURL('image/png');
    pdf.addImage(dataUrl, 'PNG', x, y, drawW, drawH);
    pdf.save(filename);
    return filename;
  }

  // Dedicated A4 multi-page export for 98mm x 26mm door, island, or butcher counter labels
  if (opts.section === 'labels' || opts.section === 'islands' || opts.section === 'counter') {
    const a4Pages = Array.from(target.querySelectorAll<HTMLElement>('.canaleta-a4-page'));
    if (a4Pages.length > 0) {
      const pdf = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4',
      });
      target.classList.add('is-pdf-exporting');
      try {
        for (let i = 0; i < a4Pages.length; i += 1) {
          if (i > 0) pdf.addPage('a4', 'portrait');
          const pageEl = a4Pages[i];
          const canvas = await domToCanvas(pageEl, {
            width: 794,
            height: 1123,
            scale: 2.0,
            backgroundColor: '#ffffff',
            filter: shouldIncludeNode,
            style: {
              width: '210mm',
              minHeight: '297mm',
              margin: '0',
              boxShadow: 'none',
            },
          });
          const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
          pdf.addImage(dataUrl, 'JPEG', 0, 0, 210, 297);
        }
      } finally {
        target.classList.remove('is-pdf-exporting');
      }
      pdf.save(filename);
      return filename;
    }
  }

  // Dedicated A4 landscape multi-page export for Islands (1 full-width island per sheet, mobile-safe)
  if (opts.section === 'islands') {
    const islandCards = Array.from(target.querySelectorAll<HTMLElement>('.island-card'));
    if (islandCards.length > 0) {
      const storeLine =
        target.querySelector<HTMLElement>('.islands-store-line')?.innerText?.trim() || '';
      const footerEl = target.querySelector<HTMLElement>('.islands-print-footer');
      const pdf = new jsPDF({
        orientation: 'landscape',
        unit: 'mm',
        format: 'a4',
      });
      const pageW = 297;
      const pageH = 210;
      const marginMm = 6;
      const printableW = pageW - marginMm * 2;
      const printableH = pageH - marginMm * 2;
      const hostW = 1120;

      const host = document.createElement('div');
      host.className = 'islands-container is-pdf-exporting is-pdf-island-sheet';
      host.style.position = 'fixed';
      host.style.left = '-12000px';
      host.style.top = '0';
      host.style.width = `${hostW}px`;
      host.style.maxWidth = `${hostW}px`;
      host.style.minWidth = `${hostW}px`;
      host.style.margin = '0';
      host.style.pointerEvents = 'none';
      host.style.zIndex = '-1';
      document.body.appendChild(host);

      try {
        for (let i = 0; i < islandCards.length; i += 1) {
          if (i > 0) pdf.addPage('a4', 'landscape');
          host.innerHTML = '';

          const sheetBanner = document.createElement('div');
          sheetBanner.className = 'island-pdf-top-strip';
          const leftWrap = document.createElement('div');
          const brandEl = document.createElement('strong');
          brandEl.textContent = 'ADONAI STUDIO • GUIA DE COMPOSIÇÃO DE LAYOUT';
          leftWrap.appendChild(brandEl);
          if (storeLine) {
            const storeSpan = document.createElement('span');
            storeSpan.textContent = ` — ${storeLine}`;
            leftWrap.appendChild(storeSpan);
          }
          const pageNumEl = document.createElement('div');
          pageNumEl.className = 'island-pdf-page-num';
          pageNumEl.textContent = `Folha ${i + 1} / ${islandCards.length}`;
          sheetBanner.appendChild(leftWrap);
          sheetBanner.appendChild(pageNumEl);
          host.appendChild(sheetBanner);

          const cardClone = islandCards[i].cloneNode(true) as HTMLElement;
          cardClone.querySelectorAll('.no-print').forEach((el) => el.remove());
          host.appendChild(cardClone);

          if (footerEl) {
            const footClone = footerEl.cloneNode(true) as HTMLElement;
            footClone.querySelectorAll('.no-print').forEach((el) => el.remove());
            host.appendChild(footClone);
          }

          const renderedH = Math.max(200, Math.ceil(host.scrollHeight));
          const canvas = await domToCanvas(host, {
            width: hostW,
            height: renderedH,
            scale: 2.0,
            backgroundColor: '#ffffff',
            filter: shouldIncludeNode,
            style: {
              position: 'static',
              left: '0',
              top: '0',
              width: `${hostW}px`,
              maxWidth: `${hostW}px`,
              minWidth: `${hostW}px`,
              margin: '0',
              boxShadow: 'none',
            },
          });

          const ratio = Math.min(printableW / canvas.width, printableH / canvas.height);
          const drawW = canvas.width * ratio;
          const drawH = canvas.height * ratio;
          const x = (pageW - drawW) / 2;
          const y = (pageH - drawH) / 2;
          const dataUrl = canvas.toDataURL('image/png');
          pdf.addImage(dataUrl, 'PNG', x, y, drawW, drawH);
        }
      } finally {
        host.remove();
      }
      pdf.save(filename);
      return filename;
    }
  }

  // Dedicated A4 landscape multi-page export for Butcher Counter & Mirror (prevents 794px horizontal clipping)
  if (opts.section === 'counter') {
    const pageW = 297;
    const pageH = 210;
    const marginMm = 6;
    const printableW = pageW - marginMm * 2;
    const printableH = pageH - marginMm * 2;
    const renderW = 1120;
    const sliceRatioLand = printableH / printableW;

    const prevStyle = {
      width: target.style.width,
      maxWidth: target.style.maxWidth,
      minWidth: target.style.minWidth,
    };

    let canvas: HTMLCanvasElement;
    let avoidRanges: AvoidBreakRange[] = [];
    target.classList.add('is-pdf-exporting');
    target.style.width = `${renderW}px`;
    target.style.maxWidth = `${renderW}px`;
    target.style.minWidth = `${renderW}px`;
    try {
      canvas = await domToCanvas(target, {
        width: renderW,
        scale: 2.0,
        backgroundColor: '#ffffff',
        filter: shouldIncludeNode,
        style: {
          width: `${renderW}px`,
          maxWidth: `${renderW}px`,
          minWidth: `${renderW}px`,
          margin: '0',
          boxShadow: 'none',
        },
      });
      const estSliceH = Math.max(1, Math.floor(canvas.width * sliceRatioLand));
      avoidRanges = collectPortraitAvoidRanges(target, canvas.height, estSliceH);
    } finally {
      target.classList.remove('is-pdf-exporting');
      target.style.width = prevStyle.width;
      target.style.maxWidth = prevStyle.maxWidth;
      target.style.minWidth = prevStyle.minWidth;
    }

    const pdf = new jsPDF({
      orientation: 'landscape',
      unit: 'mm',
      format: 'a4',
    });

    const sliceHeightPx = Math.max(1, Math.floor(canvas.width * sliceRatioLand));
    const sliceCanvas = document.createElement('canvas');
    sliceCanvas.width = canvas.width;
    const sliceCtx = sliceCanvas.getContext('2d');
    if (!sliceCtx) {
      throw new Error('Falha ao preparar páginas do Balcão.');
    }

    const sourceCtx = canvas.getContext('2d', { willReadFrequently: true });
    const xScanStart = Math.max(0, Math.floor(canvas.width * 0.04));
    const xScanEnd = Math.min(canvas.width, Math.ceil(canvas.width * 0.96));
    const scanWidth = Math.max(1, xScanEnd - xScanStart);

    let yOffset = 0;
    let pageIndex = 0;
    while (yOffset < canvas.height) {
      const idealEnd = Math.min(canvas.height, yOffset + sliceHeightPx);
      let nextY = idealEnd;
      if (idealEnd < canvas.height && sourceCtx) {
        const minBreakY = yOffset + Math.floor((idealEnd - yOffset) * 0.55);
        const bandHeight = idealEnd - minBreakY + 1;
        const bandData = sourceCtx.getImageData(xScanStart, minBreakY, scanWidth, bandHeight).data;
        const rowStride = scanWidth * 4;
        nextY = findCleanPortraitBreakY(
          yOffset,
          idealEnd,
          canvas.height,
          (y) => {
            const localRow = y - minBreakY;
            if (localRow < 0 || localRow >= bandHeight) return false;
            const rowStart = localRow * rowStride;
            const rowEnd = rowStart + rowStride;
            for (let i = rowStart; i < rowEnd; i += 8) {
              const r = bandData[i];
              const g = bandData[i + 1];
              const b = bandData[i + 2];
              const min = Math.min(r, g, b);
              const isCleanPixel =
                min >= 245 || (r >= 198 && r <= g && g <= b && b - r <= 26);
              if (!isCleanPixel) return false;
            }
            return true;
          },
          avoidRanges
        );
      }

      const currentSliceH = Math.max(1, nextY - yOffset);
      sliceCanvas.height = currentSliceH;
      sliceCtx.fillStyle = '#ffffff';
      sliceCtx.fillRect(0, 0, sliceCanvas.width, currentSliceH);
      sliceCtx.drawImage(
        canvas,
        0,
        yOffset,
        canvas.width,
        currentSliceH,
        0,
        0,
        canvas.width,
        currentSliceH
      );

      if (pageIndex > 0) pdf.addPage('a4', 'landscape');
      const drawH = (currentSliceH / canvas.width) * printableW;
      const dataUrl = sliceCanvas.toDataURL('image/png');
      pdf.addImage(dataUrl, 'PNG', marginMm, marginMm, printableW, drawH);

      yOffset += currentSliceH;
      pageIndex += 1;
    }

    pdf.save(filename);
    return filename;
  }

  // Dedicated multi-page A4 export for explicit zero-cut sheets (Espelho Técnico, Modo Açougueiro, OS)
  if (opts.section === 'tech' || opts.section === 'list' || opts.section === 'os') {
    const docSheets = Array.from(target.querySelectorAll<HTMLElement>('.a4-doc-sheet'));
    if (docSheets.length > 0) {
      const portraitPaper = opts.portraitPaper || 'a4';
      const spec = getPortraitPageSpec(portraitPaper);
      const pdfFormat: 'a4' | [number, number] =
        portraitPaper === 'a4' ? 'a4' : [spec.widthMm, spec.heightMm];
      const portraitFilename =
        portraitPaper === 'a4'
          ? filename
          : filename.replace(/\.pdf$/i, `_${portraitPaper}.pdf`);
      const pdf = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: pdfFormat,
      });
      const padMm = 4;
      const printableW = spec.widthMm - padMm * 2;
      const printableH = spec.heightMm - padMm * 2;

      target.classList.add('is-pdf-exporting');
      try {
        for (let i = 0; i < docSheets.length; i += 1) {
          if (i > 0) pdf.addPage(pdfFormat, 'portrait');
          const sheetEl = docSheets[i];
          const canvas = await domToCanvas(sheetEl, {
            width: 794,
            scale: 2.0,
            backgroundColor: '#ffffff',
            filter: shouldIncludeNode,
            style: {
              width: '794px',
              maxWidth: '794px',
              minWidth: '794px',
              margin: '0',
              boxShadow: 'none',
            },
          });
          const ratio = Math.min(printableW / canvas.width, printableH / canvas.height);
          const drawW = canvas.width * ratio;
          const drawH = canvas.height * ratio;
          const x = (spec.widthMm - drawW) / 2;
          const y = padMm;
          const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
          pdf.addImage(dataUrl, 'JPEG', x, y, drawW, drawH);
        }
      } finally {
        target.classList.remove('is-pdf-exporting');
      }
      pdf.save(portraitFilename);
      return portraitFilename;
    }
  }

  // Portrait documents (Catalog, Door Labels header mode, Book, Completed)
  const portraitPaper = opts.portraitPaper || 'a4';
  const spec = getPortraitPageSpec(portraitPaper);
  const portraitFilename =
    portraitPaper === 'a4'
      ? filename
      : filename.replace(/\.pdf$/i, `_${portraitPaper}.pdf`);
  const useLosslessPng =
    opts.section === 'os' ||
    opts.section === 'list' ||
    opts.section === 'tech' ||
    opts.section === 'cat' ||
    opts.section === 'labels';
  let canvas: HTMLCanvasElement;
  let avoidRanges: AvoidBreakRange[] = [];
  const sliceRatio = (spec.heightMm - spec.marginMm * 2) / (spec.widthMm - spec.marginMm * 2);

  target.classList.add('is-pdf-exporting');
  try {
    canvas = await domToCanvas(target, {
      width: 794,
      scale: useLosslessPng ? 2.2 : 2,
      backgroundColor: '#ffffff',
      filter: shouldIncludeNode,
      style: {
        width: '794px',
        maxWidth: '794px',
        minWidth: '794px',
        boxShadow: 'none',
      },
    });
    const estSliceH = Math.max(1, Math.floor(canvas.width * sliceRatio));
    avoidRanges = collectPortraitAvoidRanges(target, canvas.height, estSliceH);
  } finally {
    target.classList.remove('is-pdf-exporting');
  }

  const pdfFormat: 'a4' | [number, number] =
    portraitPaper === 'a4' ? 'a4' : [spec.widthMm, spec.heightMm];

  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: pdfFormat,
  });

  const printableW = spec.widthMm - spec.marginMm * 2;
  const printableH = spec.heightMm - spec.marginMm * 2;
  const sliceHeightPx = Math.max(1, Math.floor(canvas.width * (printableH / printableW)));

  const sliceCanvas = document.createElement('canvas');
  sliceCanvas.width = canvas.width;
  const sliceCtx = sliceCanvas.getContext('2d');
  if (!sliceCtx) {
    throw new Error('Falha ao preparar páginas do documento.');
  }

  const sourceCtx = canvas.getContext('2d', { willReadFrequently: true });
  const xScanStart = Math.max(0, Math.floor(canvas.width * 0.04));
  const xScanEnd = Math.min(canvas.width, Math.ceil(canvas.width * 0.96));
  const scanWidth = Math.max(1, xScanEnd - xScanStart);

  let yOffset = 0;
  let pageIndex = 0;
  while (yOffset < canvas.height) {
    const idealEnd = Math.min(canvas.height, yOffset + sliceHeightPx);
    let nextY = idealEnd;
    if (idealEnd < canvas.height && sourceCtx) {
      const minBreakY = yOffset + Math.floor((idealEnd - yOffset) * 0.55);
      const bandHeight = idealEnd - minBreakY + 1;
      const bandData = sourceCtx.getImageData(xScanStart, minBreakY, scanWidth, bandHeight).data;
      const rowStride = scanWidth * 4;
      nextY = findCleanPortraitBreakY(
        yOffset,
        idealEnd,
        canvas.height,
        (y) => {
          const localRow = y - minBreakY;
          if (localRow < 0 || localRow >= bandHeight) return false;
          const rowStart = localRow * rowStride;
          const rowEnd = rowStart + rowStride;
          for (let i = rowStart; i < rowEnd; i += 8) {
            const r = bandData[i];
            const g = bandData[i + 1];
            const b = bandData[i + 2];
            const min = Math.min(r, g, b);
            const isCleanPixel =
              min >= 245 || (r >= 198 && r <= g && g <= b && b - r <= 26);
            if (!isCleanPixel) {
              return false;
            }
          }
          return true;
        },
        avoidRanges
      );
    }
    const currentSliceH = Math.max(1, nextY - yOffset);
    sliceCanvas.height = currentSliceH;
    sliceCtx.fillStyle = '#ffffff';
    sliceCtx.fillRect(0, 0, sliceCanvas.width, currentSliceH);
    sliceCtx.drawImage(
      canvas,
      0,
      yOffset,
      canvas.width,
      currentSliceH,
      0,
      0,
      canvas.width,
      currentSliceH
    );

    if (pageIndex > 0) {
      pdf.addPage(pdfFormat, 'portrait');
    }
    const drawH = (currentSliceH / canvas.width) * printableW;
    if (useLosslessPng) {
      const dataUrl = sliceCanvas.toDataURL('image/png');
      pdf.addImage(dataUrl, 'PNG', spec.marginMm, spec.marginMm, printableW, drawH);
    } else {
      const dataUrl = sliceCanvas.toDataURL('image/jpeg', 0.95);
      pdf.addImage(dataUrl, 'JPEG', spec.marginMm, spec.marginMm, printableW, drawH);
    }

    yOffset += currentSliceH;
    pageIndex += 1;
  }

  pdf.save(portraitFilename);
  return portraitFilename;
}

export function triggerNativePrintWithFallback(onBlockedFallback: () => void): void {
  let beforePrintFired = false;
  const onBeforePrint = () => {
    beforePrintFired = true;
  };
  window.addEventListener('beforeprint', onBeforePrint);
  try {
    window.print();
  } catch {
    window.removeEventListener('beforeprint', onBeforePrint);
    onBlockedFallback();
    return;
  }
  window.removeEventListener('beforeprint', onBeforePrint);
  if (!beforePrintFired) {
    onBlockedFallback();
  }
}
