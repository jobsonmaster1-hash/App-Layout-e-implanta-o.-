import test from 'node:test';
import assert from 'node:assert/strict';
import { BASE_CATALOG, createDefaultStoreState, STORES } from '../data/adonaiData';
import { buildGeneratedOSTasks } from './osAlignment';
import { buildTechnicalMirrorReport, TECH_AUDIT_CHECKPOINTS } from './technicalMirror';

test('buildTechnicalMirrorReport summarizes all 5 boards, trays, stages, and audit readiness', () => {
  const store = STORES[0];
  const state = createDefaultStoreState(store.id);
  state.osTasks = buildGeneratedOSTasks(state, 'pb');

  const initial = buildTechnicalMirrorReport(store, state, BASE_CATALOG);
  assert.equal(initial.boardsSummary.length, 5);
  assert.equal(initial.auditTotalCount, TECH_AUDIT_CHECKPOINTS.length);
  assert.equal(initial.auditDoneCount, 0);
  assert.equal(initial.gerenteNivel, 'G1');
  assert.equal(initial.butcherTaskMap.stages.length, 5);
  assert.ok(initial.totalProjectFronts > 0);
  assert.ok(initial.trayDistribution.length > 0);
  assert.equal(initial.isImplantationReady, false);

  state.osMeta.gerenteNivel = 'G2';
  state.osMeta.gerente = 'Carlos Mendes';
  state.osMeta.pereciveis = 'Fernanda Lima';
  state.osMeta.encarregado = 'Roberto Silva';
  state.osMeta.acougueiro = 'Paulo Souza';

  const checks: Record<string, boolean> = {
    align_g1: true,
    align_pereciveis: true,
    align_encarregado: true,
  };
  for (const cp of TECH_AUDIT_CHECKPOINTS) {
    checks[cp.checkId] = true;
  }
  state.osChecks = checks;

  const ready = buildTechnicalMirrorReport(store, state, BASE_CATALOG);
  assert.equal(ready.gerenteNivel, 'G2');
  assert.equal(ready.leadershipSignedCount, 3);
  assert.equal(ready.auditDoneCount, TECH_AUDIT_CHECKPOINTS.length);
  assert.equal(ready.auditPct, 100);
  assert.equal(ready.isImplantationReady, true);
});
