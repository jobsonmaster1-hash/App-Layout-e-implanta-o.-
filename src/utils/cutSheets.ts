import {
  BoardData,
  BoardKey,
  CatalogItem,
  CutOrientation,
  CutProtein,
  CutSheetItem,
} from '../types';
import { isCellOccupied } from './summaryMetrics';

export interface TrayPreset {
  trayCode: string;
  trayBadgeLabel: string;
  defaultTareG: number;
  filmInstruction: string;
  tareDetail: string;
}

export const TRAY_PRESETS: Record<string, TrayPreset> = {
  'B-3': {
    trayCode: 'B-3',
    trayBadgeLabel: 'BANDEJA B3',
    defaultTareG: 14,
    filmInstruction: 'FILME PVC: bem esticado, sem rugas, selando toda a bandeja',
    tareDetail: 'TARA PADRÃO B3: 14 g  (bandeja 8 g + filme e etiquetas = 12 g → padrão 14 g)',
  },
  'B-2': {
    trayCode: 'B-2',
    trayBadgeLabel: 'BANDEJA B2',
    defaultTareG: 10,
    filmInstruction: 'FILME PVC: bem esticado, sem rugas, selando toda a bandeja',
    tareDetail: 'TARA PADRÃO B2: 10 g  (bandeja 6 g + filme e etiquetas = 9 g → padrão 10 g)',
  },
  'B-4': {
    trayCode: 'B-4',
    trayBadgeLabel: 'BANDEJA B4',
    defaultTareG: 18,
    filmInstruction: 'FILME PVC: bem esticado, sem rugas, selando toda a bandeja',
    tareDetail: 'TARA PADRÃO B4: 18 g  (bandeja 12 g + filme e etiquetas = 16 g → padrão 18 g)',
  },
  ATM: {
    trayCode: 'ATM',
    trayBadgeLabel: 'BANDEJA ATM',
    defaultTareG: 26,
    filmInstruction: 'SELAGEM ATM: atmosfera modificada hermética, filme tensionado sem rugas',
    tareDetail: 'TARA PADRÃO ATM: 26 g  (bandeja rígida preta + filme barreira + etiquetas)',
  },
  'VÁC': {
    trayCode: 'VÁC',
    trayBadgeLabel: 'EMBALAGEM VÁCUO',
    defaultTareG: 18,
    filmInstruction: 'EMBALAGEM VÁCUO: termoencolhível bem ajustado, selagem dupla sem ar',
    tareDetail: 'TARA PADRÃO VÁCUO: 18 g  (saco termoencolhível + selo + etiqueta de balança)',
  },
  PCT: {
    trayCode: 'PCT',
    trayBadgeLabel: 'PACOTE / PCT',
    defaultTareG: 15,
    filmInstruction: 'EMBALAGEM PCT: integridade da embalagem original conferida, sem furos',
    tareDetail: 'TARA PADRÃO PCT: 15 g  (embalagem + etiqueta de preço visível)',
  },
  KIT: {
    trayCode: 'KIT',
    trayBadgeLabel: 'KIT ESPECIAL',
    defaultTareG: 35,
    filmInstruction: 'MONTAGEM KIT: apresentação limpa, lacre firme e etiqueta frontal legível',
    tareDetail: 'TARA PADRÃO KIT: 35 g  (embalagem especial + acessórios + etiquetas)',
  },
};

export const TRAY_TARE_OPTIONS: Record<string, number[]> = {
  'B-3': [14, 12],
  'B-2': [10],
  'B-4': [18, 12],
  ATM: [26],
  'VÁC': [18],
  PCT: [15],
  KIT: [35],
};

export function getTrayPreset(trayCode: string): TrayPreset {
  const norm = (trayCode || 'B-3').trim().toUpperCase();
  if (norm === 'B3') return TRAY_PRESETS['B-3'];
  if (norm === 'B2') return TRAY_PRESETS['B-2'];
  if (norm === 'B4') return TRAY_PRESETS['B-4'];
  if (norm === 'VAC') return TRAY_PRESETS['VÁC'];
  return TRAY_PRESETS[norm] || TRAY_PRESETS['B-3'];
}

export function formatTrayTareDetail(trayCode: string, tareG: number): string {
  const preset = getTrayPreset(trayCode);
  const safeTare = Math.max(0, Math.round(tareG));
  if (safeTare === preset.defaultTareG) {
    return preset.tareDetail;
  }
  if (preset.trayCode === 'B-3' && safeTare === 12) {
    return 'TARA PADRÃO B3: 12 g  (bandeja B3 leve + filme PVC e etiquetas = 12 g)';
  }
  if (preset.trayCode === 'B-4' && safeTare === 12) {
    return 'TARA PADRÃO B4: 12 g  (bandeja B4 leve + filme PVC e etiquetas = 12 g)';
  }
  const shortLabel = preset.trayCode.replace('-', '');
  return `TARA PADRÃO ${shortLabel}: ${safeTare} g  (${preset.trayBadgeLabel.toLowerCase()} + filme PVC + etiquetas)`;
}

export function applyTraySelectionToSheet(
  sheet: CutSheetItem,
  trayCode: string,
  customTareG?: number
): CutSheetItem {
  const preset = getTrayPreset(trayCode);
  const nextTare =
    typeof customTareG === 'number' && Number.isFinite(customTareG)
      ? Math.max(0, Math.round(customTareG))
      : preset.defaultTareG;
  return {
    ...sheet,
    trayCode: preset.trayCode,
    trayBadgeLabel: preset.trayBadgeLabel,
    tareG: nextTare,
    grossWeightG: Math.max(0, (sheet.netWeightG || 0) + nextTare),
    filmInstruction: preset.filmInstruction,
    tareDetail: formatTrayTareDetail(preset.trayCode, nextTare),
  };
}

export function applyBulkB3B4Tare(
  sheets: CutSheetItem[],
  mode: '12g' | 'standard'
): CutSheetItem[] {
  return sheets.map((sheet) => {
    const preset = getTrayPreset(sheet.trayCode);
    if (preset.trayCode !== 'B-3' && preset.trayCode !== 'B-4') {
      return sheet;
    }
    const targetTare = mode === '12g' ? 12 : preset.defaultTareG;
    return applyTraySelectionToSheet(sheet, preset.trayCode, targetTare);
  });
}

export const OFFICIAL_CUT_SHEET_TEMPLATES: CutSheetItem[] = [
  {
    id: 'official_4829_bife_ancho',
    code: '4829',
    name: 'BIFE ANCHO',
    protein: 'Bovinos',
    trayCode: 'B-3',
    trayBadgeLabel: 'BANDEJA B3',
    unitSpecLabel: 'Bife: máx. 120 g por unidade',
    unitWeightG: 120,
    pieceCount: 2,
    pieceUnitLabel: 'bifes',
    netWeightG: 240,
    tareG: 14,
    grossWeightG: 254,
    thickness: '',
    orientation: 'vertical',
    photoSrc: null,
    photoZoom: 1,
    sealTitle: 'SELO BOUTIQUE DE CARNES',
    sealPos: 'Canto superior esquerdo',
    labelTitle: 'ETIQUETA DE PREÇO',
    labelPos: 'Canto superior direito',
    filmInstruction: 'FILME PVC: bem esticado, sem rugas, selando toda a bandeja',
    tareDetail: 'TARA PADRÃO B3: 14 g  (bandeja 8 g + filme e etiquetas = 12 g → padrão 14 g)',
    preparationNote: 'Corte alto com gordura entremeada preservada; 2 bifes alinhados na vertical.',
  },
  {
    id: 'official_4828_contrafile',
    code: '4828',
    name: 'CONTRAFILÉ',
    protein: 'Bovinos',
    trayCode: 'B-3',
    trayBadgeLabel: 'BANDEJA B3',
    unitSpecLabel: 'Bife: máx. 125 g por unidade',
    unitWeightG: 125,
    pieceCount: 3,
    pieceUnitLabel: 'bifes',
    netWeightG: 375,
    tareG: 14,
    grossWeightG: 389,
    thickness: '2,5 cm',
    orientation: 'vertical',
    photoSrc: null,
    photoZoom: 1,
    sealTitle: 'SELO BOUTIQUE DE CARNES',
    sealPos: 'Canto superior esquerdo',
    labelTitle: 'ETIQUETA DE PREÇO',
    labelPos: 'Canto superior direito',
    filmInstruction: 'FILME PVC: bem esticado, sem rugas, selando toda a bandeja',
    tareDetail: 'TARA PADRÃO B3: 14 g  (bandeja 8 g + filme e etiquetas = 12 g → padrão 14 g)',
    preparationNote: 'Capa de gordura uniforme (toalete padrão), 3 bifes com espessura de 2,5 cm.',
  },
  {
    id: 'official_4830_bife_chorizo',
    code: '4830',
    name: 'BIFE DE CHORIZO',
    protein: 'Bovinos',
    trayCode: 'B-3',
    trayBadgeLabel: 'BANDEJA B3',
    unitSpecLabel: 'Bife: máx. 225 g por unidade',
    unitWeightG: 225,
    pieceCount: 3,
    pieceUnitLabel: 'bifes',
    netWeightG: 675,
    tareG: 14,
    grossWeightG: 689,
    thickness: '',
    orientation: 'horizontal',
    photoSrc: null,
    photoZoom: 1,
    sealTitle: 'SELO BOUTIQUE DE CARNES',
    sealPos: 'Canto superior esquerdo',
    labelTitle: 'ETIQUETA DE PREÇO',
    labelPos: 'Canto superior direito',
    filmInstruction: 'FILME PVC: bem esticado, sem rugas, selando toda a bandeja',
    tareDetail: 'TARA PADRÃO B3: 14 g  (bandeja 8 g + filme e etiquetas = 12 g → padrão 14 g)',
    preparationNote: '3 bifes altos dispostos na horizontal com capa de gordura voltada para o mesmo lado.',
  },
  {
    id: 'official_5112_bife_alcatra',
    code: '5112',
    name: 'BIFE DE ALCATRA',
    protein: 'Bovinos',
    trayCode: 'B-3',
    trayBadgeLabel: 'BANDEJA B3',
    unitSpecLabel: 'Bife: máx. 217 g por unidade',
    unitWeightG: 217,
    pieceCount: 2,
    pieceUnitLabel: 'bifes',
    netWeightG: 434,
    tareG: 14,
    grossWeightG: 448,
    thickness: 'aprox. 1,5 cm',
    orientation: 'horizontal',
    photoSrc: null,
    photoZoom: 1,
    sealTitle: 'SELO BOUTIQUE DE CARNES',
    sealPos: 'Canto superior esquerdo',
    labelTitle: 'ETIQUETA DE PREÇO',
    labelPos: 'Canto superior direito',
    filmInstruction: 'FILME PVC: bem esticado, sem rugas, selando toda a bandeja',
    tareDetail: 'TARA PADRÃO B3: 14 g  (bandeja 8 g + filme e etiquetas = 12 g → padrão 14 g)',
    preparationNote: 'Toalete Extra Limpo sem nervos centrais; 2 bifes largos sobrepostos na horizontal.',
  },
  {
    id: 'official_5113_baby_beef',
    code: '5113',
    name: 'BABY BEEF',
    protein: 'Bovinos',
    trayCode: 'B-3',
    trayBadgeLabel: 'BANDEJA B3',
    unitSpecLabel: 'Bife: máx. 200 g por unidade',
    unitWeightG: 200,
    pieceCount: 3,
    pieceUnitLabel: 'bifes',
    netWeightG: 600,
    tareG: 14,
    grossWeightG: 614,
    thickness: '',
    orientation: 'vertical',
    photoSrc: null,
    photoZoom: 1,
    sealTitle: 'SELO BOUTIQUE DE CARNES',
    sealPos: 'Canto superior esquerdo',
    labelTitle: 'ETIQUETA DE PREÇO',
    labelPos: 'Canto superior direito',
    filmInstruction: 'FILME PVC: bem esticado, sem rugas, selando toda a bandeja',
    tareDetail: 'TARA PADRÃO B3: 14 g  (bandeja 8 g + filme e etiquetas = 12 g → padrão 14 g)',
    preparationNote: 'Miolo de alcatra limpo em 3 medalhões/bifes altos alinhados na vertical.',
  },
];

export function cloneOfficialTemplates(): CutSheetItem[] {
  return OFFICIAL_CUT_SHEET_TEMPLATES.map((t) => ({ ...t }));
}

export function formatKgLabel(netWeightG: number): string {
  const safe = Math.max(0, Math.round(netWeightG || 0));
  return `${(safe / 1000).toFixed(3).replace('.', ',')} kg`;
}

export function inferCutOrientation(name: string, trayCode: string): CutOrientation {
  const upper = (name || '').toUpperCase();
  if (/MEDALH/.test(upper)) return 'medallions';
  if (/MO[IÍ]D|DESFIAD/.test(upper)) return 'ground';
  if (/CUBO|STROG|SOPA|PICAD|PASSARINHO|TORRESMO/.test(upper)) return 'cubes';
  if (trayCode === 'VÁC' || /PE[CÇ]A|LAGARTO PE[CÇ]A|PICANHA|MAMINHA|CUPIM|COSTELA|INTEIRO/.test(upper)) {
    return 'piece';
  }
  if (/CHORIZO|ALCATRA|COX[AÃ]O|PATINHO|FIL[EÉ]/.test(upper)) return 'horizontal';
  return 'vertical';
}

export function normalizeProtein(p?: string): CutProtein {
  if (p === 'Suínos') return 'Suínos';
  if (p === 'Aves') return 'Aves';
  if (p === 'Bovinos') return 'Bovinos';
  return 'Peixes/Outros';
}

export function buildCutSheetFromInput(params: {
  id?: string;
  code: string;
  name: string;
  trayCode: string;
  protein?: string;
}): CutSheetItem {
  const cleanCode = (params.code || '---').trim();
  const cleanName = (params.name || 'CORTE PADRÃO').trim().toUpperCase();

  // Check if matches one of the 5 Official PDF models verbatim
  const templateMatch = OFFICIAL_CUT_SHEET_TEMPLATES.find(
    (t) =>
      (cleanCode !== '---' && cleanCode !== '' && t.code === cleanCode) ||
      t.name.toUpperCase() === cleanName
  );
  if (templateMatch) {
    return {
      ...templateMatch,
      id: params.id || `sheet_${cleanCode}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    };
  }

  const preset = getTrayPreset(params.trayCode);
  const orientation = inferCutOrientation(cleanName, preset.trayCode);
  const protein = normalizeProtein(params.protein);

  let unitWeightG = 150;
  let pieceCount = 3;
  let pieceUnitLabel = 'bifes';
  let unitSpecLabel = 'Bife: máx. 150 g por unidade';
  let thickness = orientation === 'vertical' || orientation === 'horizontal' ? '1,5 a 2,0 cm' : '';
  let preparationNote = '';

  if (orientation === 'medallions') {
    unitWeightG = 100;
    pieceCount = 5;
    pieceUnitLabel = 'medalhões';
    unitSpecLabel = 'Medalhão: máx. 100 g por unidade';
    thickness = '2,5 a 3,0 cm';
    preparationNote = '5 medalhões altos e arredondados dispostos em formato 2-1-2 na bandeja.';
  } else if (orientation === 'ground') {
    unitWeightG = 500;
    pieceCount = 1;
    pieceUnitLabel = 'porção';
    unitSpecLabel = 'Porção moída: máx. 500 g por bandeja';
  } else if (orientation === 'cubes') {
    unitWeightG = 400;
    pieceCount = 1;
    pieceUnitLabel = 'porção';
    unitSpecLabel = 'Cubos / preparo: corte uniforme 2×2 cm';
  } else if (orientation === 'piece') {
    unitWeightG = 1000;
    pieceCount = 1;
    pieceUnitLabel = 'peça';
    unitSpecLabel = 'Peça inteira: toalete limpo padronizado';
  } else if (preset.trayCode === 'B-4') {
    unitWeightG = 180;
    pieceCount = 2;
    pieceUnitLabel = 'cortes';
    unitSpecLabel = 'Corte especial: máx. 180 g por unidade';
  } else if (preset.trayCode === 'B-2') {
    unitWeightG = 140;
    pieceCount = 2;
    pieceUnitLabel = 'unidades';
    unitSpecLabel = 'Unidade: máx. 140 g por porção';
  } else if (preset.trayCode === 'ATM') {
    unitWeightG = 140;
    pieceCount = 3;
    pieceUnitLabel = 'bifes';
    unitSpecLabel = 'Corte Extra Limpo: máx. 140 g por unidade';
  }

  const netWeightG = unitWeightG * pieceCount;
  const tareG = preset.defaultTareG;
  const grossWeightG = netWeightG + tareG;

  return {
    id:
      params.id ||
      `sheet_${cleanCode.replace(/[^a-z0-9]/gi, '') || 'cut'}_${Date.now()}_${Math.random()
        .toString(36)
        .slice(2, 6)}`,
    code: cleanCode,
    name: cleanName,
    protein,
    trayCode: preset.trayCode,
    trayBadgeLabel: preset.trayBadgeLabel,
    unitSpecLabel,
    unitWeightG,
    pieceCount,
    pieceUnitLabel,
    netWeightG,
    tareG,
    grossWeightG,
    thickness,
    orientation,
    photoSrc: null,
    photoZoom: 1,
    sealTitle: 'SELO BOUTIQUE DE CARNES',
    sealPos: 'Canto superior esquerdo',
    labelTitle: 'ETIQUETA DE PREÇO',
    labelPos: 'Canto superior direito',
    filmInstruction: preset.filmInstruction,
    tareDetail: preset.tareDetail,
    preparationNote,
  };
}

export function buildCutSheetFromCatalogItem(item: CatalogItem): CutSheetItem {
  return buildCutSheetFromInput({
    code: item.c,
    name: item.n,
    trayCode: item.t,
    protein: item.p,
  });
}

export function inferProteinForBoard(boardKey: BoardKey): CutProtein {
  if (boardKey === 'sui') return 'Suínos';
  if (boardKey === 'ave') return 'Aves';
  if (boardKey === 'pa') return 'Peixes/Outros';
  return 'Bovinos';
}

export function syncCutSheetsFromBoard(
  existing: CutSheetItem[],
  board: BoardData,
  boardKey: BoardKey,
  catalog: CatalogItem[] = []
): { nextSheets: CutSheetItem[]; addedCount: number } {
  const seenKeys = new Set(
    existing.map((s) => `${s.code.trim().toUpperCase()}|${s.name.trim().toUpperCase()}`)
  );
  const seenCodes = new Set(
    existing
      .map((s) => s.code.trim().toUpperCase())
      .filter((c) => c && c !== '---' && c !== 'CRIAR*' && c !== 'EAN*')
  );

  const catalogByCode = new Map<string, CatalogItem>();
  catalog.forEach((c) => {
    if (c.c && !catalogByCode.has(c.c.trim())) {
      catalogByCode.set(c.c.trim(), c);
    }
  });

  const nextSheets = [...existing];
  let addedCount = 0;
  const fallbackProtein = inferProteinForBoard(boardKey);

  board.cells.forEach((row) => {
    row.forEach((cell) => {
      if (!isCellOccupied(cell)) return;
      const [rawName, rawCode, rawTray] = cell;
      const cleanCode = (rawCode || '---').trim();
      const cleanName = (rawName || '').trim();
      const catMatch = catalogByCode.get(cleanCode);
      const resolvedName = (catMatch?.n || cleanName).trim();
      const rawDedupKey = `${cleanCode.toUpperCase()}|${cleanName.toUpperCase()}`;
      const resolvedDedupKey = `${cleanCode.toUpperCase()}|${resolvedName.toUpperCase()}`;
      const codeUpper = cleanCode.toUpperCase();

      if (
        seenKeys.has(rawDedupKey) ||
        seenKeys.has(resolvedDedupKey) ||
        (codeUpper &&
          codeUpper !== '---' &&
          codeUpper !== 'CRIAR*' &&
          codeUpper !== 'EAN*' &&
          seenCodes.has(codeUpper))
      ) {
        return;
      }

      const sheet = buildCutSheetFromInput({
        code: cleanCode,
        name: resolvedName,
        trayCode: rawTray || catMatch?.t || 'B-3',
        protein: catMatch?.p || fallbackProtein,
      });

      seenKeys.add(rawDedupKey);
      seenKeys.add(resolvedDedupKey);
      if (codeUpper && codeUpper !== '---' && codeUpper !== 'CRIAR*' && codeUpper !== 'EAN*') {
        seenCodes.add(codeUpper);
      }
      nextSheets.push(sheet);
      addedCount += 1;
    });
  });

  return { nextSheets, addedCount };
}

export function normalizeCutSheets(raw: unknown): CutSheetItem[] {
  if (!Array.isArray(raw)) {
    return cloneOfficialTemplates();
  }

  return raw
    .filter((item): item is Partial<CutSheetItem> => Boolean(item) && typeof item === 'object')
    .map((item, idx) => {
      const trayCode = typeof item.trayCode === 'string' && item.trayCode ? item.trayCode : 'B-3';
      const preset = getTrayPreset(trayCode);
      const unitWeightG = Number.isFinite(Number(item.unitWeightG)) ? Number(item.unitWeightG) : 120;
      const pieceCount = Number.isFinite(Number(item.pieceCount)) ? Number(item.pieceCount) : 2;
      const netWeightG = Number.isFinite(Number(item.netWeightG))
        ? Number(item.netWeightG)
        : unitWeightG * Math.max(1, pieceCount);
      const tareG = Number.isFinite(Number(item.tareG)) ? Number(item.tareG) : preset.defaultTareG;
      const grossWeightG = Number.isFinite(Number(item.grossWeightG))
        ? Number(item.grossWeightG)
        : netWeightG + tareG;

      const name = typeof item.name === 'string' && item.name ? item.name : 'CORTE';
      const orientationManual = Boolean(item.orientationManual);
      const rawOrientation: CutOrientation =
        item.orientation === 'vertical' ||
        item.orientation === 'horizontal' ||
        item.orientation === 'cubes' ||
        item.orientation === 'ground' ||
        item.orientation === 'piece' ||
        item.orientation === 'medallions'
          ? item.orientation
          : inferCutOrientation(name, preset.trayCode);
      const orientation: CutOrientation =
        !orientationManual &&
        /MEDALH/i.test(name) &&
        (rawOrientation === 'horizontal' || rawOrientation === 'vertical')
          ? 'medallions'
          : rawOrientation;

      return {
        id: typeof item.id === 'string' && item.id ? item.id : `sheet_${idx}`,
        code: typeof item.code === 'string' ? item.code : '---',
        name,
        protein: normalizeProtein(typeof item.protein === 'string' ? item.protein : 'Bovinos'),
        trayCode: preset.trayCode,
        trayBadgeLabel:
          typeof item.trayBadgeLabel === 'string' && item.trayBadgeLabel
            ? item.trayBadgeLabel
            : preset.trayBadgeLabel,
        unitSpecLabel:
          typeof item.unitSpecLabel === 'string' && item.unitSpecLabel
            ? item.unitSpecLabel
            : `Bife: máx. ${unitWeightG} g por unidade`,
        unitWeightG,
        pieceCount,
        pieceUnitLabel:
          typeof item.pieceUnitLabel === 'string' && item.pieceUnitLabel
            ? item.pieceUnitLabel
            : 'bifes',
        netWeightG,
        tareG,
        grossWeightG,
        thickness: typeof item.thickness === 'string' ? item.thickness : '',
        orientation,
        ...(orientationManual ? { orientationManual: true } : {}),
        photoSrc: typeof item.photoSrc === 'string' ? item.photoSrc : null,
        photoX: Number.isFinite(Number(item.photoX)) ? Number(item.photoX) : 0,
        photoY: Number.isFinite(Number(item.photoY)) ? Number(item.photoY) : 0,
        photoZoom: Number.isFinite(Number(item.photoZoom)) ? Number(item.photoZoom) : 1,
        photoStretchX: Number.isFinite(Number(item.photoStretchX)) ? Number(item.photoStretchX) : 1,
        photoStretchY: Number.isFinite(Number(item.photoStretchY)) ? Number(item.photoStretchY) : 1,
        photoRot90: Number.isFinite(Number(item.photoRot90)) ? Number(item.photoRot90) : 0,
        photoTilt: Number.isFinite(Number(item.photoTilt)) ? Number(item.photoTilt) : 0,
        photoFit:
          item.photoFit === 'contain' || item.photoFit === 'fill' ? item.photoFit : 'cover',
        sealTitle:
          typeof item.sealTitle === 'string' && item.sealTitle
            ? item.sealTitle
            : 'SELO BOUTIQUE DE CARNES',
        sealPos:
          typeof item.sealPos === 'string' && item.sealPos
            ? item.sealPos
            : 'Canto superior esquerdo',
        labelTitle:
          typeof item.labelTitle === 'string' && item.labelTitle
            ? item.labelTitle
            : 'ETIQUETA DE PREÇO',
        labelPos:
          typeof item.labelPos === 'string' && item.labelPos
            ? item.labelPos
            : 'Canto superior direito',
        filmInstruction:
          typeof item.filmInstruction === 'string' && item.filmInstruction
            ? item.filmInstruction
            : preset.filmInstruction,
        tareDetail:
          typeof item.tareDetail === 'string' && item.tareDetail
            ? item.tareDetail
            : preset.tareDetail,
        preparationNote: typeof item.preparationNote === 'string' ? item.preparationNote : '',
      };
    });
}
