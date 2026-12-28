import { EpsonPaperKey, FormatConfig, FormatKey, MosaicSheetsCount, SectionKey } from '../types';

export interface PageSpec {
  orientation: 'portrait' | 'landscape';
  widthMm: number;
  heightMm: number;
  marginMm: number;
  pageCss: string;
}

export interface MosaicGeometry {
  gridSize: number;
  totalPages: number;
  tileWidthMm: number;
  tileHeightMm: number;
  scale: number;
}

export type MosaicOrientationMode = 'auto' | 'landscape' | 'portrait';

export interface EpsonPaperSpec {
  key: EpsonPaperKey;
  shortLabel: string;
  label: string;
  widthMm: number;
  heightMm: number;
  marginMm: number;
}

export const EPSON_PAPER_SPECS: Record<EpsonPaperKey, EpsonPaperSpec> = {
  a5: {
    key: 'a5',
    shortLabel: 'A5',
    label: 'A5 (210 × 148 mm)',
    widthMm: 210,
    heightMm: 148,
    marginMm: 4,
  },
  b5: {
    key: 'b5',
    shortLabel: 'B5 (JIS)',
    label: 'B5 JIS (257 × 182 mm)',
    widthMm: 257,
    heightMm: 182,
    marginMm: 4,
  },
  a4: {
    key: 'a4',
    shortLabel: 'A4',
    label: 'A4 (297 × 210 mm)',
    widthMm: 297,
    heightMm: 210,
    marginMm: 4,
  },
  b4: {
    key: 'b4',
    shortLabel: 'B4 (JIS)',
    label: 'B4 JIS (364 × 257 mm)',
    widthMm: 364,
    heightMm: 257,
    marginMm: 5,
  },
  tabloid: {
    key: 'tabloid',
    shortLabel: '11×17"',
    label: '11×17" Duplo Carta (431,8 × 279,4 mm)',
    widthMm: 431.8,
    heightMm: 279.4,
    marginMm: 5,
  },
  a3: {
    key: 'a3',
    shortLabel: 'A3',
    label: 'A3 (420 × 297 mm)',
    widthMm: 420,
    heightMm: 297,
    marginMm: 5,
  },
};

export interface MosaicLayout {
  paperKey: EpsonPaperKey;
  paperLabel: string;
  pageWidthMm: number;
  pageHeightMm: number;
  marginMm: number;
  sheets: MosaicSheetsCount;
  cols: number;
  rows: number;
  totalPages: number;
  tileOrientation: 'landscape' | 'portrait';
  tileWidthMm: number;
  tileHeightMm: number;
  totalWidthMm: number;
  totalHeightMm: number;
  approxCmWidth: number;
  approxCmHeight: number;
  label: string;
}

const PORTRAIT_SECTIONS: ReadonlySet<SectionKey> = new Set([
  'islands',
  'counter',
  'os',
  'cat',
  'list',
  'tech',
  'labels',
  'book',
  'completed',
]);

export function isPortraitSection(section: SectionKey): boolean {
  return PORTRAIT_SECTIONS.has(section);
}

export function normalizeMosaicSheets(sheets: number): MosaicSheetsCount {
  if (sheets === 1 || sheets === 2 || sheets === 4 || sheets === 6 || sheets === 9 || sheets === 16) {
    return sheets;
  }
  if (sheets === 3) return 9; // legacy gridSize=3 mapping if ever passed
  return 4;
}

export function buildPaperPageCss(
  paperKey: EpsonPaperKey,
  orientation: 'landscape' | 'portrait',
  marginMm?: number
): string {
  const spec = EPSON_PAPER_SPECS[paperKey] || EPSON_PAPER_SPECS.a4;
  const m = marginMm ?? spec.marginMm;
  if (paperKey === 'a4') {
    return `@page{size:A4 ${orientation};margin:${m}mm;}`;
  }
  if (paperKey === 'a3') {
    return `@page{size:A3 ${orientation};margin:${m}mm;}`;
  }
  if (paperKey === 'tabloid') {
    const w = orientation === 'landscape' ? '17in' : '11in';
    const h = orientation === 'landscape' ? '11in' : '17in';
    return `@page{size:${w} ${h};margin:${m}mm;}`;
  }
  const w = orientation === 'landscape' ? spec.widthMm : spec.heightMm;
  const h = orientation === 'landscape' ? spec.heightMm : spec.widthMm;
  return `@page{size:${w}mm ${h}mm;margin:${m}mm;}`;
}

export function getMosaicLayout(
  sheetsInput: number,
  orientationMode: MosaicOrientationMode = 'auto',
  paperKey: EpsonPaperKey = 'a4'
): MosaicLayout {
  const paper = EPSON_PAPER_SPECS[paperKey] || EPSON_PAPER_SPECS.a4;
  const sheets = normalizeMosaicSheets(sheetsInput);
  let cols = 2;
  let rows = 2;
  let tileOrientation: 'landscape' | 'portrait' = 'landscape';

  if (sheets === 1) {
    cols = 1;
    rows = 1;
    tileOrientation = orientationMode === 'portrait' ? 'portrait' : 'landscape';
  } else if (sheets === 2) {
    cols = 2;
    rows = 1;
    tileOrientation = orientationMode === 'landscape' ? 'landscape' : 'portrait';
  } else if (sheets === 4) {
    cols = 2;
    rows = 2;
    tileOrientation = orientationMode === 'portrait' ? 'portrait' : 'landscape';
  } else if (sheets === 6) {
    cols = 3;
    rows = 2;
    tileOrientation = orientationMode === 'landscape' ? 'landscape' : 'portrait';
  } else if (sheets === 9) {
    cols = 3;
    rows = 3;
    tileOrientation = orientationMode === 'portrait' ? 'portrait' : 'landscape';
  } else {
    cols = 4;
    rows = 4;
    tileOrientation = orientationMode === 'portrait' ? 'portrait' : 'landscape';
  }

  const baseLong = paper.key === 'a4' ? 278.96 : Number((paper.widthMm - paper.marginMm * 2 - 2).toFixed(2));
  const baseShort = paper.key === 'a4' ? 197.25 : Number((paper.heightMm - paper.marginMm * 2 - 2).toFixed(2));
  const pageWidthMm = tileOrientation === 'landscape' ? paper.widthMm : paper.heightMm;
  const pageHeightMm = tileOrientation === 'landscape' ? paper.heightMm : paper.widthMm;
  const tileWidthMm = tileOrientation === 'landscape' ? baseLong : baseShort;
  const tileHeightMm = tileOrientation === 'landscape' ? baseShort : baseLong;
  const totalWidthMm = Number((cols * tileWidthMm).toFixed(2));
  const totalHeightMm = Number((rows * tileHeightMm).toFixed(2));
  const approxCmWidth = Math.round(totalWidthMm / 10);
  const approxCmHeight = Math.round(totalHeightMm / 10);

  return {
    paperKey: paper.key,
    paperLabel: paper.shortLabel,
    pageWidthMm,
    pageHeightMm,
    marginMm: paper.marginMm,
    sheets,
    cols,
    rows,
    totalPages: cols * rows,
    tileOrientation,
    tileWidthMm,
    tileHeightMm,
    totalWidthMm,
    totalHeightMm,
    approxCmWidth,
    approxCmHeight,
    label: `${sheets} ${sheets === 1 ? 'folha' : 'folhas'} ${paper.shortLabel} (${cols}×${rows} ${
      tileOrientation === 'portrait' ? 'Retrato' : 'Paisagem'
    } • ~${approxCmWidth}×${approxCmHeight} cm)`,
  };
}

export function getPortraitPageSpec(paperKey: EpsonPaperKey = 'a4'): PageSpec {
  const spec = EPSON_PAPER_SPECS[paperKey] || EPSON_PAPER_SPECS.a4;
  const marginMm = paperKey === 'a5' || paperKey === 'b5' ? 6 : 8;
  return {
    orientation: 'portrait',
    widthMm: spec.heightMm,
    heightMm: spec.widthMm,
    marginMm,
    pageCss: buildPaperPageCss(spec.key, 'portrait', marginMm),
  };
}

export function getPageSpec(
  section: SectionKey,
  format: FormatKey,
  mosaicSheets: number = 4,
  orientationMode: MosaicOrientationMode = 'auto',
  mosaicPaper: EpsonPaperKey = 'a4',
  portraitPaper: EpsonPaperKey = 'a4'
): PageSpec {
  if (section === 'labels') {
    return {
      orientation: 'portrait',
      widthMm: 210,
      heightMm: 297,
      marginMm: 6,
      pageCss: '@page{size:A4 portrait;margin:6mm;}',
    };
  }

  if (section === 'islands' || section === 'counter') {
    return {
      orientation: 'landscape',
      widthMm: 297,
      heightMm: 210,
      marginMm: 6,
      pageCss: '@page{size:A4 landscape;margin:6mm;}',
    };
  }

  if (isPortraitSection(section)) {
    return getPortraitPageSpec(portraitPaper);
  }

  if (format === 'master') {
    const layout = getMosaicLayout(mosaicSheets, orientationMode, mosaicPaper);
    return {
      orientation: layout.tileOrientation,
      widthMm: layout.pageWidthMm,
      heightMm: layout.pageHeightMm,
      marginMm: layout.marginMm,
      pageCss: buildPaperPageCss(layout.paperKey, layout.tileOrientation, layout.marginMm),
    };
  }

  switch (format) {
    case 'a5':
      return {
        orientation: 'landscape',
        widthMm: 210,
        heightMm: 148,
        marginMm: 4,
        pageCss: '@page{size:210mm 148mm;margin:4mm;}',
      };
    case 'b5':
      return {
        orientation: 'landscape',
        widthMm: 257,
        heightMm: 182,
        marginMm: 4,
        pageCss: '@page{size:257mm 182mm;margin:4mm;}',
      };
    case 'b4':
      return {
        orientation: 'landscape',
        widthMm: 364,
        heightMm: 257,
        marginMm: 5,
        pageCss: '@page{size:364mm 257mm;margin:5mm;}',
      };
    case 'tabloid':
      return {
        orientation: 'landscape',
        widthMm: 431.8,
        heightMm: 279.4,
        marginMm: 5,
        pageCss: '@page{size:17in 11in;margin:5mm;}',
      };
    case 'a3':
      return {
        orientation: 'landscape',
        widthMm: 420,
        heightMm: 297,
        marginMm: 5,
        pageCss: '@page{size:A3 landscape;margin:5mm;}',
      };
    case 'a2':
      return {
        orientation: 'landscape',
        widthMm: 594,
        heightMm: 420,
        marginMm: 6,
        pageCss: '@page{size:594mm 420mm;margin:6mm;}',
      };
    case 'a1':
      return {
        orientation: 'landscape',
        widthMm: 841,
        heightMm: 594,
        marginMm: 8,
        pageCss: '@page{size:841mm 594mm;margin:8mm;}',
      };
    case '16x9':
      return {
        orientation: 'landscape',
        widthMm: 423,
        heightMm: 238,
        marginMm: 0,
        pageCss: '@page{size:423mm 238mm;margin:0;}',
      };
    case 'a4':
    default:
      return {
        orientation: 'landscape',
        widthMm: 297,
        heightMm: 210,
        marginMm: 4,
        pageCss: '@page{size:A4 landscape;margin:4mm;}',
      };
  }
}

export function getMosaicGeometry(gridSize: number): MosaicGeometry {
  const safeGrid = Math.max(2, Math.min(4, Math.round(gridSize) || 2));
  return {
    gridSize: safeGrid,
    totalPages: safeGrid * safeGrid,
    tileWidthMm: 278.96,
    tileHeightMm: 197.25,
    scale: Number((0.71 * safeGrid).toFixed(4)),
  };
}

export function getPrintCssVars(cfg: FormatConfig): Record<string, string> {
  return {
    '--print-box-w': cfg.boxW,
    '--print-box-h': cfg.boxH,
    '--print-zoom': String(cfg.pZoom),
  };
}

export function buildPdfFilename(storeId: string, section: SectionKey, format: FormatKey): string {
  const cleanStore = (storeId || 'loja').replace(/[^a-z0-9_-]+/gi, '_').toLowerCase();
  if (isPortraitSection(section)) {
    return `adonai_${cleanStore}_${section}.pdf`;
  }
  return `adonai_${cleanStore}_${section}_${format}.pdf`;
}

export interface AvoidBreakRange {
  startY: number;
  endY: number;
}

function findBlockingAvoidRange(
  y: number,
  avoidRanges: AvoidBreakRange[]
): AvoidBreakRange | undefined {
  return avoidRanges.find((r) => y > r.startY && y < r.endY);
}

export function findCleanPortraitBreakY(
  yOffset: number,
  idealEnd: number,
  totalHeight: number,
  isCleanRow: (y: number) => boolean,
  avoidRanges: AvoidBreakRange[] = []
): number {
  if (idealEnd >= totalHeight) {
    return totalHeight;
  }
  const minBreakY = yOffset + Math.floor((idealEnd - yOffset) * 0.55);
  let bandEnd = -1;
  let bandStart = -1;

  for (let y = idealEnd; y >= minBreakY; y -= 1) {
    const allowedClean = isCleanRow(y) && !findBlockingAvoidRange(y, avoidRanges);
    if (allowedClean) {
      if (bandEnd === -1) {
        bandEnd = y;
      }
      bandStart = y;
    } else if (bandEnd !== -1) {
      // Found the nearest contiguous clean gap above or at idealEnd; return its midpoint.
      const mid = Math.floor((bandStart + bandEnd) / 2);
      if (mid > yOffset) {
        return mid;
      }
      bandEnd = -1;
      bandStart = -1;
    }
  }

  if (bandEnd !== -1) {
    const mid = Math.floor((bandStart + bandEnd) / 2);
    if (mid > yOffset) {
      return mid;
    }
  }

  const blocking = findBlockingAvoidRange(idealEnd, avoidRanges);
  if (blocking && blocking.startY > yOffset + Math.floor((idealEnd - yOffset) * 0.25)) {
    return Math.max(yOffset + 1, Math.floor(blocking.startY));
  }

  return idealEnd;
}

