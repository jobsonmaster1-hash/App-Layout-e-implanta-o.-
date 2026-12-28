import { CatalogItem } from '../types';
import { isMissingOrPendingCode } from './summaryMetrics';

export interface CatalogFilterCriteria {
  textQuery?: string;
  codeQuery?: string;
  filterMode?: 'all' | 'uncoded';
  proteinFilter?: string;
}

export function normalizeCatalogSearchText(value: string): string {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
}

export function filterCatalogItems(
  items: CatalogItem[],
  criteria: CatalogFilterCriteria
): CatalogItem[] {
  const filterMode = criteria.filterMode ?? 'all';
  const proteinFilter = criteria.proteinFilter ?? 'ALL';
  const textQ = normalizeCatalogSearchText(criteria.textQuery ?? '');
  const codeQ = normalizeCatalogSearchText(criteria.codeQuery ?? '');

  return items.filter((item) => {
    if (filterMode === 'uncoded' && !isMissingOrPendingCode(item.c)) {
      return false;
    }
    if (proteinFilter !== 'ALL' && item.p !== proteinFilter) {
      return false;
    }

    const codeNorm = normalizeCatalogSearchText(item.c);
    if (codeQ && !codeNorm.includes(codeQ)) {
      return false;
    }

    if (textQ) {
      const nameNorm = normalizeCatalogSearchText(item.n);
      const proteinNorm = normalizeCatalogSearchText(item.p);
      const trayNorm = normalizeCatalogSearchText(item.t);
      const matchesText =
        nameNorm.includes(textQ) ||
        proteinNorm.includes(textQ) ||
        trayNorm.includes(textQ) ||
        (!codeQ && codeNorm.includes(textQ));
      if (!matchesText) {
        return false;
      }
    }

    return true;
  });
}
