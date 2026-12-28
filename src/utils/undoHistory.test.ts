import test from 'node:test';
import assert from 'node:assert/strict';
import { createDefaultStoreState } from '../data/adonaiData';
import { addBoardColumns, addBoardRows } from './boardEditor';
import {
  applyUndoSnapshot,
  captureUndoSnapshot,
  createEmptyHistory,
  pushHistoryEntry,
  stepHistoryRedo,
  stepHistoryUndo,
  WorkspaceUndoSnapshot,
} from './undoHistory';

test('undoHistory pushes, undoes, redoes, and clears future on new branch', () => {
  let stack = createEmptyHistory<WorkspaceUndoSnapshot>(5);
  const s0 = createDefaultStoreState('cachamorra');
  const snap0 = captureUndoSnapshot(s0, 'Adicionar 1 col.');

  const s1 = {
    ...s0,
    boards: {
      ...s0.boards,
      pb: addBoardColumns(s0.boards.pb, 'pb', 'right', 1),
    },
  };
  stack = pushHistoryEntry(stack, snap0);

  const snap1 = captureUndoSnapshot(s1, 'Adicionar 1 prateleira');
  const s2 = {
    ...s1,
    boards: {
      ...s1.boards,
      pb: addBoardRows(s1.boards.pb, 'pb', 'bottom', 1),
    },
  };
  stack = pushHistoryEntry(stack, snap1);

  assert.equal(stack.past.length, 2);
  assert.equal(stack.future.length, 0);
  assert.equal(s2.boards.pb.cols.length, s0.boards.pb.cols.length + 1);
  assert.equal(s2.boards.pb.rows.length, s0.boards.pb.rows.length + 1);

  // Undo shelf addition
  const undo1 = stepHistoryUndo(stack, captureUndoSnapshot(s2, 'Refazer prateleira'));
  assert.ok(undo1.value);
  const afterUndo1 = applyUndoSnapshot(s2, undo1.value!);
  assert.equal(afterUndo1.boards.pb.rows.length, s0.boards.pb.rows.length);
  assert.equal(afterUndo1.boards.pb.cols.length, s0.boards.pb.cols.length + 1);
  assert.equal(undo1.stack.past.length, 1);
  assert.equal(undo1.stack.future.length, 1);

  // Undo column addition
  const undo2 = stepHistoryUndo(undo1.stack, captureUndoSnapshot(afterUndo1, 'Refazer col.'));
  assert.ok(undo2.value);
  const afterUndo2 = applyUndoSnapshot(afterUndo1, undo2.value!);
  assert.equal(afterUndo2.boards.pb.cols.length, s0.boards.pb.cols.length);
  assert.equal(undo2.stack.past.length, 0);
  assert.equal(undo2.stack.future.length, 2);

  // Redo column addition
  const redo1 = stepHistoryRedo(undo2.stack, captureUndoSnapshot(afterUndo2, 'Antes redo'));
  assert.ok(redo1.value);
  const afterRedo1 = applyUndoSnapshot(afterUndo2, redo1.value!);
  assert.equal(afterRedo1.boards.pb.cols.length, s0.boards.pb.cols.length + 1);
  assert.equal(afterRedo1.boards.pb.rows.length, s0.boards.pb.rows.length);

  // New mutation clears future
  const branched = pushHistoryEntry(redo1.stack, captureUndoSnapshot(afterRedo1, 'Novo corte'));
  assert.equal(branched.future.length, 0);
});

test('applyUndoSnapshot preserves live heavy photo assets while reverting board structure', () => {
  const s0 = createDefaultStoreState('padre_miguel');
  const snap0 = captureUndoSnapshot(s0, 'Adicionar coluna');

  const sWithPhoto = {
    ...s0,
    boards: {
      ...s0.boards,
      pb: addBoardColumns(s0.boards.pb, 'pb', 'left', 2),
    },
    photos: {
      ...s0.photos,
      pb: { ...s0.photos.pb, src: 'data:image/jpeg;base64,LIVE_PHOTO' },
    },
    cutSheets: [
      {
        id: 'cs-1',
        code: '5205',
        name: 'Picanha',
        protein: 'Bovinos' as const,
        trayCode: 'B-3',
        trayBadgeLabel: 'B-3',
        unitSpecLabel: '400g',
        unitWeightG: 400,
        pieceCount: 1,
        pieceUnitLabel: 'un',
        netWeightG: 400,
        tareG: 14,
        grossWeightG: 414,
        orientation: 'horizontal' as const,
        photoSrc: 'data:image/jpeg;base64,LIVE_CUT_PHOTO',
        sealTitle: 'Boutique',
        sealPos: 'Top',
        labelTitle: 'Etiqueta',
        labelPos: 'Bottom',
        filmInstruction: 'Filme PVC',
        tareDetail: 'B-3 14g',
      },
    ],
  };

  const reverted = applyUndoSnapshot(sWithPhoto, snap0);
  assert.equal(reverted.boards.pb.cols.length, s0.boards.pb.cols.length);
  assert.equal(reverted.photos.pb.src, 'data:image/jpeg;base64,LIVE_PHOTO');
});

test('undoHistory enforces maxSize cap', () => {
  let stack = createEmptyHistory<string>(3);
  stack = pushHistoryEntry(stack, 'a');
  stack = pushHistoryEntry(stack, 'b');
  stack = pushHistoryEntry(stack, 'c');
  stack = pushHistoryEntry(stack, 'd');
  assert.deepEqual(stack.past, ['b', 'c', 'd']);
});
