import test from 'node:test';
import assert from 'node:assert/strict';
import { IslandUnit } from '../types';
import {
  buildStandaloneIslandLabelsHtml,
  buildSynchronizedIslandLabels,
  expandIslandLabelsForPrint,
  isIslandCodePending,
  paginateIslandLabelsForA4,
} from './islandLabels';

const sampleIslands: IslandUnit[] = [
  {
    id: 'ilha_1',
    number: 1,
    title: 'Ilha 01 - Suínos & Costelas',
    subtitle: 'Congelados · Frente ao Açougue',
    color: '#be185d',
    baysPerSide: 2,
    baySizeM: 1,
    hasHead1: true,
    hasHead2: true,
    hasAerial: true,
    items: [
      { id: 'c1', zone: 'cab_1', name: 'Costela Suína Temperada', code: '3321', tray: 'PCT', qty: '12 un' },
      { id: 'a1', zone: 'lado_a', bayIndex: 0, name: 'Lombo Suíno', code: '---', tray: 'VÁC' },
      { id: 'a2', zone: 'lado_a', bayIndex: 0, name: 'Copa Lombo', code: '4410', tray: 'PCT' },
      { id: 'pa1', zone: 'aerea', bayIndex: 1, name: 'Sal de Parrilla', code: '7788', tray: 'PCT' },
      { id: 'pb1', zone: 'aerea_b', bayIndex: 0, name: 'Molho Barbecue', code: 'CRIAR*', tray: 'KIT' },
      { id: 'b1', zone: 'lado_b', bayIndex: 1, name: 'Pernil Fatiado', code: '5512', tray: 'B-3' },
      { id: 'd1', zone: 'cab_2', name: 'Bacon Artesanal', code: '9911', tray: 'VÁC' },
    ],
  },
];

test('isIslandCodePending detects empty, placeholder, and criar codes', () => {
  assert.equal(isIslandCodePending(''), true);
  assert.equal(isIslandCodePending('---'), true);
  assert.equal(isIslandCodePending('*'), true);
  assert.equal(isIslandCodePending('CRIAR*'), true);
  assert.equal(isIslandCodePending('4318'), false);
});

test('buildSynchronizedIslandLabels matches exact blueprint position order and codes', () => {
  const summary = buildSynchronizedIslandLabels({ islands: sampleIslands });
  assert.equal(summary.islandCount, 1);
  assert.equal(summary.totalItems, 7);
  assert.equal(summary.pendingCodeCount, 2);
  assert.equal(summary.totalCopies, 7);
  assert.deepEqual(
    summary.items.map((it) => it.shortAddress),
    ['I01 · C1', 'I01 · A1.1', 'I01 · A1.2', 'I01 · PA2.1', 'I01 · PB1.1', 'I01 · B2.1', 'I01 · D1']
  );
  assert.match(summary.items[0].prepNote, /12 un/);
  assert.equal(summary.items[1].isPendingCode, true);
  assert.equal(summary.items[1].code, 'PEND.');
});

test('buildSynchronizedIslandLabels filters by zone, pending code, search query and qty overrides', () => {
  const onlyAerial = buildSynchronizedIslandLabels({
    islands: sampleIslands,
    zoneFilter: 'aerea',
  });
  assert.deepEqual(
    onlyAerial.items.map((i) => i.id),
    ['pa1']
  );

  const onlyPending = buildSynchronizedIslandLabels({
    islands: sampleIslands,
    onlyPendingCode: true,
  });
  assert.deepEqual(
    onlyPending.items.map((i) => i.id),
    ['a1', 'pb1']
  );

  const withOverride = buildSynchronizedIslandLabels({
    islands: sampleIslands,
    searchQuery: 'costela suina',
    qtyOverrides: { c1: 3 },
  });
  assert.equal(withOverride.totalCopies, 3);

  const expanded = expandIslandLabelsForPrint(withOverride.items);
  assert.equal(expanded.length, 3);
  assert.equal(paginateIslandLabelsForA4(expanded, 2).length, 2);
});

test('buildStandaloneIslandLabelsHtml outputs printable A4 98x26mm layout with badges', () => {
  const summary = buildSynchronizedIslandLabels({ islands: sampleIslands });
  const html = buildStandaloneIslandLabelsHtml({
    storeName: 'Loja Centro',
    subtitle: 'Sincronizado com o Mapa de Ilhas',
    labels: expandIslandLabelsForPrint(summary.items),
  });
  assert.match(html, /I01 · A1\.1/);
  assert.match(html, /Costela Suína Temperada/);
  assert.match(html, /Cód\. PEND\./);
  assert.match(html, /98mm/);
  assert.match(html, /26mm/);
});
