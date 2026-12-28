import test from 'node:test';
import assert from 'node:assert/strict';
import { BoardData, BoardKey, CatalogItem, OSTask } from '../types';
import { buildButcherTaskMap } from './butcherTaskMap';
import {
  buildAlertCutKey,
  collectActiveBoardsCriticalAlerts,
  coordKey,
  evaluateBoardCellAlerts,
  evaluateButcherTaskAlert,
  isCriticalStockQuantity,
  lookupProductByCodeQuery,
  summarizeButcherListAlerts,
} from './realtimeAlerts';

function makeSampleBoard(overrides: Partial<BoardData> = {}): BoardData {
  return {
    title: 'Bifeira Teste',
    badge: 'TESTE',
    theme: 'bov',
    cols: [
      { l: 'Alcatra', c: '#991b1b', cm: 60, s: 'Porta 1 · A' },
      { l: 'Fralda', c: '#1e3a8a', cm: 60, s: 'Porta 1 · B' },
      { l: 'Acém', c: '#92400e', cm: 60, s: 'Porta 2 · A' },
    ],
    rows: [
      { n: 'Linha 1', s: 'Topo', b: 0 },
      { n: 'Linha 2', s: 'Base', b: 1 },
    ],
    cells: [
      [
        ['Miolo de Alcatra', '4318', 'B-3'],
        ['Fraldinha Especial', 'CRIAR*', 'B-4'],
        ['Pão de Alho', 'EAN*', 'PCT'],
      ],
      [
        ['Picanha Vácuo', '1042', 'VÁC'],
        ['Costela Minga', '---', 'VÁC'],
        ['Vazio', '---', 'VÁC'],
      ],
    ],
    info: [],
    ...overrides,
  };
}

function makeBoardSet(pbBoard: BoardData): Record<BoardKey, BoardData> {
  return {
    pa: makeSampleBoard({
      title: 'Prancha A',
      theme: 'pa',
      cols: [{ l: 'Aves', c: '#1e3a8a', cm: 60, s: 'Col 1' }],
      rows: [{ n: 'Linha 1', s: 'Topo', b: 0 }],
      cells: [[['Filé de Peito', '805', 'B-3']]],
    }),
    pb: pbBoard,
    bov: pbBoard,
    sui: makeSampleBoard({
      title: 'Suínos',
      theme: 'sui',
      cols: [{ l: 'Suínos', c: '#991b1b', cm: 60, s: 'Col 1' }],
      rows: [{ n: 'Linha 1', s: 'Topo', b: 0 }],
      cells: [[['Bisteca Suína', '612', 'B-3']]],
    }),
    ave: makeSampleBoard({
      title: 'Aves',
      theme: 'ave',
      cols: [{ l: 'Frango', c: '#166534', cm: 60, s: 'Col 1' }],
      rows: [{ n: 'Linha 1', s: 'Topo', b: 0 }],
      cells: [[['Coxa e Sobrecoxa', '904', 'B-3']]],
    }),
  };
}

test('isCriticalStockQuantity detects ruptura, critical keywords, 0 qty, and < 2 trays while ignoring normal quantities and done statuses', () => {
  assert.equal(isCriticalStockQuantity('', '', 'Ruptura').isCritical, true);
  assert.equal(isCriticalStockQuantity('1 bdj', '', 'Em Aberto').isCritical, true);
  assert.equal(isCriticalStockQuantity('0', '', 'Em Produção').isCritical, true);
  assert.equal(isCriticalStockQuantity('estoque crítico', '', 'Em Aberto').isCritical, true);
  assert.equal(isCriticalStockQuantity('', 'zerado', 'Pendente').isCritical, true);

  assert.equal(isCriticalStockQuantity('4 bdj', '', 'Em Aberto').isCritical, false);
  assert.equal(isCriticalStockQuantity('12 kg', '', 'Em Produção').isCritical, false);
  assert.equal(isCriticalStockQuantity('1.5 kg', '', 'Em Aberto').isCritical, false);
  assert.equal(isCriticalStockQuantity('1 bdj', '', 'Conferido').isCritical, false);
  assert.equal(isCriticalStockQuantity('0', '', 'Abastecido').isCritical, false);
});

test('evaluateBoardCellAlerts detects pending codes (excluding EAN*) and critical stock from osTasks in real time', () => {
  const board = makeSampleBoard();
  const osTasks: OSTask[] = [
    {
      id: 't1',
      zone: 'Porta 1 · A',
      code: '4318',
      name: 'Miolo de Alcatra',
      tray: 'B-3',
      fronts: 1,
      meta: '',
      resp: '',
      status: 'Ruptura',
    },
    {
      id: 't2',
      zone: 'Porta 1 · B',
      code: 'CRIAR*',
      name: 'Fraldinha Especial',
      tray: 'B-4',
      fronts: 1,
      meta: '1 bdj',
      resp: '',
      status: 'Em Aberto',
    },
  ];

  const report = evaluateBoardCellAlerts(board, osTasks);

  // Critical stock: Miolo de Alcatra (Ruptura) + Fraldinha Especial (1 bdj) = 2
  assert.equal(report.criticalStockCount, 2);
  // Pending codes: Fraldinha Especial (CRIAR*) + Costela Minga (---) = 2; EAN* is exempt; Vazio is unoccupied
  assert.equal(report.pendingCodeCount, 2);
  // Both: Fraldinha Especial
  assert.equal(report.bothCount, 1);
  assert.equal(report.totalAlertSlots, 3);

  const alcatraAlert = report.byCoordKey.get(coordKey(0, 0));
  assert.ok(alcatraAlert);
  assert.equal(alcatraAlert.criticalStock, true);
  assert.equal(alcatraAlert.pendingCode, false);

  const fraldaAlert = report.byCoordKey.get(coordKey(0, 1));
  assert.ok(fraldaAlert);
  assert.equal(fraldaAlert.criticalStock, true);
  assert.equal(fraldaAlert.pendingCode, true);
  assert.equal(fraldaAlert.severity, 'critical');

  // EAN* cell should NOT alert
  assert.equal(report.byCoordKey.get(coordKey(0, 2)), undefined);
  // Unoccupied Vazio cell should NOT alert
  assert.equal(report.byCoordKey.get(coordKey(1, 2)), undefined);

  assert.equal(
    report.criticalCutKeys.has(buildAlertCutKey('4318', 'Miolo de Alcatra', 'B-3')),
    true
  );
});

test('evaluateButcherTaskAlert and summarizeButcherListAlerts summarize critical stock and pending codes accurately', () => {
  const board = makeSampleBoard();
  const osTasks: OSTask[] = [
    {
      id: 't1',
      zone: 'Porta 1 · A',
      code: '4318',
      name: 'Miolo de Alcatra',
      tray: 'B-3',
      fronts: 1,
      meta: '',
      resp: '',
      status: 'Ruptura',
    },
    {
      id: 't2',
      zone: 'Porta 2 · A',
      code: '1042',
      name: 'Picanha Vácuo',
      tray: 'VÁC',
      fronts: 1,
      meta: '',
      producedQty: '1 bdj',
      resp: '',
      status: 'Em Aberto',
    },
  ];

  const taskMap = buildButcherTaskMap(board, osTasks, {
    num: 'OS-1',
    date: '2026-12-27',
    shift: 'Manhã',
    gerente: '',
    pereciveis: '',
    encarregado: '',
    acougueiro: '',
    obs: '',
  });

  const summary = summarizeButcherListAlerts(taskMap);
  assert.equal(summary.criticalStockCount, 2);
  assert.equal(summary.rupturaCount, 1);
  assert.equal(summary.lowStockCount, 1);
  assert.equal(summary.pendingCodeCount, 2); // CRIAR* and ---
  assert.equal(summary.totalAlertTasks, 4);

  const single = evaluateButcherTaskAlert({
    code: 'CRIAR*',
    status: 'Em Aberto',
    producedQty: '',
    meta: '',
    needsCodeAttention: true,
  });
  assert.equal(single.pendingCode, true);
  assert.equal(single.criticalStock, false);
  assert.equal(single.severity, 'warning');
});

test('collectActiveBoardsCriticalAlerts consolidates critical stock across active boards, avoids bov duplication when synced, and captures unplaced tasks', () => {
  const pbBoard = makeSampleBoard({
    cells: [
      [
        ['Miolo de Alcatra', '4318', 'B-3'],
        ['Miolo de Alcatra', '4318', 'B-3'],
        ['Pão de Alho', 'EAN*', 'PCT'],
      ],
      [
        ['Picanha Vácuo', '1042', 'VÁC'],
        ['Costela Minga', '---', 'VÁC'],
        ['Vazio', '---', 'VÁC'],
      ],
    ],
  });
  const boards = makeBoardSet(pbBoard);
  const osTasks: OSTask[] = [
    {
      id: 't1',
      zone: 'Porta 1 · A',
      code: '4318',
      name: 'Miolo de Alcatra',
      tray: 'B-3',
      fronts: 2,
      meta: '',
      resp: '',
      status: 'Ruptura',
    },
    {
      id: 't2',
      zone: 'Prancha A',
      code: '805',
      name: 'Filé de Peito',
      tray: 'B-3',
      fronts: 1,
      meta: '1 bdj',
      resp: '',
      status: 'Em Aberto',
    },
    {
      id: 't3',
      zone: 'Avulso',
      code: '9999',
      name: 'Cupim Especial',
      tray: 'VÁC',
      fronts: 1,
      meta: '',
      resp: '',
      status: 'Ruptura',
    },
  ];

  // bovSyncWithPb = true: 4 active boards (pa, pb, sui, ave)
  const syncedReport = collectActiveBoardsCriticalAlerts(boards, osTasks, { bovSyncWithPb: true });
  assert.equal(syncedReport.activeBoards.length, 4);
  assert.equal(syncedReport.criticalItems.length, 2); // 1 in pa (805) + 1 grouped in pb (4318, 2 fronts)
  assert.equal(syncedReport.totalCriticalFronts, 3); // 1 in pa + 2 in pb
  assert.equal(syncedReport.unplacedCriticalTasks.length, 1);
  assert.equal(syncedReport.unplacedCriticalTasks[0].code, '9999');
  assert.equal(syncedReport.totalCriticalItems, 3);
  assert.equal(syncedReport.totalCriticalBoards, 2);

  const pbGrouped = syncedReport.criticalItems.find((i) => i.boardKey === 'pb');
  assert.ok(pbGrouped);
  assert.equal(pbGrouped.fronts, 2);
  assert.equal(pbGrouped.positions.length, 2);

  // bovSyncWithPb = false: 5 active boards (includes bov separately)
  const splitReport = collectActiveBoardsCriticalAlerts(boards, osTasks, { bovSyncWithPb: false });
  assert.equal(splitReport.activeBoards.length, 5);
  assert.equal(splitReport.criticalItems.length, 3);
});

test('lookupProductByCodeQuery resolves exact and prefix PLU codes across catalog and active boards with stock status', () => {
  const pbBoard = makeSampleBoard({
    cells: [
      [
        ['Bife Mignon', '5123', 'B-3'],
        ['Fraldinha Especial', 'CRIAR*', 'B-4'],
        ['Pão de Alho', 'EAN*', 'PCT'],
      ],
      [
        ['Picanha Vácuo', '1042', 'VÁC'],
        ['Costela Minga', '---', 'VÁC'],
        ['Vazio', '---', 'VÁC'],
      ],
    ],
  });
  const boards = makeBoardSet(pbBoard);
  const catalog: CatalogItem[] = [
    { c: '5123', n: 'Bife Filé Mignon', t: 'B-3', p: 'Bovinos' },
    { c: '5124', n: 'Filé Mignon Peça', t: 'VÁC', p: 'Bovinos' },
    { c: '805', n: 'Filé de Peito', t: 'B-3', p: 'Aves' },
    { c: '7777', n: 'Maminha Grill', t: 'VÁC', p: 'Bovinos' },
  ];
  const osTasks: OSTask[] = [
    {
      id: 't-mignon',
      zone: 'Porta 1 · A',
      code: '5123',
      name: 'Bife Mignon',
      tray: 'B-3',
      fronts: 1,
      meta: '',
      resp: '',
      status: 'Ruptura',
    },
  ];

  // Exact code match even when board abbreviation differs from catalog name
  const exactMatches = lookupProductByCodeQuery('5123', catalog, boards, osTasks);
  assert.equal(exactMatches.length, 1);
  assert.equal(exactMatches[0].code, '5123');
  assert.equal(exactMatches[0].name, 'Bife Filé Mignon');
  assert.equal(exactMatches[0].placements.length, 1);
  assert.equal(exactMatches[0].placements[0].boardKey, 'pb');
  assert.equal(exactMatches[0].criticalStock, true);

  // Prefix code search returns 5123 and 5124 ordered with 512 first
  const prefixMatches = lookupProductByCodeQuery('512', catalog, boards, osTasks);
  assert.equal(prefixMatches.length, 2);

  // Catalog-only code with no placement on boards
  const unplaced = lookupProductByCodeQuery('7777', catalog, boards, osTasks);
  assert.equal(unplaced.length, 1);
  assert.equal(unplaced[0].source, 'catalog');
  assert.equal(unplaced[0].placements.length, 0);

  // Board-only code not in catalog
  const boardOnly = lookupProductByCodeQuery('904', catalog, boards, osTasks);
  assert.equal(boardOnly.length, 1);
  assert.equal(boardOnly[0].source, 'board');
  assert.equal(boardOnly[0].placements[0].boardKey, 'ave');
});

