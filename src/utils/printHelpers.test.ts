import test from 'node:test';
import assert from 'node:assert/strict';
import { FORMATS } from '../data/adonaiData';
import {
  buildPaperPageCss,
  buildPdfFilename,
  findCleanPortraitBreakY,
  getMosaicGeometry,
  getMosaicLayout,
  getPageSpec,
  getPortraitPageSpec,
  getPrintCssVars,
  isPortraitSection,
} from './printHelpers';

test('isPortraitSection identifies document views vs planogram boards', () => {
  assert.equal(isPortraitSection('os'), true);
  assert.equal(isPortraitSection('cat'), true);
  assert.equal(isPortraitSection('list'), true);
  assert.equal(isPortraitSection('tech'), true);
  assert.equal(isPortraitSection('labels'), true);
  assert.equal(isPortraitSection('book'), true);
  assert.equal(isPortraitSection('completed'), true);
  assert.equal(isPortraitSection('pa'), false);
  assert.equal(isPortraitSection('pb'), false);
  assert.equal(isPortraitSection('bov'), false);
  assert.equal(isPortraitSection('sui'), false);
  assert.equal(isPortraitSection('ave'), false);
});

test('getPageSpec returns portrait A4 for document sections and matching landscape specs for boards including Epson L15160 sizes', () => {
  const osSpec = getPageSpec('os', 'a3');
  assert.equal(osSpec.orientation, 'portrait');
  assert.equal(osSpec.widthMm, 210);
  assert.equal(osSpec.heightMm, 297);
  assert.equal(osSpec.pageCss, '@page{size:A4 portrait;margin:8mm;}');

  const labelsSpec = getPageSpec('labels', 'a4');
  assert.equal(labelsSpec.orientation, 'portrait');
  assert.equal(labelsSpec.widthMm, 210);
  assert.equal(labelsSpec.heightMm, 297);
  assert.equal(labelsSpec.marginMm, 6);
  assert.equal(labelsSpec.pageCss, '@page{size:A4 portrait;margin:6mm;}');

  const a5Board = getPageSpec('pb', 'a5');
  assert.equal(a5Board.widthMm, 210);
  assert.equal(a5Board.heightMm, 148);
  assert.equal(a5Board.pageCss, '@page{size:210mm 148mm;margin:4mm;}');

  const b5Board = getPageSpec('pb', 'b5');
  assert.equal(b5Board.widthMm, 257);
  assert.equal(b5Board.heightMm, 182);
  assert.equal(b5Board.pageCss, '@page{size:257mm 182mm;margin:4mm;}');

  const a4Board = getPageSpec('pb', 'a4');
  assert.equal(a4Board.orientation, 'landscape');
  assert.equal(a4Board.widthMm, 297);
  assert.equal(a4Board.heightMm, 210);

  const b4Board = getPageSpec('pb', 'b4');
  assert.equal(b4Board.widthMm, 364);
  assert.equal(b4Board.heightMm, 257);
  assert.equal(b4Board.pageCss, '@page{size:364mm 257mm;margin:5mm;}');

  const tabloidBoard = getPageSpec('pb', 'tabloid');
  assert.equal(tabloidBoard.widthMm, 431.8);
  assert.equal(tabloidBoard.heightMm, 279.4);
  assert.equal(tabloidBoard.pageCss, '@page{size:17in 11in;margin:5mm;}');

  const a3Board = getPageSpec('pb', 'a3');
  assert.equal(a3Board.orientation, 'landscape');
  assert.equal(a3Board.widthMm, 420);
  assert.equal(a3Board.heightMm, 297);

  const widescreen = getPageSpec('pa', '16x9');
  assert.equal(widescreen.widthMm, 423);
  assert.equal(widescreen.heightMm, 238);
  assert.equal(widescreen.marginMm, 0);

  const mosaic2 = getPageSpec('bov', 'master', 2);
  assert.equal(mosaic2.orientation, 'portrait');

  const mosaic6 = getPageSpec('bov', 'master', 6);
  assert.equal(mosaic6.orientation, 'portrait');

  const mosaic4B4 = getPageSpec('bov', 'master', 4, 'auto', 'b4');
  assert.equal(mosaic4B4.orientation, 'landscape');
  assert.equal(mosaic4B4.widthMm, 364);
  assert.equal(mosaic4B4.heightMm, 257);
});

test('buildPaperPageCss outputs valid @page declarations across Epson L15160 papers', () => {
  assert.equal(buildPaperPageCss('a5', 'portrait'), '@page{size:148mm 210mm;margin:4mm;}');
  assert.equal(buildPaperPageCss('b5', 'landscape'), '@page{size:257mm 182mm;margin:4mm;}');
  assert.equal(buildPaperPageCss('a4', 'landscape'), '@page{size:A4 landscape;margin:4mm;}');
  assert.equal(buildPaperPageCss('b4', 'portrait'), '@page{size:257mm 364mm;margin:5mm;}');
  assert.equal(buildPaperPageCss('tabloid', 'portrait'), '@page{size:11in 17in;margin:5mm;}');
  assert.equal(buildPaperPageCss('a3', 'landscape'), '@page{size:A3 landscape;margin:5mm;}');
});

test('getMosaicGeometry computes tile dimensions and total pages for 2x2, 3x3, and 4x4', () => {
  const g2 = getMosaicGeometry(2);
  assert.equal(g2.totalPages, 4);
  assert.equal(g2.scale, 1.42);

  const g3 = getMosaicGeometry(3);
  assert.equal(g3.totalPages, 9);
  assert.equal(g3.scale, 2.13);

  const g4 = getMosaicGeometry(4);
  assert.equal(g4.totalPages, 16);
  assert.equal(g4.scale, 2.84);
});

test('getMosaicLayout computes 1, 2, 4, 6, 9, and 16 sheet layouts across A4 and Epson L15160 papers', () => {
  const m1 = getMosaicLayout(1);
  assert.equal(m1.cols, 1);
  assert.equal(m1.rows, 1);
  assert.equal(m1.totalPages, 1);
  assert.equal(m1.tileOrientation, 'landscape');

  const m2 = getMosaicLayout(2);
  assert.equal(m2.cols, 2);
  assert.equal(m2.rows, 1);
  assert.equal(m2.totalPages, 2);
  assert.equal(m2.tileOrientation, 'portrait');

  const m4 = getMosaicLayout(4);
  assert.equal(m4.cols, 2);
  assert.equal(m4.rows, 2);
  assert.equal(m4.totalPages, 4);
  assert.equal(m4.tileOrientation, 'landscape');

  const m4A3 = getMosaicLayout(4, 'auto', 'a3');
  assert.equal(m4A3.paperKey, 'a3');
  assert.equal(m4A3.pageWidthMm, 420);
  assert.equal(m4A3.pageHeightMm, 297);
  assert.equal(m4A3.paperLabel, 'A3');

  const m2B4 = getMosaicLayout(2, 'auto', 'b4');
  assert.equal(m2B4.paperKey, 'b4');
  assert.equal(m2B4.tileOrientation, 'portrait');
  assert.equal(m2B4.pageWidthMm, 257);
  assert.equal(m2B4.pageHeightMm, 364);

  const m6Auto = getMosaicLayout(6);
  assert.equal(m6Auto.cols, 3);
  assert.equal(m6Auto.rows, 2);
  assert.equal(m6Auto.totalPages, 6);
  assert.equal(m6Auto.tileOrientation, 'portrait');

  const m6Landscape = getMosaicLayout(6, 'landscape', 'tabloid');
  assert.equal(m6Landscape.cols, 3);
  assert.equal(m6Landscape.rows, 2);
  assert.equal(m6Landscape.totalPages, 6);
  assert.equal(m6Landscape.tileOrientation, 'landscape');
  assert.equal(m6Landscape.pageWidthMm, 431.8);

  const m9 = getMosaicLayout(9);
  assert.equal(m9.totalPages, 9);

  const m16 = getMosaicLayout(16);
  assert.equal(m16.totalPages, 16);
});

test('getPrintCssVars maps FormatConfig into synchronous @media print CSS variables', () => {
  const vars = getPrintCssVars(FORMATS.a4);
  assert.equal(vars['--print-box-w'], '288mm');
  assert.equal(vars['--print-box-h'], '200mm');
  assert.equal(vars['--print-zoom'], '0.71');
});

test('buildPdfFilename produces clean lowercase filenames', () => {
  assert.equal(buildPdfFilename('cachamorra', 'pb', 'a3'), 'adonai_cachamorra_pb_a3.pdf');
  assert.equal(buildPdfFilename('cachamorra', 'labels', 'a4'), 'adonai_cachamorra_labels.pdf');
});

test('findCleanPortraitBreakY snaps to midpoint of clean gap above a sliced row', () => {
  // Clean gap spans y = 960..970, while idealEnd = 1000 cuts through a row at 971..1020
  const breakY = findCleanPortraitBreakY(0, 1000, 2000, (y) => y >= 960 && y <= 970);
  assert.equal(breakY, 965);

  // If already at end of document, return totalHeight
  assert.equal(findCleanPortraitBreakY(1200, 2200, 2000, () => false), 2000);

  // If no clean gap exists in search window, falls back to idealEnd
  assert.equal(findCleanPortraitBreakY(0, 1000, 2000, () => false), 1000);
});

test('findCleanPortraitBreakY skips padding gaps inside unbreakable header+thead+row1 ranges', () => {
  // Clean gap at 880..892 is between Stage 3 and Stage 4.
  // Gap at 985..992 is white cell padding between Stage 4 thead (950..985) and row 1 (986..1030).
  const avoidRanges = [{ startY: 893, endY: 1030 }];
  const breakY = findCleanPortraitBreakY(
    0,
    1000,
    2000,
    (y) => (y >= 880 && y <= 892) || (y >= 985 && y <= 992),
    avoidRanges
  );
  assert.equal(breakY, 886);
});

test('getPortraitPageSpec supports A4 and Epson L15160 portrait document sizes', () => {
  const a5 = getPortraitPageSpec('a5');
  assert.equal(a5.orientation, 'portrait');
  assert.equal(a5.widthMm, 148);
  assert.equal(a5.heightMm, 210);
  assert.equal(a5.pageCss, '@page{size:148mm 210mm;margin:6mm;}');

  const b5 = getPortraitPageSpec('b5');
  assert.equal(b5.widthMm, 182);
  assert.equal(b5.heightMm, 257);
  assert.equal(b5.marginMm, 6);

  const a4 = getPortraitPageSpec('a4');
  assert.equal(a4.widthMm, 210);
  assert.equal(a4.heightMm, 297);
  assert.equal(a4.pageCss, '@page{size:A4 portrait;margin:8mm;}');

  const b4 = getPortraitPageSpec('b4');
  assert.equal(b4.widthMm, 257);
  assert.equal(b4.heightMm, 364);
  assert.equal(b4.marginMm, 8);

  const tabloid = getPortraitPageSpec('tabloid');
  assert.equal(tabloid.widthMm, 279.4);
  assert.equal(tabloid.heightMm, 431.8);

  const a3 = getPortraitPageSpec('a3');
  assert.equal(a3.widthMm, 297);
  assert.equal(a3.heightMm, 420);
  assert.equal(a3.pageCss, '@page{size:A3 portrait;margin:8mm;}');
});


