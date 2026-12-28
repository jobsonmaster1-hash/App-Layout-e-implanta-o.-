import test from 'node:test';
import assert from 'node:assert/strict';
import { STORES } from '../data/adonaiData';
import { normalizeStoreState } from './storeNormalize';
import {
  buildCompletedStoreRecord,
  computeStoreReadinessMetrics,
  mergeCompletedSnapshotMedia,
  safeParseCompletedStores,
  stripHeavySnapshotMedia,
  upsertCompletedStoreRecord,
} from './completedStores';

test('computeStoreReadinessMetrics calculates store occupancy, photos, and fronts', () => {
  const state = normalizeStoreState(null, 'cachamorra');
  state.photos.pb = { ...state.photos.pb, src: 'data:image/jpeg;base64,abc' };
  state.osTasks[0].status = 'Conferido';

  const metrics = computeStoreReadinessMetrics(state);
  assert.ok(metrics.totalFronts > 50);
  assert.equal(metrics.photoCount, 1);
  assert.equal(metrics.osDoneCount, 1);
  assert.equal(metrics.occupancyPercent, 100);

  const unlinkedBovState = normalizeStoreState(
    {
      bovSyncWithPb: false,
      osSource: 'bov',
      osMeta: { gerente: 'A', pereciveis: 'B', encarregado: 'C', acougueiro: 'D' },
      osChecks: { align_g1: true, align_pereciveis: true, align_encarregado: true },
    },
    'cachamorra'
  );
  assert.equal(computeStoreReadinessMetrics(unlinkedBovState).alignedWithPb, false);
});

test('buildCompletedStoreRecord and upsertCompletedStoreRecord keep independent store layouts', () => {
  const storeA = STORES[0];
  const storeB = STORES[1];

  const stateA = normalizeStoreState(null, storeA.id);
  stateA.boards.pb.cells[0][0] = ['Corte Exclusivo Loja A', '9001', 'ATM'];
  stateA.osMeta.gerente = 'Carlos G1';

  const stateB = normalizeStoreState(null, storeB.id);
  stateB.boards.pb.cells[0][0] = ['Corte Exclusivo Loja B', '9002', 'B-3'];
  stateB.osMeta.gerente = 'Fernanda G1';

  const recA = buildCompletedStoreRecord(
    storeA,
    stateA,
    'Carlos G1',
    'Implantação Loja A concluída',
    '2026-12-15T10:00:00.000Z'
  );
  const recB = buildCompletedStoreRecord(
    storeB,
    stateB,
    'Fernanda G1',
    'Implantação Loja B concluída',
    '2026-12-15T12:00:00.000Z'
  );

  const list1 = upsertCompletedStoreRecord([], recA);
  const list2 = upsertCompletedStoreRecord(list1, recB);

  assert.equal(list2.length, 2);
  assert.equal(list2[0].storeId, storeB.id);
  assert.equal(list2[1].storeId, storeA.id);
  assert.equal(list2[0].snapshot?.boards.pb.cells[0][0][0], 'Corte Exclusivo Loja B');
  assert.equal(list2[1].snapshot?.boards.pb.cells[0][0][0], 'Corte Exclusivo Loja A');
});

test('safeParseCompletedStores handles invalid JSON and stripHeavySnapshotMedia preserves layout structure', () => {
  assert.deepEqual(safeParseCompletedStores('{broken'), []);
  const state = normalizeStoreState(null, 'cachamorra');
  state.photos.pb.src = 'data:image/jpeg;base64,xyz';
  const rec = buildCompletedStoreRecord(STORES[0], state, 'João', 'OK', '2026-12-15T14:00:00.000Z');
  const parsed = safeParseCompletedStores(JSON.stringify([rec, { bad: true }]));
  assert.equal(parsed.length, 1);

  const compacted = stripHeavySnapshotMedia(parsed);
  assert.equal(compacted[0].snapshot?.photos.pb.src, null);
  assert.ok(compacted[0].snapshot?.boards.pb.cols.length);

  state.cutSheets![0].photoSrc = 'data:image/jpeg;base64,ancho';
  const merged = mergeCompletedSnapshotMedia(compacted[0].snapshot!, state);
  assert.equal(merged.photos.pb.src, 'data:image/jpeg;base64,xyz');
  assert.equal(merged.cutSheets![0].photoSrc, 'data:image/jpeg;base64,ancho');
});
