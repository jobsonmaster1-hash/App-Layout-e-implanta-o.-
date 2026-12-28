import React, { useEffect, useMemo, useState } from 'react';
import { IslandItem, IslandUnit, IslandZoneKey, StoreInfo } from '../types';
import {
  cleanIslandDisplayTitle,
  computeIslandsStats,
  getIslandDimensions,
  getIslandNumber,
  MAX_BAYS_PER_SIDE,
  MAX_ISLANDS,
  MAX_ITEMS_PER_ISLAND,
  MIN_BAYS_PER_SIDE,
} from '../utils/islands';
import { getSectorContrastText, SECTOR_COLOR_PRESETS } from '../utils/sectorColors';
import { IslandLabelsPanel } from './IslandLabelsPanel';

interface IslandsViewProps {
  store: StoreInfo;
  islands: IslandUnit[];
  crestSrc?: string | null;
  pdfGenerating: boolean;
  onNotify?: (msg: string) => void;
  onAddIsland: () => void;
  onUpdateIsland: (
    islandId: string,
    patch: Partial<
      Pick<
        IslandUnit,
        | 'number'
        | 'title'
        | 'subtitle'
        | 'color'
        | 'baysPerSide'
        | 'baySizeM'
        | 'hasHead1'
        | 'hasHead2'
        | 'hasAerial'
        | 'head1Label'
        | 'head2Label'
        | 'notes'
      >
    >
  ) => void;
  onChangeBays: (islandId: string, delta: -1 | 1) => void;
  onMoveIsland: (islandId: string, dir: -1 | 1) => void;
  onDuplicateIsland: (islandId: string) => void;
  onRemoveIsland: (islandId: string) => void;
  onQuickAddItem: (
    islandId: string,
    zone: IslandZoneKey,
    name: string,
    bayIndex?: number
  ) => void;
  onRequestAddItem: (islandId: string, zone: IslandZoneKey, bayIndex?: number) => void;
  onRequestEditItem: (islandId: string, item: IslandItem) => void;
  onUpdateItemQty: (islandId: string, itemId: string, qty: string) => void;
  onMoveItemOrder: (islandId: string, itemId: string, dir: -1 | 1) => void;
  onRemoveItem: (islandId: string, itemId: string) => void;
  onResetDefault: () => void;
  onClearAll: () => void;
  onPrint: () => void;
  onExportPdf: () => void;
}

function normalizeSearch(value: string): string {
  return (value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export const IslandsView: React.FC<IslandsViewProps> = ({
  store,
  islands,
  crestSrc,
  pdfGenerating,
  onNotify,
  onAddIsland,
  onUpdateIsland,
  onChangeBays,
  onMoveIsland,
  onDuplicateIsland,
  onRemoveIsland,
  onQuickAddItem,
  onRequestAddItem,
  onRequestEditItem,
  onUpdateItemQty,
  onMoveItemOrder,
  onRemoveItem,
  onResetDefault,
  onClearAll,
  onPrint,
  onExportPdf,
}) => {
  const [search, setSearch] = useState('');
  const [openConfigId, setOpenConfigId] = useState<string | null>(null);
  const [quickDrafts, setQuickDrafts] = useState<Record<string, string>>({});
  const [editingQty, setEditingQty] = useState<{
    islandId: string;
    itemId: string;
    value: string;
  } | null>(null);
  const [activeActionItem, setActiveActionItem] = useState<{
    islandId: string;
    itemId: string;
  } | null>(null);
  const [viewMode, setViewMode] = useState<'map' | 'labels'>('map');
  const [labelIslandFilter, setLabelIslandFilter] = useState<string>('all');

  useEffect(() => {
    setSearch('');
    setOpenConfigId(null);
    setQuickDrafts({});
    setEditingQty(null);
    setActiveActionItem(null);
    setViewMode('map');
    setLabelIslandFilter('all');
  }, [store.id]);

  useEffect(() => {
    if (!activeActionItem) return;
    const handleDocClick = () => setActiveActionItem(null);
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveActionItem(null);
    };
    window.addEventListener('click', handleDocClick);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('click', handleDocClick);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [activeActionItem]);

  const stats = useMemo(() => computeIslandsStats(islands), [islands]);
  const queryNorm = normalizeSearch(search);

  const filteredIslands = useMemo(() => {
    if (!queryNorm) return islands;
    return islands.filter((island, idx) => {
      const numLabel = `ilha ${getIslandNumber(island, idx)}`;
      const matchesMeta =
        normalizeSearch(numLabel).includes(queryNorm) ||
        normalizeSearch(island.title).includes(queryNorm) ||
        normalizeSearch(island.subtitle).includes(queryNorm) ||
        normalizeSearch(island.head1Label || '').includes(queryNorm) ||
        normalizeSearch(island.head2Label || '').includes(queryNorm) ||
        normalizeSearch(island.notes || '').includes(queryNorm);
      if (matchesMeta) return true;
      return island.items.some(
        (item) =>
          normalizeSearch(item.name).includes(queryNorm) ||
          normalizeSearch(item.code).includes(queryNorm) ||
          normalizeSearch(item.tray).includes(queryNorm) ||
          normalizeSearch(item.qty || '').includes(queryNorm)
      );
    });
  }, [islands, queryNorm]);

  const todayStr = useMemo(() => {
    try {
      return new Date().toLocaleDateString('pt-BR');
    } catch {
      return '';
    }
  }, []);

  const draftKey = (islandId: string, zone: IslandZoneKey, bayIndex?: number) =>
    `${islandId}__${zone}__${bayIndex ?? 'h'}`;

  const submitQuickAdd = (islandId: string, zone: IslandZoneKey, bayIndex?: number) => {
    const key = draftKey(islandId, zone, bayIndex);
    const text = (quickDrafts[key] || '').trim();
    if (!text) return;
    onQuickAddItem(islandId, zone, text, bayIndex);
    setQuickDrafts((prev) => ({ ...prev, [key]: '' }));
  };

  const commitQtyEdit = () => {
    if (!editingQty) return;
    onUpdateItemQty(editingQty.islandId, editingQty.itemId, editingQty.value.trim());
    setEditingQty(null);
  };

  const renderSlotItems = (
    island: IslandUnit,
    zone: IslandZoneKey,
    items: IslandItem[],
    bayIndex?: number,
    slotTitle?: string,
    lanePrefix?: string
  ) => {
    const key = draftKey(island.id, zone, bayIndex);
    const draftVal = quickDrafts[key] || '';
    const isFull = island.items.length >= MAX_ITEMS_PER_ISLAND;
    const isHeadZone = zone === 'cab_1' || zone === 'cab_2' || zone === 'pontas';
    const hasQtyEdit =
      editingQty?.islandId === island.id &&
      items.some((it) => it.id === editingQty.itemId);
    const hasActionOpen =
      activeActionItem?.islandId === island.id &&
      items.some((it) => it.id === activeActionItem.itemId);
    const densityClass = isHeadZone
      ? items.length >= 7
        ? 'is-head-dense-3'
        : items.length >= 4
        ? 'is-head-dense-2'
        : ''
      : items.length >= 5
      ? 'is-dense-3'
      : items.length >= 3
      ? 'is-dense-2'
      : '';

    return (
      <>
        <div
          className={`island-dividers-list ${
            isHeadZone ? 'is-head-vertical-stack' : 'is-vertical-lanes'
          } ${densityClass} ${hasQtyEdit ? 'has-qty-edit' : ''} ${
            hasActionOpen ? 'has-action-open' : ''
          }`}
        >
          {items.length === 0 ? (
            <div className="island-slot-empty">Sem itens</div>
          ) : (
            items.map((item, idx) => {
              const isMatch =
                queryNorm &&
                (normalizeSearch(item.name).includes(queryNorm) ||
                  normalizeSearch(item.code).includes(queryNorm) ||
                  normalizeSearch(item.tray).includes(queryNorm));
              const isEditingThisQty =
                editingQty?.islandId === island.id && editingQty?.itemId === item.id;
              const isActionOpen =
                activeActionItem?.islandId === island.id && activeActionItem?.itemId === item.id;
              const laneCode = lanePrefix
                ? lanePrefix.length === 1
                  ? `${lanePrefix}${idx + 1}`
                  : `${lanePrefix}.${idx + 1}`
                : `${idx + 1}`;

              return (
                <div
                  key={item.id}
                  className={`island-div-item ${
                    isHeadZone ? 'is-head-stacked' : 'is-vertical'
                  } ${isMatch ? 'is-highlight' : ''} ${
                    isEditingThisQty ? 'is-editing-qty' : ''
                  } ${isActionOpen ? 'is-action-open' : ''}`}
                >
                  <div className="island-vlane-top">
                    <span className="island-div-idx" title={`Posição ${laneCode}`}>
                      {laneCode}
                    </span>
                    <button
                      type="button"
                      className={`island-menu-trigger no-print ${isActionOpen ? 'is-open' : ''}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        setEditingQty(null);
                        setActiveActionItem(
                          isActionOpen ? null : { islandId: island.id, itemId: item.id }
                        );
                      }}
                      title="Ações da faixa (anotar, mover, editar ou remover)"
                      aria-label={`Ações para ${item.name}`}
                    >
                      ⋮
                    </button>
                  </div>

                  {isActionOpen && (
                    <div
                      className={`island-action-popover no-print ${
                        zone === 'cab_1' || (bayIndex === 0 && idx === 0)
                          ? 'is-align-left'
                          : zone === 'cab_2' ||
                            (bayIndex === getIslandDimensions(island).baysPerSide - 1 &&
                              idx === items.length - 1)
                          ? 'is-align-right'
                          : ''
                      }`}
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        className="island-pop-btn"
                        onClick={() => {
                          setActiveActionItem(null);
                          setEditingQty({
                            islandId: island.id,
                            itemId: item.id,
                            value: item.qty || '',
                          });
                        }}
                        title="Anotar fileiras / cestos / divisória"
                        aria-label="Editar anotação"
                      >
                        #
                      </button>
                      <button
                        type="button"
                        className="island-pop-btn"
                        onClick={() => onMoveItemOrder(island.id, item.id, -1)}
                        disabled={idx === 0}
                        title={isHeadZone ? 'Subir na cabeça' : 'Mover para a esquerda'}
                        aria-label={isHeadZone ? 'Subir produto' : 'Mover para esquerda'}
                      >
                        {isHeadZone ? '↑' : '←'}
                      </button>
                      <button
                        type="button"
                        className="island-pop-btn"
                        onClick={() => onMoveItemOrder(island.id, item.id, 1)}
                        disabled={idx === items.length - 1}
                        title={isHeadZone ? 'Descer na cabeça' : 'Mover para a direita'}
                        aria-label={isHeadZone ? 'Descer produto' : 'Mover para direita'}
                      >
                        {isHeadZone ? '↓' : '→'}
                      </button>
                      <button
                        type="button"
                        className="island-pop-btn"
                        onClick={() => {
                          setActiveActionItem(null);
                          onRequestEditItem(island.id, item);
                        }}
                        title="Editar produto completo"
                        aria-label="Editar produto"
                      >
                        ✎
                      </button>
                      <button
                        type="button"
                        className="island-pop-btn is-danger"
                        onClick={() => {
                          setActiveActionItem(null);
                          onRemoveItem(island.id, item.id);
                        }}
                        title="Remover produto"
                        aria-label="Remover produto"
                      >
                        ✕
                      </button>
                    </div>
                  )}

                  <button
                    type="button"
                    className="island-vlane-body"
                    onClick={() => onRequestEditItem(island.id, item)}
                    title={`${laneCode} • ${item.name} [${item.code}] — clique para editar`}
                  >
                    <div className="island-vlane-text">
                      <span className="island-div-name">{item.name}</span>
                      <span className="island-div-code">[{item.code}]</span>
                      {item.qty && !isEditingThisQty && (
                        <span className="island-item-qty">{item.qty}</span>
                      )}
                    </div>
                  </button>

                  <div className="island-vlane-foot">
                    <span className={`tray-badge ${item.tray}`}>{item.tray}</span>
                  </div>

                  {isEditingThisQty && (
                    <div className="island-qty-popover no-print">
                      <input
                        type="text"
                        autoFocus
                        maxLength={60}
                        value={editingQty.value}
                        placeholder="Ex.: 2 cestos..."
                        onChange={(e) =>
                          setEditingQty({ ...editingQty, value: e.target.value })
                        }
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') commitQtyEdit();
                          if (e.key === 'Escape') setEditingQty(null);
                        }}
                      />
                      <button type="button" className="btn btn-gold" onClick={commitQtyEdit}>
                        OK
                      </button>
                      <button
                        type="button"
                        className="btn"
                        onClick={() => setEditingQty(null)}
                      >
                        ✕
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        <div className="island-slot-footer no-print">
          <input
            type="text"
            className="island-quick-input"
            value={draftVal}
            maxLength={120}
            disabled={isFull}
            placeholder="+ Produto..."
            aria-label={`Adicionar produto em ${slotTitle || zone}`}
            onChange={(e) =>
              setQuickDrafts((prev) => ({ ...prev, [key]: e.target.value }))
            }
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                submitQuickAdd(island.id, zone, bayIndex);
              }
            }}
          />
          <button
            type="button"
            className="island-quick-add-btn"
            disabled={isFull || !draftVal.trim()}
            onClick={() => submitQuickAdd(island.id, zone, bayIndex)}
            title="Adicionar texto escrito diretamente neste quadrado"
          >
            +
          </button>
          <button
            type="button"
            className="island-cat-btn"
            disabled={isFull}
            onClick={() => onRequestAddItem(island.id, zone, bayIndex)}
            title="Buscar produto no catálogo inteligente"
            aria-label="Buscar no catálogo"
          >
            🔍
          </button>
        </div>
      </>
    );
  };

  return (
    <div
      className="islands-container"
      data-testid="islands-view"
      onClick={() => {
        if (activeActionItem) setActiveActionItem(null);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && activeActionItem) {
          setActiveActionItem(null);
        }
      }}
    >
      {viewMode === 'labels' ? (
        <IslandLabelsPanel
          key={`${store.id}:${labelIslandFilter}`}
          store={store}
          islands={islands}
          crestSrc={crestSrc}
          initialIslandFilter={labelIslandFilter}
          pdfGenerating={pdfGenerating}
          onBackToMap={() => setViewMode('map')}
          onPrint={onPrint}
          onExportPdf={onExportPdf}
          onNotify={onNotify}
        />
      ) : (
        <>
      <div className="islands-toolbar no-print">
        <div className="islands-toolbar-left">
          <span className="info-pill">
            🧊 {stats.islandCount} {stats.islandCount === 1 ? 'Ilha' : 'Ilhas'} •{' '}
            {stats.totalSquares} quad. • {stats.productCount} produtos
          </span>
          <input
            type="search"
            className="islands-search"
            value={search}
            placeholder="🔎 Filtrar Ilha 1, produto ou código..."
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Filtrar ilhas e produtos"
          />
        </div>
        <div className="islands-toolbar-actions">
          <button
            type="button"
            className="btn btn-gold"
            onClick={onAddIsland}
            disabled={islands.length >= MAX_ISLANDS}
          >
            ➕ Nova Ilha
          </button>
          <button
            type="button"
            className="btn"
            onClick={onResetDefault}
            title="Carregar modelo de 5 ilhas (Lados A/B + Cabeças C/D + Prateleira Central 2 frentes)"
          >
            ↺ Modelo 5 Ilhas
          </button>
          {islands.length > 0 && (
            <button type="button" className="btn btn-warn" onClick={onClearAll}>
              🧹 Limpar Tudo
            </button>
          )}
          <button
            type="button"
            className="btn btn-gold"
            data-testid="islands-open-labels-btn"
            onClick={() => {
              setLabelIslandFilter('all');
              setViewMode('labels');
            }}
            title="Gerar etiquetas sincronizadas automaticamente com todos os produtos cadastrados nas ilhas"
          >
            🏷️ Etiquetas das Ilhas ({stats.productCount})
          </button>
          <button type="button" className="btn btn-green" onClick={onPrint}>
            🖨️ Imprimir
          </button>
          <button
            type="button"
            className="btn btn-pa"
            onClick={onExportPdf}
            disabled={pdfGenerating}
          >
            {pdfGenerating ? '⏳ Gerando PDF...' : '📄 Baixar PDF'}
          </button>
        </div>
      </div>

      <header className="islands-header-card">
        <div className="islands-header-top">
          <div>
            <div className="islands-kicker">ADONAI STUDIO • MAPA DE ILHAS</div>
            <h2 className="islands-main-title">🧊 Mapa de Ilhas &amp; Prateleira Central</h2>
            <p className="islands-store-line">
              <strong>{store.name}</strong>
              {store.addr ? ` — ${store.addr}` : ''}
            </p>
          </div>
          <div className="islands-kpi-grid">
            <div className="islands-kpi">
              <span className="islands-kpi-val">{stats.islandCount}</span>
              <span className="islands-kpi-lbl">Ilhas</span>
            </div>
            <div className="islands-kpi">
              <span className="islands-kpi-val">{stats.totalSquares}</span>
              <span className="islands-kpi-lbl">Quadrados</span>
            </div>
            <div className="islands-kpi">
              <span className="islands-kpi-val">{stats.totalHeads}</span>
              <span className="islands-kpi-lbl">Cabeças</span>
            </div>
            <div className="islands-kpi">
              <span className="islands-kpi-val">{stats.productCount}</span>
              <span className="islands-kpi-lbl">Produtos</span>
            </div>
          </div>
        </div>
        <p className="islands-header-hint no-print">
          <strong>Guia visual de composição:</strong> <strong>Lados A e B</strong>,{' '}
          <strong>Cabeças C e D</strong> nas pontas e{' '}
          <strong>Prateleira Central dupla face</strong> (<strong>PA</strong> voltada ao Lado A ·{' '}
          <strong>PB</strong> voltada ao Lado B). Clique no nome para editar, use <strong>⋮</strong>{' '}
          para mover, anotar (<strong>#</strong>) ou excluir, e adicione direto por{' '}
          <em>&ldquo;+ Produto...&rdquo;</em> + <strong>Enter</strong> ou <strong>🔍</strong>.
        </p>
      </header>

      {islands.length === 0 ? (
        <div className="islands-empty-state">
          <div className="islands-empty-emoji">🧊</div>
          <h3>Nenhuma ilha cadastrada nesta loja</h3>
          <p>
            Adicione sua primeira ilha ou carregue o modelo de 5 ilhas com Lados A e B, Cabeças C e
            D e prateleira central de 2 frentes.
          </p>
          <div className="islands-empty-actions no-print">
            <button type="button" className="btn btn-gold" onClick={onAddIsland}>
              ➕ Adicionar Ilha 1
            </button>
            <button type="button" className="btn btn-pa" onClick={onResetDefault}>
              ↺ Carregar Modelo 5 Ilhas
            </button>
          </div>
        </div>
      ) : filteredIslands.length === 0 ? (
        <div className="islands-empty-state">
          <div className="islands-empty-emoji">🔎</div>
          <h3>Nenhum resultado para &ldquo;{search}&rdquo;</h3>
          <p>Limpe a busca para visualizar todas as {islands.length} ilhas.</p>
          <div className="islands-empty-actions no-print">
            <button type="button" className="btn" onClick={() => setSearch('')}>
              Limpar Filtro
            </button>
          </div>
        </div>
      ) : (
        <div className="islands-grid">
          {filteredIslands.map((island) => {
            const realIndex = islands.findIndex((x) => x.id === island.id);
            const islandNum = getIslandNumber(island, realIndex);
            const dims = getIslandDimensions(island);
            const textHex = getSectorContrastText(island.color);
            const isConfigOpen = openConfigId === island.id;
            const bayIndices = Array.from({ length: dims.baysPerSide }, (_, i) => i);
            const cleanTitle = cleanIslandDisplayTitle(island.title) || `Ilha ${islandNum}`;

            const head1Items = island.items.filter(
              (it) => it.zone === 'cab_1' || it.zone === 'pontas'
            );
            const head2Items = island.items.filter((it) => it.zone === 'cab_2');
            const sideACount = island.items.filter((it) => it.zone === 'lado_a').length;
            const sideBCount = island.items.filter((it) => it.zone === 'lado_b').length;
            const aerialACount = island.items.filter((it) => it.zone === 'aerea').length;
            const aerialBCount = island.items.filter((it) => it.zone === 'aerea_b').length;
            const head1Label = island.head1Label?.trim() || 'Cabeça C';
            const head2Label = island.head2Label?.trim() || 'Cabeça D';

            return (
              <section
                key={island.id}
                className="island-card"
                data-testid={`island-card-${island.id}`}
              >
                <div
                  className="island-card-hdr"
                  style={{ backgroundColor: island.color, color: textHex }}
                >
                  <div className="island-hdr-main">
                    <div className="island-num-badge" title="Numeração da ilha">
                      <span className="island-num-prefix">ILHA</span>
                      <input
                        type="number"
                        min={1}
                        max={999}
                        className="island-num-input no-print"
                        value={islandNum}
                        onChange={(e) => {
                          const parsed = parseInt(e.target.value, 10);
                          if (Number.isFinite(parsed) && parsed >= 1) {
                            onUpdateIsland(island.id, { number: parsed });
                          }
                        }}
                        aria-label="Número da ilha"
                      />
                      <span className="island-num-print">{islandNum}</span>
                    </div>

                    <div className="island-hdr-text">
                      <div className="island-title-edit no-print">
                        <input
                          type="text"
                          className="island-inline-title"
                          style={{ color: textHex }}
                          value={island.title}
                          maxLength={120}
                          onChange={(e) => onUpdateIsland(island.id, { title: e.target.value })}
                          aria-label="Título da ilha"
                        />
                        <input
                          type="text"
                          className="island-inline-subtitle"
                          style={{ color: textHex }}
                          value={island.subtitle}
                          maxLength={160}
                          placeholder="Localização / categoria da ilha..."
                          onChange={(e) => onUpdateIsland(island.id, { subtitle: e.target.value })}
                          aria-label="Subtítulo da ilha"
                        />
                      </div>

                      <div className="island-title-print">
                        <h3>
                          ILHA {islandNum} — {cleanTitle}
                        </h3>
                        {island.subtitle && <p>{island.subtitle}</p>}
                      </div>
                    </div>
                  </div>

                  <div className="island-hdr-actions no-print">
                    <button
                      type="button"
                      className="island-icon-btn"
                      onClick={() => onMoveIsland(island.id, -1)}
                      disabled={realIndex <= 0}
                      title="Mover ilha para cima"
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      className="island-icon-btn"
                      onClick={() => onMoveIsland(island.id, 1)}
                      disabled={realIndex >= islands.length - 1}
                      title="Mover ilha para baixo"
                    >
                      ↓
                    </button>
                    <button
                      type="button"
                      className={`island-icon-btn ${isConfigOpen ? 'is-active' : ''}`}
                      onClick={() => setOpenConfigId(isConfigOpen ? null : island.id)}
                      title="Medidas, cabeças, aérea, cor e observações"
                    >
                      🎨
                    </button>
                    <button
                      type="button"
                      className="island-icon-btn"
                      onClick={() => {
                        setLabelIslandFilter(island.id);
                        setViewMode('labels');
                      }}
                      title="Gerar etiquetas sincronizadas desta ilha"
                      aria-label={`Gerar etiquetas da ${cleanIslandDisplayTitle(island.title) || `Ilha ${islandNum}`}`}
                    >
                      🏷️
                    </button>
                    <button
                      type="button"
                      className="island-icon-btn"
                      onClick={() => onDuplicateIsland(island.id)}
                      disabled={islands.length >= MAX_ISLANDS}
                      title="Duplicar ilha"
                    >
                      📋
                    </button>
                    <button
                      type="button"
                      className="island-icon-btn is-danger"
                      onClick={() => onRemoveIsland(island.id)}
                      title="Excluir ilha"
                    >
                      🗑️
                    </button>
                  </div>
                </div>

                {/* Clean face identification strip (no redundant meter measurements) */}
                <div className="island-dims-bar">
                  <div className="island-dims-info">
                    <span
                      className={`island-face-chip is-a ${sideACount === 0 ? 'is-empty' : ''}`}
                      title="Total de faixas no Lado A"
                    >
                      A: {sideACount}
                    </span>
                    {dims.hasAerial && (
                      <>
                        <span
                          className={`island-face-chip is-ae ${aerialACount === 0 ? 'is-empty' : ''}`}
                          title="Total de faixas na Prateleira Central — Face A"
                        >
                          Prat. A: {aerialACount}
                        </span>
                        <span
                          className={`island-face-chip is-aeb ${aerialBCount === 0 ? 'is-empty' : ''}`}
                          title="Total de faixas na Prateleira Central — Face B"
                        >
                          Prat. B: {aerialBCount}
                        </span>
                      </>
                    )}
                    <span
                      className={`island-face-chip is-b ${sideBCount === 0 ? 'is-empty' : ''}`}
                      title="Total de faixas no Lado B"
                    >
                      B: {sideBCount}
                    </span>
                    {dims.hasHead1 && (
                      <span
                        className={`island-face-chip is-cd ${head1Items.length === 0 ? 'is-empty' : ''}`}
                        title={`Total de faixas na ${head1Label}`}
                      >
                        C: {head1Items.length}
                      </span>
                    )}
                    {dims.hasHead2 && (
                      <span
                        className={`island-face-chip is-cd ${head2Items.length === 0 ? 'is-empty' : ''}`}
                        title={`Total de faixas na ${head2Label}`}
                      >
                        D: {head2Items.length}
                      </span>
                    )}
                  </div>

                  <div className="island-dims-controls no-print">
                    <button
                      type="button"
                      className="island-bay-btn"
                      onClick={() => onChangeBays(island.id, -1)}
                      disabled={dims.baysPerSide <= MIN_BAYS_PER_SIDE}
                      title="Remover 1 par de módulos (Lado A e B)"
                    >
                      − Módulo
                    </button>
                    <span className="island-bay-count">{dims.baysPerSide}/lado</span>
                    <button
                      type="button"
                      className="island-bay-btn is-add"
                      onClick={() => onChangeBays(island.id, 1)}
                      disabled={dims.baysPerSide >= MAX_BAYS_PER_SIDE}
                      title="Adicionar +1 par de módulos (Lado A e B)"
                    >
                      + Módulo
                    </button>
                  </div>
                </div>

                {isConfigOpen && (
                  <div className="island-config-panel no-print">
                    <div className="island-config-row">
                      <span className="island-config-label">Medida do quadrado:</span>
                      <div className="island-size-chips">
                        {[0.8, 1, 1.2, 1.5].map((size) => (
                          <button
                            key={size}
                            type="button"
                            className={`island-chip-btn ${
                              Math.abs(dims.baySizeM - size) < 0.01 ? 'is-selected' : ''
                            }`}
                            onClick={() => onUpdateIsland(island.id, { baySizeM: size })}
                          >
                            {size.toFixed(1).replace('.', ',')}m × {size.toFixed(1).replace('.', ',')}m
                          </button>
                        ))}
                      </div>
                      <label className="island-toggle-chk">
                        <input
                          type="checkbox"
                          checked={dims.hasHead1}
                          onChange={(e) =>
                            onUpdateIsland(island.id, { hasHead1: e.target.checked })
                          }
                        />
                        Cabeça C
                      </label>
                      <label className="island-toggle-chk">
                        <input
                          type="checkbox"
                          checked={dims.hasHead2}
                          onChange={(e) =>
                            onUpdateIsland(island.id, { hasHead2: e.target.checked })
                          }
                        />
                        Cabeça D
                      </label>
                      <label className="island-toggle-chk">
                        <input
                          type="checkbox"
                          checked={dims.hasAerial}
                          onChange={(e) =>
                            onUpdateIsland(island.id, { hasAerial: e.target.checked })
                          }
                        />
                        Prateleira Central (40 cm • 2 frentes)
                      </label>
                    </div>

                    <div className="island-config-row">
                      <span className="island-config-label">Identificação das cabeças (C / D):</span>
                      <input
                        type="text"
                        className="island-note-input"
                        maxLength={60}
                        value={island.head1Label || 'Cabeça C'}
                        placeholder="Ex.: Cabeça C • Frente Açougue"
                        onChange={(e) =>
                          onUpdateIsland(island.id, { head1Label: e.target.value })
                        }
                      />
                      <input
                        type="text"
                        className="island-note-input"
                        maxLength={60}
                        value={island.head2Label || 'Cabeça D'}
                        placeholder="Ex.: Cabeça D • Fundo Corredor"
                        onChange={(e) =>
                          onUpdateIsland(island.id, { head2Label: e.target.value })
                        }
                      />
                    </div>

                    <div className="island-config-row">
                      <span className="island-config-label">Cor da faixa:</span>
                      <div className="island-swatches">
                        {SECTOR_COLOR_PRESETS.map((preset) => (
                          <button
                            key={preset.id}
                            type="button"
                            className={`island-swatch ${
                              island.color.toLowerCase() === preset.hex.toLowerCase()
                                ? 'is-selected'
                                : ''
                            }`}
                            style={{ backgroundColor: preset.hex }}
                            title={preset.label}
                            onClick={() => onUpdateIsland(island.id, { color: preset.hex })}
                          />
                        ))}
                      </div>
                    </div>

                    <div className="island-config-row">
                      <label
                        className="island-config-label"
                        htmlFor={`island-note-${island.id}`}
                      >
                        Observação:
                      </label>
                      <input
                        id={`island-note-${island.id}`}
                        type="text"
                        className="island-note-input"
                        value={island.notes || ''}
                        maxLength={300}
                        placeholder="Ex.: Manter -18°C, divisória entre suínos e aves..."
                        onChange={(e) => onUpdateIsland(island.id, { notes: e.target.value })}
                      />
                    </div>
                  </div>
                )}

                {island.notes && (
                  <div className="island-note-strip">
                    <strong>Obs.:</strong> {island.notes}
                  </div>
                )}

                {/* REAL TOP-DOWN ISLAND BLUEPRINT */}
                <div className="mobile-swipe-hint no-print" aria-hidden="true">
                  ↔ Deslize lateralmente para visualizar toda a ilha (Cabeças C e D + corredores)
                </div>
                <div className="island-blueprint-scroll">
                  <div
                    className={`island-blueprint ${dims.hasHead1 ? 'with-h1' : ''} ${
                      dims.hasHead2 ? 'with-h2' : ''
                    }`}
                  >
                    {dims.hasHead1 && (
                      <div className="island-head-col is-head1">
                        <div className="island-head-hdr">
                          <span className="island-head-letter">C</span>
                          <span className="island-head-label">{head1Label}</span>
                          <span className="island-head-dir">◄ Ponta C</span>
                        </div>
                        {renderSlotItems(island, 'cab_1', head1Items, undefined, head1Label, 'C')}
                      </div>
                    )}

                    <div className="island-body-wrap">
                      {/* LADO A */}
                      <div className="island-side-block">
                        <div className="island-side-banner is-a">
                          <span>LADO A</span>
                          <small>A1 – A{dims.baysPerSide}</small>
                        </div>
                        <div
                          className="island-bays-row"
                          style={{
                            gridTemplateColumns: `repeat(${dims.baysPerSide}, minmax(0, 1fr))`,
                          }}
                        >
                          {bayIndices.map((bi) => {
                            const slotItems = island.items.filter(
                              (it) => it.zone === 'lado_a' && (it.bayIndex ?? 0) === bi
                            );
                            const bayCode = `A${bi + 1}`;
                            return (
                              <div key={`a_${bi}`} className="island-square">
                                <div className="island-square-hdr is-a">
                                  <strong>{bayCode}</strong>
                                </div>
                                {renderSlotItems(
                                  island,
                                  'lado_a',
                                  slotItems,
                                  bi,
                                  `Lado A • ${bayCode}`,
                                  bayCode
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      {/* PRATELEIRA CENTRAL — 2 FRENTES (DUPLA FACE) */}
                      {dims.hasAerial && (
                        <div className="island-aerial-block">
                          <div className="island-aerial-banner">
                            <span>PRATELEIRA CENTRAL • DUPLA FACE</span>
                          </div>

                          {/* FACE A — voltada ao Lado A */}
                          <div className="island-aerial-face is-face-a">
                            <div className="island-aerial-face-bar is-face-a">
                              <span>▲ FACE A — voltada ao Lado A</span>
                              <small>PA1 – PA{dims.baysPerSide}</small>
                            </div>
                            <div
                              className="island-bays-row is-aerial"
                              style={{
                                gridTemplateColumns: `repeat(${dims.baysPerSide}, minmax(0, 1fr))`,
                              }}
                            >
                              {bayIndices.map((bi) => {
                                const aerialAItems = island.items.filter(
                                  (it) => it.zone === 'aerea' && (it.bayIndex ?? 0) === bi
                                );
                                const paCode = `PA${bi + 1}`;
                                return (
                                  <div key={`pa_${bi}`} className="island-square is-aerial-sq is-face-a">
                                    <div className="island-square-hdr is-aerial">
                                      <strong>{paCode}</strong>
                                    </div>
                                    {renderSlotItems(
                                      island,
                                      'aerea',
                                      aerialAItems,
                                      bi,
                                      `Prateleira Face A • ${paCode}`,
                                      paCode
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          </div>

                          <div className="island-aerial-spine" aria-hidden="true" />

                          {/* FACE B — voltada ao Lado B */}
                          <div className="island-aerial-face is-face-b">
                            <div
                              className="island-bays-row is-aerial is-face-b"
                              style={{
                                gridTemplateColumns: `repeat(${dims.baysPerSide}, minmax(0, 1fr))`,
                              }}
                            >
                              {bayIndices.map((bi) => {
                                const aerialBItems = island.items.filter(
                                  (it) => it.zone === 'aerea_b' && (it.bayIndex ?? 0) === bi
                                );
                                const pbCode = `PB${bi + 1}`;
                                return (
                                  <div key={`pb_${bi}`} className="island-square is-aerial-sq is-face-b">
                                    <div className="island-square-hdr is-aerial-b">
                                      <strong>{pbCode}</strong>
                                    </div>
                                    {renderSlotItems(
                                      island,
                                      'aerea_b',
                                      aerialBItems,
                                      bi,
                                      `Prateleira Face B • ${pbCode}`,
                                      pbCode
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                            <div className="island-aerial-face-bar is-face-b">
                              <span>▼ FACE B — voltada ao Lado B</span>
                              <small>PB1 – PB{dims.baysPerSide}</small>
                            </div>
                          </div>
                        </div>
                      )}

                      {/* LADO B */}
                      <div className="island-side-block">
                        <div
                          className="island-bays-row"
                          style={{
                            gridTemplateColumns: `repeat(${dims.baysPerSide}, minmax(0, 1fr))`,
                          }}
                        >
                          {bayIndices.map((bi) => {
                            const slotItems = island.items.filter(
                              (it) => it.zone === 'lado_b' && (it.bayIndex ?? 0) === bi
                            );
                            const bayCode = `B${bi + 1}`;
                            return (
                              <div key={`b_${bi}`} className="island-square">
                                <div className="island-square-hdr is-b">
                                  <strong>{bayCode}</strong>
                                </div>
                                {renderSlotItems(
                                  island,
                                  'lado_b',
                                  slotItems,
                                  bi,
                                  `Lado B • ${bayCode}`,
                                  bayCode
                                )}
                              </div>
                            );
                          })}
                        </div>
                        <div className="island-side-banner is-b">
                          <span>LADO B</span>
                          <small>B1 – B{dims.baysPerSide}</small>
                        </div>
                      </div>
                    </div>

                    {dims.hasHead2 && (
                      <div className="island-head-col is-head2">
                        <div className="island-head-hdr">
                          <span className="island-head-letter">D</span>
                          <span className="island-head-label">{head2Label}</span>
                          <span className="island-head-dir">Ponta D ►</span>
                        </div>
                        {renderSlotItems(island, 'cab_2', head2Items, undefined, head2Label, 'D')}
                      </div>
                    )}
                  </div>
                </div>

                {/* Compact visual guide legend for layout assembly */}
                <div className="island-guide-legend">
                  <span className="island-legend-item">
                    <i className="is-a" /> <strong>A / B</strong> Balcões laterais (vertical)
                  </span>
                  {dims.hasAerial && (
                    <span className="island-legend-item">
                      <i className="is-ae" /> <strong>PA</strong> Face A · <i className="is-aeb" />{' '}
                      <strong>PB</strong> Face B (prateleira central)
                    </span>
                  )}
                  {(dims.hasHead1 || dims.hasHead2) && (
                    <span className="island-legend-item">
                      <i className="is-cd" /> <strong>C / D</strong> Cabeças (pontas)
                    </span>
                  )}
                  <span className="island-legend-item is-tip">
                    Leitura: posição (ex. <strong>A1.1</strong>) + produto +{' '}
                    <strong>[cód.]</strong> + embalagem
                  </span>
                </div>
              </section>
            );
          })}
        </div>
      )}

      <footer className="islands-print-footer">
        <div>
          <strong>Adonai Studio de Padronização de Açougue</strong> • {store.name}
          {todayStr ? ` • Emitido em ${todayStr}` : ''}
        </div>
        <div className="islands-sign-line">Visto Encarregado / Gerência</div>
      </footer>
        </>
      )}
    </div>
  );
};
