import { ButcherCounterData, ButcherCounterZoneKey } from '../types';
import {
  clampAcrylicWidthCm,
  COUNTER_HOOK_WIDTH_CM,
  getLowerAcrylicSections,
  normalizeLateralSide,
  trayCellKey,
} from './butcherCounter';
import {
  LABEL_HEIGHT_MM,
  LABEL_PAGE_HEIGHT_MM,
  LABEL_PAGE_MARGIN_MM,
  LABEL_PAGE_WIDTH_MM,
  LABEL_WIDTH_MM,
  LABELS_PER_A4_PAGE,
} from './doorLabels';
import { isIslandCodePending } from './islandLabels';
import { getSectorContrastText } from './sectorColors';

export type CounterLabelZoneFilter = 'all' | ButcherCounterZoneKey;

export interface CounterLabelItem {
  id: string;
  zone: ButcherCounterZoneKey;
  zoneLabel: string;
  groupTitle: string;
  shortAddress: string;
  name: string;
  code: string;
  isPendingCode: boolean;
  packaging: string;
  color: string;
  qty: string;
  prepNote: string;
  effectiveCount: number;
}

export interface CounterLabelsSummary {
  items: CounterLabelItem[];
  totalItems: number;
  pendingCodeCount: number;
  totalCopies: number;
}

export interface ExpandedCounterPrintLabel {
  uid: string;
  sourceId: string;
  shortAddress: string;
  groupTitle: string;
  name: string;
  code: string;
  isPendingCode: boolean;
  packaging: string;
  color: string;
  prepNote: string;
}

function normalizeSearch(value: string): string {
  return (value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function buildSynchronizedCounterLabels(options: {
  counter: ButcherCounterData;
  zoneFilter?: CounterLabelZoneFilter;
  moduleFilterId?: string;
  onlyPendingCode?: boolean;
  searchQuery?: string;
  qtyOverrides?: Record<string, number>;
}): CounterLabelsSummary {
  const {
    counter,
    zoneFilter = 'all',
    moduleFilterId = 'all',
    onlyPendingCode = false,
    searchQuery = '',
    qtyOverrides = {},
  } = options;

  const q = normalizeSearch(searchQuery);
  const items: CounterLabelItem[] = [];
  let pendingCodeCount = 0;

  const pushItem = (raw: {
    id: string;
    zone: ButcherCounterZoneKey;
    zoneLabel: string;
    groupTitle: string;
    shortAddress: string;
    name: string;
    code: string;
    packaging: string;
    color: string;
    qty?: string;
  }) => {
    const matchesZone =
      zoneFilter === 'all' ||
      raw.zone === zoneFilter ||
      (zoneFilter === 'acrylic_section' &&
        (raw.zone === 'acrylic_left' || raw.zone === 'acrylic_right' || raw.zone === 'acrylic_section'));
    if (!matchesZone) return;
    const isPendingCode = isIslandCodePending(raw.code);
    if (onlyPendingCode && !isPendingCode) return;
    const qty = (raw.qty || '').trim();
    const prepNote = qty ? `${raw.zoneLabel} • ${qty}` : raw.zoneLabel;

    if (q) {
      const hay = normalizeSearch(
        `${raw.shortAddress} ${raw.groupTitle} ${raw.zoneLabel} ${raw.name} ${raw.code} ${raw.packaging} ${qty}`
      );
      if (!hay.includes(q)) return;
    }

    const override = qtyOverrides[raw.id];
    const effectiveCount =
      typeof override === 'number' && Number.isFinite(override)
        ? Math.max(0, Math.min(50, Math.round(override)))
        : 1;

    if (isPendingCode) pendingCodeCount += 1;
    items.push({
      id: raw.id,
      zone: raw.zone,
      zoneLabel: raw.zoneLabel,
      groupTitle: raw.groupTitle,
      shortAddress: raw.shortAddress,
      name: raw.name.trim(),
      code: isPendingCode ? 'PEND.' : raw.code.trim(),
      isPendingCode,
      packaging: raw.packaging.trim(),
      color: raw.color,
      qty,
      prepNote,
      effectiveCount,
    });
  };

  // 1. Overhead aerial bays
  if (counter.hasAerial && moduleFilterId === 'all') {
    counter.aerialBays.forEach((bay, bIdx) => {
      bay.hooks.forEach((it, idx) => {
        pushItem({
          id: it.id,
          zone: 'aerial_hook',
          zoneLabel: `Aéreo V${bIdx + 1} · Gancho ${COUNTER_HOOK_WIDTH_CM} cm`,
          groupTitle: bay.title,
          shortAddress: `V${bIdx + 1} · G${idx + 1}`,
          name: it.name,
          code: it.code,
          packaging: it.packaging,
          color: it.color,
          qty: it.qty,
        });
      });
      bay.baseItems.forEach((it, idx) => {
        pushItem({
          id: it.id,
          zone: 'aerial_base',
          zoneLabel: `Aéreo V${bIdx + 1} · Base`,
          groupTitle: bay.title,
          shortAddress: `V${bIdx + 1} · B${idx + 1}`,
          name: it.name,
          code: it.code,
          packaging: it.packaging,
          color: it.color,
          qty: it.qty,
        });
      });
    });
  }

  // 2. Main refrigerated vitrine modules
  counter.modules.forEach((mod, mIdx) => {
    if (moduleFilterId !== 'all' && mod.id !== moduleFilterId) return;
    for (let r = 0; r < mod.rows; r += 1) {
      for (let c = 0; c < mod.cols; c += 1) {
        const it = mod.trays[trayCellKey(r, c)];
        if (!it) continue;
        pushItem({
          id: it.id,
          zone: 'tray',
          zoneLabel: `M${mIdx + 1} · L${r + 1} C${c + 1}`,
          groupTitle: mod.title,
          shortAddress: `M${mIdx + 1} · L${r + 1}C${c + 1}`,
          name: it.name,
          code: it.code,
          packaging: it.packaging,
          color: it.color,
          qty: it.qty,
        });
      }
    }
  });

  // 3. Lateral doors (Porta 1 / Porta 2...) + narrow lower acrylics (15–20 cm)
  const primarySideLbl = normalizeLateralSide(counter.corner.side, 'right') === 'left' ? 'Esq.' : 'Dir.';
  if (counter.corner.enabled && moduleFilterId === 'all') {
    counter.corner.hooks.forEach((it, idx) => {
      pushItem({
        id: it.id,
        zone: 'corner_hook',
        zoneLabel: `Porta 1 (${primarySideLbl}) · Gancho ${COUNTER_HOOK_WIDTH_CM} cm`,
        groupTitle: counter.corner.title,
        shortAddress: `45° · G${idx + 1}`,
        name: it.name,
        code: it.code,
        packaging: it.packaging,
        color: it.color,
        qty: it.qty,
      });
    });
    (counter.corner.baseItems || []).forEach((it, idx) => {
      pushItem({
        id: it.id,
        zone: 'corner_base',
        zoneLabel: `Porta 1 (${primarySideLbl}) · Base Bovinos`,
        groupTitle: counter.corner.title,
        shortAddress: `45° · B${idx + 1}`,
        name: it.name,
        code: it.code,
        packaging: it.packaging,
        color: it.color,
        qty: it.qty,
      });
    });
    counter.corner.cubas.forEach((it, idx) => {
      pushItem({
        id: it.id,
        zone: 'corner_cuba',
        zoneLabel: `Porta 1 (${primarySideLbl}) · Cuba`,
        groupTitle: counter.corner.title,
        shortAddress: `45° · C${idx + 1}`,
        name: it.name,
        code: it.code,
        packaging: it.packaging,
        color: it.color,
        qty: it.qty,
      });
    });
  }

  if (counter.lowerAcrylic && counter.lowerAcrylic.enabled && moduleFilterId === 'all') {
    const sections = getLowerAcrylicSections(counter);
    sections.forEach((sec, sIdx) => {
      const legacyZone: ButcherCounterZoneKey =
        sIdx === 0 ? 'acrylic_left' : sIdx === 1 ? 'acrylic_right' : 'acrylic_section';
      const wCm = clampAcrylicWidthCm(sec.widthCm);
      sec.items.forEach((it, idx) => {
        pushItem({
          id: it.id,
          zone: legacyZone,
          zoneLabel: `Acrílico ${wCm} cm · ${sec.title}`,
          groupTitle: sec.title,
          shortAddress: `ACR${sIdx + 1} · ${idx + 1}`,
          name: it.name,
          code: it.code,
          packaging: it.packaging,
          color: it.color,
          qty: it.qty,
        });
      });
    });
  }

  if (counter.corner.enabled && moduleFilterId === 'all') {
    (counter.corner.sideModules || []).forEach((sm, smIdx) => {
      const doorNum = smIdx + 2;
      const tag = `L${doorNum}`;
      const sideLbl = normalizeLateralSide(sm.side, 'right') === 'left' ? 'Esq.' : 'Dir.';
      sm.hooks.forEach((it, idx) => {
        pushItem({
          id: it.id,
          zone: 'lateral_hook',
          zoneLabel: `Porta ${doorNum} (${sideLbl}) · Gancho ${COUNTER_HOOK_WIDTH_CM} cm`,
          groupTitle: sm.title,
          shortAddress: `${tag} · G${idx + 1}`,
          name: it.name,
          code: it.code,
          packaging: it.packaging,
          color: it.color,
          qty: it.qty,
        });
      });
      sm.baseItems.forEach((it, idx) => {
        pushItem({
          id: it.id,
          zone: 'lateral_base',
          zoneLabel: `Porta ${doorNum} (${sideLbl}) · Base`,
          groupTitle: sm.title,
          shortAddress: `${tag} · B${idx + 1}`,
          name: it.name,
          code: it.code,
          packaging: it.packaging,
          color: it.color,
          qty: it.qty,
        });
      });
      sm.acrylicSections.forEach((sec, sIdx) => {
        const wCm = clampAcrylicWidthCm(sec.widthCm);
        sec.items.forEach((it, idx) => {
          pushItem({
            id: it.id,
            zone: 'lateral_acrylic',
            zoneLabel: `Porta ${doorNum} (${sideLbl}) · Acrílico ${wCm} cm`,
            groupTitle: sec.title,
            shortAddress: `${tag} · A${sIdx + 1}.${idx + 1}`,
            name: it.name,
            code: it.code,
            packaging: it.packaging,
            color: it.color,
            qty: it.qty,
          });
        });
      });
    });
  }

  return {
    items,
    totalItems: items.length,
    pendingCodeCount,
    totalCopies: items.reduce((acc, it) => acc + it.effectiveCount, 0),
  };
}

export function expandCounterLabelsForPrint(
  items: CounterLabelItem[]
): ExpandedCounterPrintLabel[] {
  const expanded: ExpandedCounterPrintLabel[] = [];
  items.forEach((item) => {
    const count = Math.max(0, Math.round(item.effectiveCount));
    for (let i = 0; i < count; i += 1) {
      expanded.push({
        uid: `${item.id}#${i + 1}`,
        sourceId: item.id,
        shortAddress: item.shortAddress,
        groupTitle: item.groupTitle,
        name: item.name,
        code: item.code,
        isPendingCode: item.isPendingCode,
        packaging: item.packaging,
        color: item.color,
        prepNote: item.prepNote,
      });
    }
  });
  return expanded;
}

export function paginateCounterLabelsForA4(
  labels: ExpandedCounterPrintLabel[],
  perPage: number = LABELS_PER_A4_PAGE
): ExpandedCounterPrintLabel[][] {
  if (!labels.length) return [];
  const safePerPage = Math.max(1, perPage);
  const pages: ExpandedCounterPrintLabel[][] = [];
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

export function buildStandaloneCounterLabelsHtml(options: {
  storeName: string;
  subtitle: string;
  labels: ExpandedCounterPrintLabel[];
  logoSrc?: string;
}): string {
  const logoSrc = options.logoSrc || '';
  const pages = paginateCounterLabelsForA4(options.labels, LABELS_PER_A4_PAGE);

  const renderLabelHtml = (lbl: ExpandedCounterPrintLabel) => {
    const badgeTextColor = getSectorContrastText(lbl.color);
    return `
      <div class="canaleta-slot">
        <article class="canaleta-label is-island-label" style="border-left: 3.5px solid ${escapeHtml(lbl.color)};" aria-label="${escapeHtml(lbl.name)}">
          ${
            logoSrc
              ? `<div class="canaleta-logo-wrap"><img src="${escapeHtml(logoSrc)}" alt="Adonai Supermercados" /></div>`
              : ''
          }
          <div class="canaleta-content">
            <div class="island-lbl-top-meta">
              <span class="island-lbl-pos-badge" style="background:${escapeHtml(lbl.color)};color:${badgeTextColor};">${escapeHtml(lbl.shortAddress)}</span>
              <span class="island-lbl-island-name">${escapeHtml(lbl.groupTitle)}</span>
            </div>
            <div class="canaleta-top">
              <h2 class="canaleta-title">${escapeHtml(lbl.name)}</h2>
            </div>
            <div class="canaleta-divider"></div>
            <div class="canaleta-bottom">
              <span class="canaleta-prep">${escapeHtml(lbl.prepNote)}</span>
              <div class="canaleta-code-group">
                <span class="canaleta-code ${lbl.isPendingCode ? 'is-pending' : ''}">Cód. ${escapeHtml(lbl.code)}</span>
                <span class="canaleta-tray">${escapeHtml(lbl.packaging)}</span>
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
  <title>Etiquetas do Balcão de Açougue 98x26mm — ${escapeHtml(options.storeName)}</title>
  <style>
    @page { size: A4 portrait; margin: ${LABEL_PAGE_MARGIN_MM}mm; }
    * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    body { margin: 0; padding: 12px; background: #e2e8f0; font-family: Arial, Helvetica, "Inter", sans-serif; color: #0f172a; }
    .toolbar { max-width: ${LABEL_PAGE_WIDTH_MM}mm; margin: 0 auto 12px; padding: 10px 14px; background: #0e223d; color: #fff; border-radius: 8px; display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; }
    .toolbar h1 { margin: 0; font-size: 14px; font-weight: 800; }
    .toolbar p { margin: 2px 0 0; font-size: 11px; color: #cbd5e1; }
    .btn-print { background: #ffd400; color: #0e223d; border: none; border-radius: 6px; padding: 8px 14px; font-weight: 800; font-size: 12px; cursor: pointer; }
    .a4-page { width: ${LABEL_PAGE_WIDTH_MM}mm; min-height: ${LABEL_PAGE_HEIGHT_MM}mm; padding: ${LABEL_PAGE_MARGIN_MM}mm; margin: 0 auto 14px; background: #fff; box-shadow: 0 8px 24px rgba(15, 23, 42, 0.16); page-break-after: always; break-after: page; }
    .a4-page:last-child { page-break-after: auto; break-after: auto; }
    .labels-grid { display: grid; grid-template-columns: repeat(2, ${LABEL_WIDTH_MM}mm); column-gap: 2mm; row-gap: 2mm; justify-content: center; }
    .canaleta-slot { width: ${LABEL_WIDTH_MM}mm; height: ${LABEL_HEIGHT_MM}mm; position: relative; break-inside: avoid; page-break-inside: avoid; }
    .canaleta-slot::after { content: ""; position: absolute; inset: -1mm; border: 0.4pt dashed #94a3b8; pointer-events: none; }
    .canaleta-label.is-island-label { width: ${LABEL_WIDTH_MM}mm; height: ${LABEL_HEIGHT_MM}mm; background: #fff; border: 1px solid #0e223d; border-radius: 5px; padding: 1.5mm 2.4mm; display: flex; align-items: center; gap: 2.2mm; overflow: hidden; }
    .canaleta-logo-wrap { width: 17mm; height: 17mm; flex: 0 0 17mm; border-radius: 50%; overflow: hidden; display: flex; align-items: center; justify-content: center; background: #fff; border: 0.6pt solid #cbd5e1; }
    .canaleta-logo-wrap img { width: 100%; height: 100%; object-fit: cover; display: block; }
    .canaleta-content { flex: 1; min-width: 0; height: 100%; display: flex; flex-direction: column; justify-content: space-between; }
    .island-lbl-top-meta { display: flex; align-items: center; gap: 1.5mm; min-width: 0; }
    .island-lbl-pos-badge { display: inline-block; font-size: 6.2pt; font-weight: 900; padding: 0.4mm 1.5mm; border-radius: 3px; white-space: nowrap; flex-shrink: 0; }
    .island-lbl-island-name { font-size: 5.8pt; font-weight: 700; color: #475569; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .canaleta-top { flex: 1; display: flex; align-items: center; padding: 0.3mm 0; min-height: 0; }
    .canaleta-title { margin: 0; font-size: 8.4pt; line-height: 1.08; font-weight: 900; text-transform: uppercase; color: #000; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
    .canaleta-divider { width: 100%; height: 0.8pt; background: #cbd5e1; flex-shrink: 0; }
    .canaleta-bottom { display: flex; align-items: center; justify-content: space-between; gap: 1.5mm; padding-top: 0.8mm; }
    .canaleta-prep { font-size: 5.6pt; font-style: italic; font-weight: 600; color: #334155; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .canaleta-code-group { display: inline-flex; align-items: center; gap: 1.2mm; flex-shrink: 0; }
    .canaleta-code { font-size: 6.6pt; font-weight: 900; color: #0e223d; white-space: nowrap; }
    .canaleta-code.is-pending { color: #b45309; background: #fef3c7; padding: 0 1mm; border-radius: 2px; }
    .canaleta-tray { font-size: 5.8pt; font-weight: 900; color: #0e223d; background: #e2e8f0; border: 0.6pt solid #94a3b8; border-radius: 3px; padding: 0.2mm 1mm; white-space: nowrap; }
    @media print { body { padding: 0; background: #fff; } .toolbar { display: none !important; } .a4-page { margin: 0; padding: 0; width: auto; min-height: 0; box-shadow: none; } }
  </style>
</head>
<body>
  <div class="toolbar">
    <div>
      <h1>Etiquetas do Balcão de Açougue — ${escapeHtml(options.storeName)}</h1>
      <p>${escapeHtml(options.subtitle)} • ${options.labels.length} etiqueta(s) em ${pages.length} folha(s) A4 (98 × 26 mm)</p>
    </div>
    <button type="button" class="btn-print" onclick="window.print()">🖨️ Imprimir A4</button>
  </div>
  ${pagesHtml}
</body>
</html>`;
}
