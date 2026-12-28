import { SectionKey } from '../types';

export interface SectionTransitionMeta {
  key: SectionKey;
  order: number;
  category: string;
  label: string;
  primaryEmoji: string;
  trailEmojis: string[];
  accent: string;
  bg: string;
  textColor: string;
}

const SECTION_META_MAP: Record<SectionKey, SectionTransitionMeta> = {
  pa: {
    key: 'pa',
    order: 0,
    category: 'Peixes, Apoio & Nobres',
    label: 'Prancha A • Portas 1–14',
    primaryEmoji: '🐟',
    trailEmojis: ['🐟', '🧄', '🧀', '🥩'],
    accent: '#38bdf8',
    bg: '#0369a1',
    textColor: '#ffffff',
  },
  pb: {
    key: 'pb',
    order: 1,
    category: 'Cortes Bovinos',
    label: 'Prancha B • Bovinos & ATM',
    primaryEmoji: '🐄',
    trailEmojis: ['🐄', '🥩', '🔪'],
    accent: '#fca5a5',
    bg: '#991b1b',
    textColor: '#ffffff',
  },
  bov: {
    key: 'bov',
    order: 2,
    category: 'Bovinos',
    label: 'Bifeira 18 Cols • Bovinos',
    primaryEmoji: '🐂',
    trailEmojis: ['🐂', '🥩', '🔥'],
    accent: '#f87171',
    bg: '#b91c1c',
    textColor: '#ffffff',
  },
  sui: {
    key: 'sui',
    order: 3,
    category: 'Suínos',
    label: 'Suínos • Ilhas & Balcão',
    primaryEmoji: '🐷',
    trailEmojis: ['🐷', '🐖', '🥓'],
    accent: '#f9a8d4',
    bg: '#be185d',
    textColor: '#ffffff',
  },
  ave: {
    key: 'ave',
    order: 4,
    category: 'Aves',
    label: 'Aves • Ilhas & Balcão',
    primaryEmoji: '🐔',
    trailEmojis: ['🐔', '🍗', '🐣'],
    accent: '#fef08a',
    bg: '#ca8a04',
    textColor: '#0e223d',
  },
  islands: {
    key: 'islands',
    order: 4.5,
    category: 'Congelados & Exposição',
    label: 'Ilhas • Mapeamento & Produtos',
    primaryEmoji: '🧊',
    trailEmojis: ['🧊', '❄️', '🥩', '📦'],
    accent: '#7dd3fc',
    bg: '#0c4a6e',
    textColor: '#ffffff',
  },
  counter: {
    key: 'counter',
    order: 4.75,
    category: 'Atendimento',
    label: 'Balcão de Açougue • Vitrine & Aéreo',
    primaryEmoji: '🥩',
    trailEmojis: ['🥩', '⚖️', '🧊', '🔪'],
    accent: '#fca5a5',
    bg: '#7f1d1d',
    textColor: '#ffffff',
  },
  os: {
    key: 'os',
    order: 5,
    category: 'Operação',
    label: 'Ordem de Serviço',
    primaryEmoji: '📋',
    trailEmojis: ['📋', '🥩', '✅'],
    accent: '#93c5fd',
    bg: '#1d4ed8',
    textColor: '#ffffff',
  },
  cat: {
    key: 'cat',
    order: 6,
    category: 'Sortimento',
    label: 'Catálogo Inteligente',
    primaryEmoji: '📚',
    trailEmojis: ['📚', '🐂', '🐷', '🐔'],
    accent: '#a5b4fc',
    bg: '#3730a3',
    textColor: '#ffffff',
  },
  list: {
    key: 'list',
    order: 7,
    category: 'Operação de Balcão',
    label: 'Modo Açougueiro',
    primaryEmoji: '🔪',
    trailEmojis: ['🔪', '🥩', '⚖️'],
    accent: '#ffd400',
    bg: '#0e223d',
    textColor: '#ffd400',
  },
  tech: {
    key: 'tech',
    order: 8,
    category: 'Auditoria & Implantação',
    label: 'Espelho Técnico do Projeto',
    primaryEmoji: '📑',
    trailEmojis: ['📑', '📐', '🥩', '✅'],
    accent: '#ffd400',
    bg: '#0e223d',
    textColor: '#ffd400',
  },
  labels: {
    key: 'labels',
    order: 9,
    category: 'Sinalização',
    label: 'Etiquetas de Porta',
    primaryEmoji: '🏷️',
    trailEmojis: ['🏷️', '🚪', '✨'],
    accent: '#ffd400',
    bg: '#0e223d',
    textColor: '#ffd400',
  },
  book: {
    key: 'book',
    order: 10,
    category: 'Portfólio & Entrega',
    label: 'Álbum / Book de Implantação',
    primaryEmoji: '📖',
    trailEmojis: ['📖', '📸', '🥩', '✨'],
    accent: '#ffd400',
    bg: '#0e223d',
    textColor: '#ffd400',
  },
  completed: {
    key: 'completed',
    order: 11,
    category: 'Arquivo de Lojas',
    label: 'Lojas Concluídas',
    primaryEmoji: '🏆',
    trailEmojis: ['🏆', '🏪', '✅', '📋'],
    accent: '#86efac',
    bg: '#166534',
    textColor: '#ffffff',
  },
};

export function getSectionTransitionMeta(section: SectionKey): SectionTransitionMeta {
  return SECTION_META_MAP[section];
}

export function computeTransitionDirection(prev: SectionKey, next: SectionKey): -1 | 0 | 1 {
  if (prev === next) return 0;
  const prevOrder = SECTION_META_MAP[prev].order;
  const nextOrder = SECTION_META_MAP[next].order;
  return nextOrder > prevOrder ? 1 : -1;
}
