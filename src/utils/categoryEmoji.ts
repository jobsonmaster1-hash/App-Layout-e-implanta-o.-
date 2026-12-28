export type MeatCategory =
  | 'Bovinos'
  | 'Suínos'
  | 'Aves'
  | 'Cordeiro'
  | 'Peixes'
  | 'Embutidos'
  | 'Defumados'
  | 'Miúdos'
  | 'Salgados'
  | 'Kits'
  | 'Exóticos'
  | 'Diversos';

export interface MeatCategoryMeta {
  id: MeatCategory;
  label: string;
  shortLabel: string;
  emoji: string;
  /** Grupo compatível com o campo `p` de `CatalogItem`. */
  proteinGroup: 'Bovinos' | 'Suínos' | 'Aves' | 'Diversos';
  /** Cor de fundo suave para badges/pills. */
  bg: string;
  /** Cor de texto de alto contraste para badges/pills. */
  fg: string;
  /** Cor de borda para badges/pills. */
  border: string;
  /** Cor padrão de setor do Balcão de Açougue (`COUNTER_SECTOR_COLORS`). */
  sectorColor: string;
}

export const MEAT_CATEGORY_ORDER: ReadonlyArray<MeatCategory> = [
  'Bovinos',
  'Suínos',
  'Aves',
  'Cordeiro',
  'Embutidos',
  'Defumados',
  'Miúdos',
  'Salgados',
  'Kits',
  'Peixes',
  'Exóticos',
  'Diversos',
];

export const MEAT_CATEGORIES: Record<MeatCategory, MeatCategoryMeta> = {
  Bovinos: {
    id: 'Bovinos',
    label: 'Bovinos',
    shortLabel: 'Bov.',
    emoji: '🐂',
    proteinGroup: 'Bovinos',
    bg: '#fef2f2',
    fg: '#991b1b',
    border: '#fecaca',
    sectorColor: '#991b1b',
  },
  Suínos: {
    id: 'Suínos',
    label: 'Suínos',
    shortLabel: 'Suí.',
    emoji: '🐷',
    proteinGroup: 'Suínos',
    bg: '#fdf2f8',
    fg: '#be185d',
    border: '#fbcfe8',
    sectorColor: '#be185d',
  },
  Aves: {
    id: 'Aves',
    label: 'Aves',
    shortLabel: 'Aves',
    emoji: '🐔',
    proteinGroup: 'Aves',
    bg: '#fefce8',
    fg: '#a16207',
    border: '#fde68a',
    sectorColor: '#ca8a04',
  },
  Cordeiro: {
    id: 'Cordeiro',
    label: 'Cordeiro',
    shortLabel: 'Cord.',
    emoji: '🐑',
    proteinGroup: 'Diversos',
    bg: '#f5f3ff',
    fg: '#6d28d9',
    border: '#ddd6fe',
    sectorColor: '#991b1b',
  },
  Embutidos: {
    id: 'Embutidos',
    label: 'Embutidos / Linguiças',
    shortLabel: 'Emb.',
    emoji: '🌭',
    proteinGroup: 'Suínos',
    bg: '#fff7ed',
    fg: '#9a3412',
    border: '#fed7aa',
    sectorColor: '#7f1d1d',
  },
  Defumados: {
    id: 'Defumados',
    label: 'Bacon / Defumados',
    shortLabel: 'Def.',
    emoji: '🥓',
    proteinGroup: 'Suínos',
    bg: '#fef2f2',
    fg: '#7f1d1d',
    border: '#fca5a5',
    sectorColor: '#7f1d1d',
  },
  Miúdos: {
    id: 'Miúdos',
    label: 'Miúdos',
    shortLabel: 'Miúd.',
    emoji: '🫀',
    proteinGroup: 'Diversos',
    bg: '#f0f9ff',
    fg: '#0369a1',
    border: '#bae6fd',
    sectorColor: '#0369a1',
  },
  Salgados: {
    id: 'Salgados',
    label: 'Salgados / Feijoada',
    shortLabel: 'Salg.',
    emoji: '🍲',
    proteinGroup: 'Diversos',
    bg: '#fffbeb',
    fg: '#92400e',
    border: '#fcd34d',
    sectorColor: '#b45309',
  },
  Kits: {
    id: 'Kits',
    label: 'Kits / Churrasco',
    shortLabel: 'Kits',
    emoji: '🔥',
    proteinGroup: 'Bovinos',
    bg: '#ecfdf5',
    fg: '#166534',
    border: '#bbf7d0',
    sectorColor: '#15803d',
  },
  Peixes: {
    id: 'Peixes',
    label: 'Peixes / Frutos do Mar',
    shortLabel: 'Peix.',
    emoji: '🐟',
    proteinGroup: 'Diversos',
    bg: '#ecfeff',
    fg: '#0e7490',
    border: '#a5f3fc',
    sectorColor: '#0369a1',
  },
  Exóticos: {
    id: 'Exóticos',
    label: 'Exóticos / Especiais',
    shortLabel: 'Exót.',
    emoji: '🐊',
    proteinGroup: 'Diversos',
    bg: '#f0fdf4',
    fg: '#15803d',
    border: '#86efac',
    sectorColor: '#334155',
  },
  Diversos: {
    id: 'Diversos',
    label: 'Diversos',
    shortLabel: 'Div.',
    emoji: '⚪',
    proteinGroup: 'Diversos',
    bg: '#f8fafc',
    fg: '#334155',
    border: '#cbd5e1',
    sectorColor: '#334155',
  },
};

export interface ClassifiedMeatProduct {
  category: MeatCategory;
  meta: MeatCategoryMeta;
  emoji: string;
  proteinGroup: 'Bovinos' | 'Suínos' | 'Aves' | 'Diversos';
  sectorColor: string;
  isRevisar: boolean;
  cleanName: string;
}

const REVISAR_PREFIX_RE = /^REVISAR\s+/i;

export function stripRevisarPrefix(name: string): { isRevisar: boolean; cleanName: string } {
  const raw = String(name || '').trim();
  if (REVISAR_PREFIX_RE.test(raw)) {
    return {
      isRevisar: true,
      cleanName: raw.replace(REVISAR_PREFIX_RE, '').trim(),
    };
  }
  return { isRevisar: false, cleanName: raw };
}

export function normalizeCategoryText(value: string): string {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .trim();
}

export function detectMeatCategory(rawName: string, explicitProtein?: string): MeatCategory {
  const { cleanName } = stripRevisarPrefix(rawName);
  const s = ` ${normalizeCategoryText(cleanName)} `;

  // 1. Exóticos (prioridade máxima)
  if (/\b(JACARE|COELHO|AVESTRUZ|JAVALI|PATO|CODORNA)\b/.test(s)) {
    return 'Exóticos';
  }

  // 2. Kits / Churrasco pronto
  if (/\b(KIT\s+CARNE|KIT\s+CHURRAS|KIT\s+DIA|KIT\s+HEINEKEN|KIT\s+MONARCA|KIT\b)/.test(s)) {
    return 'Kits';
  }

  // 3. Cordeiro / Ovino
  if (/\b(CORDEIRO|CORD|OVINO|BORREGO)\b/.test(s)) {
    return 'Cordeiro';
  }

  // 4. Peixes reais (cuidado: PEIXINHO é corte bovino!)
  if (/\b(PEIXE|PEIXES|BACALHAU|SALMAO|TILAPIA|CAMARAO|SARDINHA|MERLUZA|POLVO|LULA|FRESCATTO)\b/.test(s)) {
    return 'Peixes';
  }

  // 5. Miúdos (cuidado: CORACAO ALCATRA / CORACAO DA ALCATRA é corte nobre bovino!)
  const isCoracaoAlcatra = /CORAC(AO|A)?\s+(DA\s+)?ALCAT/.test(s);
  if (
    !isCoracaoAlcatra &&
    /\b(FIGADO|MOELA|BUCHO|MOCOTO|BOFE|CORACAO|CORAC|LINGUA|PE\s+DE\s+GALINHA|SAMBIQUIRA|RABADA|PESCOCO|MUIDOS)\b/.test(
      s
    )
  ) {
    // Garganta/orelha/rabo/chispe salgados vão para Salgados logo abaixo
    if (!/\b(SALG|SALGADA|SALGADO)\b/.test(s)) {
      return 'Miúdos';
    }
  }

  // 6. Embutidos / Linguiças (antes de aves/suínos para destacar 🌭)
  if (/\b(LING|LINGUICA|LIN\s+T|LIN\s+TI|LIN\s+TIP|CALAB|CALABRESA|CALBRESA|TOSC|TOSCANA|PAIO|CHOURIZO|SALAME)\b/.test(s)) {
    return 'Embutidos';
  }

  // 7. Bacon / Torresmo / Toucinho / Defumados clássicos
  if (
    /\b(BACON|TORRESMO|TOUCINHO)\b/.test(s) ||
    (/\b(DEF|DEFUMAD[OA])\b/.test(s) && !/\b(FRANGO|FGO|PERU|CHESTER|AVE)\b/.test(s))
  ) {
    return 'Defumados';
  }

  // 8. Salgados / Feijoada / Charque / Carne Seca
  if (
    /\b(FEIJOADA|CHARQUE|CARNE\s+SECA|JERKED|CHISPE\s+SALG|GARGANTA\s+SALG|MASCARA\s+SALG|ORELHA\s+SALG|RABO\s+SALG|RABINHO\s+SALG|SALG|SALGADA|SALGADO|SALG\.)\b/.test(
      s
    )
  ) {
    return 'Salgados';
  }

  // 9. Itens diversos explícitos (pão de alho, queijo coalho)
  if (/\b(PAO\s+DE\s+ALHO|QUEIJO\s+COALHO|COALHO|TEMPERO|CARVAO)\b/.test(s)) {
    return 'Diversos';
  }

  // 10. Aves (antes de bovinos para capturar "BIFE FILE DE FRANGO", "CARRE DE FRANGO", "STROGONOFF DE FRANGO")
  if (
    /\b(FRANGO|FGO|FG|GALETO|CHESTER|CHES|FIESTA|BLESSER|SUPREME|PERU|AVE|ASA|COXA|SOBRECOXA|SCOXA|DRUMET|TULIPA|BABY\s+CHICKEN|CARCACA|SASSAMI|FILEZ|FILEZINHO|PTO\s+FGO|PTO\s+FIESTA)\b/.test(
      s
    ) &&
    !/\b(COXAO)\b/.test(s)
  ) {
    return 'Aves';
  }

  // 11. Suínos (antes de bovinos para capturar "ALCATRA SUINA", "PICANHA SUINA", "ACEM PORC", "PA PORC", "FILE MIGNON SUINO", "FRALDINHA SUINA")
  if (
    /\b(SUIN|SUINA|SUINO|SUI|PORC|PORCO|PORCOBOM|PERNIL|BISTECA|COPA\s+LOMBO|COPA\s+L|CARRE|BARRIGA|BARRRIG|PANCETA|PANCETTA|COSTELINHA|JOELHO|JANELA\s+SUINA|SOBREPALETA|CHULETA\s+SUINA|PICADINHO\s+SUINO|BANDA\s+DE\s+PORCO|CHISPE|MASCARA|ORELHA|RABINHO)\b/.test(
      s
    ) ||
    /\b(COSTELA|COSTEL|COST|ALCATRA|PICANHA|PICAN|FILE\s+M|LOMBO|PALETA|PATINHO|LAGARTO|MUSCULO|MOIDA|CHA|FRALDINHA|FRALD|ANCHO|CONTRA\s+F|CONTRA\s+FILE|ACEM|PA|PEITO)\s+(S\s+|C\s+|T\s+)?(SUIN|SUINA|SUINO|SUI|PORC|PAMPLONA|SULITA|FRIMESA|SAUDALI|SUINCO|PIF\s+PAF|ALEGRA|AURORA)\b/.test(
      s
    ) ||
    /\b(LOMBO|LOMBINHO)\b/.test(s) && !/\b(BOV|DIANTEIRO)\b/.test(s)
  ) {
    // Exceção: costela/lombo/paleta explícitos bovinos
    if (!/\b(BOV|BOVINA|BOVINO|FRIBOI|MATURATTA|ESTANCIA|MINERVA|BASSI|ANGUS|FRICAL|HEREFORD)\b/.test(s)) {
      return 'Suínos';
    }
  }

  // 12. Casos específicos de abreviação suína do PDF (ex: "REVISAR ALCATRA S C FRIMESA", "REVISAR COSTELA S T C SEARA")
  if (
    /\b(ALCATRA|BARRIGA|BISTECA|COSTELA|COSTEL|COST|COXAO\s+M|FILE|LOMBO|PANCETTA|PATINHO|PERNIL|PICANHA|PALETA)\s+S\b/.test(
      s
    ) ||
    /\b(FILE\s+M\s+S\s+T|FILE\s+S\s+BACON|COSTELA\s+C\/O|LOMBO\s+S\/O)\b/.test(s)
  ) {
    if (!/\b(S\s+OSSO|S\/OSSO|S\s+DIAN|S\s+FRESCO|S\s+MIUDO)\b/.test(s)) {
      return 'Suínos';
    }
  }

  // 13. Bovinos (cortes clássicos + marcas bovinas)
  if (
    /\b(BOV|BOVINA|BOVINO|ACEM|ALCATRA|ALCATR|ALCATRAO|ANCHO|ANC|BABY\s*BEEF|BANANINHA|BEEF|BIFE|CAPA\s+DE\s+FILE|CARNE|CARPACCIO|CHA|CHORIZO|CHULETA|CONTRA\s+F|CONTRA\s+FILE|COSTELA|COXAO|CUBO|CUBOS|CUPIM|DIANTEIRO|DIANT|DUCK|ENTRECOT|ENTRECOTE|ESCALOPE|ESCALOPINHO|FILE\s+MIGNON|FILE\s+MIG|FLAT|FLAN|FRALDA|FRALDINHA|FRALDI|GORDURA|JARDINEIRA|LAGARTO|MACA\s+DO\s+PEITO|MAMINHA|MEDALHAO|MIOLO|MOIDA|MOIDO|MUSCULO|OSSO|OSSOBUCO|PA\b|PALETA|PATINHO|PEITO|PEIXINHO|PICANHA|PIC\b|PRIME\s+RIB|RED|ROCAMBOLE|ROSBIFE|STRETTO|STROG|STROGONOF|STROGONOFF|T-BONE|TOMAHAWK|TRASEIRO|TRAZ|VAL\b|FRIBOI|MATURATTA|MATURAT|ESTANCIA|MINERVA|BASSI|ANGUS|NOVILHO|FRICAL|HEREFORD|RESERVA|CHURRASCO\s+BO|BOLA\s+DA\s+PA|ASSADO|BROCHETE)\b/.test(
      s
    )
  ) {
    return 'Bovinos';
  }

  // 14. Fallback para proteína explícita (ex: itens cadastrados pelo usuário)
  const p = normalizeCategoryText(explicitProtein || '');
  if (p === 'BOVINOS' || p === 'BOVINO') return 'Bovinos';
  if (p === 'SUINOS' || p === 'SUINO') return 'Suínos';
  if (p === 'AVES' || p === 'AVE') return 'Aves';
  if (p === 'CORDEIRO') return 'Cordeiro';
  if (p === 'PEIXES') return 'Peixes';
  if (p === 'EMBUTIDOS') return 'Embutidos';
  if (p === 'DEFUMADOS') return 'Defumados';
  if (p === 'MIUDOS') return 'Miúdos';
  if (p === 'SALGADOS') return 'Salgados';
  if (p === 'KITS') return 'Kits';
  if (p === 'EXOTICOS') return 'Exóticos';

  return 'Diversos';
}

export function classifyMeatProduct(
  rawName: string,
  explicitProtein?: string
): ClassifiedMeatProduct {
  const { isRevisar, cleanName } = stripRevisarPrefix(rawName);
  const category = detectMeatCategory(rawName, explicitProtein);
  const meta = MEAT_CATEGORIES[category];
  return {
    category,
    meta,
    emoji: meta.emoji,
    proteinGroup: meta.proteinGroup,
    sectorColor: meta.sectorColor,
    isRevisar,
    cleanName,
  };
}

export function getCategoryEmoji(categoryOrProtein: string): string {
  const found = MEAT_CATEGORIES[categoryOrProtein as MeatCategory];
  if (found) return found.emoji;
  const norm = normalizeCategoryText(categoryOrProtein);
  if (norm.startsWith('BOV')) return '🐂';
  if (norm.startsWith('SUI')) return '🐷';
  if (norm.startsWith('AVE') || norm.startsWith('FRA') || norm.startsWith('FGO')) return '🐔';
  if (norm.startsWith('CORD')) return '🐑';
  if (norm.startsWith('EMB') || norm.startsWith('LING')) return '🌭';
  if (norm.startsWith('DEF') || norm.startsWith('BACON')) return '🥓';
  if (norm.startsWith('MIUD')) return '🫀';
  if (norm.startsWith('SALG') || norm.startsWith('FEIJ')) return '🍲';
  if (norm.startsWith('KIT')) return '🔥';
  if (norm.startsWith('PEIX')) return '🐟';
  if (norm.startsWith('EXOT')) return '🐊';
  return '⚪';
}

export function inferCounterSectorColor(rawName: string, category?: MeatCategory): string {
  const s = normalizeCategoryText(rawName);
  const cat = category ?? detectMeatCategory(rawName);

  // Dianteiro / Moídos usam a cor específica do balcão (#b45309)
  if (
    cat === 'Bovinos' &&
    /\b(DIANT|DIANTEIRO|ACEM|PA\b|PALETA|PEITO|MOID|MUSCULO|JARDINEIRA|ASSADO\s+CAMPESTRE|CUBO|BOLA\s+DA\s+PA|PEIXINHO|COSTELA\s+DIANT)\b/.test(
      s
    )
  ) {
    return '#b45309';
  }
  // Espetinhos / Temperados / Kits
  if (cat === 'Kits' || /\b(ESPET|TEMP|TEMPERAD|ASSA\s+FACIL|NA\s+BRASA|CHIMICHURRI|ERvas|BARBECUE)\b/.test(s)) {
    return '#15803d';
  }
  return MEAT_CATEGORIES[cat].sectorColor;
}

export function detectTrayFromProductName(rawName: string): string {
  const s = normalizeCategoryText(stripRevisarPrefix(rawName).cleanName);
  if (/\bEXTRA(\s+LIMPO)?\b|\bRESERVA\b|\bATM\b/.test(s)) return 'ATM';
  if (/\b(STROG|STROGONOF|STROGONOFF|MEDALH|MEDALHAO|ROLE|CUBO|CUBOS|MOID|MOIDA|MOIDO|BANANINHA|DESFIAD|DESF|MOELA|FIGADO|PE\s+DE\s+GALINHA|PERNIL\s+PICADO|CORACAO\s+DE?\s*FRANGO\s+BDJ|PICADINHO)\b/.test(s)) {
    return 'B-2';
  }
  if (/\bKIT\b/.test(s)) return 'KIT';
  if (
    /\b(CONG|CONGELAD|INTEIRO|ASSA\s+FACIL|CHESTER|FIESTA|BLESSER|SUPREME|GALETO|PERU|1KG|5KG|TORRESMO|TOUCINHO|PAO\s+DE\s+ALHO|COALHO|FRESCATTO|ALFRESCO|PACOTE|PCT)\b/.test(
      s
    ) ||
    (/\b(LING|LINGUICA|CALAB|TOSC|TOSCANA|PAIO)\b/.test(s) && !/\bBDJ\b/.test(s))
  ) {
    return 'PCT';
  }
  if (
    /\b(PECA|PUL|MATURAT|MATURATTA|ESTANCIA|PRIME\s+RIB|TOMAHAWK|ENTRECOT|ENTRECOTE|FRALD|FRALDINHA|CUPIM|CAPA|NA\s+BRASA|CHEF|BARBECUE|TEMP|CERATTI|BACON|VAC|RESF)\b/.test(
      s
    ) &&
    !/\bBDJ\b/.test(s)
  ) {
    return 'VÁC';
  }
  if (
    /\b(BOMBOM|FLAT|FLAN|STRETTO|RED\s+BEEF|PALHA|BORBOLETA|SANFONAD|ASSADO\s+CAMPESTRE|MUSCULO|MAMINHA|COSTELA|PERNIL|LOMBO|PALETA|COXA\s+C\/\s*SOBRECOXA|SOBRECOXA|PASSARINHO|ASA\s+RECHEADA)\b/.test(
      s
    ) &&
    /\bBDJ\b/.test(s)
  ) {
    return 'B-4';
  }
  if (/\bBDJ\b/.test(s)) return 'B-3';
  return 'B-3';
}
