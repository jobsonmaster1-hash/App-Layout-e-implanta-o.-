import assert from 'node:assert/strict';
import test from 'node:test';
import { DEF_BOARDS, trayClass } from '../data/adonaiData';
import {
  addBoardColumn,
  addBoardColumns,
  addBoardRow,
  addBoardRows,
  clampBatchCount,
  deleteBoardColumnAt,
  deleteBoardRowAt,
  duplicateBoardColumn,
  duplicateBoardRow,
  fillBoardColumn,
  insertBoardColumnAt,
  insertBoardColumnsAt,
  insertBoardRowAt,
  insertBoardRowsAt,
  moveBoardColumn,
  moveBoardRow,
  removeBoardColumn,
  removeBoardColumns,
  removeBoardRow,
  removeBoardRows,
  syncBifeiraFromPranchaB,
  syncPranchaBFromBifeira,
  updateBoardCell,
  updateBoardCol,
  updateBoardRow,
} from './boardEditor';

test('addBoardColumn adds a column on the left and right edges preserving row lengths', () => {
  const pb = DEF_BOARDS.pb;
  const origCols = pb.cols.length;

  const addedLeft = addBoardColumn(pb, 'pb', 'left');
  assert.equal(addedLeft.cols.length, origCols + 1);
  assert.equal(addedLeft.cols[0].s, 'Esq.');
  assert.equal(addedLeft.cols[0].c, pb.cols[0].c);
  assert.equal(addedLeft.cols[1].s, pb.cols[0].s);
  addedLeft.cells.forEach((row) => {
    assert.equal(row.length, origCols + 1);
    assert.deepEqual(row[0], ['Vazio', '---', 'B-3']);
  });

  const addedRight = addBoardColumn(pb, 'pb', 'right');
  assert.equal(addedRight.cols.length, origCols + 1);
  assert.equal(addedRight.cols[origCols].s, `F${origCols + 1}`);
  assert.equal(addedRight.cols[origCols].c, pb.cols[origCols - 1].c);
  addedRight.cells.forEach((row) => {
    assert.equal(row.length, origCols + 1);
    assert.deepEqual(row[origCols], ['Vazio', '---', 'B-3']);
  });
});

test('removeBoardColumn removes from left or right and protects minimum of 2 columns', () => {
  const pb = DEF_BOARDS.pb;
  const leftRes = removeBoardColumn(pb, 'left');
  assert.equal(leftRes.removed, true);
  assert.equal(leftRes.board.cols.length, pb.cols.length - 1);
  assert.equal(leftRes.board.cols[0].s, pb.cols[1].s);

  const rightRes = removeBoardColumn(pb, 'right');
  assert.equal(rightRes.removed, true);
  assert.equal(rightRes.board.cols.length, pb.cols.length - 1);
  assert.equal(rightRes.board.cols[rightRes.board.cols.length - 1].s, pb.cols[pb.cols.length - 2].s);

  const tinyBoard = {
    ...pb,
    cols: pb.cols.slice(0, 2),
    cells: pb.cells.map((r) => r.slice(0, 2)),
  };
  assert.equal(removeBoardColumn(tinyBoard, 'left').removed, false);
  assert.equal(removeBoardColumn(tinyBoard, 'right').removed, false);
});

test('addBoardRow and removeBoardRow add/remove shelves at top and bottom with min 2 guard', () => {
  const pb = DEF_BOARDS.pb;
  const origRows = pb.rows.length;

  const addedTop = addBoardRow(pb, 'pb', 'top');
  assert.equal(addedTop.rows.length, origRows + 1);
  assert.equal(addedTop.rows[0].n, 'PRAT. SUP.');
  assert.equal(addedTop.cells[0].length, pb.cols.length);

  const addedBottom = addBoardRow(pb, 'pb', 'bottom');
  assert.equal(addedBottom.rows.length, origRows + 1);
  assert.equal(addedBottom.rows[origRows].n, `PRAT. ${origRows + 1}`);
  assert.equal(addedBottom.cells[origRows].length, pb.cols.length);

  const remTop = removeBoardRow(addedTop, 'top');
  assert.equal(remTop.removed, true);
  assert.equal(remTop.board.rows.length, origRows);
  assert.equal(remTop.board.rows[0].n, pb.rows[0].n);

  const remBottom = removeBoardRow(addedBottom, 'bottom');
  assert.equal(remBottom.removed, true);
  assert.equal(remBottom.board.rows.length, origRows);
  assert.equal(remBottom.board.rows[origRows - 1].n, pb.rows[origRows - 1].n);

  const tinyBoard = {
    ...pb,
    rows: pb.rows.slice(0, 2),
    cells: pb.cells.slice(0, 2),
  };
  assert.equal(removeBoardRow(tinyBoard, 'top').removed, false);
  assert.equal(removeBoardRow(tinyBoard, 'bottom').removed, false);
});

test('insertBoardRowAt, moveBoardRow, duplicateBoardRow, deleteBoardRowAt and insertBoardColumnAt work cleanly', () => {
  const pb = DEF_BOARDS.pb;

  const insCol = insertBoardColumnAt(pb, 'pb', 0, 0);
  assert.equal(insCol.cols.length, pb.cols.length + 1);
  assert.deepEqual(insCol.cells[0][0], ['Vazio', '---', 'B-3']);

  const insRow = insertBoardRowAt(pb, 'pb', 2, 1);
  assert.equal(insRow.rows.length, pb.rows.length + 1);
  assert.equal(insRow.rows[3].s, 'EXTRA');

  const moved = moveBoardRow(pb, 1, -1);
  assert.equal(moved.moved, true);
  assert.equal(moved.nextIndex, 0);
  assert.equal(moved.board.rows[0].s, pb.rows[1].s);

  const dup = duplicateBoardRow(pb, 0);
  assert.equal(dup.rows.length, pb.rows.length + 1);
  assert.deepEqual(dup.cells[1], dup.cells[0]);

  const del = deleteBoardRowAt(dup, 1);
  assert.equal(del.removed, true);
  assert.equal(del.board.rows.length, pb.rows.length);
});

test('batch 1..10 column and row operations work for all 4 directions and clamp properly', () => {
  assert.equal(clampBatchCount(0), 1);
  assert.equal(clampBatchCount(15), 10);

  const pb = DEF_BOARDS.pb;
  const plus5Left = addBoardColumns(pb, 'pb', 'left', 5);
  assert.equal(plus5Left.cols.length, pb.cols.length + 5);
  assert.equal(plus5Left.cells[0].length, pb.cols.length + 5);
  assert.equal(new Set(plus5Left.cols.map((c) => c.s)).size, plus5Left.cols.length);

  const plus10Right = addBoardColumns(pb, 'pb', 'right', 10);
  assert.equal(plus10Right.cols.length, pb.cols.length + 10);
  assert.equal(new Set(plus10Right.cols.map((c) => c.s)).size, plus10Right.cols.length);

  const remRight = removeBoardColumns(plus10Right, 'right', 10);
  assert.equal(remRight.removedCount, 10);
  assert.equal(remRight.board.cols.length, pb.cols.length);

  const remLeftClamped = removeBoardColumns(
    { ...pb, cols: pb.cols.slice(0, 4), cells: pb.cells.map((r) => r.slice(0, 4)) },
    'left',
    8
  );
  assert.equal(remLeftClamped.removedCount, 2);
  assert.equal(remLeftClamped.board.cols.length, 2);

  const plus4Top = addBoardRows(pb, 'pb', 'top', 4);
  assert.equal(plus4Top.rows.length, pb.rows.length + 4);
  assert.equal(plus4Top.cells.length, pb.rows.length + 4);

  const plus3Bottom = addBoardRows(pb, 'pb', 'bottom', 3);
  assert.equal(plus3Bottom.rows.length, pb.rows.length + 3);

  const remBottom = removeBoardRows(plus3Bottom, 'bottom', 3);
  assert.equal(remBottom.removedCount, 3);
  assert.equal(remBottom.board.rows.length, pb.rows.length);

  const ins3Cols = insertBoardColumnsAt(pb, 'pb', 1, 1, 3);
  assert.equal(ins3Cols.cols.length, pb.cols.length + 3);

  const ins4Rows = insertBoardRowsAt(pb, 'pb', 1, 0, 4);
  assert.equal(ins4Rows.rows.length, pb.rows.length + 4);
});

test('syncBifeiraFromPranchaB and syncPranchaBFromBifeira mirror layout and contents bidirectionally', () => {
  const editedPb = addBoardColumns(DEF_BOARDS.pb, 'pb', 'right', 3);
  editedPb.cells[0][0] = ['Picanha Teste', '9999', 'VÁC'];

  const syncedBov = syncBifeiraFromPranchaB(editedPb);
  assert.equal(syncedBov.cols.length, editedPb.cols.length);
  assert.equal(syncedBov.rows.length, editedPb.rows.length);
  assert.deepEqual(syncedBov.cells[0][0], ['Picanha Teste', '9999', 'VÁC']);
  assert.equal(syncedBov.theme, 'theme-bov');
  assert.ok(syncedBov.title.includes(`${editedPb.cols.length} Colunas`));

  syncedBov.cells[1][2] = ['Fraldinha Sinc', '8888', 'B-4'];
  const backToPb = syncPranchaBFromBifeira(syncedBov, editedPb);
  assert.equal(backToPb.title, editedPb.title);
  assert.deepEqual(backToPb.cells[1][2], ['Fraldinha Sinc', '8888', 'B-4']);

  const expandedBov = addBoardColumns(DEF_BOARDS.pb, 'bov', 'right', 2);
  const syncedFromDefaultTitle = syncPranchaBFromBifeira(expandedBov, DEF_BOARDS.pb);
  assert.ok(!syncedFromDefaultTitle.title.includes('= 20'));
  assert.ok(syncedFromDefaultTitle.title.includes('22 Frentes'));
});

test('trayClass keeps B-2 red (b2), B-3 blue (b3), and KIT yellow (kit) consistently in every column and row', () => {
  assert.equal(trayClass('B-2', 0, 12, 'pb'), 'b2');
  assert.equal(trayClass('B-2', 3, 16, 'pb'), 'b2');
  assert.equal(trayClass('B-2', 5, 19, 'pb'), 'b2');
  assert.equal(trayClass('B-2', 3, 16, 'bov'), 'b2');
  assert.equal(trayClass('B-3', 5, 17, 'pb'), 'b3');
  assert.equal(trayClass('KIT', 5, 14, 'pb'), 'kit');
  assert.equal(trayClass('ATM', 0, 16, 'pb'), 'atm');
  assert.equal(trayClass('VÁC', 5, 0, 'pb'), 'vac');
});

test('pure cell, column, and row mutation helpers leave original board untouched', () => {
  const pb = DEF_BOARDS.pb;
  const origFirst = [...pb.cells[0][0]];

  const updatedCell = updateBoardCell(pb, 0, 0, ['Alcatra Teste', '7777', 'B-3']);
  assert.deepEqual(updatedCell.cells[0][0], ['Alcatra Teste', '7777', 'B-3']);
  assert.deepEqual(pb.cells[0][0], origFirst);

  const filledCol = fillBoardColumn(pb, 1, ['Coxão Mole', '4444', 'B-2']);
  filledCol.cells.forEach((row) => assert.deepEqual(row[1], ['Coxão Mole', '4444', 'B-2']));
  assert.notDeepEqual(pb.cells[0][1], ['Coxão Mole', '4444', 'B-2']);

  const movedCol = moveBoardColumn(pb, 0, 1);
  assert.equal(movedCol.moved, true);
  assert.equal(movedCol.nextIndex, 1);
  assert.equal(movedCol.board.cols[1].s, pb.cols[0].s);

  const dupCol = duplicateBoardColumn(pb, 0, 'pb');
  assert.equal(dupCol.cols.length, pb.cols.length + 1);
  assert.equal(dupCol.cols[1].s, `${pb.cols[0].s}*`);

  const delCol = deleteBoardColumnAt(dupCol, 1, 'pb');
  assert.equal(delCol.removed, true);
  assert.equal(delCol.board.cols.length, pb.cols.length);

  const editedCol = updateBoardCol(pb, 0, { ...pb.cols[0], l: 'Frente Nova', cm: 20 });
  assert.equal(editedCol.cols[0].l, 'Frente Nova');
  assert.equal(pb.cols[0].l !== 'Frente Nova', true);

  const editedRow = updateBoardRow(pb, 0, { n: 'PRAT. TOPO', s: 'TOPO', b: 1 });
  assert.equal(editedRow.rows[0].n, 'PRAT. TOPO');
  assert.equal(editedRow.rows[0].b, 1);
});

