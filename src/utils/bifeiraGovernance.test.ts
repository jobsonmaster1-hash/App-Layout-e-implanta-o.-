import assert from 'node:assert/strict';
import test from 'node:test';
import { BASE_CATALOG, DEF_BOARDS } from '../data/adonaiData';
import {
  buildEightDoorBifeiraBoard,
  extractBoardDoors,
  formatBifeiraCommunicationBrief,
  formatSlotAddress,
  validateBifeiraGovernance,
  validateSingleCellPlacement,
} from './bifeiraGovernance';

test('buildEightDoorBifeiraBoard enforces 8 doors x 2 positions (16 fronts) and 6 lines with zero conflicts', () => {
  const board = buildEightDoorBifeiraBoard('Padre Miguel');
  const report = validateBifeiraGovernance(board, BASE_CATALOG);

  assert.equal(report.doorCount, 8);
  assert.equal(report.totalCols, 16);
  assert.equal(report.totalRows, 6);
  assert.equal(report.totalSlots, 96);
  assert.equal(report.occupiedSlots, 96);
  assert.equal(report.isEightDoorTwoPosModel, true);
  assert.equal(report.hasSixStandardLines, true);
  assert.equal(report.overCapacityDoorCount, 0);
  assert.equal(report.vacOutsideBaseCount, 0);
  assert.equal(report.nonVacInBaseCount, 0);
  assert.equal(report.emptySlotCount, 0);
  assert.equal(report.pendingCodeCount, 0);
  assert.equal(report.conflicts.length, 0);

  assert.equal(
    formatSlotAddress(board, 0, 0).fullAddress,
    'Porta 1 · A — Linha 1 (Topo)'
  );
  assert.equal(
    formatSlotAddress(board, 2, 5).fullAddress,
    'Porta 3 · B — Linha 3 (Cinturão)'
  );
  assert.equal(
    formatSlotAddress(board, 5, 15).fullAddress,
    'Porta 8 · B — Linha 6 (Base)'
  );
});

test('validateBifeiraGovernance detects VAC placed in Line 1 (Topo), non-VAC in Base, and >2 positions per door', () => {
  const board = buildEightDoorBifeiraBoard('Padre Miguel');
  // Place VAC in L1 (Topo) -> error
  board.cells[0][0] = ['Picanha Maturatta', '4343', 'VÁC'];
  // Place B-3 in L6 (Base) -> warn
  board.cells[5][1] = ['Bife Contra Filé', '4828', 'B-3'];
  // Leave slot empty -> warn
  board.cells[1][2] = ['Vazio', '---', 'B-3'];

  const cellConflict = validateSingleCellPlacement(
    board,
    0,
    0,
    ['Picanha Maturatta', '4343', 'VÁC'],
    BASE_CATALOG
  );
  assert.equal(cellConflict[0]?.type, 'VAC_OUTSIDE_BASE');
  assert.equal(cellConflict[0]?.severity, 'error');
  assert.equal(cellConflict[0]?.address, 'Porta 1 · A — Linha 1 (Topo)');

  const report = validateBifeiraGovernance(board, BASE_CATALOG);
  assert.equal(report.vacOutsideBaseCount, 1);
  assert.equal(report.nonVacInBaseCount, 1);
  assert.equal(report.emptySlotCount, 1);
  assert.equal(report.errorCount, 1);

  // Also check legacy 20-col Prancha B door capacity flags (>2 positions in P15..P19)
  const pbReport = validateBifeiraGovernance(DEF_BOARDS.pb, BASE_CATALOG);
  const { doors } = extractBoardDoors(DEF_BOARDS.pb);
  assert.equal(doors.length, 6);
  assert.ok(pbReport.overCapacityDoorCount > 0);
  assert.ok(
    pbReport.conflicts.some((c) => c.type === 'DOOR_CAPACITY_EXCEEDED')
  );
});

test('formatBifeiraCommunicationBrief outputs door-by-line grid, packaging breakdown, and butcher checklist', () => {
  const board = buildEightDoorBifeiraBoard('Padre Miguel');
  const brief = formatBifeiraCommunicationBrief(
    board,
    'Adonai Supermercados Padre Miguel',
    BASE_CATALOG
  );

  assert.match(brief, /PADRE MIGUEL/);
  assert.match(brief, /8 portas · 16 frentes\/linha × 6 linhas/);
  assert.match(brief, /Porta 1 · A — Linha 1 \(Topo\)/);
  assert.match(brief, /Porta 8 · B — Linha 6 \(Base\)/);
  assert.match(brief, /RESUMO DE OCUPAÇÃO E FRENTES POR EMBALAGEM/);
  assert.match(brief, /CHECKLIST CURTO DE REPOSIÇÃO \/ AUDITORIA/);
});
