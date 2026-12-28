import assert from 'node:assert/strict';
import test from 'node:test';
import { createDefaultStoreState } from '../data/adonaiData';
import { buildCompletedStoreRecord } from './completedStores';
import {
  buildCheckpointRecord,
  buildMemoryCardArchive,
  buildStoreCardSummaries,
  computeArchiveStats,
  parseMemoryCardImport,
  shouldCloudOverwriteLocal,
  trimCheckpointsList,
} from './memoryCard';

test('buildMemoryCardArchive and parseMemoryCardImport round-trip multiple stores, completed records, and doorLabels', () => {
  const cachamorra = createDefaultStoreState('cachamorra');
  cachamorra.osMeta.gerente = 'Marcos G1';
  cachamorra.doorLabels = {
    sourceMode: 'pb',
    quantityMode: 'trays',
    trayCapacities: { 'B-2': 6, 'B-3': 6, 'B-4': 4 },
    logoMode: 'crest',
    osFilterMode: 'ruptura',
  };
  const fakePhoto = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAA==';
  cachamorra.photos.pb = { ...cachamorra.photos.pb, src: fakePhoto };

  const santaCruz = createDefaultStoreState('santa_cruz');
  santaCruz.boards.pb.cells[0][0] = ['Picanha Maturatta', '25807', 'B-3'];

  const completed = buildCompletedStoreRecord(
    { id: 'cachamorra', name: 'Adonai Cachamorra', addr: 'Av. Cachamorra' },
    cachamorra,
    'Jobson',
    'Tudo validado',
    '2026-12-20T12:00:00.000Z'
  );

  const archive = buildMemoryCardArchive({
    lastStoreId: 'santa_cruz',
    crestSrc: fakePhoto,
    customCatalog: [{ c: '9999', n: 'Corte Especial', t: 'B-4', p: 'Bovinos' }],
    stores: { cachamorra, santa_cruz: santaCruz },
    completedRecords: [completed],
    storeUpdatedAt: { cachamorra: 1700000000000, santa_cruz: 1700000500000 },
    exportedAt: '2026-12-20T14:00:00.000Z',
  });

  const stats = computeArchiveStats(archive);
  assert.equal(stats.savedStoreCount, 2);
  assert.equal(stats.completedCount, 1);
  assert.equal(stats.customCatalogCount, 1);
  assert.equal(stats.totalPhotosCount, 1);
  assert.ok(stats.payloadSizeBytes > 500);

  const parsed = parseMemoryCardImport(JSON.stringify(archive), 'cachamorra');
  assert.ok(parsed);
  assert.equal(parsed.kind, 'memory_card');
  if (parsed.kind === 'memory_card') {
    assert.equal(parsed.archive.lastStoreId, 'santa_cruz');
    assert.equal(parsed.archive.stores.cachamorra.photos.pb.src, fakePhoto);
    assert.equal(parsed.archive.stores.cachamorra.doorLabels?.quantityMode, 'trays');
    assert.equal(parsed.archive.stores.cachamorra.doorLabels?.trayCapacities['B-3'], 6);
    assert.equal(parsed.archive.completedRecords[0].snapshot?.photos.pb.src, fakePhoto);
  }
});

test('shouldCloudOverwriteLocal protects dirty edits, pending writes, and strictly newer local timestamps', () => {
  assert.equal(
    shouldCloudOverwriteLocal({
      hasLocalDirtyFlag: true,
      hasPendingCloudWrite: false,
      localUpdatedAtMs: 1000,
      cloudUpdatedAtMs: 50000,
    }),
    false
  );
  assert.equal(
    shouldCloudOverwriteLocal({
      hasLocalDirtyFlag: false,
      hasPendingCloudWrite: true,
      localUpdatedAtMs: 1000,
      cloudUpdatedAtMs: 50000,
    }),
    false
  );
  assert.equal(
    shouldCloudOverwriteLocal({
      hasLocalDirtyFlag: false,
      hasPendingCloudWrite: false,
      localUpdatedAtMs: 100000,
      cloudUpdatedAtMs: 90000,
    }),
    false
  );
  assert.equal(
    shouldCloudOverwriteLocal({
      hasLocalDirtyFlag: false,
      hasPendingCloudWrite: false,
      localUpdatedAtMs: 90000,
      cloudUpdatedAtMs: 100000,
    }),
    true
  );
});

test('trimCheckpointsList enforces auto/manual limits and keeps newest first', () => {
  const baseState = createDefaultStoreState('cachamorra');
  const archive = buildMemoryCardArchive({
    lastStoreId: 'cachamorra',
    crestSrc: null,
    customCatalog: [],
    stores: { cachamorra: baseState },
    completedRecords: [],
  });

  const items = [];
  for (let i = 0; i < 12; i += 1) {
    const chk = buildCheckpointRecord({
      label: `Auto ${i}`,
      kind: 'auto',
      activeStoreId: 'cachamorra',
      archive,
    });
    chk.id = `auto_${i}`;
    chk.createdAt = `2026-12-${String(i + 1).padStart(2, '0')}T10:00:00.000Z`;
    items.push(chk);
  }
  const manual = buildCheckpointRecord({
    label: 'Antes de Imprimir',
    kind: 'manual',
    activeStoreId: 'cachamorra',
    archive,
  });
  manual.id = 'manual_1';
  manual.createdAt = '2026-12-05T10:00:00.000Z';
  items.push(manual);

  const trimmed = trimCheckpointsList(items);
  assert.equal(trimmed.filter((c) => c.kind === 'auto').length, 8);
  assert.equal(trimmed.filter((c) => c.kind === 'manual').length, 1);
  assert.equal(trimmed[0].id, 'auto_11');
});

test('buildStoreCardSummaries summarizes all 13 store slots accurately', () => {
  const cachamorra = createDefaultStoreState('cachamorra');
  const summaries = buildStoreCardSummaries({
    storesCache: { cachamorra },
    storeMeta: {
      cachamorra: { storeId: 'cachamorra', updatedAtMs: 1700000000000, updatedAtIso: '' },
    },
    completedRecords: [],
    loadFallbackStore: (sid) => ({
      state: createDefaultStoreState(sid),
      hasSavedKey: false,
      updatedAtMs: 0,
    }),
  });

  assert.equal(summaries.length, 13);
  const first = summaries.find((s) => s.storeId === 'cachamorra');
  assert.ok(first);
  assert.equal(first.hasCustomSaved, true);
  assert.equal(first.updatedAtMs, 1700000000000);
});
