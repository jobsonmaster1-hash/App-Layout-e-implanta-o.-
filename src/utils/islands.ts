import { IslandItem, IslandUnit, IslandZoneKey } from '../types';

export const MAX_ISLANDS = 30;
export const MAX_ITEMS_PER_ISLAND = 120;
export const MIN_BAYS_PER_SIDE = 1;
export const MAX_BAYS_PER_SIDE = 12;
export const DEFAULT_BAYS_PER_SIDE = 4;
export const DEFAULT_BAY_SIZE_M = 1;
export const DEFAULT_AERIAL_WIDTH_M = 0.4;

export interface IslandZoneMeta {
  key: IslandZoneKey;
  label: string;
  shortLabel: string;
  hint: string;
}

export const ISLAND_ZONES: ReadonlyArray<IslandZoneMeta> = [
  {
    key: 'cab_1',
    label: 'Cabeça C',
    shortLabel: 'C',
    hint: 'Cabeceira C (ponta esquerda da ilha)',
  },
  {
    key: 'lado_a',
    label: 'Lado A',
    shortLabel: 'A',
    hint: 'Cestos / divisórias voltados ao corredor A',
  },
  {
    key: 'lado_b',
    label: 'Lado B',
    shortLabel: 'B',
    hint: 'Cestos / divisórias voltados ao corredor B',
  },
  {
    key: 'cab_2',
    label: 'Cabeça D',
    shortLabel: 'D',
    hint: 'Cabeceira D (ponta direita da ilha)',
  },
  {
    key: 'aerea',
    label: 'Prateleira • Face A',
    shortLabel: 'PA',
    hint: 'Prateleira central voltada para o Lado A',
  },
  {
    key: 'aerea_b',
    label: 'Prateleira • Face B',
    shortLabel: 'PB',
    hint: 'Prateleira central voltada para o Lado B',
  },
];

export function isBayZone(zone: IslandZoneKey): boolean {
  return zone === 'lado_a' || zone === 'lado_b' || zone === 'aerea' || zone === 'aerea_b';
}

export function cleanIslandDisplayTitle(title: string): string {
  const trimmed = (title || '').trim();
  if (!trimmed) return '';
  return trimmed.replace(/^ilha\s*0*\d+\s*[-•–—:]\s*/i, '').trim() || trimmed;
}

export const ISLAND_COLOR_DEFAULTS: ReadonlyArray<string> = [
  '#0369a1',
  '#be185d',
  '#991b1b',
  '#ca8a04',
  '#b45309',
  '#0f766e',
  '#1e3a8a',
  '#6b21a8',
  '#c2410c',
  '#0e223d',
];

function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 7);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

function mkItem(
  id: string,
  zone: IslandZoneKey,
  name: string,
  code: string,
  tray: string,
  bayIndex?: number,
  qty?: string
): IslandItem {
  return {
    id,
    zone,
    ...(bayIndex !== undefined ? { bayIndex } : {}),
    name,
    code,
    tray,
    ...(qty ? { qty } : {}),
  };
}

export function clampBaysPerSide(value: unknown): number {
  const n = Math.round(Number(value));
  if (!Number.isFinite(n)) return DEFAULT_BAYS_PER_SIDE;
  return Math.max(MIN_BAYS_PER_SIDE, Math.min(MAX_BAYS_PER_SIDE, n));
}

export function clampBaySizeM(value: unknown): number {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return DEFAULT_BAY_SIZE_M;
  return Math.max(0.5, Math.min(3, Math.round(n * 100) / 100));
}

export function getIslandDimensions(island: IslandUnit): {
  baysPerSide: number;
  baySizeM: number;
  aerialWidthM: number;
  hasHead1: boolean;
  hasHead2: boolean;
  hasAerial: boolean;
  headsCount: number;
  bodyLengthM: number;
  totalLengthM: number;
  totalDepthM: number;
  bodySquaresCount: number;
  totalAreaM2: number;
} {
  const baysPerSide = clampBaysPerSide(island.baysPerSide);
  const baySizeM = clampBaySizeM(island.baySizeM);
  const aerialWidthM = DEFAULT_AERIAL_WIDTH_M;
  const hasHead1 = island.hasHead1 !== false;
  const hasHead2 = island.hasHead2 !== false;
  const hasAerial = island.hasAerial !== false;
  const headsCount = (hasHead1 ? 1 : 0) + (hasHead2 ? 1 : 0);
  const bodyLengthM = Number((baysPerSide * baySizeM).toFixed(2));
  // Each head wraps the end of the double-sided island (~1 bay deep).
  const totalLengthM = Number(((baysPerSide + headsCount) * baySizeM).toFixed(2));
  const totalDepthM = Number((baySizeM * 2).toFixed(2));
  const bodySquaresCount = baysPerSide * 2;
  const totalAreaM2 = Number((totalLengthM * totalDepthM).toFixed(2));
  return {
    baysPerSide,
    baySizeM,
    aerialWidthM,
    hasHead1,
    hasHead2,
    hasAerial,
    headsCount,
    bodyLengthM,
    totalLengthM,
    totalDepthM,
    bodySquaresCount,
    totalAreaM2,
  };
}

export function formatMetersPtBr(value: number): string {
  return value.toFixed(value % 1 === 0 ? 1 : 2).replace('.', ',') + 'm';
}

export function getIslandNumber(island: IslandUnit, fallbackIndex: number): number {
  const n = Math.round(Number(island.number));
  if (Number.isFinite(n) && n >= 1 && n <= 999) return n;
  return fallbackIndex + 1;
}

export function getZoneLabel(zone: IslandZoneKey, island?: IslandUnit): string {
  if (zone === 'cab_1') return island?.head1Label?.trim() || 'Cabeça C';
  if (zone === 'cab_2') return island?.head2Label?.trim() || 'Cabeça D';
  if (zone === 'aerea') return 'Prateleira Central • Face A';
  if (zone === 'aerea_b') return 'Prateleira Central • Face B';
  if (zone === 'lado_b') return 'Lado B';
  if (zone === 'pontas') return island?.head1Label?.trim() || 'Cabeça C';
  return 'Lado A';
}

/**
 * 5 default model frozen islands matching the real Adonai store floor plan and photos:
 * - Each island numbered 1..5
 * - 4 modular 1×1m squares per side (Lado A & Lado B = 8 squares per island body)
 * - 2 heads (Cabeça 1 & Cabeça 2) at both ends
 * - Central aerial shelf (Aérea Central) for salts, marinades, garlic paste & sauces
 */
export function createDefaultIslands(): IslandUnit[] {
  return [
    {
      id: 'ilha_01',
      number: 1,
      title: 'Suínos Temperados & Costelas',
      subtitle: 'Congelados · Em frente ao Açougue',
      color: '#be185d',
      baysPerSide: 4,
      baySizeM: 1,
      hasHead1: true,
      hasHead2: true,
      hasAerial: true,
      head1Label: 'Cabeça C • Frente Açougue',
      head2Label: 'Cabeça D • Fundo Corredor',
      notes: 'Temperatura -18°C. Divisórias separando peças temperadas e pacotes.',
      items: [
        mkItem('i1_c1', 'cab_1', 'Picanha Suína Seara', '3905', 'VÁC'),
        mkItem('i1_c2', 'cab_2', 'Picanha Temp. Sadia', '4717', 'VÁC'),
        mkItem('i1_a1', 'lado_a', 'Costela Suína Brasa', '1', 'VÁC', 0),
        mkItem('i1_a2', 'lado_a', 'Costela Barbecue', '2175', 'VÁC', 1),
        mkItem('i1_a3', 'lado_a', 'Costela Sadia Cong.', '674', 'PCT', 2),
        mkItem('i1_a4', 'lado_a', 'Costela Seara Cong.', '3904', 'PCT', 3),
        mkItem('i1_b1', 'lado_b', 'Pernil Temp. Sadia', '2010', 'VÁC', 0),
        mkItem('i1_b2', 'lado_b', 'Pernil Seara Ervas', '5170', 'VÁC', 1),
        mkItem('i1_b3', 'lado_b', 'Lombo Temp. Sadia', '2205', 'VÁC', 2),
        mkItem('i1_b4', 'lado_b', 'Lombo Temp. Aurora', '1956', 'VÁC', 3),
        mkItem('i1_ae1', 'aerea', 'Sal Grosso Tradicional', 'EAN*', 'PCT', 0),
        mkItem('i1_ae2', 'aerea', 'Pasta de Alho', 'EAN*', 'PCT', 1),
        mkItem('i1_aeb1', 'aerea_b', 'Tempero p/ Suínos', 'EAN*', 'PCT', 0),
        mkItem('i1_aeb2', 'aerea_b', 'Molho de Alho', 'EAN*', 'PCT', 1),
      ],
    },
    {
      id: 'ilha_02',
      number: 2,
      title: 'Linguiças, Calabresa & Bacon',
      subtitle: 'Defumados & Churrasco · Giro Alto',
      color: '#991b1b',
      baysPerSide: 4,
      baySizeM: 1,
      hasHead1: true,
      hasHead2: true,
      hasAerial: true,
      head1Label: 'Cabeça C • Frente Açougue',
      head2Label: 'Cabeça D • Fundo Corredor',
      notes: 'Blocagem por marca dentro de cada quadrado e reforço de fim de semana.',
      items: [
        mkItem('i2_c1', 'cab_1', 'Torresmo Aurora', '5278', 'PCT'),
        mkItem('i2_c2', 'cab_2', 'Copa Lombo Brasa', '404', 'VÁC'),
        mkItem('i2_a1', 'lado_a', 'Toscana Sadia', '4241', 'PCT', 0),
        mkItem('i2_a2', 'lado_a', 'Toscana Seara', '1395', 'PCT', 1),
        mkItem('i2_a3', 'lado_a', 'Toscana Aurora', '996', 'PCT', 2),
        mkItem('i2_a4', 'lado_a', 'Ling. Suína Sadia', '2939', 'PCT', 3),
        mkItem('i2_b1', 'lado_b', 'Calabresa Sadia', '2208', 'PCT', 0),
        mkItem('i2_b2', 'lado_b', 'Bacon Perdigão', '2827', 'VÁC', 1),
        mkItem('i2_b3', 'lado_b', 'Bacon Sadia', '2589', 'VÁC', 2),
        mkItem('i2_b4', 'lado_b', 'Bacon Seara', '2923', 'VÁC', 3),
        mkItem('i2_ae1', 'aerea', 'Molho Barbecue', 'EAN*', 'PCT', 0),
        mkItem('i2_aeb1', 'aerea_b', 'Farofa Pronta Churrasco', 'EAN*', 'PCT', 0),
      ],
    },
    {
      id: 'ilha_03',
      number: 3,
      title: 'Aves Inteiras & Festivas',
      subtitle: 'Congelados · Volume & Sazonal',
      color: '#ca8a04',
      baysPerSide: 4,
      baySizeM: 1,
      hasHead1: true,
      hasHead2: true,
      hasAerial: true,
      head1Label: 'Cabeça C • Frente Açougue',
      head2Label: 'Cabeça D • Fundo Corredor',
      notes: 'Cestos fundos com divisória entre frango inteiro e aves festivas.',
      items: [
        mkItem('i3_c1', 'cab_1', 'Ling. Frango Sadia', '2832', 'PCT'),
        mkItem('i3_c2', 'cab_2', 'Ling. Frango Aurora', '507', 'PCT'),
        mkItem('i3_a1', 'lado_a', 'Frango Int. Sadia', '532', 'PCT', 0),
        mkItem('i3_a2', 'lado_a', 'Frango Assa Fácil', '5296', 'PCT', 1),
        mkItem('i3_a3', 'lado_a', 'Galeto Sadia', '751', 'PCT', 2),
        mkItem('i3_a4', 'lado_a', 'Chester Assa Fácil', '4782', 'PCT', 3),
        mkItem('i3_b1', 'lado_b', 'Ave Supreme', '1851', 'PCT', 0),
        mkItem('i3_b2', 'lado_b', 'Fiesta Seara', '994', 'PCT', 1),
        mkItem('i3_b3', 'lado_b', 'Blesser Aurora', '1945', 'PCT', 2),
        mkItem('i3_b4', 'lado_b', 'Peru Sadia', '956', 'PCT', 3),
        mkItem('i3_ae1', 'aerea', 'Tempero p/ Aves', 'EAN*', 'PCT', 0),
        mkItem('i3_aeb1', 'aerea_b', 'Saco Assa Fácil / Alho', 'EAN*', 'PCT', 0),
      ],
    },
    {
      id: 'ilha_04',
      number: 4,
      title: 'Aves Cortes Congelados',
      subtitle: 'Congelados · Dia a Dia',
      color: '#b45309',
      baysPerSide: 4,
      baySizeM: 1,
      hasHead1: true,
      hasHead2: true,
      hasAerial: true,
      head1Label: 'Cabeça C • Frente Açougue',
      head2Label: 'Cabeça D • Fundo Corredor',
      notes: 'Pacotes 1 kg na faixa frontal para reposição ágil.',
      items: [
        mkItem('i4_c1', 'cab_1', 'Coração Pif Paf 1kg', '572201', 'B-3'),
        mkItem('i4_c2', 'cab_2', 'Drumet BDJ', '4873', 'B-3'),
        mkItem('i4_a1', 'lado_a', 'Filé Peito Seara 1kg', '38555', 'PCT', 0),
        mkItem('i4_a2', 'lado_a', 'Peito Frango Cong.', '229', 'PCT', 1),
        mkItem('i4_a3', 'lado_a', 'Coxa/Sob. Dorso', '220', 'PCT', 2),
        mkItem('i4_a4', 'lado_a', 'Asa Congelada', '217', 'PCT', 3),
        mkItem('i4_b1', 'lado_b', 'Drumet Cong.', '221', 'PCT', 0),
        mkItem('i4_b2', 'lado_b', 'Tulipa Cong.', '1156', 'PCT', 1),
        mkItem('i4_b3', 'lado_b', 'Coração Pct', '218', 'PCT', 2),
        mkItem('i4_b4', 'lado_b', 'Ling. Frango Seara', '1617', 'PCT', 3),
        mkItem('i4_ae1', 'aerea', 'Farinha p/ Empanar', 'EAN*', 'PCT', 0),
        mkItem('i4_aeb1', 'aerea_b', 'Condimentos & Ervas', 'EAN*', 'PCT', 0),
      ],
    },
    {
      id: 'ilha_05',
      number: 5,
      title: 'Mix Churrasco, Kits & Peixes',
      subtitle: 'Recanto do Churrasco · Ponta de Corredor',
      color: '#0369a1',
      baysPerSide: 4,
      baySizeM: 1,
      hasHead1: true,
      hasHead2: true,
      hasAerial: true,
      head1Label: 'Cabeça C • Frente Açougue',
      head2Label: 'Cabeça D • Fundo Corredor',
      notes: 'Exposição integrada com prateleira dupla de sal grosso, chimichurri e pasta de alho.',
      items: [
        mkItem('i5_c1', 'cab_1', 'Panceta Churrasco', '3929', 'VÁC'),
        mkItem('i5_c2', 'cab_2', 'Barriga Temp. Brasa', '3671', 'VÁC'),
        mkItem('i5_a1', 'lado_a', 'Kit Churrasco Adonai', '3142', 'KIT', 0),
        mkItem('i5_a2', 'lado_a', 'Kit Churrasco c/Cerv', '1329', 'KIT', 1),
        mkItem('i5_a3', 'lado_a', 'Kit Heineken', '5217', 'KIT', 2),
        mkItem('i5_a4', 'lado_a', 'Kit Monarca', '5191', 'KIT', 3),
        mkItem('i5_b1', 'lado_b', 'Peixes', 'EAN*', 'PCT', 0),
        mkItem('i5_b2', 'lado_b', 'Pão de Alho', 'EAN*', 'PCT', 1),
        mkItem('i5_b3', 'lado_b', 'Queijo Coalho', 'EAN*', 'PCT', 2),
        mkItem('i5_b4', 'lado_b', 'Costela Tiras', '3861', 'VÁC', 3),
        mkItem('i5_ae1', 'aerea', 'Sal Grosso c/ Pimenta', 'EAN*', 'PCT', 0),
        mkItem('i5_ae2', 'aerea', 'Sal de Parrilla', 'EAN*', 'PCT', 1),
        mkItem('i5_aeb1', 'aerea_b', 'Pasta de Alho Pote', 'EAN*', 'PCT', 0),
        mkItem('i5_aeb2', 'aerea_b', 'Chimichurri Seco', 'EAN*', 'PCT', 1),
      ],
    },
  ];
}

export function createBlankIsland(existingList: IslandUnit[]): IslandUnit {
  const usedMax = existingList.reduce(
    (max, item, idx) => Math.max(max, getIslandNumber(item, idx)),
    0
  );
  const nextNumber = usedMax + 1;
  const color = ISLAND_COLOR_DEFAULTS[existingList.length % ISLAND_COLOR_DEFAULTS.length];
  return {
    id: makeId('ilha'),
    number: nextNumber,
    title: `Nova Ilha ${nextNumber}`,
    subtitle: 'Congelados · Setor em definição',
    color,
    baysPerSide: DEFAULT_BAYS_PER_SIDE,
    baySizeM: DEFAULT_BAY_SIZE_M,
    hasHead1: true,
    hasHead2: true,
    hasAerial: true,
    head1Label: 'Cabeça C',
    head2Label: 'Cabeça D',
    notes: '',
    items: [],
  };
}

function normalizeZone(raw: unknown, legacyPontaToggle: { flip: boolean }): IslandZoneKey {
  if (
    raw === 'lado_a' ||
    raw === 'lado_b' ||
    raw === 'cab_1' ||
    raw === 'cab_2' ||
    raw === 'aerea' ||
    raw === 'aerea_b'
  ) {
    return raw;
  }
  if (raw === 'pontas') {
    const mapped: IslandZoneKey = legacyPontaToggle.flip ? 'cab_2' : 'cab_1';
    legacyPontaToggle.flip = !legacyPontaToggle.flip;
    return mapped;
  }
  return 'lado_a';
}

function normalizeColor(raw: unknown): string {
  if (typeof raw === 'string' && /^#[0-9a-fA-F]{3,6}$/.test(raw.trim())) {
    return raw.trim();
  }
  return '#0369a1';
}

export function normalizeIslands(raw: unknown): IslandUnit[] {
  if (raw === undefined || !Array.isArray(raw)) {
    return createDefaultIslands();
  }
  return raw
    .filter((entry): entry is Record<string, unknown> => Boolean(entry) && typeof entry === 'object')
    .slice(0, MAX_ISLANDS)
    .map((entry, idx) => {
      const baysPerSide = clampBaysPerSide(entry.baysPerSide ?? DEFAULT_BAYS_PER_SIDE);
      const baySizeM = clampBaySizeM(entry.baySizeM ?? DEFAULT_BAY_SIZE_M);
      const rawNumber = Math.round(Number(entry.number));
      const number =
        Number.isFinite(rawNumber) && rawNumber >= 1 && rawNumber <= 999 ? rawNumber : idx + 1;
      const hasHead1 = entry.hasHead1 !== false;
      const hasHead2 = entry.hasHead2 !== false;
      const hasAerial = entry.hasAerial !== false;
      const head1Label =
        typeof entry.head1Label === 'string' && entry.head1Label.trim()
          ? entry.head1Label.trim().replace(/^Cabeça 1\b/, 'Cabeça C').slice(0, 60)
          : 'Cabeça C';
      const head2Label =
        typeof entry.head2Label === 'string' && entry.head2Label.trim()
          ? entry.head2Label.trim().replace(/^Cabeça 2\b/, 'Cabeça D').slice(0, 60)
          : 'Cabeça D';

      const rawItems = Array.isArray(entry.items) ? entry.items : [];
      const legacyPontaToggle = { flip: false };
      let legacySideACount = 0;
      let legacySideBCount = 0;

      const items: IslandItem[] = rawItems
        .filter((it): it is Record<string, unknown> => Boolean(it) && typeof it === 'object')
        .slice(0, MAX_ITEMS_PER_ISLAND)
        .map((it, itemIdx) => {
          const zone = normalizeZone(it.zone, legacyPontaToggle);
          let bayIndex: number | undefined;
          if (isBayZone(zone)) {
            const parsedIdx = Number(it.bayIndex);
            if (Number.isInteger(parsedIdx) && parsedIdx >= 0 && parsedIdx < MAX_BAYS_PER_SIDE) {
              bayIndex = Math.min(parsedIdx, Math.max(0, baysPerSide - 1));
            } else if (zone === 'lado_a') {
              bayIndex = legacySideACount % baysPerSide;
              legacySideACount += 1;
            } else if (zone === 'lado_b') {
              bayIndex = legacySideBCount % baysPerSide;
              legacySideBCount += 1;
            } else {
              bayIndex = 0;
            }
          }

          const qty =
            typeof it.qty === 'string' && it.qty.trim() ? it.qty.trim().slice(0, 60) : undefined;
          return {
            id:
              typeof it.id === 'string' && it.id.trim()
                ? it.id.trim().slice(0, 80)
                : `itm_${idx}_${itemIdx}`,
            zone,
            ...(bayIndex !== undefined ? { bayIndex } : {}),
            name: String(it.name ?? 'Produto').trim().slice(0, 120) || 'Produto',
            code: String(it.code ?? '---').trim().slice(0, 40) || '---',
            tray: String(it.tray ?? 'PCT').trim().slice(0, 20) || 'PCT',
            ...(qty ? { qty } : {}),
          };
        });

      const notes = typeof entry.notes === 'string' ? entry.notes.slice(0, 300) : '';

      return {
        id:
          typeof entry.id === 'string' && entry.id.trim()
            ? entry.id.trim().slice(0, 80)
            : `ilha_${String(idx + 1).padStart(2, '0')}`,
        number,
        title:
          typeof entry.title === 'string' && entry.title.trim()
            ? entry.title.trim().slice(0, 120)
            : `Ilha ${number}`,
        subtitle:
          typeof entry.subtitle === 'string' ? entry.subtitle.trim().slice(0, 160) : '',
        color: normalizeColor(entry.color),
        baysPerSide,
        baySizeM,
        hasHead1,
        hasHead2,
        hasAerial,
        head1Label,
        head2Label,
        ...(notes ? { notes } : {}),
        items,
      };
    });
}

export function cloneIslands(list?: IslandUnit[]): IslandUnit[] {
  if (!Array.isArray(list)) return [];
  return list.map((island) => ({
    id: island.id,
    ...(island.number !== undefined ? { number: island.number } : {}),
    title: island.title,
    subtitle: island.subtitle,
    color: island.color,
    ...(island.baysPerSide !== undefined ? { baysPerSide: island.baysPerSide } : {}),
    ...(island.baySizeM !== undefined ? { baySizeM: island.baySizeM } : {}),
    ...(island.hasHead1 !== undefined ? { hasHead1: island.hasHead1 } : {}),
    ...(island.hasHead2 !== undefined ? { hasHead2: island.hasHead2 } : {}),
    ...(island.hasAerial !== undefined ? { hasAerial: island.hasAerial } : {}),
    ...(island.head1Label !== undefined ? { head1Label: island.head1Label } : {}),
    ...(island.head2Label !== undefined ? { head2Label: island.head2Label } : {}),
    ...(island.notes ? { notes: island.notes } : {}),
    items: (island.items || []).map((item) => ({
      id: item.id,
      zone: item.zone,
      ...(item.bayIndex !== undefined ? { bayIndex: item.bayIndex } : {}),
      name: item.name,
      code: item.code,
      tray: item.tray,
      ...(item.qty ? { qty: item.qty } : {}),
    })),
  }));
}

export function sanitizeIslandsForFirestore(list?: IslandUnit[]): IslandUnit[] {
  return normalizeIslands(list ?? []).map((island, idx) => ({
    id: island.id,
    number: getIslandNumber(island, idx),
    title: island.title,
    subtitle: island.subtitle,
    color: island.color,
    baysPerSide: clampBaysPerSide(island.baysPerSide),
    baySizeM: clampBaySizeM(island.baySizeM),
    hasHead1: island.hasHead1 !== false,
    hasHead2: island.hasHead2 !== false,
    hasAerial: island.hasAerial !== false,
    head1Label: (island.head1Label || 'Cabeça C').slice(0, 60),
    head2Label: (island.head2Label || 'Cabeça D').slice(0, 60),
    notes: island.notes || '',
    items: island.items.map((item) => ({
      id: item.id,
      zone: item.zone,
      ...(item.bayIndex !== undefined ? { bayIndex: item.bayIndex } : {}),
      name: item.name,
      code: item.code,
      tray: item.tray,
      ...(item.qty ? { qty: item.qty } : {}),
    })),
  }));
}

export function computeIslandsStats(islands: IslandUnit[]): {
  islandCount: number;
  totalSquares: number;
  totalHeads: number;
  totalLinearMeters: number;
  productCount: number;
  uniqueCodes: number;
} {
  let totalSquares = 0;
  let totalHeads = 0;
  let totalLinearMeters = 0;
  let productCount = 0;
  const codeSet = new Set<string>();

  for (const island of islands) {
    const dims = getIslandDimensions(island);
    totalSquares += dims.bodySquaresCount;
    totalHeads += dims.headsCount;
    totalLinearMeters += dims.totalLengthM;

    for (const item of island.items || []) {
      productCount += 1;
      const cleanCode = (item.code || '').trim().toUpperCase();
      if (cleanCode && cleanCode !== '---' && cleanCode !== 'EAN*') {
        codeSet.add(cleanCode);
      } else if (item.name) {
        codeSet.add(`NAME:${item.name.trim().toUpperCase()}`);
      }
    }
  }

  return {
    islandCount: islands.length,
    totalSquares,
    totalHeads,
    totalLinearMeters: Number(totalLinearMeters.toFixed(2)),
    productCount,
    uniqueCodes: codeSet.size,
  };
}

export function addIsland(list: IslandUnit[], custom?: Partial<IslandUnit>): IslandUnit[] {
  if (list.length >= MAX_ISLANDS) return list;
  const blank = createBlankIsland(list);
  return [
    ...list,
    {
      ...blank,
      ...(custom?.number !== undefined ? { number: Math.max(1, Math.min(999, Math.round(custom.number))) } : {}),
      ...(custom?.title ? { title: custom.title.trim().slice(0, 120) } : {}),
      ...(custom?.subtitle !== undefined ? { subtitle: custom.subtitle.trim().slice(0, 160) } : {}),
      ...(custom?.color ? { color: normalizeColor(custom.color) } : {}),
      ...(custom?.baysPerSide !== undefined ? { baysPerSide: clampBaysPerSide(custom.baysPerSide) } : {}),
      ...(custom?.baySizeM !== undefined ? { baySizeM: clampBaySizeM(custom.baySizeM) } : {}),
      ...(custom?.hasHead1 !== undefined ? { hasHead1: custom.hasHead1 } : {}),
      ...(custom?.hasHead2 !== undefined ? { hasHead2: custom.hasHead2 } : {}),
      ...(custom?.hasAerial !== undefined ? { hasAerial: custom.hasAerial } : {}),
      ...(custom?.notes !== undefined ? { notes: custom.notes.slice(0, 300) } : {}),
    },
  ];
}

export function updateIsland(
  list: IslandUnit[],
  islandId: string,
  patch: Partial<
    Pick<
      IslandUnit,
      | 'number'
      | 'title'
      | 'subtitle'
      | 'color'
      | 'baysPerSide'
      | 'baySizeM'
      | 'hasHead1'
      | 'hasHead2'
      | 'hasAerial'
      | 'head1Label'
      | 'head2Label'
      | 'notes'
    >
  >
): IslandUnit[] {
  return list.map((island) => {
    if (island.id !== islandId) return island;
    const nextBays =
      patch.baysPerSide !== undefined
        ? clampBaysPerSide(patch.baysPerSide)
        : clampBaysPerSide(island.baysPerSide);

    // If the user shrunk baysPerSide, keep items by clamping them into the last valid square instead of deleting them!
    const nextItems =
      patch.baysPerSide !== undefined
        ? island.items.map((item) => {
            if (isBayZone(item.zone) && (item.bayIndex ?? 0) >= nextBays) {
              return { ...item, bayIndex: nextBays - 1 };
            }
            return item;
          })
        : island.items;

    return {
      ...island,
      ...(patch.number !== undefined
        ? { number: Math.max(1, Math.min(999, Math.round(Number(patch.number) || 1))) }
        : {}),
      ...(patch.title !== undefined ? { title: patch.title.slice(0, 120) } : {}),
      ...(patch.subtitle !== undefined ? { subtitle: patch.subtitle.slice(0, 160) } : {}),
      ...(patch.color !== undefined ? { color: normalizeColor(patch.color) } : {}),
      baysPerSide: nextBays,
      ...(patch.baySizeM !== undefined ? { baySizeM: clampBaySizeM(patch.baySizeM) } : {}),
      ...(patch.hasHead1 !== undefined ? { hasHead1: Boolean(patch.hasHead1) } : {}),
      ...(patch.hasHead2 !== undefined ? { hasHead2: Boolean(patch.hasHead2) } : {}),
      ...(patch.hasAerial !== undefined ? { hasAerial: Boolean(patch.hasAerial) } : {}),
      ...(patch.head1Label !== undefined ? { head1Label: patch.head1Label.slice(0, 60) } : {}),
      ...(patch.head2Label !== undefined ? { head2Label: patch.head2Label.slice(0, 60) } : {}),
      ...(patch.notes !== undefined ? { notes: patch.notes.slice(0, 300) } : {}),
      items: nextItems,
    };
  });
}

export function changeIslandBays(
  list: IslandUnit[],
  islandId: string,
  delta: -1 | 1
): IslandUnit[] {
  const target = list.find((i) => i.id === islandId);
  if (!target) return list;
  const next = clampBaysPerSide(clampBaysPerSide(target.baysPerSide) + delta);
  return updateIsland(list, islandId, { baysPerSide: next });
}

export function removeIsland(list: IslandUnit[], islandId: string): IslandUnit[] {
  return list.filter((island) => island.id !== islandId);
}

export function moveIsland(list: IslandUnit[], islandId: string, dir: -1 | 1): IslandUnit[] {
  const idx = list.findIndex((island) => island.id === islandId);
  if (idx === -1) return list;
  const target = idx + dir;
  if (target < 0 || target >= list.length) return list;
  const next = [...list];
  const [moved] = next.splice(idx, 1);
  next.splice(target, 0, moved);
  return next;
}

export function duplicateIsland(list: IslandUnit[], islandId: string): IslandUnit[] {
  if (list.length >= MAX_ISLANDS) return list;
  const idx = list.findIndex((island) => island.id === islandId);
  if (idx === -1) return list;
  const src = list[idx];
  const maxNum = list.reduce((max, item, i) => Math.max(max, getIslandNumber(item, i)), 0);
  const copy: IslandUnit = {
    ...src,
    id: makeId('ilha'),
    number: maxNum + 1,
    title: `${src.title} (Cópia)`.slice(0, 120),
    items: src.items.map((item) => ({
      ...item,
      id: makeId('itm'),
    })),
  };
  const next = [...list];
  next.splice(idx + 1, 0, copy);
  return next;
}

export function addIslandItem(
  list: IslandUnit[],
  islandId: string,
  zone: IslandZoneKey,
  item: { name: string; code: string; tray: string; qty?: string; bayIndex?: number }
): IslandUnit[] {
  return list.map((island) => {
    if (island.id !== islandId) return island;
    if (island.items.length >= MAX_ITEMS_PER_ISLAND) return island;
    const baysPerSide = clampBaysPerSide(island.baysPerSide);
    const resolvedBayIndex = isBayZone(zone)
      ? Math.max(0, Math.min(baysPerSide - 1, Math.round(item.bayIndex ?? 0)))
      : undefined;

    const nextItem: IslandItem = {
      id: makeId('itm'),
      zone,
      ...(resolvedBayIndex !== undefined ? { bayIndex: resolvedBayIndex } : {}),
      name: item.name.trim().slice(0, 120) || 'Produto',
      code: item.code.trim().slice(0, 40) || '---',
      tray: item.tray.trim().slice(0, 20) || 'PCT',
      ...(item.qty?.trim() ? { qty: item.qty.trim().slice(0, 60) } : {}),
    };
    return { ...island, items: [...island.items, nextItem] };
  });
}

export function updateIslandItem(
  list: IslandUnit[],
  islandId: string,
  itemId: string,
  patch: Partial<Pick<IslandItem, 'name' | 'code' | 'tray' | 'qty' | 'zone' | 'bayIndex'>>
): IslandUnit[] {
  return list.map((island) => {
    if (island.id !== islandId) return island;
    const baysPerSide = clampBaysPerSide(island.baysPerSide);
    return {
      ...island,
      items: island.items.map((item) => {
        if (item.id !== itemId) return item;
        const nextZone = patch.zone !== undefined ? patch.zone : item.zone;
        const usesBay = isBayZone(nextZone);
        const nextBayIndex = usesBay
          ? Math.max(
              0,
              Math.min(baysPerSide - 1, Math.round(patch.bayIndex ?? item.bayIndex ?? 0))
            )
          : undefined;
        const nextQty =
          patch.qty !== undefined
            ? patch.qty.trim().slice(0, 60) || undefined
            : item.qty;
        const { bayIndex: _prevBay, qty: _prevQty, ...baseItem } = item;
        return {
          ...baseItem,
          zone: nextZone,
          ...(nextBayIndex !== undefined ? { bayIndex: nextBayIndex } : {}),
          ...(patch.name !== undefined ? { name: patch.name.trim().slice(0, 120) || 'Produto' } : {}),
          ...(patch.code !== undefined ? { code: patch.code.trim().slice(0, 40) || '---' } : {}),
          ...(patch.tray !== undefined ? { tray: patch.tray.trim().slice(0, 20) || 'PCT' } : {}),
          ...(nextQty ? { qty: nextQty } : {}),
        };
      }),
    };
  });
}

export function removeIslandItem(
  list: IslandUnit[],
  islandId: string,
  itemId: string
): IslandUnit[] {
  return list.map((island) => {
    if (island.id !== islandId) return island;
    return {
      ...island,
      items: island.items.filter((item) => item.id !== itemId),
    };
  });
}

export function moveIslandItem(
  list: IslandUnit[],
  islandId: string,
  itemId: string,
  dir: -1 | 1
): IslandUnit[] {
  return list.map((island) => {
    if (island.id !== islandId) return island;
    const item = island.items.find((it) => it.id === itemId);
    if (!item) return island;
    const targetBay = item.bayIndex ?? 0;
    const sameBucket = (it: IslandItem) =>
      it.zone === item.zone &&
      (item.zone === 'cab_1' ||
        item.zone === 'cab_2' ||
        item.zone === 'pontas' ||
        (it.bayIndex ?? 0) === targetBay);

    const bucketIndices = island.items
      .map((it, idx) => (sameBucket(it) ? idx : -1))
      .filter((idx) => idx !== -1);
    const currentGlobalIdx = island.items.findIndex((it) => it.id === itemId);
    const posInBucket = bucketIndices.indexOf(currentGlobalIdx);
    const targetPosInBucket = posInBucket + dir;
    if (targetPosInBucket < 0 || targetPosInBucket >= bucketIndices.length) return island;
    const targetGlobalIdx = bucketIndices[targetPosInBucket];
    const nextItems = [...island.items];
    const tmp = nextItems[currentGlobalIdx];
    nextItems[currentGlobalIdx] = nextItems[targetGlobalIdx];
    nextItems[targetGlobalIdx] = tmp;
    return { ...island, items: nextItems };
  });
}
