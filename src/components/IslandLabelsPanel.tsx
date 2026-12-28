import React, { useMemo, useState } from 'react';
import { IslandUnit, StoreInfo } from '../types';
import {
  ADONAI_LION_SVG_DATA_URI,
  BOUTIQUE_CREST_ASSET_PATH,
  TRAY_TYPES_ORDER,
} from '../utils/doorLabels';
import {
  buildStandaloneIslandLabelsHtml,
  buildSynchronizedIslandLabels,
  expandIslandLabelsForPrint,
  IslandLabelZoneFilter,
  paginateIslandLabelsForA4,
} from '../utils/islandLabels';
import { cleanIslandDisplayTitle, getIslandNumber } from '../utils/islands';
import { getSectorContrastText } from '../utils/sectorColors';

interface IslandLabelsPanelProps {
  store: StoreInfo;
  islands: IslandUnit[];
  crestSrc?: string | null;
  initialIslandFilter?: string;
  pdfGenerating?: boolean;
  onBackToMap: () => void;
  onPrint: () => void;
  onExportPdf: () => void;
  onNotify?: (msg: string) => void;
}

const ZONE_OPTIONS: Array<{ key: IslandLabelZoneFilter; label: string }> = [
  { key: 'all', label: 'Todas as Zonas' },
  { key: 'cab_1', label: 'Cabeça C' },
  { key: 'lado_a', label: 'Lado A' },
  { key: 'lado_b', label: 'Lado B' },
  { key: 'cab_2', label: 'Cabeça D' },
  { key: 'aerea', label: 'Prateleira PA' },
  { key: 'aerea_b', label: 'Prateleira PB' },
];

type IslandLogoMode = 'lion' | 'boutique' | 'crest';

export const IslandLabelsPanel: React.FC<IslandLabelsPanelProps> = ({
  store,
  islands,
  crestSrc,
  initialIslandFilter = 'all',
  pdfGenerating = false,
  onBackToMap,
  onPrint,
  onExportPdf,
  onNotify,
}) => {
  const [islandFilterId, setIslandFilterId] = useState<string>(initialIslandFilter);
  const [zoneFilter, setZoneFilter] = useState<IslandLabelZoneFilter>('all');
  const [trayFilter, setTrayFilter] = useState<string>('all');
  const [onlyPendingCode, setOnlyPendingCode] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [showTablePanel, setShowTablePanel] = useState<boolean>(true);
  const [qtyOverrides, setQtyOverrides] = useState<Record<string, number>>({});
  const [logoMode, setLogoMode] = useState<IslandLogoMode>(crestSrc ? 'crest' : 'lion');

  const resolvedLogoSrc = useMemo(() => {
    if (logoMode === 'crest' && crestSrc) return crestSrc;
    if (logoMode === 'boutique') return BOUTIQUE_CREST_ASSET_PATH;
    return ADONAI_LION_SVG_DATA_URI;
  }, [logoMode, crestSrc]);

  const summary = useMemo(
    () =>
      buildSynchronizedIslandLabels({
        islands,
        islandFilterId,
        zoneFilter,
        trayFilter,
        onlyPendingCode,
        searchQuery,
        qtyOverrides,
      }),
    [islands, islandFilterId, zoneFilter, trayFilter, onlyPendingCode, searchQuery, qtyOverrides]
  );

  const expandedLabels = useMemo(
    () => expandIslandLabelsForPrint(summary.items),
    [summary.items]
  );
  const a4Pages = useMemo(() => paginateIslandLabelsForA4(expandedLabels), [expandedLabels]);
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
    const filterIsland =
      islandFilterId !== 'all' ? islands.find((i) => i.id === islandFilterId) : undefined;
    const subtitle = filterIsland
      ? `Ilha ${String(getIslandNumber(filterIsland, 0)).padStart(2, '0')} — ${cleanIslandDisplayTitle(filterIsland.title)}`
      : `Todas as Ilhas (${summary.islandCount})`;
    const html = buildStandaloneIslandLabelsHtml({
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
    a.download = `etiquetas-ilhas-${safeStore}.html`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
    onNotify?.(`💾 HTML A4 baixado com ${expandedLabels.length} etiqueta(s) das Ilhas!`);
  };

  return (
    <div className="labels-sheet is-island-labels-sheet" data-testid="island-labels-panel">
      <section className="labels-controls no-print">
        <div className="island-labels-head">
          <div className="island-labels-head-left">
            <button type="button" className="btn" onClick={onBackToMap}>
              ← Voltar ao Mapa das Ilhas
            </button>
            <div>
              <h2 className="island-labels-title">🏷️ Etiquetas das Ilhas — A4 (98 × 26 mm)</h2>
              <p className="island-labels-sub">
                Sincronizado automaticamente com o Mapa de Ilhas • <strong>{store.name}</strong>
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
          💡 <strong>Dica prática:</strong> em ilhas refrigeradas/congeladas, use{' '}
          <strong>porta-etiqueta protegido</strong> ou <strong>papel adesivo sintético (BOPP)</strong>{' '}
          para evitar que a umidade apague os códigos.
        </div>

        <div className="island-labels-filters">
          <select
            value={islandFilterId}
            onChange={(e) => setIslandFilterId(e.target.value)}
            aria-label="Filtrar por ilha"
          >
            <option value="all">🧊 Todas as Ilhas ({islands.length})</option>
            {islands.map((isl, idx) => {
              const num = getIslandNumber(isl, idx);
              const title = cleanIslandDisplayTitle(isl.title) || `Ilha ${num}`;
              return (
                <option key={isl.id} value={isl.id}>
                  Ilha {String(num).padStart(2, '0')} — {title} ({isl.items.length})
                </option>
              );
            })}
          </select>

          <select
            value={zoneFilter}
            onChange={(e) => setZoneFilter(e.target.value as IslandLabelZoneFilter)}
            aria-label="Filtrar por zona da ilha"
          >
            {ZONE_OPTIONS.map((opt) => (
              <option key={opt.key} value={opt.key}>
                {opt.label}
              </option>
            ))}
          </select>

          <select
            value={trayFilter}
            onChange={(e) => setTrayFilter(e.target.value)}
            aria-label="Filtrar por embalagem"
          >
            <option value="all">Todas as Embalagens</option>
            {TRAY_TYPES_ORDER.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>

          <select
            value={logoMode}
            onChange={(e) => setLogoMode(e.target.value as IslandLogoMode)}
            aria-label="Escolher logo da etiqueta"
          >
            {crestSrc && <option value="crest">🦁 Brasão da Loja</option>}
            <option value="lion">🛡️ Leão Adonai</option>
            <option value="boutique">⭐ Selo Boutique</option>
          </select>

          {summary.pendingCodeCount > 0 || onlyPendingCode ? (
            <button
              type="button"
              className={`btn ${onlyPendingCode ? 'btn-warn' : ''}`}
              onClick={() => setOnlyPendingCode((v) => !v)}
            >
              ⚠ Só s/ código ({summary.pendingCodeCount})
            </button>
          ) : null}
        </div>

        <div className="labels-kpi-strip">
          <div className="labels-kpi-box">
            <span>ILHAS</span>
            <strong>{summary.islandCount}</strong>
          </div>
          <div className="labels-kpi-box">
            <span>PRODUTOS</span>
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
            placeholder="🔎 Filtrar produto, código ou posição (ex: I01, A1.1, PA2)..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            aria-label="Filtrar etiquetas das ilhas"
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
                  <th>Ilha / Zona</th>
                  <th>Produto (Etiqueta)</th>
                  <th>Cód.</th>
                  <th>Emb.</th>
                  <th>Qtd. / Meta</th>
                  <th>Cópias</th>
                </tr>
              </thead>
              <tbody>
                {summary.items.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <span
                        className="island-lbl-pos-badge"
                        style={{
                          backgroundColor: item.islandColor,
                          color: getSectorContrastText(item.islandColor),
                        }}
                      >
                        {item.shortAddress}
                      </span>
                    </td>
                    <td>
                      <strong>Ilha {String(item.islandNumber).padStart(2, '0')}</strong>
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
                      <span className={`tray-badge ${item.tray}`}>{item.tray}</span>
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
                      Nenhum produto encontrado nas Ilhas para este filtro.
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
      <div className="canaleta-pages-stage is-island-labels-stage" data-testid="island-labels-stage">
        {a4Pages.length === 0 ? (
          <div className="canaleta-empty-state">
            Nenhuma etiqueta das Ilhas disponível. Adicione produtos no Mapa de Ilhas ou ajuste os filtros acima.
          </div>
        ) : (
          a4Pages.map((pageLabels, pageIdx) => (
            <section
              key={`island-a4-page-${pageIdx}`}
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
                      style={{ borderLeft: `3.5px solid ${lbl.islandColor}` }}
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
                              backgroundColor: lbl.islandColor,
                              color: getSectorContrastText(lbl.islandColor),
                            }}
                          >
                            {lbl.shortAddress}
                          </span>
                          <span className="island-lbl-island-name">
                            Ilha {String(lbl.islandNumber).padStart(2, '0')} · {lbl.islandTitle}
                          </span>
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
                            <span className="canaleta-tray is-island-tray">{lbl.tray}</span>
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
