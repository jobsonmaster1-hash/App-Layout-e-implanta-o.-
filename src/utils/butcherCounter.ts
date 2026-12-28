import {
  ButcherCounterAcrylicSection,
  ButcherCounterAerialBay,
  ButcherCounterCorner,
  ButcherCounterData,
  ButcherCounterItem,
  ButcherCounterLateralModule,
  ButcherCounterLateralSide,
  ButcherCounterLowerAcrylic,
  ButcherCounterModule,
  ButcherCounterPresetKey,
  ButcherCounterZoneKey,
} from '../types';

export const MAX_COUNTER_MODULES = 8;
export const MIN_COUNTER_MODULES = 1;
export const MAX_COUNTER_COLS = 8;
export const MIN_COUNTER_COLS = 1;
export const MAX_COUNTER_ROWS = 6;
export const MIN_COUNTER_ROWS = 1;
export const MAX_COUNTER_SCALES = 8;
export const MIN_COUNTER_SCALES = 1;
export const MAX_COUNTER_AERIAL_BAYS = 6;
export const MAX_COUNTER_ACRYLIC_SECTIONS = 10;
export const MAX_COUNTER_LATERAL_MODULES = 6;
/** Physical hook width (~1 handspan / palmo) for overhead aerial & lateral hanging pieces */
export const COUNTER_HOOK_WIDTH_CM = 12;
/** Narrow lower acrylic column width limits (15–20 cm each) */
export const MIN_COUNTER_ACRYLIC_WIDTH_CM = 15;
export const MAX_COUNTER_ACRYLIC_WIDTH_CM = 20;
export const DEFAULT_COUNTER_ACRYLIC_WIDTH_CM = 18;
export const COUNTER_ACRYLIC_WIDTH_PRESETS = [15, 18, 20] as const;

export const COUNTER_PACKAGING_OPTIONS = [
  'Bandeja Inox',
  'Cuba Acrílico',
  'Gancho',
  'VÁC',
  'B-3',
  'B-4',
  'B-2',
  'PCT',
  'KIT',
] as const;

export const MAX_COUNTER_ACRYLIC_ITEMS = 20;
export const MAX_COUNTER_LIST_ITEMS = 40;

export const COUNTER_SECTOR_COLORS: ReadonlyArray<{ label: string; shortLabel: string; color: string }> = [
  { label: 'Vermelho — 1ª do Traseiro', shortLabel: 'Vermelho · 1ª Traseiro', color: '#991b1b' },
  { label: 'Vermelho — Dianteiro / Moídos', shortLabel: 'Vermelho · Dianteiro', color: '#b45309' },
  { label: 'Aves / Frangos', shortLabel: 'Aves / Frangos', color: '#ca8a04' },
  { label: 'Miúdos', shortLabel: 'Miúdos', color: '#0369a1' },
  { label: 'Suínos', shortLabel: 'Suínos', color: '#be185d' },
  { label: 'Linguiça Toscana / Embutidos', shortLabel: 'Linguiça Toscana', color: '#7f1d1d' },
  { label: 'Espetinhos / Temperados', shortLabel: 'Espetinhos / Temp.', color: '#15803d' },
  { label: 'Inox Neutro', shortLabel: 'Inox Neutro', color: '#334155' },
];

export function getCounterSectorLabel(color: string): string {
  const match = COUNTER_SECTOR_COLORS.find((s) => s.color.toLowerCase() === (color || '').toLowerCase());
  return match ? match.shortLabel : 'Setor Geral';
}

export const COUNTER_REFERENCE_IMAGES = {
  photo: '/assets/aistudio/1798374892382_49c501ff.jpg',
  blueprint: '/assets/aistudio/1798376190694_b20e6ab9.jpg',
} as const;

function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 7);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

function mkItem(
  id: string,
  name: string,
  code: string,
  packaging: string,
  color: string,
  qty?: string,
  notes?: string
): ButcherCounterItem {
  return {
    id,
    name,
    code,
    packaging,
    color,
    ...(qty ? { qty } : {}),
    ...(notes ? { notes } : {}),
  };
}

export function trayCellKey(row: number, col: number): string {
  return `${row}_${col}`;
}

export function parseTrayCellKey(key: string): { row: number; col: number } | null {
  const m = /^(\d+)_(\d+)$/.exec(key);
  if (!m) return null;
  return { row: parseInt(m[1], 10), col: parseInt(m[2], 10) };
}

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  const n = Math.round(Number(value));
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

export function clampAcrylicWidthCm(raw: unknown): number {
  return clampInt(
    raw,
    MIN_COUNTER_ACRYLIC_WIDTH_CM,
    MAX_COUNTER_ACRYLIC_WIDTH_CM,
    DEFAULT_COUNTER_ACRYLIC_WIDTH_CM
  );
}

export function normalizeLateralSide(
  raw: unknown,
  fallback: ButcherCounterLateralSide = 'right'
): ButcherCounterLateralSide {
  return raw === 'left' || raw === 'right' ? raw : fallback;
}

function normalizeColor(raw: unknown, fallback = '#991b1b'): string {
  const str = typeof raw === 'string' ? raw.trim() : '';
  return /^#[0-9a-fA-F]{6}$/.test(str) ? str : fallback;
}

function createDefaultAerialBays(): ButcherCounterAerialBay[] {
  return [
    {
      id: 'aer_1',
      title: 'Vão 1 — Linguiças & Embutidos',
      hooks: [
        mkItem('ah_1', 'Linguiça Calabresa Artesanal', '3101', 'Gancho', '#7f1d1d', '18 un'),
        mkItem('ah_2', 'Linguiça Toscana Frescal', '3102', 'Gancho', '#991b1b', '20 un'),
      ],
      baseItems: [
        mkItem('ab_1', 'Chorizo Porcionado (Rodelas)', '3105', 'Bandeja Inox', '#991b1b', '3 kg'),
      ],
    },
    {
      id: 'aer_2',
      title: 'Vão 2 — Linguiças Finas & Cortes',
      hooks: [
        mkItem('ah_3', 'Linguiça Fina Temperada', '3110', 'Gancho', '#be185d', '16 un'),
        mkItem('ah_4', 'Costela Bovina Janela', '3112', 'Gancho', '#991b1b', '4 pç'),
      ],
      baseItems: [
        mkItem('ab_2', 'Bife Ancho / Medalhões', '3115', 'Bandeja Inox', '#991b1b', '4 kg'),
      ],
    },
    {
      id: 'aer_3',
      title: 'Vão 3 — Vermelho Fresco (Pendurados)',
      hooks: [
        mkItem('ah_5', 'Ponta de Peito / Costela', '3120', 'Gancho', '#991b1b', '4 pç'),
        mkItem('ah_6', 'Contrafilé em Peça', '152', 'Gancho', '#991b1b', '3 pç'),
        mkItem('ah_7', 'Alcatra Completa', '136', 'Gancho', '#991b1b', '3 pç'),
      ],
      baseItems: [
        mkItem('ab_3', 'Coxão Mole (Medalhões)', '3125', 'Bandeja Inox', '#991b1b', '3,5 kg'),
      ],
    },
    {
      id: 'aer_4',
      title: 'Vão 4 — Suínos & Especiais',
      hooks: [
        mkItem('ah_8', 'Pernil Suíno Fresco', '3130', 'Gancho', '#be185d', '3 pç'),
        mkItem('ah_9', 'Paleta Suína / Costela', '3131', 'Gancho', '#be185d', '3 pç'),
      ],
      baseItems: [
        mkItem('ab_4', 'Lombo Suíno Fatiado', '3135', 'Bandeja Inox', '#be185d', '3 kg'),
      ],
    },
  ];
}

export function createDefaultLowerAcrylic(): ButcherCounterLowerAcrylic {
  const frangoItems = [
    mkItem('acl_1', 'Asa de Frango', '3210', 'Cuba Acrílico', '#ca8a04', '5 kg'),
    mkItem('acl_2', 'Frango a Passarinho', '3211', 'Cuba Acrílico', '#ca8a04', '6 kg'),
    mkItem('acl_3', 'Drumet de Frango', '3212', 'Cuba Acrílico', '#ca8a04', '5 kg'),
    mkItem('acl_4', 'Coxa e Sobrecoxa Fresca', '311', 'Cuba Acrílico', '#ca8a04', '6 kg'),
    mkItem('acl_5', 'Filé de Peito Fresco', '310', 'Cuba Acrílico', '#ca8a04', '6 kg'),
  ];
  const toscanaItems = [
    mkItem('acr_1', 'Linguiça Toscana Frescal', '303', 'Cuba Acrílico', '#7f1d1d', '6 kg'),
    mkItem('acr_2', 'Linguiça Toscana Apimentada', '3103', 'Cuba Acrílico', '#7f1d1d', '4 kg'),
    mkItem('acr_3', 'Linguiça Calabresa Frescal', '3101', 'Cuba Acrílico', '#7f1d1d', '5 kg'),
    mkItem('acr_4', 'Linguiça Fina Temperada', '3110', 'Cuba Acrílico', '#7f1d1d', '4 kg'),
    mkItem('acr_5', 'Linguiça de Frango', '3114', 'Cuba Acrílico', '#ca8a04', '4 kg'),
  ];
  const miudosItems = [
    mkItem('acm_1', 'Moela de Frango', '3213', 'Cuba Acrílico', '#0369a1', '4 kg'),
    mkItem('acm_2', 'Coração de Frango', '315', 'Cuba Acrílico', '#0369a1', '3 kg'),
    mkItem('acm_3', 'Fígado Fresco', '316', 'Cuba Acrílico', '#0369a1', '4 kg'),
  ];
  return {
    enabled: true,
    leftTitle: 'Cortes de Frango Fresco',
    rightTitle: 'Linguiça Toscana & Embutidos',
    leftItems: frangoItems,
    rightItems: toscanaItems,
    sections: [
      {
        id: 'acs_frango',
        title: 'Cortes de Frango Fresco',
        color: '#ca8a04',
        widthCm: DEFAULT_COUNTER_ACRYLIC_WIDTH_CM,
        items: frangoItems,
      },
      {
        id: 'acs_toscana',
        title: 'Linguiça Toscana & Embutidos',
        color: '#7f1d1d',
        widthCm: DEFAULT_COUNTER_ACRYLIC_WIDTH_CM,
        items: toscanaItems,
      },
      {
        id: 'acs_miudos',
        title: 'Miúdos',
        color: '#0369a1',
        widthCm: DEFAULT_COUNTER_ACRYLIC_WIDTH_CM,
        items: miudosItems,
      },
    ],
  };
}

function createDefaultCorner(): ButcherCounterCorner {
  return {
    enabled: true,
    title: 'Porta 1 — Lateral Bovinos (45°)',
    hasTicketPanel: true,
    side: 'right',
    hooks: [
      mkItem('ch_1', 'Chã de Dentro (Vermelho)', '3201', 'Gancho', '#991b1b', '2 pç'),
      mkItem('ch_2', 'Patinho Fresco', '3202', 'Gancho', '#991b1b', '2 pç'),
      mkItem('ch_3', 'Lagarto (Traseiro)', '3203', 'Gancho', '#991b1b', '2 pç'),
      mkItem('ch_4', 'Contrafilé Limpo', '3204', 'Gancho', '#991b1b', '2 pç'),
    ],
    baseItems: [
      mkItem('cb_1', 'Lagarto Bovino (Peça)', '3203', 'Bandeja Inox', '#991b1b', '4 kg'),
      mkItem('cb_2', 'Patinho em Peça', '104', 'Bandeja Inox', '#991b1b', '4 kg'),
      mkItem('cb_3', 'Contrafilé Limpo (Base)', '152', 'Bandeja Inox', '#991b1b', '4 kg'),
    ],
    cubas: [],
    sideModules: [],
  };
}

export function createDefaultSuinosLateralModule(
  index = 2,
  side: ButcherCounterLateralSide = 'left'
): ButcherCounterLateralModule {
  return {
    id: makeId('lat'),
    title: `Porta ${index} — Suínos`,
    subtitle: 'Suínos & Especiais',
    color: '#be185d',
    side,
    hooks: [
      mkItem(makeId('lh'), 'Pernil Suíno Fresco', '3130', 'Gancho', '#be185d', '2 pç'),
      mkItem(makeId('lh'), 'Paleta Suína Fresca', '3131', 'Gancho', '#be185d', '2 pç'),
      mkItem(makeId('lh'), 'Costela Suína Peça', '302', 'Gancho', '#be185d', '3 pç'),
    ],
    baseItems: [
      mkItem(makeId('lb'), 'Lombo Suíno (Peça)', '221', 'Bandeja Inox', '#be185d', '4 kg'),
      mkItem(makeId('lb'), 'Bisteca Suína', '301', 'Bandeja Inox', '#be185d', '4 kg'),
      mkItem(makeId('lb'), 'Copa Lombo', '224', 'Bandeja Inox', '#be185d', '3 kg'),
    ],
    acrylicSections: [
      {
        id: makeId('lacs'),
        title: 'Cortes Suínos & Temperados',
        color: '#be185d',
        widthCm: DEFAULT_COUNTER_ACRYLIC_WIDTH_CM,
        items: [
          mkItem(makeId('lai'), 'Panceta Suína', '411', 'Cuba Acrílico', '#be185d', '4 kg'),
          mkItem(makeId('lai'), 'Linguiça Suína Pura', '3112', 'Cuba Acrílico', '#be185d', '4 kg'),
        ],
      },
    ],
  };
}

/**
 * Default layout matching Photo 2 (Boutique de Carnes Adonai):
 * - 4 modules × 3 columns × 3 rows = 36 stainless trays
 * - 4 overhead hook bays (gancheira aérea) + lower medallion row
 * - 4 Prix digital scales + ticket dispenser
 * - Optional 45° angled corner module (hooks + poultry/offal acrylic tubs)
 */
export function createCounterPreset36(): ButcherCounterData {
  return {
    preset: '36_4x3x3',
    title: 'Balcão de Atendimento — Boutique de Carnes',
    subtitle: 'Vermelho (1ª Traseiro e Dianteiro) · Aves/Miúdos · Suínos · Acrílicos Frango/Toscana',
    scalesCount: 4,
    hasTicketDispenser: true,
    hasAerial: true,
    aerialBays: createDefaultAerialBays(),
    modules: [
      {
        id: 'mod_1',
        title: 'Módulo 1 — Vermelho · 1ª do Traseiro',
        subtitle: 'Bifes Nobres & Peças',
        color: '#991b1b',
        cols: 3,
        rows: 3,
        trays: {
          '0_0': mkItem('t_1_00', 'Picanha Peça', '25807', 'Bandeja Inox', '#991b1b', '4 kg'),
          '0_1': mkItem('t_1_01', 'Contrafilé Bife', '152', 'Bandeja Inox', '#991b1b', '5 kg'),
          '0_2': mkItem('t_1_02', 'Alcatra Bife', '136', 'Bandeja Inox', '#991b1b', '5 kg'),
          '1_0': mkItem('t_1_10', 'Patinho Bife', '104', 'Bandeja Inox', '#991b1b', '5 kg'),
          '1_1': mkItem('t_1_11', 'Coxão Mole Bife', '108', 'Bandeja Inox', '#991b1b', '5 kg'),
          '1_2': mkItem('t_1_12', 'Coxão Duro', '110', 'Bandeja Inox', '#991b1b', '4 kg'),
          '2_0': mkItem('t_1_20', 'Maminha Peça', '141', 'Bandeja Inox', '#991b1b', '4 kg'),
          '2_1': mkItem('t_1_21', 'Lagarto Traseiro', '3203', 'Bandeja Inox', '#991b1b', '4 kg'),
          '2_2': mkItem('t_1_22', 'Filé Mignon', '4338', 'Bandeja Inox', '#991b1b', '3 kg'),
        },
      },
      {
        id: 'mod_2',
        title: 'Módulo 2 — Vermelho · Dianteiro',
        subtitle: 'Panela, Cubos & Moídos',
        color: '#b45309',
        cols: 3,
        rows: 3,
        trays: {
          '0_0': mkItem('t_2_00', 'Acém em Peça/Bife', '205', 'Bandeja Inox', '#b45309', '5 kg'),
          '0_1': mkItem('t_2_01', 'Paleta (Dianteiro)', '207', 'Bandeja Inox', '#b45309', '5 kg'),
          '0_2': mkItem('t_2_02', 'Peito Vermelho', '208', 'Bandeja Inox', '#b45309', '5 kg'),
          '1_0': mkItem('t_2_10', 'Carne Moída 1ª', '201', 'Bandeja Inox', '#b45309', '6 kg'),
          '1_1': mkItem('t_2_11', 'Carne Moída 2ª', '202', 'Bandeja Inox', '#b45309', '6 kg'),
          '1_2': mkItem('t_2_12', 'Acém em Cubos', '206', 'Bandeja Inox', '#b45309', '4 kg'),
          '2_0': mkItem('t_2_20', 'Costela Dianteira', '210', 'Bandeja Inox', '#b45309', '6 kg'),
          '2_1': mkItem('t_2_21', 'Músculo', '211', 'Bandeja Inox', '#b45309', '4 kg'),
          '2_2': mkItem('t_2_22', 'Fraldinha', '270', 'Bandeja Inox', '#991b1b', '4 kg'),
        },
      },
      {
        id: 'mod_3',
        title: 'Módulo 3 — Aves / Frangos & Miúdos',
        subtitle: 'Giro Rápido',
        color: '#ca8a04',
        cols: 3,
        rows: 3,
        trays: {
          '0_0': mkItem('t_3_00', 'Filé de Peito', '310', 'Bandeja Inox', '#ca8a04', '6 kg'),
          '0_1': mkItem('t_3_01', 'Coxa e Sobrecoxa', '311', 'Bandeja Inox', '#ca8a04', '6 kg'),
          '0_2': mkItem('t_3_02', 'Peito com Osso', '312', 'Bandeja Inox', '#ca8a04', '5 kg'),
          '1_0': mkItem('t_3_10', 'Sobrecoxa Desossada', '313', 'Bandeja Inox', '#ca8a04', '5 kg'),
          '1_1': mkItem('t_3_11', 'Asa de Frango', '314', 'Bandeja Inox', '#ca8a04', '5 kg'),
          '1_2': mkItem('t_3_12', 'Frango a Passarinho', '3211', 'Bandeja Inox', '#ca8a04', '5 kg'),
          '2_0': mkItem('t_3_20', 'Coração de Frango', '315', 'Bandeja Inox', '#0369a1', '3 kg'),
          '2_1': mkItem('t_3_21', 'Moela de Frango', '3213', 'Bandeja Inox', '#0369a1', '4 kg'),
          '2_2': mkItem('t_3_22', 'Fígado Fresco', '316', 'Bandeja Inox', '#0369a1', '4 kg'),
        },
      },
      {
        id: 'mod_4',
        title: 'Módulo 4 — Suínos & Espetinhos',
        subtitle: 'Cortes Suínos & Grill',
        color: '#be185d',
        cols: 3,
        rows: 3,
        trays: {
          '0_0': mkItem('t_4_00', 'Bisteca Suína', '301', 'Bandeja Inox', '#be185d', '5 kg'),
          '0_1': mkItem('t_4_01', 'Costela Suína', '302', 'Bandeja Inox', '#be185d', '5 kg'),
          '0_2': mkItem('t_4_02', 'Lombo Suíno', '221', 'Bandeja Inox', '#be185d', '4 kg'),
          '1_0': mkItem('t_4_10', 'Copa Lombo', '224', 'Bandeja Inox', '#be185d', '4 kg'),
          '1_1': mkItem('t_4_11', 'Pernil Suíno', '3130', 'Bandeja Inox', '#be185d', '5 kg'),
          '1_2': mkItem('t_4_12', 'Panceta Suína', '411', 'Bandeja Inox', '#be185d', '4 kg'),
          '2_0': mkItem('t_4_20', 'Espetinho Vermelho', '401', 'Bandeja Inox', '#15803d', '30 un'),
          '2_1': mkItem('t_4_21', 'Espetinho de Frango', '402', 'Bandeja Inox', '#15803d', '30 un'),
          '2_2': mkItem('t_4_22', 'Linguiça Toscana', '303', 'Bandeja Inox', '#7f1d1d', '5 kg'),
        },
      },
    ],
    lowerAcrylic: createDefaultLowerAcrylic(),
    corner: createDefaultCorner(),
    notes: 'Manter iluminação LED 4000K ligada, acrílicos inferiores abastecidos lado a lado (Frango Fresco | Linguiça Toscana) e reposição FIFO por turno.',
  };
}

/**
 * Alternative preset matching Blueprint 1 technical note:
 * - 1 wide front vitrine with 5 columns × 5 rows = 25 trays
 */
export function createCounterPreset25(): ButcherCounterData {
  const names = [
    ['Patinho Bife', '104', '#991b1b'],
    ['Contrafilé', '152', '#991b1b'],
    ['Alcatra Bife', '136', '#991b1b'],
    ['Coxão Mole', '108', '#991b1b'],
    ['Picanha Peça', '25807', '#991b1b'],
    ['Acém Cubos', '205', '#b45309'],
    ['Carne Moída 1ª', '201', '#b45309'],
    ['Carne Moída 2ª', '202', '#b45309'],
    ['Músculo', '211', '#b45309'],
    ['Costela Bov.', '210', '#991b1b'],
    ['Lombo Suíno', '221', '#be185d'],
    ['Bisteca Suína', '301', '#be185d'],
    ['Costela Suína', '302', '#be185d'],
    ['Copa Lombo', '224', '#be185d'],
    ['Panceta', '411', '#be185d'],
    ['Filé de Peito', '310', '#ca8a04'],
    ['Coxa/Sobrecoxa', '311', '#ca8a04'],
    ['Asa Frango', '314', '#ca8a04'],
    ['Frango Passar.', '3211', '#ca8a04'],
    ['Drumet', '3212', '#ca8a04'],
    ['Ling. Toscana', '303', '#7f1d1d'],
    ['Ling. Calabresa', '3101', '#7f1d1d'],
    ['Espetinho Bov.', '401', '#15803d'],
    ['Espetinho Fgo.', '402', '#15803d'],
    ['Moela / Miúdos', '3213', '#0369a1'],
  ];
  const trays: Record<string, ButcherCounterItem> = {};
  for (let r = 0; r < 5; r += 1) {
    for (let c = 0; c < 5; c += 1) {
      const [n, code, color] = names[r * 5 + c];
      trays[trayCellKey(r, c)] = mkItem(`t25_${r}_${c}`, n, code, 'Bandeja Inox', color);
    }
  }
  return {
    preset: '25_5x5',
    title: 'Balcão Padrão Executivo (25 Bandejas)',
    subtitle: 'Vitrine 5×5 (Vermelho Traseiro/Dianteiro, Suínos, Aves/Miúdos) + acrílicos lado a lado',
    scalesCount: 4,
    hasTicketDispenser: true,
    hasAerial: true,
    aerialBays: createDefaultAerialBays(),
    modules: [
      {
        id: 'mod_25_main',
        title: 'Vitrine Frontal — 25 Bandejas (5 × 5)',
        subtitle: '1ª Traseiro · Dianteiro · Suínos · Aves/Miúdos',
        color: '#0e223d',
        cols: 5,
        rows: 5,
        trays,
      },
    ],
    lowerAcrylic: createDefaultLowerAcrylic(),
    corner: createDefaultCorner(),
    notes: 'Configuração executiva 5×5 com acrílicos inferiores lado a lado (Frango Fresco | Linguiça Toscana).',
  };
}

export function createDefaultButcherCounter(): ButcherCounterData {
  return createCounterPreset36();
}

function normalizeItem(raw: unknown, fallbackId: string): ButcherCounterItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const name = typeof r.name === 'string' ? r.name.trim() : '';
  if (!name) return null;
  const id = typeof r.id === 'string' && r.id.trim() ? r.id.trim() : fallbackId;
  const code = typeof r.code === 'string' && r.code.trim() ? r.code.trim() : '---';
  const packaging =
    typeof r.packaging === 'string' && r.packaging.trim() ? r.packaging.trim() : 'Bandeja Inox';
  const color = normalizeColor(r.color, '#991b1b');
  const qty = typeof r.qty === 'string' && r.qty.trim() ? r.qty.trim() : undefined;
  const notes = typeof r.notes === 'string' && r.notes.trim() ? r.notes.trim() : undefined;
  return {
    id,
    name: name.slice(0, 80),
    code: code.slice(0, 20),
    packaging: packaging.slice(0, 24),
    color,
    ...(qty ? { qty: qty.slice(0, 32) } : {}),
    ...(notes ? { notes: notes.slice(0, 140) } : {}),
  };
}

function normalizeItemList(raw: unknown, prefix: string): ButcherCounterItem[] {
  if (!Array.isArray(raw)) return [];
  const out: ButcherCounterItem[] = [];
  raw.forEach((entry, idx) => {
    if (out.length >= MAX_COUNTER_LIST_ITEMS) return;
    const it = normalizeItem(entry, `${prefix}_${idx}`);
    if (it) out.push(it);
  });
  return out;
}

function normalizeAcrylicSections(
  rawSections: unknown,
  prefix: string
): ButcherCounterAcrylicSection[] {
  if (!Array.isArray(rawSections)) return [];
  const out: ButcherCounterAcrylicSection[] = [];
  rawSections.slice(0, MAX_COUNTER_ACRYLIC_SECTIONS).forEach((sRaw, idx) => {
    if (!sRaw || typeof sRaw !== 'object') return;
    const s = sRaw as Record<string, unknown>;
    const id = typeof s.id === 'string' && s.id.trim() ? s.id.trim().slice(0, 48) : `${prefix}_${idx + 1}`;
    const title =
      typeof s.title === 'string' && s.title.trim()
        ? s.title.trim().slice(0, 64)
        : `Acrílico ${idx + 1}`;
    const color = normalizeColor(s.color, idx === 0 ? '#ca8a04' : idx === 1 ? '#7f1d1d' : '#0369a1');
    const widthCm = clampAcrylicWidthCm(s.widthCm);
    const items = normalizeItemList(s.items, `${prefix}i_${idx}`).slice(0, MAX_COUNTER_ACRYLIC_ITEMS);
    out.push({ id, title, color, widthCm, items });
  });
  return out;
}

function syncLegacyLowerAcrylicFields(
  lower: ButcherCounterLowerAcrylic
): ButcherCounterLowerAcrylic {
  const sections = lower.sections ?? [];
  const first = sections[0];
  const second = sections[1];
  return {
    enabled: lower.enabled,
    leftTitle: first ? first.title : lower.leftTitle,
    rightTitle: second ? second.title : lower.rightTitle,
    leftItems: first ? first.items : lower.leftItems,
    rightItems: second ? second.items : lower.rightItems,
    sections,
  };
}

export function getLowerAcrylicSections(data: ButcherCounterData): ButcherCounterAcrylicSection[] {
  const lower = data.lowerAcrylic ?? createDefaultLowerAcrylic();
  if (Array.isArray(lower.sections)) {
    return lower.sections;
  }
  return [
    {
      id: 'acs_left',
      title: lower.leftTitle || 'Cortes de Frango Fresco',
      color: '#ca8a04',
      widthCm: DEFAULT_COUNTER_ACRYLIC_WIDTH_CM,
      items: lower.leftItems || [],
    },
    {
      id: 'acs_right',
      title: lower.rightTitle || 'Linguiça Toscana & Embutidos',
      color: '#7f1d1d',
      widthCm: DEFAULT_COUNTER_ACRYLIC_WIDTH_CM,
      items: lower.rightItems || [],
    },
  ];
}

export interface CounterLateralDoorDescriptor {
  kind: 'primary' | 'extra';
  doorNumber: number;
  side: ButcherCounterLateralSide;
  id: string;
  title: string;
}

export type CounterLateralSideMode = 'none' | 'left' | 'right' | 'both';

export function getCounterLateralDoorsBySide(data: ButcherCounterData): {
  left: CounterLateralDoorDescriptor[];
  right: CounterLateralDoorDescriptor[];
} {
  const left: CounterLateralDoorDescriptor[] = [];
  const right: CounterLateralDoorDescriptor[] = [];
  if (!data.corner.enabled) {
    return { left, right };
  }
  const primarySide = normalizeLateralSide(data.corner.side, 'right');
  const primaryDesc: CounterLateralDoorDescriptor = {
    kind: 'primary',
    doorNumber: 1,
    side: primarySide,
    id: 'corner_primary',
    title: data.corner.title || 'Porta 1',
  };
  if (primarySide === 'left') left.push(primaryDesc);
  else right.push(primaryDesc);

  (data.corner.sideModules || []).forEach((sm, idx) => {
    const side = normalizeLateralSide(sm.side, 'right');
    const desc: CounterLateralDoorDescriptor = {
      kind: 'extra',
      doorNumber: idx + 2,
      side,
      id: sm.id,
      title: sm.title || `Porta ${idx + 2}`,
    };
    if (side === 'left') left.push(desc);
    else right.push(desc);
  });

  return { left, right };
}

export function getCounterLateralSideMode(data: ButcherCounterData): CounterLateralSideMode {
  const { left, right } = getCounterLateralDoorsBySide(data);
  if (left.length > 0 && right.length > 0) return 'both';
  if (left.length > 0) return 'left';
  if (right.length > 0) return 'right';
  return 'none';
}

export function applyCounterLateralSidePreset(
  data: ButcherCounterData,
  mode: 'left' | 'right' | 'both'
): ButcherCounterData {
  const existing = data.corner.sideModules || [];
  if (mode === 'left' || mode === 'right') {
    return {
      ...data,
      corner: {
        ...data.corner,
        enabled: true,
        side: mode,
        sideModules: existing.map((sm) => ({ ...sm, side: mode })),
      },
    };
  }
  // mode === 'both': keep Porta 1 on its side (default 'right') and ensure at least 1 door on the opposite side
  const primarySide = normalizeLateralSide(data.corner.side, 'right');
  const oppositeSide: ButcherCounterLateralSide = primarySide === 'right' ? 'left' : 'right';
  let nextSideModules: ButcherCounterLateralModule[];
  if (existing.length === 0) {
    nextSideModules = [createDefaultSuinosLateralModule(2, oppositeSide)];
  } else {
    const hasOpposite = existing.some((sm) => normalizeLateralSide(sm.side, 'right') === oppositeSide);
    nextSideModules = hasOpposite
      ? existing
      : existing.map((sm, idx) => (idx === 0 ? { ...sm, side: oppositeSide } : sm));
  }
  return {
    ...data,
    corner: {
      ...data.corner,
      enabled: true,
      side: primarySide,
      sideModules: nextSideModules,
    },
  };
}

export function normalizeButcherCounter(raw: unknown): ButcherCounterData {
  if (!raw || typeof raw !== 'object') {
    return createDefaultButcherCounter();
  }
  const d = raw as Record<string, unknown>;
  const preset: ButcherCounterPresetKey =
    d.preset === '25_5x5' ? '25_5x5' : '36_4x3x3';

  const rawModules = Array.isArray(d.modules) ? d.modules : [];
  const modules: ButcherCounterModule[] = rawModules
    .slice(0, MAX_COUNTER_MODULES)
    .map((mRaw, idx) => {
      const m = (mRaw && typeof mRaw === 'object' ? mRaw : {}) as Record<string, unknown>;
      const cols = clampInt(m.cols, MIN_COUNTER_COLS, MAX_COUNTER_COLS, 3);
      const rows = clampInt(m.rows, MIN_COUNTER_ROWS, MAX_COUNTER_ROWS, 3);
      const trays: Record<string, ButcherCounterItem> = {};
      if (m.trays && typeof m.trays === 'object') {
        Object.entries(m.trays as Record<string, unknown>).forEach(([key, val]) => {
          const parsedKey = parseTrayCellKey(key);
          if (!parsedKey) return;
          if (parsedKey.row >= 0 && parsedKey.row < rows && parsedKey.col >= 0 && parsedKey.col < cols) {
            const it = normalizeItem(val, `tray_${idx}_${key}`);
            if (it) trays[key] = it;
          }
        });
      }
      return {
        id: typeof m.id === 'string' && m.id.trim() ? m.id.trim() : `mod_${idx + 1}`,
        title:
          typeof m.title === 'string' && m.title.trim()
            ? m.title.trim().slice(0, 64)
            : `Módulo ${idx + 1}`,
        subtitle: typeof m.subtitle === 'string' ? m.subtitle.trim().slice(0, 64) : '',
        color: normalizeColor(m.color, '#0e223d'),
        cols,
        rows,
        trays,
      };
    });

  const safeModules = modules.length > 0 ? modules : createDefaultButcherCounter().modules;

  const rawAerial = Array.isArray(d.aerialBays) ? d.aerialBays : createDefaultAerialBays();
  const aerialBays: ButcherCounterAerialBay[] = rawAerial
    .slice(0, MAX_COUNTER_AERIAL_BAYS)
    .map((bRaw, idx) => {
      const b = (bRaw && typeof bRaw === 'object' ? bRaw : {}) as Record<string, unknown>;
      return {
        id: typeof b.id === 'string' && b.id.trim() ? b.id.trim() : `aer_${idx + 1}`,
        title:
          typeof b.title === 'string' && b.title.trim()
            ? b.title.trim().slice(0, 64)
            : `Vão Aéreo ${idx + 1}`,
        hooks: normalizeItemList(b.hooks, `ah_${idx}`),
        baseItems: normalizeItemList(b.baseItems, `ab_${idx}`),
      };
    });

  const rawCorner = (d.corner && typeof d.corner === 'object'
    ? d.corner
    : createDefaultCorner()) as Record<string, unknown>;
  const defaultCorner = createDefaultCorner();

  const rawCornerCubas = normalizeItemList(rawCorner.cubas, 'cc');
  const rawSideModules = Array.isArray(rawCorner.sideModules) ? rawCorner.sideModules : [];
  const sideModules: ButcherCounterLateralModule[] = rawSideModules
    .slice(0, MAX_COUNTER_LATERAL_MODULES)
    .map((smRaw, idx) => {
      const sm = (smRaw && typeof smRaw === 'object' ? smRaw : {}) as Record<string, unknown>;
      return {
        id: typeof sm.id === 'string' && sm.id.trim() ? sm.id.trim().slice(0, 48) : `lat_${idx + 2}`,
        title:
          typeof sm.title === 'string' && sm.title.trim()
            ? sm.title.trim().slice(0, 64)
            : `Porta ${idx + 2} — Lateral`,
        subtitle: typeof sm.subtitle === 'string' ? sm.subtitle.trim().slice(0, 64) : '',
        color: normalizeColor(sm.color, '#be185d'),
        side: normalizeLateralSide(sm.side, 'right'),
        hooks: normalizeItemList(sm.hooks, `lh_${idx}`),
        baseItems: normalizeItemList(sm.baseItems, `lb_${idx}`),
        acrylicSections: normalizeAcrylicSections(sm.acrylicSections, `lacs_${idx}`),
      };
    });

  const rawLower =
    d.lowerAcrylic && typeof d.lowerAcrylic === 'object'
      ? (d.lowerAcrylic as Record<string, unknown>)
      : null;
  const defaultLower = createDefaultLowerAcrylic();

  let lowerAcrylic: ButcherCounterLowerAcrylic;
  let migratedCubas = rawCornerCubas;
  if (rawLower) {
    const leftTitle =
      typeof rawLower.leftTitle === 'string' && rawLower.leftTitle.trim()
        ? rawLower.leftTitle.trim().slice(0, 64)
        : defaultLower.leftTitle;
    const rightTitle =
      typeof rawLower.rightTitle === 'string' && rawLower.rightTitle.trim()
        ? rawLower.rightTitle.trim().slice(0, 64)
        : defaultLower.rightTitle;
    const leftItems = normalizeItemList(rawLower.leftItems, 'acl').slice(0, MAX_COUNTER_ACRYLIC_ITEMS);
    const rightItems = normalizeItemList(rawLower.rightItems, 'acr').slice(0, MAX_COUNTER_ACRYLIC_ITEMS);

    let sections: ButcherCounterAcrylicSection[];
    if (Array.isArray(rawLower.sections)) {
      sections = normalizeAcrylicSections(rawLower.sections, 'acs');
    } else {
      sections = [
        {
          id: 'acs_frango',
          title: leftTitle,
          color: '#ca8a04',
          widthCm: DEFAULT_COUNTER_ACRYLIC_WIDTH_CM,
          items: leftItems,
        },
        {
          id: 'acs_toscana',
          title: rightTitle,
          color: '#7f1d1d',
          widthCm: DEFAULT_COUNTER_ACRYLIC_WIDTH_CM,
          items: rightItems,
        },
      ];
      // Migrate legacy corner.cubas entries (e.g. Miúdos) into a 3rd acrylic section without duplicating
      const existingNames = new Set(
        [...leftItems, ...rightItems].map((it) => it.name.trim().toLowerCase())
      );
      const extraFromCubas = rawCornerCubas.filter(
        (c) => !existingNames.has(c.name.trim().toLowerCase())
      );
      if (extraFromCubas.length > 0) {
        sections.push({
          id: 'acs_miudos',
          title: 'Miúdos & Especiais',
          color: '#0369a1',
          widthCm: DEFAULT_COUNTER_ACRYLIC_WIDTH_CM,
          items: extraFromCubas.slice(0, MAX_COUNTER_ACRYLIC_ITEMS),
        });
      }
      migratedCubas = [];
    }

    lowerAcrylic = syncLegacyLowerAcrylicFields({
      enabled: rawLower.enabled !== false,
      leftTitle,
      rightTitle,
      leftItems,
      rightItems,
      sections,
    });
  } else {
    lowerAcrylic = defaultLower;
    if (rawCornerCubas.length > 0) {
      migratedCubas = [];
    }
  }

  const corner: ButcherCounterCorner = {
    enabled: rawCorner.enabled !== false,
    title:
      typeof rawCorner.title === 'string' && rawCorner.title.trim()
        ? rawCorner.title.trim().slice(0, 64)
        : defaultCorner.title,
    hasTicketPanel: rawCorner.hasTicketPanel !== false,
    side: normalizeLateralSide(rawCorner.side, 'right'),
    hooks: normalizeItemList(rawCorner.hooks, 'ch'),
    baseItems: Array.isArray(rawCorner.baseItems)
      ? normalizeItemList(rawCorner.baseItems, 'cb')
      : defaultCorner.baseItems,
    cubas: migratedCubas,
    sideModules,
  };

  return {
    preset,
    title:
      typeof d.title === 'string' && d.title.trim()
        ? d.title.trim().slice(0, 90)
        : 'Balcão de Atendimento — Boutique de Carnes',
    subtitle: typeof d.subtitle === 'string' ? d.subtitle.trim().slice(0, 120) : '',
    scalesCount: clampInt(d.scalesCount, MIN_COUNTER_SCALES, MAX_COUNTER_SCALES, 4),
    hasTicketDispenser: d.hasTicketDispenser !== false,
    hasAerial: d.hasAerial !== false,
    aerialBays,
    modules: safeModules,
    lowerAcrylic,
    corner,
    ...(typeof d.notes === 'string' && d.notes.trim() ? { notes: d.notes.trim().slice(0, 280) } : {}),
  };
}

export function cloneButcherCounter(data?: ButcherCounterData): ButcherCounterData {
  const src = data ? normalizeButcherCounter(data) : createDefaultButcherCounter();
  return JSON.parse(JSON.stringify(src)) as ButcherCounterData;
}

export function sanitizeButcherCounterForFirestore(
  data?: ButcherCounterData
): ButcherCounterData {
  const clean = normalizeButcherCounter(data);
  const sanitizeItem = (it: ButcherCounterItem): ButcherCounterItem => ({
    id: it.id,
    name: it.name,
    code: it.code,
    packaging: it.packaging,
    color: it.color,
    ...(it.qty ? { qty: it.qty } : {}),
    ...(it.notes ? { notes: it.notes } : {}),
  });
  const sanitizeSections = (secs: ButcherCounterAcrylicSection[]): ButcherCounterAcrylicSection[] =>
    secs.map((s, idx) => ({
      id: s.id,
      title: s.title.trim() || `Acrílico ${idx + 1}`,
      color: s.color,
      widthCm: clampAcrylicWidthCm(s.widthCm),
      items: s.items.map(sanitizeItem),
    }));

  const sections = sanitizeSections(getLowerAcrylicSections(clean));
  const syncedLower = syncLegacyLowerAcrylicFields({
    enabled: clean.lowerAcrylic?.enabled ?? true,
    leftTitle: clean.lowerAcrylic?.leftTitle || 'Cortes de Frango Fresco',
    rightTitle: clean.lowerAcrylic?.rightTitle || 'Linguiça Toscana & Embutidos',
    leftItems: clean.lowerAcrylic?.leftItems || [],
    rightItems: clean.lowerAcrylic?.rightItems || [],
    sections,
  });

  return {
    preset: clean.preset,
    title: clean.title,
    subtitle: clean.subtitle,
    scalesCount: clean.scalesCount,
    hasTicketDispenser: clean.hasTicketDispenser,
    hasAerial: clean.hasAerial,
    aerialBays: clean.aerialBays.map((b) => ({
      id: b.id,
      title: b.title,
      hooks: b.hooks.map(sanitizeItem),
      baseItems: b.baseItems.map(sanitizeItem),
    })),
    modules: clean.modules.map((m) => {
      const trays: Record<string, ButcherCounterItem> = {};
      Object.entries(m.trays).forEach(([k, v]) => {
        trays[k] = sanitizeItem(v);
      });
      return {
        id: m.id,
        title: m.title,
        subtitle: m.subtitle,
        color: m.color,
        cols: m.cols,
        rows: m.rows,
        trays,
      };
    }),
    lowerAcrylic: {
      enabled: syncedLower.enabled,
      leftTitle: syncedLower.leftTitle.trim() || 'Acrílico 1',
      rightTitle: syncedLower.rightTitle.trim() || 'Acrílico 2',
      leftItems: syncedLower.leftItems.map(sanitizeItem),
      rightItems: syncedLower.rightItems.map(sanitizeItem),
      sections,
    },
    corner: {
      enabled: clean.corner.enabled,
      title: clean.corner.title,
      hasTicketPanel: clean.corner.hasTicketPanel,
      side: normalizeLateralSide(clean.corner.side, 'right'),
      hooks: clean.corner.hooks.map(sanitizeItem),
      baseItems: (clean.corner.baseItems || []).map(sanitizeItem),
      cubas: clean.corner.cubas.map(sanitizeItem),
      sideModules: (clean.corner.sideModules || []).map((sm, idx) => ({
        id: sm.id,
        title: sm.title.trim() || `Porta ${idx + 2}`,
        subtitle: sm.subtitle,
        color: sm.color,
        side: normalizeLateralSide(sm.side, 'right'),
        hooks: sm.hooks.map(sanitizeItem),
        baseItems: sm.baseItems.map(sanitizeItem),
        acrylicSections: sanitizeSections(sm.acrylicSections),
      })),
    },
    ...(clean.notes ? { notes: clean.notes } : {}),
  };
}

export function computeButcherCounterStats(data: ButcherCounterData): {
  modulesCount: number;
  traySlotsTotal: number;
  traySlotsFilled: number;
  emptyTraySlots: number;
  occupancyPercent: number;
  aerialHooksCount: number;
  aerialBaseCount: number;
  acrylicLeftCount: number;
  acrylicRightCount: number;
  acrylicTotalCount: number;
  acrylicSectionsCount: number;
  cornerHooksCount: number;
  cornerBaseCount: number;
  cornerCubasCount: number;
  lateralModulesCount: number;
  pendingCodeCount: number;
  totalProducts: number;
  sectorBreakdown: Array<{ color: string; label: string; count: number }>;
} {
  let traySlotsTotal = 0;
  let traySlotsFilled = 0;
  let pendingCodeCount = 0;
  const colorCountMap = new Map<string, number>();

  const trackItem = (it: ButcherCounterItem) => {
    const codeClean = (it.code || '').trim();
    if (!codeClean || codeClean === '---' || codeClean === '0' || /^pend/i.test(codeClean)) {
      pendingCodeCount += 1;
    }
    const c = (it.color || '#334155').toLowerCase();
    colorCountMap.set(c, (colorCountMap.get(c) || 0) + 1);
  };

  data.modules.forEach((m) => {
    traySlotsTotal += m.cols * m.rows;
    Object.values(m.trays).forEach((it) => {
      traySlotsFilled += 1;
      trackItem(it);
    });
  });

  const aerialHooksCount = data.hasAerial
    ? data.aerialBays.reduce((acc, b) => {
        b.hooks.forEach(trackItem);
        return acc + b.hooks.length;
      }, 0)
    : 0;
  const aerialBaseCount = data.hasAerial
    ? data.aerialBays.reduce((acc, b) => {
        b.baseItems.forEach(trackItem);
        return acc + b.baseItems.length;
      }, 0)
    : 0;

  const lower = data.lowerAcrylic;
  const lowerSections = lower && lower.enabled ? getLowerAcrylicSections(data) : [];
  const acrylicSectionsCount = lowerSections.length;
  const acrylicLeftCount = lowerSections[0]?.items.length ?? 0;
  const acrylicRightCount = lowerSections[1]?.items.length ?? 0;
  const acrylicTotalCount = lowerSections.reduce((acc, sec) => {
    sec.items.forEach(trackItem);
    return acc + sec.items.length;
  }, 0);

  let cornerHooksCount = 0;
  let cornerBaseCount = 0;
  let cornerCubasCount = 0;
  let sideModulesAcrylicCount = 0;
  const sideModules = data.corner.enabled ? data.corner.sideModules || [] : [];

  if (data.corner.enabled) {
    data.corner.hooks.forEach((it) => {
      trackItem(it);
      cornerHooksCount += 1;
    });
    (data.corner.baseItems || []).forEach((it) => {
      trackItem(it);
      cornerBaseCount += 1;
    });
    data.corner.cubas.forEach((it) => {
      trackItem(it);
      cornerCubasCount += 1;
    });
    sideModules.forEach((sm) => {
      sm.hooks.forEach((it) => {
        trackItem(it);
        cornerHooksCount += 1;
      });
      sm.baseItems.forEach((it) => {
        trackItem(it);
        cornerBaseCount += 1;
      });
      sm.acrylicSections.forEach((sec) => {
        sec.items.forEach((it) => {
          trackItem(it);
          sideModulesAcrylicCount += 1;
        });
      });
    });
  }

  const lateralModulesCount = data.corner.enabled ? 1 + sideModules.length : 0;
  const emptyTraySlots = Math.max(0, traySlotsTotal - traySlotsFilled);
  const occupancyPercent =
    traySlotsTotal > 0 ? Math.round((traySlotsFilled / traySlotsTotal) * 100) : 0;

  const sectorBreakdown = [...colorCountMap.entries()]
    .map(([color, count]) => ({
      color,
      label: getCounterSectorLabel(color),
      count,
    }))
    .sort((a, b) => b.count - a.count);

  return {
    modulesCount: data.modules.length,
    traySlotsTotal,
    traySlotsFilled,
    emptyTraySlots,
    occupancyPercent,
    aerialHooksCount,
    aerialBaseCount,
    acrylicLeftCount,
    acrylicRightCount,
    acrylicTotalCount,
    acrylicSectionsCount,
    cornerHooksCount,
    cornerBaseCount,
    cornerCubasCount: cornerCubasCount + sideModulesAcrylicCount,
    lateralModulesCount,
    pendingCodeCount,
    totalProducts:
      traySlotsFilled +
      aerialHooksCount +
      aerialBaseCount +
      acrylicTotalCount +
      cornerHooksCount +
      cornerBaseCount +
      cornerCubasCount +
      sideModulesAcrylicCount,
    sectorBreakdown,
  };
}

/* ========================= IMMUTABLE EDIT HELPERS ========================= */

export function updateCounterMeta(
  data: ButcherCounterData,
  patch: Partial<Pick<ButcherCounterData, 'title' | 'subtitle' | 'scalesCount' | 'hasTicketDispenser' | 'hasAerial' | 'notes'>>
): ButcherCounterData {
  return {
    ...data,
    ...(patch.title !== undefined ? { title: patch.title.slice(0, 90) } : {}),
    ...(patch.subtitle !== undefined ? { subtitle: patch.subtitle.slice(0, 120) } : {}),
    ...(patch.scalesCount !== undefined
      ? { scalesCount: clampInt(patch.scalesCount, MIN_COUNTER_SCALES, MAX_COUNTER_SCALES, data.scalesCount) }
      : {}),
    ...(patch.hasTicketDispenser !== undefined ? { hasTicketDispenser: patch.hasTicketDispenser } : {}),
    ...(patch.hasAerial !== undefined ? { hasAerial: patch.hasAerial } : {}),
    ...(patch.notes !== undefined
      ? patch.notes.trim()
        ? { notes: patch.notes.slice(0, 280) }
        : { notes: '' }
      : {}),
  };
}

export function addCounterModule(data: ButcherCounterData): ButcherCounterData {
  if (data.modules.length >= MAX_COUNTER_MODULES) return data;
  const nextIdx = data.modules.length + 1;
  const nextMod: ButcherCounterModule = {
    id: makeId('mod'),
    title: `Módulo ${nextIdx} — Novos Cortes`,
    subtitle: 'Vitrine Refrigerada',
    color: '#334155',
    cols: 3,
    rows: 3,
    trays: {},
  };
  return { ...data, modules: [...data.modules, nextMod] };
}

export function removeCounterModule(data: ButcherCounterData, moduleId: string): ButcherCounterData {
  if (data.modules.length <= MIN_COUNTER_MODULES) return data;
  return { ...data, modules: data.modules.filter((m) => m.id !== moduleId) };
}

export function updateCounterModule(
  data: ButcherCounterData,
  moduleId: string,
  patch: Partial<Pick<ButcherCounterModule, 'title' | 'subtitle' | 'color' | 'cols' | 'rows'>>
): ButcherCounterData {
  return {
    ...data,
    modules: data.modules.map((m) => {
      if (m.id !== moduleId) return m;
      const nextCols =
        patch.cols !== undefined
          ? clampInt(patch.cols, MIN_COUNTER_COLS, MAX_COUNTER_COLS, m.cols)
          : m.cols;
      const nextRows =
        patch.rows !== undefined
          ? clampInt(patch.rows, MIN_COUNTER_ROWS, MAX_COUNTER_ROWS, m.rows)
          : m.rows;
      let nextTrays = m.trays;
      if (nextCols !== m.cols || nextRows !== m.rows) {
        nextTrays = {};
        Object.entries(m.trays).forEach(([key, val]) => {
          const parsed = parseTrayCellKey(key);
          if (parsed && parsed.row >= 0 && parsed.row < nextRows && parsed.col >= 0 && parsed.col < nextCols) {
            nextTrays[key] = val;
          }
        });
      }
      return {
        ...m,
        title: typeof patch.title === 'string' ? patch.title.slice(0, 64) : m.title,
        subtitle: typeof patch.subtitle === 'string' ? patch.subtitle.slice(0, 64) : m.subtitle,
        color: patch.color !== undefined ? normalizeColor(patch.color, m.color) : m.color,
        cols: nextCols,
        rows: nextRows,
        trays: nextTrays,
      };
    }),
  };
}

export function setCounterTrayItem(
  data: ButcherCounterData,
  moduleId: string,
  row: number,
  col: number,
  item: Omit<ButcherCounterItem, 'id'> | null
): ButcherCounterData {
  const key = trayCellKey(row, col);
  return {
    ...data,
    modules: data.modules.map((m) => {
      if (m.id !== moduleId) return m;
      const nextTrays = { ...m.trays };
      if (!item || !item.name.trim()) {
        delete nextTrays[key];
      } else {
        const existingId = nextTrays[key]?.id;
        nextTrays[key] = {
          id: existingId || makeId('tray'),
          name: item.name.trim(),
          code: (item.code || '---').trim(),
          packaging: (item.packaging || 'Bandeja Inox').trim(),
          color: normalizeColor(item.color, m.color),
          ...(item.qty?.trim() ? { qty: item.qty.trim() } : {}),
          ...(item.notes?.trim() ? { notes: item.notes.trim() } : {}),
        };
      }
      return { ...m, trays: nextTrays };
    }),
  };
}

export function moveCounterModule(
  data: ButcherCounterData,
  moduleId: string,
  dir: -1 | 1
): ButcherCounterData {
  const idx = data.modules.findIndex((m) => m.id === moduleId);
  const target = idx + dir;
  if (idx < 0 || target < 0 || target >= data.modules.length) return data;
  const next = [...data.modules];
  const [el] = next.splice(idx, 1);
  next.splice(target, 0, el);
  return { ...data, modules: next };
}

export function duplicateCounterModule(
  data: ButcherCounterData,
  moduleId: string
): ButcherCounterData {
  if (data.modules.length >= MAX_COUNTER_MODULES) return data;
  const idx = data.modules.findIndex((m) => m.id === moduleId);
  if (idx < 0) return data;
  const src = data.modules[idx];
  const trays: Record<string, ButcherCounterItem> = {};
  Object.entries(src.trays).forEach(([k, v]) => {
    trays[k] = { ...v, id: makeId('tray') };
  });
  const copy: ButcherCounterModule = {
    ...src,
    id: makeId('mod'),
    title: `${src.title} (Cópia)`.slice(0, 64),
    trays,
  };
  const next = [...data.modules];
  next.splice(idx + 1, 0, copy);
  return { ...data, modules: next };
}

export function moveOrSwapCounterTray(
  data: ButcherCounterData,
  fromModuleId: string,
  fromRow: number,
  fromCol: number,
  toModuleId: string,
  toRow: number,
  toCol: number
): ButcherCounterData {
  if (fromModuleId === toModuleId && fromRow === toRow && fromCol === toCol) return data;
  const fromMod = data.modules.find((m) => m.id === fromModuleId);
  const toMod = data.modules.find((m) => m.id === toModuleId);
  if (!fromMod || !toMod) return data;
  if (
    fromRow < 0 || fromRow >= fromMod.rows || fromCol < 0 || fromCol >= fromMod.cols ||
    toRow < 0 || toRow >= toMod.rows || toCol < 0 || toCol >= toMod.cols
  ) {
    return data;
  }
  const fromKey = trayCellKey(fromRow, fromCol);
  const toKey = trayCellKey(toRow, toCol);
  const fromItem = fromMod.trays[fromKey];
  const toItem = toMod.trays[toKey];
  if (!fromItem && !toItem) return data;

  return {
    ...data,
    modules: data.modules.map((m) => {
      if (m.id !== fromModuleId && m.id !== toModuleId) return m;
      const nextTrays = { ...m.trays };
      if (m.id === fromModuleId && m.id === toModuleId) {
        if (toItem) nextTrays[fromKey] = toItem;
        else delete nextTrays[fromKey];
        if (fromItem) nextTrays[toKey] = fromItem;
        else delete nextTrays[toKey];
      } else if (m.id === fromModuleId) {
        if (toItem) nextTrays[fromKey] = toItem;
        else delete nextTrays[fromKey];
      } else if (m.id === toModuleId) {
        if (fromItem) nextTrays[toKey] = fromItem;
        else delete nextTrays[toKey];
      }
      return { ...m, trays: nextTrays };
    }),
  };
}

export function duplicateCounterTrayToEmpty(
  data: ButcherCounterData,
  moduleId: string,
  row: number,
  col: number
): { next: ButcherCounterData; placedAt: { row: number; col: number } | null } {
  const mod = data.modules.find((m) => m.id === moduleId);
  if (!mod) return { next: data, placedAt: null };
  const src = mod.trays[trayCellKey(row, col)];
  if (!src) return { next: data, placedAt: null };
  for (let r = 0; r < mod.rows; r += 1) {
    for (let c = 0; c < mod.cols; c += 1) {
      const k = trayCellKey(r, c);
      if (!mod.trays[k]) {
        return {
          placedAt: { row: r, col: c },
          next: {
            ...data,
            modules: data.modules.map((m) =>
              m.id === moduleId
                ? { ...m, trays: { ...m.trays, [k]: { ...src, id: makeId('tray') } } }
                : m
            ),
          },
        };
      }
    }
  }
  return { next: data, placedAt: null };
}

export function updateCounterLowerAcrylic(
  data: ButcherCounterData,
  patch: Partial<Pick<ButcherCounterLowerAcrylic, 'enabled' | 'leftTitle' | 'rightTitle'>>
): ButcherCounterData {
  const current = data.lowerAcrylic ?? createDefaultLowerAcrylic();
  const baseSections = getLowerAcrylicSections(data);
  const nextSections = baseSections.map((sec, idx) => {
    if (idx === 0 && typeof patch.leftTitle === 'string') {
      return { ...sec, title: patch.leftTitle.slice(0, 64) };
    }
    if (idx === 1 && typeof patch.rightTitle === 'string') {
      return { ...sec, title: patch.rightTitle.slice(0, 64) };
    }
    return sec;
  });
  return {
    ...data,
    lowerAcrylic: syncLegacyLowerAcrylicFields({
      ...current,
      ...patch,
      leftTitle:
        typeof patch.leftTitle === 'string'
          ? patch.leftTitle.slice(0, 64)
          : current.leftTitle,
      rightTitle:
        typeof patch.rightTitle === 'string'
          ? patch.rightTitle.slice(0, 64)
          : current.rightTitle,
      sections: nextSections,
    }),
  };
}

export function addCounterAcrylicSection(
  data: ButcherCounterData,
  title?: string,
  color = '#991b1b',
  widthCm = DEFAULT_COUNTER_ACRYLIC_WIDTH_CM
): ButcherCounterData {
  const current = data.lowerAcrylic ?? createDefaultLowerAcrylic();
  const sections = getLowerAcrylicSections(data);
  if (sections.length >= MAX_COUNTER_ACRYLIC_SECTIONS) return data;
  const idx = sections.length + 1;
  const nextSec: ButcherCounterAcrylicSection = {
    id: makeId('acs'),
    title: (title || `Acrílico ${idx} — Novos Cortes`).slice(0, 64),
    color: normalizeColor(color, '#991b1b'),
    widthCm: clampAcrylicWidthCm(widthCm),
    items: [],
  };
  return {
    ...data,
    lowerAcrylic: syncLegacyLowerAcrylicFields({
      ...current,
      enabled: true,
      sections: [...sections, nextSec],
    }),
  };
}

export function removeCounterAcrylicSection(
  data: ButcherCounterData,
  sectionId: string
): ButcherCounterData {
  const current = data.lowerAcrylic ?? createDefaultLowerAcrylic();
  const sections = getLowerAcrylicSections(data).filter((s) => s.id !== sectionId);
  return {
    ...data,
    lowerAcrylic: syncLegacyLowerAcrylicFields({
      ...current,
      sections,
    }),
  };
}

export function updateCounterAcrylicSection(
  data: ButcherCounterData,
  sectionId: string,
  patch: Partial<Pick<ButcherCounterAcrylicSection, 'title' | 'color' | 'widthCm'>>
): ButcherCounterData {
  const current = data.lowerAcrylic ?? createDefaultLowerAcrylic();
  const sections = getLowerAcrylicSections(data).map((s) =>
    s.id === sectionId
      ? {
          ...s,
          ...(typeof patch.title === 'string' ? { title: patch.title.slice(0, 64) } : {}),
          ...(patch.color !== undefined ? { color: normalizeColor(patch.color, s.color) } : {}),
          ...(patch.widthCm !== undefined ? { widthCm: clampAcrylicWidthCm(patch.widthCm) } : {}),
        }
      : s
  );
  return {
    ...data,
    lowerAcrylic: syncLegacyLowerAcrylicFields({
      ...current,
      sections,
    }),
  };
}

export function moveCounterAcrylicSection(
  data: ButcherCounterData,
  sectionId: string,
  dir: -1 | 1
): ButcherCounterData {
  const current = data.lowerAcrylic ?? createDefaultLowerAcrylic();
  const sections = [...getLowerAcrylicSections(data)];
  const idx = sections.findIndex((s) => s.id === sectionId);
  const target = idx + dir;
  if (idx < 0 || target < 0 || target >= sections.length) return data;
  const [el] = sections.splice(idx, 1);
  sections.splice(target, 0, el);
  return {
    ...data,
    lowerAcrylic: syncLegacyLowerAcrylicFields({
      ...current,
      sections,
    }),
  };
}

export function addCounterAerialBay(data: ButcherCounterData): ButcherCounterData {
  if (data.aerialBays.length >= MAX_COUNTER_AERIAL_BAYS) return data;
  const idx = data.aerialBays.length + 1;
  return {
    ...data,
    hasAerial: true,
    aerialBays: [
      ...data.aerialBays,
      {
        id: makeId('aer'),
        title: `Vão ${idx} — Novos Pendurados`,
        hooks: [],
        baseItems: [],
      },
    ],
  };
}

export function removeCounterAerialBay(data: ButcherCounterData, bayId: string): ButcherCounterData {
  return {
    ...data,
    aerialBays: data.aerialBays.filter((b) => b.id !== bayId),
  };
}

export function updateCounterAerialBayTitle(
  data: ButcherCounterData,
  bayId: string,
  title: string
): ButcherCounterData {
  return {
    ...data,
    aerialBays: data.aerialBays.map((b) =>
      b.id === bayId ? { ...b, title: title.slice(0, 64) } : b
    ),
  };
}

export function updateCounterCorner(
  data: ButcherCounterData,
  patch: Partial<Pick<ButcherCounterCorner, 'enabled' | 'title' | 'hasTicketPanel' | 'side'>>
): ButcherCounterData {
  return {
    ...data,
    corner: {
      ...data.corner,
      ...patch,
      ...(patch.side !== undefined ? { side: normalizeLateralSide(patch.side, 'right') } : {}),
      title:
        typeof patch.title === 'string'
          ? patch.title.slice(0, 64)
          : data.corner.title,
    },
  };
}

export function addCounterLateralModule(
  data: ButcherCounterData,
  presetKind: 'suinos' | 'custom' = 'suinos',
  side?: ButcherCounterLateralSide
): ButcherCounterData {
  const existing = data.corner.sideModules || [];
  if (existing.length >= MAX_COUNTER_LATERAL_MODULES) return data;
  const nextIndex = existing.length + 2;
  const primarySide = normalizeLateralSide(data.corner.side, 'right');
  const resolvedSide: ButcherCounterLateralSide =
    side ?? (existing.length === 0 ? (primarySide === 'right' ? 'left' : 'right') : primarySide);
  const mod: ButcherCounterLateralModule =
    presetKind === 'suinos'
      ? createDefaultSuinosLateralModule(nextIndex, resolvedSide)
      : {
          id: makeId('lat'),
          title: `Porta ${nextIndex} — Novo Setor`,
          subtitle: 'Setor Editável',
          color: '#334155',
          side: resolvedSide,
          hooks: [],
          baseItems: [],
          acrylicSections: [
            {
              id: makeId('lacs'),
              title: 'Acrílico Inferior',
              color: '#334155',
              widthCm: DEFAULT_COUNTER_ACRYLIC_WIDTH_CM,
              items: [],
            },
          ],
        };
  return {
    ...data,
    corner: {
      ...data.corner,
      enabled: true,
      sideModules: [...existing, mod],
    },
  };
}

export function removeCounterLateralModule(
  data: ButcherCounterData,
  lateralId: string
): ButcherCounterData {
  const existing = data.corner.sideModules || [];
  return {
    ...data,
    corner: {
      ...data.corner,
      sideModules: existing.filter((m) => m.id !== lateralId),
    },
  };
}

export function updateCounterLateralModule(
  data: ButcherCounterData,
  lateralId: string,
  patch: Partial<Pick<ButcherCounterLateralModule, 'title' | 'subtitle' | 'color' | 'side'>>
): ButcherCounterData {
  const existing = data.corner.sideModules || [];
  return {
    ...data,
    corner: {
      ...data.corner,
      sideModules: existing.map((m) =>
        m.id === lateralId
          ? {
              ...m,
              ...(typeof patch.title === 'string' ? { title: patch.title.slice(0, 64) } : {}),
              ...(typeof patch.subtitle === 'string' ? { subtitle: patch.subtitle.slice(0, 64) } : {}),
              ...(patch.color !== undefined ? { color: normalizeColor(patch.color, m.color) } : {}),
              ...(patch.side !== undefined
                ? { side: normalizeLateralSide(patch.side, normalizeLateralSide(m.side, 'right')) }
                : {}),
            }
          : m
      ),
    },
  };
}

export function moveCounterLateralModule(
  data: ButcherCounterData,
  lateralId: string,
  dir: -1 | 1
): ButcherCounterData {
  const existing = [...(data.corner.sideModules || [])];
  const idx = existing.findIndex((m) => m.id === lateralId);
  const target = idx + dir;
  if (idx < 0 || target < 0 || target >= existing.length) return data;
  const [el] = existing.splice(idx, 1);
  existing.splice(target, 0, el);
  return {
    ...data,
    corner: {
      ...data.corner,
      sideModules: existing,
    },
  };
}

export function addCounterLateralAcrylicSection(
  data: ButcherCounterData,
  lateralId: string,
  title?: string,
  color?: string,
  widthCm = DEFAULT_COUNTER_ACRYLIC_WIDTH_CM
): ButcherCounterData {
  const existing = data.corner.sideModules || [];
  return {
    ...data,
    corner: {
      ...data.corner,
      sideModules: existing.map((m) => {
        if (m.id !== lateralId) return m;
        if (m.acrylicSections.length >= MAX_COUNTER_ACRYLIC_SECTIONS) return m;
        const idx = m.acrylicSections.length + 1;
        return {
          ...m,
          acrylicSections: [
            ...m.acrylicSections,
            {
              id: makeId('lacs'),
              title: (title || `Acrílico ${idx}`).slice(0, 64),
              color: normalizeColor(color, m.color),
              widthCm: clampAcrylicWidthCm(widthCm),
              items: [],
            },
          ],
        };
      }),
    },
  };
}

export function removeCounterLateralAcrylicSection(
  data: ButcherCounterData,
  lateralId: string,
  sectionId: string
): ButcherCounterData {
  const existing = data.corner.sideModules || [];
  return {
    ...data,
    corner: {
      ...data.corner,
      sideModules: existing.map((m) =>
        m.id === lateralId
          ? { ...m, acrylicSections: m.acrylicSections.filter((s) => s.id !== sectionId) }
          : m
      ),
    },
  };
}

export function updateCounterLateralAcrylicSection(
  data: ButcherCounterData,
  lateralId: string,
  sectionId: string,
  patch: Partial<Pick<ButcherCounterAcrylicSection, 'title' | 'color' | 'widthCm'>>
): ButcherCounterData {
  const existing = data.corner.sideModules || [];
  return {
    ...data,
    corner: {
      ...data.corner,
      sideModules: existing.map((m) =>
        m.id === lateralId
          ? {
              ...m,
              acrylicSections: m.acrylicSections.map((s) =>
                s.id === sectionId
                  ? {
                      ...s,
                      ...(typeof patch.title === 'string' ? { title: patch.title.slice(0, 64) } : {}),
                      ...(patch.color !== undefined ? { color: normalizeColor(patch.color, s.color) } : {}),
                      ...(patch.widthCm !== undefined
                        ? { widthCm: clampAcrylicWidthCm(patch.widthCm) }
                        : {}),
                    }
                  : s
              ),
            }
          : m
      ),
    },
  };
}

export function moveCounterLateralAcrylicSection(
  data: ButcherCounterData,
  lateralId: string,
  sectionId: string,
  dir: -1 | 1
): ButcherCounterData {
  const existing = data.corner.sideModules || [];
  return {
    ...data,
    corner: {
      ...data.corner,
      sideModules: existing.map((m) => {
        if (m.id !== lateralId) return m;
        const arr = [...m.acrylicSections];
        const idx = arr.findIndex((s) => s.id === sectionId);
        const target = idx + dir;
        if (idx < 0 || target < 0 || target >= arr.length) return m;
        const [el] = arr.splice(idx, 1);
        arr.splice(target, 0, el);
        return { ...m, acrylicSections: arr };
      }),
    },
  };
}

function splitCompositeKey(composite?: string): { lateralId: string; sectionId: string } {
  const [lateralId = '', sectionId = ''] = (composite || '').split('::');
  return { lateralId, sectionId };
}

export function upsertCounterListItem(
  data: ButcherCounterData,
  zone: Exclude<ButcherCounterZoneKey, 'tray'>,
  bayId: string | undefined,
  item: Omit<ButcherCounterItem, 'id'> & { id?: string }
): ButcherCounterData {
  const prefix =
    zone === 'aerial_hook'
      ? 'ah'
      : zone === 'aerial_base'
        ? 'ab'
        : zone === 'acrylic_left'
          ? 'acl'
          : zone === 'acrylic_right'
            ? 'acr'
            : zone === 'acrylic_section'
              ? 'acs'
              : zone === 'corner_hook'
                ? 'ch'
                : zone === 'corner_base'
                  ? 'cb'
                  : zone === 'lateral_hook'
                    ? 'lh'
                    : zone === 'lateral_base'
                      ? 'lb'
                      : zone === 'lateral_acrylic'
                        ? 'lai'
                        : 'cc';
  const defaultPack =
    zone === 'corner_cuba' ||
    zone === 'acrylic_left' ||
    zone === 'acrylic_right' ||
    zone === 'acrylic_section' ||
    zone === 'lateral_acrylic'
      ? 'Cuba Acrílico'
      : zone === 'aerial_base' || zone === 'corner_base' || zone === 'lateral_base'
        ? 'Bandeja Inox'
        : 'Gancho';
  const defaultColor =
    zone === 'acrylic_right'
      ? '#7f1d1d'
      : zone === 'corner_cuba' || zone === 'acrylic_left'
        ? '#ca8a04'
        : zone === 'lateral_hook' || zone === 'lateral_base' || zone === 'lateral_acrylic'
          ? '#be185d'
          : '#991b1b';

  const built: ButcherCounterItem = {
    id: item.id || makeId(prefix),
    name: item.name.trim(),
    code: (item.code || '---').trim(),
    packaging: (item.packaging || defaultPack).trim(),
    color: normalizeColor(item.color, defaultColor),
    ...(item.qty?.trim() ? { qty: item.qty.trim() } : {}),
    ...(item.notes?.trim() ? { notes: item.notes.trim() } : {}),
  };

  const upsert = (arr: ButcherCounterItem[], maxLen: number) => {
    if (item.id && arr.some((x) => x.id === item.id)) {
      return arr.map((x) => (x.id === item.id ? built : x));
    }
    if (arr.length >= maxLen) return arr;
    return [...arr, built];
  };

  if (zone === 'aerial_hook' || zone === 'aerial_base') {
    return {
      ...data,
      aerialBays: data.aerialBays.map((b) => {
        if (b.id !== bayId) return b;
        return zone === 'aerial_hook'
          ? { ...b, hooks: upsert(b.hooks, MAX_COUNTER_LIST_ITEMS) }
          : { ...b, baseItems: upsert(b.baseItems, MAX_COUNTER_LIST_ITEMS) };
      }),
    };
  }
  if (zone === 'acrylic_left' || zone === 'acrylic_right' || zone === 'acrylic_section') {
    const current = data.lowerAcrylic ?? createDefaultLowerAcrylic();
    const sections = getLowerAcrylicSections(data);
    const targetSectionId =
      zone === 'acrylic_section'
        ? bayId
        : zone === 'acrylic_left'
          ? sections[0]?.id
          : sections[1]?.id;
    const nextSections = targetSectionId
      ? sections.map((sec) =>
          sec.id === targetSectionId
            ? { ...sec, items: upsert(sec.items, MAX_COUNTER_ACRYLIC_ITEMS) }
            : sec
        )
      : sections;
    return {
      ...data,
      lowerAcrylic: syncLegacyLowerAcrylicFields({
        ...current,
        sections: nextSections,
      }),
    };
  }
  if (zone === 'corner_hook') {
    return {
      ...data,
      corner: { ...data.corner, hooks: upsert(data.corner.hooks, MAX_COUNTER_LIST_ITEMS) },
    };
  }
  if (zone === 'corner_base') {
    return {
      ...data,
      corner: {
        ...data.corner,
        baseItems: upsert(data.corner.baseItems || [], MAX_COUNTER_LIST_ITEMS),
      },
    };
  }
  if (zone === 'lateral_hook' || zone === 'lateral_base') {
    const sideModules = data.corner.sideModules || [];
    return {
      ...data,
      corner: {
        ...data.corner,
        sideModules: sideModules.map((m) => {
          if (m.id !== bayId) return m;
          return zone === 'lateral_hook'
            ? { ...m, hooks: upsert(m.hooks, MAX_COUNTER_LIST_ITEMS) }
            : { ...m, baseItems: upsert(m.baseItems, MAX_COUNTER_LIST_ITEMS) };
        }),
      },
    };
  }
  if (zone === 'lateral_acrylic') {
    const { lateralId, sectionId } = splitCompositeKey(bayId);
    const sideModules = data.corner.sideModules || [];
    return {
      ...data,
      corner: {
        ...data.corner,
        sideModules: sideModules.map((m) =>
          m.id === lateralId
            ? {
                ...m,
                acrylicSections: m.acrylicSections.map((sec) =>
                  sec.id === sectionId
                    ? { ...sec, items: upsert(sec.items, MAX_COUNTER_ACRYLIC_ITEMS) }
                    : sec
                ),
              }
            : m
        ),
      },
    };
  }
  return {
    ...data,
    corner: { ...data.corner, cubas: upsert(data.corner.cubas, MAX_COUNTER_LIST_ITEMS) },
  };
}

export function removeCounterListItem(
  data: ButcherCounterData,
  zone: Exclude<ButcherCounterZoneKey, 'tray'>,
  itemId: string,
  bayId?: string
): ButcherCounterData {
  if (zone === 'aerial_hook' || zone === 'aerial_base') {
    return {
      ...data,
      aerialBays: data.aerialBays.map((b) => {
        if (bayId && b.id !== bayId) return b;
        return zone === 'aerial_hook'
          ? { ...b, hooks: b.hooks.filter((x) => x.id !== itemId) }
          : { ...b, baseItems: b.baseItems.filter((x) => x.id !== itemId) };
      }),
    };
  }
  if (zone === 'acrylic_left' || zone === 'acrylic_right' || zone === 'acrylic_section') {
    const current = data.lowerAcrylic ?? createDefaultLowerAcrylic();
    const sections = getLowerAcrylicSections(data);
    const targetSectionId =
      zone === 'acrylic_section'
        ? bayId
        : zone === 'acrylic_left'
          ? sections[0]?.id
          : sections[1]?.id;
    const nextSections = sections.map((sec) =>
      !targetSectionId || sec.id === targetSectionId
        ? { ...sec, items: sec.items.filter((x) => x.id !== itemId) }
        : sec
    );
    return {
      ...data,
      lowerAcrylic: syncLegacyLowerAcrylicFields({
        ...current,
        sections: nextSections,
      }),
    };
  }
  if (zone === 'corner_hook') {
    return { ...data, corner: { ...data.corner, hooks: data.corner.hooks.filter((x) => x.id !== itemId) } };
  }
  if (zone === 'corner_base') {
    return {
      ...data,
      corner: {
        ...data.corner,
        baseItems: (data.corner.baseItems || []).filter((x) => x.id !== itemId),
      },
    };
  }
  if (zone === 'lateral_hook' || zone === 'lateral_base') {
    const sideModules = data.corner.sideModules || [];
    return {
      ...data,
      corner: {
        ...data.corner,
        sideModules: sideModules.map((m) => {
          if (bayId && m.id !== bayId) return m;
          return zone === 'lateral_hook'
            ? { ...m, hooks: m.hooks.filter((x) => x.id !== itemId) }
            : { ...m, baseItems: m.baseItems.filter((x) => x.id !== itemId) };
        }),
      },
    };
  }
  if (zone === 'lateral_acrylic') {
    const { lateralId, sectionId } = splitCompositeKey(bayId);
    const sideModules = data.corner.sideModules || [];
    return {
      ...data,
      corner: {
        ...data.corner,
        sideModules: sideModules.map((m) =>
          !lateralId || m.id === lateralId
            ? {
                ...m,
                acrylicSections: m.acrylicSections.map((sec) =>
                  !sectionId || sec.id === sectionId
                    ? { ...sec, items: sec.items.filter((x) => x.id !== itemId) }
                    : sec
                ),
              }
            : m
        ),
      },
    };
  }
  return { ...data, corner: { ...data.corner, cubas: data.corner.cubas.filter((x) => x.id !== itemId) } };
}

export function moveCounterListItem(
  data: ButcherCounterData,
  zone: Exclude<ButcherCounterZoneKey, 'tray'>,
  itemId: string,
  dir: -1 | 1,
  bayId?: string
): ButcherCounterData {
  const shift = (arr: ButcherCounterItem[]) => {
    const idx = arr.findIndex((x) => x.id === itemId);
    const target = idx + dir;
    if (idx < 0 || target < 0 || target >= arr.length) return arr;
    const next = [...arr];
    const [el] = next.splice(idx, 1);
    next.splice(target, 0, el);
    return next;
  };
  if (zone === 'aerial_hook' || zone === 'aerial_base') {
    return {
      ...data,
      aerialBays: data.aerialBays.map((b) => {
        if (bayId && b.id !== bayId) return b;
        return zone === 'aerial_hook'
          ? { ...b, hooks: shift(b.hooks) }
          : { ...b, baseItems: shift(b.baseItems) };
      }),
    };
  }
  if (zone === 'acrylic_left' || zone === 'acrylic_right' || zone === 'acrylic_section') {
    const current = data.lowerAcrylic ?? createDefaultLowerAcrylic();
    const sections = getLowerAcrylicSections(data);
    const targetSectionId =
      zone === 'acrylic_section'
        ? bayId
        : zone === 'acrylic_left'
          ? sections[0]?.id
          : sections[1]?.id;
    const nextSections = sections.map((sec) =>
      !targetSectionId || sec.id === targetSectionId
        ? { ...sec, items: shift(sec.items) }
        : sec
    );
    return {
      ...data,
      lowerAcrylic: syncLegacyLowerAcrylicFields({
        ...current,
        sections: nextSections,
      }),
    };
  }
  if (zone === 'corner_hook') {
    return { ...data, corner: { ...data.corner, hooks: shift(data.corner.hooks) } };
  }
  if (zone === 'corner_base') {
    return {
      ...data,
      corner: { ...data.corner, baseItems: shift(data.corner.baseItems || []) },
    };
  }
  if (zone === 'lateral_hook' || zone === 'lateral_base') {
    const sideModules = data.corner.sideModules || [];
    return {
      ...data,
      corner: {
        ...data.corner,
        sideModules: sideModules.map((m) => {
          if (bayId && m.id !== bayId) return m;
          return zone === 'lateral_hook'
            ? { ...m, hooks: shift(m.hooks) }
            : { ...m, baseItems: shift(m.baseItems) };
        }),
      },
    };
  }
  if (zone === 'lateral_acrylic') {
    const { lateralId, sectionId } = splitCompositeKey(bayId);
    const sideModules = data.corner.sideModules || [];
    return {
      ...data,
      corner: {
        ...data.corner,
        sideModules: sideModules.map((m) =>
          !lateralId || m.id === lateralId
            ? {
                ...m,
                acrylicSections: m.acrylicSections.map((sec) =>
                  !sectionId || sec.id === sectionId
                    ? { ...sec, items: shift(sec.items) }
                    : sec
                ),
              }
            : m
        ),
      },
    };
  }
  return { ...data, corner: { ...data.corner, cubas: shift(data.corner.cubas) } };
}
