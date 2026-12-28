import { MASTER_CODES_META, MASTER_CODES_RAW } from '../data/masterCodes';
import { CatalogItem } from '../types';
import {
  classifyMeatProduct,
  detectTrayFromProductName,
  inferCounterSectorColor,
  MEAT_CATEGORIES,
  MEAT_CATEGORY_ORDER,
  MeatCategory,
  normalizeCategoryText,
} from './categoryEmoji';
import { isPendingBoardCode } from './summaryMetrics';

export type MasterEntryOrigin =
  | 'catalog'
  | 'custom'
  | 'master'
  | 'catalog+master'
  | 'custom+master';

export interface MasterMemoryEntry {
  /** Código PLU original preservado. */
  c: string;
  /** Nome de exibição (curado/customizado quando existir, senão nome limpo do PDF). */
  n: string;
  /** Embalagem padrão sugerida. */
  t: string;
  /** Grupo compatível com `CatalogItem.p`. */
  p: 'Bovinos' | 'Suínos' | 'Aves' | 'Diversos';
  /** Categoria rica (inclui Cordeiro, Embutidos, Defumados, Miúdos, Salgados, Kits, Peixes, Exóticos). */
  category: MeatCategory;
  /** Emoji da categoria. */
  emoji: string;
  /** Cor de setor sugerida no balcão. */
  sectorColor: string;
  /** Nome original literal do PDF oficial (931 registros), quando presente. */
  officialName?: string;
  /** Indica se o registro oficial no PDF está prefixado com "REVISAR ". */
  isRevisar: boolean;
  /** Origem consolidada do registro. */
  origin: MasterEntryOrigin;
  /** `true` quando já faz parte do catálogo ativo (base ou customizado). */
  inUserCatalog: boolean;
}

export interface MasterMemoryCategoryCount {
  category: MeatCategory;
  label: string;
  shortLabel: string;
  emoji: string;
  count: number;
}

export interface MasterMemoryStats {
  totalUnified: number;
  totalCatalogEntries: number;
  masterTotal: number;
  masterOnlyCount: number;
  matchedCount: number;
  revisarCount: number;
  byCategory: MasterMemoryCategoryCount[];
}

export { MASTER_CODES_META };

const MASTER_BY_CODE = new Map<string, { code: string; name: string }>();
const MASTER_LIST: Array<{ code: string; name: string }> = MASTER_CODES_RAW.map(([code, name]) => {
  const entry = { code: code.trim(), name: name.trim() };
  MASTER_BY_CODE.set(entry.code.toUpperCase(), entry);
  return entry;
});

export function getMasterCodeByExact(code: string): { code: string; name: string } | undefined {
  const key = String(code || '').trim().toUpperCase();
  if (!key || isPendingBoardCode(key)) return undefined;
  return MASTER_BY_CODE.get(key);
}

/**
 * Unifica o catálogo ativo (`catalog`, que inclui `BASE_CATALOG` + itens customizados da loja)
 * com os 931 códigos oficiais do PDF, SEM perder ou sobrescrever nenhum item existente.
 */
export function buildUnifiedMasterMemory(
  catalog: CatalogItem[],
  options: { baseCatalogCount?: number } = {}
): MasterMemoryEntry[] {
  const baseCount = options.baseCatalogCount ?? catalog.length;
  const result: MasterMemoryEntry[] = [];
  const seenCodes = new Set<string>();
  const seenNameTray = new Set<string>();

  catalog.forEach((item, idx) => {
    const code = String(item.c || '').trim() || '---';
    const name = String(item.n || '').trim();
    const tray = String(item.t || 'B-3').trim() || 'B-3';
    const codeUp = code.toUpperCase();
    const isPending = isPendingBoardCode(code);
    const official = !isPending ? MASTER_BY_CODE.get(codeUp) : undefined;
    const isCustom = idx >= baseCount;

    const classified = classifyMeatProduct(name, item.p);
    // Se o registro oficial começa com REVISAR e ainda não há revisão explícita no catálogo, preserva alerta informativo.
    const officialRevisar = official ? classifyMeatProduct(official.name).isRevisar : false;

    if (!isPending) seenCodes.add(codeUp);
    seenNameTray.add(`${normalizeCategoryText(name)}|${normalizeCategoryText(tray)}`);

    result.push({
      c: code,
      n: name,
      t: tray,
      p: classified.proteinGroup,
      category: classified.category,
      emoji: classified.emoji,
      sectorColor: inferCounterSectorColor(name, classified.category),
      officialName: official?.name,
      isRevisar: classified.isRevisar || officialRevisar,
      origin: official
        ? isCustom
          ? 'custom+master'
          : 'catalog+master'
        : isCustom
          ? 'custom'
          : 'catalog',
      inUserCatalog: true,
    });
  });

  for (const row of MASTER_LIST) {
    const codeUp = row.code.toUpperCase();
    if (seenCodes.has(codeUp)) continue;
    seenCodes.add(codeUp);

    const classified = classifyMeatProduct(row.name);
    const tray = detectTrayFromProductName(row.name);
    result.push({
      c: row.code,
      n: classified.cleanName || row.name,
      t: tray,
      p: classified.proteinGroup,
      category: classified.category,
      emoji: classified.emoji,
      sectorColor: inferCounterSectorColor(classified.cleanName || row.name, classified.category),
      officialName: row.name,
      isRevisar: classified.isRevisar,
      origin: 'master',
      inUserCatalog: false,
    });
  }

  return result;
}

export function getMasterMemoryStats(entries: MasterMemoryEntry[]): MasterMemoryStats {
  const counts = new Map<MeatCategory, number>();
  let totalCatalogEntries = 0;
  let masterOnlyCount = 0;
  let matchedCount = 0;
  let revisarCount = 0;

  for (const entry of entries) {
    counts.set(entry.category, (counts.get(entry.category) || 0) + 1);
    if (entry.inUserCatalog) totalCatalogEntries += 1;
    else masterOnlyCount += 1;
    if (entry.origin === 'catalog+master' || entry.origin === 'custom+master') matchedCount += 1;
    if (entry.isRevisar) revisarCount += 1;
  }

  const byCategory: MasterMemoryCategoryCount[] = MEAT_CATEGORY_ORDER.map((category) => {
    const meta = MEAT_CATEGORIES[category];
    return {
      category,
      label: meta.label,
      shortLabel: meta.shortLabel,
      emoji: meta.emoji,
      count: counts.get(category) || 0,
    };
  }).filter((item) => item.count > 0);

  return {
    totalUnified: entries.length,
    totalCatalogEntries,
    masterTotal: MASTER_LIST.length,
    masterOnlyCount,
    matchedCount,
    revisarCount,
    byCategory,
  };
}

export interface SearchMasterMemoryOptions {
  categoryFilter?: MeatCategory | 'ALL';
  onlyRevisar?: boolean;
  onlyMaster?: boolean;
  onlyUserCatalog?: boolean;
  limit?: number;
}

export function scoreMemoryMatch(
  query: string,
  code: string,
  name: string,
  officialName?: string,
  categoryLabel?: string
): number {
  const qNorm = normalizeCategoryText(query);
  if (!qNorm) return 1;

  const cNorm = normalizeCategoryText(code);
  const nNorm = normalizeCategoryText(name);
  const oNorm = normalizeCategoryText(officialName || '');
  const catNorm = normalizeCategoryText(categoryLabel || '');
  const isPending = isPendingBoardCode(code);

  if (cNorm === qNorm && !isPending) return 1000;
  if (!isPending && cNorm.startsWith(qNorm)) return 820 - Math.min(cNorm.length, 20);
  if (cNorm.includes(qNorm)) return 640 - Math.min(cNorm.indexOf(qNorm), 20);
  if (nNorm.startsWith(qNorm)) return 460;
  if (oNorm && oNorm.startsWith(qNorm)) return 430;
  if (nNorm.includes(qNorm)) return 320 - Math.min(nNorm.indexOf(qNorm), 80);
  if (oNorm && oNorm.includes(qNorm)) return 280 - Math.min(oNorm.indexOf(qNorm), 80);

  const tokens = qNorm.split(/\s+/).filter(Boolean);
  if (tokens.length > 1) {
    const haystack = `${cNorm} ${nNorm} ${oNorm} ${catNorm}`;
    if (tokens.every((tok) => haystack.includes(tok))) {
      return 240;
    }
  } else if (catNorm.includes(qNorm)) {
    return 180;
  }

  return 0;
}

export function filterAndRankMasterMemory(
  entries: MasterMemoryEntry[],
  query: string,
  options: SearchMasterMemoryOptions = {}
): MasterMemoryEntry[] {
  const categoryFilter = options.categoryFilter ?? 'ALL';
  const onlyRevisar = Boolean(options.onlyRevisar);
  const onlyMaster = Boolean(options.onlyMaster);
  const onlyUserCatalog = Boolean(options.onlyUserCatalog);
  const limit = options.limit;
  const qTrim = String(query || '').trim();

  const scored: Array<{ entry: MasterMemoryEntry; score: number }> = [];

  for (const entry of entries) {
    if (categoryFilter !== 'ALL' && entry.category !== categoryFilter) continue;
    if (onlyRevisar && !entry.isRevisar) continue;
    if (onlyMaster && entry.inUserCatalog) continue;
    if (onlyUserCatalog && !entry.inUserCatalog) continue;

    if (!qTrim) {
      scored.push({ entry, score: entry.inUserCatalog ? 10 : 1 });
      continue;
    }

    const catMeta = MEAT_CATEGORIES[entry.category];
    const baseScore = scoreMemoryMatch(
      qTrim,
      entry.c,
      entry.n,
      entry.officialName,
      `${entry.category} ${catMeta.label}`
    );
    if (baseScore <= 0) continue;

    // Desempate sutil favorecendo itens já curados no catálogo ativo da loja
    const boost = entry.inUserCatalog ? 15 : 0;
    scored.push({ entry, score: baseScore + boost });
  }

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.entry.n.localeCompare(b.entry.n, 'pt-BR');
  });

  const ordered = scored.map((s) => s.entry);
  return typeof limit === 'number' && limit > 0 ? ordered.slice(0, limit) : ordered;
}

export function searchMasterMemory(
  query: string,
  catalog: CatalogItem[],
  options: SearchMasterMemoryOptions & { baseCatalogCount?: number } = {}
): MasterMemoryEntry[] {
  const unified = buildUnifiedMasterMemory(catalog, {
    baseCatalogCount: options.baseCatalogCount,
  });
  return filterAndRankMasterMemory(unified, query, options);
}

/** Converte uma entrada da memória unificada em `CatalogItem` pronto para fixar no catálogo da loja. */
export function masterEntryToCatalogItem(entry: MasterMemoryEntry): CatalogItem {
  return {
    c: entry.c,
    n: entry.n,
    t: entry.t,
    p: entry.p,
  };
}
