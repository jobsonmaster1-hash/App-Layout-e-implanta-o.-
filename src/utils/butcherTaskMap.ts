import { BoardData, BoardKey, OSMeta, OSTask } from '../types';
import { formatSlotAddress } from './bifeiraGovernance';
import { analyzeBoardPlacements } from './boardSummarySync';
import { isAtmCellMatch, PranchaBAlignmentReport } from './osAlignment';
import { isCellOccupied, isPendingBoardCode } from './summaryMetrics';

export type ButcherStageId =
  | 'etapa-1-abertura'
  | 'etapa-2-base-vacuo'
  | 'etapa-3-bifeira'
  | 'etapa-4-especiais-praticos'
  | 'etapa-5-atm-conferencia';

export interface ButcherProcessTask {
  id?: string;
  key: string;
  code: string;
  name: string;
  tray: string;
  fronts: number;
  orientationShort: string;
  orientationLabel: string;
  positions: string[];
  zones: string[];
  meta: string;
  beefDate?: string;
  producedQty?: string;
  resp: string;
  status: OSTask['status'];
  stageId: ButcherStageId;
  manual?: boolean;
  fromOsOnly?: boolean;
  needsCodeAttention: boolean;
}

export interface ButcherProcessStage {
  id: ButcherStageId;
  stepNumber: number;
  timeWindow: string;
  title: string;
  subtitle: string;
  accentColor: string;
  instructions: string[];
  checkpointIds: string[];
  tasks: ButcherProcessTask[];
  totalTasks: number;
  doneTasks: number;
  openTasks: number;
  rupturaTasks: number;
  inProductionTasks: number;
  totalFronts: number;
}

export interface ButcherTaskMap {
  stages: ButcherProcessStage[];
  totalTasks: number;
  doneTasks: number;
  openTasks: number;
  rupturaTasks: number;
  inProductionTasks: number;
  pendingTasks: number;
  completionPct: number;
  pbTotalFronts: number;
  allTasksFronts: number;
  pendingCodeCount: number;
}

export interface ButcherTaskMapOptions {
  cellFilter?: (cell: [string, string, string], ri: number, ci: number) => boolean;
  isAtmOnly?: boolean;
  osSource?: BoardKey | 'atm';
  bovSyncWithPb?: boolean;
}

const STATUS_SEQUENCE: OSTask['status'][] = [
  'Pendente',
  'Em Produção',
  'Abastecido',
  'Conferido',
];

export function nextTaskStatus(current: OSTask['status']): OSTask['status'] {
  if (current === 'Em Aberto') return 'Ruptura';
  if (current === 'Ruptura') return 'Em Produção';
  const idx = STATUS_SEQUENCE.indexOf(current);
  return STATUS_SEQUENCE[(idx + 1) % STATUS_SEQUENCE.length];
}

export function isTaskDone(status: OSTask['status']): boolean {
  return status === 'Abastecido' || status === 'Conferido';
}

export function isTaskOpen(status: OSTask['status']): boolean {
  return status === 'Em Aberto' || status === 'Pendente';
}

function makeKey(code: string, name: string, tray: string): string {
  return `${code.trim()}|${name.trim()}|${tray.trim()}`;
}

export function formatCompactPositions(positions: string[]): string[] {
  if (!positions.length) return [];
  const slotLines = new Map<string, number[]>();
  const other: string[] = [];

  for (const raw of positions) {
    const trimmed = String(raw || '').trim();
    if (!trimmed) continue;
    // Match e.g. "Porta 17 · A — Linha 1 (Topo)" or "Col. 3 — Linha 4 (Base)"
    const m = trimmed.match(/^(.+?)\s*[—–-]\s*Linha\s*(\d+)(?:\s*\([^)]*\))?$/i);
    if (m) {
      const slot = m[1].trim();
      const lineNum = Number(m[2]);
      const list = slotLines.get(slot);
      if (list) {
        if (!list.includes(lineNum)) list.push(lineNum);
      } else {
        slotLines.set(slot, [lineNum]);
      }
    } else if (!other.includes(trimmed)) {
      other.push(trimmed);
    }
  }

  const formatLineRanges = (nums: number[]): string => {
    const sorted = [...nums].sort((a, b) => a - b);
    const ranges: string[] = [];
    let start = sorted[0];
    let end = sorted[0];
    for (let i = 1; i < sorted.length; i += 1) {
      if (sorted[i] === end + 1) {
        end = sorted[i];
      } else {
        ranges.push(start === end ? `L${start}` : `L${start}–L${end}`);
        start = sorted[i];
        end = sorted[i];
      }
    }
    ranges.push(start === end ? `L${start}` : `L${start}–L${end}`);
    return ranges.join(', ');
  };

  // Group single-line horizontal runs across consecutive slots on the same shelf (e.g. VÁC Base cuts)
  const singleLineByDoor = new Map<string, Map<string, string[]>>();
  const multiLineOut: string[] = [];
  const ungroupedSingle: string[] = [];

  slotLines.forEach((nums, slot) => {
    const rangeStr = formatLineRanges(nums);
    if (nums.length === 1) {
      const doorMatch = slot.match(/^Porta\s*(\d+)\s*·\s*([A-Z])$/i);
      if (doorMatch) {
        const lineKey = rangeStr;
        const doorKey = `P${doorMatch[1]}`;
        const letter = doorMatch[2].toUpperCase();
        if (!singleLineByDoor.has(lineKey)) {
          singleLineByDoor.set(lineKey, new Map());
        }
        const doorMap = singleLineByDoor.get(lineKey)!;
        const letters = doorMap.get(doorKey);
        if (letters) {
          if (!letters.includes(letter)) letters.push(letter);
        } else {
          doorMap.set(doorKey, [letter]);
        }
        return;
      }
      ungroupedSingle.push(`${slot}: ${rangeStr}`);
      return;
    }
    multiLineOut.push(`${slot}: ${rangeStr}`);
  });

  const formatLetterSpan = (letters: string[]): string => {
    if (letters.length <= 1) return letters.join('');
    const sorted = [...letters].sort();
    let isContiguous = true;
    for (let i = 1; i < sorted.length; i += 1) {
      if (sorted[i].charCodeAt(0) !== sorted[i - 1].charCodeAt(0) + 1) {
        isContiguous = false;
        break;
      }
    }
    return isContiguous ? `${sorted[0]}–${sorted[sorted.length - 1]}` : sorted.join(',');
  };

  const singleLineOut: string[] = [];
  singleLineByDoor.forEach((doorMap, lineKey) => {
    const totalSlots = Array.from(doorMap.values()).reduce((sum, arr) => sum + arr.length, 0);
    if (totalSlots === 1) {
      doorMap.forEach((letters, doorKey) => {
        const doorNum = doorKey.replace(/^P/, '');
        singleLineOut.push(`Porta ${doorNum} · ${letters[0]}: ${lineKey}`);
      });
      return;
    }
    const doorParts: string[] = [];
    doorMap.forEach((letters, doorKey) => {
      doorParts.push(`${doorKey}(${formatLetterSpan(letters)})`);
    });
    // Emit up to 2 door groups per compact line so printed cells stay readable
    if (doorParts.length <= 2) {
      singleLineOut.push(`${doorParts.join(' · ')} • ${lineKey}`);
    } else {
      singleLineOut.push(`${doorParts.slice(0, 2).join(' · ')}`);
      singleLineOut.push(`${doorParts.slice(2).join(' · ')} • ${lineKey}`);
    }
  });

  return [...multiLineOut, ...singleLineOut, ...ungroupedSingle, ...other];
}

export function classifyTrayToStage(tray: string, manual?: boolean): ButcherStageId {
  if (manual) return 'etapa-1-abertura';
  const t = tray.trim().toUpperCase();
  if (t === 'VÁC' || t === 'KIT' || t === 'PCT') return 'etapa-2-base-vacuo';
  if (t === 'B-3') return 'etapa-3-bifeira';
  if (t === 'B-4' || t === 'B-2') return 'etapa-4-especiais-praticos';
  if (t === 'ATM') return 'etapa-5-atm-conferencia';
  return 'etapa-3-bifeira';
}

function formatHumanColLabel(raw: string | undefined, fallbackIdx: number): string {
  const s = (raw || '').trim();
  if (!s) return `Col. ${fallbackIdx}`;
  const legacyParen = s.match(/^F(\d+)\s*\(P(\d+)\)$/i);
  if (legacyParen) return `Col. ${legacyParen[1]} (Porta ${legacyParen[2]})`;
  const legacyF = s.match(/^F(\d+)$/i);
  if (legacyF) return `Col. ${legacyF[1]}`;
  const legacySlot = s.match(/^P(\d+)\s*[-–·]\s*([A-Z])$/i);
  if (legacySlot) return `Porta ${legacySlot[1]} · ${legacySlot[2].toUpperCase()}`;
  return s;
}

function formatHumanRowLabel(raw: string | undefined, fallbackIdx: number): string {
  const s = (raw || '').trim();
  if (!s) return `Linha ${fallbackIdx}`;
  const legacyPrat = s.match(/^PRAT\.\s*(\d+)$/i);
  if (legacyPrat) return `Linha ${legacyPrat[1]}`;
  return s;
}

function getBoardSpanText(board: BoardData): {
  colSpan: string;
  baseName: string;
  topName: string;
} {
  const firstCol = formatHumanColLabel(board.cols[0]?.s, 1);
  const lastCol = formatHumanColLabel(board.cols[board.cols.length - 1]?.s, board.cols.length);
  const colSpan = `${firstCol} a ${lastCol} (${board.cols.length} colunas)`;
  const baseIdx = board.rows.findIndex((r) => r.b || /^BASE/i.test(r.n));
  const resolvedBaseIdx = baseIdx >= 0 ? baseIdx : board.rows.length - 1;
  const baseRow = board.rows[resolvedBaseIdx];
  const topRow = board.rows[0];
  return {
    colSpan,
    baseName: baseRow
      ? `${formatHumanRowLabel(baseRow.n, resolvedBaseIdx + 1)} (${baseRow.s})`
      : 'Base',
    topName: topRow ? `${formatHumanRowLabel(topRow.n, 1)} (${topRow.s})` : 'Linha 1 (Topo)',
  };
}

function buildStageTemplates(
  board: BoardData,
  isAtmOnly?: boolean
): Array<
  Omit<
    ButcherProcessStage,
    | 'tasks'
    | 'totalTasks'
    | 'doneTasks'
    | 'openTasks'
    | 'rupturaTasks'
    | 'inProductionTasks'
    | 'totalFronts'
  >
> {
  const { colSpan, baseName, topName } = getBoardSpanText(board);
  return [
    {
      id: 'etapa-1-abertura',
      stepNumber: 1,
      timeWindow: '06:00 – 07:00',
      title: 'Abertura Operacional, Auditoria de Ruptura e Alinhamento de Liderança',
      subtitle: `${board.title} • ${colSpan}${isAtmOnly ? ' • Foco ATM & Moída' : ''} • G1/G2 · Ger. Perecíveis · Encarregado · Profissional do Dia`,
      accentColor: '#0e223d',
      instructions: [
        'Inspecionar cadeia de frio do expositor (0 °C a 4 °C), higienização de serra/moedor/bancada e auditoria de validade (PEPS).',
        'Percorrer integralmente a bifeira frente a frente, assinalando em aberto os itens em RUPTURA (zerado ou estoque crítico) e a fila de PRODUÇÃO DO DIA.',
        'Consolidar prioridades e cotas de produção (Kg/Bandejas) entre Gerente da Loja (G1/G2), Gerente de Perecíveis, Encarregado e Profissional Responsável.',
        'Validar eventuais códigos pendentes (* / CRIAR*) e demandas extraordinárias antes de iniciar a desossa e o fatiamento.',
      ],
      checkpointIds: ['align_g1', 'align_pereciveis', 'align_encarregado', 'peps'],
    },
    {
      id: 'etapa-2-base-vacuo',
      stepNumber: 2,
      timeWindow: '07:00 – 08:15',
      title: 'Base da Bifeira: Recomposição de Peças a Vácuo (VÁC), Pacotes (PCT) e Kits',
      subtitle: `${baseName} e ${topName} • Padronização de base, integridade de selagem e precificação visível`,
      accentColor: '#92400e',
      instructions: [
        'Identificar ausências de abastecimento na base (VÁC/PCT/KIT) e reportar imediatamente à Gerência de Perecíveis e G1/G2 qualquer item sem saldo em câmara fria.',
        `Reabastecer ${baseName} e módulos programados observando rigorosamente a sequência de colunas ${colSpan}.`,
        'Assegurar integridade de vácuo, rotulagem legível e precificação frontal em 100% das peças expostas.',
      ],
      checkpointIds: ['preco'],
    },
    {
      id: 'etapa-3-bifeira',
      stepNumber: 3,
      timeWindow: '08:15 – 09:45',
      title: 'Produção Principal — Bifeira Diária & Panela (Bandeja Azul B-3)',
      subtitle: `Bandejas B-3 • ${colSpan} • Atendimento prioritário de rupturas e giro diário`,
      accentColor: '#1e3a8a',
      instructions: [
        'Priorizar obrigatoriamente os cortes assinalados em RUPTURA; em sequência, executar a cota diária homologada com o Encarregado.',
        'Aplicar toalete padrão Extra Limpo, padronizar espessura das fatias e acondicionar aparas refrigeradas para processamento de moída.',
        'Registrar quantidade real produzida (Kg/Bdj) no campo de meta e atualizar o status conforme reposição efetiva no expositor.',
      ],
      checkpointIds: ['toalete', 'aparas'],
    },
    {
      id: 'etapa-4-especiais-praticos',
      stepNumber: 4,
      timeWindow: '09:45 – 11:15',
      title: 'Produção Complementar — Especiais (B-4) & Praticidade / Moídas (B-2)',
      subtitle: `Bandejas B-4 e Vermelhas B-2 • ${colSpan} • Anatômicos, Sanfonados, Strogonoff e Moídas`,
      accentColor: '#991b1b',
      instructions: [
        'Executar cortes especiais (B-4) e linha de praticidade (B-2) em lotes proporcionais ao giro para preservar frescor e apresentação.',
        'Processar moídas com aparas selecionadas e resfriadas, preservando coloração, granulometria, peso líquido e tara padrão.',
        'Formalizar no documento qualquer indisponibilidade de matéria-prima para ciência imediata do Encarregado e Gerente de Perecíveis.',
      ],
      checkpointIds: ['toalete', 'aparas'],
    },
    {
      id: 'etapa-5-atm-conferencia',
      stepNumber: 5,
      timeWindow: '11:15 – 12:30',
      title: 'Linha ATM Extra Limpo, Moída ATM & Auditoria de Entrega do Turno',
      subtitle: `Bandejas Pretas ATM (${colSpan}) • Conferência final de exposição, PEPS e assinaturas`,
      accentColor: '#111827',
      instructions: [
        'Abastecer e alinhar bandejas pretas ATM (Extra Limpo e Reserva) nas colunas e níveis definidos para esta unidade.',
        'Realizar inspeção visual completa da bifeira confirmando eliminação de furos e atendimento às rupturas registradas.',
        'Colher rubrica do Profissional Responsável do Dia e vistos de supervisão do Encarregado, Gerente de Perecíveis e G1/G2 no rodapé.',
      ],
      checkpointIds: ['rastreabilidade', 'preco', 'peps'],
    },
  ];
}

export function buildButcherTaskMap(
  pbBoard: BoardData,
  osTasks: OSTask[],
  osMeta: OSMeta,
  alignment?: PranchaBAlignmentReport,
  options?: ButcherTaskMapOptions
): ButcherTaskMap {
  const osTaskMap = new Map<string, OSTask>();
  osTasks.forEach((t) => {
    if (!t.manual) {
      osTaskMap.set(makeKey(t.code, t.name, t.tray), t);
    }
  });

  const placementAnalysis = analyzeBoardPlacements(pbBoard);
  const orientationByKey = new Map(
    placementAnalysis.cuts.map((c) => [
      c.key,
      { short: c.orientationShort, label: c.orientationLabel },
    ])
  );

  const cellFilter =
    options?.cellFilter ||
    (options?.isAtmOnly
      ? ([name, code, tray]: [string, string, string], ri: number, ci: number) =>
          isAtmCellMatch(pbBoard, name, code, tray, ri, ci)
      : undefined);

  const itemMap = new Map<string, ButcherProcessTask>();

  pbBoard.cells.forEach((row, ri) => {
    row.forEach((rawCell, ci) => {
      const [rawName, rawCode, rawTray] = rawCell;
      if (!isCellOccupied([rawName, rawCode, rawTray])) return;
      const name = String(rawName || '').trim();
      const code = String(rawCode || '').trim() || '---';
      const tray = String(rawTray || '').trim() || 'B-3';
      if (cellFilter && !cellFilter([name, code, tray], ri, ci)) return;
      const colDef = pbBoard.cols[ci];
      const posLabel = formatSlotAddress(pbBoard, ri, ci).fullAddress;
      const zoneLabel = `${colDef?.s || `Col. ${ci + 1}`} ${colDef?.l || ''}`.trim();
      const key = makeKey(code, name, tray);
      const existing = itemMap.get(key);
      if (!existing) {
        const linkedOs = osTaskMap.get(key);
        const ori = orientationByKey.get(key);
        itemMap.set(key, {
          ...(linkedOs?.id ? { id: linkedOs.id } : {}),
          key,
          code,
          name,
          tray,
          fronts: 1,
          orientationShort: ori?.short || '1 frt',
          orientationLabel: ori?.label || '1 frente',
          positions: [posLabel],
          zones: [zoneLabel],
          meta: linkedOs?.meta || '',
          beefDate: linkedOs?.beefDate || '',
          producedQty: linkedOs?.producedQty || '',
          resp: linkedOs?.resp || osMeta.acougueiro || '',
          status: linkedOs?.status || 'Em Aberto',
          stageId: classifyTrayToStage(tray, false),
          manual: false,
          needsCodeAttention: isPendingBoardCode(code),
        });
      } else {
        existing.fronts += 1;
        existing.positions.push(posLabel);
        if (!existing.zones.includes(zoneLabel)) {
          existing.zones.push(zoneLabel);
        }
      }
    });
  });

  // Also include manual OS tasks in Stage 1 so nothing in OS is hidden from the butcher
  const matchedOsKeys = new Set<string>(itemMap.keys());
  osTasks
    .filter((t) => t.manual)
    .forEach((t, idx) => {
      const key = `MANUAL|${t.id || idx}|${makeKey(t.code, t.name, t.tray)}`;
      const fronts = t.fronts || 1;
      itemMap.set(key, {
        ...(t.id ? { id: t.id } : {}),
        key,
        code: t.code,
        name: t.name,
        tray: t.tray,
        fronts,
        orientationShort: fronts === 1 ? '1 frt' : `${fronts} frts`,
        orientationLabel: fronts === 1 ? '1 frente' : `${fronts} frentes`,
        positions: [t.zone || 'Geral (Manual)'],
        zones: [t.zone || 'Geral (Manual)'],
        meta: t.meta || '',
        beefDate: t.beefDate || '',
        producedQty: t.producedQty || '',
        resp: t.resp || osMeta.acougueiro || '',
        status: t.status || 'Em Aberto',
        stageId: 'etapa-1-abertura',
        manual: true,
        needsCodeAttention: isPendingBoardCode(t.code),
      });
    });

  // Also preserve any non-manual OS tasks not currently matched on the board so OS -> Butcher never drops an item
  osTasks
    .filter((t) => !t.manual)
    .forEach((t, idx) => {
      const baseKey = makeKey(t.code || '---', t.name || '', t.tray || 'B-3');
      if (matchedOsKeys.has(baseKey)) return;
      const key = `OS_ONLY|${t.id || idx}|${baseKey}`;
      const fronts = t.fronts || 1;
      const tray = (t.tray || 'B-3').trim();
      itemMap.set(key, {
        ...(t.id ? { id: t.id } : {}),
        key,
        code: (t.code || '---').trim(),
        name: (t.name || '').trim(),
        tray,
        fronts,
        orientationShort: fronts === 1 ? '1 frt' : `${fronts} frts`,
        orientationLabel: fronts === 1 ? '1 frente' : `${fronts} frentes`,
        positions: [t.zone || 'Exclusivo OS'],
        zones: [t.zone || 'Exclusivo OS'],
        meta: t.meta || '',
        beefDate: t.beefDate || '',
        producedQty: t.producedQty || '',
        resp: t.resp || osMeta.acougueiro || '',
        status: t.status || 'Em Aberto',
        stageId: classifyTrayToStage(tray, false),
        manual: false,
        fromOsOnly: true,
        needsCodeAttention: isPendingBoardCode(t.code),
      });
    });

  const allItems = Array.from(itemMap.values());
  const stageTemplates = buildStageTemplates(pbBoard, options?.isAtmOnly);

  const stages: ButcherProcessStage[] = stageTemplates.map((tpl) => {
    const tasks = allItems.filter((item) => item.stageId === tpl.id);
    const doneTasks = tasks.filter((t) => isTaskDone(t.status)).length;
    const openTasks = tasks.filter((t) => isTaskOpen(t.status)).length;
    const rupturaTasks = tasks.filter((t) => t.status === 'Ruptura').length;
    const inProductionTasks = tasks.filter((t) => t.status === 'Em Produção').length;
    const totalFronts = tasks.reduce((sum, t) => sum + t.fronts, 0);
    return {
      ...tpl,
      tasks,
      totalTasks: tasks.length,
      doneTasks,
      openTasks,
      rupturaTasks,
      inProductionTasks,
      totalFronts,
    };
  });

  const totalTasks = allItems.length;
  const doneTasks = allItems.filter((t) => isTaskDone(t.status)).length;
  const openTasks = allItems.filter((t) => isTaskOpen(t.status)).length;
  const rupturaTasks = allItems.filter((t) => t.status === 'Ruptura').length;
  const inProductionTasks = allItems.filter((t) => t.status === 'Em Produção').length;
  const pendingTasks = allItems.filter((t) => t.status === 'Pendente').length;
  const completionPct = totalTasks > 0 ? Math.round((doneTasks / totalTasks) * 100) : 0;
  const filteredBoardFronts = allItems
    .filter((t) => !t.manual)
    .reduce((sum, t) => sum + t.fronts, 0);
  const pbTotalFronts =
    options?.isAtmOnly || options?.cellFilter
      ? filteredBoardFronts
      : alignment?.pbTotalFronts ?? filteredBoardFronts;
  const allTasksFronts = allItems.reduce((sum, t) => sum + (Number(t.fronts) || 0), 0);
  const pendingCodeCount = allItems.filter((t) => t.needsCodeAttention).length;

  return {
    stages,
    totalTasks,
    doneTasks,
    openTasks,
    rupturaTasks,
    inProductionTasks,
    pendingTasks,
    completionPct,
    pbTotalFronts,
    allTasksFronts,
    pendingCodeCount,
  };
}

