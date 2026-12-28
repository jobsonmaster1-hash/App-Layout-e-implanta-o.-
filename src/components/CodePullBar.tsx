import React, { useMemo, useState } from 'react';
import { trayClass } from '../data/adonaiData';
import { MASTER_CODES_META } from '../data/masterCodes';
import { BoardData, BoardKey, CatalogItem, OSTask } from '../types';
import { CodeLookupMatch, lookupProductByCodeQuery } from '../utils/realtimeAlerts';

interface CodePullBarProps {
  activeBoardKey: BoardKey;
  activeBoardLabel: string;
  catalog: CatalogItem[];
  boards: Record<BoardKey, BoardData>;
  osTasks: OSTask[];
  bovSyncWithPb: boolean;
  armedItem: { code: string; name: string; tray: string } | null;
  onArmPlacement: (item: { code: string; name: string; tray: string }) => void;
  onCancelPlacement: () => void;
  onApplyToNextEmpty: (item: { code: string; name: string; tray: string }) => void;
  onNavigateToCell: (boardKey: BoardKey, rowIndex: number, colIndex: number) => void;
  onToggleCriticalStock: (
    item: { code: string; name: string; tray: string },
    nextCritical: boolean
  ) => void;
  onSaveToCatalog?: (item: CatalogItem) => void;
}

function getSourceBadge(source: CodeLookupMatch['source']): { label: string; className: string } {
  switch (source) {
    case 'both':
      return { label: 'Prancha + Catálogo', className: 'is-both' };
    case 'board':
      return { label: 'Prancha', className: 'is-board' };
    case 'master':
      return { label: `Base ${MASTER_CODES_META.totalRecords}`, className: 'is-master' };
    default:
      return { label: 'Catálogo', className: 'is-catalog' };
  }
}

export const CodePullBar: React.FC<CodePullBarProps> = ({
  activeBoardLabel,
  catalog,
  boards,
  osTasks,
  bovSyncWithPb,
  armedItem,
  onArmPlacement,
  onCancelPlacement,
  onApplyToNextEmpty,
  onNavigateToCell,
  onToggleCriticalStock,
  onSaveToCatalog,
}) => {
  const [query, setQuery] = useState('');
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [submittedEmpty, setSubmittedEmpty] = useState(false);

  const matches = useMemo(
    () =>
      lookupProductByCodeQuery(query, catalog, boards, osTasks, {
        bovSyncWithPb,
        limit: 10,
        includeMasterMemory: true,
      }),
    [query, catalog, boards, osTasks, bovSyncWithPb]
  );

  const selectedIndex = useMemo(() => {
    if (matches.length === 0) return -1;
    if (selectedKey) {
      const idx = matches.findIndex((m) => `${m.code}|${m.name}` === selectedKey);
      if (idx >= 0) return idx;
    }
    return 0;
  }, [matches, selectedKey]);

  const selectedMatch: CodeLookupMatch | null =
    selectedIndex >= 0 ? matches[selectedIndex] : null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) {
      setSubmittedEmpty(true);
      return;
    }
    setSubmittedEmpty(false);
    if (matches.length > 0) {
      const target = selectedMatch || matches[0];
      setSelectedKey(`${target.code}|${target.name}`);
      onArmPlacement({ code: target.code, name: target.name, tray: target.tray });
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      if (query) {
        e.preventDefault();
        setQuery('');
        setSelectedKey(null);
      }
      return;
    }
    if (matches.length <= 1) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      const nextIdx = (selectedIndex + 1) % matches.length;
      const next = matches[nextIdx];
      setSelectedKey(`${next.code}|${next.name}`);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      const prevIdx = (selectedIndex - 1 + matches.length) % matches.length;
      const prev = matches[prevIdx];
      setSelectedKey(`${prev.code}|${prev.name}`);
    }
  };

  const srcBadge = selectedMatch ? getSourceBadge(selectedMatch.source) : null;

  return (
    <div className="code-pull-wrap no-print" data-testid="code-pull-bar">
      <form className="code-pull-bar" onSubmit={handleSubmit}>
        <label className="cpb-label" htmlFor="code-pull-input">
          🔎 Puxar por código
          <span
            className="cpb-memory-count"
            title={`Memória ativa: catálogo da loja + ${MASTER_CODES_META.totalRecords} códigos oficiais do PDF`}
          >
            {MASTER_CODES_META.totalRecords}+
          </span>
        </label>
        <div className="cpb-input-group">
          <input
            id="code-pull-input"
            type="text"
            className="cpb-input"
            data-testid="code-pull-input"
            value={query}
            onKeyDown={handleKeyDown}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedKey(null);
              setSubmittedEmpty(false);
            }}
            placeholder="PLU (ex: 5123, 4214) ou nome/categoria..."
            autoComplete="off"
          />
          {query && (
            <button
              type="button"
              className="cpb-clear-btn"
              data-testid="code-pull-clear"
              onClick={() => {
                setQuery('');
                setSelectedKey(null);
                setSubmittedEmpty(false);
              }}
              aria-label="Limpar busca por código"
              title="Limpar código"
            >
              ✕
            </button>
          )}
        </div>
        <button
          type="submit"
          className="btn btn-pb cpb-submit-btn"
          data-testid="code-pull-submit"
          title="Puxar produto pelo código e clicar na célula da prancha para aplicar"
        >
          Puxar Corte
        </button>

        {selectedMatch && (
          <div className="cpb-inline-result" data-testid="code-pull-match">
            <span className="cpb-match-code">{selectedMatch.code}</span>
            <strong
              className="cpb-match-name"
              title={
                selectedMatch.officialName && selectedMatch.officialName !== selectedMatch.name
                  ? `PDF Oficial: ${selectedMatch.officialName}`
                  : selectedMatch.name
              }
            >
              {selectedMatch.name}
            </strong>
            <span className={`sum-tray-chip ${trayClass(selectedMatch.tray)}`}>
              {selectedMatch.tray}
            </span>
            <span className="cpb-match-protein" title={selectedMatch.categoryLabel}>
              {selectedMatch.emoji} {selectedMatch.category}
            </span>
            {srcBadge && (
              <span className={`cpb-origin-tag ${srcBadge.className}`} data-testid="code-pull-origin">
                {srcBadge.label}
              </span>
            )}
            {selectedMatch.isRevisar && (
              <span
                className="cpb-revisar-tag"
                data-testid="code-pull-revisar"
                title="Este código está marcado como REVISAR na lista oficial (PDF). Confira antes de padronizar."
              >
                ⚠️ REVISAR
              </span>
            )}
            {selectedMatch.criticalStock && (
              <span className="cpb-status-crit" title={selectedMatch.criticalReason}>
                EST. CRÍTICO
              </span>
            )}
            <div className="cpb-match-actions">
              <button
                type="button"
                className="btn btn-green"
                data-testid="code-pull-arm-btn"
                onClick={() =>
                  onArmPlacement({
                    code: selectedMatch.code,
                    name: selectedMatch.name,
                    tray: selectedMatch.tray,
                  })
                }
                title={`Selecionar para clicar em uma célula da ${activeBoardLabel}`}
              >
                📥 Clicar p/ Aplicar
              </button>
              <button
                type="button"
                className="btn"
                data-testid="code-pull-next-empty-btn"
                onClick={() =>
                  onApplyToNextEmpty({
                    code: selectedMatch.code,
                    name: selectedMatch.name,
                    tray: selectedMatch.tray,
                  })
                }
                title={`Inserir na primeira posição vazia da ${activeBoardLabel}`}
              >
                ➕ Próx. Vazia
              </button>
              {selectedMatch.source === 'master' && onSaveToCatalog && (
                <button
                  type="button"
                  className="btn btn-pb"
                  data-testid="code-pull-save-catalog-btn"
                  onClick={() =>
                    onSaveToCatalog({
                      c: selectedMatch.code,
                      n: selectedMatch.name,
                      t: selectedMatch.tray,
                      p: selectedMatch.protein,
                    })
                  }
                  title="Fixar este código da base oficial (931) no catálogo permanente da loja"
                >
                  💾 Fixar no Catálogo
                </button>
              )}
              {selectedMatch.placements.length > 0 && (
                <button
                  type="button"
                  className="btn btn-pb"
                  data-testid="code-pull-locate-btn"
                  onClick={() => {
                    const p = selectedMatch.placements[0];
                    onNavigateToCell(p.boardKey, p.rowIndex, p.colIndex);
                  }}
                  title={`Abrir ${selectedMatch.placements[0].boardLabel} (${selectedMatch.placements[0].slotAddress})`}
                >
                  📍 {selectedMatch.placements[0].boardLabel}
                  {selectedMatch.placements.length > 1
                    ? ` (+${selectedMatch.placements.length - 1})`
                    : ''}
                </button>
              )}
              <button
                type="button"
                className={`btn ${selectedMatch.criticalStock ? 'btn-green' : 'btn-red'}`}
                data-testid="code-pull-critical-btn"
                onClick={() =>
                  onToggleCriticalStock(
                    {
                      code: selectedMatch.code,
                      name: selectedMatch.name,
                      tray: selectedMatch.tray,
                    },
                    !selectedMatch.criticalStock
                  )
                }
                title={
                  selectedMatch.criticalStock
                    ? 'Normalizar estoque deste código'
                    : 'Marcar estoque crítico / ruptura para este código'
                }
              >
                {selectedMatch.criticalStock ? '✅ Normalizar' : '🔴 Crítico'}
              </button>
            </div>
          </div>
        )}

        {query.trim().length > 0 && matches.length === 0 && (
          <span className="cpb-not-found" data-testid="code-pull-empty">
            Nenhum produto encontrado para “{query.trim()}”.
          </span>
        )}
        {submittedEmpty && !query.trim() && (
          <span className="cpb-not-found">Informe um código PLU ou nome.</span>
        )}
      </form>

      {matches.length > 1 && (
        <div
          className="cpb-suggestions"
          role="listbox"
          aria-label="Produtos correspondentes ao código"
        >
          {matches.map((m) => {
            const k = `${m.code}|${m.name}`;
            const isSel = selectedMatch && `${selectedMatch.code}|${selectedMatch.name}` === k;
            const badge = getSourceBadge(m.source);
            return (
              <button
                key={k}
                type="button"
                role="option"
                aria-selected={Boolean(isSel)}
                className={`cpb-sug-item ${isSel ? 'is-selected' : ''} ${
                  m.criticalStock ? 'is-crit' : ''
                }`}
                onClick={() => setSelectedKey(k)}
              >
                <b>{m.code}</b>
                <span className="cpb-sug-emoji" aria-hidden="true">
                  {m.emoji}
                </span>
                <span>{m.name}</span>
                <small>{m.tray}</small>
                {m.isRevisar && <i className="cpb-sug-rev">REV</i>}
                {m.placements.length > 0 ? (
                  <em>
                    {m.placements[0].boardLabel}
                    {m.placements.length > 1 ? ` +${m.placements.length - 1}` : ''}
                  </em>
                ) : (
                  <em className={`cpb-sug-origin ${badge.className}`}>{badge.label}</em>
                )}
              </button>
            );
          })}
        </div>
      )}

      {armedItem && (
        <div className="cpb-armed-banner" data-testid="code-pull-armed-banner" role="status">
          <span>
            📥 Modo aplicar ativo na <b>{activeBoardLabel}</b>: clique em qualquer célula para gravar{' '}
            <b>
              [{armedItem.code}] {armedItem.name} ({armedItem.tray})
            </b>
          </span>
          <button
            type="button"
            className="btn"
            data-testid="code-pull-cancel-arm"
            onClick={onCancelPlacement}
          >
            Cancelar
          </button>
        </div>
      )}
    </div>
  );
};
