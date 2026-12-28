import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeStoreState, safeParseCustomCatalog } from './storeNormalize';

test('normalizeStoreState repairs partial legacy store payloads without throwing', () => {
  const partial = {
    boards: {
      pb: {
        title: 'Custom PB',
        cols: [
          { l: 'Bifeira', s: 'F1', c: '#0e223d', cm: 50 },
          { l: 'Bifeira', s: 'F2', c: '#0e223d', cm: 50 },
        ],
        rows: [
          { n: 'PRAT. 1', s: 'TOPO' },
          { n: 'BASE', s: 'BASE', b: 1 },
        ],
        cells: [[['Bife Mignon', '5123', 'B-3']], [['Alcatra', '5112', 'B-3'], ['Patinho', '5100', 'B-3']]],
      },
    },
    osMeta: {
      gerente: 'Marcos',
    },
  };

  const normalized = normalizeStoreState(partial, 'cachamorra');
  assert.equal(normalized.boards.pb.title, 'Custom PB');
  assert.equal(normalized.boards.pb.cells[0].length, 2);
  assert.deepEqual(normalized.boards.pb.cells[0][1], ['Vazio', '---', 'B-3']);
  assert.ok(normalized.boards.sui.cols.length > 0);
  assert.ok(normalized.photos.pb);
  assert.equal(normalized.photos.pb.stretchX, 1);
  assert.equal(normalized.osMeta.gerente, 'Marcos');
  assert.equal(normalized.osMeta.pereciveis, '');
  assert.equal(normalized.osSource, 'pb');
  assert.ok(normalized.osTasks.length > 0);
});

test('safeParseCustomCatalog handles corrupted JSON and filters invalid entries', () => {
  assert.deepEqual(safeParseCustomCatalog('{bad json'), []);
  assert.deepEqual(safeParseCustomCatalog(null), []);
  const valid = safeParseCustomCatalog(
    JSON.stringify([
      { c: '123', n: 'Picanha Extra', t: 'B-3', p: 'Bovinos' },
      { invalid: true },
    ])
  );
  assert.equal(valid.length, 1);
  assert.equal(valid[0].n, 'Picanha Extra');
});

test('normalizeStoreState preserves explicit boardFrames additions and removals (including empty)', () => {
  const legacy = normalizeStoreState({ osMeta: { gerente: 'Ana' } }, 'cachamorra');
  assert.equal(legacy.boardFrames?.bov?.length, 2);

  const clearedBov = normalizeStoreState({ boardFrames: { bov: [] } }, 'cachamorra');
  assert.equal(clearedBov.boardFrames?.bov?.length, 0);

  const addedPb = normalizeStoreState(
    {
      boardFrames: {
        pb: [
          { id: 'q1', title: 'Quadro A', subtitle: '', photo: { src: null } },
          { id: 'q2', title: 'Quadro B', subtitle: '', photo: { src: null } },
          { id: 'q3', title: 'Quadro C', subtitle: '', photo: { src: null } },
        ],
      },
    },
    'cachamorra'
  );
  assert.equal(addedPb.boardFrames?.pb?.length, 3);
});

test('normalizeStoreState preserves modular boardLayout flags, guards all-false, and preserves edited board info', () => {
  const modular = normalizeStoreState(
    {
      boardLayout: {
        pb: { showPhoto: true, showSummary: false, showGrid: false },
        pa: { showPhoto: false, showSummary: false, showGrid: false },
      },
      boards: {
        pb: {
          title: 'Prancha B • Cortes Bovinos',
          badge: '18 Frentes',
          theme: 'theme-bov',
          cols: [{ l: 'Bifeira', s: 'F1', c: '#0e223d', cm: 50 }],
          rows: [{ n: 'PRAT. 1', s: 'TOPO' }],
          cells: [[['Picanha', '5110', 'VÁC']]],
          info: [['Zona A', 'Cortes Especiais', '5110', 'VÁC']],
        },
      },
    },
    'cachamorra'
  );

  assert.deepEqual(modular.boardLayout?.pb, {
    showPhoto: true,
    showSummary: false,
    showGrid: false,
  });
  // All-false guard falls back to all-true default
  assert.deepEqual(modular.boardLayout?.pa, {
    showPhoto: true,
    showSummary: true,
    showGrid: true,
  });
  assert.deepEqual(modular.boards.pb.info, [['Zona A', 'Cortes Especiais', '5110', 'VÁC']]);
  assert.equal(modular.bovSyncWithPb, true);
  assert.equal(modular.boards.bov.cols.length, modular.boards.pb.cols.length);
  assert.deepEqual(modular.boards.bov.cells, modular.boards.pb.cells);
});

test('normalizeStoreState keeps Bifeira synced with Prancha B by default and respects explicit bovSyncWithPb false', () => {
  const synced = normalizeStoreState(null, 'cachamorra');
  assert.equal(synced.bovSyncWithPb, true);
  assert.equal(synced.boards.bov.cols.length, synced.boards.pb.cols.length);
  assert.deepEqual(synced.boards.bov.cells, synced.boards.pb.cells);

  const unlinked = normalizeStoreState(
    {
      bovSyncWithPb: false,
      boards: {
        bov: {
          title: 'Bifeira Customizada',
          badge: '2 Cols',
          theme: 'theme-bov',
          cols: [
            { l: 'Esq', s: 'F1', c: '#0e223d', cm: 50 },
            { l: 'Dir', s: 'F2', c: '#0e223d', cm: 50 },
          ],
          rows: [
            { n: 'PRAT. 1', s: 'TOPO' },
            { n: 'BASE', s: 'BASE', b: 1 },
          ],
          cells: [
            [['Alcatra', '5112', 'B-3'], ['Patinho', '5100', 'B-3']],
            [['Fraldinha', '5115', 'VÁC'], ['Maminha', '5120', 'VÁC']],
          ],
        },
      },
    },
    'cachamorra'
  );
  assert.equal(unlinked.bovSyncWithPb, false);
  assert.equal(unlinked.boards.bov.cols.length, 2);
  assert.notEqual(unlinked.boards.bov.cols.length, unlinked.boards.pb.cols.length);
});

test('normalizeStoreState assigns unique OS numbers per store and keeps osTasks synced with pb edits', () => {
  const vg = normalizeStoreState(null, 'vargem_grande');
  const vp = normalizeStoreState(null, 'vargem_pequena');
  assert.notEqual(vg.osMeta.num, vp.osMeta.num);

  const customStore = normalizeStoreState(
    {
      osSource: 'pb',
      osTasks: [{ zone: 'Old', code: '9999', name: 'Old Cut', tray: 'B-3', fronts: 1, meta: '', resp: '', status: 'Pendente' }],
    },
    'padre_miguel'
  );
  assert.ok(customStore.osTasks.some((t) => t.code === '4828'));
  assert.ok(!customStore.osTasks.some((t) => t.code === '9999'));
  assert.equal('bookTitle' in customStore, false);
  assert.equal('completion' in customStore, false);
});



