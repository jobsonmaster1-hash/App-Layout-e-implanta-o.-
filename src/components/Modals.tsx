import React, { useEffect, useState } from 'react';
import { detectTrayByName } from '../data/adonaiData';
import { BoardData, CatalogItem, CellTuple, ColDef, RowDef, StoreInfo } from '../types';
import { formatSlotAddress, validateSingleCellPlacement } from '../utils/bifeiraGovernance';
import { normalizeCatalogSearchText } from '../utils/catalogFilter';
import {
  ensureUniqueStoreId,
  MAX_STORE_ADDR_LEN,
  MAX_STORE_NAME_LEN,
  MAX_STORE_OS_CODE_LEN,
  sanitizeOsCode,
  slugifyStoreId,
  suggestStoreOsCode,
  validateNewStoreInput,
} from '../utils/customStores';
import {
  SECTOR_COLOR_PRESETS,
  getSectorContrastText,
  getSectorPresetByColor,
  normalizeSectorHex,
} from '../utils/sectorColors';

import { isPendingBoardCode } from '../utils/summaryMetrics';

interface CellEditModalProps {
  open: boolean;
  title: string;
  cell: CellTuple;
  catalog: CatalogItem[];
  slotMeta?: {
    board: BoardData;
    rowIndex: number;
    colIndex: number;
    isBifeira: boolean;
  };
  stockCritical?: boolean;
  stockCriticalReason?: string;
  onToggleCriticalStock?: (nextCritical: boolean) => void;
  hideFillCol?: boolean;
  clearLabel?: string;
  saveLabel?: string;
  onClose: () => void;
  onSave: (val: CellTuple) => void;
  onFillCol: (val: CellTuple) => void;
  onClear: () => void;
}

export const CellEditModal: React.FC<CellEditModalProps> = ({
  open,
  title,
  cell,
  catalog,
  slotMeta,
  stockCritical = false,
  stockCriticalReason,
  onToggleCriticalStock,
  hideFillCol = false,
  clearLabel = '🗑️ Limpar',
  saveLabel = '✅ Aplicar',
  onClose,
  onSave,
  onFillCol,
  onClear,
}) => {
  const [search, setSearch] = useState('');
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [tray, setTray] = useState('B-3');
  const [autoMsg, setAutoMsg] = useState('✨ Detecção automática ativa.');

  useEffect(() => {
    if (open) {
      setSearch('');
      setName(cell[0]);
      setCode(cell[1]);
      setTray(cell[2]);
      setAutoMsg(`✨ Atual: ${cell[0]} (${cell[1]}) → ${cell[2]}`);
    }
  }, [open, cell]);

  if (!open) return null;

  const q = normalizeCatalogSearchText(search);
  const suggestions = catalog
    .filter(
      (x) =>
        !q ||
        normalizeCatalogSearchText(x.c).includes(q) ||
        normalizeCatalogSearchText(x.n).includes(q) ||
        normalizeCatalogSearchText(x.p).includes(q)
    )
    .slice(0, 25);

  const handleSearchChange = (val: string) => {
    setSearch(val);
    const ex = catalog.find((x) => x.c.toLowerCase() === val.trim().toLowerCase());
    if (ex) {
      setCode(ex.c);
      setName(ex.n);
      setTray(ex.t);
      setAutoMsg(`⚡ Código ${ex.c} → ${ex.t}`);
    }
  };

  const handleCodeChange = (val: string) => {
    setCode(val);
    const f = catalog.find((x) => x.c.toLowerCase() === val.trim().toLowerCase());
    if (f) {
      setName(f.n);
      setTray(f.t);
      setAutoMsg(`⚡ ${f.c} → ${f.n} (${f.t})`);
    }
  };

  const handleNameChange = (val: string) => {
    setName(val);
    const t = detectTrayByName(val);
    setTray(t);
    setAutoMsg(`✨ Automático: ${t}`);
  };

  const currentVal: CellTuple = [name.trim() || '---', code.trim() || '---', tray];
  const isCodePending = isPendingBoardCode(currentVal[1]);
  const slotCoord = slotMeta
    ? formatSlotAddress(slotMeta.board, slotMeta.rowIndex, slotMeta.colIndex)
    : null;
  const liveConflicts =
    slotMeta?.isBifeira
      ? validateSingleCellPlacement(
          slotMeta.board,
          slotMeta.rowIndex,
          slotMeta.colIndex,
          currentVal,
          catalog
        ).filter((cf) => cf.type !== 'EMPTY_SLOT')
      : [];

  return (
    <div className="modal-backdrop open" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-hdr">
          <h3>{title}</h3>
          <button type="button" className="btn" onClick={onClose} aria-label="Fechar janela">
            ✖
          </button>
        </div>
        <div className="modal-body">
          {slotCoord && (
            <div className="cell-modal-slot-banner" data-testid="cell-modal-slot-banner">
              <strong>📍 Posição: {slotCoord.fullAddress}</strong>
              <span>
                {slotCoord.line.isBase
                  ? 'Linha Base (exclusiva para peças VÁC, salvo exceção aprovada)'
                  : 'Linhas L1–L5: priorizar B-2 / B-3 / B-4 / ATM / PCT / KIT (evitar VÁC)'}
              </span>
            </div>
          )}
          <div>
            <label>🔎 Buscar Código ou Produto:</label>
            <input
              type="text"
              value={search}
              placeholder="Buscar corte ou código..."
              onChange={(e) => handleSearchChange(e.target.value)}
            />
          </div>
          <div className="suggest-list">
            {suggestions.length === 0 ? (
              <div style={{ padding: '8px 10px', fontSize: '11.5px', color: '#64748b' }}>
                Nenhum corte encontrado no catálogo para essa busca.
              </div>
            ) : (
              suggestions.map((x, idx) => (
                <button
                  type="button"
                  key={`${x.c}-${idx}`}
                  className="suggest-item"
                  onClick={() => {
                    setCode(x.c);
                    setName(x.n);
                    setTray(x.t);
                    setAutoMsg(`⚡ ${x.c} → ${x.t}`);
                  }}
                >
                  <span>
                    [{x.c}] {x.n} <small>({x.p})</small>
                  </span>
                  <span className={`tray-badge ${x.t}`}>{x.t}</span>
                </button>
              ))
            )}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: '8px' }}>
            <div>
              <label>Código:</label>
              <input
                type="text"
                value={code}
                onChange={(e) => handleCodeChange(e.target.value)}
              />
            </div>
            <div>
              <label>Nome:</label>
              <input
                type="text"
                value={name}
                onChange={(e) => handleNameChange(e.target.value)}
              />
            </div>
          </div>
          <div className="auto-tag">{autoMsg}</div>
          <div>
            <label>Embalagem:</label>
            <select value={tray} onChange={(e) => setTray(e.target.value)}>
              <option>B-2</option>
              <option>B-3</option>
              <option>B-4</option>
              <option>ATM</option>
              <option>VÁC</option>
              <option>PCT</option>
              <option>KIT</option>
            </select>
          </div>
          {(onToggleCriticalStock || isCodePending) && (
            <div className="cell-modal-alerts-box" data-testid="cell-modal-alerts-box">
              {isCodePending && (
                <div className="cell-modal-alert-row is-warn">
                  <strong>⚠️ Código Pendente ({currentVal[1]})</strong>
                  <small>
                    Este corte ainda está sem código PLU definitivo no sistema/planograma.
                  </small>
                </div>
              )}
              {onToggleCriticalStock && (
                <div className={`cell-modal-alert-row ${stockCritical ? 'is-critical' : 'is-normal'}`}>
                  <div className="cell-modal-alert-copy">
                    <strong>
                      {stockCritical
                        ? `🔴 Estoque Crítico Ativo${stockCriticalReason ? ` (${stockCriticalReason})` : ''}`
                        : '🟢 Estoque Normal'}
                    </strong>
                    <small>
                      Sincronizado em tempo real com o Planograma, Modo Açougueiro e Ordem de Serviço.
                    </small>
                  </div>
                  <button
                    type="button"
                    data-testid="cell-modal-toggle-critical"
                    className={`btn ${stockCritical ? 'btn-green' : 'btn-red'}`}
                    onClick={() => onToggleCriticalStock(!stockCritical)}
                  >
                    {stockCritical ? '✅ Normalizar Estoque' : '🔴 Marcar Estoque Crítico'}
                  </button>
                </div>
              )}
            </div>
          )}
          {liveConflicts.length > 0 && (
            <div className="cell-modal-conflict-box" data-testid="cell-modal-conflict-box">
              {liveConflicts.map((cf) => (
                <div
                  key={cf.id}
                  className={`cell-modal-conflict-item ${
                    cf.severity === 'error' ? 'is-error' : 'is-warn'
                  }`}
                >
                  <strong>
                    {cf.severity === 'error' ? '⛔ Conflito Crítico:' : '⚠️ Alerta de Regra:'}{' '}
                    {cf.title}
                  </strong>
                  <small>{cf.detail}</small>
                </div>
              ))}
            </div>
          )}
        </div>
        <div className="modal-ftr">
          {!hideFillCol && (
            <button type="button" className="btn btn-green" onClick={() => onFillCol(currentVal)}>
              ⬇️ Preencher Coluna
            </button>
          )}
          <button type="button" className="btn btn-warn" onClick={onClear}>
            {clearLabel}
          </button>
          <button type="button" className="btn" onClick={onClose}>
            Cancelar
          </button>
          <button type="button" className="btn btn-gold" onClick={() => onSave(currentVal)}>
            {saveLabel}
          </button>
        </div>
      </div>
    </div>
  );
};

interface ColEditModalProps {
  open: boolean;
  colIndex: number;
  col: ColDef | null;
  onClose: () => void;
  onSave: (next: ColDef) => void;
  onMove: (dir: -1 | 1) => void;
  onInsert: (offset: 0 | 1, count?: number) => void;
  onDuplicate: () => void;
  onDelete: () => void;
}

export const ColEditModal: React.FC<ColEditModalProps> = ({
  open,
  colIndex,
  col,
  onClose,
  onSave,
  onMove,
  onInsert,
  onDuplicate,
  onDelete,
}) => {
  const [label, setLabel] = useState('');
  const [cmInput, setCmInput] = useState('50');
  const [sub, setSub] = useState('');
  const [color, setColor] = useState('#0e223d');
  const [insertQty, setInsertQty] = useState<number>(1);

  useEffect(() => {
    if (open && col) {
      setLabel(col.l);
      setCmInput(String(col.cm || 15));
      setSub(col.s);
      setColor(col.c);
      setInsertQty(1);
    }
  }, [open, col, colIndex]);

  if (!open || !col) return null;

  const parsedCm = Math.max(10, Math.min(200, parseInt(cmInput, 10) || 15));
  const normalizedColor = normalizeSectorHex(color);
  const activePreset = getSectorPresetByColor(normalizedColor);
  const previewTextColor = getSectorContrastText(normalizedColor);
  const isCustomColor = !activePreset;

  return (
    <div className="modal-backdrop open" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-hdr">
          <h3>
            Editar Frente {colIndex + 1} ({col.l})
          </h3>
          <button type="button" className="btn" onClick={onClose} aria-label="Fechar janela">
            ✖
          </button>
        </div>
        <div className="modal-body">
          <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '8px' }}>
            <div>
              <label>Título da Coluna:</label>
              <input type="text" value={label} onChange={(e) => setLabel(e.target.value)} />
            </div>
            <div>
              <label>Largura (cm):</label>
              <input
                type="number"
                min={10}
                max={200}
                value={cmInput}
                onChange={(e) => setCmInput(e.target.value)}
              />
            </div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
            <div>
              <label>Subtítulo / Frente:</label>
              <input type="text" value={sub} onChange={(e) => setSub(e.target.value)} />
            </div>
            <div>
              <label htmlFor="col-sector-color-select">Cor do Setor:</label>
              <select
                id="col-sector-color-select"
                data-testid="col-sector-color-select"
                value={activePreset ? activePreset.hex : normalizedColor}
                onChange={(e) => setColor(e.target.value)}
              >
                {SECTOR_COLOR_PRESETS.map((preset) => (
                  <option key={preset.id} value={preset.hex}>
                    {preset.label} ({preset.tag})
                  </option>
                ))}
                {isCustomColor && (
                  <option value={normalizedColor}>
                    Personalizada ({normalizedColor.toUpperCase()})
                  </option>
                )}
              </select>
            </div>
          </div>
          <div className="sector-preview-row">
            <span className="sector-preview-label">Prévia no Planograma:</span>
            <div
              className="sector-preview-pill"
              data-testid="col-sector-preview"
              style={{ background: normalizedColor, color: previewTextColor }}
            >
              <strong>{label.trim() || 'Setor'}</strong>
              <small>
                {sub.trim() || `F${colIndex + 1}`} • {activePreset?.label || 'Personalizado'}
              </small>
            </div>
          </div>
          <div className="sector-swatch-section">
            <div className="sector-swatch-title">
              Classificação rápida por cor (clique para aplicar):
            </div>
            <div className="sector-swatch-grid" data-testid="col-sector-swatch-grid">
              {SECTOR_COLOR_PRESETS.map((preset) => {
                const isSelected = activePreset?.id === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    className={`sector-swatch-chip ${isSelected ? 'is-selected' : ''}`}
                    data-testid={`sector-swatch-${preset.id}`}
                    aria-pressed={isSelected}
                    title={preset.description}
                    onClick={() => setColor(preset.hex)}
                  >
                    <span
                      className="sector-swatch-dot"
                      style={{ background: preset.hex }}
                      aria-hidden="true"
                    />
                    <span className="sector-swatch-name">{preset.label}</span>
                  </button>
                );
              })}
            </div>
            {activePreset && (
              <div className="sector-swatch-desc">{activePreset.description}</div>
            )}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '4px' }}>
            <label style={{ margin: 0, whiteSpace: 'nowrap' }}>Qtd. ao Inserir (1–10):</label>
            <select
              data-testid="modal-col-insert-qty"
              value={insertQty}
              onChange={(e) => setInsertQty(Math.max(1, Math.min(10, Number(e.target.value) || 1)))}
              style={{ width: '90px' }}
            >
              {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                <option key={n} value={n}>
                  {n} {n === 1 ? 'coluna' : 'colunas'}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="modal-ftr">
          <button type="button" className="btn" onClick={() => onMove(-1)}>
            ⬅ Esq.
          </button>
          <button type="button" className="btn" onClick={() => onMove(1)}>
            ➡ Dir.
          </button>
          <button type="button" className="btn btn-green" onClick={() => onInsert(0, insertQty)}>
            ➕⬅ +{insertQty} Esq.
          </button>
          <button type="button" className="btn btn-green" onClick={() => onInsert(1, insertQty)}>
            ➕➡ +{insertQty} Dir.
          </button>
          <button type="button" className="btn" onClick={onDuplicate}>
            📑 Duplicar
          </button>
          <button type="button" className="btn btn-red" onClick={onDelete}>
            🗑️ Excluir
          </button>
          <button
            type="button"
            className="btn btn-gold"
            onClick={() =>
              onSave({
                l: label.trim() || 'Setor',
                s: sub.trim() || `F${colIndex + 1}`,
                cm: parsedCm,
                c: color,
              })
            }
          >
            ✅ Salvar
          </button>
        </div>
      </div>
    </div>
  );
};

interface RowRenameModalProps {
  open: boolean;
  rowIndex: number;
  totalRows: number;
  row: RowDef | null;
  onClose: () => void;
  onSave: (name: string, sub: string, isBase?: number) => void;
  onMove: (dir: -1 | 1) => void;
  onInsert: (offset: 0 | 1, count?: number) => void;
  onDuplicate: () => void;
  onDelete: () => void;
}

export const RowRenameModal: React.FC<RowRenameModalProps> = ({
  open,
  rowIndex,
  totalRows,
  row,
  onClose,
  onSave,
  onMove,
  onInsert,
  onDuplicate,
  onDelete,
}) => {
  const [name, setName] = useState('');
  const [sub, setSub] = useState('');
  const [isBase, setIsBase] = useState(false);
  const [insertQty, setInsertQty] = useState<number>(1);

  useEffect(() => {
    if (open && row) {
      setName(row.n);
      setSub(row.s);
      setIsBase(Boolean(row.b));
      setInsertQty(1);
    }
  }, [open, row, rowIndex]);

  if (!open || !row) return null;

  return (
    <div className="modal-backdrop open" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-hdr">
          <h3>
            Editar Prateleira {rowIndex + 1} de {totalRows} ({row.n})
          </h3>
          <button type="button" className="btn" onClick={onClose} aria-label="Fechar janela">
            ✖
          </button>
        </div>
        <div className="modal-body">
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
            <div>
              <label>Nome da Prateleira:</label>
              <input type="text" value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div>
              <label>Subtítulo:</label>
              <input type="text" value={sub} onChange={(e) => setSub(e.target.value)} />
            </div>
          </div>
          <label
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              marginTop: '4px',
              cursor: 'pointer',
              fontSize: '12px',
            }}
          >
            <input
              type="checkbox"
              checked={isBase}
              onChange={(e) => setIsBase(e.target.checked)}
              style={{ width: 'auto' }}
            />
            Destacar como Prateleira Base (vermelha)
          </label>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '4px' }}>
            <label style={{ margin: 0, whiteSpace: 'nowrap' }}>Qtd. ao Inserir (1–10):</label>
            <select
              data-testid="modal-row-insert-qty"
              value={insertQty}
              onChange={(e) => setInsertQty(Math.max(1, Math.min(10, Number(e.target.value) || 1)))}
              style={{ width: '110px' }}
            >
              {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                <option key={n} value={n}>
                  {n} {n === 1 ? 'prateleira' : 'prateleiras'}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="modal-ftr">
          <button type="button" className="btn" onClick={() => onMove(-1)}>
            ⬆ Subir
          </button>
          <button type="button" className="btn" onClick={() => onMove(1)}>
            ⬇ Descer
          </button>
          <button type="button" className="btn btn-green" onClick={() => onInsert(0, insertQty)}>
            ➕⬆ +{insertQty} Acima
          </button>
          <button type="button" className="btn btn-green" onClick={() => onInsert(1, insertQty)}>
            ➕⬇ +{insertQty} Abaixo
          </button>
          <button type="button" className="btn" onClick={onDuplicate}>
            📑 Duplicar
          </button>
          <button type="button" className="btn btn-red" onClick={onDelete}>
            🗑️ Excluir
          </button>
          <button type="button" className="btn" onClick={onClose}>
            Cancelar
          </button>
          <button
            type="button"
            className="btn btn-gold"
            onClick={() => onSave(name.trim() || row.n, sub.trim() || row.s, isBase ? 1 : undefined)}
          >
            ✅ Salvar
          </button>
        </div>
      </div>
    </div>
  );
};

interface ConfirmModalProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  secondaryLabel?: string;
  cancelLabel?: string;
  onConfirm: () => void;
  onSecondary?: () => void;
  onCancel: () => void;
}

export const ConfirmModal: React.FC<ConfirmModalProps> = ({
  open,
  title,
  message,
  confirmLabel,
  secondaryLabel,
  cancelLabel = 'Cancelar',
  onConfirm,
  onSecondary,
  onCancel,
}) => {
  if (!open) return null;
  return (
    <div className="modal-backdrop open" onClick={onCancel}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-hdr">
          <h3>{title}</h3>
          <button type="button" className="btn" onClick={onCancel} aria-label="Fechar janela">
            ✖
          </button>
        </div>
        <div className="modal-body">
          <p style={{ fontSize: '13px', fontWeight: 600, whiteSpace: 'pre-wrap' }}>{message}</p>
        </div>
        <div className="modal-ftr">
          <button type="button" className="btn" onClick={onCancel}>
            {cancelLabel}
          </button>
          {secondaryLabel && onSecondary && (
            <button type="button" className="btn btn-green" onClick={onSecondary}>
              {secondaryLabel}
            </button>
          )}
          <button type="button" className="btn btn-gold" onClick={onConfirm}>
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};

interface BoardSummaryModalProps {
  open: boolean;
  boardTitle: string;
  info: [string, string, string, string][];
  defaultInfo: [string, string, string, string][];
  onClose: () => void;
  onSave: (nextInfo: [string, string, string, string][]) => void;
}

export const BoardSummaryModal: React.FC<BoardSummaryModalProps> = ({
  open,
  boardTitle,
  info,
  defaultInfo,
  onClose,
  onSave,
}) => {
  const [rows, setRows] = useState<[string, string, string, string][]>([]);

  useEffect(() => {
    if (open) {
      setRows(info.map((r) => [r[0] || '', r[1] || '', r[2] || '', r[3] || 'B-3']));
    }
  }, [open, info]);

  if (!open) return null;

  const updateCell = (idx: number, col: 0 | 1 | 2 | 3, value: string) => {
    setRows((prev) =>
      prev.map((row, rIdx) => {
        if (rIdx !== idx) return row;
        const copy: [string, string, string, string] = [...row] as [string, string, string, string];
        copy[col] = value;
        return copy;
      })
    );
  };

  const moveRow = (idx: number, dir: -1 | 1) => {
    const nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= rows.length) return;
    setRows((prev) => {
      const next = [...prev];
      [next[idx], next[nextIdx]] = [next[nextIdx], next[idx]];
      return next;
    });
  };

  const addRow = () => {
    setRows((prev) => [...prev, ['Nova Zona', 'Descrição do setor / corte', '---', 'B-3']]);
  };

  const removeRow = (idx: number) => {
    setRows((prev) => prev.filter((_, i) => i !== idx));
  };

  const restoreDefault = () => {
    setRows(defaultInfo.map((r) => [r[0] || '', r[1] || '', r[2] || '', r[3] || 'B-3']));
  };

  return (
    <div className="modal-backdrop open" onClick={onClose}>
      <div
        className="modal modal-wide"
        data-testid="board-summary-modal"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-hdr">
          <h3>✏️ Editar Resumo Setorial — {boardTitle}</h3>
          <button type="button" className="btn" onClick={onClose} aria-label="Fechar janela">
            ✖
          </button>
        </div>
        <div className="modal-body" style={{ maxHeight: '65vh', overflowY: 'auto' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '11.5px', fontWeight: 700, color: '#334155' }}>
              Edite zonas, descrições, códigos e embalagens do quadro Resumo Setorial &amp; Sortimento.
            </span>
            <button
              type="button"
              className="btn btn-green"
              data-testid="summary-add-row-btn"
              onClick={addRow}
            >
              ➕ Adicionar Linha
            </button>
          </div>

          {rows.length === 0 ? (
            <div style={{ padding: '14px', background: '#f8fafc', border: '1px dashed #94a3b8', borderRadius: '8px', fontSize: '12px', color: '#475569', textAlign: 'center' }}>
              Nenhuma linha no resumo. Clique em <b>➕ Adicionar Linha</b> ou <b>↺ Restaurar Padrão</b>.
            </div>
          ) : (
            <div className="summary-edit-list">
              {rows.map((row, idx) => (
                <div key={idx} className="summary-edit-row" data-testid={`summary-edit-row-${idx}`}>
                  <input
                    type="text"
                    aria-label={`Zona linha ${idx + 1}`}
                    value={row[0]}
                    placeholder="Zona / Frentes"
                    onChange={(e) => updateCell(idx, 0, e.target.value)}
                  />
                  <input
                    type="text"
                    aria-label={`Descrição linha ${idx + 1}`}
                    value={row[1]}
                    placeholder="Descrição"
                    onChange={(e) => updateCell(idx, 1, e.target.value)}
                  />
                  <input
                    type="text"
                    aria-label={`Código linha ${idx + 1}`}
                    value={row[2]}
                    placeholder="Cód."
                    onChange={(e) => updateCell(idx, 2, e.target.value)}
                  />
                  <input
                    type="text"
                    aria-label={`Embalagem linha ${idx + 1}`}
                    value={row[3]}
                    placeholder="Emb."
                    onChange={(e) => updateCell(idx, 3, e.target.value)}
                  />
                  <div className="summary-edit-row-btns">
                    <button
                      type="button"
                      className="btn"
                      style={{ padding: '4px 6px', fontSize: '10px' }}
                      disabled={idx === 0}
                      onClick={() => moveRow(idx, -1)}
                      title="Subir linha"
                      aria-label={`Subir linha ${idx + 1}`}
                    >
                      ⬆
                    </button>
                    <button
                      type="button"
                      className="btn"
                      style={{ padding: '4px 6px', fontSize: '10px' }}
                      disabled={idx === rows.length - 1}
                      onClick={() => moveRow(idx, 1)}
                      title="Descer linha"
                      aria-label={`Descer linha ${idx + 1}`}
                    >
                      ⬇
                    </button>
                    <button
                      type="button"
                      className="btn btn-red"
                      style={{ padding: '4px 7px', fontSize: '10px' }}
                      data-testid={`summary-remove-row-${idx}`}
                      onClick={() => removeRow(idx)}
                      title="Remover linha"
                      aria-label={`Remover linha ${idx + 1}`}
                    >
                      🗑️
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
        <div className="modal-ftr">
          <button
            type="button"
            className="btn btn-warn"
            data-testid="summary-restore-default-btn"
            onClick={restoreDefault}
          >
            ↺ Restaurar Padrão
          </button>
          <button type="button" className="btn" onClick={onClose}>
            Cancelar
          </button>
          <button
            type="button"
            className="btn btn-gold"
            data-testid="summary-save-btn"
            onClick={() =>
              onSave(
                rows.map((r) => [
                  r[0].trim() || 'Zona',
                  r[1].trim() || '---',
                  r[2].trim() || '---',
                  r[3].trim() || 'B-3',
                ])
              )
            }
          >
            ✅ Salvar Resumo
          </button>
        </div>
      </div>
    </div>
  );
};

interface AddStoreModalProps {
  open: boolean;
  existingStores: StoreInfo[];
  onClose: () => void;
  onAddStore: (store: StoreInfo) => { ok: true } | { ok: false; error: string };
}

export const AddStoreModal: React.FC<AddStoreModalProps> = ({
  open,
  existingStores,
  onClose,
  onAddStore,
}) => {
  const [name, setName] = useState('');
  const [addr, setAddr] = useState('');
  const [osCode, setOsCode] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setName('');
      setAddr('');
      setOsCode('');
      setError('');
    }
  }, [open]);

  if (!open) return null;

  const previewId = name.trim()
    ? ensureUniqueStoreId(slugifyStoreId(name), existingStores)
    : 'nova_loja';
  const previewCode = sanitizeOsCode(osCode, name.trim() || 'Nova Loja');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const validation = validateNewStoreInput({ name, addr, osCode }, existingStores);
    if (!validation.ok) {
      setError(validation.error);
      return;
    }
    const result = onAddStore(validation.store);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    onClose();
  };

  return (
    <div
      className="modal-backdrop open"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-store-modal-title"
      data-testid="add-store-modal"
    >
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-hdr">
          <h3 id="add-store-modal-title">🏪 Adicionar Nova Loja</h3>
          <button type="button" className="btn" onClick={onClose} aria-label="Fechar janela">
            ✖
          </button>
        </div>
        <form onSubmit={handleSubmit}>
          <div className="modal-body">
            <div>
              <label htmlFor="new-store-name-input">Nome da Loja *:</label>
              <input
                id="new-store-name-input"
                data-testid="new-store-name-input"
                type="text"
                autoFocus
                maxLength={MAX_STORE_NAME_LEN}
                value={name}
                placeholder="Ex: Adonai Supermercados Nova Unidade"
                onChange={(e) => {
                  setName(e.target.value);
                  if (error) setError('');
                }}
              />
            </div>
            <div>
              <label htmlFor="new-store-addr-input">Endereço Completo (opcional):</label>
              <input
                id="new-store-addr-input"
                data-testid="new-store-addr-input"
                type="text"
                maxLength={MAX_STORE_ADDR_LEN}
                value={addr}
                placeholder="Ex: Estr. Rio São Paulo, 1239 - Campo Grande, Rio de Janeiro - RJ"
                onChange={(e) => setAddr(e.target.value)}
              />
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
              <div>
                <label htmlFor="new-store-oscode-input">Sigla da OS (opcional):</label>
                <input
                  id="new-store-oscode-input"
                  data-testid="new-store-oscode-input"
                  type="text"
                  maxLength={MAX_STORE_OS_CODE_LEN}
                  value={osCode}
                  placeholder={name.trim() ? suggestStoreOsCode(name) : 'Ex: NUN'}
                  onChange={(e) => setOsCode(e.target.value.toUpperCase())}
                />
              </div>
              <div>
                <label htmlFor="new-store-id-preview">Identificador (automático):</label>
                <input
                  id="new-store-id-preview"
                  type="text"
                  readOnly
                  value={previewId}
                  style={{ background: '#f1f5f9', color: '#475569' }}
                />
              </div>
            </div>
            <div className="auto-tag">
              📋 Protocolo inicial da OS: <strong>OS-{previewCode}-001</strong> · O planograma padrão será criado intacto para você ajustar nesta nova loja.
            </div>
            {error && (
              <div
                role="alert"
                style={{
                  background: '#fee2e2',
                  border: '1px solid #ef4444',
                  color: '#991b1b',
                  borderRadius: '6px',
                  padding: '8px 10px',
                  fontSize: '12px',
                  fontWeight: 700,
                }}
              >
                ⚠️ {error}
              </div>
            )}
          </div>
          <div className="modal-ftr">
            <button type="button" className="btn" onClick={onClose}>
              Cancelar
            </button>
            <button
              type="submit"
              className="btn btn-green"
              data-testid="confirm-add-store-btn"
            >
              ✅ Cadastrar e Abrir Loja
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};


