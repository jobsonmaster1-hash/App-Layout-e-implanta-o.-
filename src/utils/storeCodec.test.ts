import assert from 'node:assert/strict';
import test from 'node:test';
import { createDefaultStoreState } from '../data/adonaiData';
import { buildCompletedStoreRecord } from './completedStores';
import {
  decodeStoreFromFirestore,
  encodeStoreForFirestore,
  reconcileStoreCompletion,
  stripUndefinedDeep,
} from './storeCodec';
import { normalizeStoreState } from './storeNormalize';

function hasNestedArray(value: unknown): boolean {
  if (!Array.isArray(value)) {
    if (value && typeof value === 'object') {
      return Object.values(value).some(hasNestedArray);
    }
    return false;
  }
  return value.some((item) => Array.isArray(item) || hasNestedArray(item));
}

function findUndefinedPaths(value: unknown, path = 'root'): string[] {
  if (value === undefined) return [path];
  if (Array.isArray(value)) {
    return value.flatMap((item, idx) => findUndefinedPaths(item, `${path}[${idx}]`));
  }
  if (value && typeof value === 'object') {
    const paths: string[] = [];
    for (const [k, v] of Object.entries(value)) {
      paths.push(...findUndefinedPaths(v, `${path}.${k}`));
    }
    return paths;
  }
  return [];
}

test('encodeStoreForFirestore produces native non-nested structures and round-trips losslessly', () => {
  const initial = createDefaultStoreState('cachamorra');
  initial.boards.pb.cells[0][0] = ['Picanha Grill', '1042', 'VÁC'];
  initial.bookTitle = 'Book Cachamorra';
  initial.bookNotes = { pb: 'Frente alinhada com 20 portas' };

  const encoded = encodeStoreForFirestore(initial, 'cachamorra', 'user_123');
  assert.equal(hasNestedArray(encoded), false);
  assert.deepEqual(findUndefinedPaths(encoded), []);
  assert.equal(encoded.ownerId, 'user_123');
  assert.equal(encoded.storeId, 'cachamorra');
  assert.equal(encoded.mediaClipped, false);

  const decoded = decodeStoreFromFirestore(encoded, 'cachamorra');
  assert.deepEqual(decoded.boards.pb.cells[0][0], ['Picanha Grill', '1042', 'VÁC']);
  assert.equal(decoded.bookTitle, 'Book Cachamorra');
  assert.equal(decoded.bookNotes?.pb, 'Frente alinhada com 20 portas');
});

test('encodeStoreForFirestore strips all undefined fields including normalized cutSheets and optional maps', () => {
  const normalized = normalizeStoreState(undefined, 'cachamorra');
  normalized.cutSheets = normalized.cutSheets?.map((cs) => ({
    ...cs,
    orientationManual: undefined,
    thickness: undefined,
  }));
  normalized.bookNotes = { pb: undefined, bov: 'Nota válida' };
  normalized.osChecks = { valid_key: true, stale_key: undefined as unknown as boolean };

  const encoded = encodeStoreForFirestore(normalized, 'cachamorra', 'user_123');
  assert.deepEqual(findUndefinedPaths(encoded), []);
  assert.equal('orientationManual' in encoded.cutSheets[0], false);
  assert.equal('pb' in encoded.bookNotes, false);
  assert.equal(encoded.bookNotes.bov, 'Nota válida');
  assert.equal('stale_key' in encoded.osChecks, false);
  assert.equal(encoded.osChecks.valid_key, true);
});

test('stripUndefinedDeep removes undefined keys and NaN while preserving non-plain sentinels', () => {
  class FakeFieldValue {
    readonly _methodName = 'FieldValue.serverTimestamp';
  }
  const sentinel = new FakeFieldValue();
  const cleaned = stripUndefinedDeep({
    a: 1,
    b: undefined,
    c: Number.NaN,
    nested: { ok: 'yes', missing: undefined },
    list: [1, undefined, { x: 2, y: undefined }],
    updatedAt: sentinel,
  });
  assert.equal('b' in cleaned, false);
  assert.equal(cleaned.c, 0);
  assert.deepEqual(cleaned.nested, { ok: 'yes' });
  assert.deepEqual(cleaned.list, [1, { x: 2 }]);
  assert.equal(cleaned.updatedAt, sentinel);
});

test('encodeStoreForFirestore clips oversized base64 images to stay safely below Firestore 1 MiB limit and decode preserves local media', () => {
  const initial = createDefaultStoreState('barrinha');
  const hugePhoto = `data:image/jpeg;base64,${'A'.repeat(950_000)}`;
  initial.photos.pb = { ...initial.photos.pb, src: hugePhoto, zoom: 1.4 };

  const encoded = encodeStoreForFirestore(initial, 'barrinha', 'user_123');
  assert.equal(encoded.mediaClipped, true);
  assert.equal(encoded.photos.pb.src, null);
  assert.equal(encoded.photos.pb.zoom, 1.4);

  const decodedWithLocal = decodeStoreFromFirestore(encoded, 'barrinha', initial);
  assert.equal(decodedWithLocal.photos.pb.src, hugePhoto);
  assert.equal(decodedWithLocal.photos.pb.zoom, 1.4);

  const cleared = createDefaultStoreState('barrinha');
  cleared.photos.pb = { ...cleared.photos.pb, src: null };
  const encodedCleared = encodeStoreForFirestore(cleared, 'barrinha', 'user_123');
  assert.equal(encodedCleared.mediaClipped, false);
  const decodedCleared = decodeStoreFromFirestore(encodedCleared, 'barrinha', initial);
  assert.equal(decodedCleared.photos.pb.src, null);
});

test('reconcileStoreCompletion keeps storeState.completion aligned with completedRecords', () => {
  const state = createDefaultStoreState('cachamorra');
  state.completion = {
    completed: true,
    completedAt: '2026-01-01T10:00:00.000Z',
    completedBy: 'Jobson',
    notes: 'OK',
  };

  const reopened = reconcileStoreCompletion(state, 'cachamorra', []);
  assert.equal(reopened.completion?.completed, false);

  const rec = buildCompletedStoreRecord(
    { id: 'cachamorra', name: 'Cachamorra', addr: 'Av Cachamorra' },
    state,
    'Jobson',
    'Concluída',
    '2026-01-01T10:00:00.000Z'
  );
  const freshState = createDefaultStoreState('cachamorra');
  const syncedCompleted = reconcileStoreCompletion(freshState, 'cachamorra', [rec]);
  assert.equal(syncedCompleted.completion?.completed, true);
  assert.equal(syncedCompleted.completion?.completedBy, 'Jobson');
});

test('encodeStoreForFirestore preserves doorLabels config and OSTask.id without undefined values', () => {
  const state = createDefaultStoreState('cachamorra');
  state.osTasks = [
    {
      id: 'man_abc',
      zone: 'Geral',
      code: '---',
      name: 'Repor Picanha',
      tray: 'B-3',
      fronts: 1,
      meta: '5 bdj',
      resp: 'Lucas',
      status: 'Ruptura',
      manual: true,
    },
  ];
  state.doorLabels = {
    sourceMode: 'pb',
    quantityMode: 'trays',
    trayCapacities: { 'B-2': 6, 'B-3': 6, 'B-4': 4 },
    customOverrides: { 'pb|5123|BIFE MIGNON|B-3': 9 },
    prepOverrides: {},
    logoMode: 'crest',
    customLogoSrc: null,
    osFilterMode: 'ruptura',
  };

  const encoded = encodeStoreForFirestore(state, 'cachamorra', 'user_123');
  assert.deepEqual(findUndefinedPaths(encoded), []);
  assert.equal(encoded.doorLabels?.quantityMode, 'trays');
  assert.equal(encoded.doorLabels?.trayCapacities['B-3'], 6);
  assert.equal(encoded.doorLabels?.osFilterMode, 'ruptura');
  assert.equal(encoded.osTasks[0]?.id, 'man_abc');

  const decoded = decodeStoreFromFirestore(encoded, 'cachamorra');
  assert.equal(decoded.doorLabels?.quantityMode, 'trays');
  assert.equal(decoded.doorLabels?.trayCapacities['B-3'], 6);
  assert.equal(decoded.doorLabels?.osFilterMode, 'ruptura');
});

test('encodeStoreForFirestore preserves butcher schedule and production fields in osMeta and osTasks', () => {
  const state = createDefaultStoreState('cachamorra');
  state.osMeta = {
    ...state.osMeta,
    beefDate: '2026-12-25',
    startTime: '06:00',
    endTime: '11:30',
  };
  state.osTasks = [
    {
      id: 'task_1',
      zone: 'Bifeira F1',
      code: '5123',
      name: 'Bife Mignon',
      tray: 'B-3',
      fronts: 2,
      meta: '4 kg',
      beefDate: '2026-12-26',
      producedQty: '4,5 kg',
      resp: 'Lucas',
      status: 'Em Produção',
    },
  ];

  const encoded = encodeStoreForFirestore(state, 'cachamorra', 'user_123');
  assert.deepEqual(findUndefinedPaths(encoded), []);
  assert.equal(encoded.osMeta.beefDate, '2026-12-25');
  assert.equal(encoded.osMeta.startTime, '06:00');
  assert.equal(encoded.osMeta.endTime, '11:30');
  assert.equal(encoded.osTasks[0]?.beefDate, '2026-12-26');
  assert.equal(encoded.osTasks[0]?.producedQty, '4,5 kg');

  const decoded = decodeStoreFromFirestore(encoded, 'cachamorra');
  assert.equal(decoded.osMeta.beefDate, '2026-12-25');
  assert.equal(decoded.osMeta.startTime, '06:00');
  assert.equal(decoded.osMeta.endTime, '11:30');
  const mignon = decoded.osTasks.find((t) => t.code === '5123');
  assert.equal(mignon?.beefDate, '2026-12-26');
  assert.equal(mignon?.producedQty, '4,5 kg');
});

test('encodeStoreForFirestore sanitizes legacy invalid osSource and satisfies firestore.rules constraints for cachamorra', () => {
  const state = normalizeStoreState(null, 'cachamorra');
  (state as { osSource: string }).osSource = 'legacy_invalid';
  if (state.butcherCounter) {
    state.butcherCounter = {
      ...state.butcherCounter,
      title: '   ',
      subtitle: 'S'.repeat(160),
      notes: '   ',
      lowerAcrylic: {
        enabled: true,
        leftTitle: '',
        rightTitle: 'T'.repeat(90),
        leftItems: Array.from({ length: 25 }, (_, i) => ({
          id: `l_${i}`,
          name: `Frango ${i}`,
          code: String(100 + i),
          packaging: 'Cuba Acrílico',
          color: '#ca8a04',
        })),
        rightItems: [],
      },
    };
  }

  const encoded = encodeStoreForFirestore(state, 'cachamorra', 'M9F3lxqyIqdXtWG5ad21ivGgkFI3');
  assert.equal(encoded.osSource, 'pb');
  assert.deepEqual(findUndefinedPaths(encoded), []);
  assert.equal(hasNestedArray(encoded), false);

  const bc = encoded.butcherCounter;
  assert.ok(bc);
  assert.ok(bc.title.length >= 1 && bc.title.length <= 90);
  assert.ok(bc.subtitle.length <= 120);
  assert.equal('notes' in bc, false);
  assert.ok(Number.isInteger(bc.scalesCount) && bc.scalesCount >= 1 && bc.scalesCount <= 8);
  assert.ok(bc.aerialBays.length <= 6);
  assert.ok(bc.modules.length >= 1 && bc.modules.length <= 8);
  assert.ok(bc.lowerAcrylic);
  assert.ok(bc.lowerAcrylic.leftTitle.length >= 1 && bc.lowerAcrylic.leftTitle.length <= 64);
  assert.ok(bc.lowerAcrylic.rightTitle.length >= 1 && bc.lowerAcrylic.rightTitle.length <= 64);
  assert.ok(bc.lowerAcrylic.leftItems.length <= 20);
  assert.ok(bc.corner.title.length >= 1 && bc.corner.title.length <= 64);
  assert.ok(bc.corner.hooks.length <= 40);
  assert.ok(bc.corner.cubas.length <= 40);
  assert.ok((encoded.islands?.length ?? 0) <= 30);
});

