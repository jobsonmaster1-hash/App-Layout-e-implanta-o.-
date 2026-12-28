import assert from 'node:assert/strict';
import test from 'node:test';
import { CatalogItem } from '../types';
import { filterCatalogItems } from './catalogFilter';

const SAMPLE_ITEMS: CatalogItem[] = [
  { c: '1042', n: 'PICANHA BOVINA MATURADA', p: 'Bovinos', t: 'VÁC' },
  { c: '2055', n: 'CORAÇÃO DE ALCATRA', p: 'Bovinos', t: 'B-3' },
  { c: '3108', n: 'COSTELINHA SUÍNA TEMPERADA', p: 'Suínos', t: 'B-4' },
  { c: '---', n: 'MEDALHÃO DE FILÉ MIGNON', p: 'Bovinos', t: 'B-3' },
  { c: '4201', n: 'COXA E SOBRECOXA', p: 'Aves', t: 'B-3' },
];

test('filterCatalogItems filters by accent-insensitive text query', () => {
  const res = filterCatalogItems(SAMPLE_ITEMS, { textQuery: 'coracao' });
  assert.equal(res.length, 1);
  assert.equal(res[0].c, '2055');
});

test('filterCatalogItems filters by partial or missing code query', () => {
  const byDigits = filterCatalogItems(SAMPLE_ITEMS, { codeQuery: '104' });
  assert.deepEqual(
    byDigits.map((i) => i.c),
    ['1042']
  );

  const byMissing = filterCatalogItems(SAMPLE_ITEMS, { codeQuery: '---' });
  assert.deepEqual(
    byMissing.map((i) => i.n),
    ['MEDALHÃO DE FILÉ MIGNON']
  );
});

test('filterCatalogItems combines text, code, proteinFilter, and filterMode together', () => {
  const combined = filterCatalogItems(SAMPLE_ITEMS, {
    textQuery: 'suina',
    codeQuery: '31',
    proteinFilter: 'Suínos',
    filterMode: 'all',
  });
  assert.equal(combined.length, 1);
  assert.equal(combined[0].c, '3108');

  const uncodedBov = filterCatalogItems(SAMPLE_ITEMS, {
    textQuery: 'medalhao',
    filterMode: 'uncoded',
    proteinFilter: 'Bovinos',
  });
  assert.equal(uncodedBov.length, 1);
  assert.equal(uncodedBov[0].c, '---');
});
