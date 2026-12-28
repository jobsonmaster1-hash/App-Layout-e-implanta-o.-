import test from 'node:test';
import assert from 'node:assert/strict';
import { BASE_CATALOG, createDefaultStoreState } from '../data/adonaiData';
import {
  computeBoardOccupancy,
  computeStudioSummary,
  isCellOccupied,
  isMissingOrPendingCode,
} from './summaryMetrics';

test('isMissingOrPendingCode flags empty, placeholder, and asterisk codes', () => {
  assert.equal(isMissingOrPendingCode(''), true);
  assert.equal(isMissingOrPendingCode('---'), true);
  assert.equal(isMissingOrPendingCode('CRIAR*'), true);
  assert.equal(isMissingOrPendingCode('EAN*'), true);
  assert.equal(isMissingOrPendingCode('3212*'), true);
  assert.equal(isMissingOrPendingCode('EAN'), true);
  assert.equal(isMissingOrPendingCode('5123'), false);
  assert.equal(isMissingOrPendingCode('572201'), false);
});

test('isCellOccupied distinguishes filled cuts from empty slots', () => {
  assert.equal(isCellOccupied(['Bife Mignon', '5123', 'B-3']), true);
  assert.equal(isCellOccupied(['Vazio', '---', 'B-3']), false);
  assert.equal(isCellOccupied(['---', '---', 'B-3']), false);
  assert.equal(isCellOccupied(['', '---', 'B-3']), false);
  assert.equal(isCellOccupied(undefined), false);
});

test('computeBoardOccupancy updates live when cells are cleared or shelves added', () => {
  const store = createDefaultStoreState('cachamorra');
  const pbInitial = computeBoardOccupancy(store.boards.pb);
  assert.equal(pbInitial.total, 120);
  assert.equal(pbInitial.occupied, 120);
  assert.equal(pbInitial.percent, 100);
  assert.equal(pbInitial.uncodedPositions, 3);
  assert.equal(pbInitial.byShelf.length, 6);

  // Clear one cell and add an empty shelf
  store.boards.pb.cells[0][0] = ['Vazio', '---', 'B-3'];
  store.boards.pb.rows.push({ n: 'PRAT. 7', s: 'EXTRA' });
  store.boards.pb.cells.push(store.boards.pb.cols.map(() => ['Vazio', '---', 'B-3']));

  const pbUpdated = computeBoardOccupancy(store.boards.pb);
  assert.equal(pbUpdated.total, 140);
  assert.equal(pbUpdated.occupied, 119);
  assert.equal(pbUpdated.empty, 21);
  assert.equal(pbUpdated.percent, 85);
});

test('computeStudioSummary aggregates catalog totals, uncoded items, and all-board occupancy', () => {
  const store = createDefaultStoreState('cachamorra');
  const summary = computeStudioSummary(BASE_CATALOG, store.boards, 'pb');

  assert.equal(summary.totalCatalogItems, BASE_CATALOG.length);
  assert.equal(summary.uncodedCatalogCount, 5);
  assert.equal(summary.activeBoard.occupied, 120);
  assert.equal(summary.allBoards.total, 420);
  assert.equal(summary.allBoards.occupied, 420);
  assert.equal(summary.allBoards.percent, 100);
  assert.equal(summary.allBoards.uncodedPositions, 54);

  // Add an uncoded product to catalog and check real-time update
  const updatedCatalog = [{ c: '---', n: 'Corte Novo Sem Código', t: 'B-3', p: 'Bovinos' }, ...BASE_CATALOG];
  const updated = computeStudioSummary(updatedCatalog, store.boards, 'pb');
  assert.equal(updated.totalCatalogItems, BASE_CATALOG.length + 1);
  assert.equal(updated.uncodedCatalogCount, 6);
});
