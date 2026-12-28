import test from 'node:test';
import assert from 'node:assert/strict';
import { createDefaultStoreState, DEF_BOARDS } from '../data/adonaiData';
import {
  BOUTIQUE_PRESET_LABELS,
  buildStandaloneLabelsHtml,
  buildSynchronizedDoorLabels,
  DEFAULT_TRAY_CAPACITIES,
  expandDoorLabelsForPrint,
  inferCutPreparationNote,
  LABELS_PER_A4_PAGE,
  paginateLabelsForA4,
  resolveDoorHeaderBoard,
} from './doorLabels';

test('BOUTIQUE_PRESET_LABELS retains exact 25 reference cuts including Fralda Estância 92 Cód. 5555', () => {
  assert.equal(BOUTIQUE_PRESET_LABELS.length, 25);
  const fralda = BOUTIQUE_PRESET_LABELS.find((x) => x.code === '5555');
  assert.ok(fralda);
  assert.equal(fralda.name, 'FRALDA ESTÂNCIA 92');
  assert.equal(fralda.prepNote, '(Churrasco / Assar)');
  assert.equal(fralda.tray, 'B-3');

  const contra = BOUTIQUE_PRESET_LABELS.find((x) => x.code === '4318');
  assert.equal(contra?.name, 'CONTRA FILÉ MATURATTA');
  assert.equal(contra?.tray, 'B-3');

  const pecaAlc = BOUTIQUE_PRESET_LABELS.find((x) => x.code === '136');
  assert.equal(pecaAlc?.name, 'ALCATRA PEÇA');
  assert.equal(pecaAlc?.tray, 'B-4');
});

test('inferCutPreparationNote resolves preparation labels in parentheses for all cut types', () => {
  assert.equal(inferCutPreparationNote('Fralda Estância 92', 'B-3'), '(Churrasco / Assar)');
  assert.equal(inferCutPreparationNote('Medalhão Mignon', 'B-2'), '(Grelhar / Medalhão)');
  assert.equal(inferCutPreparationNote('Cupim Bovino', 'VÁC'), '(Assar / Bafo)');
  assert.equal(inferCutPreparationNote('Bife Panela', 'B-3'), '(Cozimento Lento / Panela)');
  assert.equal(inferCutPreparationNote('Moída Patinho Esp.', 'B-2'), '(Molhos / Refogar)');
});

test('buildSynchronizedDoorLabels computes exact fronts and rack tray totals synced with Prancha B', () => {
  const frontsSummary = buildSynchronizedDoorLabels({
    boards: DEF_BOARDS,
    sourceMode: 'pb',
    quantityMode: 'fronts',
    trayCapacities: DEFAULT_TRAY_CAPACITIES,
  });

  // Cachamorra Prancha B has 120 occupied fronts across 78 unique cuts
  assert.equal(frontsSummary.totalFronts, 120);
  assert.equal(frontsSummary.uniqueCutsCount, 78);
  assert.equal(frontsSummary.totalLabelsToPrint, 120);
  assert.equal(frontsSummary.totalA4Pages, Math.ceil(120 / LABELS_PER_A4_PAGE));

  // Bife Mignon occupies 2 fronts and uses B-3 (default 5 trays/support = 10 trays in rack)
  const mignon = frontsSummary.items.find((i) => i.code === '5123');
  assert.ok(mignon);
  assert.equal(mignon.fronts, 2);
  assert.equal(mignon.supportCapacity, 5);
  assert.equal(mignon.totalTraysInRack, 10);
  assert.equal(mignon.effectiveCount, 2);

  // Switching to "trays" mode calculates exact total trays across all supports
  const traysSummary = buildSynchronizedDoorLabels({
    boards: DEF_BOARDS,
    sourceMode: 'pb',
    quantityMode: 'trays',
    trayCapacities: { 'B-2': 6, 'B-3': 5, 'B-4': 4, ATM: 5, 'VÁC': 4, PCT: 6, KIT: 4 },
  });

  assert.equal(traysSummary.totalLabelsToPrint, traysSummary.totalTraysInRack);
  const mignonTrays = traysSummary.items.find((i) => i.code === '5123');
  assert.equal(mignonTrays?.effectiveCount, 10);

  // Switching to "unique" mode sets 1 label per unique cut, honoring custom overrides
  const uniqueSummary = buildSynchronizedDoorLabels({
    boards: DEF_BOARDS,
    sourceMode: 'pb',
    quantityMode: 'unique',
    customOverrides: mignon ? { [mignon.id]: 4 } : {},
  });
  assert.equal(uniqueSummary.totalLabelsToPrint, 78 - 1 + 4);
});

test('expandDoorLabelsForPrint, paginateLabelsForA4, and buildStandaloneLabelsHtml produce exact A4 98x26mm output', () => {
  const boutique = buildSynchronizedDoorLabels({
    boards: DEF_BOARDS,
    sourceMode: 'boutique25',
    quantityMode: 'unique',
  });
  assert.equal(boutique.items.length, 25);

  const expanded = expandDoorLabelsForPrint(boutique.items);
  assert.equal(expanded.length, 25);

  const pages = paginateLabelsForA4(expanded);
  assert.equal(pages.length, 2);
  assert.equal(pages[0].length, 20);
  assert.equal(pages[1].length, 5);

  const html = buildStandaloneLabelsHtml({
    storeName: 'Adonai Supermercados Cachamorra',
    subtitle: 'Modelo Boutique 92',
    labels: expanded,
  });

  assert.ok(html.includes('size: A4 portrait;'));
  assert.ok(html.includes('width: 98mm;'));
  assert.ok(html.includes('height: 26mm;'));
  assert.ok(html.includes('column-gap: 2mm;'));
  assert.ok(html.includes('row-gap: 2mm;'));
  assert.ok(html.includes('inset: -1mm;'));
  assert.ok(html.includes('<img src="logo.png"'));
  assert.ok(html.includes('FRALDA ESTÂNCIA 92'));
  assert.ok(html.includes('Cód. 5555'));
  assert.ok(html.includes('page-break-inside: avoid;'));
});

test('buildSynchronizedDoorLabels aligns with OS statuses, filters Ruptura/Produção, includes unsynced bov, and resolves active header board', () => {
  const store = createDefaultStoreState('cachamorra');
  store.bovSyncWithPb = false;
  store.boards.bov.cells[0][0] = ['Corte Bifeira Independente', '7788', 'B-3'];
  store.osTasks = [
    {
      zone: 'Col 1',
      code: '5123',
      name: 'BIFE MIGNON',
      tray: 'B-3',
      fronts: 2,
      meta: '12 bdj',
      resp: 'João',
      status: 'Ruptura',
    },
  ];

  const allUnsynced = buildSynchronizedDoorLabels({
    boards: store.boards,
    sourceMode: 'all',
    quantityMode: 'fronts',
    bovSyncWithPb: false,
    osTasks: store.osTasks,
  });
  assert.ok(allUnsynced.items.some((it) => it.boardKey === 'bov' && it.code === '7788'));
  assert.equal(allUnsynced.rupturaCount, 2);

  const onlyRuptura = buildSynchronizedDoorLabels({
    boards: store.boards,
    sourceMode: 'pb',
    quantityMode: 'trays',
    trayCapacities: DEFAULT_TRAY_CAPACITIES,
    osTasks: store.osTasks,
    osFilterMode: 'ruptura',
  });
  assert.equal(onlyRuptura.items.length, 1);
  assert.equal(onlyRuptura.items[0].code, '5123');
  assert.equal(onlyRuptura.items[0].osStatus, 'Ruptura');
  assert.equal(onlyRuptura.items[0].osMetaTarget, '12 bdj');
  assert.equal(onlyRuptura.totalLabelsToPrint, 10);
  assert.equal(resolveDoorHeaderBoard('sui', store.boards).boardKey, 'sui');
  assert.equal(resolveDoorHeaderBoard('all', store.boards).boardKey, 'pb');
});

