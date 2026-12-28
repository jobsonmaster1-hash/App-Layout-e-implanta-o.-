import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addCounterAcrylicSection,
  addCounterLateralAcrylicSection,
  addCounterLateralModule,
  addCounterModule,
  applyCounterLateralSidePreset,
  clampAcrylicWidthCm,
  computeButcherCounterStats,
  COUNTER_HOOK_WIDTH_CM,
  createCounterPreset25,
  createCounterPreset36,
  duplicateCounterModule,
  duplicateCounterTrayToEmpty,
  getCounterLateralDoorsBySide,
  getCounterLateralSideMode,
  getLowerAcrylicSections,
  MAX_COUNTER_LIST_ITEMS,
  moveCounterAcrylicSection,
  moveCounterLateralModule,
  moveCounterListItem,
  moveCounterModule,
  moveOrSwapCounterTray,
  normalizeButcherCounter,
  removeCounterAcrylicSection,
  removeCounterLateralModule,
  removeCounterListItem,
  sanitizeButcherCounterForFirestore,
  setCounterTrayItem,
  updateCounterAcrylicSection,
  updateCounterCorner,
  updateCounterLateralAcrylicSection,
  updateCounterLateralModule,
  updateCounterLowerAcrylic,
  updateCounterMeta,
  updateCounterModule,
  upsertCounterListItem,
} from './butcherCounter';
import {
  buildStandaloneCounterLabelsHtml,
  buildSynchronizedCounterLabels,
  expandCounterLabelsForPrint,
} from './butcherCounterLabels';
import { decodeStoreFromFirestore, encodeStoreForFirestore } from './storeCodec';
import { normalizeStoreState } from './storeNormalize';

test('createCounterPreset36 initializes 4 modules x 3x3 (36 trays), modular lower acrylics, 4 aerial bays, and 45° corner with beef base', () => {
  const c = createCounterPreset36();
  const stats = computeButcherCounterStats(c);
  assert.equal(stats.modulesCount, 4);
  assert.equal(stats.traySlotsTotal, 36);
  assert.equal(stats.traySlotsFilled, 36);
  assert.equal(stats.emptyTraySlots, 0);
  assert.equal(stats.occupancyPercent, 100);
  assert.equal(stats.acrylicLeftCount, 5);
  assert.equal(stats.acrylicRightCount, 5);
  assert.equal(stats.acrylicSectionsCount, 3);
  assert.equal(stats.acrylicTotalCount, 13);
  assert.equal(getLowerAcrylicSections(c).length, 3);
  assert.equal(c.aerialBays.length, 4);
  assert.equal(c.scalesCount, 4);
  assert.equal(c.corner.enabled, true);
  assert.equal(c.corner.hooks.length, 4);
  assert.equal(c.corner.baseItems?.length, 3);
  assert.equal(c.corner.cubas.length, 0);
  assert.equal(stats.cornerHooksCount, 4);
  assert.equal(stats.cornerBaseCount, 3);
  assert.equal(stats.lateralModulesCount, 1);
  assert.ok(stats.sectorBreakdown.length >= 4);
});

test('createCounterPreset25 initializes 5x5 (25 trays) layout with modular lower acrylics', () => {
  const c = createCounterPreset25();
  const stats = computeButcherCounterStats(c);
  assert.equal(stats.modulesCount, 1);
  assert.equal(stats.traySlotsTotal, 25);
  assert.equal(stats.traySlotsFilled, 25);
  assert.equal(stats.acrylicLeftCount, 5);
  assert.equal(stats.acrylicRightCount, 5);
  assert.equal(stats.acrylicTotalCount, 13);
});

test('immutable edit helpers update trays, modules, modular acrylics, 45° beef base, and 2nd+ lateral modules cleanly', () => {
  let c = createCounterPreset36();
  c = addCounterModule(c);
  assert.equal(c.modules.length, 5);

  const firstId = c.modules[0].id;
  c = moveCounterModule(c, firstId, 1);
  assert.equal(c.modules[1].id, firstId);

  c = duplicateCounterModule(c, 'mod_2');
  assert.equal(c.modules.length, 6);

  const getMod1 = (state: typeof c) => state.modules.find((m) => m.id === 'mod_1')!;
  c = setCounterTrayItem(c, 'mod_1', 0, 0, {
    name: 'Picanha Premium Test',
    code: '9999',
    packaging: 'Bandeja Inox',
    color: '#991b1b',
    qty: '6 kg',
  });
  assert.equal(getMod1(c).trays['0_0'].name, 'Picanha Premium Test');

  // Swap tray across cells
  const orig01Name = getMod1(c).trays['0_1'].name;
  c = moveOrSwapCounterTray(c, 'mod_1', 0, 0, 'mod_1', 0, 1);
  assert.equal(getMod1(c).trays['0_1'].name, 'Picanha Premium Test');
  assert.equal(getMod1(c).trays['0_0'].name, orig01Name);

  // Clear and duplicate into empty cell
  c = setCounterTrayItem(c, 'mod_1', 0, 0, null);
  assert.equal(getMod1(c).trays['0_0'], undefined);
  const dup = duplicateCounterTrayToEmpty(c, 'mod_1', 0, 1);
  assert.deepEqual(dup.placedAt, { row: 0, col: 0 });
  assert.equal(getMod1(dup.next).trays['0_0'].name, 'Picanha Premium Test');
  c = dup.next;

  // Modular lower acrylic sections (add, update, move, item CRUD, remove)
  c = upsertCounterListItem(c, 'acrylic_right', undefined, {
    name: 'Linguiça Toscana Especial',
    code: '3999',
    packaging: 'Cuba Acrílico',
    color: '#7f1d1d',
  });
  assert.equal(c.lowerAcrylic?.rightItems.length, 6);

  c = addCounterAcrylicSection(c, 'Bovinos Temperados', '#991b1b');
  let sections = getLowerAcrylicSections(c);
  assert.equal(sections.length, 4);
  const newSecId = sections[3].id;

  c = updateCounterAcrylicSection(c, newSecId, { title: 'Espetinhos em Cuba', color: '#15803d' });
  assert.equal(getLowerAcrylicSections(c)[3].title, 'Espetinhos em Cuba');

  c = upsertCounterListItem(c, 'acrylic_section', newSecId, {
    name: 'Espetinho Medalhão',
    code: '405',
    packaging: 'Cuba Acrílico',
    color: '#15803d',
  });
  assert.equal(getLowerAcrylicSections(c)[3].items.length, 1);

  c = moveCounterAcrylicSection(c, newSecId, -1);
  assert.equal(getLowerAcrylicSections(c)[2].id, newSecId);

  c = removeCounterAcrylicSection(c, newSecId);
  assert.equal(getLowerAcrylicSections(c).length, 3);

  // 45° beef base items (corner_base)
  c = upsertCounterListItem(c, 'corner_base', undefined, {
    name: 'Maminha Peça Base',
    code: '141',
    packaging: 'Bandeja Inox',
    color: '#991b1b',
  });
  assert.equal(c.corner.baseItems?.length, 4);
  const addedBaseId = c.corner.baseItems![3].id;
  c = moveCounterListItem(c, 'corner_base', addedBaseId, -1);
  assert.equal(c.corner.baseItems![2].id, addedBaseId);
  c = removeCounterListItem(c, 'corner_base', addedBaseId);
  assert.equal(c.corner.baseItems?.length, 3);

  // 2nd+ Side-by-side lateral module (Suínos + custom)
  c = addCounterLateralModule(c, 'suinos');
  assert.equal(computeButcherCounterStats(c).lateralModulesCount, 2);
  const lat2 = c.corner.sideModules![0];
  c = updateCounterLateralModule(c, lat2.id, { title: 'Lateral 2 — Suínos Premium', subtitle: 'Cortes Nobres' });
  assert.equal(c.corner.sideModules![0].title, 'Lateral 2 — Suínos Premium');

  c = upsertCounterListItem(c, 'lateral_hook', lat2.id, {
    name: 'Carré Suíno',
    code: '3140',
    packaging: 'Gancho',
    color: '#be185d',
  });
  assert.equal(c.corner.sideModules![0].hooks.length, 4);

  c = upsertCounterListItem(c, 'lateral_base', lat2.id, {
    name: 'Filé Mignon Suíno',
    code: '3141',
    packaging: 'Bandeja Inox',
    color: '#be185d',
  });
  assert.equal(c.corner.sideModules![0].baseItems.length, 4);

  c = addCounterLateralAcrylicSection(c, lat2.id, 'Miúdos Suínos', '#0369a1');
  const lat2SecId = c.corner.sideModules![0].acrylicSections[1].id;
  c = upsertCounterListItem(c, 'lateral_acrylic', `${lat2.id}::${lat2SecId}`, {
    name: 'Pezinho Suíno',
    code: '3142',
    packaging: 'Cuba Acrílico',
    color: '#0369a1',
  });
  assert.equal(c.corner.sideModules![0].acrylicSections[1].items.length, 1);

  c = addCounterLateralModule(c, 'custom');
  assert.equal(computeButcherCounterStats(c).lateralModulesCount, 3);
  const lat3Id = c.corner.sideModules![1].id;
  c = moveCounterLateralModule(c, lat3Id, -1);
  assert.equal(c.corner.sideModules![0].id, lat3Id);
  c = removeCounterLateralModule(c, lat3Id);
  assert.equal(computeButcherCounterStats(c).lateralModulesCount, 2);

  c = updateCounterCorner(c, { enabled: false });
  assert.equal(computeButcherCounterStats(c).cornerHooksCount, 0);
  assert.equal(computeButcherCounterStats(c).cornerBaseCount, 0);
  assert.equal(computeButcherCounterStats(c).lateralModulesCount, 0);
});

test('normalizeButcherCounter migrates legacy lowerAcrylic + cubas and strips undefined safely', () => {
  const normalized = normalizeButcherCounter(undefined);
  assert.equal(normalized.preset, '36_4x3x3');
  assert.ok(normalized.lowerAcrylic?.enabled);

  const sanitized = sanitizeButcherCounterForFirestore(normalized);
  const rawJson = JSON.stringify(sanitized);
  assert.equal(rawJson.includes('undefined'), false);

  // Legacy data without lowerAcrylic.sections & with corner.cubas
  const legacyMigrated = normalizeButcherCounter({
    preset: '36_4x3x3',
    lowerAcrylic: {
      enabled: true,
      leftTitle: 'Frango Legacy',
      rightTitle: 'Toscana Legacy',
      leftItems: [{ id: 'l1', name: 'Asa de Frango', code: '3210', packaging: 'Cuba Acrílico', color: '#ca8a04' }],
      rightItems: [{ id: 'r1', name: 'Toscana', code: '303', packaging: 'Cuba Acrílico', color: '#7f1d1d' }],
    },
    corner: {
      enabled: true,
      title: 'Lateral 45°',
      hasTicketPanel: true,
      hooks: [],
      cubas: [
        { id: 'c_dup', name: 'Asa de Frango', code: '3210', packaging: 'Cuba Acrílico', color: '#ca8a04' },
        { id: 'c_extra', name: 'Fígado Bovino', code: '316', packaging: 'Cuba Acrílico', color: '#0369a1' },
      ],
    },
  });
  const secs = getLowerAcrylicSections(legacyMigrated);
  assert.equal(secs.length, 3);
  assert.equal(secs[2].items.length, 1);
  assert.equal(secs[2].items[0].name, 'Fígado Bovino');
  assert.equal(legacyMigrated.corner.cubas.length, 0);
});

test('buildSynchronizedCounterLabels reflects live counter edits, 45° beef base, and 2nd lateral module', () => {
  let c = createCounterPreset36();
  c = setCounterTrayItem(c, 'mod_1', 0, 0, {
    name: 'Cupim Especial',
    code: '---',
    packaging: 'Bandeja Inox',
    color: '#991b1b',
    qty: '4 kg',
  });
  const mod1Summary = buildSynchronizedCounterLabels({
    counter: c,
    moduleFilterId: 'mod_1',
  });
  assert.equal(mod1Summary.totalItems, 9);
  assert.equal(mod1Summary.pendingCodeCount, 1);
  assert.equal(mod1Summary.items[0].shortAddress, 'M1 · L1C1');
  assert.equal(mod1Summary.items[0].code, 'PEND.');

  c = addCounterLateralModule(c, 'suinos');
  const fullSummary = buildSynchronizedCounterLabels({ counter: c });
  const addresses = new Set(fullSummary.items.map((it) => it.shortAddress));
  assert.ok(addresses.has('45° · B1'));
  assert.ok(addresses.has('ACR1 · 1'));
  assert.ok(addresses.has('L2 · G1'));
  assert.ok(addresses.has('L2 · B1'));
  assert.ok(addresses.has('L2 · A1.1'));

  const html = buildStandaloneCounterLabelsHtml({
    storeName: 'Adonai Teste',
    subtitle: 'Balcão 36 bandejas',
    labels: expandCounterLabelsForPrint(mod1Summary.items),
  });
  assert.match(html, /Cupim Especial/);
  assert.match(html, /M1 · L1C1/);
  assert.match(html, /98mm/);
  assert.match(html, /26mm/);
});

test('caps aerial/corner item lists at MAX_COUNTER_LIST_ITEMS and keeps Firestore round-trip valid', () => {
  let c = createCounterPreset36();
  for (let i = 0; i < MAX_COUNTER_LIST_ITEMS + 10; i += 1) {
    c = upsertCounterListItem(c, 'corner_hook', undefined, {
      name: `Gancho Extra ${i}`,
      code: `${4000 + i}`,
      packaging: 'Gancho',
      color: '#991b1b',
    });
  }
  assert.equal(c.corner.hooks.length, MAX_COUNTER_LIST_ITEMS);

  c = addCounterLateralModule(c, 'suinos');

  // Backspacing titles should not snap abruptly during editing...
  c = updateCounterMeta(c, { title: '' });
  c = updateCounterCorner(c, { title: '' });
  c = updateCounterLowerAcrylic(c, { leftTitle: '', rightTitle: '' });
  c = updateCounterModule(c, 'mod_1', { title: '' });
  assert.equal(c.title, '');
  assert.equal(c.corner.title, '');
  assert.equal(c.lowerAcrylic?.leftTitle, '');
  assert.equal(c.lowerAcrylic?.rightTitle, '');
  assert.equal(c.modules[0].title, '');

  // ...and shrinking module dimensions prunes out-of-bounds trays cleanly.
  c = updateCounterModule(c, 'mod_1', { cols: 2, rows: 2 });
  assert.equal(Object.keys(c.modules[0].trays).length, 4);

  // Sanitization & Firestore codec restore safe non-empty strings required by firestore.rules.
  const sanitized = sanitizeButcherCounterForFirestore(c);
  assert.ok(sanitized.title.length >= 1);
  assert.ok(sanitized.corner.title.length >= 1);
  assert.ok((sanitized.lowerAcrylic?.leftTitle || '').length >= 1);
  assert.ok((sanitized.lowerAcrylic?.rightTitle || '').length >= 1);
  assert.ok(sanitized.modules[0].title.length >= 1);

  const baseState = normalizeStoreState({ butcherCounter: c }, 'loja_teste');
  const encoded = encodeStoreForFirestore(baseState, 'loja_teste', 'user_1');
  assert.equal(encoded.butcherCounter?.corner.hooks.length, MAX_COUNTER_LIST_ITEMS);
  assert.equal(encoded.butcherCounter?.corner.baseItems?.length, 3);
  assert.equal(encoded.butcherCounter?.corner.sideModules?.length, 1);
  assert.equal(encoded.butcherCounter?.lowerAcrylic?.sections?.length, 3);
  assert.ok(encoded.butcherCounter?.lowerAcrylic?.enabled);
  const decoded = decodeStoreFromFirestore(encoded, 'loja_teste');
  assert.equal(decoded.butcherCounter?.corner.hooks.length, MAX_COUNTER_LIST_ITEMS);
  assert.equal(decoded.butcherCounter?.corner.baseItems?.length, 3);
  assert.equal(decoded.butcherCounter?.corner.sideModules?.length, 1);
  assert.equal(decoded.butcherCounter?.lowerAcrylic?.sections?.length, 3);
  assert.equal(decoded.butcherCounter?.lowerAcrylic?.leftItems.length, 5);
  assert.equal(decoded.butcherCounter?.lowerAcrylic?.rightItems.length, 5);
});

test('supports left, right, and both-side lateral doors (Porta 1/Porta 2+), 12 cm hooks, and 15-20 cm vertical acrylics with Firestore persistence', () => {
  assert.equal(COUNTER_HOOK_WIDTH_CM, 12);
  assert.equal(clampAcrylicWidthCm(undefined), 18);
  assert.equal(clampAcrylicWidthCm(10), 15);
  assert.equal(clampAcrylicWidthCm(15), 15);
  assert.equal(clampAcrylicWidthCm(20), 20);
  assert.equal(clampAcrylicWidthCm(32), 20);

  let c = createCounterPreset36();
  assert.equal(getCounterLateralSideMode(c), 'right');
  let doors = getCounterLateralDoorsBySide(c);
  assert.equal(doors.left.length, 0);
  assert.equal(doors.right.length, 1);
  assert.equal(doors.right[0].doorNumber, 1);

  // Switch to Left preset
  c = applyCounterLateralSidePreset(c, 'left');
  assert.equal(getCounterLateralSideMode(c), 'left');
  doors = getCounterLateralDoorsBySide(c);
  assert.equal(doors.left.length, 1);
  assert.equal(doors.right.length, 0);
  assert.equal(doors.left[0].doorNumber, 1);

  // Switch to Both sides preset (auto-creates Porta 2 on opposite side)
  c = applyCounterLateralSidePreset(c, 'both');
  assert.equal(getCounterLateralSideMode(c), 'both');
  doors = getCounterLateralDoorsBySide(c);
  assert.equal(doors.left.length, 1);
  assert.equal(doors.right.length, 1);
  assert.equal(doors.left[0].doorNumber, 1);
  assert.equal(doors.right[0].doorNumber, 2);

  // Add Porta 3 explicitly on the left side and update narrow acrylic widths (15-20 cm)
  c = addCounterLateralModule(c, 'custom', 'left');
  doors = getCounterLateralDoorsBySide(c);
  assert.equal(doors.left.length, 2);
  assert.equal(doors.right.length, 1);

  const primarySec = getLowerAcrylicSections(c)[0];
  c = updateCounterAcrylicSection(c, primarySec.id, { widthCm: 15 });
  assert.equal(getLowerAcrylicSections(c)[0].widthCm, 15);

  const porta2 = c.corner.sideModules![0];
  c = updateCounterLateralAcrylicSection(c, porta2.id, porta2.acrylicSections[0].id, { widthCm: 20 });
  assert.equal(c.corner.sideModules![0].acrylicSections[0].widthCm, 20);

  // Verify Firestore round-trip keeps side & widthCm intact
  const state = normalizeStoreState({ butcherCounter: c }, 'loja_portas');
  const encoded = encodeStoreForFirestore(state, 'loja_portas', 'user_1');
  const decoded = decodeStoreFromFirestore(encoded, 'loja_portas');
  assert.equal(decoded.butcherCounter?.corner.side, 'left');
  assert.equal(decoded.butcherCounter?.corner.sideModules?.[0].side, 'right');
  assert.equal(decoded.butcherCounter?.corner.sideModules?.[1].side, 'left');
  assert.equal(decoded.butcherCounter?.lowerAcrylic?.sections?.[0].widthCm, 15);
  assert.equal(decoded.butcherCounter?.corner.sideModules?.[0].acrylicSections[0].widthCm, 20);
});


test('supports left, right, and both-side lateral doors (Porta 1/Porta 2+), 12 cm hooks, and 15-20 cm vertical acrylics with Firestore persistence', () => {
  assert.equal(COUNTER_HOOK_WIDTH_CM, 12);
  assert.equal(clampAcrylicWidthCm(undefined), 18);
  assert.equal(clampAcrylicWidthCm(10), 15);
  assert.equal(clampAcrylicWidthCm(15), 15);
  assert.equal(clampAcrylicWidthCm(20), 20);
  assert.equal(clampAcrylicWidthCm(32), 20);

  let c = createCounterPreset36();
  assert.equal(getCounterLateralSideMode(c), 'right');
  let doors = getCounterLateralDoorsBySide(c);
  assert.equal(doors.left.length, 0);
  assert.equal(doors.right.length, 1);
  assert.equal(doors.right[0].doorNumber, 1);

  // Switch to Left preset
  c = applyCounterLateralSidePreset(c, 'left');
  assert.equal(getCounterLateralSideMode(c), 'left');
  doors = getCounterLateralDoorsBySide(c);
  assert.equal(doors.left.length, 1);
  assert.equal(doors.right.length, 0);
  assert.equal(doors.left[0].doorNumber, 1);

  // Switch to Both sides preset (auto-creates Porta 2 on opposite side)
  c = applyCounterLateralSidePreset(c, 'both');
  assert.equal(getCounterLateralSideMode(c), 'both');
  doors = getCounterLateralDoorsBySide(c);
  assert.equal(doors.left.length, 1);
  assert.equal(doors.right.length, 1);
  assert.equal(doors.left[0].doorNumber, 1);
  assert.equal(doors.right[0].doorNumber, 2);

  // Add Porta 3 explicitly on the left side and update narrow acrylic widths (15-20 cm)
  c = addCounterLateralModule(c, 'custom', 'left');
  doors = getCounterLateralDoorsBySide(c);
  assert.equal(doors.left.length, 2);
  assert.equal(doors.right.length, 1);

  const primarySec = getLowerAcrylicSections(c)[0];
  c = updateCounterAcrylicSection(c, primarySec.id, { widthCm: 15 });
  assert.equal(getLowerAcrylicSections(c)[0].widthCm, 15);

  const porta2 = c.corner.sideModules![0];
  c = updateCounterLateralAcrylicSection(c, porta2.id, porta2.acrylicSections[0].id, { widthCm: 20 });
  assert.equal(c.corner.sideModules![0].acrylicSections[0].widthCm, 20);

  // Verify Firestore round-trip keeps side & widthCm intact
  const state = normalizeStoreState({ butcherCounter: c }, 'loja_portas');
  const encoded = encodeStoreForFirestore(state, 'loja_portas', 'user_1');
  const decoded = decodeStoreFromFirestore(encoded, 'loja_portas');
  assert.equal(decoded.butcherCounter?.corner.side, 'left');
  assert.equal(decoded.butcherCounter?.corner.sideModules?.[0].side, 'right');
  assert.equal(decoded.butcherCounter?.corner.sideModules?.[1].side, 'left');
  assert.equal(decoded.butcherCounter?.lowerAcrylic?.sections?.[0].widthCm, 15);
  assert.equal(decoded.butcherCounter?.corner.sideModules?.[0].acrylicSections[0].widthCm, 20);
});

