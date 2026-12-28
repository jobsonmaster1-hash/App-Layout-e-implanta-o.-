import { jsPDF } from 'jspdf';
import PptxGenJS from 'pptxgenjs';
import * as XLSX from 'xlsx';
import {
  BoardData,
  BoardKey,
  CompletedStoreMetrics,
  CompletedStoreRecord,
  StoreInfo,
  StoreState,
} from '../types';
import { buildSyncedSummaryInfo } from './boardSummarySync';
import { computeStoreReadinessMetrics } from './completedStores';
import { formatKgLabel } from './cutSheets';
import { OS_CHECKLIST_ITEMS } from './osAlignment';

function getBoardSheetMeta(
  key: BoardKey,
  board: BoardData | undefined
): { sheetName: string; shortTitle: string; accentHex: string } {
  const cols = board?.cols.length ?? 0;
  if (key === 'pa') {
    return {
      sheetName: 'Prancha A',
      shortTitle: `Prancha A • ${cols} Frentes (Peixes & Nobres)`,
      accentHex: '0E223D',
    };
  }
  if (key === 'pb') {
    return {
      sheetName: 'Prancha B',
      shortTitle: `Prancha B • ${cols} Frentes (Bifeira)`,
      accentHex: 'B50012',
    };
  }
  if (key === 'bov') {
    return {
      sheetName: cols > 0 ? `Bifeira ${cols} Cols` : 'Bifeira',
      shortTitle: `Bifeira Padrão • ${cols} Colunas`,
      accentHex: '991B1B',
    };
  }
  if (key === 'sui') {
    return { sheetName: 'Suínos', shortTitle: 'Setor Suínos', accentHex: 'BE185D' };
  }
  return { sheetName: 'Aves', shortTitle: 'Setor Aves', accentHex: 'CA8A04' };
}

const BOARD_KEYS: BoardKey[] = ['pa', 'pb', 'bov', 'sui', 'ave'];

export interface WorkExportTarget {
  store: StoreInfo;
  storeState: StoreState;
  completedAt?: string;
  completedBy?: string;
  notes?: string;
  metrics?: CompletedStoreMetrics;
}

export interface WorkbookSheetSpec {
  name: string;
  rows: (string | number)[][];
  colWidths: number[];
}

export function buildExportBaseFilename(storeId: string, kind: 'loja' | 'rede'): string {
  const cleanId = (storeId || 'loja').toLowerCase().replace(/[^a-z0-9_-]+/g, '_');
  const dateStamp = new Date().toISOString().slice(0, 10);
  return kind === 'rede'
    ? `adonai_conclusao_rede_${dateStamp}`
    : `adonai_conclusao_${cleanId}_${dateStamp}`;
}

export function toPdfSafeText(input: string | number | undefined | null): string {
  const str = String(input ?? '');
  return str
    .replace(/→/g, '->')
    .replace(/←/g, '<-')
    .replace(/×/g, 'x')
    .replace(/[•·]/g, '-')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/[–—]/g, '-')
    .replace(/[^\x20-\x7E\xA0-\xFF\n]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function formatPtDate(iso?: string): string {
  if (!iso) return new Date().toLocaleString('pt-BR');
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleString('pt-BR');
}

function trayColorsHex(tray: string): { fill: string; color: string } {
  const t = (tray || '').trim().toUpperCase();
  if (t === 'ATM') return { fill: '111827', color: 'FFD400' };
  if (t === 'B-2') return { fill: 'FEE2E2', color: '991B1B' };
  if (t === 'B-3') return { fill: 'DBEAFE', color: '1E3A8A' };
  if (t === 'B-4') return { fill: 'E0E7FF', color: '312E81' };
  if (t === 'VÁC' || t === 'VAC') return { fill: 'FEF3C7', color: '92400E' };
  if (t === 'PCT') return { fill: 'DCFCE7', color: '166534' };
  if (t === 'KIT') return { fill: 'FEF08A', color: '713F12' };
  return { fill: 'F1F5F9', color: '0E223D' };
}

function trayColorsRgb(tray: string): { fill: [number, number, number]; text: [number, number, number] } {
  const t = (tray || '').trim().toUpperCase();
  if (t === 'ATM') return { fill: [17, 24, 39], text: [255, 212, 0] };
  if (t === 'B-2') return { fill: [254, 226, 226], text: [153, 27, 27] };
  if (t === 'B-3') return { fill: [219, 234, 254], text: [30, 58, 138] };
  if (t === 'B-4') return { fill: [224, 231, 255], text: [49, 46, 129] };
  if (t === 'VÁC' || t === 'VAC') return { fill: [254, 243, 199], text: [146, 64, 14] };
  if (t === 'PCT') return { fill: [220, 252, 231], text: [22, 101, 52] };
  if (t === 'KIT') return { fill: [254, 240, 138], text: [113, 63, 18] };
  return { fill: [241, 245, 249], text: [14, 34, 61] };
}

function formatPhotoCountLabel(metrics: CompletedStoreMetrics): string {
  const boards = metrics.boardPhotoCount ?? Math.min(5, metrics.photoCount);
  const extras = Math.max(0, metrics.photoCount - boards);
  return extras > 0 ? `${boards}/5 pranchas (+${extras} quadros)` : `${boards}/5 pranchas`;
}

function normalizeImageFormat(dataUrl: string | null | undefined): 'JPEG' | 'PNG' | 'WEBP' | null {
  if (!dataUrl || typeof dataUrl !== 'string') return null;
  if (dataUrl.startsWith('data:image/png')) return 'PNG';
  if (dataUrl.startsWith('data:image/jpeg') || dataUrl.startsWith('data:image/jpg')) return 'JPEG';
  if (dataUrl.startsWith('data:image/webp')) return 'WEBP';
  return null;
}

export function buildWorkbookSheets(
  target: WorkExportTarget,
  completedRecords: CompletedStoreRecord[] = []
): WorkbookSheetSpec[] {
  const { store, storeState } = target;
  const metrics = target.metrics ?? computeStoreReadinessMetrics(storeState);
  const completedAt = target.completedAt || storeState.completion?.completedAt;
  const completedBy =
    target.completedBy ||
    storeState.completion?.completedBy ||
    storeState.osMeta.gerente ||
    storeState.osMeta.encarregado ||
    '---';
  const notes = target.notes ?? storeState.completion?.notes ?? '';

  const sheets: WorkbookSheetSpec[] = [];

  // 1. Summary sheet
  const summaryRows: (string | number)[][] = [
    ['ADONAI SUPERMERCADOS — RELATÓRIO DE CONCLUSÃO DE IMPLANTAÇÃO'],
    ['Gerado em', formatPtDate()],
    [],
    ['DADOS DA LOJA'],
    ['Loja', store.name],
    ['Código da Loja', store.id],
    ['Endereço', store.addr],
    ['Status', storeState.completion?.completed ? 'Concluída' : 'Em Implantação'],
    ['Data de Conclusão', completedAt ? formatPtDate(completedAt) : 'Não arquivada'],
    ['Responsável pela Entrega', completedBy],
    ['Gerente G1', storeState.osMeta.gerente || '---'],
    ['Gerente de Perecíveis', storeState.osMeta.pereciveis || '---'],
    ['Encarregado do Açougue', storeState.osMeta.encarregado || '---'],
    ['Açougueiro Responsável', storeState.osMeta.acougueiro || '---'],
    ['Observações do Layout', notes || '---'],
    [],
    ['INDICADORES DE ENTREGA'],
    ['Frentes Totais', metrics.totalFronts],
    ['Metragem Total (m)', metrics.totalMetersStr],
    ['Ocupação Geral (%)', metrics.occupancyPercent],
    ['Posições Ocupadas / Totais', `${metrics.occupiedCells} / ${metrics.totalCells}`],
    ['Fotos Aplicadas (Pranchas / Quadros)', formatPhotoCountLabel(metrics)],
    ['Registros Extras no Book', metrics.extraPhotoCount],
    ['Fichas de Corte no Álbum', metrics.cutSheetCount ?? (storeState.cutSheets || []).length],
    ['Ordem de Serviço Conferida', `${metrics.osDoneCount} / ${metrics.osTotalCount}`],
    ['Alinhada com Prancha B', metrics.alignedWithPb ? 'Sim' : 'Pendente'],
    [],
    ['RESUMO POR PRANCHA'],
    ['Prancha', 'Colunas / Frentes', 'Prateleiras', 'Largura Total (cm)', 'Foto Anexada'],
  ];

  BOARD_KEYS.forEach((key) => {
    const b = storeState.boards[key];
    if (!b) return;
    const { sheetName } = getBoardSheetMeta(key, b);
    const cm = b.cols.reduce((acc, c) => acc + (parseInt(String(c.cm), 10) || 0), 0);
    summaryRows.push([
      sheetName,
      b.cols.length,
      b.rows.length,
      cm,
      storeState.photos[key]?.src ? 'Sim' : 'Não',
    ]);
  });

  sheets.push({
    name: 'Resumo Conclusão',
    rows: summaryRows,
    colWidths: [32, 34, 18, 22, 18],
  });

  // 2. Consolidated Completed Stores Sheet (if network records exist)
  if (completedRecords.length > 0) {
    const netRows: (string | number)[][] = [
      ['LOJAS CONCLUÍDAS DA REDE ADONAI'],
      [],
      [
        'Loja',
        'Data Conclusão',
        'Responsável Entrega',
        'G1',
        'Ger. Perecíveis',
        'Encarregado',
        'Frentes',
        'Metros',
        'Ocupação (%)',
        'Fotos',
        'Fichas Corte',
        'OS Conferida',
        'Observações',
      ],
    ];
    completedRecords.forEach((rec) => {
      netRows.push([
        rec.storeName,
        formatPtDate(rec.completedAt),
        rec.completedBy || '---',
        rec.gerente || '---',
        rec.pereciveis || '---',
        rec.encarregado || '---',
        rec.metrics.totalFronts,
        rec.metrics.totalMetersStr,
        rec.metrics.occupancyPercent,
        formatPhotoCountLabel(rec.metrics),
        rec.metrics.cutSheetCount ?? 0,
        `${rec.metrics.osDoneCount}/${rec.metrics.osTotalCount}`,
        rec.notes || '',
      ]);
    });
    sheets.push({
      name: 'Lojas Concluídas',
      rows: netRows,
      colWidths: [34, 20, 22, 18, 18, 18, 10, 10, 13, 24, 13, 13, 36],
    });
  }

  // 3. Planogram Boards (Matrix + Resumo Setorial + Itemized rows)
  BOARD_KEYS.forEach((key) => {
    const b: BoardData | undefined = storeState.boards[key];
    if (!b) return;
    const { sheetName } = getBoardSheetMeta(key, b);
    const totCm = b.cols.reduce((acc, c) => acc + (parseInt(String(c.cm), 10) || 0), 0);
    const effectiveInfo =
      storeState.summarySyncWithBoard !== false && (key === 'pb' || key === 'bov')
        ? buildSyncedSummaryInfo(b)
        : b.info || [];
    const rows: (string | number)[][] = [
      [`${b.title} — ${store.name}`],
      [`${b.cols.length} Frentes × ${b.rows.length} Prateleiras (${(totCm / 100).toFixed(2)}m)`],
      [],
      ['RESUMO SETORIAL & SORTIMENTO'],
      ['Zona', 'Descrição', 'Código', 'Embalagem'],
      ...effectiveInfo.map(([z, d, c, e]) => [z, d, c, e]),
      [],
      ['GRADE VISUAL DO PLANOGRAMA'],
      ['Prateleira / Nível', ...b.cols.map((c) => `${c.l} (${c.s} · ${c.cm}cm)`)],
    ];

    b.rows.forEach((rw, ri) => {
      const cells = b.cells[ri] || [];
      rows.push([
        `${rw.n} (${rw.s})`,
        ...b.cols.map((_, ci) => {
          const cell = cells[ci];
          if (!cell) return 'Vazio';
          return `${cell[0]} [${cell[1]} | ${cell[2]}]`;
        }),
      ]);
    });

    rows.push([]);
    rows.push(['LISTAGEM DETALHADA POR POSIÇÃO']);
    rows.push(['Prateleira', 'Subtítulo', 'Frente / Coluna', 'Setor', 'Largura (cm)', 'Corte', 'Código', 'Embalagem']);
    b.rows.forEach((rw, ri) => {
      const cells = b.cells[ri] || [];
      b.cols.forEach((col, ci) => {
        const cell = cells[ci] || ['Vazio', '---', 'B-3'];
        rows.push([rw.n, rw.s, col.s, col.l, col.cm || 0, cell[0], cell[1], cell[2]]);
      });
    });

    sheets.push({
      name: sheetName,
      rows,
      colWidths: [22, ...b.cols.map(() => 22)],
    });
  });

  // 4. Ordem de Serviço + Checklists
  const osRows: (string | number)[][] = [
    [`ORDEM DE SERVIÇO — ${store.name}`],
    ['Data Execução', storeState.osMeta.date || '---', 'G1', storeState.osMeta.gerente || '---'],
    ['Encarregado', storeState.osMeta.encarregado || '---', 'Açougueiro', storeState.osMeta.acougueiro || '---'],
    [],
    ['Origem', 'Zona / Prateleira', 'Código', 'Produto / Corte', 'Bandeja', 'Frentes', 'Meta (kg)', 'Responsável', 'Status'],
  ];

  storeState.osTasks.forEach((t) => {
    osRows.push([
      t.manual ? 'Manual' : 'Planograma',
      t.zone,
      t.code,
      t.name,
      t.tray,
      t.fronts,
      t.meta || '',
      t.resp || '',
      t.status,
    ]);
  });

  osRows.push([]);
  osRows.push(['CHECKLIST DE ALINHAMENTO & QUALIDADE']);
  osRows.push(['Item', 'Categoria', 'Conferido']);
  OS_CHECKLIST_ITEMS.forEach((item) => {
    osRows.push([
      item.label,
      item.category === 'alignment' ? 'Alinhamento' : 'Qualidade',
      storeState.osChecks?.[item.id] ? 'Sim' : 'Não',
    ]);
  });

  sheets.push({
    name: 'Ordem de Serviço',
    rows: osRows,
    colWidths: [14, 28, 12, 28, 12, 10, 12, 20, 16],
  });

  // 5. Cut Sheets Album
  const cutRows: (string | number)[][] = [
    [`ÁLBUM DE FICHAS TÉCNICAS DE CORTE — ${store.name}`],
    [],
    [
      'Código',
      'Corte / Produto',
      'Proteína',
      'Bandeja',
      'Especificação',
      'Peso Unid. (g)',
      'Peças / Band.',
      'Peso Líquido (g)',
      'Peso Líquido (kg)',
      'Tara (g)',
      'Peso Bruto (g)',
      'Conservação / Selagem',
      'Composição / Montagem',
      'Nota de Preparo',
    ],
  ];

  (storeState.cutSheets || []).forEach((cs) => {
    cutRows.push([
      cs.code,
      cs.name,
      cs.protein,
      cs.trayBadgeLabel || cs.trayCode,
      cs.unitSpecLabel,
      cs.unitWeightG,
      cs.pieceCount,
      cs.netWeightG,
      formatKgLabel(cs.netWeightG),
      cs.tareG,
      cs.grossWeightG,
      `${cs.filmInstruction} · ${cs.sealTitle}`,
      `${cs.pieceCount} ${cs.pieceUnitLabel} • Tara ${cs.tareDetail}`,
      cs.preparationNote || '',
    ]);
  });

  sheets.push({
    name: 'Fichas de Corte',
    rows: cutRows,
    colWidths: [12, 28, 12, 14, 22, 16, 14, 15, 15, 12, 15, 34, 34, 40],
  });

  return sheets;
}

export function exportWorkToExcel(
  target: WorkExportTarget,
  completedRecords: CompletedStoreRecord[] = [],
  mode: 'loja' | 'rede' = 'loja'
): string {
  const wb = XLSX.utils.book_new();
  const specs = buildWorkbookSheets(target, completedRecords);

  specs.forEach((spec) => {
    const ws = XLSX.utils.aoa_to_sheet(spec.rows);
    ws['!cols'] = spec.colWidths.map((wch) => ({ wch }));
    const safeSheetName = spec.name.slice(0, 31).replace(/[\\/?*[\]:]/g, ' ');
    XLSX.utils.book_append_sheet(wb, ws, safeSheetName);
  });

  const filename = `${buildExportBaseFilename(target.store.id, mode)}.xlsx`;
  XLSX.writeFile(wb, filename);
  return filename;
}

export async function exportWorkToPptx(
  target: WorkExportTarget,
  completedRecords: CompletedStoreRecord[] = [],
  crestSrc: string | null = null,
  mode: 'loja' | 'rede' = 'loja'
): Promise<string> {
  const { store, storeState } = target;
  const metrics = target.metrics ?? computeStoreReadinessMetrics(storeState);
  const completedAt = target.completedAt || storeState.completion?.completedAt;
  const completedBy =
    target.completedBy ||
    storeState.completion?.completedBy ||
    storeState.osMeta.gerente ||
    storeState.osMeta.encarregado ||
    'Equipe Implantação';
  const notes = target.notes ?? storeState.completion?.notes ?? '';

  const pptx = new PptxGenJS();
  pptx.layout = 'LAYOUT_WIDE';
  pptx.author = 'Adonai Supermercados';
  pptx.company = 'Adonai Supermercados';
  pptx.subject = `Conclusão de Implantação - ${store.name}`;
  pptx.title = `Relatório Executivo - ${store.name}`;

  // Slide 1: Executive Cover & Metrics
  const cover = pptx.addSlide();
  cover.background = { color: '0E223D' };
  cover.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: 13.333, h: 0.18, fill: { color: 'FFD400' } });
  cover.addShape(pptx.ShapeType.rect, { x: 0, y: 7.35, w: 13.333, h: 0.15, fill: { color: 'D50017' } });

  const crestFmt = normalizeImageFormat(crestSrc);
  if (crestSrc && crestFmt) {
    try {
      cover.addImage({ data: crestSrc, x: 0.55, y: 0.45, w: 0.95, h: 0.95, rounding: true });
    } catch {
      // ignore invalid crest data URL
    }
  }

  cover.addText('ADONAI SUPERMERCADOS • CONCLUSÃO DE IMPLANTAÇÃO', {
    x: crestFmt ? 1.65 : 0.55,
    y: 0.48,
    w: 10.5,
    h: 0.35,
    fontSize: 12,
    bold: true,
    color: 'FFD400',
  });
  cover.addText(store.name, {
    x: crestFmt ? 1.65 : 0.55,
    y: 0.85,
    w: 11.0,
    h: 0.65,
    fontSize: 28,
    bold: true,
    color: 'FFFFFF',
  });
  cover.addText(store.addr, {
    x: 0.55,
    y: 1.58,
    w: 12.2,
    h: 0.35,
    fontSize: 12,
    color: 'CBD5E1',
  });

  const kpis: Array<{ label: string; value: string; sub: string; accent: string }> = [
    {
      label: 'FRENTES & METRAGEM',
      value: `${metrics.totalFronts} frentes`,
      sub: `${metrics.totalMetersStr} metros totais`,
      accent: 'FFD400',
    },
    {
      label: 'OCUPAÇÃO DAS PRANCHAS',
      value: `${metrics.occupancyPercent}%`,
      sub: `${metrics.occupiedCells} de ${metrics.totalCells} posições`,
      accent: '86EFAC',
    },
    {
      label: 'ORDEM DE SERVIÇO',
      value: `${metrics.osDoneCount}/${metrics.osTotalCount}`,
      sub: metrics.alignedWithPb ? '100% alinhada Prancha B' : 'Itens conferidos',
      accent: '93C5FD',
    },
    {
      label: 'BOOK & FICHAS DE CORTE',
      value: `${metrics.cutSheetCount ?? (storeState.cutSheets || []).length} fichas`,
      sub: formatPhotoCountLabel(metrics),
      accent: 'FDE68A',
    },
  ];

  kpis.forEach((k, idx) => {
    const x = 0.55 + idx * 3.12;
    cover.addShape(pptx.ShapeType.roundRect, {
      x,
      y: 2.15,
      w: 2.95,
      h: 1.55,
      fill: { color: '172E52' },
      line: { color: k.accent, width: 1.5 },
    });
    cover.addText(k.label, { x: x + 0.15, y: 2.3, w: 2.65, h: 0.25, fontSize: 9.5, bold: true, color: 'CBD5E1' });
    cover.addText(k.value, { x: x + 0.15, y: 2.65, w: 2.65, h: 0.5, fontSize: 22, bold: true, color: k.accent });
    cover.addText(k.sub, { x: x + 0.15, y: 3.22, w: 2.65, h: 0.3, fontSize: 10.5, color: 'FFFFFF' });
  });

  cover.addShape(pptx.ShapeType.roundRect, {
    x: 0.55,
    y: 4.0,
    w: 12.23,
    h: 2.95,
    fill: { color: 'FFFFFF' },
    line: { color: 'CBD5E1', width: 1 },
  });

  const infoRows: PptxGenJS.TableRow[] = [
    [
      { text: 'Responsável Entrega', options: { bold: true, color: '0E223D', fill: { color: 'F1F5F9' } } },
      { text: completedBy, options: { color: '0F172A' } },
      { text: 'Data de Conclusão', options: { bold: true, color: '0E223D', fill: { color: 'F1F5F9' } } },
      { text: completedAt ? formatPtDate(completedAt) : 'Em implantação', options: { color: '0F172A' } },
    ],
    [
      { text: 'Gerente G1', options: { bold: true, color: '0E223D', fill: { color: 'F1F5F9' } } },
      { text: storeState.osMeta.gerente || '---', options: { color: '0F172A' } },
      { text: 'Ger. Perecíveis', options: { bold: true, color: '0E223D', fill: { color: 'F1F5F9' } } },
      { text: storeState.osMeta.pereciveis || '---', options: { color: '0F172A' } },
    ],
    [
      { text: 'Encarregado', options: { bold: true, color: '0E223D', fill: { color: 'F1F5F9' } } },
      { text: storeState.osMeta.encarregado || '---', options: { color: '0F172A' } },
      { text: 'Açougueiro', options: { bold: true, color: '0E223D', fill: { color: 'F1F5F9' } } },
      { text: storeState.osMeta.acougueiro || '---', options: { color: '0F172A' } },
    ],
    [
      { text: 'Observações', options: { bold: true, color: '0E223D', fill: { color: 'F1F5F9' } } },
      { text: notes || 'Layout padrão entregue com alinhamento operacional.', options: { colspan: 3, color: '0F172A' } },
    ],
  ];
  cover.addTable(infoRows, {
    x: 0.75,
    y: 4.2,
    w: 11.83,
    colW: [2.3, 3.6, 2.3, 3.63],
    fontSize: 11,
    border: { type: 'solid', color: 'CBD5E1', pt: 0.75 },
    valign: 'middle',
    rowH: 0.58,
  });

  // Slide 2 (Optional): Network Summary Table when completedRecords exist
  if (completedRecords.length > 0) {
    const netSlide = pptx.addSlide();
    netSlide.background = { color: 'F8FAFC' };
    netSlide.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: 13.333, h: 0.78, fill: { color: '0E223D' } });
    netSlide.addText(`🏆 Lojas Concluídas da Rede Adonai (${completedRecords.length} entregues)`, {
      x: 0.45,
      y: 0.16,
      w: 12.4,
      h: 0.45,
      fontSize: 18,
      bold: true,
      color: 'FFD400',
    });

    const header: PptxGenJS.TableRow = [
      { text: 'Loja', options: { bold: true, fill: { color: '0E223D' }, color: 'FFFFFF' } },
      { text: 'Entrega', options: { bold: true, fill: { color: '0E223D' }, color: 'FFFFFF' } },
      { text: 'Responsável', options: { bold: true, fill: { color: '0E223D' }, color: 'FFFFFF' } },
      { text: 'Frentes', options: { bold: true, fill: { color: '0E223D' }, color: 'FFFFFF' } },
      { text: 'Ocupação', options: { bold: true, fill: { color: '0E223D' }, color: 'FFFFFF' } },
      { text: 'Fichas', options: { bold: true, fill: { color: '0E223D' }, color: 'FFFFFF' } },
      { text: 'OS Conf.', options: { bold: true, fill: { color: '0E223D' }, color: 'FFFFFF' } },
    ];
    const body: PptxGenJS.TableRow[] = completedRecords.slice(0, 14).map((rec, i) => {
      const fill = i % 2 === 0 ? 'FFFFFF' : 'F1F5F9';
      return [
        { text: rec.storeName, options: { bold: true, fill: { color: fill }, color: '0E223D' } },
        { text: formatPtDate(rec.completedAt), options: { fill: { color: fill }, color: '334155' } },
        { text: rec.completedBy || '---', options: { fill: { color: fill }, color: '0F172A' } },
        { text: `${rec.metrics.totalFronts} (${rec.metrics.totalMetersStr}m)`, options: { fill: { color: fill }, align: 'center' } },
        { text: `${rec.metrics.occupancyPercent}%`, options: { fill: { color: fill }, align: 'center', bold: true } },
        { text: String(rec.metrics.cutSheetCount ?? 0), options: { fill: { color: fill }, align: 'center' } },
        { text: `${rec.metrics.osDoneCount}/${rec.metrics.osTotalCount}`, options: { fill: { color: fill }, align: 'center' } },
      ];
    });
    netSlide.addTable([header, ...body], {
      x: 0.45,
      y: 1.0,
      w: 12.43,
      colW: [3.4, 2.0, 2.2, 1.5, 1.1, 1.0, 1.23],
      fontSize: 9.5,
      border: { type: 'solid', color: 'CBD5E1', pt: 0.5 },
      valign: 'middle',
    });
  }

  // Slides for each of the 5 Planogram Boards
  for (const bKey of BOARD_KEYS) {
    const b = storeState.boards[bKey];
    if (!b) continue;
    const bMeta = getBoardSheetMeta(bKey, b);
    const totCm = b.cols.reduce((acc, c) => acc + (parseInt(String(c.cm), 10) || 0), 0);

    const slide = pptx.addSlide();
    slide.background = { color: 'FFFFFF' };
    slide.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: 13.333, h: 0.72, fill: { color: bMeta.accentHex } });
    slide.addShape(pptx.ShapeType.rect, { x: 0, y: 0.72, w: 13.333, h: 0.06, fill: { color: 'FFD400' } });
    slide.addText(`${b.title} — ${store.name}`, {
      x: 0.4,
      y: 0.14,
      w: 9.5,
      h: 0.42,
      fontSize: 15,
      bold: true,
      color: 'FFFFFF',
    });
    slide.addText(`${b.cols.length} Frentes × ${b.rows.length} Prateleiras (${(totCm / 100).toFixed(2)}m)`, {
      x: 9.8,
      y: 0.16,
      w: 3.15,
      h: 0.38,
      fontSize: 11,
      bold: true,
      align: 'right',
      color: 'FFD400',
    });

    const tableW = 12.73;
    const shelfColW = 0.85;
    const dataColW = (tableW - shelfColW) / Math.max(1, b.cols.length);
    const smallGridFont = b.cols.length >= 16 ? 5.6 : 7.0;

    const toHex6 = (raw?: string) => {
      const clean = (raw || '').replace('#', '').trim();
      if (/^[0-9a-f]{6}$/i.test(clean)) return clean.toUpperCase();
      if (/^[0-9a-f]{3}$/i.test(clean)) {
        return clean
          .split('')
          .map((ch) => ch + ch)
          .join('')
          .toUpperCase();
      }
      return '0E223D';
    };

    const hdrRow: PptxGenJS.TableRow = [
      { text: 'NÍVEL', options: { bold: true, fill: { color: '0E223D' }, color: 'FFD400', align: 'center', fontSize: smallGridFont } },
      ...b.cols.map((c) => ({
        text: `${c.l}\n${c.s}`,
        options: {
          bold: true,
          fill: { color: toHex6(c.c) },
          color: 'FFFFFF',
          align: 'center' as const,
          fontSize: smallGridFont,
        },
      })),
    ];

    const gridRows: PptxGenJS.TableRow[] = b.rows.map((rw, ri) => {
      const cells = b.cells[ri] || [];
      return [
        {
          text: `${rw.n}\n${rw.s}`,
          options: {
            bold: true,
            fill: { color: rw.b ? '7F1D1D' : '0E223D' },
            color: 'FFFFFF',
            align: 'center' as const,
            fontSize: smallGridFont,
          },
        },
        ...b.cols.map((_, ci) => {
          const [name, code, tray] = cells[ci] || ['Vazio', '---', 'B-3'];
          const tc = trayColorsHex(tray);
          return {
            text: `${name}\n${code} · ${tray}`,
            options: {
              fill: { color: tc.fill },
              color: tc.color,
              align: 'center' as const,
              fontSize: smallGridFont,
            },
          };
        }),
      ];
    });

    slide.addTable([hdrRow, ...gridRows], {
      x: 0.3,
      y: 0.92,
      w: tableW,
      colW: [shelfColW, ...b.cols.map(() => dataColW)],
      border: { type: 'solid', color: 'CBD5E1', pt: 0.4 },
      valign: 'middle',
      rowH: Math.min(0.85, 5.8 / Math.max(1, b.rows.length + 1)),
    });

    const boardNote = storeState.bookNotes?.[bKey] || '';
    const photoObj = storeState.photos[bKey];
    const photoFmt = normalizeImageFormat(photoObj?.src);
    if (photoObj?.src && photoFmt) {
      const photoSlide = pptx.addSlide();
      photoSlide.background = { color: 'F8FAFC' };
      photoSlide.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: 13.333, h: 0.72, fill: { color: bMeta.accentHex } });
      photoSlide.addText(`📷 Registro Fotográfico • ${bMeta.shortTitle}`, {
        x: 0.45,
        y: 0.16,
        w: 12.4,
        h: 0.4,
        fontSize: 16,
        bold: true,
        color: 'FFFFFF',
      });
      try {
        photoSlide.addImage({
          data: photoObj.src,
          x: 0.6,
          y: 0.95,
          w: 12.13,
          h: boardNote ? 5.25 : 6.1,
          sizing: { type: 'contain', w: 12.13, h: boardNote ? 5.25 : 6.1 },
        });
      } catch {
        // ignore invalid photo data URL
      }
      if (boardNote) {
        photoSlide.addText(`Observações: ${boardNote}`, {
          x: 0.6,
          y: 6.38,
          w: 12.13,
          h: 0.75,
          fontSize: 11,
          color: '0E223D',
          fill: { color: 'FFFFFF' },
        });
      }
    }
  }

  // Ordem de Serviço Slides (paginated 18 rows per slide)
  const OS_PER_SLIDE = 18;
  const osList = storeState.osTasks || [];
  const totalOsSlides = Math.max(1, Math.ceil(osList.length / OS_PER_SLIDE));
  for (let p = 0; p < totalOsSlides; p++) {
    const chunk = osList.slice(p * OS_PER_SLIDE, (p + 1) * OS_PER_SLIDE);
    const osSlide = pptx.addSlide();
    osSlide.background = { color: 'FFFFFF' };
    osSlide.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: 13.333, h: 0.72, fill: { color: '0E223D' } });
    osSlide.addText(
      `📋 Ordem de Serviço (${p + 1}/${totalOsSlides}) • ${store.name}`,
      { x: 0.45, y: 0.16, w: 12.4, h: 0.4, fontSize: 16, bold: true, color: 'FFD400' }
    );
    const osHeader: PptxGenJS.TableRow = [
      { text: 'Zona', options: { bold: true, fill: { color: '0E223D' }, color: 'FFFFFF' } },
      { text: 'Cód.', options: { bold: true, fill: { color: '0E223D' }, color: 'FFFFFF' } },
      { text: 'Corte', options: { bold: true, fill: { color: '0E223D' }, color: 'FFFFFF' } },
      { text: 'Emb.', options: { bold: true, fill: { color: '0E223D' }, color: 'FFFFFF' } },
      { text: 'Frentes', options: { bold: true, fill: { color: '0E223D' }, color: 'FFFFFF' } },
      { text: 'Resp.', options: { bold: true, fill: { color: '0E223D' }, color: 'FFFFFF' } },
      { text: 'Status', options: { bold: true, fill: { color: '0E223D' }, color: 'FFFFFF' } },
    ];
    const osRows: PptxGenJS.TableRow[] = chunk.map((t, idx) => {
      const bg = idx % 2 === 0 ? 'FFFFFF' : 'F8FAFC';
      return [
        { text: t.zone, options: { fill: { color: bg }, fontSize: 8.5 } },
        { text: t.code, options: { fill: { color: bg }, align: 'center', fontSize: 8.5, bold: true } },
        { text: t.name, options: { fill: { color: bg }, fontSize: 8.5, bold: true } },
        { text: t.tray, options: { fill: { color: trayColorsHex(t.tray).fill }, color: trayColorsHex(t.tray).color, align: 'center', fontSize: 8.5, bold: true } },
        { text: String(t.fronts), options: { fill: { color: bg }, align: 'center', fontSize: 8.5 } },
        { text: t.resp || '---', options: { fill: { color: bg }, fontSize: 8.5 } },
        { text: t.status, options: { fill: { color: bg }, align: 'center', fontSize: 8.5, bold: true } },
      ];
    });
    osSlide.addTable([osHeader, ...osRows], {
      x: 0.4,
      y: 0.9,
      w: 12.53,
      colW: [3.2, 0.95, 3.3, 0.85, 0.85, 1.8, 1.58],
      fontSize: 9,
      border: { type: 'solid', color: 'CBD5E1', pt: 0.5 },
      valign: 'middle',
    });
  }

  // Cut Sheets Album Slides (2 cards per slide)
  const sheets = storeState.cutSheets || [];
  for (let i = 0; i < sheets.length; i += 2) {
    const pair = sheets.slice(i, i + 2);
    const cutSlide = pptx.addSlide();
    cutSlide.background = { color: 'F8FAFC' };
    cutSlide.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: 13.333, h: 0.72, fill: { color: '7F1D1D' } });
    cutSlide.addText(`🥩 Álbum Oficial de Fichas de Corte • ${store.name}`, {
      x: 0.45,
      y: 0.16,
      w: 12.4,
      h: 0.4,
      fontSize: 16,
      bold: true,
      color: 'FFD400',
    });

    pair.forEach((cs, idx) => {
      const x = 0.45 + idx * 6.32;
      cutSlide.addShape(pptx.ShapeType.roundRect, {
        x,
        y: 0.95,
        w: 6.1,
        h: 6.15,
        fill: { color: 'FFFFFF' },
        line: { color: '0E223D', width: 1.5 },
      });
      cutSlide.addShape(pptx.ShapeType.rect, {
        x,
        y: 0.95,
        w: 6.1,
        h: 0.55,
        fill: { color: '0E223D' },
      });
      cutSlide.addText(`${cs.name} [${cs.code}]`, {
        x: x + 0.15,
        y: 1.03,
        w: 5.8,
        h: 0.38,
        fontSize: 13,
        bold: true,
        color: 'FFD400',
      });

      const csFmt = normalizeImageFormat(cs.photoSrc);
      if (cs.photoSrc && csFmt) {
        try {
          cutSlide.addImage({
            data: cs.photoSrc,
            x: x + 0.25,
            y: 1.65,
            w: 5.6,
            h: 2.35,
            sizing: { type: 'contain', w: 5.6, h: 2.35 },
          });
        } catch {
          // ignore
        }
      }

      const startY = csFmt ? 4.15 : 1.7;
      const specRows: PptxGenJS.TableRow[] = [
        [
          { text: 'Bandeja / Emb.', options: { bold: true, fill: { color: 'F1F5F9' } } },
          { text: `${cs.trayBadgeLabel || cs.trayCode} (${cs.protein})`, options: {} },
        ],
        [
          { text: 'Peso Líquido', options: { bold: true, fill: { color: 'F1F5F9' } } },
          { text: `${formatKgLabel(cs.netWeightG)} (${cs.unitSpecLabel})`, options: { bold: true } },
        ],
        [
          { text: 'Conservação', options: { bold: true, fill: { color: 'F1F5F9' } } },
          { text: `${cs.filmInstruction} • ${cs.sealTitle}`, options: {} },
        ],
        [
          { text: 'Composição', options: { bold: true, fill: { color: 'F1F5F9' } } },
          { text: `${cs.pieceCount} ${cs.pieceUnitLabel} • Tara ${cs.tareDetail}`, options: {} },
        ],
        [
          { text: 'Preparo / Etiqueta', options: { bold: true, fill: { color: 'F1F5F9' } } },
          { text: cs.preparationNote || '---', options: {} },
        ],
      ];
      cutSlide.addTable(specRows, {
        x: x + 0.2,
        y: startY,
        w: 5.7,
        colW: [1.7, 4.0],
        fontSize: 9.5,
        border: { type: 'solid', color: 'CBD5E1', pt: 0.5 },
        valign: 'middle',
      });
    });
  }

  const filename = `${buildExportBaseFilename(store.id, mode)}.pptx`;
  await pptx.writeFile({ fileName: filename });
  return filename;
}

export function exportStoreDossierToPdf(
  target: WorkExportTarget,
  completedRecords: CompletedStoreRecord[] = [],
  crestSrc: string | null = null,
  mode: 'loja' | 'rede' = 'loja'
): string {
  const { store, storeState } = target;
  const metrics = target.metrics ?? computeStoreReadinessMetrics(storeState);
  const completedAt = target.completedAt || storeState.completion?.completedAt;
  const completedBy =
    target.completedBy ||
    storeState.completion?.completedBy ||
    storeState.osMeta.gerente ||
    storeState.osMeta.encarregado ||
    'Equipe Implantação';
  const notes = target.notes ?? storeState.completion?.notes ?? '';

  const pdf = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  });

  const pageW = 297;
  const pageH = 210;
  const margin = 10;
  const contentW = pageW - margin * 2;

  // Page 1: Executive Summary
  pdf.setFillColor(14, 34, 61);
  pdf.rect(0, 0, pageW, 24, 'F');
  pdf.setFillColor(255, 212, 0);
  pdf.rect(0, 24, pageW, 1.5, 'F');

  const crestFmt = normalizeImageFormat(crestSrc);
  if (crestSrc && crestFmt) {
    try {
      pdf.addImage(crestSrc, crestFmt, margin, 3.5, 17, 17);
    } catch {
      // ignore invalid crest
    }
  }

  const textStartX = crestFmt ? margin + 21 : margin;
  pdf.setTextColor(255, 212, 0);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(9);
  pdf.text('ADONAI SUPERMERCADOS - DOSSIE DE CONCLUSAO DOS TRABALHOS', textStartX, 9);

  pdf.setTextColor(255, 255, 255);
  pdf.setFontSize(16);
  pdf.text(toPdfSafeText(store.name), textStartX, 16.5);

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(8.5);
  pdf.setTextColor(203, 213, 225);
  pdf.text(toPdfSafeText(store.addr), textStartX, 21.5);

  let y = 32;
  // KPI Boxes
  const kpiBoxes = [
    { label: 'FRENTES E METRAGEM', val: `${metrics.totalFronts} frentes (${metrics.totalMetersStr}m)` },
    { label: 'OCUPACAO GERAL', val: `${metrics.occupancyPercent}% (${metrics.occupiedCells}/${metrics.totalCells})` },
    { label: 'ORDEM DE SERVICO', val: `${metrics.osDoneCount}/${metrics.osTotalCount} conferidos` },
    { label: 'BOOK E FICHAS', val: `${metrics.cutSheetCount ?? (storeState.cutSheets || []).length} fichas | ${formatPhotoCountLabel(metrics)}` },
  ];
  const boxW = (contentW - 9) / 4;
  kpiBoxes.forEach((box, i) => {
    const bx = margin + i * (boxW + 3);
    pdf.setFillColor(248, 250, 252);
    pdf.setDrawColor(14, 34, 61);
    pdf.setLineWidth(0.4);
    pdf.roundedRect(bx, y, boxW, 18, 2, 2, 'FD');
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(7.5);
    pdf.setTextColor(71, 85, 105);
    pdf.text(box.label, bx + 3, y + 6);
    pdf.setFontSize(11);
    pdf.setTextColor(14, 34, 61);
    pdf.text(toPdfSafeText(box.val), bx + 3, y + 13.5);
  });

  y += 24;
  // Team & Metadata Box
  pdf.setFillColor(255, 255, 255);
  pdf.setDrawColor(203, 213, 225);
  pdf.roundedRect(margin, y, contentW, 28, 2, 2, 'FD');
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(9);
  pdf.setTextColor(14, 34, 61);
  pdf.text('EQUIPE, DATA E OBSERVACOES DA ENTREGA', margin + 4, y + 6.5);

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(8.5);
  pdf.setTextColor(15, 23, 42);
  pdf.text(
    toPdfSafeText(
      `Status: ${storeState.completion?.completed ? 'Concluida' : 'Em Implantacao'}   |   Data: ${completedAt ? formatPtDate(completedAt) : formatPtDate()}   |   Responsavel: ${completedBy}`
    ),
    margin + 4,
    y + 12.5
  );
  pdf.text(
    toPdfSafeText(
      `G1: ${storeState.osMeta.gerente || '---'}   |   Ger. Pereciveis: ${storeState.osMeta.pereciveis || '---'}   |   Encarregado: ${storeState.osMeta.encarregado || '---'}   |   Acougueiro: ${storeState.osMeta.acougueiro || '---'}`
    ),
    margin + 4,
    y + 18
  );
  const noteLines = pdf.splitTextToSize(
    toPdfSafeText(`Observacoes: ${notes || 'Sem observacoes adicionais.'}`),
    contentW - 8
  );
  pdf.text(noteLines.slice(0, 2), margin + 4, y + 23.5);

  y += 34;
  // Network summary table if records exist
  if (completedRecords.length > 0) {
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(9.5);
    pdf.setTextColor(14, 34, 61);
    pdf.text(`LOJAS CONCLUIDAS ARQUIVADAS NA REDE (${completedRecords.length})`, margin, y);
    y += 3;
    const colsW = [78, 36, 46, 28, 22, 20, 47];
    const hdrs = ['Loja', 'Conclusao', 'Responsavel', 'Frentes', 'Ocup.', 'Fichas', 'OS Conferida'];
    pdf.setFillColor(14, 34, 61);
    pdf.rect(margin, y, contentW, 6.5, 'F');
    pdf.setTextColor(255, 255, 255);
    pdf.setFontSize(7.5);
    let cx = margin + 2;
    hdrs.forEach((h, idx) => {
      pdf.text(h, cx, y + 4.5);
      cx += colsW[idx];
    });
    y += 6.5;

    completedRecords.slice(0, 12).forEach((rec, idx) => {
      if (y > pageH - 14) return;
      pdf.setFillColor(idx % 2 === 0 ? 255 : 248, idx % 2 === 0 ? 255 : 250, idx % 2 === 0 ? 255 : 252);
      pdf.setDrawColor(226, 232, 240);
      pdf.rect(margin, y, contentW, 6, 'FD');
      pdf.setTextColor(15, 23, 42);
      pdf.setFont('helvetica', 'normal');
      const vals = [
        toPdfSafeText(rec.storeName).slice(0, 42),
        toPdfSafeText(formatPtDate(rec.completedAt)).slice(0, 20),
        toPdfSafeText(rec.completedBy).slice(0, 25),
        `${rec.metrics.totalFronts} (${rec.metrics.totalMetersStr}m)`,
        `${rec.metrics.occupancyPercent}%`,
        String(rec.metrics.cutSheetCount ?? 0),
        `${rec.metrics.osDoneCount}/${rec.metrics.osTotalCount}`,
      ];
      let vx = margin + 2;
      vals.forEach((v, colI) => {
        pdf.text(v, vx, y + 4.2);
        vx += colsW[colI];
      });
      y += 6;
    });
  }

  // Planogram Board Pages (1 page per board)
  BOARD_KEYS.forEach((bKey) => {
    const b = storeState.boards[bKey];
    if (!b) return;
    pdf.addPage('a4', 'landscape');
    const totCm = b.cols.reduce((acc, c) => acc + (parseInt(String(c.cm), 10) || 0), 0);

    pdf.setFillColor(14, 34, 61);
    pdf.rect(0, 0, pageW, 18, 'F');
    pdf.setFillColor(255, 212, 0);
    pdf.rect(0, 18, pageW, 1.2, 'F');
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(12);
    pdf.setTextColor(255, 255, 255);
    pdf.text(toPdfSafeText(`${b.title} - ${store.name}`), margin, 11.5);
    pdf.setFontSize(9);
    pdf.setTextColor(255, 212, 0);
    pdf.text(
      `${b.cols.length} Frentes x ${b.rows.length} Niveis (${(totCm / 100).toFixed(2)}m)`,
      pageW - margin,
      11.5,
      { align: 'right' }
    );

    const gridTop = 23;
    const gridH = pageH - gridTop - margin;
    const shelfColW = 19;
    const dataColW = (contentW - shelfColW) / Math.max(1, b.cols.length);
    const hdrH = 10;
    const rowH = Math.min(26, (gridH - hdrH) / Math.max(1, b.rows.length));
    const smallFont = b.cols.length >= 16 ? 5.2 : 6.4;

    // Header row
    pdf.setFillColor(14, 34, 61);
    pdf.rect(margin, gridTop, shelfColW, hdrH, 'F');
    pdf.setTextColor(255, 212, 0);
    pdf.setFontSize(smallFont);
    pdf.text('NIVEL', margin + shelfColW / 2, gridTop + 6, { align: 'center' });

    b.cols.forEach((col, ci) => {
      const cx = margin + shelfColW + ci * dataColW;
      pdf.setFillColor(30, 58, 138);
      pdf.setDrawColor(203, 213, 225);
      pdf.rect(cx, gridTop, dataColW, hdrH, 'FD');
      pdf.setTextColor(255, 255, 255);
      pdf.setFont('helvetica', 'bold');
      pdf.text(toPdfSafeText(col.l).slice(0, 11), cx + dataColW / 2, gridTop + 4.3, { align: 'center' });
      pdf.setFont('helvetica', 'normal');
      pdf.text(toPdfSafeText(col.s).slice(0, 11), cx + dataColW / 2, gridTop + 8.3, { align: 'center' });
    });

    // Data rows
    b.rows.forEach((rw, ri) => {
      const ry = gridTop + hdrH + ri * rowH;
      if (rw.b) {
        pdf.setFillColor(127, 29, 29);
      } else {
        pdf.setFillColor(14, 34, 61);
      }
      pdf.rect(margin, ry, shelfColW, rowH, 'F');
      pdf.setTextColor(255, 255, 255);
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(smallFont);
      pdf.text(toPdfSafeText(rw.n), margin + shelfColW / 2, ry + rowH * 0.42, { align: 'center' });
      pdf.setTextColor(255, 212, 0);
      pdf.text(toPdfSafeText(rw.s), margin + shelfColW / 2, ry + rowH * 0.72, { align: 'center' });

      const cells = b.cells[ri] || [];
      b.cols.forEach((_, ci) => {
        const cx = margin + shelfColW + ci * dataColW;
        const [name, code, tray] = cells[ci] || ['Vazio', '---', 'B-3'];
        const rgb = trayColorsRgb(tray);
        pdf.setFillColor(rgb.fill[0], rgb.fill[1], rgb.fill[2]);
        pdf.setDrawColor(148, 163, 184);
        pdf.rect(cx, ry, dataColW, rowH, 'FD');

        pdf.setTextColor(15, 23, 42);
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(smallFont);
        const nameLines = pdf.splitTextToSize(toPdfSafeText(name), Math.max(4, dataColW - 1.5));
        pdf.text(nameLines.slice(0, 2), cx + dataColW / 2, ry + 4.2, { align: 'center' });

        pdf.setFont('helvetica', 'normal');
        pdf.setTextColor(rgb.text[0], rgb.text[1], rgb.text[2]);
        pdf.text(
          toPdfSafeText(`${code} ${tray}`).slice(0, 12),
          cx + dataColW / 2,
          ry + rowH - 2,
          { align: 'center' }
        );
      });
    });
  });

  // Ordem de Serviço pages
  const osTasks = storeState.osTasks || [];
  const OS_PER_PAGE = 24;
  for (let i = 0; i < osTasks.length; i += OS_PER_PAGE) {
    pdf.addPage('a4', 'landscape');
    pdf.setFillColor(14, 34, 61);
    pdf.rect(0, 0, pageW, 18, 'F');
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(12);
    pdf.setTextColor(255, 212, 0);
    pdf.text(toPdfSafeText(`ORDEM DE SERVICO - ${store.name}`), margin, 11.5);

    let oy = 23;
    const osCols = [68, 22, 82, 22, 18, 35, 30];
    const osHdrs = ['Zona', 'Codigo', 'Corte / Produto', 'Emb.', 'Frentes', 'Responsavel', 'Status'];
    pdf.setFillColor(14, 34, 61);
    pdf.rect(margin, oy, contentW, 6.5, 'F');
    pdf.setTextColor(255, 255, 255);
    pdf.setFontSize(8);
    let ox = margin + 2;
    osHdrs.forEach((h, idx) => {
      pdf.text(h, ox, oy + 4.5);
      ox += osCols[idx];
    });
    oy += 6.5;

    osTasks.slice(i, i + OS_PER_PAGE).forEach((t, idx) => {
      pdf.setFillColor(idx % 2 === 0 ? 255 : 248, idx % 2 === 0 ? 255 : 250, idx % 2 === 0 ? 255 : 252);
      pdf.setDrawColor(226, 232, 240);
      pdf.rect(margin, oy, contentW, 6.2, 'FD');
      pdf.setTextColor(15, 23, 42);
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(7.5);
      const vals = [
        toPdfSafeText(t.zone).slice(0, 38),
        toPdfSafeText(t.code),
        toPdfSafeText(t.name).slice(0, 46),
        toPdfSafeText(t.tray),
        String(t.fronts),
        toPdfSafeText(t.resp || '---').slice(0, 20),
        toPdfSafeText(t.status),
      ];
      let vx = margin + 2;
      vals.forEach((v, cIdx) => {
        pdf.text(v, vx, oy + 4.3);
        vx += osCols[cIdx];
      });
      oy += 6.2;
    });
  }

  // Cut sheets summary pages with dynamic multi-line wrapping
  const cutSheets = storeState.cutSheets || [];
  if (cutSheets.length > 0) {
    const cutCols = [18, 52, 18, 30, 34, 60, 65];
    const cutHdrs = ['Codigo', 'Produto', 'Emb.', 'Liq. / Bruto', 'Conservacao', 'Composicao / Tara', 'Nota de Preparo'];

    const startCutSheetPage = (): number => {
      pdf.addPage('a4', 'landscape');
      pdf.setFillColor(127, 29, 29);
      pdf.rect(0, 0, pageW, 18, 'F');
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(12);
      pdf.setTextColor(255, 212, 0);
      pdf.text(toPdfSafeText(`ALBUM DE FICHAS TECNICAS DE CORTE - ${store.name}`), margin, 11.5);

      const hdrY = 23;
      pdf.setFillColor(14, 34, 61);
      pdf.rect(margin, hdrY, contentW, 6.5, 'F');
      pdf.setTextColor(255, 255, 255);
      pdf.setFontSize(8);
      let cx = margin + 2;
      cutHdrs.forEach((h, idx) => {
        pdf.text(h, cx, hdrY + 4.5);
        cx += cutCols[idx];
      });
      return hdrY + 6.5;
    };

    let cy = startCutSheetPage();
    cutSheets.forEach((cs, idx) => {
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(7.2);
      const rawVals = [
        toPdfSafeText(cs.code),
        toPdfSafeText(cs.name),
        toPdfSafeText(cs.trayBadgeLabel || cs.trayCode),
        toPdfSafeText(`${formatKgLabel(cs.netWeightG)} (Bruto ${formatKgLabel(cs.grossWeightG)})`),
        toPdfSafeText(`${cs.filmInstruction} - ${cs.sealTitle}`),
        toPdfSafeText(`${cs.pieceCount} ${cs.pieceUnitLabel} - ${cs.unitSpecLabel} | Tara ${cs.tareG}g`),
        toPdfSafeText(cs.preparationNote || '---'),
      ];
      const wrappedCols = rawVals.map((val, cIdx) =>
        pdf.splitTextToSize(val, Math.max(8, cutCols[cIdx] - 3)) as string[]
      );
      const maxLines = Math.max(1, ...wrappedCols.map((lines) => Math.min(4, lines.length)));
      const rowH = Math.max(9.5, 3.6 + maxLines * 3.4);

      if (cy + rowH > pageH - margin) {
        cy = startCutSheetPage();
      }

      pdf.setFillColor(idx % 2 === 0 ? 255 : 248, idx % 2 === 0 ? 255 : 250, idx % 2 === 0 ? 255 : 252);
      pdf.setDrawColor(226, 232, 240);
      pdf.rect(margin, cy, contentW, rowH, 'FD');
      pdf.setTextColor(15, 23, 42);
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(7.2);

      let vx = margin + 2;
      wrappedCols.forEach((lines, cIdx) => {
        pdf.text(lines.slice(0, 4), vx, cy + 4.4);
        vx += cutCols[cIdx];
      });
      cy += rowH;
    });
  }

  const filename = `${buildExportBaseFilename(store.id, mode)}.pdf`;
  pdf.save(filename);
  return filename;
}
