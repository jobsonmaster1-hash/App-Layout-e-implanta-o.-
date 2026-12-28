import assert from 'node:assert/strict';
import test from 'node:test';
import { BASE_CATALOG, createDefaultStoreState, STORES } from '../data/adonaiData';
import { buildEightDoorBifeiraBoard } from './bifeiraGovernance';
import { buildSyncedSummaryInfo } from './boardSummarySync';
import { evaluateFullChainAlignment } from './chainAlignment';
import { buildGeneratedOSTasks } from './osAlignment';
import { buildTechnicalMirrorReport } from './technicalMirror';

test('default store state maintains 100% parity across all 5 stages', () => {
  const store = STORES.find((s) => s.id === 'padre_miguel') || STORES[0];
  const state = createDefaultStoreState(store.id);
  state.bovSyncWithPb = true;
  state.summarySyncWithBoard = true;
  state.boards.pb.info = buildSyncedSummaryInfo(state.boards.pb);
  state.osSource = 'pb';
  state.osTasks = buildGeneratedOSTasks(state, 'pb');

  const chain = evaluateFullChainAlignment(state);
  const mirror = buildTechnicalMirrorReport(store, state, BASE_CATALOG);

  assert.equal(chain.allAligned, true, chain.summaryMessage);
  assert.equal(chain.links.length, 5);
  assert.ok(chain.links.every((l) => l.ok));
  assert.equal(mirror.mirroredTasks.length, state.osTasks.length);
  assert.equal(mirror.butcherTaskMap.totalTasks, state.osTasks.length);
  assert.equal(mirror.chainAlignment.allAligned, true);
  assert.equal(
    mirror.mirroredTasks.reduce((sum, t) => sum + t.fronts, 0),
    state.osTasks.reduce((sum, t) => sum + t.fronts, 0)
  );
});

test('manual OS task propagates identically to Butcher and Technical Mirror while staying aligned', () => {
  const store = STORES[0];
  const state = createDefaultStoreState(store.id);
  state.bovSyncWithPb = true;
  state.summarySyncWithBoard = true;
  state.boards.pb.info = buildSyncedSummaryInfo(state.boards.pb);
  state.osSource = 'pb';
  state.osTasks = [
    {
      id: 'man_test_1',
      zone: 'Balança / Conferência',
      code: '---',
      name: 'Conferir tara das balanças',
      tray: 'B-2',
      fronts: 1,
      meta: '100%',
      resp: 'João',
      status: 'Em Aberto',
      manual: true,
    },
    ...buildGeneratedOSTasks(state, 'pb'),
  ];

  const chain = evaluateFullChainAlignment(state);
  const mirror = buildTechnicalMirrorReport(store, state, BASE_CATALOG);

  assert.equal(chain.allAligned, true, chain.summaryMessage);
  assert.equal(chain.manualTasksCount, 1);
  assert.equal(mirror.mirroredTasks.length, state.osTasks.length);
  assert.ok(mirror.mirroredTasks.some((t) => t.manual && t.name === 'Conferir tara das balanças'));
  assert.equal(mirror.butcherTaskMap.totalTasks, chain.boardCutsCount + 1);
});

test('edited non-manual OS task is NEVER dropped from Butcher/Mirror and triggers chain warning', () => {
  const store = STORES[0];
  const state = createDefaultStoreState(store.id);
  state.bovSyncWithPb = true;
  state.summarySyncWithBoard = true;
  state.boards.pb.info = buildSyncedSummaryInfo(state.boards.pb);
  state.osSource = 'pb';
  const generated = buildGeneratedOSTasks(state, 'pb');
  assert.ok(generated.length > 0);
  generated[0] = { ...generated[0], name: 'CORTE RENOMEADO NA OS' };
  state.osTasks = generated;

  const chain = evaluateFullChainAlignment(state);
  const mirror = buildTechnicalMirrorReport(store, state, BASE_CATALOG);

  assert.equal(chain.allAligned, false);
  assert.ok(chain.extraInOs.includes('CORTE RENOMEADO NA OS'));
  assert.ok(mirror.mirroredTasks.some((t) => t.fromOsOnly && t.name === 'CORTE RENOMEADO NA OS'));
  assert.equal(
    mirror.butcherTaskMap.stages.some((st) =>
      st.tasks.some((t) => t.name === 'CORTE RENOMEADO NA OS')
    ),
    true
  );
});

test('unsynced manual summary triggers Resumo mismatch in chain', () => {
  const store = STORES[0];
  const state = createDefaultStoreState(store.id);
  state.bovSyncWithPb = true;
  state.summarySyncWithBoard = false;
  state.boards.pb.info = [['F1', 'Item antigo fora da bifeira', '9999', 'B-3']];
  state.osSource = 'pb';
  state.osTasks = buildGeneratedOSTasks(state, 'pb');

  const chain = evaluateFullChainAlignment(state);
  assert.equal(chain.allAligned, false);
  const resumoLink = chain.links.find((l) => l.key === 'resumo');
  assert.equal(resumoLink?.ok, false);
  assert.ok(chain.missingInSummary.length > 0);
  assert.ok(chain.extraInSummary.length > 0);
});

test('8-door bifeira template stays 100% synchronized end-to-end', () => {
  const store = STORES[0];
  const state = createDefaultStoreState(store.id);
  state.boards.pb = buildEightDoorBifeiraBoard();
  state.boards.pb.info = buildSyncedSummaryInfo(state.boards.pb);
  state.bovSyncWithPb = true;
  state.summarySyncWithBoard = true;
  state.osSource = 'pb';
  state.osTasks = buildGeneratedOSTasks(state, 'pb');

  const chain = evaluateFullChainAlignment(state);
  const mirror = buildTechnicalMirrorReport(store, state, BASE_CATALOG);
  assert.equal(chain.allAligned, true, chain.summaryMessage);
  assert.equal(mirror.mirroredTasks.length, state.osTasks.length);
  assert.ok(mirror.mirroredTasks.every((t) => t.positions.length > 0));
});
