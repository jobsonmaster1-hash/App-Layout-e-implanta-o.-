import assert from 'node:assert/strict';
import test from 'node:test';
import * as XLSX from 'xlsx';
import { STORES } from '../data/adonaiData';
import { buildCompletedStoreRecord } from './completedStores';
import { normalizeStoreState } from './storeNormalize';
import {
  buildExportBaseFilename,
  buildWorkbookSheets,
  toPdfSafeText,
} from './workExports';

test('buildWorkbookSheets generates complete sheets for concluded store and network records', () => {
  const store = STORES[0];
  const state = normalizeStoreState(null, store.id);
  const rec = buildCompletedStoreRecord(store, state, 'João Silva', 'Implantação 100% entregue');

  const specs = buildWorkbookSheets(
    {
      store,
      storeState: state,
      completedAt: rec.completedAt,
      completedBy: rec.completedBy,
      notes: rec.notes,
      metrics: rec.metrics,
    },
    [rec]
  );

  const names = specs.map((s) => s.name);
  assert.deepEqual(names, [
    'Resumo Conclusão',
    'Lojas Concluídas',
    'Prancha A',
    'Prancha B',
    `Bifeira ${state.boards.bov.cols.length} Cols`,
    'Suínos',
    'Aves',
    'Ordem de Serviço',
    'Fichas de Corte',
  ]);

  const summary = specs[0].rows;
  assert.ok(summary.some((r) => r[0] === 'Loja' && r[1] === store.name));
  assert.ok(summary.some((r) => r[0] === 'Responsável pela Entrega' && r[1] === 'João Silva'));

  const pbSheet = specs.find((s) => s.name === 'Prancha B')!;
  assert.ok(pbSheet.rows.some((r) => r[0] === 'RESUMO SETORIAL & SORTIMENTO'));
  const gridHeaderRow = pbSheet.rows.find((r) => r[0] === 'Prateleira / Nível');
  assert.ok(gridHeaderRow && gridHeaderRow.length === 1 + state.boards.pb.cols.length);

  const cutSheetSpec = specs.find((s) => s.name === 'Fichas de Corte')!;
  const cutHeader = cutSheetSpec.rows[2];
  assert.ok(cutHeader.includes('Tara (g)'));
  assert.ok(cutHeader.includes('Peso Bruto (g)'));
  assert.equal(cutSheetSpec.colWidths.length, cutHeader.length);

  // Verify SheetJS converts every sheet without throwing
  const wb = XLSX.utils.book_new();
  specs.forEach((spec) => {
    const ws = XLSX.utils.aoa_to_sheet(spec.rows);
    XLSX.utils.book_append_sheet(wb, ws, spec.name.slice(0, 31));
  });
  const out = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
  assert.ok(out.byteLength > 2000);
});

test('buildExportBaseFilename and toPdfSafeText normalize strings cleanly', () => {
  const lojaName = buildExportBaseFilename('jardim_monteiro', 'loja');
  const redeName = buildExportBaseFilename('cachamorra', 'rede');
  assert.match(lojaName, /^adonai_conclusao_jardim_monteiro_\d{4}-\d{2}-\d{2}$/);
  assert.match(redeName, /^adonai_conclusao_rede_\d{4}-\d{2}-\d{2}$/);

  const cleaned = toPdfSafeText('🏆 Conclusão • Seção → Prancha B (São João)');
  assert.equal(cleaned, 'Conclusão - Seção -> Prancha B (São João)');
});
