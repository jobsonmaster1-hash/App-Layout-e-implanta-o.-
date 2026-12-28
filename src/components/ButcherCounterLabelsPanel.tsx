import React, { useMemo, useState } from 'react';
import { ButcherCounterData, StoreInfo } from '../types';
import {
  buildStandaloneCounterLabelsHtml,
  buildSynchronizedCounterLabels,
  CounterLabelZoneFilter,
  expandCounterLabelsForPrint,
  paginateCounterLabelsForA4,
} from '../utils/butcherCounterLabels';
import {
  ADONAI_LION_SVG_DATA_URI,
  BOUTIQUE_CREST_ASSET_PATH,
} from '../utils/doorLabels';
import { getSectorContrastText } from '../utils/sectorColors';

interface ButcherCounterLabelsPanelProps {
  store: StoreInfo;
  counter: ButcherCounterData;
  crestSrc?: string | null;
  initialModuleFilter?: string;
  pdfGenerating?: boolean;
  onBackToCounter: () => void;
  onPrint: () => void;
  onExportPdf: () => void;
  onNotify?: (msg: string) => void;
}

const ZONE_OPTIONS: Array<{ key: CounterLabelZoneFilter; label: string }> = [
  { key: 'all', label: 'Todas as Zonas' },
  { key: 'tray', label: 'Bandejas (Vitrine)' },
  { key: 'aerial_hook', label: 'Aéreo · Ganchos' },
  { key: 'aerial_base', label: 'Aéreo · Base' },
  { key: 'corner_hook', label: 'Lateral 45° · Ganchos' },
  { key: 'corner_base', label: 'Lateral 45° · Base Bovinos' },
  { key: 'acrylic_section', label: 'Acrílicos Inferiores (Todos)' },
  { key: 'lateral_hook', label: '2º+ Mód. Lateral · Ganchos' },
  { key: 'lateral_base', label: '2º+ Mód. Lateral · Base' },
  { key: 'lateral_acrylic', label: '2º+ Mód. Lateral · Acrílicos' },
];

type LogoMode = 'lion' | 'boutique' | 'crest';

export const ButcherCounterLabelsPanel: React.FC<ButcherCounterLabelsPanelProps> = ({
  store,
  counter,
  crestSrc,
  initialModuleFilter = 'all',
  pdfGenerating = false,
  onBackToCounter,
  onPrint,
  onExportPdf,
  onNotify,
}) => {
  const [moduleFilterId, setModuleFilterId] = useState<string>(initialModuleFilter);
  const [zoneFilter, setZoneFilter] = useState<CounterLabelZoneFilter>('all');
  const [onlyPendingCode, setOnlyPendingCode] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [showTablePanel, setShowTablePanel] = useState<boolean>(true);
  const [qtyOverrides, setQtyOverrides] = useState<Record<string, number>>({});
  const [logoMode, setLogoMode] = useState<LogoMode>(crestSrc ? 'crest' : 'lion');

  const resolvedLogoSrc = useMemo(() => {
    if (logoMode === 'crest' && crestSrc) return crestSrc;
    if (logoMode === 'boutique') return BOUTIQUE_CREST_ASSET_PATH;
    return ADONAI_LION_SVG_DATA_URI;
  }, [logoMode, crestSrc]);

  const effectiveModuleFilterId = useMemo(
    () =>
      moduleFilterId === 'all' || counter.modules.some((m) => m.id === moduleFilterId)
        ? moduleFilterId
        : 'all',
    [counter.modules, moduleFilterId]
  );

  const summary = useMemo(
    () =>
      buildSynchronizedCounterLabels({
        counter,
        zoneFilter,
        moduleFilterId: effectiveModuleFilterId,
        onlyPendingCode,
        searchQuery,
        qtyOverrides,
      }),
    [counter, zoneFilter, effectiveModuleFilterId, onlyPendingCode, searchQuery, qtyOverrides]
  );

  const expandedLabels = useMemo(
    () => expandCounterLabelsForPrint(summary.items),
    [summary.items]
  );
  const a4Pages = useMemo(
    () => paginateCounterLabelsForA4(expandedLabels),
    [expandedLabels]
  );
  const manualOverrideCount = Object.keys(qtyOverrides).length;

  const adjustCount = (itemId: string, current: number, delta: number) => {
    const next = Math.max(0, Math.min(50, Math.round(current + delta)));
    setQtyOverrides((prev) => {
      if (next === 1) {
        const copy = { ...prev };
        delete copy[itemId];
        return copy;
      }
      return { ...prev, [itemId]: next };
    });
  };

  const setCount = (itemId: string, raw: string) => {
    const parsed = parseInt(raw, 10);
    if (!Number.isFinite(parsed)) return;
    const clamped = Math.max(0, Math.min(50, parsed));
    setQtyOverrides((prev) => {
      if (clamped === 1) {
        const copy = { ...prev };
        delete copy[itemId];
        return copy;
      }
      return { ...prev, [itemId]: clamped };
    });
  };

  const handleDownloadHtml = () => {
    if (expandedLabels.length === 0) {
      onNotify?.('⚠️ Nenhuma etiqueta selecionada para exportar.');
      return;
    }
    const mod =
      effectiveModuleFilterId !== 'all'
        ? counter.modules.find((m) => m.id === effectiveModuleFilterId)
        : undefined;
    const subtitle = mod ? mod.title : counter.title;
    const html = buildStandaloneCounterLabelsHtml({
      storeName: store.name,
      subtitle,
      labels: expandedLabels,
      logoSrc: resolvedLogoSrc,
    });
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const safeStore = store.id.replace(/[^a-z0-9_-]/gi, '').toLowerCase() || 'loja';
    a.href = url;
    a.download = `etiquetas-balcao-${safeStore}.html`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
    onNotify?.(`💾 HTML A4 baixado com ${expandedLabels.length} etiqueta(s) do Balcão!`);
  };

  return (
    <div className="labels-sheet is-island-labels-sheet" data-testid="counter-labels-panel">
      <section className="labels-controls no-print">
        <div className="island-labels-head">
          <div className="island-labels-head-left">
            <button type="button" className="btn" onClick={onBackToCounter}>
              ← Voltar ao Balcão de Açougue
            </button>
            <div>
              <h2 className="island-labels-title">🏷️ Etiquetas do Balcão — A4 (98 × 26 mm)</h2>
              <p className="island-labels-sub">
                Sincronizado automaticamente com o Balcão de Açougue • <strong>{store.name}</strong>
              </p>
            </div>
          </div>
          <div className="island-labels-head-actions">
            <button type="button" className="btn btn-green" onClick={onPrint}>
              🖨️ Imprimir A4
            </button>
            <button
              type="button"
              className="btn btn-gold"
              onClick={handleDownloadHtml}
              disabled={expandedLabels.length === 0}
            >
              💾 Baixar HTML A4
            </button>
            <button
              type="button"
              className="btn btn-pa"
              onClick={onExportPdf}
              disabled={pdfGenerating || expandedLabels.length === 0}
            >
              {pdfGenerating ? '⏳ Gerando PDF...' : '📄 Baixar PDF'}
            </button>
          </div>
        </div>

        <div className="island-labels-tip">
          💡 <strong>Dica operacional:</strong> imprima em <strong>papel adesivo sintético (BOPP)</strong>{' '}
          ou utilize <strong>porta-etiquetas em acrílico</strong> na frente das bandejas para resistir à umidade da vitrine.
        </div>

        <div className="island-labels-filters">
          <select
            value={effectiveModuleFilterId}
            onChange={(e) => setModuleFilterId(e.target.value)}
            aria-label="Filtrar por módulo do balcão"
          >
            <option value="all">🏪 Balcão Completo (Aéreo + Vitrine + 45°)</option>
            {counter.modules.map((m, idx) => (
              <option key={m.id} value={m.id}>
                M{idx + 1} — {m.title} ({Object.keys(m.trays).length}/{m.cols * m.rows})
              </option>
            ))}
          </select>

          <select
            value={zoneFilter}
            onChange={(e) => setZoneFilter(e.target.value as CounterLabelZoneFilter)}
            aria-label="Filtrar por zona do balcão"
          >
            {ZONE_OPTIONS.map((opt) => (
              <option key={opt.key} value={opt.key}>
                {opt.label}
              </option>
            ))}
          </select>

          <select
            value={logoMode}
            onChange={(e) => setLogoMode(e.target.value as LogoMode)}
            aria-label="Escolher logo da etiqueta"
          >
            {crestSrc && <option value="crest">🦁 Brasão da Loja</option>}
            <option value="lion">🛡️ Leão Adonai</option>
            <option value="boutique">⭐ Selo Boutique</option>
          </select>

          {(summary.pendingCodeCount > 0 || onlyPendingCode) && (
            <button
              type="button"
              className={`btn ${onlyPendingCode ? 'btn-warn' : ''}`}
              onClick={() => setOnlyPendingCode((v) => !v)}
            >
              ⚠ Só s/ código ({summary.pendingCodeCount})
            </button>
          )}
        </div>

        <div className="labels-kpi-strip">
          <div className="labels-kpi-box">
            <span>MÓDULOS</span>
            <strong>{counter.modules.length}</strong>
          </div>
          <div className="labels-kpi-box">
            <span>ITENS MAPEADOS</span>
            <strong>{summary.totalItems}</strong>
          </div>
          <div className={`labels-kpi-box ${summary.pendingCodeCount > 0 ? 'is-warn' : ''}`}>
            <span>CÓD. PENDENTES</span>
            <strong>{summary.pendingCodeCount}</strong>
          </div>
          <div className="labels-kpi-box highlight">
            <span>ETIQUETAS GERADAS</span>
            <strong>{expandedLabels.length}</strong>
            <small>{a4Pages.length} folha(s) A4 (2×10 = 20/pág)</small>
          </div>
        </div>

        <div className="labels-table-toolbar">
          <input
            type="search"
            className="labels-filter-input"
            placeholder="🔎 Filtrar corte, código, embalagem ou posição (ex: M1, L1C2, 45°)..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            aria-label="Filtrar etiquetas do balcão"
          />
          <div className="bar-group">
            {manualOverrideCount > 0 && (
              <button
                type="button"
                className="btn btn-warn"
                onClick={() => setQtyOverrides({})}
              >
                🔄 Voltar p/ 1 cópia ({manualOverrideCount})
              </button>
            )}
            <button
              type="button"
              className="btn"
              onClick={() => setShowTablePanel((v) => !v)}
            >
              {showTablePanel ? '▲ Ocultar Grade' : '▼ Editar Cópias'}
            </button>
          </div>
        </div>

        {showTablePanel && (
          <div className="labels-audit-wrap">
            <table className="labels-audit-table">
              <thead>
                <tr>
                  <th>Endereço</th>
                  <th>Setor / Módulo</th>
                  <th>Produto (Etiqueta)</th>
                  <th>Cód.</th>
                  <th>Tipo</th>
                  <th>Qtd. / Meta</th>
                  <th>Cópias</th>
                </tr>
              </thead>
              <tbody>
                {summary.items.map((item) => (
                  <tr key={`${item.shortAddress}_${item.id}`}>
                    <td>
                      <span
                        className="island-lbl-pos-badge"
                        style={{
                          backgroundColor: item.color,
                          color: getSectorContrastText(item.color),
                        }}
                      >
                        {item.shortAddress}
                      </span>
                    </td>
                    <td>
                      <strong>{item.groupTitle}</strong>
                      <div className="labels-meta-hint">{item.zoneLabel}</div>
                    </td>
                    <td>
                      <strong>{item.name}</strong>
                    </td>
                    <td>
                      <span className={item.isPendingCode ? 'island-lbl-pending' : ''}>
                        {item.code}
                      </span>
                    </td>
                    <td>
                      <span className="counter-pack-chip">{item.packaging}</span>
                    </td>
                    <td>{item.qty || '—'}</td>
                    <td>
                      <div className="labels-qty-stepper">
                        <button
                          type="button"
                          className="btn"
                          onClick={() => adjustCount(item.id, item.effectiveCount, -1)}
                          aria-label={`Diminuir cópias de ${item.name}`}
                        >
                          −
                        </button>
                        <input
                          type="number"
                          min={0}
                          max={50}
                          value={item.effectiveCount}
                          onChange={(e) => setCount(item.id, e.target.value)}
                          aria-label={`Número de cópias para ${item.name}`}
                        />
                        <button
                          type="button"
                          className="btn"
                          onClick={() => adjustCount(item.id, item.effectiveCount, 1)}
                          aria-label={`Aumentar cópias de ${item.name}`}
                        >
                          +
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {summary.items.length === 0 && (
                  <tr>
                    <td colSpan={7} style={{ textAlign: 'center', color: '#64748b', padding: 16 }}>
                      Nenhum produto encontrado no Balcão para este filtro.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <div className="mobile-swipe-hint no-print" aria-hidden="true">
        ↔ Deslize lateralmente para conferir a folha A4 completa (98 × 26 mm)
      </div>
      <div className="canaleta-pages-stage is-island-labels-stage" data-testid="counter-labels-stage">
        {a4Pages.length === 0 ? (
          <div className="canaleta-empty-state">
            Nenhuma etiqueta do Balcão disponível. Adicione cortes no Balcão ou ajuste os filtros acima.
          </div>
        ) : (
          a4Pages.map((pageLabels, pageIdx) => (
            <section
              key={`counter-a4-page-${pageIdx}`}
              className="canaleta-a4-page"
              aria-label={`Folha A4 ${pageIdx + 1} de ${a4Pages.length}`}
            >
              <div className="canaleta-page-meta no-print">
                <span>
                  Folha A4 {pageIdx + 1}/{a4Pages.length} • Grade 2 × 10 (98mm × 26mm)
                </span>
                <span>{pageLabels.length} etiqueta(s) nesta folha • Margem 6mm</span>
              </div>
              <div className="canaleta-a4-grid">
                {pageLabels.map((lbl) => (
                  <div key={lbl.uid} className="canaleta-slot">
                    <article
                      className="canaleta-label is-island-label"
                      style={{ borderLeft: `3.5px solid ${lbl.color}` }}
                      aria-label={lbl.name}
                    >
                      <div className="canaleta-logo-wrap is-island-logo">
                        <img src={resolvedLogoSrc} alt="Adonai Supermercados" />
                      </div>
                      <div className="canaleta-content is-island-content">
                        <div className="island-lbl-top-meta">
                          <span
                            className="island-lbl-pos-badge"
                            style={{
                              backgroundColor: lbl.color,
                              color: getSectorContrastText(lbl.color),
                            }}
                          >
                            {lbl.shortAddress}
                          </span>
                          <span className="island-lbl-island-name">{lbl.groupTitle}</span>
                        </div>
                        <div className="canaleta-top is-island-top">
                          <h2 className="canaleta-title is-island-title">{lbl.name}</h2>
                        </div>
                        <div className="canaleta-divider" />
                        <div className="canaleta-bottom is-island-bottom">
                          <span className="canaleta-prep is-island-prep">{lbl.prepNote}</span>
                          <div className="canaleta-code-group">
                            <span
                              className={`canaleta-code is-island-code ${
                                lbl.isPendingCode ? 'is-pending' : ''
                              }`}
                            >
                              Cód. {lbl.code}
                            </span>
                            <span className="canaleta-tray is-island-tray">{lbl.packaging}</span>
                          </div>
                        </div>
                      </div>
                    </article>
                  </div>
                ))}
              </div>
            </section>
          ))
        )}
      </div>
    </div>
  );
};
