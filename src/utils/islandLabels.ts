import { IslandItem, IslandUnit, IslandZoneKey } from '../types';
import {
  LABEL_HEIGHT_MM,
  LABEL_PAGE_HEIGHT_MM,
  LABEL_PAGE_MARGIN_MM,
  LABEL_PAGE_WIDTH_MM,
  LABEL_WIDTH_MM,
  LABELS_PER_A4_PAGE,
} from './doorLabels';
import {
  cleanIslandDisplayTitle,
  getIslandDimensions,
  getIslandNumber,
  getZoneLabel,
} from './islands';
import { getSectorContrastText } from './sectorColors';

export type IslandLabelZoneFilter = 'all' | 'cab_1' | 'lado_a' | 'lado_b' | 'cab_2' | 'aerea' | 'aerea_b';

export interface IslandLabelItem {
  id: string;
  islandId: string;
  islandNumber: number;
  islandTitle: string;
  islandColor: string;
  zone: Exclude<IslandZoneKey, 'pontas'>;
  zoneLabel: string;
  bayIndex?: number;
  laneCode: string;
  shortAddress: string;
  name: string;
  code: string;
  isPendingCode: boolean;
  tray: string;
  qty: string;
  prepNote: string;
  effectiveCount: number;
}

export interface IslandLabelsSummary {
  items: IslandLabelItem[];
  islandCount: number;
  totalItems: number;
  pendingCodeCount: number;
  totalCopies: number;
  byTray: Record<string, number>;
  byZone: Record<string, number>;
}

export interface ExpandedIslandPrintLabel {
  uid: string;
  sourceId: string;
  copyIndex: number;
  copyTotal: number;
  islandNumber: number;
  islandTitle: string;
  islandColor: string;
  shortAddress: string;
  name: string;
  code: string;
  isPendingCode: boolean;
  tray: string;
  qty: string;
  prepNote: string;
}

function normalizeSearch(value: string): string {
  return (value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function isIslandCodePending(code?: string): boolean {
  const c = (code || '').trim();
  if (!c) return true;
  if (c === '-' || c === '--' || c === '---' || c === '*') return true;
  if (/^\*+$/.test(c)) return true;
  if (/criar/i.test(c)) return true;
  return false;
}

function formatIslandNum(num: number): string {
  return String(num).padStart(2, '0');
}

function computeLaneCode(
  zone: Exclude<IslandZoneKey, 'pontas'>,
  bayIndex: number | undefined,
  itemIndexInSlot: number
): string {
  const seq = itemIndexInSlot + 1;
  if (zone === 'cab_1') return `C${seq}`;
  if (zone === 'cab_2') return `D${seq}`;
  const bayNum = (bayIndex ?? 0) + 1;
  if (zone === 'lado_a') return `A${bayNum}.${seq}`;
  if (zone === 'lado_b') return `B${bayNum}.${seq}`;
  if (zone === 'aerea') return `PA${bayNum}.${seq}`;
  return `PB${bayNum}.${seq}`;
}

function formatSlotCaption(
  zone: Exclude<IslandZoneKey, 'pontas'>,
  island: IslandUnit,
  bayIndex: number | undefined
): string {
  if (zone === 'cab_1' || zone === 'cab_2') {
    return getZoneLabel(zone, island);
  }
  const bayNum = (bayIndex ?? 0) + 1;
  if (zone === 'lado_a') return `Lado A · Vão A${bayNum}`;
  if (zone === 'lado_b') return `Lado B · Vão B${bayNum}`;
  if (zone === 'aerea') return `Prat. Central · PA${bayNum}`;
  return `Prat. Central · PB${bayNum}`;
}

function resolveEffectiveZone(item: IslandItem): Exclude<IslandZoneKey, 'pontas'> {
  if (item.zone === 'pontas') return 'cab_1';
  return item.zone;
}

export function buildSynchronizedIslandLabels(options: {
  islands: IslandUnit[];
  islandFilterId?: string;
  zoneFilter?: IslandLabelZoneFilter;
  trayFilter?: string;
  onlyPendingCode?: boolean;
  searchQuery?: string;
  qtyOverrides?: Record<string, number>;
}): IslandLabelsSummary {
  const {
    islands,
    islandFilterId = 'all',
    zoneFilter = 'all',
    trayFilter = 'all',
    onlyPendingCode = false,
    searchQuery = '',
    qtyOverrides = {},
  } = options;

  const q = normalizeSearch(searchQuery);
  const normTrayFilter = trayFilter && trayFilter !== 'all' ? trayFilter.trim().toUpperCase() : '';
  const allItems: IslandLabelItem[] = [];
  const includedIslandIds = new Set<string>();
  const byTray: Record<string, number> = {};
  const byZone: Record<string, number> = {};
  let pendingCodeCount = 0;

  islands.forEach((island, islandIdx) => {
    if (islandFilterId !== 'all' && island.id !== islandFilterId) return;

    const dims = getIslandDimensions(island);
    const num = getIslandNumber(island, islandIdx);
    const numStr = formatIslandNum(num);
    const cleanTitle = cleanIslandDisplayTitle(island.title) || `Ilha ${numStr}`;
    const islandColor = (island.color || '#0369a1').trim();

    // Group items identically to IslandsView blueprint ordering:
    // Cabeça C -> Lado A (A1..An) -> Prateleira Face A (PA1..PAn) -> Prateleira Face B (PB1..PBn) -> Lado B (B1..Bn) -> Cabeça D
    const buckets: Array<{
      zone: Exclude<IslandZoneKey, 'pontas'>;
      bayIndex?: number;
      items: IslandItem[];
    }> = [];

    if (dims.hasHead1) {
      buckets.push({
        zone: 'cab_1',
        items: island.items.filter((it) => resolveEffectiveZone(it) === 'cab_1'),
      });
    }

    const collectByBay = (zone: 'lado_a' | 'lado_b' | 'aerea' | 'aerea_b') => {
      for (let b = 0; b < dims.baysPerSide; b += 1) {
        const list = island.items.filter((it) => {
          if (resolveEffectiveZone(it) !== zone) return false;
          const rawBay = typeof it.bayIndex === 'number' && Number.isFinite(it.bayIndex) ? it.bayIndex : 0;
          const clampedBay = Math.max(0, Math.min(dims.baysPerSide - 1, Math.floor(rawBay)));
          return clampedBay === b;
        });
        if (list.length > 0) {
          buckets.push({ zone, bayIndex: b, items: list });
        }
      }
    };

    collectByBay('lado_a');
    if (dims.hasAerial) {
      collectByBay('aerea');
      collectByBay('aerea_b');
    }
    collectByBay('lado_b');

    if (dims.hasHead2) {
      buckets.push({
        zone: 'cab_2',
        items: island.items.filter((it) => resolveEffectiveZone(it) === 'cab_2'),
      });
    }

    buckets.forEach(({ zone, bayIndex, items }) => {
      if (zoneFilter !== 'all' && zone !== zoneFilter) return;

      items.forEach((item, idxInSlot) => {
        const laneCode = computeLaneCode(zone, bayIndex, idxInSlot);
        const shortAddress = `I${numStr} · ${laneCode}`;
        const codeRaw = (item.code || '').trim();
        const isPendingCode = isIslandCodePending(codeRaw);
        const tray = (item.tray || 'PCT').trim().toUpperCase();
        const qty = (item.qty || '').trim();
        const slotCaption = formatSlotCaption(zone, island, bayIndex);
        const prepNote = qty ? `${slotCaption} • ${qty}` : slotCaption;
        const zoneLabel = getZoneLabel(zone, island);

        if (normTrayFilter && tray !== normTrayFilter) return;
        if (onlyPendingCode && !isPendingCode) return;

        if (q) {
          const haystack = normalizeSearch(
            `${shortAddress} ilha ${num} ${cleanTitle} ${zoneLabel} ${slotCaption} ${item.name} ${codeRaw} ${tray} ${qty}`
          );
          if (!haystack.includes(q)) return;
        }

        const override = qtyOverrides[item.id];
        const effectiveCount =
          typeof override === 'number' && Number.isFinite(override)
            ? Math.max(0, Math.min(50, Math.round(override)))
            : 1;

        includedIslandIds.add(island.id);
        if (isPendingCode) pendingCodeCount += 1;
        byTray[tray] = (byTray[tray] || 0) + 1;
        byZone[zone] = (byZone[zone] || 0) + 1;

        allItems.push({
          id: item.id,
          islandId: island.id,
          islandNumber: num,
          islandTitle: cleanTitle,
          islandColor,
          zone,
          zoneLabel,
          bayIndex,
          laneCode,
          shortAddress,
          name: (item.name || '').trim() || 'Produto s/ nome',
          code: isPendingCode ? 'PEND.' : codeRaw,
          isPendingCode,
          tray,
          qty,
          prepNote,
          effectiveCount,
        });
      });
    });
  });

  const totalCopies = allItems.reduce((acc, it) => acc + it.effectiveCount, 0);

  return {
    items: allItems,
    islandCount: includedIslandIds.size,
    totalItems: allItems.length,
    pendingCodeCount,
    totalCopies,
    byTray,
    byZone,
  };
}

export function expandIslandLabelsForPrint(
  items: IslandLabelItem[]
): ExpandedIslandPrintLabel[] {
  const expanded: ExpandedIslandPrintLabel[] = [];
  items.forEach((item) => {
    const count = Math.max(0, Math.round(item.effectiveCount));
    for (let i = 0; i < count; i += 1) {
      expanded.push({
        uid: `${item.id}#${i + 1}`,
        sourceId: item.id,
        copyIndex: i + 1,
        copyTotal: count,
        islandNumber: item.islandNumber,
        islandTitle: item.islandTitle,
        islandColor: item.islandColor,
        shortAddress: item.shortAddress,
        name: item.name,
        code: item.code,
        isPendingCode: item.isPendingCode,
        tray: item.tray,
        qty: item.qty,
        prepNote: item.prepNote,
      });
    }
  });
  return expanded;
}

export function paginateIslandLabelsForA4(
  labels: ExpandedIslandPrintLabel[],
  perPage: number = LABELS_PER_A4_PAGE
): ExpandedIslandPrintLabel[][] {
  if (!labels.length) return [];
  const safePerPage = Math.max(1, perPage);
  const pages: ExpandedIslandPrintLabel[][] = [];
  for (let i = 0; i < labels.length; i += safePerPage) {
    pages.push(labels.slice(i, i + safePerPage));
  }
  return pages;
}

function escapeHtml(str: string): string {
  return (str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildStandaloneIslandLabelsHtml(options: {
  storeName: string;
  subtitle: string;
  labels: ExpandedIslandPrintLabel[];
  logoSrc?: string;
}): string {
  const logoSrc = options.logoSrc || '';
  const pages = paginateIslandLabelsForA4(options.labels, LABELS_PER_A4_PAGE);

  const renderLabelHtml = (lbl: ExpandedIslandPrintLabel) => {
    const badgeTextColor = getSectorContrastText(lbl.islandColor);
    return `
      <div class="canaleta-slot">
        <article class="canaleta-label is-island-label" style="border-left: 3.5px solid ${escapeHtml(lbl.islandColor)};" aria-label="${escapeHtml(lbl.name)}">
          ${
            logoSrc
              ? `<div class="canaleta-logo-wrap"><img src="${escapeHtml(logoSrc)}" alt="Adonai Supermercados" /></div>`
              : ''
          }
          <div class="canaleta-content">
            <div class="island-lbl-top-meta">
              <span class="island-lbl-pos-badge" style="background:${escapeHtml(lbl.islandColor)};color:${badgeTextColor};">${escapeHtml(lbl.shortAddress)}</span>
              <span class="island-lbl-island-name">Ilha ${String(lbl.islandNumber).padStart(2, '0')} · ${escapeHtml(lbl.islandTitle)}</span>
            </div>
            <div class="canaleta-top">
              <h2 class="canaleta-title">${escapeHtml(lbl.name)}</h2>
            </div>
            <div class="canaleta-divider"></div>
            <div class="canaleta-bottom">
              <span class="canaleta-prep">${escapeHtml(lbl.prepNote)}</span>
              <div class="canaleta-code-group">
                <span class="canaleta-code ${lbl.isPendingCode ? 'is-pending' : ''}">Cód. ${escapeHtml(lbl.code)}</span>
                <span class="canaleta-tray">${escapeHtml(lbl.tray)}</span>
              </div>
            </div>
          </div>
        </article>
      </div>`;
  };

  const pagesHtml = pages
    .map(
      (pageLabels, pageIdx) => `
  <section class="a4-page" aria-label="Folha A4 ${pageIdx + 1} de ${pages.length}">
    <div class="labels-grid">
      ${pageLabels.map(renderLabelHtml).join('')}
    </div>
  </section>`
    )
    .join('\n');

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Etiquetas das Ilhas 98x26mm — ${escapeHtml(options.storeName)}</title>
  <style>
    @page {
      size: A4 portrait;
      margin: ${LABEL_PAGE_MARGIN_MM}mm;
    }
    * {
      box-sizing: border-box;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    body {
      margin: 0;
      padding: 12px;
      background: #e2e8f0;
      font-family: Arial, Helvetica, "Inter", sans-serif;
      color: #0f172a;
    }
    .toolbar {
      max-width: ${LABEL_PAGE_WIDTH_MM}mm;
      margin: 0 auto 12px;
      padding: 10px 14px;
      background: #0e223d;
      color: #ffffff;
      border-radius: 8px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
      flex-wrap: wrap;
    }
    .toolbar h1 { margin: 0; font-size: 14px; font-weight: 800; }
    .toolbar p { margin: 2px 0 0; font-size: 11px; color: #cbd5e1; }
    .btn-print {
      background: #ffd400;
      color: #0e223d;
      border: none;
      border-radius: 6px;
      padding: 8px 14px;
      font-weight: 800;
      font-size: 12px;
      cursor: pointer;
    }
    .a4-page {
      width: ${LABEL_PAGE_WIDTH_MM}mm;
      min-height: ${LABEL_PAGE_HEIGHT_MM}mm;
      padding: ${LABEL_PAGE_MARGIN_MM}mm;
      margin: 0 auto 14px;
      background: #ffffff;
      box-shadow: 0 8px 24px rgba(15, 23, 42, 0.16);
      page-break-after: always;
      break-after: page;
    }
    .a4-page:last-child { page-break-after: auto; break-after: auto; }
    .labels-grid {
      display: grid;
      grid-template-columns: repeat(2, ${LABEL_WIDTH_MM}mm);
      column-gap: 2mm;
      row-gap: 2mm;
      justify-content: center;
    }
    .canaleta-slot {
      width: ${LABEL_WIDTH_MM}mm;
      height: ${LABEL_HEIGHT_MM}mm;
      position: relative;
      page-break-inside: avoid;
      break-inside: avoid;
    }
    .canaleta-slot::after {
      content: "";
      position: absolute;
      inset: -1mm;
      border: 0.4pt dashed #94a3b8;
      pointer-events: none;
    }
    .canaleta-label.is-island-label {
      width: ${LABEL_WIDTH_MM}mm;
      height: ${LABEL_HEIGHT_MM}mm;
      background: #ffffff;
      border: 1px solid #0e223d;
      border-radius: 5px;
      padding: 1.5mm 2.4mm;
      display: flex;
      align-items: center;
      gap: 2.2mm;
      overflow: hidden;
    }
    .canaleta-logo-wrap {
      width: 17mm;
      height: 17mm;
      flex: 0 0 17mm;
      border-radius: 50%;
      overflow: hidden;
      display: flex;
      align-items: center;
      justify-content: center;
      background: #ffffff;
      border: 0.6pt solid #cbd5e1;
    }
    .canaleta-logo-wrap img { width: 100%; height: 100%; object-fit: cover; display: block; }
    .canaleta-content {
      flex: 1;
      min-width: 0;
      height: 100%;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
    }
    .island-lbl-top-meta {
      display: flex;
      align-items: center;
      gap: 1.5mm;
      min-width: 0;
    }
    .island-lbl-pos-badge {
      display: inline-block;
      color: #ffffff;
      font-size: 6.2pt;
      font-weight: 900;
      padding: 0.4mm 1.5mm;
      border-radius: 3px;
      white-space: nowrap;
      flex-shrink: 0;
      letter-spacing: 0.02em;
    }
    .island-lbl-island-name {
      font-size: 5.8pt;
      font-weight: 700;
      color: #475569;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .canaleta-top {
      flex: 1;
      display: flex;
      align-items: center;
      justify-content: flex-start;
      padding: 0.3mm 0;
      min-height: 0;
    }
    .canaleta-title {
      margin: 0;
      font-size: 8.6pt;
      line-height: 1.08;
      font-weight: 900;
      text-transform: uppercase;
      color: #000000;
      word-break: break-word;
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
      overflow: hidden;
    }
    .canaleta-divider { width: 100%; height: 0.8pt; background: #cbd5e1; flex-shrink: 0; }
    .canaleta-bottom {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 1.5mm;
      padding-top: 0.8mm;
    }
    .canaleta-prep {
      font-size: 5.8pt;
      font-style: italic;
      font-weight: 600;
      color: #334155;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .canaleta-code-group {
      display: inline-flex;
      align-items: center;
      gap: 1.2mm;
      flex-shrink: 0;
    }
    .canaleta-code {
      font-size: 6.8pt;
      font-weight: 900;
      color: #0e223d;
      white-space: nowrap;
    }
    .canaleta-code.is-pending {
      color: #b45309;
      background: #fef3c7;
      padding: 0 1mm;
      border-radius: 2px;
    }
    .canaleta-tray {
      font-size: 6.2pt;
      font-weight: 900;
      color: #0e223d;
      background: #e2e8f0;
      border: 0.6pt solid #94a3b8;
      border-radius: 3px;
      padding: 0.2mm 1.2mm;
      white-space: nowrap;
    }
    @media print {
      body { padding: 0; background: #ffffff; }
      .toolbar { display: none !important; }
      .a4-page { margin: 0; padding: 0; width: auto; min-height: 0; box-shadow: none; }
    }
  </style>
</head>
<body>
  <div class="toolbar">
    <div>
      <h1>Etiquetas das Ilhas — ${escapeHtml(options.storeName)}</h1>
      <p>${escapeHtml(options.subtitle)} • ${options.labels.length} etiqueta(s) em ${pages.length} folha(s) A4 (98 × 26 mm)</p>
    </div>
    <button type="button" class="btn-print" onclick="window.print()">🖨️ Imprimir A4</button>
  </div>
  ${pagesHtml}
</body>
</html>`;
}
