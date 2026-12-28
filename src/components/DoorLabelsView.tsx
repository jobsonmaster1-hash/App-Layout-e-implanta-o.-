import React, { useMemo, useRef, useState } from 'react';
import {
  BoardData,
  BoardKey,
  DoorLabelsConfig,
  LabelOsFilterMode,
  OSTask,
  StoreInfo,
} from '../types';
import { normalizeCatalogSearchText } from '../utils/catalogFilter';
import {
  ADONAI_LION_SVG_DATA_URI,
  BOUTIQUE_CREST_ASSET_PATH,
  buildStandaloneLabelsHtml,
  buildSynchronizedDoorLabels,
  clampTrayCapacity,
  DEFAULT_TRAY_CAPACITIES,
  expandDoorLabelsForPrint,
  LabelSourceMode,
  paginateLabelsForA4,
  resolveDoorHeaderBoard,
  TRAY_TYPES_ORDER,
} from '../utils/doorLabels';
import {
  getOsSourceLabel,
  resolveActiveBoardKeyForOsSource,
} from '../utils/osAlignment';

interface DoorLabelsViewProps {
  board: BoardData;
  activeBoardKey: BoardKey;
  boards: Record<BoardKey, BoardData>;
  store: StoreInfo;
  crestSrc?: string | null;
  config: DoorLabelsConfig;
  osTasks: OSTask[];
  osSource: BoardKey | 'atm';
  bovSyncWithPb: boolean;
  pdfGenerating?: boolean;
  onConfigChange: (next: DoorLabelsConfig) => void;
  onBack: () => void;
  onGoToBoard?: (key: BoardKey) => void;
  onGoToOS?: () => void;
  onGoToButcherList?: () => void;
  onPrint: () => void;
  onExportPdf: () => void;
  onShowToast?: (msg: string) => void;
}

const SOURCE_OPTIONS: Array<{ key: LabelSourceMode; label: string }> = [
  { key: 'pb', label: '🥩 Prancha B (Bifeira)' },
  { key: 'bov', label: '🐂 Bifeira Padrão' },
  { key: 'pa', label: '📏 Prancha A' },
  { key: 'sui', label: '🐷 Suínos' },
  { key: 'ave', label: '🐔 Aves' },
  { key: 'all', label: '🏪 Loja Completa' },
  { key: 'boutique25', label: '⭐ Modelo Boutique (25 Cortes)' },
];

const OS_STATUS_BADGE_MAP: Record<
  OSTask['status'],
  { label: string; toneClass: string }
> = {
  Ruptura: { label: '🔴 Ruptura', toneClass: 'is-ruptura' },
  'Em Produção': { label: '🔪 Em Produção', toneClass: 'is-prod' },
  Pendente: { label: '⏳ Pendente', toneClass: 'is-pending' },
  Abastecido: { label: '📦 Abastecido', toneClass: 'is-stocked' },
  Conferido: { label: '✅ Conferido', toneClass: 'is-done' },
  'Em Aberto': { label: '⬜ Em Aberto', toneClass: 'is-open' },
};

export const DoorLabelsView: React.FC<DoorLabelsViewProps> = ({
  boards,
  store,
  crestSrc,
  config,
  osTasks,
  osSource,
  bovSyncWithPb,
  pdfGenerating = false,
  onConfigChange,
  onBack,
  onGoToBoard,
  onGoToOS,
  onGoToButcherList,
  onPrint,
  onExportPdf,
  onShowToast,
}) => {
  const [labelViewTab, setLabelViewTab] = useState<'canaleta' | 'doors'>('canaleta');
  const [searchFilter, setSearchFilter] = useState('');
  const [showTablePanel, setShowTablePanel] = useState(true);
  const logoUploadRef = useRef<HTMLInputElement | null>(null);

  const sourceMode = config.sourceMode;
  const quantityMode = config.quantityMode;
  const trayCapacities = config.trayCapacities || DEFAULT_TRAY_CAPACITIES;
  const customOverrides = config.customOverrides || {};
  const prepOverrides = config.prepOverrides || {};
  const logoMode = config.logoMode;
  const customLogoSrc = config.customLogoSrc || null;
  const osFilterMode: LabelOsFilterMode = config.osFilterMode || 'all';

  const updateConfig = (patch: Partial<DoorLabelsConfig>) => {
    onConfigChange({
      ...config,
      ...patch,
    });
  };

  const summary = useMemo(
    () =>
      buildSynchronizedDoorLabels({
        boards,
        sourceMode,
        quantityMode,
        trayCapacities,
        customOverrides,
        prepOverrides,
        bovSyncWithPb,
        osTasks,
        osFilterMode,
      }),
    [
      boards,
      sourceMode,
      quantityMode,
      trayCapacities,
      customOverrides,
      prepOverrides,
      bovSyncWithPb,
      osTasks,
      osFilterMode,
    ]
  );

  const filteredItems = useMemo(() => {
    const q = normalizeCatalogSearchText(searchFilter);
    if (!q) return summary.items;
    return summary.items.filter(
      (item) =>
        normalizeCatalogSearchText(item.name).includes(q) ||
        normalizeCatalogSearchText(item.code).includes(q) ||
        normalizeCatalogSearchText(item.tray).includes(q) ||
        normalizeCatalogSearchText(item.zoneLabel).includes(q) ||
        normalizeCatalogSearchText(item.osStatus || '').includes(q)
    );
  }, [summary.items, searchFilter]);

  const expandedLabels = useMemo(
    () => expandDoorLabelsForPrint(filteredItems),
    [filteredItems]
  );
  const a4Pages = useMemo(() => paginateLabelsForA4(expandedLabels), [expandedLabels]);

  const resolvedLogoSrc = useMemo(() => {
    if (logoMode === 'custom' && customLogoSrc) return customLogoSrc;
    if (logoMode === 'crest' && crestSrc) return crestSrc;
    if (logoMode === 'lion') return ADONAI_LION_SVG_DATA_URI;
    return BOUTIQUE_CREST_ASSET_PATH;
  }, [logoMode, customLogoSrc, crestSrc]);

  const sourceTitle =
    SOURCE_OPTIONS.find((s) => s.key === sourceMode)?.label || 'Prancha B (Bifeira)';

  const osTargetBoardKey = resolveActiveBoardKeyForOsSource(osSource, bovSyncWithPb);
  const osTargetLabel = getOsSourceLabel(osSource, bovSyncWithPb);

  const handleCapacityChange = (tray: string, rawVal: string) => {
    const parsed = parseInt(rawVal, 10);
    updateConfig({
      trayCapacities: {
        ...trayCapacities,
        [tray]: clampTrayCapacity(Number.isNaN(parsed) ? 5 : parsed),
      },
    });
  };

  const handleAdjustCount = (id: string, currentVal: number, delta: number) => {
    const nextVal = Math.max(0, Math.min(200, currentVal + delta));
    updateConfig({
      customOverrides: { ...customOverrides, [id]: nextVal },
    });
  };

  const handleSetCount = (id: string, rawVal: string) => {
    if (rawVal.trim() === '') {
      const copy = { ...customOverrides };
      delete copy[id];
      updateConfig({ customOverrides: copy });
      return;
    }
    const parsed = Math.max(0, Math.min(200, parseInt(rawVal, 10) || 0));
    updateConfig({
      customOverrides: { ...customOverrides, [id]: parsed },
    });
  };

  const handleResetOverrides = () => {
    updateConfig({
      customOverrides: {},
      prepOverrides: {},
    });
    onShowToast?.('🔄 Etiquetas 100% ressincronizadas com a Bifeira!');
  };

  const buildCurrentStandaloneHtml = (preferRelativeLogoFile = false) => {
    const logoForHtml = preferRelativeLogoFile
      ? 'logo.png'
      : logoMode === 'boutique'
      ? `${window.location.origin}${BOUTIQUE_CREST_ASSET_PATH}`
      : resolvedLogoSrc;
    return buildStandaloneLabelsHtml({
      storeName: store.name,
      subtitle: `${sourceTitle} • Capacidades sincronizadas`,
      labels: expandedLabels,
      logoSrc: logoForHtml,
    });
  };

  const handleDownloadHtml = () => {
    const html = buildCurrentStandaloneHtml(false);
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `etiquetas_canaleta_${store.id}_${sourceMode}.html`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    onShowToast?.(`🌐 HTML A4 gerado com ${expandedLabels.length} etiqueta(s) 98×26mm!`);
  };

  const handleCopyHtmlTemplate = async () => {
    const html = buildCurrentStandaloneHtml(true);
    try {
      await navigator.clipboard.writeText(html);
      onShowToast?.('📋 Código HTML único (com logo.png) copiado para a área de transferência!');
    } catch {
      handleDownloadHtml();
    }
  };

  const handleUploadCustomLogo = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        updateConfig({
          customLogoSrc: reader.result,
          logoMode: 'custom',
        });
        onShowToast?.('🖼️ Logo personalizada aplicada e salva no Memory Card!');
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  // Door headers synced with the active sourceMode board
  const activeDoorHeader = useMemo(
    () => resolveDoorHeaderBoard(sourceMode, boards),
    [sourceMode, boards]
  );

  const doorHeaderGroups = useMemo(() => {
    const grupos: Record<string, { pref: string; l: string; cor: string; count: number }> = {};
    activeDoorHeader.board.cols.forEach((c) => {
      const m = (c.s || '').match(/P\d+/);
      const pref = m ? m[0] : c.s;
      const key = `${pref}|${c.l}|${c.c}`;
      if (!grupos[key]) {
        grupos[key] = { pref, l: c.l, cor: c.c, count: 0 };
      }
      grupos[key].count += 1;
    });
    return Object.values(grupos);
  }, [activeDoorHeader.board.cols]);

  const manualOverrideCount = Object.keys(customOverrides).length;

  return (
    <div className="labels-sheet" data-testid="door-labels-view">
      <div className="labels-toolbar no-print">
        <div>
          <strong style={{ color: '#0e223d', fontSize: '16px' }}>
            🏷️ ETIQUETAS DE PORTA &amp; CANALETA (98×26 mm) — {store.name}
          </strong>
          <div style={{ fontSize: '11.5px', color: '#334155', fontWeight: 700, marginTop: '2px' }}>
            🔗 Sincronizado em tempo real com {sourceTitle} &amp; OS ({osTargetLabel}) • Encaixe exato em canaleta 100×28 mm
          </div>
        </div>
        <div className="bar-group">
          <button
            type="button"
            className="btn"
            onClick={() =>
              onGoToBoard
                ? onGoToBoard(
                    sourceMode !== 'all' && sourceMode !== 'boutique25'
                      ? sourceMode
                      : osTargetBoardKey
                  )
                : onBack()
            }
          >
            ⬅ Ver Prancha
          </button>
          {onGoToOS && (
            <button type="button" className="btn" onClick={onGoToOS}>
              📋 Ordem de Serviço
            </button>
          )}
          {onGoToButcherList && (
            <button type="button" className="btn btn-gold" onClick={onGoToButcherList}>
              🔪 Modo Açougueiro
            </button>
          )}
          <button type="button" className="btn btn-gold" onClick={onPrint}>
            🖨️ Imprimir / PDF A4
          </button>
          <button
            type="button"
            className="btn btn-green"
            disabled={pdfGenerating || (labelViewTab === 'canaleta' && expandedLabels.length === 0)}
            onClick={onExportPdf}
          >
            {pdfGenerating ? '⏳ Gerando PDF...' : '📄 Baixar PDF (A4)'}
          </button>
          {labelViewTab === 'canaleta' && (
            <>
              <button type="button" className="btn btn-blue" onClick={handleDownloadHtml}>
                🌐 Baixar HTML A4
              </button>
              <button type="button" className="btn btn-dark" onClick={handleCopyHtmlTemplate}>
                📋 Copiar HTML (logo.png)
              </button>
            </>
          )}
        </div>
      </div>

      <div className="labels-subnav no-print" role="tablist" aria-label="Tipo de etiqueta">
        <button
          type="button"
          role="tab"
          aria-selected={labelViewTab === 'canaleta'}
          className={`btn ${labelViewTab === 'canaleta' ? 'btn-blue active-std' : ''}`}
          onClick={() => setLabelViewTab('canaleta')}
        >
          🏷️ Etiquetas de Canaleta 98×26mm ({expandedLabels.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={labelViewTab === 'doors'}
          className={`btn ${labelViewTab === 'doors' ? 'btn-blue active-std' : ''}`}
          onClick={() => setLabelViewTab('doors')}
        >
          🚪 Placas de Portas ({doorHeaderGroups.length})
        </button>
        {sourceMode !== osTargetBoardKey && sourceMode !== 'all' && (
          <button
            type="button"
            className="btn btn-pb"
            data-testid="labels-align-os-btn"
            onClick={() => {
              updateConfig({ sourceMode: osTargetBoardKey });
              onShowToast?.(`🔗 Etiquetas alinhadas com a OS (${osTargetLabel})!`);
            }}
          >
            🔗 Alinhar c/ OS ({osTargetLabel})
          </button>
        )}
      </div>

      {labelViewTab === 'canaleta' ? (
        <>
          <section className="labels-sync-panel no-print" aria-label="Controles de sincronização e capacidade">
            <div className="labels-sync-row">
              <div className="labels-control-block">
                <span className="labels-ctrl-lbl">1. Fonte Sincronizada (Tempo Real):</span>
                <div className="labels-chip-row">
                  {SOURCE_OPTIONS.map((opt) => (
                    <button
                      key={opt.key}
                      type="button"
                      className={`btn ${sourceMode === opt.key ? 'btn-blue' : ''}`}
                      onClick={() => updateConfig({ sourceMode: opt.key })}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="labels-control-block">
                <span className="labels-ctrl-lbl">2. Regra de Quantidade Exata:</span>
                <div className="labels-chip-row">
                  <button
                    type="button"
                    className={`btn ${quantityMode === 'fronts' ? 'btn-green' : ''}`}
                    onClick={() => updateConfig({ quantityMode: 'fronts' })}
                    title="Gera 1 etiqueta de canaleta por frente ocupada na Bifeira"
                  >
                    📏 Por Frente da Bifeira ({summary.totalFronts})
                  </button>
                  <button
                    type="button"
                    data-testid="labels-qty-trays-btn"
                    className={`btn ${quantityMode === 'trays' ? 'btn-green' : ''}`}
                    onClick={() => updateConfig({ quantityMode: 'trays' })}
                    title="Multiplica as frentes pela capacidade de bandejas de cada suporte"
                  >
                    📦 Por Bandejas no Suporte ({summary.totalTraysInRack})
                  </button>
                  <button
                    type="button"
                    className={`btn ${quantityMode === 'unique' ? 'btn-green' : ''}`}
                    onClick={() => updateConfig({ quantityMode: 'unique' })}
                    title="Gera 1 etiqueta para cada corte distinto"
                  >
                    1️⃣ 1 por Corte ({summary.uniqueCutsCount})
                  </button>
                </div>
              </div>
            </div>

            <div className="labels-sync-row">
              <div className="labels-control-block" style={{ flex: '1 1 460px' }}>
                <span className="labels-ctrl-lbl">
                  3. Bandejas por Suporte (Capacidade B-2, B-3, B-4, ATM, VÁC...):
                </span>
                <div className="labels-cap-grid">
                  {TRAY_TYPES_ORDER.map((tray) => {
                    const stat = summary.byTray.find((t) => t.tray === tray);
                    const capVal = trayCapacities[tray] ?? DEFAULT_TRAY_CAPACITIES[tray] ?? 5;
                    return (
                      <label key={tray} className="labels-cap-card">
                        <span className={`tray-badge ${tray}`}>{tray}</span>
                        <input
                          type="number"
                          min={1}
                          max={24}
                          value={capVal}
                          onChange={(e) => handleCapacityChange(tray, e.target.value)}
                          aria-label={`Capacidade de bandejas por suporte para ${tray}`}
                        />
                        <span className="labels-cap-meta">
                          {stat
                            ? `${stat.fronts} frt → ${stat.totalTrays} emb.`
                            : 'bdj/suporte'}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="labels-control-block" style={{ flex: '0 1 360px' }}>
                <span className="labels-ctrl-lbl">4. Logo Circular (20×20 mm):</span>
                <div className="labels-chip-row">
                  <button
                    type="button"
                    className={`btn ${logoMode === 'boutique' ? 'btn-gold' : ''}`}
                    onClick={() => updateConfig({ logoMode: 'boutique' })}
                  >
                    🥩 Brasão Boutique
                  </button>
                  <button
                    type="button"
                    className={`btn ${logoMode === 'lion' ? 'btn-gold' : ''}`}
                    onClick={() => updateConfig({ logoMode: 'lion' })}
                  >
                    🦁 Leão Azul/Branco
                  </button>
                  {crestSrc && (
                    <button
                      type="button"
                      className={`btn ${logoMode === 'crest' ? 'btn-gold' : ''}`}
                      onClick={() => updateConfig({ logoMode: 'crest' })}
                    >
                      🛡️ Brasão Loja
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn"
                    onClick={() => logoUploadRef.current?.click()}
                  >
                    🖼️ Enviar PNG
                  </button>
                  <input
                    ref={logoUploadRef}
                    type="file"
                    accept="image/*"
                    style={{ display: 'none' }}
                    onChange={handleUploadCustomLogo}
                  />
                </div>
              </div>
            </div>

            <div className="labels-os-filter-row" data-testid="labels-os-filter">
              <span className="labels-ctrl-lbl">
                5. Filtro Direto da Ordem de Serviço / Modo Açougueiro:
              </span>
              <div className="labels-chip-row">
                <button
                  type="button"
                  className={`btn ${osFilterMode === 'all' ? 'btn-blue' : ''}`}
                  onClick={() => updateConfig({ osFilterMode: 'all' })}
                >
                  📋 Todos ({summary.allItemsCount})
                </button>
                <button
                  type="button"
                  className={`btn ${osFilterMode === 'attention' ? 'btn-warn' : ''}`}
                  onClick={() => updateConfig({ osFilterMode: 'attention' })}
                >
                  ⚡ Atenção OS ({summary.attentionCount})
                </button>
                <button
                  type="button"
                  data-testid="labels-filter-ruptura-btn"
                  className={`btn ${osFilterMode === 'ruptura' ? 'btn-red' : ''}`}
                  onClick={() => updateConfig({ osFilterMode: 'ruptura' })}
                >
                  🔴 Só Ruptura ({summary.rupturaCount})
                </button>
                <button
                  type="button"
                  className={`btn ${osFilterMode === 'prod' ? 'btn-gold' : ''}`}
                  onClick={() => updateConfig({ osFilterMode: 'prod' })}
                >
                  🔪 Em Produção ({summary.productionCount})
                </button>
              </div>
            </div>

            <div className="labels-kpi-strip" data-testid="labels-kpi-strip">
              <div className="labels-kpi-box">
                <span>CORTES ÚNICOS</span>
                <strong>{summary.uniqueCutsCount}</strong>
              </div>
              <div className="labels-kpi-box">
                <span>FRENTES NO BALCÃO</span>
                <strong>{summary.totalFronts}</strong>
              </div>
              <div className="labels-kpi-box">
                <span>TOTAL NOS SUPORTES</span>
                <strong>{summary.totalTraysInRack} bdj</strong>
              </div>
              <div className="labels-kpi-box highlight">
                <span>ETIQUETAS GERADAS</span>
                <strong data-testid="labels-total-count">{expandedLabels.length}</strong>
                <small>{a4Pages.length} folha(s) A4 (2×10 = 20/pág)</small>
              </div>
            </div>

            <div className="labels-table-toolbar">
              <input
                type="text"
                className="labels-filter-input"
                placeholder="🔎 Filtrar corte, código (ex: 5555), bandeja (B-3, B-4) ou status..."
                value={searchFilter}
                onChange={(e) => setSearchFilter(e.target.value)}
              />
              <div className="bar-group">
                {manualOverrideCount > 0 && (
                  <button type="button" className="btn btn-warn" onClick={handleResetOverrides}>
                    🔄 Ressincronizar ({manualOverrideCount} ajuste(s))
                  </button>
                )}
                <button
                  type="button"
                  className="btn"
                  onClick={() => setShowTablePanel((v) => !v)}
                >
                  {showTablePanel ? '▲ Ocultar Grade de Quantidades' : '▼ Editar Quantidades por Corte'}
                </button>
              </div>
            </div>

            {showTablePanel && (
              <div className="labels-audit-wrap">
                <table className="labels-audit-table">
                  <thead>
                    <tr>
                      <th>Posição</th>
                      <th>Corte (Etiqueta)</th>
                      <th>Preparo (Itálico)</th>
                      <th>Status OS</th>
                      <th>Cód.</th>
                      <th>Emb.</th>
                      <th>Frentes</th>
                      <th>Cap./Sup.</th>
                      <th>Total Suporte</th>
                      <th>Qtd. Etiquetas</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredItems.map((item) => {
                      const statusMeta = item.osStatus
                        ? OS_STATUS_BADGE_MAP[item.osStatus]
                        : null;
                      return (
                        <tr key={item.id}>
                          <td>{item.zoneLabel}</td>
                          <td>
                            <strong>{item.name}</strong>
                            {item.osMetaTarget && (
                              <div className="labels-meta-hint">Meta OS: {item.osMetaTarget}</div>
                            )}
                          </td>
                          <td>
                            <input
                              type="text"
                              className="labels-prep-input"
                              value={item.prepNote}
                              onChange={(e) =>
                                updateConfig({
                                  prepOverrides: {
                                    ...prepOverrides,
                                    [item.id]: e.target.value,
                                  },
                                })
                              }
                              aria-label={`Preparo de ${item.name}`}
                            />
                          </td>
                          <td>
                            {statusMeta ? (
                              <span className={`labels-os-badge ${statusMeta.toneClass}`}>
                                {statusMeta.label}
                              </span>
                            ) : (
                              <span className="labels-os-badge is-none">—</span>
                            )}
                          </td>
                          <td>
                            <strong>{item.code}</strong>
                          </td>
                          <td>
                            <span className={`tray-badge ${item.tray}`}>{item.tray}</span>
                          </td>
                          <td>{item.fronts}</td>
                          <td>{item.supportCapacity}/sup.</td>
                          <td>
                            <strong>{item.totalTraysInRack} bdj</strong>
                          </td>
                          <td>
                            <div className="labels-qty-stepper">
                              <button
                                type="button"
                                className="btn"
                                onClick={() =>
                                  handleAdjustCount(item.id, item.effectiveCount, -1)
                                }
                                aria-label={`Diminuir etiquetas de ${item.name}`}
                              >
                                −
                              </button>
                              <input
                                type="number"
                                min={0}
                                max={200}
                                value={item.effectiveCount}
                                onChange={(e) => handleSetCount(item.id, e.target.value)}
                                aria-label={`Quantidade de etiquetas para ${item.name}`}
                              />
                              <button
                                type="button"
                                className="btn"
                                onClick={() =>
                                  handleAdjustCount(item.id, item.effectiveCount, 1)
                                }
                                aria-label={`Aumentar etiquetas de ${item.name}`}
                              >
                                +
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <div className="canaleta-pages-stage" data-testid="canaleta-pages-stage">
            {a4Pages.length === 0 ? (
              <div className="canaleta-empty-state">
                Nenhuma etiqueta selecionada para impressão. Ajuste o filtro da OS ou a fonte acima.
              </div>
            ) : (
              a4Pages.map((pageLabels, pageIdx) => (
                <section
                  key={`a4-page-${pageIdx}`}
                  className="canaleta-a4-page"
                  aria-label={`Folha A4 ${pageIdx + 1} de ${a4Pages.length}`}
                >
                  <div className="canaleta-page-meta no-print">
                    <span>
                      Folha A4 {pageIdx + 1}/{a4Pages.length} • Grade 2 colunas × 10 linhas (98mm × 26mm)
                    </span>
                    <span>{pageLabels.length} etiqueta(s) nesta folha • Margem 6mm</span>
                  </div>
                  <div className="canaleta-a4-grid">
                    {pageLabels.map((lbl) => (
                      <div key={lbl.uid} className="canaleta-slot">
                        <article className="canaleta-label" aria-label={lbl.name}>
                          <div className="canaleta-logo-wrap">
                            <img src={resolvedLogoSrc} alt="Adonai Supermercados" />
                          </div>
                          <div className="canaleta-content">
                            <div className="canaleta-top">
                              <h2 className="canaleta-title">{lbl.name}</h2>
                            </div>
                            <div className="canaleta-divider" />
                            <div className="canaleta-bottom">
                              <span className="canaleta-prep">{lbl.prepNote}</span>
                              <div className="canaleta-code-group">
                                <span className="canaleta-code">Cód. {lbl.code}</span>
                                <span className="canaleta-tray">{lbl.tray}</span>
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
        </>
      ) : (
        <>
          <div className="labels-hdr">
            <h1>PLACAS DE PORTAS — AÇOUGUE ADONAI</h1>
            <p>
              {activeDoorHeader.board.title} • {store.name}
            </p>
          </div>

          <div className="labels-grid">
            {doorHeaderGroups.map((g, idx) => (
              <div key={idx} className="label-card" style={{ borderColor: g.cor }}>
                <div className="label-title" style={{ background: g.cor }}>
                  {g.pref}
                </div>
                <div className="label-sub">{g.l.toUpperCase()}</div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
};
