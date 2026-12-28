import { BoardData, OSTask } from '../types';
import {
  DoorGroup,
  extractBoardDoors,
  resolveLineLevelInfo,
  validateSingleCellPlacement,
} from './bifeiraGovernance';
import { getSectorContrastText, normalizeSectorHex } from './sectorColors';
import { isCellOccupied, isPendingBoardCode } from './summaryMetrics';

export type VisualCellStatus =
  | 'EMPTY'
  | 'RUPTURA'
  | 'PROD'
  | 'DONE'
  | 'PENDING'
  | 'OPEN';

export interface BifeiraVisualCell {
  rowIndex: number;
  colIndex: number;
  colLabel: string;
  rowName: string;
  slotCode: string;
  slotAddress: string;
  doorLabel: string;
  lineCode: string;
  lineClass: string;
  key: string;
  occupied: boolean;
  filteredOut?: boolean;
  name: string;
  shortName: string;
  code: string;
  tray: string;
  status: VisualCellStatus;
  rawStatus?: OSTask['status'];
  needsCodeAttention: boolean;
  hasRuleConflict: boolean;
  conflictTitle?: string;
}

export interface BifeiraVisualGap {
  colLabel: string;
  rowName: string;
  slotAddress: string;
  colIndex: number;
  rowIndex: number;
}

export interface BifeiraVisualMapModel {
  boardTitle: string;
  doors: DoorGroup[];
  colHeaders: Array<{
    colIndex: number;
    label: string;
    subLabel: string;
    slotCode: string;
    color: string;
    textColor: '#0f172a' | '#ffffff';
    hasGap: boolean;
  }>;
  rows: Array<{
    rowIndex: number;
    rowName: string;
    shelfHint: string;
    lineCode: string;
    lineClass: string;
    lineLabel: string;
    isBase: boolean;
    cells: BifeiraVisualCell[];
  }>;
  emptyGaps: BifeiraVisualGap[];
  totalSlots: number;
  occupiedSlots: number;
  gapCount: number;
  rupturaCount: number;
  inProdCount: number;
  doneCount: number;
  openCount: number;
  pendingCodeCount: number;
  ruleConflictCount: number;
  hasGapsOrFailures: boolean;
}

export interface StageFocusAdvice {
  rupturaFocus: string;
  quantidadeFocus: string;
}

function taskKey(code: string, name: string, tray: string): string {
  return `${code.trim()}|${name.trim()}|${tray.trim()}`;
}

export function shortenCutName(name: string, maxLen = 18): string {
  const clean = (name || '').trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, Math.max(1, maxLen - 1)).trimEnd()}…`;
}

function mapStatusToVisual(status?: OSTask['status']): VisualCellStatus {
  if (status === 'Ruptura') return 'RUPTURA';
  if (status === 'Em Produção') return 'PROD';
  if (status === 'Abastecido' || status === 'Conferido') return 'DONE';
  if (status === 'Pendente') return 'PENDING';
  return 'OPEN';
}

export function buildBifeiraVisualMap(
  board: BoardData,
  osTasks: OSTask[],
  options?: {
    cellFilter?: (cell: [string, string, string], ri: number, ci: number) => boolean;
  }
): BifeiraVisualMapModel {
  const osTaskByKey = new Map<string, OSTask>();
  osTasks.forEach((t) => {
    if (!t.manual) {
      osTaskByKey.set(taskKey(t.code || '---', t.name || '', t.tray || 'B-3'), t);
    }
  });

  const { doors, colSlots } = extractBoardDoors(board);
  const emptyGaps: BifeiraVisualGap[] = [];
  const colHasGap = new Array<boolean>(board.cols.length).fill(false);

  let totalSlots = 0;
  let occupiedSlots = 0;
  let rupturaCount = 0;
  let inProdCount = 0;
  let doneCount = 0;
  let openCount = 0;
  let pendingCodeCount = 0;
  let ruleConflictCount = 0;

  const rows = board.rows.map((rowDef, ri) => {
    const lineInfo = resolveLineLevelInfo(rowDef, ri, board.rows.length);
    const rowCells = board.cells[ri] || [];
    const cells: BifeiraVisualCell[] = board.cols.map((colDef, ci) => {
      const colLabel = colDef?.s || `Col. ${ci + 1}`;
      const slotMeta = colSlots[ci] || {
        colIndex: ci,
        doorNumber: Math.floor(ci / 2) + 1,
        doorLabel: `Porta ${Math.floor(ci / 2) + 1}`,
        posLetter: ci % 2 === 0 ? 'A' : 'B',
        slotCode: `Porta ${Math.floor(ci / 2) + 1} · ${ci % 2 === 0 ? 'A' : 'B'}`,
      };
      const slotAddress = `${slotMeta.slotCode} — ${lineInfo.lineLabel}`;
      const rawCell = rowCells[ci] || ['', '', ''];
      const rawName = String(rawCell[0] || '').trim();
      const rawCode = String(rawCell[1] || '').trim() || '---';
      const rawTray = String(rawCell[2] || '').trim() || 'B-3';
      const occupied = isCellOccupied([rawName, rawCode, rawTray]);

      totalSlots += 1;

      if (!occupied) {
        colHasGap[ci] = true;
        emptyGaps.push({
          colLabel,
          rowName: rowDef.n,
          slotAddress,
          colIndex: ci,
          rowIndex: ri,
        });
        return {
          rowIndex: ri,
          colIndex: ci,
          colLabel,
          rowName: rowDef.n,
          slotCode: slotMeta.slotCode,
          slotAddress,
          doorLabel: slotMeta.doorLabel,
          lineCode: lineInfo.lineCode,
          lineClass: lineInfo.lineClass,
          key: `EMPTY|${ri}|${ci}`,
          occupied: false,
          name: 'FURO / VAZIO',
          shortName: 'FURO',
          code: '---',
          tray: '',
          status: 'EMPTY',
          needsCodeAttention: false,
          hasRuleConflict: false,
        };
      }

      occupiedSlots += 1;
      const filteredOut = options?.cellFilter
        ? !options.cellFilter([rawName, rawCode, rawTray], ri, ci)
        : false;
      const key = taskKey(rawCode, rawName, rawTray);
      const linkedTask = osTaskByKey.get(key);
      const visualStatus = mapStatusToVisual(linkedTask?.status);
      const needsCodeAttention = isPendingBoardCode(rawCode);
      const cellRuleIssues = validateSingleCellPlacement(
        board,
        ri,
        ci,
        [rawName, rawCode, rawTray]
      ).filter((cf) => cf.type === 'VAC_OUTSIDE_BASE' || cf.type === 'NON_VAC_IN_BASE');
      const hasRuleConflict = cellRuleIssues.length > 0;

      if (!filteredOut) {
        if (visualStatus === 'RUPTURA') rupturaCount += 1;
        else if (visualStatus === 'PROD') inProdCount += 1;
        else if (visualStatus === 'DONE') doneCount += 1;
        else openCount += 1;

        if (needsCodeAttention) pendingCodeCount += 1;
        if (hasRuleConflict) ruleConflictCount += 1;
      }

      return {
        rowIndex: ri,
        colIndex: ci,
        colLabel,
        rowName: rowDef.n,
        slotCode: slotMeta.slotCode,
        slotAddress,
        doorLabel: slotMeta.doorLabel,
        lineCode: lineInfo.lineCode,
        lineClass: lineInfo.lineClass,
        key,
        occupied: true,
        filteredOut,
        name: rawName,
        shortName: shortenCutName(rawName),
        code: rawCode,
        tray: rawTray,
        status: visualStatus,
        rawStatus: linkedTask?.status || 'Em Aberto',
        needsCodeAttention,
        hasRuleConflict,
        conflictTitle: cellRuleIssues[0]?.title,
      };
    });

    return {
      rowIndex: ri,
      rowName: rowDef.n,
      shelfHint: rowDef.s,
      lineCode: lineInfo.lineCode,
      lineClass: lineInfo.lineClass,
      lineLabel: lineInfo.lineLabel,
      isBase: lineInfo.isBase,
      cells,
    };
  });

  const colHeaders = board.cols.map((col, ci) => {
    const color = normalizeSectorHex(col?.c);
    return {
      colIndex: ci,
      label: col?.s || `Col. ${ci + 1}`,
      subLabel: col?.l || '',
      slotCode: colSlots[ci]?.slotCode || `Col. ${ci + 1}`,
      color,
      textColor: getSectorContrastText(color),
      hasGap: Boolean(colHasGap[ci]),
    };
  });

  const gapCount = emptyGaps.length;
  const hasGapsOrFailures = gapCount > 0 || rupturaCount > 0 || pendingCodeCount > 0;

  return {
    boardTitle: board.title,
    doors,
    colHeaders,
    rows,
    emptyGaps,
    totalSlots,
    occupiedSlots,
    gapCount,
    rupturaCount,
    inProdCount,
    doneCount,
    openCount,
    pendingCodeCount,
    ruleConflictCount,
    hasGapsOrFailures,
  };
}

export function getTrayEducationalTip(tray: string, orientationLabel?: string): string {
  const norm = (tray || '').trim().toUpperCase();
  const orientNote = orientationLabel ? ` • ${orientationLabel}` : '';
  switch (norm) {
    case 'B-3':
      return `Bandeja Azul B-3 (Diária): fatias uniformes, toalete limpo e reposição imediata contra ruptura${orientNote}.`;
    case 'B-2':
      return `Bandeja Vermelha B-2 (Praticidade): padronizar peso por bandeja e controlar gordura em cubos/moídas${orientNote}.`;
    case 'B-4':
      return `Bandeja B-4 (Especial): dobra/corte anatômico firme, selagem bem esticada e etiqueta visível${orientNote}.`;
    case 'ATM':
      return `Bandeja Preta ATM (Extra Limpo): corte visualmente impecável, zero apara aparente e validade PEPS${orientNote}.`;
    case 'VÁC':
      return `Peça a Vácuo (VÁC): conferir vácuo íntegro sem bolha de ar e garantir etiqueta de preço legível${orientNote}.`;
    case 'PCT':
      return `Pacote (PCT): alinhar frentes, conferir integridade do pacote e validade na frente (PEPS)${orientNote}.`;
    case 'KIT':
      return `Combo / Kit Churrasco: conferir variedade padrão do mix, peso fechado e etiqueta promocional${orientNote}.`;
    default:
      return `Seguir padrão Adonai de toalete, etiqueta legível e posição oficial do balcão${orientNote}.`;
  }
}

export function getStageFocusAdvice(stageId: string): StageFocusAdvice {
  switch (stageId) {
    case 'etapa-1-abertura':
      return {
        rupturaFocus:
          'Passe os olhos frente por frente antes de ligar a serra: marcou Ruptura? Avise logo o Encarregado e G1 para puxar matéria-prima ou ajustar exposição.',
        quantidadeFocus:
          'Confirme quantas frentes cada corte ocupa no balcão e confira com o Encarregado a cota inicial (Kg/Bandejas) para não cortar além nem faltar.',
      };
    case 'etapa-2-base-vacuo':
      return {
        rupturaFocus:
          'Furo na base (VÁC/PCT/KIT) chama atenção do cliente na hora. Se acabou na câmara, sinalize Ruptura e solicite remanejamento.',
        quantidadeFocus:
          'Complete todas as frentes da base mantendo ao menos 2 peças por coluna e etiqueta de preço visível virada para o cliente.',
      };
    case 'etapa-3-bifeira':
      return {
        rupturaFocus:
          'Prioridade 1 do turno: produza primeiro os cortes B-3 marcados como Ruptura ou com menos de 2 bandejas expostas.',
        quantidadeFocus:
          'Respeite o sentido Vertical (2V/3V) e Horizontal (2H) do mapa para preencher todas as frentes sem deixar buracos e anote os Kg produzidos.',
      };
    case 'etapa-4-especiais-praticos':
      return {
        rupturaFocus:
          'Cortes B-4 e praticidade B-2 costumam zerar no pico: acompanhe as frentes vazias e produza em lotes menores e frescos.',
        quantidadeFocus:
          'Aproveite as aparas limpas refrigeradas para bater a meta de moídas (B-2) e medalhões/sanfonados sem desperdício.',
      };
    case 'etapa-5-atm-conferencia':
    default:
      return {
        rupturaFocus:
          'Confira se todas as bandejas pretas ATM e moídas estão completas nas últimas colunas; qualquer falta deve constar como Ruptura justificada.',
        quantidadeFocus:
          'Faça a contagem final de bandejas expostas x mapa, conferindo preço e PEPS antes de passar o bastão ao Encarregado, Perecíveis e G1.',
      };
  }
}
