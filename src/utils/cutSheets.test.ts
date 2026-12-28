import test from 'node:test';
import assert from 'node:assert/strict';
import { BASE_CATALOG, DEF_BOARDS } from '../data/adonaiData';
import {
  applyBulkB3B4Tare,
  applyTraySelectionToSheet,
  buildCutSheetFromCatalogItem,
  buildCutSheetFromInput,
  formatKgLabel,
  formatTrayTareDetail,
  inferCutOrientation,
  normalizeCutSheets,
  OFFICIAL_CUT_SHEET_TEMPLATES,
  syncCutSheetsFromBoard,
} from './cutSheets';

test('OFFICIAL_CUT_SHEET_TEMPLATES matches the 5 official Adonai PDF models', () => {
  assert.equal(OFFICIAL_CUT_SHEET_TEMPLATES.length, 5);
  const ancho = OFFICIAL_CUT_SHEET_TEMPLATES[0];
  assert.equal(ancho.code, '4829');
  assert.equal(ancho.netWeightG, 240);
  assert.equal(ancho.tareG, 14);
  assert.equal(ancho.grossWeightG, 254);
  assert.equal(ancho.orientation, 'vertical');

  const contra = OFFICIAL_CUT_SHEET_TEMPLATES[1];
  assert.equal(contra.code, '4828');
  assert.equal(contra.thickness, '2,5 cm');
  assert.equal(contra.grossWeightG, 389);

  const chorizo = OFFICIAL_CUT_SHEET_TEMPLATES[2];
  assert.equal(chorizo.code, '4830');
  assert.equal(chorizo.orientation, 'horizontal');
  assert.equal(chorizo.netWeightG, 675);

  const alcatra = OFFICIAL_CUT_SHEET_TEMPLATES[3];
  assert.equal(alcatra.code, '5112');
  assert.equal(alcatra.thickness, 'aprox. 1,5 cm');
  assert.equal(alcatra.netWeightG, 434);

  const baby = OFFICIAL_CUT_SHEET_TEMPLATES[4];
  assert.equal(baby.code, '5113');
  assert.equal(baby.grossWeightG, 614);
});

test('buildCutSheetFromCatalogItem and syncCutSheetsFromBoard create store-specific sheets without duplicates', () => {
  const alcatraItem = BASE_CATALOG.find((x) => x.c === '5112');
  assert.ok(alcatraItem);
  const sheet = buildCutSheetFromCatalogItem(alcatraItem);
  assert.equal(sheet.name, 'BIFE DE ALCATRA');
  assert.equal(sheet.grossWeightG, 448);

  const initial = normalizeCutSheets(undefined);
  assert.equal(initial.length, 5);

  const { nextSheets, addedCount } = syncCutSheetsFromBoard(
    initial,
    DEF_BOARDS.pb,
    'pb',
    BASE_CATALOG
  );
  assert.ok(addedCount > 10);
  assert.equal(nextSheets.length, initial.length + addedCount);

  const secondPass = syncCutSheetsFromBoard(nextSheets, DEF_BOARDS.pb, 'pb', BASE_CATALOG);
  assert.equal(secondPass.addedCount, 0);
});

test('Medalhão de Alcatra and Medalhão de Mignon resolve consistently to medallions layout with 5 medallions', () => {
  assert.equal(inferCutOrientation('Medalhão Alcatra', 'B-2'), 'medallions');
  assert.equal(inferCutOrientation('Medalhão Mignon', 'B-2'), 'medallions');
  assert.equal(inferCutOrientation('Medalhão Extra Limpo', 'ATM'), 'medallions');

  const alc = buildCutSheetFromInput({ code: '5115', name: 'Medalhão Alcatra', trayCode: 'B-2', protein: 'Bovinos' });
  const mig = buildCutSheetFromInput({ code: '5122', name: 'Medalhão Mignon', trayCode: 'B-2', protein: 'Bovinos' });
  assert.equal(alc.orientation, 'medallions');
  assert.equal(mig.orientation, 'medallions');
  assert.equal(alc.pieceCount, 5);
  assert.equal(mig.pieceCount, 5);
  assert.equal(alc.pieceUnitLabel, 'medalhões');
  assert.equal(mig.pieceUnitLabel, 'medalhões');

  // Legacy saved Medalhão sheets from earlier versions upgrade cleanly to medallions
  const migrated = normalizeCutSheets([
    { id: 'old_alc', code: '5115', name: 'MEDALHÃO ALCATRA', orientation: 'horizontal' },
    { id: 'old_mig', code: '5122', name: 'MEDALHÃO MIGNON', orientation: 'vertical' },
  ]);
  assert.equal(migrated[0].orientation, 'medallions');
  assert.equal(migrated[1].orientation, 'medallions');
});

test('B3 and B4 support 12g tare option and bulk toggling while keeping gross weight and tareDetail synchronized', () => {
  const b3Sheet = buildCutSheetFromInput({ code: '9001', name: 'BIFE TESTE B3', trayCode: 'B-3' });
  const b4Sheet = buildCutSheetFromInput({ code: '9002', name: 'CORTE TESTE B4', trayCode: 'B-4' });
  const b2Sheet = buildCutSheetFromInput({ code: '9003', name: 'CORTE TESTE B2', trayCode: 'B-2' });

  const b3With12 = applyTraySelectionToSheet(b3Sheet, 'B-3', 12);
  assert.equal(b3With12.trayCode, 'B-3');
  assert.equal(b3With12.tareG, 12);
  assert.equal(b3With12.grossWeightG, b3Sheet.netWeightG + 12);
  assert.match(b3With12.tareDetail, /TARA PADRÃO B3: 12 g/);

  const b4With12 = applyTraySelectionToSheet(b4Sheet, 'B-4', 12);
  assert.equal(b4With12.trayCode, 'B-4');
  assert.equal(b4With12.tareG, 12);
  assert.equal(b4With12.grossWeightG, b4Sheet.netWeightG + 12);
  assert.match(b4With12.tareDetail, /TARA PADRÃO B4: 12 g/);

  assert.match(formatTrayTareDetail('B-3', 14), /padrão 14 g/);

  const bulk12 = applyBulkB3B4Tare([b3Sheet, b4Sheet, b2Sheet], '12g');
  assert.equal(bulk12[0].tareG, 12);
  assert.equal(bulk12[1].tareG, 12);
  assert.equal(bulk12[2].tareG, 10); // B-2 unaffected

  const bulkStd = applyBulkB3B4Tare(bulk12, 'standard');
  assert.equal(bulkStd[0].tareG, 14);
  assert.equal(bulkStd[1].tareG, 18);
  assert.equal(bulkStd[2].tareG, 10);
});

test('normalizeCutSheets respects explicit empty arrays for per-store autonomy and formatKgLabel formats weights', () => {
  assert.deepEqual(normalizeCutSheets([]), []);
  assert.equal(formatKgLabel(240), '0,240 kg');
  assert.equal(formatKgLabel(675), '0,675 kg');
});

