import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildBifeiraVisualMap,
  getStageFocusAdvice,
  getTrayEducationalTip,
  shortenCutName,
} from './bifeiraVisualMap';
import { BoardData, OSTask } from '../types';
import { OS_MANUAL_SIGN_TOPICS } from './osAlignment';

const sampleBoard: BoardData = {
  badge: 'PRANCHA B',
  theme: 'bov',
  title: 'Prancha B • Cortes Bovinos',
  info: [['Frentes', '3', 'ok', 'Bifeira teste']],
  cols: [
    { cm: 15, s: 'F1', l: 'Nobre', c: 't-red' },
    { cm: 15, s: 'F2', l: 'Diário', c: 't-blue' },
    { cm: 15, s: 'F3', l: 'ATM', c: 't-dark' },
  ],
  rows: [
    { n: 'PRAT. 1', s: 'TOPO' },
    { n: 'BASE', s: 'VÁC/AMAR.', b: 1 },
  ],
  cells: [
    [
      ['Bife Mignon', '5123', 'B-3'],
      ['', '', ''],
      ['Alcatra E.L.', '5479', 'ATM'],
    ],
    [
      ['Costela Tiras', '3861', 'VÁC'],
      ['Bife Alcatra Extra Grande Especial', 'CRIAR*', 'B-3'],
      ['Patinho E.L.', '5478', 'ATM'],
    ],
  ],
};

test('buildBifeiraVisualMap flags empty gaps (furos), ruptura, production, done, and pending codes', () => {
  const osTasks: OSTask[] = [
    {
      zone: 'F1 Nobre',
      code: '5123',
      name: 'Bife Mignon',
      tray: 'B-3',
      fronts: 1,
      meta: '10 Bdj',
      resp: 'Carlos',
      status: 'Ruptura',
    },
    {
      zone: 'F3 ATM',
      code: '5479',
      name: 'Alcatra E.L.',
      tray: 'ATM',
      fronts: 1,
      meta: '5 Kg',
      resp: 'Carlos',
      status: 'Em Produção',
    },
    {
      zone: 'F1 Nobre',
      code: '3861',
      name: 'Costela Tiras',
      tray: 'VÁC',
      fronts: 1,
      meta: '',
      resp: '',
      status: 'Abastecido',
    },
  ];

  const model = buildBifeiraVisualMap(sampleBoard, osTasks);
  assert.equal(model.totalSlots, 6);
  assert.equal(model.occupiedSlots, 5);
  assert.equal(model.gapCount, 1);
  assert.equal(model.emptyGaps[0].colLabel, 'F2');
  assert.equal(model.emptyGaps[0].rowName, 'PRAT. 1');
  assert.equal(model.rupturaCount, 1);
  assert.equal(model.inProdCount, 1);
  assert.equal(model.doneCount, 1);
  assert.equal(model.openCount, 2);
  assert.equal(model.pendingCodeCount, 1);
  assert.equal(model.hasGapsOrFailures, true);
  assert.equal(model.colHeaders[1].hasGap, true);
  assert.equal(model.rows[0].cells[1].status, 'EMPTY');
  assert.equal(model.rows[0].cells[0].status, 'RUPTURA');
  assert.equal(model.rows[1].cells[1].needsCodeAttention, true);
});

test('shortenCutName truncates long cut names cleanly without overflowing', () => {
  assert.equal(shortenCutName('Bife Mignon', 18), 'Bife Mignon');
  const trimmed = shortenCutName('Bife Alcatra Extra Grande Especial', 18);
  assert.equal(trimmed.length <= 18, true);
  assert.equal(trimmed.endsWith('…'), true);
});

test('getTrayEducationalTip & getStageFocusAdvice provide clear practical guidance for all standard trays and stages', () => {
  ['B-3', 'B-2', 'B-4', 'ATM', 'VÁC', 'PCT', 'KIT'].forEach((tray) => {
    const tip = getTrayEducationalTip(tray, '2V');
    assert.equal(tip.length > 20, true);
    assert.equal(tip.includes('2V'), true);
  });

  [
    'etapa-1-abertura',
    'etapa-2-base-vacuo',
    'etapa-3-bifeira',
    'etapa-4-especiais-praticos',
    'etapa-5-atm-conferencia',
  ].forEach((stageId) => {
    const advice = getStageFocusAdvice(stageId);
    assert.equal(advice.rupturaFocus.length > 20, true);
    assert.equal(advice.quantidadeFocus.length > 20, true);
  });
});

test('OS_MANUAL_SIGN_TOPICS defines manual sign-off topics covering G1, Perecíveis, and Encarregado', () => {
  assert.equal(OS_MANUAL_SIGN_TOPICS.length >= 4, true);
  const allApprovers = OS_MANUAL_SIGN_TOPICS.map((t) => t.approvers).join(' ');
  assert.match(allApprovers, /G1/);
  assert.match(allApprovers, /Perecíveis/);
  assert.match(allApprovers, /Encarregado/);
});
