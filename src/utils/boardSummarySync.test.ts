import assert from 'node:assert/strict';
import test from 'node:test';
import { createDefaultStoreState } from '../data/adonaiData';
import { BoardData } from '../types';
import { analyzeBoardPlacements, buildSyncedSummaryInfo } from './boardSummarySync';
import { buildGeneratedOSTasks } from './osAlignment';

function makeSampleBifeiraBoard(): BoardData {
  return {
    title: 'Bifeira Teste',
    badge: '6 Frentes × 5 Níveis',
    theme: 'theme-bov',
    cols: [
      { l: 'Pão', s: 'F1', c: '#0e223d', cm: 15 },
      { l: 'Pão', s: 'F2', c: '#0e223d', cm: 15 },
      { l: 'Kit', s: 'F3', c: '#0e223d', cm: 15 },
      { l: 'Contra', s: 'F4', c: '#0e223d', cm: 15 },
      { l: 'Kit', s: 'F5', c: '#0e223d', cm: 15 },
      { l: 'Kit', s: 'F6', c: '#0e223d', cm: 15 },
    ],
    rows: [
      { n: 'PRAT. 1', s: 'TOPO' },
      { n: 'PRAT. 2', s: 'ALT. 2' },
      { n: 'PRAT. 3', s: 'CINT.' },
      { n: 'PRAT. 4', s: 'MÉD.' },
      { n: 'BASE', s: 'BASE', b: 1 },
    ],
    cells: [
      [
        ['Vazio', '---', 'B-3'],
        ['Vazio', '---', 'B-3'],
        ['KIT CHURRASCO', '3142', 'KIT'],
        ['KIT CHURRASCO', '3142', 'KIT'],
        ['KIT CHURRASCO', '3142', 'KIT'],
        ['KIT CHURRASCO', '3142', 'KIT'],
      ],
      [
        ['Vazio', '---', 'B-3'],
        ['Vazio', '---', 'B-3'],
        ['Vazio', '---', 'B-3'],
        ['BIFE DE CONTRA FILÉ', '4828', 'B-3'],
        ['Vazio', '---', 'B-3'],
        ['Vazio', '---', 'B-3'],
      ],
      [
        ['Vazio', '---', 'B-3'],
        ['Vazio', '---', 'B-3'],
        ['Vazio', '---', 'B-3'],
        ['BIFE DE CONTRA FILÉ', '4828', 'B-3'],
        ['Vazio', '---', 'B-3'],
        ['Vazio', '---', 'B-3'],
      ],
      [
        ['Vazio', '---', 'B-3'],
        ['Vazio', '---', 'B-3'],
        ['Vazio', '---', 'B-3'],
        ['BIFE DE CONTRA FILÉ', '4828', 'B-3'],
        ['Vazio', '---', 'B-3'],
        ['Vazio', '---', 'B-3'],
      ],
      [
        ['Vazio', '---', 'B-3'],
        ['Vazio', '---', 'B-3'],
        ['Vazio', '---', 'B-3'],
        ['BIFE DE CONTRA FILÉ', '4828', 'B-3'],
        ['Vazio', '---', 'B-3'],
        ['Vazio', '---', 'B-3'],
      ],
    ],
    info: [],
  };
}

test('analyzeBoardPlacements detects vertical and horizontal cut counts and totals accurately', () => {
  const board = makeSampleBifeiraBoard();
  const analysis = analyzeBoardPlacements(board);

  assert.equal(analysis.totalSlots, 30);
  assert.equal(analysis.totalOccupiedFronts, 8);
  assert.equal(analysis.uniqueCutsCount, 2);
  assert.equal(analysis.byTray['KIT'], 4);
  assert.equal(analysis.byTray['B-3'], 4);

  const kit = analysis.cuts.find((c) => c.code === '3142');
  assert.ok(kit);
  assert.equal(kit.fronts, 4);
  assert.equal(kit.orientation, 'horizontal');
  assert.equal(kit.orientationLabel, '4 frentes na horizontal');
  assert.equal(kit.orientationCompact, '4H');
  assert.equal(kit.zoneLabel, 'Col. 3–6 • Linha 1');

  const contra = analysis.cuts.find((c) => c.code === '4828');
  assert.ok(contra);
  assert.equal(contra.fronts, 4);
  assert.equal(contra.orientation, 'vertical');
  assert.equal(contra.orientationLabel, '4 frentes na vertical');
  assert.equal(contra.orientationCompact, '4V');
  assert.equal(contra.zoneLabel, 'Col. 4 • Linha 2–Base');
});

test('buildSyncedSummaryInfo and buildGeneratedOSTasks stay 100% aligned with Bifeira placements and totals', () => {
  const store = createDefaultStoreState('cachamorra');
  const board = makeSampleBifeiraBoard();
  store.boards.pb = board;
  store.boards.bov = board;

  const summaryRows = buildSyncedSummaryInfo(board);
  assert.equal(summaryRows.length, 3);
  assert.ok(summaryRows[0][1].includes('4 frentes na horizontal'));
  assert.ok(summaryRows[1][1].includes('4 frentes na vertical'));
  assert.equal(summaryRows[2][0], 'TOTAL BIFEIRA');
  assert.ok(summaryRows[2][1].includes('8/30 frentes'));
  assert.ok(summaryRows[2][3].includes('B-3:4'));
  assert.ok(summaryRows[2][3].includes('KIT:4'));

  const tasks = buildGeneratedOSTasks(store, 'pb', false);
  assert.equal(tasks.length, 2);
  assert.equal(tasks[0].fronts, 4);
  assert.ok(tasks[0].zone.includes('Horizontal'));
  assert.equal(tasks[1].fronts, 4);
  assert.ok(tasks[1].zone.includes('Vertical'));
});

test('analyzeBoardPlacements formats distributed non-rectangular cuts without misleading col×row math', () => {
  const board = makeSampleBifeiraBoard();
  // Put BIFE DE ALCATRA at Col. 1 (L1–L3) and Col. 6 (L3) = 4 fronts (NOT a 2×3 rectangle!)
  board.cells[0][0] = ['BIFE ALCATRA', '5112', 'B-3'];
  board.cells[1][0] = ['BIFE ALCATRA', '5112', 'B-3'];
  board.cells[2][0] = ['BIFE ALCATRA', '5112', 'B-3'];
  board.cells[2][5] = ['BIFE ALCATRA', '5112', 'B-3'];

  const analysis = analyzeBoardPlacements(board);
  const alcatra = analysis.cuts.find((c) => c.code === '5112');
  assert.ok(alcatra);
  assert.equal(alcatra.fronts, 4);
  assert.equal(alcatra.orientationLabel, '4 frentes distribuídas');
  assert.equal(alcatra.orientationShort, '4 frt (distribuído)');
  assert.equal(alcatra.orientationCompact, '4D');
  assert.equal(alcatra.zoneLabel, 'Col. 1: L1–L3 · Col. 6: L3');
  assert.ok(!alcatra.zoneLabel.includes('×'));
});

