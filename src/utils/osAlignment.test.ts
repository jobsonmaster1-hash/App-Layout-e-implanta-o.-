import test from 'node:test';
import assert from 'node:assert/strict';
import { createDefaultStoreState } from '../data/adonaiData';
import {
  buildGeneratedOSTasks,
  evaluatePranchaBAlignment,
  getOsSourceLabel,
  resolveActiveBoardKeyForOsSource,
  updateTaskInOsList,
} from './osAlignment';

test('buildGeneratedOSTasks reflects Prancha B fronts and preserves task statuses and manual rows', () => {
  const store = createDefaultStoreState('cachamorra');
  store.osTasks = buildGeneratedOSTasks(store, 'pb');
  const firstCode = store.osTasks[0].code;
  store.osTasks[0].status = 'Conferido';
  store.osTasks[0].resp = 'João';
  store.osTasks[0].beefDate = '2026-12-27';
  store.osTasks[0].producedQty = '8 bdj';
  store.osTasks.unshift({
    zone: 'Manual',
    code: '---',
    name: 'Limpar balcão',
    tray: 'B-2',
    fronts: 1,
    meta: 'Antes das 8h',
    resp: 'Carlos',
    status: 'Pendente',
    manual: true,
  });

  const regenerated = buildGeneratedOSTasks(store, 'pb');
  assert.equal(regenerated[0].manual, true);
  assert.equal(regenerated[0].name, 'Limpar balcão');
  const matching = regenerated.find((t) => t.code === firstCode && !t.manual);
  assert.equal(matching?.status, 'Conferido');
  assert.equal(matching?.resp, 'João');
  assert.equal(matching?.beefDate, '2026-12-27');
  assert.equal(matching?.producedQty, '8 bdj');

  const patched = updateTaskInOsList(
    regenerated,
    { code: firstCode, name: matching!.name, tray: matching!.tray, manual: false },
    { beefDate: '2026-12-28', producedQty: '10 bdj' }
  );
  const afterPatch = patched.find((t) => t.code === firstCode && !t.manual);
  assert.equal(afterPatch?.beefDate, '2026-12-28');
  assert.equal(afterPatch?.producedQty, '10 bdj');
});

test('evaluatePranchaBAlignment detects sync match, cell divergence, and leadership alignment', () => {
  const store = createDefaultStoreState('cachamorra');
  store.osTasks = buildGeneratedOSTasks(store, 'pb');

  const initial = evaluatePranchaBAlignment(
    store.boards.pb,
    store.osTasks,
    store.osMeta,
    'pb',
    {}
  );
  assert.equal(initial.itemsMatch, true);
  assert.equal(initial.pbTotalFronts, 120);
  assert.equal(initial.fullyAligned, false);

  // Mutate Prancha B without re-syncing OS -> divergence detected
  store.boards.pb.cells[0][0] = ['Tomahawk Angus', '4555', 'VÁC'];
  const diverged = evaluatePranchaBAlignment(
    store.boards.pb,
    store.osTasks,
    store.osMeta,
    'pb',
    {}
  );
  assert.equal(diverged.itemsMatch, false);
  assert.ok(diverged.missingInOs.includes('Tomahawk Angus'));

  // Re-sync OS and fill G1, Perecíveis, Encarregado, Açougue + alignment checks
  store.osTasks = buildGeneratedOSTasks(store, 'pb');
  store.osMeta.gerente = 'Marcos (G1)';
  store.osMeta.pereciveis = 'Fernanda';
  store.osMeta.encarregado = 'Roberto';
  store.osMeta.acougueiro = 'Paulo / Lucas';
  const aligned = evaluatePranchaBAlignment(
    store.boards.pb,
    store.osTasks,
    store.osMeta,
    'pb',
    {
      align_g1: true,
      align_pereciveis: true,
      align_encarregado: true,
    }
  );
  assert.equal(aligned.itemsMatch, true);
  assert.equal(aligned.leadership.allNamesFilled, true);
  assert.equal(aligned.leadership.allChecksSigned, true);
  assert.equal(aligned.fullyAligned, true);
});

test('buildGeneratedOSTasks handles mismatched cell/col/row dimensions without throwing', () => {
  const store = createDefaultStoreState('cachamorra');
  store.boards.pb.cols.pop();
  store.boards.pb.rows.pop();
  const tasks = buildGeneratedOSTasks(store, 'pb');
  const atmTasks = buildGeneratedOSTasks(store, 'atm');
  assert.ok(tasks.length > 0);
  assert.ok(atmTasks.length > 0);
  assert.ok(tasks.every((t) => t.status === 'Em Aberto'));
});

test('evaluatePranchaBAlignment normalizes empty code/tray and recognizes synced bov OS source', () => {
  const store = createDefaultStoreState('cachamorra');
  store.boards.pb.cells[0][0] = ['Corte Novo Sem Código', '', ''];
  store.osTasks = buildGeneratedOSTasks(store, 'pb');

  const alignedPb = evaluatePranchaBAlignment(
    store.boards.pb,
    store.osTasks,
    store.osMeta,
    'pb',
    {},
    true
  );
  assert.equal(alignedPb.itemsMatch, true);

  const alignedBovSynced = evaluatePranchaBAlignment(
    store.boards.pb,
    store.osTasks,
    store.osMeta,
    'bov',
    {},
    true
  );
  assert.equal(alignedBovSynced.sourceMatchesPb, true);
  assert.equal(alignedBovSynced.itemsMatch, true);

  const unsyncedBov = evaluatePranchaBAlignment(
    store.boards.pb,
    store.osTasks,
    store.osMeta,
    'bov',
    {},
    false
  );
  assert.equal(unsyncedBov.sourceMatchesPb, false);
});

test('updateTaskInOsList updates duplicate manual tasks independently by id and resolves active source board cleanly', () => {
  const tasks = [
    {
      id: 'man_1',
      zone: 'Geral',
      code: '---',
      name: 'Tarefa Extra',
      tray: 'B-3',
      fronts: 1,
      meta: '',
      resp: '',
      status: 'Em Aberto' as const,
      manual: true,
    },
    {
      id: 'man_2',
      zone: 'Geral',
      code: '---',
      name: 'Tarefa Extra',
      tray: 'B-3',
      fronts: 1,
      meta: '',
      resp: '',
      status: 'Em Aberto' as const,
      manual: true,
    },
  ];

  const updated = updateTaskInOsList(
    tasks,
    { id: 'man_2', code: '---', name: 'Tarefa Extra', tray: 'B-3', manual: true },
    { status: 'Ruptura', meta: '10 kg' }
  );
  assert.equal(updated[0].status, 'Em Aberto');
  assert.equal(updated[0].meta, '');
  assert.equal(updated[1].status, 'Ruptura');
  assert.equal(updated[1].meta, '10 kg');

  assert.equal(resolveActiveBoardKeyForOsSource('atm', true), 'pb');
  assert.equal(resolveActiveBoardKeyForOsSource('bov', true), 'pb');
  assert.equal(resolveActiveBoardKeyForOsSource('bov', false), 'bov');
  assert.equal(resolveActiveBoardKeyForOsSource('pa', true), 'pa');
  assert.equal(getOsSourceLabel('sui', true), 'Suínos');
});

test('SUPERVISION_ROLE_GUIDE covers gerencia, pereciveis, encarregado, acougueiro, and tecnicos with manual prompts', async () => {
  const { SUPERVISION_ROLE_GUIDE } = await import('./osAlignment');
  const ids = SUPERVISION_ROLE_GUIDE.map((s) => s.id);
  assert.deepEqual(ids, ['gerencia', 'pereciveis', 'encarregado', 'acougueiro', 'tecnicos']);
  SUPERVISION_ROLE_GUIDE.forEach((s) => {
    assert.ok(s.manualCheckPrompt.includes('☐'));
    assert.ok(s.fieldInspectionFocus.length > 15);
  });
});


