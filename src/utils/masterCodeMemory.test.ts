import test from 'node:test';
import assert from 'node:assert/strict';
import { BASE_CATALOG } from '../data/adonaiData';
import { MASTER_CODES_META, MASTER_CODES_RAW } from '../data/masterCodes';
import { BoardData, BoardKey, CatalogItem } from '../types';
import {
  classifyMeatProduct,
  getCategoryEmoji,
  inferCounterSectorColor,
  stripRevisarPrefix,
} from './categoryEmoji';
import {
  buildUnifiedMasterMemory,
  filterAndRankMasterMemory,
  getMasterCodeByExact,
  getMasterMemoryStats,
  searchMasterMemory,
} from './masterCodeMemory';
import { lookupProductByCodeQuery } from './realtimeAlerts';

function makeBoards(): Record<BoardKey, BoardData> {
  const blank: BoardData = {
    title: 'Teste',
    badge: 'T',
    theme: 'bov',
    cols: [{ l: 'Col 1', c: '#991b1b', cm: 60, s: 'S1' }],
    rows: [{ n: 'Linha 1', s: 'Topo', b: 0 }],
    cells: [[['Picanha', '5083', 'VÁC']]],
    info: [],
  };
  return { pa: blank, pb: blank, bov: blank, sui: blank, ave: blank };
}

test('MASTER_CODES_RAW preserves all 931 unique numeric PLUs from official PDF', () => {
  assert.equal(MASTER_CODES_RAW.length, 931);
  assert.equal(MASTER_CODES_META.totalRecords, 931);
  assert.equal(MASTER_CODES_META.revisarCount, 237);

  const seen = new Set<string>();
  let revisarCount = 0;
  for (const [code, name] of MASTER_CODES_RAW) {
    assert.match(code, /^\d+$/, `Invalid non-digit code: ${code}`);
    assert.equal(seen.has(code), false, `Duplicate code: ${code}`);
    seen.add(code);
    assert.ok(name.length > 0, `Empty name for code ${code}`);
    if (/^REVISAR\s+/i.test(name)) revisarCount += 1;
  }
  assert.equal(revisarCount, 237);
});

test('classifyMeatProduct assigns accurate categories and emojis for tricky butcher cuts', () => {
  const cases: Array<[string, string, string]> = [
    ['ACEM BOV KG', 'Bovinos', '🐂'],
    ['CORACAO DA ALCATRA FRIBOI KG', 'Bovinos', '🐂'],
    ['PEIXINHO DIANT BDJ KG', 'Bovinos', '🐂'],
    ['ALCATRA SUINA FRESCA KG', 'Suínos', '🐷'],
    ['PICANHA SUINA SEARA ALHO KG', 'Suínos', '🐷'],
    ['ACEM PORC ARROBA KG', 'Suínos', '🐷'],
    ['FILE DE PEITO DE FRANGO KG', 'Aves', '🐔'],
    ['BIFE A MILANESA DE FGO KG', 'Aves', '🐔'],
    ['CARRE DE CORDEIRO KG', 'Cordeiro', '🐑'],
    ['LING TOSCANA SEARA KG', 'Embutidos', '🌭'],
    ['LING DE FGO AURORA KG', 'Embutidos', '🌭'],
    ['BACON PERDIGAO KG', 'Defumados', '🥓'],
    ['TORRESMO ROLO AURORA KG', 'Defumados', '🥓'],
    ['MOELA DE FRANGO KG', 'Miúdos', '🫀'],
    ['CORACAO DE FRANGO BDJ KG', 'Miúdos', '🫀'],
    ['FIGADO BOVINO KG', 'Miúdos', '🫀'],
    ['CHARQUE DIANTEIRO KG', 'Salgados', '🍲'],
    ['FEIJOADA SALGADA KG', 'Salgados', '🍲'],
    ['KIT CHURRASCO ADONAI', 'Kits', '🔥'],
    ['FILE DE CARNE JACARE KG', 'Exóticos', '🐊'],
    ['REVISAR COELHO kg', 'Exóticos', '🐊'],
    ['Pão de Alho', 'Diversos', '⚪'],
    ['Peixes', 'Peixes', '🐟'],
  ];

  for (const [name, expectedCat, expectedEmoji] of cases) {
    const res = classifyMeatProduct(name);
    assert.equal(res.category, expectedCat, `Expected ${name} -> ${expectedCat}, got ${res.category}`);
    assert.equal(res.emoji, expectedEmoji, `Expected ${name} emoji ${expectedEmoji}, got ${res.emoji}`);
  }

  assert.equal(getCategoryEmoji('Bovinos'), '🐂');
  assert.equal(getCategoryEmoji('Cordeiro'), '🐑');
  assert.equal(stripRevisarPrefix('REVISAR ACEM kg').isRevisar, true);
  assert.equal(stripRevisarPrefix('REVISAR ACEM kg').cleanName, 'ACEM kg');
  assert.equal(inferCounterSectorColor('ACEM MOIDO'), '#b45309');
  assert.equal(inferCounterSectorColor('LING TOSCANA'), '#7f1d1d');
  assert.equal(inferCounterSectorColor('COXA E SOBRECOXA'), '#ca8a04');
});

test('buildUnifiedMasterMemory preserves BASE_CATALOG + custom items without losing data and merges 931 PDF codes', () => {
  const custom: CatalogItem = { c: '998877', n: 'Corte Especial da Loja', t: 'VÁC', p: 'Bovinos' };
  const catalog = [...BASE_CATALOG, custom];
  const unified = buildUnifiedMasterMemory(catalog, { baseCatalogCount: BASE_CATALOG.length });
  const stats = getMasterMemoryStats(unified);

  assert.ok(unified.length > BASE_CATALOG.length + 500);
  assert.equal(stats.totalCatalogEntries, catalog.length);
  assert.equal(stats.masterTotal, 931);
  assert.equal(stats.revisarCount, 237);

  // Custom item is preserved intact
  const foundCustom = unified.find((e) => e.c === '998877');
  assert.ok(foundCustom);
  assert.equal(foundCustom.origin, 'custom');
  assert.equal(foundCustom.inUserCatalog, true);

  // PDF-only item is accessible with emoji and clean name
  const foundMaster = unified.find((e) => e.c === '4214');
  assert.ok(foundMaster);
  assert.equal(foundMaster.origin, 'master');
  assert.equal(foundMaster.category, 'Cordeiro');
  assert.equal(foundMaster.emoji, '🐑');
  assert.equal(foundMaster.inUserCatalog, false);

  // REVISAR entry retains flag and original officialName
  const revisarEntry = unified.find((e) => e.c === '1710');
  assert.ok(revisarEntry);
  assert.equal(revisarEntry.isRevisar, true);
  assert.equal(revisarEntry.officialName, 'REVISAR ACEM kg');

  // Exact lookup works
  assert.equal(getMasterCodeByExact('5426')?.name, 'VAL PICANHA BOV BASSI KG');

  // Category and REVISAR filters work
  const revisarOnly = filterAndRankMasterMemory(unified, '', { onlyRevisar: true });
  assert.equal(revisarOnly.length, 237);
  const cordeiroOnly = filterAndRankMasterMemory(unified, '', { categoryFilter: 'Cordeiro' });
  assert.ok(cordeiroOnly.length >= 4);

  // Multi-token accent-insensitive search works
  const picanhaHits = searchMasterMemory('picanha bassi', catalog, { limit: 5 });
  assert.ok(picanhaHits.some((h) => h.c === '1439' || h.c === '5426'));
});

test('lookupProductByCodeQuery pulls master-only PDF codes when includeMasterMemory is enabled', () => {
  const boards = makeBoards();

  // Default keeps catalog+board only
  const off = lookupProductByCodeQuery('4214', BASE_CATALOG, boards, []);
  assert.equal(off.length, 0);

  // Enabled pulls straight from 931 official memory with category emoji
  const on = lookupProductByCodeQuery('4214', BASE_CATALOG, boards, [], {
    includeMasterMemory: true,
  });
  assert.equal(on.length, 1);
  assert.equal(on[0].code, '4214');
  assert.equal(on[0].source, 'master');
  assert.equal(on[0].emoji, '🐑');
  assert.equal(on[0].category, 'Cordeiro');
  assert.equal(on[0].inUserCatalog, false);

  // REVISAR flag propagates to lookup
  const rev = lookupProductByCodeQuery('1710', BASE_CATALOG, boards, [], {
    includeMasterMemory: true,
  });
  assert.equal(rev.length, 1);
  assert.equal(rev[0].isRevisar, true);
  assert.equal(rev[0].emoji, '🐂');
});
