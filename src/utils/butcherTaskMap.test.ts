import test from 'node:test';
import assert from 'node:assert/strict';
import { DEF_BOARDS, createDefaultStoreState, detectTrayByName } from '../data/adonaiData';
import { buildGeneratedOSTasks, evaluatePranchaBAlignment } from './osAlignment';
import {
  buildButcherTaskMap,
  classifyTrayToStage,
  formatCompactPositions,
  nextTaskStatus,
} from './butcherTaskMap';

test('classifies packaging trays into their matching butcher workflow stages', () => {
  assert.equal(classifyTrayToStage('VÁC'), 'etapa-2-base-vacuo');
  assert.equal(classifyTrayToStage('KIT'), 'etapa-2-base-vacuo');
  assert.equal(classifyTrayToStage('B-3'), 'etapa-3-bifeira');
  assert.equal(classifyTrayToStage('B-4'), 'etapa-4-especiais-praticos');
  assert.equal(classifyTrayToStage('B-2'), 'etapa-4-especiais-praticos');
  assert.equal(classifyTrayToStage('ATM'), 'etapa-5-atm-conferencia');
  assert.equal(classifyTrayToStage('B-3', true), 'etapa-1-abertura');
});

test('builds 5-stage Butcher Task Map aligned with Prancha B fronts and OS tasks', () => {
  const storeState = createDefaultStoreState('cachamorra');
  storeState.osMeta.acougueiro = 'Carlos';
  const osTasks = buildGeneratedOSTasks(storeState, 'pb');
  // Mark one ATM item and one B-3 item with custom meta/status
  const mignonTask = osTasks.find((t) => t.code === '5123');
  assert.ok(mignonTask);
  mignonTask.status = 'Conferido';
  mignonTask.meta = '24 bandejas';

  const manualTask = {
    zone: 'Câmara Fria',
    code: '---',
    name: 'Conferir temperatura do balcão',
    tray: 'B-2',
    fronts: 1,
    meta: '0°C a 4°C',
    resp: 'Carlos',
    status: 'Abastecido' as const,
    manual: true,
  };
  const allOs = [manualTask, ...osTasks];
  const alignment = evaluatePranchaBAlignment(
    DEF_BOARDS.pb,
    allOs,
    storeState.osMeta,
    'pb',
    {}
  );

  const map = buildButcherTaskMap(DEF_BOARDS.pb, allOs, storeState.osMeta, alignment);
  assert.equal(map.stages.length, 5);
  assert.equal(map.pbTotalFronts, 120);
  // Stage 1 holds the manual task
  assert.equal(map.stages[0].tasks.length, 1);
  assert.equal(map.stages[0].doneTasks, 1);
  // Stage 2 holds VÁC & KIT base items
  assert.ok(map.stages[1].tasks.some((t) => t.tray === 'VÁC'));
  assert.ok(map.stages[1].tasks.some((t) => t.tray === 'KIT'));
  // Stage 3 holds Bife Mignon (5123) with preserved OS status, meta, and Prancha B positions
  const mignonMapped = map.stages[2].tasks.find((t) => t.code === '5123');
  assert.ok(mignonMapped);
  assert.equal(mignonMapped.status, 'Conferido');
  assert.equal(mignonMapped.meta, '24 bandejas');
  assert.equal(mignonMapped.fronts, 2);
  assert.equal(mignonMapped.positions.length, 2);
  // Stage 5 holds ATM items
  assert.ok(map.stages[4].tasks.every((t) => t.tray === 'ATM'));
  assert.equal(map.doneTasks, 2);
  assert.ok(map.pendingCodeCount >= 2);
});

test('cycles task statuses cleanly across the workflow', () => {
  assert.equal(nextTaskStatus('Pendente'), 'Em Produção');
  assert.equal(nextTaskStatus('Em Produção'), 'Abastecido');
  assert.equal(nextTaskStatus('Abastecido'), 'Conferido');
  assert.equal(nextTaskStatus('Conferido'), 'Pendente');
});

test('adapts Butcher Task Map stage zones and orientations to per-store board dimensions', () => {
  const storeState = createDefaultStoreState('vargem_grande');
  const pb = storeState.boards.pb;
  // Shrink board to 10 columns x 4 rows to verify dynamic column/shelf labels
  pb.cols = pb.cols.slice(0, 10);
  pb.rows = pb.rows.slice(0, 4);
  pb.cells = pb.cells.slice(0, 4).map((row) => row.slice(0, 10));
  pb.cells[0][0] = ['BIFE CONTRA FILÉ', '4828', 'B-3'];
  pb.cells[0][1] = ['BIFE CONTRA FILÉ', '4828', 'B-3'];
  pb.cells[0][2] = ['BIFE CONTRA FILÉ', '4828', 'B-3'];
  pb.cells[0][3] = ['BIFE CONTRA FILÉ', '4828', 'B-3'];

  const osTasks = buildGeneratedOSTasks(storeState, 'pb');
  const alignment = evaluatePranchaBAlignment(pb, osTasks, storeState.osMeta, 'pb', {});
  const map = buildButcherTaskMap(pb, osTasks, storeState.osMeta, alignment);

  assert.equal(map.pbTotalFronts, 40);
  assert.ok(map.stages[2].subtitle.includes('Col. 1 (Porta 15)'));
  assert.ok(map.stages[4].subtitle.includes('Col. 10'));
  const contraFile = map.stages[2].tasks.find((t) => t.code === '4828');
  assert.ok(contraFile);
  assert.equal(contraFile.orientationShort, '4 lado a lado (Horizontal)');
});

test('tracks Em Aberto, Ruptura, and ATM-only filtering accurately in Butcher Task Map', () => {
  const storeState = createDefaultStoreState('cachamorra');
  const osTasks = buildGeneratedOSTasks(storeState, 'pb');
  assert.ok(osTasks.every((t) => t.status === 'Em Aberto'));

  osTasks[0].status = 'Ruptura';
  osTasks[1].status = 'Em Produção';

  assert.equal(nextTaskStatus('Em Aberto'), 'Ruptura');
  assert.equal(nextTaskStatus('Ruptura'), 'Em Produção');

  const fullMap = buildButcherTaskMap(storeState.boards.pb, osTasks, storeState.osMeta);
  assert.equal(fullMap.rupturaTasks, 1);
  assert.equal(fullMap.inProductionTasks, 1);
  assert.equal(fullMap.openTasks, osTasks.length - 2);

  const atmTasks = buildGeneratedOSTasks(storeState, 'atm');
  const atmMap = buildButcherTaskMap(storeState.boards.pb, atmTasks, storeState.osMeta, undefined, {
    isAtmOnly: true,
    osSource: 'atm',
  });
  assert.ok(atmMap.totalTasks > 0);
  assert.ok(atmMap.totalTasks < fullMap.totalTasks);
  assert.ok(atmMap.stages[0].subtitle.includes('ATM'));
});

test('formatCompactPositions groups repeated slot lines into concise ranges', () => {
  const input = [
    'Porta 17 · A — Linha 1 (Topo)',
    'Porta 17 · A — Linha 2 (Olhos)',
    'Porta 17 · A — Linha 3 (Olhos)',
    'Porta 17 · A — Linha 4 (Centro)',
    'Porta 17 · A — Linha 6 (Base)',
    'Porta 20 · A — Linha 3 (Olhos)',
    'Geral (Manual)',
  ];
  assert.deepEqual(formatCompactPositions(input), [
    'Porta 17 · A: L1–L4, L6',
    'Porta 20 · A: L3',
    'Geral (Manual)',
  ]);
});

test('formatCompactPositions groups horizontal base runs across doors cleanly', () => {
  const input = [
    'Porta 16 · A — Linha 6 (Base)',
    'Porta 16 · B — Linha 6 (Base)',
    'Porta 16 · C — Linha 6 (Base)',
    'Porta 16 · D — Linha 6 (Base)',
    'Porta 17 · A — Linha 6 (Base)',
    'Porta 17 · B — Linha 6 (Base)',
    'Porta 17 · C — Linha 6 (Base)',
    'Porta 17 · D — Linha 6 (Base)',
    'Porta 18 · A — Linha 6 (Base)',
    'Porta 18 · B — Linha 6 (Base)',
    'Porta 18 · C — Linha 6 (Base)',
  ];
  assert.deepEqual(formatCompactPositions(input), [
    'P16(A–D) · P17(A–D)',
    'P18(A–C) • L6',
  ]);
});

test('detectTrayByName suggests ATM for EXTRA or RESERVA before B-2 rules', () => {
  assert.equal(detectTrayByName('Strogonoff Extra'), 'ATM');
  assert.equal(detectTrayByName('Patinho Reserva'), 'ATM');
  assert.equal(detectTrayByName('Alcatra Extra Limpo'), 'ATM');
  assert.equal(detectTrayByName('Bife Extra'), 'ATM');
  assert.equal(detectTrayByName('Strogonoff de Chã'), 'B-2');
  assert.equal(detectTrayByName('Bife de Alcatra'), 'B-3');
});
