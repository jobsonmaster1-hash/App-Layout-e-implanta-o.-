import React, { useMemo, useState } from 'react';
import { BASE_CATALOG } from '../data/adonaiData';
import { BoardKey, CatalogItem, OSTask } from '../types';
import {
  classifyMeatProduct,
  detectTrayFromProductName,
  MEAT_CATEGORIES,
  MeatCategory,
  normalizeCategoryText,
} from '../utils/categoryEmoji';
import {
  buildUnifiedMasterMemory,
  filterAndRankMasterMemory,
  getMasterCodeByExact,
  getMasterMemoryStats,
  MASTER_CODES_META,
  MasterMemoryEntry,
  masterEntryToCatalogItem,
} from '../utils/masterCodeMemory';
import {
  buildAlertCutKey,
  buildAlertNameTrayKey,
  isCriticalStockQuantity,
} from '../utils/realtimeAlerts';
import {
  isMissingOrPendingCode,
  isPendingBoardCode,
  StudioSummary,
} from '../utils/summaryMetrics';

interface CatalogViewProps {
  catalog: CatalogItem[];
  summary: StudioSummary;
  filterMode: 'all' | 'uncoded';
  osTasks?: OSTask[];
  albumCutKeys?: Set<string>;
  albumCount?: number;
  onFilterModeChange: (mode: 'all' | 'uncoded') => void;
  onSelectBoard: (key: BoardKey) => void;
  onAddCatalogItem: (item: CatalogItem) => void;
  onAddToCutAlbum?: (item: CatalogItem) => void;
  onOpenCutAlbum?: () => void;
  onNotify: (msg: string) => void;
}

type CatalogSourceTab = 'active' | 'memory';

export const CatalogView: React.FC<CatalogViewProps> = ({
  catalog,
  summary,
  filterMode,
  osTasks = [],
  albumCutKeys,
  albumCount = 0,
  onFilterModeChange,
  onSelectBoard,
  onAddCatalogItem,
  onAddToCutAlbum,
  onOpenCutAlbum,
  onNotify,
}) => {
  const [sourceTab, setSourceTab] = useState<CatalogSourceTab>('active');
  const [textQuery, setTextQuery] = useState('');
  const [codeQuery, setCodeQuery] = useState('');
  const [code, setCode] = useState('');
  const [withoutCode, setWithoutCode] = useState(false);
  const [name, setName] = useState('');
  const [prot, setProt] = useState('Bovinos');
  const [tray, setTray] = useState('B-3');
  const [categoryFilter, setCategoryFilter] = useState<MeatCategory | 'ALL'>('ALL');
  const [onlyCriticalStock, setOnlyCriticalStock] = useState<boolean>(false);
  const [onlyRevisar, setOnlyRevisar] = useState<boolean>(false);

  const unifiedEntries = useMemo(
    () => buildUnifiedMasterMemory(catalog, { baseCatalogCount: BASE_CATALOG.length }),
    [catalog]
  );

  const memoryStats = useMemo(() => getMasterMemoryStats(unifiedEntries), [unifiedEntries]);

  const activeEntries = useMemo(
    () => unifiedEntries.filter((e) => e.inUserCatalog),
    [unifiedEntries]
  );

  const activeCategoryCounts = useMemo(() => {
    return getMasterMemoryStats(activeEntries).byCategory;
  }, [activeEntries]);

  const displayedStats = sourceTab === 'memory' ? memoryStats : getMasterMemoryStats(activeEntries);
  const scopeEntries = sourceTab === 'memory' ? unifiedEntries : activeEntries;

  const criticalLookup = useMemo(() => {
    const exact = new Map<string, string>();
    const byCode = new Map<string, string>();
    const byNameTray = new Map<string, string>();
    const byName = new Map<string, string>();
    osTasks.forEach((task) => {
      const ev = isCriticalStockQuantity(task.producedQty, task.meta, task.status);
      if (!ev.isCritical) return;
      const reason = ev.reason || 'Estoque crítico';
      const normCode = String(task.code || '').trim().toUpperCase();
      exact.set(buildAlertCutKey(task.code || '---', task.name || '', task.tray || 'B-3'), reason);
      if (normCode && !isPendingBoardCode(normCode)) {
        byCode.set(normCode, reason);
      }
      byNameTray.set(buildAlertNameTrayKey(task.name || '', task.tray || 'B-3'), reason);
      const normName = String(task.name || '').trim().toUpperCase();
      if (normName) byName.set(normName, reason);
    });
    return { exact, byCode, byNameTray, byName };
  }, [osTasks]);

  const getItemCriticalReason = (item: Pick<MasterMemoryEntry, 'c' | 'n' | 't'>): string | null => {
    const normCode = String(item.c || '').trim().toUpperCase();
    return (
      criticalLookup.exact.get(buildAlertCutKey(item.c, item.n, item.t)) ||
      (normCode && !isPendingBoardCode(normCode) ? criticalLookup.byCode.get(normCode) : undefined) ||
      criticalLookup.byNameTray.get(buildAlertNameTrayKey(item.n, item.t)) ||
      criticalLookup.byName.get(item.n.trim().toUpperCase()) ||
      null
    );
  };

  const criticalCatalogCount = useMemo(
    () => activeEntries.filter((item) => Boolean(getItemCriticalReason(item))).length,
    [activeEntries, criticalLookup]
  );

  const filtered = useMemo(() => {
    const codeNorm = normalizeCategoryText(codeQuery);
    const ranked = filterAndRankMasterMemory(scopeEntries, textQuery, {
      categoryFilter,
      onlyRevisar: sourceTab === 'memory' ? onlyRevisar : false,
      onlyUserCatalog: sourceTab === 'active',
    });

    return ranked.filter((entry) => {
      if (filterMode === 'uncoded' && !isMissingOrPendingCode(entry.c)) return false;
      if (codeNorm && !normalizeCategoryText(entry.c).includes(codeNorm)) return false;
      if (onlyCriticalStock && !getItemCriticalReason(entry)) return false;
      return true;
    });
  }, [
    scopeEntries,
    textQuery,
    codeQuery,
    categoryFilter,
    onlyRevisar,
    filterMode,
    onlyCriticalStock,
    sourceTab,
    criticalLookup,
  ]);

  const quickCodeHint = useMemo(() => {
    if (withoutCode || !code.trim()) return null;
    const hit = getMasterCodeByExact(code.trim());
    if (!hit) return null;
    const cls = classifyMeatProduct(hit.name);
    return {
      code: hit.code,
      rawName: hit.name,
      cleanName: cls.cleanName,
      emoji: cls.emoji,
      proteinGroup: cls.proteinGroup,
      category: cls.category,
      tray: detectTrayFromProductName(hit.name),
      isRevisar: cls.isRevisar,
    };
  }, [code, withoutCode]);

  const hasActiveFilter =
    textQuery.trim().length > 0 ||
    codeQuery.trim().length > 0 ||
    categoryFilter !== 'ALL' ||
    filterMode !== 'all' ||
    onlyCriticalStock ||
    onlyRevisar;

  const handleSave = () => {
    const c = withoutCode ? '---' : code.trim();
    const n = name.trim();
    if (!n || (!withoutCode && !c)) {
      onNotify('⚠️ Preencha código e nome.');
      return;
    }
    onAddCatalogItem({ c, n, p: prot, t: tray });
    setCode('');
    setWithoutCode(false);
    setName('');
    onNotify(`✅ Salvo no catálogo: [${c}] ${n}`);
  };

  const handlePinMasterEntry = (entry: MasterMemoryEntry) => {
    const item = masterEntryToCatalogItem(entry);
    onAddCatalogItem(item);
    onNotify(`💾 ${entry.emoji} [${entry.c}] ${entry.n} fixado no catálogo da loja!`);
  };

  const { totalCatalogItems, uncodedCatalogCount, catalogByProtein, allBoards, perBoard } = summary;
  const occColor =
    allBoards.percent >= 90 ? '#16a34a' : allBoards.percent >= 60 ? '#d97706' : '#dc2626';

  return (
    <div className="cat-container">
      <div className="cat-header-bar">
        <div>
          <h2 style={{ fontSize: '17px', color: '#0e223d', fontWeight: 900 }}>
            📚 Catálogo Inteligente &amp; Memória de PLUs ({MASTER_CODES_META.totalRecords}+)
          </h2>
          <p className="cat-header-sub">
            🐂 Bovinos • 🐷 Suínos • 🐔 Aves • 🐑 Cordeiro • 🌭 Embutidos • 🥓 Defumados • 🫀 Miúdos • 🍲 Salgados • 🔥 Kits
          </p>
        </div>
        <div className="cat-header-actions no-print">
          {onOpenCutAlbum && (
            <button
              type="button"
              className="btn btn-bov no-print"
              onClick={onOpenCutAlbum}
            >
              🥩 Álbum de Fichas ({albumCount})
            </button>
          )}
        </div>
      </div>

      <div className="cat-memory-tabs no-print" role="tablist" aria-label="Origem dos códigos">
        <button
          type="button"
          role="tab"
          aria-selected={sourceTab === 'active'}
          data-testid="catalog-tab-active"
          className={`cat-memory-tab ${sourceTab === 'active' ? 'is-active' : ''}`}
          onClick={() => {
            setSourceTab('active');
            setOnlyRevisar(false);
          }}
        >
          📚 Catálogo Ativo ({catalog.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={sourceTab === 'memory'}
          data-testid="catalog-tab-memory"
          className={`cat-memory-tab ${sourceTab === 'memory' ? 'is-active' : ''}`}
          onClick={() => setSourceTab('memory')}
        >
          🗄️ Memória Oficial {MASTER_CODES_META.totalRecords}+ ({memoryStats.totalUnified})
        </button>
        <span className="cat-memory-meta">
          {memoryStats.masterOnlyCount} extras do PDF prontos para uso •{' '}
          {memoryStats.revisarCount} marcados como REVISAR
        </span>
      </div>

      <div className="cat-search-bar no-print" role="search" aria-label="Filtros do catálogo">
        <label className="cat-search-field cat-search-text">
          <span className="cat-search-lbl">🔎 Corte / Marca / Categoria</span>
          <input
            type="text"
            aria-label="Filtrar catálogo por texto"
            data-testid="catalog-filter-text"
            value={textQuery}
            placeholder="Ex: Picanha Bassi, Cordeiro, Linguiça, Bacon, Moela..."
            onChange={(e) => setTextQuery(e.target.value)}
          />
        </label>
        <label className="cat-search-field cat-search-code">
          <span className="cat-search-lbl"># Código PLU</span>
          <input
            type="text"
            aria-label="Filtrar catálogo por código"
            data-testid="catalog-filter-code"
            value={codeQuery}
            placeholder="Ex: 5426, 4214 ou ---"
            onChange={(e) => setCodeQuery(e.target.value)}
          />
        </label>
        <div className="cat-search-meta">
          <span className="cat-search-count" data-testid="catalog-filter-count">
            {filtered.length} de {scopeEntries.length} cortes
          </span>
          {hasActiveFilter && (
            <button
              type="button"
              className="btn"
              data-testid="catalog-filter-clear"
              onClick={() => {
                setTextQuery('');
                setCodeQuery('');
                setCategoryFilter('ALL');
                setOnlyCriticalStock(false);
                setOnlyRevisar(false);
                if (filterMode !== 'all') onFilterModeChange('all');
              }}
            >
              ✕ Limpar
            </button>
          )}
        </div>
      </div>

      <section className="cat-summary-grid" aria-label="Resumo do catálogo e prateleiras">
        <div className="cat-summary-card">
          <span className="cat-summary-title">
            {sourceTab === 'memory'
              ? `Memória Unificada (Loja + PDF ${MASTER_CODES_META.totalRecords})`
              : 'Total de itens cadastrados'}
          </span>
          <strong className="cat-summary-value" data-testid="cat-summary-total">
            {sourceTab === 'memory' ? memoryStats.totalUnified : totalCatalogItems}
          </strong>
          <span className="cat-summary-sub">
            {sourceTab === 'memory'
              ? `${memoryStats.totalCatalogEntries} no catálogo da loja + ${memoryStats.masterOnlyCount} extras do PDF`
              : `🐂 ${catalogByProtein.Bovinos} Bov • 🐷 ${catalogByProtein.Suínos} Suí • 🐔 ${catalogByProtein.Aves} Ave • ⚪ ${catalogByProtein.Diversos} Div`}
          </span>
          <div className="cat-emoji-pills no-print" aria-label="Filtrar por categoria com emoji">
            <button
              type="button"
              className={`cat-emoji-pill ${categoryFilter === 'ALL' ? 'is-active' : ''}`}
              onClick={() => setCategoryFilter('ALL')}
            >
              🍽️ Todas ({displayedStats.totalUnified})
            </button>
            {(sourceTab === 'memory' ? memoryStats.byCategory : activeCategoryCounts).map((cat) => (
              <button
                key={cat.category}
                type="button"
                data-testid={`cat-pill-${cat.category}`}
                className={`cat-emoji-pill ${categoryFilter === cat.category ? 'is-active' : ''}`}
                onClick={() =>
                  setCategoryFilter(categoryFilter === cat.category ? 'ALL' : cat.category)
                }
                title={cat.label}
              >
                {cat.emoji} {cat.category} <b>{cat.count}</b>
              </button>
            ))}
          </div>
        </div>

        <div
          className={`cat-summary-card ${
            criticalCatalogCount > 0
              ? 'is-crit-alert'
              : uncodedCatalogCount > 0 || allBoards.uncodedPositions > 0
                ? 'is-warn'
                : 'is-ok'
          }`}
        >
          <span className="cat-summary-title">Alertas em tempo real (código &amp; estoque)</span>
          <strong className="cat-summary-value" data-testid="cat-summary-uncoded">
            {uncodedCatalogCount} sem cód. • {criticalCatalogCount} est. crítico
          </strong>
          <span className="cat-summary-sub">
            {allBoards.uncodedPositions} posições pendentes nas pranchas
          </span>
          <div className="cat-filter-pills no-print">
            <button
              type="button"
              className={`btn ${
                filterMode === 'all' && !onlyCriticalStock && !onlyRevisar ? 'active-std' : ''
              }`}
              onClick={() => {
                setOnlyCriticalStock(false);
                setOnlyRevisar(false);
                onFilterModeChange('all');
              }}
            >
              Todos ({scopeEntries.length})
            </button>
            <button
              type="button"
              data-testid="cat-filter-uncoded-btn"
              className={`btn ${filterMode === 'uncoded' ? 'btn-warn' : ''}`}
              onClick={() => {
                setOnlyCriticalStock(false);
                setOnlyRevisar(false);
                onFilterModeChange(filterMode === 'uncoded' ? 'all' : 'uncoded');
              }}
            >
              ⚠️ Sem código ({uncodedCatalogCount})
            </button>
            <button
              type="button"
              data-testid="cat-filter-critical-btn"
              className={`btn ${onlyCriticalStock ? 'btn-red' : ''}`}
              onClick={() => setOnlyCriticalStock((prev) => !prev)}
            >
              🔴 Est. Crítico ({criticalCatalogCount})
            </button>
            {sourceTab === 'memory' && (
              <button
                type="button"
                data-testid="cat-filter-revisar-btn"
                className={`btn ${onlyRevisar ? 'btn-warn' : ''}`}
                onClick={() => setOnlyRevisar((prev) => !prev)}
              >
                🔍 Revisar ({memoryStats.revisarCount})
              </button>
            )}
          </div>
        </div>

        <div className="cat-summary-card">
          <span className="cat-summary-title">Ocupação das prateleiras (tempo real)</span>
          <strong className="cat-summary-value" data-testid="cat-summary-occupancy">
            {allBoards.percent}% ({allBoards.occupied}/{allBoards.total})
          </strong>
          <div className="cat-occ-track">
            <div
              className="cat-occ-fill"
              style={{ width: `${allBoards.percent}%`, backgroundColor: occColor }}
            />
          </div>
          <div className="cat-board-chips no-print">
            {perBoard.map((b) => (
              <button
                key={b.key}
                type="button"
                className={`cat-board-chip ${summary.activeBoardKey === b.key ? 'is-active' : ''}`}
                onClick={() => onSelectBoard(b.key)}
                title={`Abrir ${b.shortLabel}`}
              >
                {b.shortLabel}: {b.occupied}/{b.total}
              </button>
            ))}
          </div>
        </div>
      </section>

      <div
        className="no-print cat-quick-add"
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: '6px',
          alignItems: 'center',
          marginBottom: '10px',
          background: '#f1f5f9',
          padding: '8px',
          borderRadius: '6px',
        }}
      >
        <input
          type="text"
          aria-label="Código do produto"
          value={withoutCode ? '---' : code}
          disabled={withoutCode}
          placeholder="Cód."
          style={{
            background: withoutCode ? '#e2e8f0' : '#fff',
            color: '#0f172a',
            width: '92px',
          }}
          onChange={(e) => setCode(e.target.value)}
        />
        {quickCodeHint && (
          <button
            type="button"
            className="btn btn-pb cat-quick-hint-btn"
            onClick={() => {
              setName(quickCodeHint.cleanName);
              setProt(quickCodeHint.proteinGroup);
              setTray(quickCodeHint.tray);
              onNotify(
                `⚡ Preenchido da Memória Oficial: ${quickCodeHint.emoji} ${quickCodeHint.cleanName}`
              );
            }}
            title={`Puxar automaticamente da lista oficial: ${quickCodeHint.rawName}`}
          >
            ⚡ {quickCodeHint.emoji} {quickCodeHint.cleanName}
          </button>
        )}
        <label
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '4px',
            fontSize: '11px',
            fontWeight: 700,
            color: '#0e223d',
            cursor: 'pointer',
          }}
        >
          <input
            type="checkbox"
            checked={withoutCode}
            onChange={(e) => setWithoutCode(e.target.checked)}
          />
          Sem código
        </label>
        <input
          type="text"
          aria-label="Nome do produto"
          value={name}
          placeholder="Nome Produto"
          style={{ background: '#fff', color: '#0f172a', flex: 1, minWidth: '180px' }}
          onChange={(e) => {
            const val = e.target.value;
            setName(val);
            setTray(detectTrayFromProductName(val));
            if (val.trim().length >= 3) {
              setProt(classifyMeatProduct(val).proteinGroup);
            }
          }}
        />
        <select
          aria-label="Proteína"
          value={prot}
          style={{ background: '#fff', color: '#0f172a', width: '125px' }}
          onChange={(e) => setProt(e.target.value)}
        >
          <option value="Bovinos">🐂 Bovinos</option>
          <option value="Suínos">🐷 Suínos</option>
          <option value="Aves">🐔 Aves</option>
          <option value="Diversos">⚪ Diversos</option>
        </select>
        <select
          aria-label="Embalagem"
          value={tray}
          style={{ background: '#fff', color: '#0f172a', width: '95px' }}
          onChange={(e) => setTray(e.target.value)}
        >
          <option>B-2</option>
          <option>B-3</option>
          <option>B-4</option>
          <option>ATM</option>
          <option>VÁC</option>
          <option>PCT</option>
          <option>KIT</option>
        </select>
        <button type="button" className="btn btn-green" onClick={handleSave}>
          ➕ Salvar
        </button>
      </div>

      <div className="cat-table-wrap">
        <table className="cat-table">
          <thead>
            <tr>
              <th>Código</th>
              <th>Produto</th>
              <th>Categoria</th>
              <th>Embalagem</th>
              <th>Origem</th>
              <th className="no-print">Ações</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr>
                <td
                  colSpan={6}
                  style={{ textAlign: 'center', padding: '16px', color: '#64748b' }}
                >
                  Nenhum produto encontrado para este filtro.
                </td>
              </tr>
            ) : (
              filtered.map((x, i) => {
                const missingCode = isMissingOrPendingCode(x.c);
                const criticalReason = getItemCriticalReason(x);
                const catMeta = MEAT_CATEGORIES[x.category];
                const inAlbum = Boolean(
                  albumCutKeys?.has(`${x.c.trim().toUpperCase()}|${x.n.trim().toUpperCase()}`)
                );
                const showOfficialDiff =
                  Boolean(x.officialName) &&
                  normalizeCategoryText(x.officialName || '') !== normalizeCategoryText(x.n);

                return (
                  <tr
                    key={`${x.c}-${x.n}-${i}`}
                    className={[
                      criticalReason ? 'cat-row-critical' : '',
                      missingCode ? 'cat-row-pending' : '',
                      x.isRevisar ? 'cat-row-revisar' : '',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                  >
                    <td>
                      {missingCode ? (
                        <span className="code-warn-pill">⚠️ {x.c || '---'}</span>
                      ) : (
                        <b>{x.c}</b>
                      )}
                    </td>
                    <td>
                      <div className="cat-prod-cell">
                        <span>
                          <span className="cat-row-emoji" aria-hidden="true">
                            {x.emoji}
                          </span>{' '}
                          {x.n}
                        </span>
                        {x.isRevisar && (
                          <span
                            className="cat-revisar-flag"
                            title="Registro sinalizado com REVISAR na base oficial (PDF)."
                          >
                            ⚠️ REVISAR
                          </span>
                        )}
                        {criticalReason && (
                          <span className="cat-critical-flag" title={criticalReason}>
                            🔴 EST. CRÍTICO
                          </span>
                        )}
                      </div>
                      {showOfficialDiff && (
                        <div className="cat-official-sub">PDF: {x.officialName}</div>
                      )}
                    </td>
                    <td>
                      <span
                        className="cat-cat-badge"
                        style={{
                          background: catMeta.bg,
                          color: catMeta.fg,
                          borderColor: catMeta.border,
                        }}
                      >
                        {x.emoji} {x.category}
                      </span>
                    </td>
                    <td>
                      <span className={`tray-badge ${x.t}`}>{x.t}</span>
                    </td>
                    <td>
                      {x.inUserCatalog ? (
                        <span className="cat-origin-badge is-active">
                          {x.origin === 'custom' || x.origin === 'custom+master'
                            ? 'Loja'
                            : 'Padrão'}
                          {x.officialName ? ' + PDF' : ''}
                        </span>
                      ) : (
                        <span className="cat-origin-badge is-master">
                          Base {MASTER_CODES_META.totalRecords}
                        </span>
                      )}
                    </td>
                    <td className="no-print">
                      <div className="cat-row-actions">
                        {!x.inUserCatalog && (
                          <button
                            type="button"
                            className="btn btn-pb"
                            style={{ padding: '3px 8px', fontSize: '10.5px' }}
                            data-testid={`cat-pin-${x.c}`}
                            onClick={() => handlePinMasterEntry(x)}
                          >
                            💾 Fixar
                          </button>
                        )}
                        {onAddToCutAlbum && (
                          <button
                            type="button"
                            className={`btn ${inAlbum ? 'btn-green' : ''}`}
                            style={{ padding: '3px 8px', fontSize: '10.5px' }}
                            onClick={() => onAddToCutAlbum(masterEntryToCatalogItem(x))}
                          >
                            {inAlbum ? '✅ +1 Ficha' : '➕ Ficha'}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
