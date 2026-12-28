export interface SectorColorPreset {
  id: string;
  label: string;
  shortLabel: string;
  hex: string;
  textHex: string;
  description: string;
  tag: string;
}

/**
 * Single source of truth for sector colors across all planogram modules:
 * ColEditModal, PlanogramSlide (door & column headers), BifeiraCommunicationPanel,
 * and BifeiraVisualMap (Modo Açougueiro / OS).
 */
export const SECTOR_COLOR_PRESETS: ReadonlyArray<SectorColorPreset> = [
  {
    id: 'kits-churrasco',
    label: 'Kits Churrasco',
    shortLabel: 'Kits',
    hex: '#c2410c',
    textHex: '#ffffff',
    description: 'Kits prontos, combos com cerveja, espetos e montagem churrasco',
    tag: 'KIT',
  },
  {
    id: 'pao-de-alho',
    label: 'Pão de Alho',
    shortLabel: 'Pão Alho',
    hex: '#b45309',
    textHex: '#ffffff',
    description: 'Pão de alho tradicional, picante, ervas, bacon e queijo',
    tag: 'PCT',
  },
  {
    id: 'queijos',
    label: 'Queijos / Coalho',
    shortLabel: 'Queijos',
    hex: '#854d0e',
    textHex: '#ffffff',
    description: 'Queijo coalho em palito, peça ou pacote (Regina, Godam, Quatá)',
    tag: 'PCT',
  },
  {
    id: 'cortes-nobres',
    label: 'Cortes Nobres / Vácuo',
    shortLabel: 'Nobres',
    hex: '#991b1b',
    textHex: '#ffffff',
    description: 'Maturatta, Estância 92, PUL, grill premium e peças a vácuo',
    tag: 'VÁC',
  },
  {
    id: 'bifeira',
    label: 'Bifeira / Bifes Diários',
    shortLabel: 'Bifeira',
    hex: '#0e223d',
    textHex: '#ffffff',
    description: 'Bifes tradicionais do dia a dia (B-3) e cortes de panela',
    tag: 'B-3',
  },
  {
    id: 'especiais-b3',
    label: 'Especiais B-3',
    shortLabel: 'Esp. B-3',
    hex: '#0f766e',
    textHex: '#ffffff',
    description: 'Cortes especiais, grill, medalhões e seleções premium em bandeja B-3',
    tag: 'B-3',
  },
  {
    id: 'especiais-b4',
    label: 'Especiais B-4',
    shortLabel: 'Esp. B-4',
    hex: '#1e3a8a',
    textHex: '#ffffff',
    description: 'Cortes anatômicos, sanfonados, bombom, stretched e maminha',
    tag: 'B-4',
  },
  {
    id: 'praticos-b2',
    label: 'Práticos / B-2',
    shortLabel: 'Práticos',
    hex: '#6b21a8',
    textHex: '#ffffff',
    description: 'Medalhões, strogonoffs, bife p/ rolê e bandejas de preparo rápido',
    tag: 'B-2',
  },
  {
    id: 'atm-moida',
    label: 'ATM / Moída',
    shortLabel: 'ATM',
    hex: '#111827',
    textHex: '#ffffff',
    description: 'Bandejas pretas ATM, extra limpo, reserva e carne moída',
    tag: 'ATM',
  },
  {
    id: 'suinos',
    label: 'Suínos / Embutidos',
    shortLabel: 'Suínos',
    hex: '#be185d',
    textHex: '#ffffff',
    description: 'Costela, pernil, lombo, linguiças, calabresa e bacon',
    tag: 'SUI',
  },
  {
    id: 'peixes',
    label: 'Peixes / Frutos do Mar',
    shortLabel: 'Peixes',
    hex: '#0369a1',
    textHex: '#ffffff',
    description: 'Frescatto, Alfresco, postas, filés e camarões embalados',
    tag: 'PEI',
  },
  {
    id: 'aves',
    label: 'Aves / Frango',
    shortLabel: 'Aves',
    hex: '#ca8a04',
    textHex: '#0f172a',
    description: 'Frango inteiro, cortes bandejados, sobrecoxa, asa e coração',
    tag: 'AVE',
  },
];

const LEGACY_COLOR_ALIAS: Record<string, string> = {
  '#7f1d1d': 'cortes-nobres',
};

export function normalizeSectorHex(hex?: string): string {
  const cleaned = (hex || '').trim().toLowerCase();
  if (/^#[0-9a-f]{6}$/.test(cleaned)) return cleaned;
  if (/^#[0-9a-f]{3}$/.test(cleaned)) {
    const r = cleaned[1];
    const g = cleaned[2];
    const b = cleaned[3];
    return `#${r}${r}${g}${g}${b}${b}`;
  }
  return '#0e223d';
}

export function getSectorContrastText(hex?: string): '#0f172a' | '#ffffff' {
  const norm = normalizeSectorHex(hex);
  const r = parseInt(norm.slice(1, 3), 16) / 255;
  const g = parseInt(norm.slice(3, 5), 16) / 255;
  const b = parseInt(norm.slice(5, 7), 16) / 255;

  const toLinear = (c: number) =>
    c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);

  const luminance = 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
  return luminance > 0.2 ? '#0f172a' : '#ffffff';
}

export function getSectorPresetByColor(hex?: string): SectorColorPreset | undefined {
  const norm = normalizeSectorHex(hex);
  const direct = SECTOR_COLOR_PRESETS.find((p) => p.hex.toLowerCase() === norm);
  if (direct) return direct;
  const aliasId = LEGACY_COLOR_ALIAS[norm];
  if (aliasId) {
    return SECTOR_COLOR_PRESETS.find((p) => p.id === aliasId);
  }
  return undefined;
}

export function resolveSectorLabel(hex?: string, colLabel?: string): string {
  const preset = getSectorPresetByColor(hex);
  if (preset) return preset.label;
  const fallback = (colLabel || '').trim();
  return fallback || 'Setor Personalizado';
}

export function buildDoorHeaderStyle(rawColors: ReadonlyArray<string | undefined>): {
  background: string;
  color: '#0f172a' | '#ffffff';
  uniqueColors: string[];
} {
  const normalized = (rawColors.length > 0 ? rawColors : ['#0e223d']).map((c) =>
    normalizeSectorHex(c)
  );

  const uniqueColors: string[] = [];
  normalized.forEach((c) => {
    if (!uniqueColors.includes(c)) uniqueColors.push(c);
  });

  if (uniqueColors.length === 1) {
    const solid = uniqueColors[0];
    return {
      background: solid,
      color: getSectorContrastText(solid),
      uniqueColors,
    };
  }

  // Split evenly across positions in the door so e.g. P1-A (Pão de Alho) | P1-B (Queijo)
  // visually aligns directly above each slot column.
  const stops: string[] = [];
  const count = normalized.length;
  for (let i = 0; i < count; i += 1) {
    const startPct = Math.round((i / count) * 1000) / 10;
    const endPct = Math.round(((i + 1) / count) * 1000) / 10;
    stops.push(`${normalized[i]} ${startPct}%`, `${normalized[i]} ${endPct}%`);
  }

  // Use white text when all colors are dark/mid; otherwise use highest-contrast option from first/dominant color.
  const darkCount = normalized.filter((c) => getSectorContrastText(c) === '#ffffff').length;
  const textColor: '#0f172a' | '#ffffff' =
    darkCount >= Math.ceil(normalized.length / 2) ? '#ffffff' : '#0f172a';

  return {
    background: `linear-gradient(90deg, ${stops.join(', ')})`,
    color: textColor,
    uniqueColors,
  };
}

export function collectBoardSectorLegend(
  cols: ReadonlyArray<{ l?: string; c?: string }>
): Array<{ hex: string; label: string; shortLabel: string; textHex: string; count: number }> {
  const map = new Map<
    string,
    { hex: string; label: string; shortLabel: string; textHex: string; count: number }
  >();

  cols.forEach((col) => {
    const hex = normalizeSectorHex(col?.c);
    const existing = map.get(hex);
    if (existing) {
      existing.count += 1;
      return;
    }
    const preset = getSectorPresetByColor(hex);
    map.set(hex, {
      hex,
      label: preset ? preset.label : resolveSectorLabel(hex, col?.l),
      shortLabel: preset ? preset.shortLabel : (col?.l || 'Setor').trim(),
      textHex: getSectorContrastText(hex),
      count: 1,
    });
  });

  return Array.from(map.values());
}
