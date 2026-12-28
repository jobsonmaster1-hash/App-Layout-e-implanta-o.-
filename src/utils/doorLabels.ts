import {
  BoardData,
  BoardKey,
  DoorLabelsConfig,
  LabelLogoMode,
  LabelOsFilterMode,
  LabelQuantityMode,
  LabelSourceMode,
  OSTask,
} from '../types';
import { analyzeBoardPlacements } from './boardSummarySync';

export type {
  DoorLabelsConfig,
  LabelLogoMode,
  LabelOsFilterMode,
  LabelQuantityMode,
  LabelSourceMode,
};

export const BOUTIQUE_CREST_ASSET_PATH = '/assets/aistudio/photo_2026-12-21_10-07-39_156fd950.jpg';

export const LABEL_PAGE_WIDTH_MM = 210;
export const LABEL_PAGE_HEIGHT_MM = 297;
export const LABEL_PAGE_MARGIN_MM = 6;
export const LABEL_WIDTH_MM = 98;
export const LABEL_HEIGHT_MM = 26;
export const LABEL_COLS_PER_PAGE = 2;
export const LABEL_ROWS_PER_PAGE = 10;
export const LABELS_PER_A4_PAGE = LABEL_COLS_PER_PAGE * LABEL_ROWS_PER_PAGE;

export const TRAY_TYPES_ORDER = ['B-2', 'B-3', 'B-4', 'ATM', 'VÁC', 'PCT', 'KIT'] as const;

export const DEFAULT_TRAY_CAPACITIES: Record<string, number> = {
  'B-2': 6,
  'B-3': 5,
  'B-4': 4,
  ATM: 5,
  'VÁC': 4,
  PCT: 6,
  KIT: 4,
};

export interface BoutiquePresetItem {
  name: string;
  prepNote: string;
  code: string;
  tray: string;
}

export const BOUTIQUE_PRESET_LABELS: ReadonlyArray<BoutiquePresetItem> = [
  { name: 'CONTRA FILÉ MATURATTA', prepNote: '(Grelhar / Churrasco)', code: '4318', tray: 'B-3' },
  { name: 'CORAÇÃO DA ALCATRA MATURATTA', prepNote: '(Grelhar / Churrasco)', code: '4317', tray: 'B-3' },
  { name: 'FRALDINHA MATURATTA', prepNote: '(Churrasco / Assar)', code: '270', tray: 'B-3' },
  { name: 'BIFE ANCHO MATURATTA', prepNote: '(Grelhar / Churrasco)', code: '25806', tray: 'B-3' },
  { name: 'CUPIM MATURATTA', prepNote: '(Assar / Bafo)', code: '268', tray: 'B-3' },
  { name: 'FILÉ MIGNON MATURATTA', prepNote: '(Grelhar / Medalhão)', code: '4338', tray: 'B-3' },
  { name: 'PICANHA MATURATTA', prepNote: '(Grelhar / Churrasco)', code: '25807', tray: 'B-3' },
  { name: 'BABY BEEF PULL', prepNote: '(Grelhar / Frigideira)', code: '5206', tray: 'B-3' },
  { name: 'BIFE ANCHO PULL', prepNote: '(Grelhar / Churrasco)', code: '5209', tray: 'B-3' },
  { name: 'BOMBOM DA ALCATRA PULL', prepNote: '(Grelhar / Medalhão)', code: '5207', tray: 'B-3' },
  { name: 'CHORIZO PULL', prepNote: '(Grelhar / Churrasco)', code: '5211', tray: 'B-3' },
  { name: 'CORAÇÃO ALCATRA PULL PC', prepNote: '(Grelhar / Churrasco)', code: '5472', tray: 'B-3' },
  { name: 'CUPIM PULL', prepNote: '(Assar / Bafo)', code: '5208', tray: 'B-3' },
  { name: 'FILÉ MIGNON PULL', prepNote: '(Grelhar / Medalhão)', code: '2086', tray: 'B-3' },
  { name: 'PICANHA PULL', prepNote: '(Grelhar / Churrasco)', code: '5205', tray: 'B-3' },
  { name: 'BABY BEEF ESTÂNCIA 92', prepNote: '(Grelhar / Frigideira)', code: '5196', tray: 'B-3' },
  { name: 'BIFE CHORIZO ESTÂNCIA 92', prepNote: '(Grelhar / Churrasco)', code: '5198', tray: 'B-3' },
  { name: 'BOMBOM ALCATRA ESTÂNCIA 92', prepNote: '(Grelhar / Medalhão)', code: '5199', tray: 'B-3' },
  { name: 'CUPIM BOLINHA ESTÂNCIA 92', prepNote: '(Assar / Bafo)', code: '5200', tray: 'B-3' },
  { name: 'ENTRECOTE ESTÂNCIA 92', prepNote: '(Grelhar / Churrasco)', code: '5201', tray: 'B-3' },
  { name: 'FILÉ MIGNON ESTÂNCIA 92', prepNote: '(Grelhar / Medalhão)', code: '5202', tray: 'B-3' },
  { name: 'FRALDA ESTÂNCIA 92', prepNote: '(Churrasco / Assar)', code: '5555', tray: 'B-3' },
  { name: 'PICANHA ESTÂNCIA 92', prepNote: '(Grelhar / Churrasco)', code: '5204', tray: 'B-3' },
  { name: 'ALCATRA PEÇA', prepNote: '(Assar / Churrasco)', code: '136', tray: 'B-4' },
  { name: 'CONTRA FILÉ PEÇA', prepNote: '(Assar / Churrasco)', code: '152', tray: 'B-4' },
];

export const ADONAI_LION_SVG_DATA_URI =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="120" height="120">
      <circle cx="60" cy="60" r="56" fill="#ffffff" stroke="#1e3a8a" stroke-width="6"/>
      <circle cx="60" cy="60" r="46" fill="none" stroke="#1d4ed8" stroke-width="2" opacity="0.45"/>
      <path d="M36 74 C29 61 32 41 46 31 C56 24 72 24 81 33 C89 40 90 50 85 57 C79 53 74 52 70 55 C75 59 80 61 85 60 C82 68 74 71 67 69 C71 75 77 77 84 76 C77 87 65 93 52 92 C41 91 34 83 36 74 Z" fill="#1e3a8a"/>
      <path d="M51 42 C58 38 69 40 73 47 C67 48 63 50 61 54 C57 52 52 54 50 58 C46 53 46 46 51 42 Z" fill="#ffffff"/>
      <circle cx="64" cy="45" r="2.6" fill="#1e3a8a"/>
      <path d="M40 53 C44 47 50 44 56 44 C50 48 47 55 46 63 C42 60 39 56 40 53 Z" fill="#ffffff" opacity="0.9"/>
    </svg>`
  );

export function clampTrayCapacity(val: number): number {
  if (!Number.isFinite(val)) return 5;
  return Math.max(1, Math.min(24, Math.round(val)));
}

export function normalizeTrayCapacities(
  raw?: Record<string, number>
): Record<string, number> {
  const result: Record<string, number> = { ...DEFAULT_TRAY_CAPACITIES };
  if (raw) {
    Object.entries(raw).forEach(([k, v]) => {
      const key = k.trim().toUpperCase();
      if (key) {
        result[key] = clampTrayCapacity(v);
      }
    });
  }
  return result;
}

export function getCapacityForTray(
  tray: string,
  capacities: Record<string, number> = DEFAULT_TRAY_CAPACITIES
): number {
  const norm = (tray || 'B-3').trim().toUpperCase();
  return clampTrayCapacity(capacities[norm] ?? DEFAULT_TRAY_CAPACITIES[norm] ?? 5);
}

export function inferCutPreparationNote(name: string, tray = 'B-3'): string {
  const raw = (name || '').trim();
  if (!raw) return '(Grelhar / Churrasco)';
  const upper = raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase();

  // Exact match against Boutique preset definitions first
  const preset = BOUTIQUE_PRESET_LABELS.find((p) => {
    const pNorm = p.name
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toUpperCase();
    return pNorm === upper;
  });
  if (preset) return preset.prepNote;

  if (/BABY BEEF/.test(upper)) return '(Grelhar / Frigideira)';
  if (/MIGNON|MEDALH|BOMBOM/.test(upper)) return '(Grelhar / Medalhão)';
  if (/CUPIM/.test(upper)) return '(Assar / Bafo)';
  if (/FRALD/.test(upper)) return '(Churrasco / Assar)';
  if (/MOID|MOID\.|CARNE MOID/.test(upper)) return '(Molhos / Refogar)';
  if (/STROG/.test(upper)) return '(Refogar / Molho)';
  if (/MILANESA/.test(upper)) return '(Fritar / AirFryer)';
  if (/ROLE/.test(upper)) return '(Rechear / Panela)';
  if (/CARNE DE SOL/.test(upper)) return '(Dessalgar / Grelhar)';
  if (/PANELA|MUSCULO|OSSOBUCO|RABADA|CUBOS SOPA|ACEM|PA \/|PALETA|ASSADO CAMP|PEIXINHO/.test(upper)) {
    return '(Cozimento Lento / Panela)';
  }
  if (/COSTELA/.test(upper)) return '(Assar / Bafo)';
  if (/CAPA DE FILE|PEITO PECA/.test(upper)) return '(Assar / Panela)';
  if (/BACON|TORRESMO/.test(upper)) return '(Fritar / Refogar)';
  if (/PAO.*ALHO|COALHO/.test(upper)) return '(Churrasco / AirFryer)';
  if (/SALMAO|TILAPIA|MERLUZA|PEIXE|ALFRESCO|FRESCATTO/.test(upper)) return '(Grelhar / Assar)';
  if (/PERNIL|LOMBO.*PECA|LOMBO TEMP|PANCETA|BARRIGA|GALETO|PERU|CHESTER|FIESTA|BLESSER|SUPREME|ASSA FACIL|PASSARINHO|SOBRECOXA|COXA C\//.test(upper)) {
    return '(Assar / AirFryer)';
  }
  if (/MOELA|FIGADO|PE DE GALINHA/.test(upper)) return '(Refogar / Cozimento)';
  if (/FILE PEITO|BIFE FILE PEITO|PEITO CORTADO|DESFIADO/.test(upper)) return '(Grelhar / Frigideira)';
  if (/PECA/.test(upper) || (tray || '').trim().toUpperCase() === 'VÁC') {
    if (/PICANHA|ANCHO|CHORIZO|ENTRECOT|MATURAT|PUL|EST|92|TOMAHAWK|PRIME RIB|NA BRASA|BRASA/.test(upper)) {
      return '(Grelhar / Churrasco)';
    }
    return '(Assar / Churrasco)';
  }
  if (/KIT/.test(upper) || (tray || '').trim().toUpperCase() === 'KIT') {
    return '(Churrasco / Grelha)';
  }
  return '(Grelhar / Churrasco)';
}

export const DEFAULT_DOOR_LABELS_CONFIG: DoorLabelsConfig = {
  sourceMode: 'pb',
  quantityMode: 'fronts',
  trayCapacities: { ...DEFAULT_TRAY_CAPACITIES },
  customOverrides: {},
  prepOverrides: {},
  logoMode: 'boutique',
  customLogoSrc: null,
  osFilterMode: 'all',
};

const VALID_SOURCE_MODES: ReadonlySet<string> = new Set([
  'pa',
  'pb',
  'bov',
  'sui',
  'ave',
  'all',
  'boutique25',
]);

export function normalizeDoorLabelsConfig(
  raw: unknown,
  defaultSource: LabelSourceMode = 'pb'
): DoorLabelsConfig {
  const safeDefaultSource: LabelSourceMode = VALID_SOURCE_MODES.has(defaultSource)
    ? defaultSource
    : 'pb';
  if (!raw || typeof raw !== 'object') {
    return {
      ...DEFAULT_DOOR_LABELS_CONFIG,
      sourceMode: safeDefaultSource,
      trayCapacities: { ...DEFAULT_TRAY_CAPACITIES },
      customOverrides: {},
      prepOverrides: {},
    };
  }
  const obj = raw as Record<string, unknown>;
  const sourceMode: LabelSourceMode =
    typeof obj.sourceMode === 'string' && VALID_SOURCE_MODES.has(obj.sourceMode)
      ? (obj.sourceMode as LabelSourceMode)
      : safeDefaultSource;

  const quantityMode: LabelQuantityMode =
    obj.quantityMode === 'trays' || obj.quantityMode === 'unique'
      ? obj.quantityMode
      : 'fronts';

  const logoMode: LabelLogoMode =
    obj.logoMode === 'lion' ||
    obj.logoMode === 'crest' ||
    obj.logoMode === 'custom' ||
    obj.logoMode === 'boutique'
      ? obj.logoMode
      : 'boutique';

  const osFilterMode: LabelOsFilterMode =
    obj.osFilterMode === 'attention' ||
    obj.osFilterMode === 'ruptura' ||
    obj.osFilterMode === 'prod'
      ? obj.osFilterMode
      : 'all';

  const customOverrides: Record<string, number> = {};
  if (obj.customOverrides && typeof obj.customOverrides === 'object') {
    Object.entries(obj.customOverrides as Record<string, unknown>).forEach(([k, v]) => {
      const n = Number(v);
      if (k && Number.isFinite(n) && n >= 0) {
        customOverrides[k] = Math.round(n);
      }
    });
  }

  const prepOverrides: Record<string, string> = {};
  if (obj.prepOverrides && typeof obj.prepOverrides === 'object') {
    Object.entries(obj.prepOverrides as Record<string, unknown>).forEach(([k, v]) => {
      if (k && typeof v === 'string') {
        prepOverrides[k] = v;
      }
    });
  }

  return {
    sourceMode,
    quantityMode,
    trayCapacities: normalizeTrayCapacities(
      obj.trayCapacities && typeof obj.trayCapacities === 'object'
        ? (obj.trayCapacities as Record<string, number>)
        : undefined
    ),
    customOverrides,
    prepOverrides,
    logoMode,
    customLogoSrc: typeof obj.customLogoSrc === 'string' && obj.customLogoSrc ? obj.customLogoSrc : null,
    osFilterMode,
  };
}

export function resolveDoorHeaderBoard(
  sourceMode: LabelSourceMode,
  boards: Record<BoardKey, BoardData>
): { boardKey: BoardKey; board: BoardData } {
  if (sourceMode === 'all' || sourceMode === 'boutique25') {
    return { boardKey: 'pb', board: boards.pb };
  }
  return { boardKey: sourceMode, board: boards[sourceMode] || boards.pb };
}

export interface DoorLabelItem {
  id: string;
  boardKey: BoardKey | 'boutique25';
  boardLabel: string;
  zoneLabel: string;
  name: string;
  prepNote: string;
  code: string;
  tray: string;
  fronts: number;
  supportCapacity: number;
  totalTraysInRack: number;
  autoLabelCount: number;
  customCount?: number;
  effectiveCount: number;
  osStatus?: OSTask['status'];
  osMetaTarget?: string;
}

export interface DoorLabelTrayStat {
  tray: string;
  fronts: number;
  capacityPerSupport: number;
  totalTrays: number;
  labelsToPrint: number;
}

export interface DoorLabelsSummary {
  items: DoorLabelItem[];
  allItemsCount: number;
  rupturaCount: number;
  productionCount: number;
  attentionCount: number;
  uniqueCutsCount: number;
  totalFronts: number;
  totalTraysInRack: number;
  totalLabelsToPrint: number;
  totalA4Pages: number;
  byTray: DoorLabelTrayStat[];
}

const BOARD_LABELS_MAP: Record<BoardKey, string> = {
  pa: 'Prancha A',
  pb: 'Prancha B (Bifeira)',
  bov: 'Bifeira Padrão',
  sui: 'Suínos',
  ave: 'Aves',
};

function makeOsLookupKey(code: string, name: string, tray: string): string {
  return `${code.trim().toUpperCase()}|${name.trim().toUpperCase()}|${tray.trim().toUpperCase()}`;
}

function makeOsCodeNameKey(code: string, name: string): string {
  return `${code.trim().toUpperCase()}|${name.trim().toUpperCase()}`;
}

export function buildSynchronizedDoorLabels(options: {
  boards: Record<BoardKey, BoardData>;
  sourceMode: LabelSourceMode;
  quantityMode: LabelQuantityMode;
  trayCapacities?: Record<string, number>;
  customOverrides?: Record<string, number>;
  prepOverrides?: Record<string, string>;
  bovSyncWithPb?: boolean;
  osTasks?: OSTask[];
  osFilterMode?: LabelOsFilterMode;
}): DoorLabelsSummary {
  const capacities = normalizeTrayCapacities(options.trayCapacities);
  const customOverrides = options.customOverrides || {};
  const prepOverrides = options.prepOverrides || {};
  const osFilterMode: LabelOsFilterMode = options.osFilterMode || 'all';

  const osExactMap = new Map<string, OSTask>();
  const osLooseMap = new Map<string, OSTask>();
  (options.osTasks || []).forEach((task) => {
    if (task.manual) return;
    const exactKey = makeOsLookupKey(task.code || '', task.name || '', task.tray || '');
    const looseKey = makeOsCodeNameKey(task.code || '', task.name || '');
    if (!osExactMap.has(exactKey)) osExactMap.set(exactKey, task);
    if (!osLooseMap.has(looseKey)) osLooseMap.set(looseKey, task);
  });

  const findMatchedOsTask = (code: string, name: string, tray: string): OSTask | undefined => {
    return (
      osExactMap.get(makeOsLookupKey(code, name, tray)) ||
      osLooseMap.get(makeOsCodeNameKey(code, name))
    );
  };

  const rawItems: DoorLabelItem[] = [];

  if (options.sourceMode === 'boutique25') {
    BOUTIQUE_PRESET_LABELS.forEach((preset, idx) => {
      const id = `boutique25|${preset.code}|${preset.name}|${preset.tray}`;
      const fronts = 1;
      const supportCapacity = getCapacityForTray(preset.tray, capacities);
      const totalTraysInRack = fronts * supportCapacity;
      const autoLabelCount =
        options.quantityMode === 'trays' ? totalTraysInRack : 1;
      const customCount = customOverrides[id];
      const effectiveCount =
        customCount !== undefined && Number.isFinite(customCount)
          ? Math.max(0, Math.round(customCount))
          : autoLabelCount;
      const matchedTask = findMatchedOsTask(preset.code, preset.name, preset.tray);

      rawItems.push({
        id,
        boardKey: 'boutique25',
        boardLabel: 'Modelo Boutique 92',
        zoneLabel: `Item ${String(idx + 1).padStart(2, '0')}`,
        name: preset.name.toUpperCase(),
        prepNote: prepOverrides[id] ?? preset.prepNote,
        code: preset.code,
        tray: preset.tray,
        fronts,
        supportCapacity,
        totalTraysInRack,
        autoLabelCount,
        customCount,
        effectiveCount,
        osStatus: matchedTask?.status,
        osMetaTarget: matchedTask?.meta,
      });
    });
  } else {
    const keys: BoardKey[] =
      options.sourceMode === 'all'
        ? options.bovSyncWithPb === false
          ? ['pb', 'bov', 'pa', 'sui', 'ave']
          : ['pb', 'pa', 'sui', 'ave']
        : [options.sourceMode];

    keys.forEach((bKey) => {
      const board = options.boards[bKey];
      if (!board) return;
      const analysis = analyzeBoardPlacements(board);
      analysis.cuts.forEach((cut) => {
        const id = `${bKey}|${cut.key}`;
        const supportCapacity = getCapacityForTray(cut.tray, capacities);
        const totalTraysInRack = cut.fronts * supportCapacity;
        const autoLabelCount =
          options.quantityMode === 'fronts'
            ? cut.fronts
            : options.quantityMode === 'trays'
            ? totalTraysInRack
            : 1;
        const customCount = customOverrides[id];
        const effectiveCount =
          customCount !== undefined && Number.isFinite(customCount)
            ? Math.max(0, Math.round(customCount))
            : autoLabelCount;
        const matchedTask = findMatchedOsTask(cut.code, cut.name, cut.tray);

        rawItems.push({
          id,
          boardKey: bKey,
          boardLabel: BOARD_LABELS_MAP[bKey] || bKey.toUpperCase(),
          zoneLabel: cut.zoneLabel,
          name: cut.name.toUpperCase(),
          prepNote: prepOverrides[id] ?? inferCutPreparationNote(cut.name, cut.tray),
          code: cut.code,
          tray: cut.tray,
          fronts: cut.fronts,
          supportCapacity,
          totalTraysInRack,
          autoLabelCount,
          customCount,
          effectiveCount,
          osStatus: matchedTask?.status,
          osMetaTarget: matchedTask?.meta,
        });
      });
    });
  }

  let rupturaCount = 0;
  let productionCount = 0;
  let attentionCount = 0;
  rawItems.forEach((item) => {
    if (item.osStatus === 'Ruptura') rupturaCount += 1;
    if (item.osStatus === 'Em Produção') productionCount += 1;
    if (
      item.osStatus === 'Ruptura' ||
      item.osStatus === 'Em Produção' ||
      item.osStatus === 'Pendente'
    ) {
      attentionCount += 1;
    }
  });

  const items =
    osFilterMode === 'all'
      ? rawItems
      : rawItems.filter((item) => {
          if (osFilterMode === 'ruptura') return item.osStatus === 'Ruptura';
          if (osFilterMode === 'prod') return item.osStatus === 'Em Produção';
          return (
            item.osStatus === 'Ruptura' ||
            item.osStatus === 'Em Produção' ||
            item.osStatus === 'Pendente'
          );
        });

  let totalFronts = 0;
  let totalTraysInRack = 0;
  let totalLabelsToPrint = 0;
  const trayMap = new Map<string, DoorLabelTrayStat>();

  items.forEach((item) => {
    totalFronts += item.fronts;
    totalTraysInRack += item.totalTraysInRack;
    totalLabelsToPrint += item.effectiveCount;

    const existing = trayMap.get(item.tray);
    if (existing) {
      existing.fronts += item.fronts;
      existing.totalTrays += item.totalTraysInRack;
      existing.labelsToPrint += item.effectiveCount;
    } else {
      trayMap.set(item.tray, {
        tray: item.tray,
        fronts: item.fronts,
        capacityPerSupport: item.supportCapacity,
        totalTrays: item.totalTraysInRack,
        labelsToPrint: item.effectiveCount,
      });
    }
  });

  const byTray = Array.from(trayMap.values()).sort((a, b) => {
    const idxA = TRAY_TYPES_ORDER.indexOf(a.tray as (typeof TRAY_TYPES_ORDER)[number]);
    const idxB = TRAY_TYPES_ORDER.indexOf(b.tray as (typeof TRAY_TYPES_ORDER)[number]);
    if (idxA !== -1 && idxB !== -1) return idxA - idxB;
    if (idxA !== -1) return -1;
    if (idxB !== -1) return 1;
    return a.tray.localeCompare(b.tray);
  });

  const totalA4Pages =
    totalLabelsToPrint === 0 ? 0 : Math.ceil(totalLabelsToPrint / LABELS_PER_A4_PAGE);

  return {
    items,
    allItemsCount: rawItems.length,
    rupturaCount,
    productionCount,
    attentionCount,
    uniqueCutsCount: items.length,
    totalFronts,
    totalTraysInRack,
    totalLabelsToPrint,
    totalA4Pages,
    byTray,
  };
}

export interface ExpandedPrintLabel {
  uid: string;
  sourceId: string;
  copyIndex: number;
  copyTotal: number;
  name: string;
  prepNote: string;
  code: string;
  tray: string;
  zoneLabel: string;
}

export function expandDoorLabelsForPrint(items: DoorLabelItem[]): ExpandedPrintLabel[] {
  const expanded: ExpandedPrintLabel[] = [];
  items.forEach((item) => {
    const count = Math.max(0, Math.round(item.effectiveCount));
    for (let i = 0; i < count; i += 1) {
      expanded.push({
        uid: `${item.id}#${i + 1}`,
        sourceId: item.id,
        copyIndex: i + 1,
        copyTotal: count,
        name: item.name,
        prepNote: item.prepNote,
        code: item.code,
        tray: item.tray,
        zoneLabel: item.zoneLabel,
      });
    }
  });
  return expanded;
}

export function paginateLabelsForA4(
  labels: ExpandedPrintLabel[],
  perPage: number = LABELS_PER_A4_PAGE
): ExpandedPrintLabel[][] {
  if (!labels.length) return [];
  const safePerPage = Math.max(1, perPage);
  const pages: ExpandedPrintLabel[][] = [];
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

export function buildStandaloneLabelsHtml(options: {
  storeName: string;
  subtitle: string;
  labels: ExpandedPrintLabel[];
  logoSrc?: string;
}): string {
  // Default to "logo.png" if no custom base64/data URI provided so single-file HTML works standalone too
  const logoSrc = options.logoSrc || 'logo.png';
  const pages = paginateLabelsForA4(options.labels, LABELS_PER_A4_PAGE);

  const renderLabelHtml = (lbl: ExpandedPrintLabel) => `
      <div class="canaleta-slot">
        <article class="canaleta-label" aria-label="${escapeHtml(lbl.name)}">
          <div class="canaleta-logo-wrap">
            <img src="${escapeHtml(logoSrc)}" alt="Adonai Supermercados" />
          </div>
          <div class="canaleta-content">
            <div class="canaleta-top">
              <h2 class="canaleta-title">${escapeHtml(lbl.name)}</h2>
            </div>
            <div class="canaleta-divider"></div>
            <div class="canaleta-bottom">
              <span class="canaleta-prep">${escapeHtml(lbl.prepNote)}</span>
              <div class="canaleta-code-group">
                <span class="canaleta-code">Cód. ${escapeHtml(lbl.code)}</span>
                <span class="canaleta-tray">${escapeHtml(lbl.tray)}</span>
              </div>
            </div>
          </div>
        </article>
      </div>`;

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
  <title>Etiquetas de Canaleta 98x26mm — ${escapeHtml(options.storeName)}</title>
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
      color: #000000;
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

    .toolbar h1 {
      margin: 0;
      font-size: 14px;
      font-weight: 800;
    }

    .toolbar p {
      margin: 2px 0 0;
      font-size: 11px;
      color: #cbd5e1;
    }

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

    .a4-page:last-child {
      page-break-after: auto;
      break-after: auto;
    }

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

    /* Linhas finas centralizadas de corte (1mm por lado = 100x28mm exato na guilhotina manual) */
    .canaleta-slot::after {
      content: "";
      position: absolute;
      inset: -1mm;
      border: 0.4pt dashed #94a3b8;
      pointer-events: none;
    }

    .canaleta-label {
      width: ${LABEL_WIDTH_MM}mm;
      height: ${LABEL_HEIGHT_MM}mm;
      background: #ffffff;
      border: 1px solid #000000;
      border-radius: 6px;
      padding: 2.2mm 3mm;
      display: flex;
      align-items: center;
      gap: 3mm;
      overflow: hidden;
    }

    /* Para trocar a logo sem fundo em arquivo local, substitua o src por "logo.png" */
    .canaleta-logo-wrap {
      width: 20mm;
      height: 20mm;
      flex: 0 0 20mm;
      border-radius: 50%;
      overflow: hidden;
      display: flex;
      align-items: center;
      justify-content: center;
      background: #ffffff;
    }

    .canaleta-logo-wrap img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      display: block;
    }

    .canaleta-content {
      flex: 1;
      min-width: 0;
      height: 100%;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
    }

    .canaleta-top {
      flex: 1;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 0.5mm 1mm 1mm;
    }

    .canaleta-title {
      margin: 0;
      font-size: 10.5pt;
      line-height: 1.12;
      font-weight: 800;
      text-transform: uppercase;
      color: #000000;
      text-align: center;
      word-break: break-word;
    }

    .canaleta-divider {
      width: 100%;
      height: 1px;
      background: #d1d5db;
      flex-shrink: 0;
    }

    .canaleta-bottom {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 2mm;
      padding-top: 1.4mm;
    }

    .canaleta-prep {
      font-size: 8.2pt;
      font-style: italic;
      color: #4b5563;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .canaleta-code-group {
      display: inline-flex;
      align-items: center;
      gap: 1.8mm;
      flex-shrink: 0;
    }

    .canaleta-code {
      font-size: 9pt;
      font-weight: 800;
      color: #000000;
      white-space: nowrap;
    }

    .canaleta-tray {
      background: #e0f2fe;
      color: #1e3a8a;
      font-size: 8.5pt;
      font-weight: 800;
      padding: 0.8mm 2.2mm;
      border-radius: 4px;
      line-height: 1.1;
      white-space: nowrap;
    }

    @media print {
      body {
        background: #ffffff;
        padding: 0;
        margin: 0;
      }
      .toolbar {
        display: none !important;
      }
      .a4-page {
        width: auto;
        min-height: 0;
        padding: 0;
        margin: 0;
        box-shadow: none;
      }
    }
  </style>
</head>
<body>
  <div class="toolbar">
    <div>
      <h1>Etiquetas de Canaleta 98mm × 26mm — ${escapeHtml(options.storeName)}</h1>
      <p>${escapeHtml(options.subtitle)} • ${options.labels.length} etiqueta(s) em ${pages.length} folha(s) A4</p>
    </div>
    <button type="button" class="btn-print" onclick="window.print()">🖨️ Imprimir / Salvar PDF A4</button>
  </div>
${pagesHtml}
</body>
</html>`;
}
