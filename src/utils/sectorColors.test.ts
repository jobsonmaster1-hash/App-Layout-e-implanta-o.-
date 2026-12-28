import assert from 'node:assert/strict';
import test from 'node:test';
import {
  SECTOR_COLOR_PRESETS,
  buildDoorHeaderStyle,
  collectBoardSectorLegend,
  getSectorContrastText,
  getSectorPresetByColor,
  normalizeSectorHex,
  resolveSectorLabel,
} from './sectorColors';

test('includes distinct Kits Churrasco, Pão de Alho, Queijos / Coalho and Práticos / B-2 classifications', () => {
  const labels = SECTOR_COLOR_PRESETS.map((p) => p.label);
  assert.ok(labels.includes('Kits Churrasco'));
  assert.ok(labels.includes('Pão de Alho'));
  assert.ok(labels.includes('Queijos / Coalho'));
  assert.ok(labels.includes('Especiais B-3'));
  assert.ok(labels.includes('Especiais B-4'));
  assert.ok(labels.includes('Práticos / B-2'));
  assert.ok(labels.includes('Suínos / Embutidos'));

  const hexSet = new Set(SECTOR_COLOR_PRESETS.map((p) => p.hex.toLowerCase()));
  assert.equal(hexSet.size, SECTOR_COLOR_PRESETS.length, 'Every sector preset must have a unique hex color');
});

test('resolves presets and legacy aliases accurately', () => {
  assert.equal(getSectorPresetByColor('#c2410c')?.label, 'Kits Churrasco');
  assert.equal(getSectorPresetByColor('#b45309')?.label, 'Pão de Alho');
  assert.equal(getSectorPresetByColor('#854d0e')?.label, 'Queijos / Coalho');
  assert.equal(getSectorPresetByColor('#0f766e')?.label, 'Especiais B-3');
  assert.equal(getSectorPresetByColor('#6b21a8')?.label, 'Práticos / B-2');
  assert.equal(getSectorPresetByColor('#7f1d1d')?.label, 'Cortes Nobres / Vácuo');
  assert.equal(resolveSectorLabel('#00ffaa', 'Personalizado'), 'Personalizado');
  assert.equal(normalizeSectorHex('#abc'), '#aabbcc');
});

test('calculates accessible text contrast for light and dark sector colors', () => {
  assert.equal(getSectorContrastText('#0e223d'), '#ffffff');
  assert.equal(getSectorContrastText('#111827'), '#ffffff');
  assert.equal(getSectorContrastText('#c2410c'), '#ffffff');
  assert.equal(getSectorContrastText('#0f766e'), '#ffffff');
  assert.equal(getSectorContrastText('#854d0e'), '#ffffff');
  assert.equal(getSectorContrastText('#ca8a04'), '#0f172a');
  assert.equal(getSectorContrastText('#fde047'), '#0f172a');
});

test('builds solid header for single-sector doors and aligned split gradient for dual-sector doors', () => {
  const single = buildDoorHeaderStyle(['#c2410c', '#c2410c']);
  assert.equal(single.background, '#c2410c');
  assert.equal(single.color, '#ffffff');
  assert.deepEqual(single.uniqueColors, ['#c2410c']);

  const dual = buildDoorHeaderStyle(['#b45309', '#854d0e']);
  assert.equal(dual.background, 'linear-gradient(90deg, #b45309 0%, #b45309 50%, #854d0e 50%, #854d0e 100%)');
  assert.equal(dual.color, '#ffffff');
  assert.deepEqual(dual.uniqueColors, ['#b45309', '#854d0e']);
});

test('collects unique sector legend counts in display order', () => {
  const legend = collectBoardSectorLegend([
    { l: 'Pão de Alho', c: '#b45309' },
    { l: 'Queijo Coalho', c: '#854d0e' },
    { l: 'Kits Churrasco', c: '#c2410c' },
    { l: 'Kits Churrasco', c: '#c2410c' },
  ]);

  assert.equal(legend.length, 3);
  assert.deepEqual(
    legend.map((i) => ({ label: i.label, count: i.count })),
    [
      { label: 'Pão de Alho', count: 1 },
      { label: 'Queijos / Coalho', count: 1 },
      { label: 'Kits Churrasco', count: 2 },
    ]
  );
});
