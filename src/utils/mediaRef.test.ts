import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildMediaRef,
  collectMediaIdsFromRawStoreDoc,
  computeMediaId,
  extractMediaIdFromRef,
  extractMimeTypeFromDataUrl,
  hydrateRawStoreDocMedia,
  transformStoreMediaAsync,
} from './mediaRef';
import { normalizeStoreState } from './storeNormalize';

test('mediaRef computes valid deterministic IDs and builds/parses refs', () => {
  const sample = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/';
  const id1 = computeMediaId(sample);
  const id2 = computeMediaId(sample);
  assert.equal(id1, id2);
  assert.match(id1, /^[a-zA-Z0-9_-]{1,128}$/);

  const ref = buildMediaRef(id1);
  assert.equal(extractMediaIdFromRef(ref), id1);
  assert.equal(extractMediaIdFromRef('data:image/png;base64,abc'), null);
  assert.equal(extractMimeTypeFromDataUrl('data:image/png;base64,abc'), 'image/png');
  assert.equal(extractMimeTypeFromDataUrl('data:image/webp;base64,abc'), 'image/webp');
  assert.equal(extractMimeTypeFromDataUrl(sample), 'image/jpeg');
});

test('transformStoreMediaAsync and hydrateRawStoreDocMedia round-trip store media refs', async () => {
  const base = normalizeStoreState(null, 'cachamorra');
  const dataUrl = 'data:image/jpeg;base64,AAABBBCCCDDD';
  base.photos.pb.src = dataUrl;
  base.bookExtras = [
    {
      id: 'ex1',
      src: dataUrl,
      title: 'Foto 1',
      category: 'Depois',
      caption: 'Balcão',
      createdAt: '2026-12-21T00:00:00.000Z',
    },
  ];

  const mapped = await transformStoreMediaAsync(base, async (url) =>
    buildMediaRef(computeMediaId(url))
  );
  const expectedId = computeMediaId(dataUrl);
  const expectedRef = buildMediaRef(expectedId);

  assert.equal(mapped.photos.pb.src, expectedRef);
  assert.equal(mapped.bookExtras?.[0]?.src, expectedRef);

  const collected = collectMediaIdsFromRawStoreDoc(mapped);
  assert.deepEqual(collected, [expectedId]);

  const hydrated = hydrateRawStoreDocMedia(
    mapped,
    new Map([[expectedId, dataUrl]])
  ) as typeof mapped;
  assert.equal(hydrated.photos.pb.src, dataUrl);
  assert.equal(hydrated.bookExtras?.[0]?.src, dataUrl);
});
