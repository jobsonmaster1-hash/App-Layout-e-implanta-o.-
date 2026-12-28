import { BoardData, BoardKey, OSMeta, OSTask, StoreState } from '../types';
import { analyzeBoardPlacements } from './boardSummarySync';

export const OS_CHECKLIST_ITEMS: ReadonlyArray<{ id: string; label: string; category: 'alignment' | 'quality' }> = [
  { id: 'align_g1', label: 'Ciência e Validação — Gerência da Loja (G1 / G2)', category: 'alignment' },
  { id: 'align_pereciveis', label: 'Ciência e Validação — Gerente de Perecíveis', category: 'alignment' },
  { id: 'align_encarregado', label: 'Ciência e Validação — Encarregado do Açougue', category: 'alignment' },
  { id: 'toalete', label: 'Toalete Extra Limpo Padronizado', category: 'quality' },
  { id: 'aparas', label: 'Aproveitamento Técnico de Aparas (Moída)', category: 'quality' },
  { id: 'preco', label: 'Precificação Integral (100% Etiquetado)', category: 'quality' },
  { id: 'peps', label: 'Controle de Validade PEPS Validado', category: 'quality' },
  { id: 'rastreabilidade', label: 'Rastreabilidade e Lote Sanitário Conferidos', category: 'quality' },
];

export interface OSManualSignTopic {
  id: string;
  checkId: string;
  topic: string;
  guidance: string;
  approvers: string;
}

export const OS_MANUAL_SIGN_TOPICS: ReadonlyArray<OSManualSignTopic> = [
  {
    id: 'topic_mapa_bifeira',
    checkId: 'align_encarregado',
    topic: '1. Conformidade de Planograma e Ocupação da Bifeira (Zero Furos)',
    guidance: 'Auditar fisicamente cada frente e prateleira em comparação ao mapa oficial desta unidade, sem ausências injustificadas.',
    approvers: 'Encarregado do Açougue + Ger. de Perecíveis',
  },
  {
    id: 'topic_ruptura_estoque',
    checkId: 'align_pereciveis',
    topic: '2. Levantamento de Rupturas, Estoque em Câmara e Cota de Produção (Kg/Bdj)',
    guidance: 'Sinalizar cortes em ruptura, confirmar disponibilidade de matéria-prima em câmara fria e estipular cota nominal do turno.',
    approvers: 'Gerente de Perecíveis + Gerência (G1 / G2)',
  },
  {
    id: 'topic_toalete_peps',
    checkId: 'toalete',
    topic: '3. Padrão de Toalete, Aproveitamento de Aparas, PEPS e Rastreabilidade',
    guidance: 'Verificar cadeia de frio (0 °C a 4 °C), acabamento de corte, destinação controlada de aparas, validade PEPS e rastreabilidade.',
    approvers: 'Encarregado do Açougue + Profissional do Dia',
  },
  {
    id: 'topic_preco_aprovacao',
    checkId: 'align_g1',
    topic: '4. Precificação Integral, Sinalização de Canaletas e Liberação Gerencial',
    guidance: 'Confirmar 100% dos preços e etiquetas alinhados às frentes da bifeira e homologar a execução do turno junto à Gerência da Loja.',
    approvers: 'Gerente da Loja (G1 / G2)',
  },
];

export interface SupervisionRoleSpec {
  id: 'gerencia' | 'pereciveis' | 'encarregado' | 'acougueiro' | 'tecnicos';
  roleTitle: string;
  badge: string;
  scopeSummary: string;
  fieldInspectionFocus: string;
  manualCheckPrompt: string;
}

export const SUPERVISION_ROLE_GUIDE: ReadonlyArray<SupervisionRoleSpec> = [
  {
    id: 'gerencia',
    roleTitle: 'Gerente da Loja (G1 / G2)',
    badge: 'Governança & Homologação',
    scopeSummary: 'Homologar o projeto implantado na unidade, priorizar o tratamento de rupturas críticas e assegurar o cumprimento integral da operação.',
    fieldInspectionFocus: 'Inspecionar visualmente a bifeira contra o mapa, conferir ausência de furos sem justificativa e validar precificação 100%.',
    manualCheckPrompt: '☐ Leitura realizada   ☐ Rupturas críticas tratadas   ☐ Homologado (Visto)',
  },
  {
    id: 'pereciveis',
    roleTitle: 'Gerente de Perecíveis',
    badge: 'Mix, Câmara & Quebra',
    scopeSummary: 'Garantir equilíbrio do sortimento por bandeja (B-2, B-3, B-4, ATM, VÁC), controlar rendimento/quebra e aprovar cotas de produção.',
    fieldInspectionFocus: 'Confrontar rupturas apontadas com o saldo de câmara fria, validar metas de Kg/Bdj por turno e auditar controle PEPS.',
    manualCheckPrompt: '☐ Mix & câmara conferidos   ☐ Cota aprovada   ☐ Quebra auditada (Visto)',
  },
  {
    id: 'encarregado',
    roleTitle: 'Encarregado do Açougue',
    badge: 'Supervisão Direta de Setor',
    scopeSummary: 'Distribuir a escala operacional, acompanhar a execução técnica corte a corte e auditar a entrega do balcão antes da liberação.',
    fieldInspectionFocus: 'Validar orientação Vertical/Horizontal (V/H), espessura de fatias, padronização de toalete e baixa real das rupturas no papel.',
    manualCheckPrompt: '☐ Balcão auditado   ☐ Equipe orientada   ☐ Entrega liberada (Visto)',
  },
  {
    id: 'acougueiro',
    roleTitle: 'Profissional da Operação do Dia (Açougueiro)',
    badge: 'Execução & Registro em Campo',
    scopeSummary: 'Executar desossa, fatiamento, pesagem, embalagem correta e reposição fiel à posição da bifeira, registrando ocorrências e metas cumpridas.',
    fieldInspectionFocus: 'Marcar manualmente no ato da leitura: itens em Ruptura, em Produção, Concluídos e quantidade real produzida (Kg/Bdj).',
    manualCheckPrompt: '☐ Roteiro lido   ☐ Qtd. produzida anotada   ☐ Turno assinado (Visto)',
  },
  {
    id: 'tecnicos',
    roleTitle: 'Técnicos Implantadores (Jobson Alves · Kadu Oliveira)',
    badge: 'Arquitetura & Auditoria Técnica',
    scopeSummary: 'Implantar planograma oficial, espelhar medidas e capacidades da unidade, alinhar códigos/etiquetas e instruir liderança e equipe.',
    fieldInspectionFocus: 'Entregar o Espelho Técnico impresso, conduzir leitura assistida com G1/G2, Perecíveis e Encarregado e colher aceites.',
    manualCheckPrompt: '☐ Layout implantado   ☐ Equipe instruída   ☐ Aceite colhido (Visto)',
  },
];

export interface LeadershipAlignmentStatus {
  g1Ready: boolean;
  pereciveisReady: boolean;
  encarregadoReady: boolean;
  acougueReady: boolean;
  alignedCheckCount: number;
  allNamesFilled: boolean;
  allChecksSigned: boolean;
}

export interface PranchaBAlignmentReport {
  osSource: BoardKey | 'atm';
  sourceMatchesPb: boolean;
  itemsMatch: boolean;
  pbUniqueItems: number;
  pbTotalFronts: number;
  osMatchingItems: number;
  missingInOs: string[];
  extraInOs: string[];
  mismatchedFronts: Array<{ name: string; pbFronts: number; osFronts: number }>;
  leadership: LeadershipAlignmentStatus;
  fullyAligned: boolean;
}

function taskKey(code: string, name: string, tray: string): string {
  return `${code.trim()}|${name.trim()}|${tray.trim()}`;
}

export function resolveActiveBoardKeyForOsSource(
  osSource: BoardKey | 'atm' | undefined,
  bovSyncWithPb = true
): BoardKey {
  if (!osSource || osSource === 'atm') return 'pb';
  if (osSource === 'bov' && bovSyncWithPb) return 'pb';
  return osSource;
}

export function getOsSourceLabel(
  osSource: BoardKey | 'atm' | undefined,
  bovSyncWithPb = true
): string {
  switch (osSource) {
    case 'pa':
      return 'Prancha A';
    case 'bov':
      return bovSyncWithPb ? 'Prancha B (Bifeira)' : 'Bifeira Padrão';
    case 'sui':
      return 'Suínos';
    case 'ave':
      return 'Aves';
    case 'atm':
      return 'Foco ATM & Moída';
    case 'pb':
    default:
      return 'Prancha B (Bifeira)';
  }
}

export function updateTaskInOsList(
  tasks: OSTask[],
  target: {
    id?: string;
    code: string;
    name: string;
    tray: string;
    manual?: boolean;
  },
  patch: Partial<Pick<OSTask, 'status' | 'meta' | 'resp' | 'zone' | 'beefDate' | 'producedQty'>>
): OSTask[] {
  const targetId = target.id?.trim();
  const targetCode = target.code.trim();
  const targetName = target.name.trim();
  const targetTray = target.tray.trim();

  if (targetId && tasks.some((t) => t.id === targetId)) {
    return tasks.map((t) => (t.id === targetId ? { ...t, ...patch } : t));
  }

  return tasks.map((t) => {
    const manualMatch =
      target.manual === undefined ? true : Boolean(t.manual) === Boolean(target.manual);
    if (
      manualMatch &&
      t.code.trim() === targetCode &&
      t.name.trim() === targetName &&
      t.tray.trim() === targetTray
    ) {
      return { ...t, ...patch };
    }
    return t;
  });
}

export function isAtmCellMatch(
  board: BoardData,
  name: string,
  _code: string,
  tray: string,
  _ri: number,
  ci: number
): boolean {
  return (
    (tray || '').trim().toUpperCase() === 'ATM' ||
    /MO[IÍ]D|E\.L\./i.test(name || '') ||
    (board.cols.length >= 16 && ci >= board.cols.length - 5)
  );
}

export function buildGeneratedOSTasks(
  storeState: StoreState,
  mode: BoardKey | 'atm',
  preserveManual = true,
  defaultStatus: OSTask['status'] = 'Em Aberto'
): OSTask[] {
  const existingTasks = storeState.osTasks || [];
  const prevMap = new Map(
    existingTasks
      .filter((t) => !t.manual)
      .map((t) => [taskKey(t.code, t.name, t.tray), t])
  );

  const targetBoard =
    mode === 'atm'
      ? storeState.boards.pb
      : storeState.boards[mode] || storeState.boards.pb;

  const analysis =
    mode === 'atm'
      ? analyzeBoardPlacements(targetBoard, (n, c, t, ri, ci) =>
          isAtmCellMatch(targetBoard, n, c, t, ri, ci)
        )
      : analyzeBoardPlacements(targetBoard);

  const generated: OSTask[] = analysis.cuts.map((cut) => {
    const old = prevMap.get(taskKey(cut.code, cut.name, cut.tray));
    const zoneDesc =
      cut.fronts > 1 ? `${cut.zoneLabel} (${cut.orientationShort})` : cut.zoneLabel;
    return {
      ...(old?.id ? { id: old.id } : {}),
      zone: zoneDesc,
      code: cut.code,
      name: cut.name,
      tray: cut.tray,
      fronts: cut.fronts,
      meta: old ? old.meta : '',
      ...(old?.beefDate ? { beefDate: old.beefDate } : {}),
      ...(old?.producedQty ? { producedQty: old.producedQty } : {}),
      resp: old ? old.resp : storeState.osMeta.acougueiro || '',
      status: old ? old.status : defaultStatus,
    };
  });

  if (!preserveManual) {
    return generated;
  }

  const manualTasks = existingTasks.filter((t) => t.manual);
  return [...manualTasks, ...generated];
}

export function evaluatePranchaBAlignment(
  pbBoard: BoardData,
  osTasks: OSTask[],
  osMeta: OSMeta,
  osSource: BoardKey | 'atm' = 'pb',
  osChecks: Record<string, boolean> = {},
  bovSyncWithPb = true
): PranchaBAlignmentReport {
  const analysis = analyzeBoardPlacements(pbBoard);
  const pbCounts = new Map<string, { name: string; fronts: number }>();
  const pbTotalFronts = analysis.totalOccupiedFronts;

  analysis.cuts.forEach((cut) => {
    pbCounts.set(cut.key, { name: cut.name, fronts: cut.fronts });
  });

  const osCounts = new Map<string, { name: string; fronts: number }>();
  osTasks.forEach((task) => {
    if (task.manual) return;
    const normCode = (task.code || '---').trim();
    const normName = (task.name || '').trim();
    const normTray = (task.tray || 'B-3').trim();
    const k = taskKey(normCode, normName, normTray);
    const existing = osCounts.get(k);
    if (existing) {
      existing.fronts += task.fronts;
    } else {
      osCounts.set(k, { name: normName, fronts: task.fronts });
    }
  });

  const missingInOs: string[] = [];
  const mismatchedFronts: Array<{ name: string; pbFronts: number; osFronts: number }> = [];
  let osMatchingItems = 0;

  pbCounts.forEach((pbItem, k) => {
    const osItem = osCounts.get(k);
    if (!osItem) {
      missingInOs.push(pbItem.name);
    } else if (osItem.fronts !== pbItem.fronts) {
      mismatchedFronts.push({
        name: pbItem.name,
        pbFronts: pbItem.fronts,
        osFronts: osItem.fronts,
      });
    } else {
      osMatchingItems += 1;
    }
  });

  const extraInOs: string[] = [];
  osCounts.forEach((osItem, k) => {
    if (!pbCounts.has(k)) {
      extraInOs.push(osItem.name);
    }
  });

  const sourceMatchesPb = osSource === 'pb' || (osSource === 'bov' && bovSyncWithPb);
  const itemsMatch =
    sourceMatchesPb &&
    missingInOs.length === 0 &&
    extraInOs.length === 0 &&
    mismatchedFronts.length === 0;

  const g1Ready = Boolean((osMeta.gerente || '').trim());
  const pereciveisReady = Boolean((osMeta.pereciveis || '').trim());
  const encarregadoReady = Boolean((osMeta.encarregado || '').trim());
  const acougueReady = Boolean((osMeta.acougueiro || '').trim());

  const alignmentCheckIds = ['align_g1', 'align_pereciveis', 'align_encarregado'];
  const alignedCheckCount = alignmentCheckIds.filter((id) => Boolean(osChecks[id])).length;
  const allNamesFilled = g1Ready && pereciveisReady && encarregadoReady && acougueReady;
  const allChecksSigned = alignedCheckCount === alignmentCheckIds.length;

  return {
    osSource,
    sourceMatchesPb,
    itemsMatch,
    pbUniqueItems: pbCounts.size,
    pbTotalFronts,
    osMatchingItems,
    missingInOs,
    extraInOs,
    mismatchedFronts,
    leadership: {
      g1Ready,
      pereciveisReady,
      encarregadoReady,
      acougueReady,
      alignedCheckCount,
      allNamesFilled,
      allChecksSigned,
    },
    fullyAligned: itemsMatch && allNamesFilled && allChecksSigned,
  };
}
