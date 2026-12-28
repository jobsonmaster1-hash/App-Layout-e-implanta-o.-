import React, { useEffect, useMemo, useState } from 'react';
import {
  ButcherCounterData,
  ButcherCounterItem,
  ButcherCounterZoneKey,
  CatalogItem,
  StoreInfo,
} from '../types';
import {
  addCounterAcrylicSection,
  addCounterAerialBay,
  addCounterLateralAcrylicSection,
  addCounterLateralModule,
  addCounterModule,
  computeButcherCounterStats,
  COUNTER_PACKAGING_OPTIONS,
  COUNTER_REFERENCE_IMAGES,
  COUNTER_SECTOR_COLORS,
  createCounterPreset25,
  createCounterPreset36,
  duplicateCounterModule,
  duplicateCounterTrayToEmpty,
  getLowerAcrylicSections,
  MAX_COUNTER_ACRYLIC_ITEMS,
  MAX_COUNTER_ACRYLIC_SECTIONS,
  MAX_COUNTER_AERIAL_BAYS,
  MAX_COUNTER_COLS,
  MAX_COUNTER_LATERAL_MODULES,
  MAX_COUNTER_LIST_ITEMS,
  MAX_COUNTER_MODULES,
  MAX_COUNTER_ROWS,
  MIN_COUNTER_COLS,
  MIN_COUNTER_MODULES,
  MIN_COUNTER_ROWS,
  moveCounterAcrylicSection,
  moveCounterLateralAcrylicSection,
  moveCounterLateralModule,
  moveCounterListItem,
  moveCounterModule,
  moveOrSwapCounterTray,
  removeCounterAcrylicSection,
  removeCounterAerialBay,
  removeCounterLateralAcrylicSection,
  removeCounterLateralModule,
  removeCounterListItem,
  removeCounterModule,
  setCounterTrayItem,
  trayCellKey,
  updateCounterAcrylicSection,
  updateCounterAerialBayTitle,
  updateCounterCorner,
  updateCounterLateralAcrylicSection,
  updateCounterLateralModule,
  updateCounterLowerAcrylic,
  updateCounterMeta,
  updateCounterModule,
  upsertCounterListItem,
} from '../utils/butcherCounter';
import { inferCounterSectorColor } from '../utils/categoryEmoji';
import {
  buildUnifiedMasterMemory,
  filterAndRankMasterMemory,
  MASTER_CODES_META,
  MasterMemoryEntry,
} from '../utils/masterCodeMemory';
import { getSectorContrastText } from '../utils/sectorColors';
import { ButcherCounterLabelsPanel } from './ButcherCounterLabelsPanel';
import { ButcherCounterMirror, MirrorSlotJumpTarget } from './ButcherCounterMirror';
import { ButcherCounterFrontElevation } from './ButcherCounterFrontElevation';
import { ButcherCounterStructurePanel } from './ButcherCounterStructurePanel';

interface ButcherCounterViewProps {
  store: StoreInfo;
  counter: ButcherCounterData;
  catalog: CatalogItem[];
  crestSrc?: string | null;
  pdfGenerating: boolean;
  onChangeCounter: (next: ButcherCounterData, undoLabel?: string) => void;
  onPrint: () => void;
  onExportPdf: () => void;
  onNotify?: (msg: string) => void;
}

interface EditorState {
  zone: ButcherCounterZoneKey;
  moduleId?: string;
  row?: number;
  col?: number;
  bayId?: string;
  existingId?: string;
  titleLabel: string;
  name: string;
  code: string;
  packaging: string;
  color: string;
  qty: string;
  notes: string;
  moveToModId?: string;
  moveToRow?: number;
  moveToCol?: number;
}

interface DragTrayRef {
  moduleId: string;
  row: number;
  col: number;
}

const NeonSilhouettes: React.FC = () => (
  <div className="counter-neon-strip" aria-hidden="true">
    <svg viewBox="0 0 920 68" preserveAspectRatio="xMidYMid meet" className="counter-neon-svg">
      {[0, 230, 460, 690].map((offset) => (
        <g key={offset} transform={`translate(${offset}, 0)`}>
          <path
            d="M18 46 C18 32 24 22 36 22 L72 22 C82 22 92 20 100 18 L108 12 L113 18 L120 14 L118 24 C121 29 121 36 116 40 L108 42 L106 58 L98 58 L98 44 L88 44 L86 58 L78 58 L78 44 L44 44 L42 58 L34 58 L34 44 L24 44 L24 58 L16 58 Z"
            fill="none"
            stroke="#e0f2fe"
            strokeWidth="2.4"
            strokeLinejoin="round"
            className="neon-glow-path"
          />
          <path
            d="M132 45 C132 34 140 28 152 28 L168 28 C176 28 182 32 186 36 L192 38 L192 44 L184 46 L184 57 L176 57 L176 48 L150 48 L148 57 L140 57 L140 48 Z"
            fill="none"
            stroke="#e0f2fe"
            strokeWidth="2.2"
            strokeLinejoin="round"
            className="neon-glow-path"
          />
          <path
            d="M204 54 C204 42 208 32 214 26 L216 20 L220 26 C224 32 222 40 220 46 L218 57 L206 57 Z"
            fill="none"
            stroke="#e0f2fe"
            strokeWidth="2"
            strokeLinejoin="round"
            className="neon-glow-path"
          />
        </g>
      ))}
    </svg>
  </div>
);

export const ButcherCounterView: React.FC<ButcherCounterViewProps> = ({
  store,
  counter,
  catalog,
  crestSrc,
  pdfGenerating,
  onChangeCounter,
  onPrint,
  onExportPdf,
  onNotify,
}) => {
  const [viewMode, setViewMode] = useState<'counter' | 'front' | 'mirror' | 'labels'>('counter');
  const [labelModuleFilter, setLabelModuleFilter] = useState<string>('all');
  const [showReference, setShowReference] = useState<boolean>(false);
  const [showConfig, setShowConfig] = useState<boolean>(false);
  const [showLiveMirror, setShowLiveMirror] = useState<boolean>(false);
  const [editingModId, setEditingModId] = useState<string | null>(null);
  const [editor, setEditor] = useState<EditorState | null>(null);
  const [modalPullQuery, setModalPullQuery] = useState<string>('');
  const [dragTray, setDragTray] = useState<DragTrayRef | null>(null);
  const [dragOverKey, setDragOverKey] = useState<string | null>(null);

  useEffect(() => {
    setViewMode('counter');
    setLabelModuleFilter('all');
    setEditingModId(null);
    setEditor(null);
    setModalPullQuery('');
    setDragTray(null);
    setDragOverKey(null);
  }, [store.id]);

  useEffect(() => {
    if (!editor) {
      setModalPullQuery('');
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setEditor(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [editor]);

  const stats = useMemo(() => computeButcherCounterStats(counter), [counter]);
  const lowerAcrylicEnabled = counter.lowerAcrylic ? counter.lowerAcrylic.enabled : true;
  const acrylicSections = useMemo(() => getLowerAcrylicSections(counter), [counter]);
  const sideModules = counter.corner.sideModules || [];
  const unifiedMemory = useMemo(() => buildUnifiedMasterMemory(catalog), [catalog]);
  const modalPullHits = useMemo(() => {
    if (!modalPullQuery.trim()) return [];
    return filterAndRankMasterMemory(unifiedMemory, modalPullQuery, { limit: 8 });
  }, [unifiedMemory, modalPullQuery]);

  const openTrayEditor = (
    moduleId: string,
    modIdx: number,
    row: number,
    col: number,
    existing?: ButcherCounterItem,
    defaultColor = '#991b1b'
  ) => {
    setEditor({
      zone: 'tray',
      moduleId,
      row,
      col,
      existingId: existing?.id,
      titleLabel: `Módulo ${modIdx + 1} · Linha ${row + 1}, Coluna ${col + 1}`,
      name: existing?.name || '',
      code: existing?.code || '',
      packaging: existing?.packaging || 'Bandeja Inox',
      color: existing?.color || defaultColor,
      qty: existing?.qty || '',
      notes: existing?.notes || '',
      moveToModId: moduleId,
      moveToRow: row,
      moveToCol: col,
    });
  };

  const openListEditor = (
    zone: Exclude<ButcherCounterZoneKey, 'tray'>,
    titleLabel: string,
    bayId?: string,
    existing?: ButcherCounterItem,
    overrideColor?: string
  ) => {
    const defaultPack =
      zone === 'corner_cuba' ||
      zone === 'acrylic_left' ||
      zone === 'acrylic_right' ||
      zone === 'acrylic_section' ||
      zone === 'lateral_acrylic'
        ? 'Cuba Acrílico'
        : zone === 'aerial_base' || zone === 'corner_base' || zone === 'lateral_base'
          ? 'Bandeja Inox'
          : 'Gancho';
    const defaultColor =
      overrideColor ||
      (zone === 'acrylic_right'
        ? '#7f1d1d'
        : zone === 'corner_cuba' || zone === 'acrylic_left'
          ? '#ca8a04'
          : zone === 'lateral_hook' || zone === 'lateral_base' || zone === 'lateral_acrylic'
            ? '#db2777'
            : '#991b1b');
    setEditor({
      zone,
      bayId,
      existingId: existing?.id,
      titleLabel,
      name: existing?.name || '',
      code: existing?.code || '',
      packaging: existing?.packaging || defaultPack,
      color: existing?.color || defaultColor,
      qty: existing?.qty || '',
      notes: existing?.notes || '',
    });
  };

  const handleMirrorSlotJump = (target: MirrorSlotJumpTarget) => {
    if (
      target.zone === 'tray' &&
      target.moduleId !== undefined &&
      target.row !== undefined &&
      target.col !== undefined
    ) {
      openTrayEditor(
        target.moduleId,
        target.modIdx ?? 0,
        target.row,
        target.col,
        target.existing,
        target.defaultColor
      );
      return;
    }
    if (target.zone !== 'tray') {
      openListEditor(
        target.zone,
        target.titleLabel,
        target.bayId,
        target.existing,
        target.defaultColor
      );
    }
  };

  const applyMemoryEntryToEditor = (entry: MasterMemoryEntry) => {
    if (!editor) return;
    const nextColor = inferCounterSectorColor(entry.n, entry.category);
    const nextPackaging =
      editor.zone === 'tray'
        ? editor.packaging
        : entry.t === 'PCT'
          ? 'Pacote'
          : editor.packaging;
    setEditor({
      ...editor,
      name: entry.n,
      code: entry.c,
      packaging: nextPackaging,
      color: nextColor,
    });
    setModalPullQuery('');
    onNotify?.(`⚡ ${entry.emoji} [${entry.c}] ${entry.n} puxado para o balcão!`);
  };

  const handleCatalogPick = (rawName: string) => {
    if (!editor) return;
    const match = unifiedMemory.find(
      (c) =>
        c.n.trim().toLowerCase() === rawName.trim().toLowerCase() ||
        (c.officialName && c.officialName.trim().toLowerCase() === rawName.trim().toLowerCase())
    );
    if (match) {
      setEditor({
        ...editor,
        name: match.n,
        code: !editor.code || editor.code === '---' ? match.c : editor.code,
        color: inferCounterSectorColor(match.n, match.category),
        packaging: editor.zone === 'tray' ? editor.packaging : editor.packaging || match.t,
      });
    } else {
      setEditor({ ...editor, name: rawName });
    }
  };

  const handleSaveEditor = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editor || !editor.name.trim()) return;
    if (
      editor.zone === 'tray' &&
      editor.moduleId !== undefined &&
      editor.row !== undefined &&
      editor.col !== undefined
    ) {
      let nextCounter = setCounterTrayItem(counter, editor.moduleId, editor.row, editor.col, {
        name: editor.name,
        code: editor.code || '---',
        packaging: editor.packaging || 'Bandeja Inox',
        color: editor.color,
        qty: editor.qty,
        notes: editor.notes,
      });

      const targetModId = editor.moveToModId ?? editor.moduleId;
      const targetRow = editor.moveToRow ?? editor.row;
      const targetCol = editor.moveToCol ?? editor.col;
      if (
        targetModId !== editor.moduleId ||
        targetRow !== editor.row ||
        targetCol !== editor.col
      ) {
        nextCounter = moveOrSwapCounterTray(
          nextCounter,
          editor.moduleId,
          editor.row,
          editor.col,
          targetModId,
          targetRow,
          targetCol
        );
        onChangeCounter(nextCounter, `Mover bandeja ${editor.name.trim()}`);
        onNotify?.(`🔁 Bandeja "${editor.name.trim()}" salva e movida!`);
      } else {
        onChangeCounter(nextCounter, `Editar bandeja ${editor.name.trim()}`);
        onNotify?.(`✅ Bandeja atualizada: ${editor.name.trim()}`);
      }
    } else if (editor.zone !== 'tray') {
      onChangeCounter(
        upsertCounterListItem(counter, editor.zone, editor.bayId, {
          id: editor.existingId,
          name: editor.name,
          code: editor.code || '---',
          packaging: editor.packaging,
          color: editor.color,
          qty: editor.qty,
          notes: editor.notes,
        }),
        editor.existingId ? `Editar ${editor.name.trim()}` : `Adicionar ${editor.name.trim()}`
      );
      onNotify?.(`✅ Item salvo no balcão: ${editor.name.trim()}`);
    }
    setEditor(null);
  };

  const handleDuplicateTray = () => {
    if (
      !editor ||
      editor.zone !== 'tray' ||
      editor.moduleId === undefined ||
      editor.row === undefined ||
      editor.col === undefined
    ) {
      return;
    }
    const { next, placedAt } = duplicateCounterTrayToEmpty(
      counter,
      editor.moduleId,
      editor.row,
      editor.col
    );
    if (!placedAt) {
      onNotify?.('⚠️ Não há bandeja vazia neste módulo. Clique em "+ Col" ou "+ Lin" primeiro.');
      return;
    }
    onChangeCounter(next, `Duplicar ${editor.name.trim()}`);
    onNotify?.(`⧉ Copiado para L${placedAt.row + 1}C${placedAt.col + 1}!`);
    setEditor(null);
  };

  const handleDeleteFromEditor = () => {
    if (!editor) return;
    if (
      editor.zone === 'tray' &&
      editor.moduleId !== undefined &&
      editor.row !== undefined &&
      editor.col !== undefined
    ) {
      onChangeCounter(
        setCounterTrayItem(counter, editor.moduleId, editor.row, editor.col, null),
        'Limpar bandeja do balcão'
      );
      onNotify?.('🧹 Bandeja limpa.');
    } else if (editor.zone !== 'tray' && editor.existingId) {
      onChangeCounter(
        removeCounterListItem(counter, editor.zone, editor.existingId, editor.bayId),
        'Remover item do balcão'
      );
      onNotify?.('🗑️ Item removido do balcão.');
    }
    setEditor(null);
  };

  const handleTrayDrop = (targetModId: string, targetRow: number, targetCol: number) => {
    setDragOverKey(null);
    if (!dragTray) return;
    if (
      dragTray.moduleId === targetModId &&
      dragTray.row === targetRow &&
      dragTray.col === targetCol
    ) {
      setDragTray(null);
      return;
    }
    onChangeCounter(
      moveOrSwapCounterTray(
        counter,
        dragTray.moduleId,
        dragTray.row,
        dragTray.col,
        targetModId,
        targetRow,
        targetCol
      ),
      'Mover/trocar bandeja por arraste'
    );
    setDragTray(null);
    onNotify?.('🔁 Bandeja reposicionada! Confira o espelho atualizado.');
  };

  const todayStr = useMemo(() => {
    try {
      return new Date().toLocaleDateString('pt-BR');
    } catch {
      return '';
    }
  }, []);

  const moveTargetModule = editor?.zone === 'tray'
    ? counter.modules.find((m) => m.id === (editor.moveToModId ?? editor.moduleId))
    : undefined;

  const renderEditModal = () => {
    if (!editor) return null;
    return (
      <div
        className="counter-modal-backdrop no-print"
        role="dialog"
        aria-modal="true"
        aria-label={editor.titleLabel}
        onClick={() => setEditor(null)}
      >
        <form
          className="counter-modal-card"
          onClick={(e) => e.stopPropagation()}
          onSubmit={handleSaveEditor}
        >
          <div className="counter-modal-hdr">
            <div>
              <small>{editor.titleLabel}</small>
              <h3>{editor.existingId || editor.zone === 'tray' ? 'Editar Produto' : 'Adicionar Produto'}</h3>
            </div>
            <button type="button" className="btn" onClick={() => setEditor(null)}>
              ✖
            </button>
          </div>

          <div className="counter-modal-pull">
            <label className="counter-cfg-field" style={{ margin: 0 }}>
              <span>🔎 Puxar por Código PLU ou Nome ({MASTER_CODES_META.totalRecords}+)</span>
              <div className="counter-modal-pull-row">
                <input
                  type="text"
                  data-testid="counter-modal-pull-input"
                  value={modalPullQuery}
                  onChange={(e) => setModalPullQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && modalPullHits.length > 0) {
                      e.preventDefault();
                      applyMemoryEntryToEditor(modalPullHits[0]);
                    }
                  }}
                  placeholder="Digite o código (ex: 5426, 4214) ou nome do corte..."
                  autoComplete="off"
                />
                {modalPullQuery && (
                  <button
                    type="button"
                    className="btn"
                    onClick={() => setModalPullQuery('')}
                    aria-label="Limpar busca de código"
                  >
                    ✕
                  </button>
                )}
              </div>
            </label>
            {modalPullHits.length > 0 && (
              <div
                className="counter-modal-pull-list"
                role="listbox"
                aria-label="Resultados da memória de códigos"
              >
                {modalPullHits.map((hit) => (
                  <button
                    key={`${hit.c}_${hit.n}`}
                    type="button"
                    role="option"
                    aria-selected={false}
                    className="counter-modal-pull-item"
                    data-testid={`counter-pull-hit-${hit.c}`}
                    onClick={() => applyMemoryEntryToEditor(hit)}
                  >
                    <b>{hit.c}</b>
                    <span>
                      {hit.emoji} {hit.n}
                    </span>
                    {hit.isRevisar && <i className="cpb-sug-rev">REV</i>}
                    <small>{hit.t}</small>
                  </button>
                ))}
              </div>
            )}
          </div>

          <label className="counter-cfg-field">
            <span>Nome do Corte / Produto *</span>
            <input
              type="text"
              required
              list="counter-catalog-datalist"
              autoFocus
              value={editor.name}
              onChange={(e) => handleCatalogPick(e.target.value)}
              placeholder="Ex: Picanha, Acém, Filé de Peito, Linguiça Toscana..."
            />
            <datalist id="counter-catalog-datalist">
              {unifiedMemory.map((item, idx) => (
                <option key={`${item.c}_${idx}`} value={item.n}>
                  {`${item.emoji} [${item.c}] ${item.n}`}
                </option>
              ))}
            </datalist>
          </label>

          <div className="counter-modal-row">
            <label className="counter-cfg-field">
              <span>Código (PLU)</span>
              <input
                type="text"
                value={editor.code}
                onChange={(e) => setEditor({ ...editor, code: e.target.value })}
                placeholder="Ex: 152 ou ---"
              />
            </label>
            <label className="counter-cfg-field">
              <span>Tipo / Recipiente</span>
              <select
                value={editor.packaging}
                onChange={(e) => setEditor({ ...editor, packaging: e.target.value })}
              >
                {COUNTER_PACKAGING_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </label>
            <label className="counter-cfg-field">
              <span>Qtd. / Meta</span>
              <input
                type="text"
                value={editor.qty}
                onChange={(e) => setEditor({ ...editor, qty: e.target.value })}
                placeholder="Ex: 5 kg, 20 un"
              />
            </label>
          </div>

          <div className="counter-cfg-field">
            <span>Setor (Padrão do Balcão)</span>
            <div className="counter-sector-picker">
              {COUNTER_SECTOR_COLORS.map((sc) => (
                <button
                  key={sc.color}
                  type="button"
                  className={`counter-sector-pill ${editor.color === sc.color ? 'is-active' : ''}`}
                  style={
                    editor.color === sc.color
                      ? { backgroundColor: sc.color, color: getSectorContrastText(sc.color), borderColor: sc.color }
                      : { borderLeftColor: sc.color }
                  }
                  onClick={() => setEditor({ ...editor, color: sc.color })}
                >
                  {sc.shortLabel}
                </button>
              ))}
            </div>
          </div>

          {editor.zone === 'tray' && editor.existingId && (
            <div className="counter-move-box">
              <span className="counter-move-title">🔁 Mover / Trocar de Bandeja (opcional)</span>
              <div className="counter-modal-row">
                <label className="counter-cfg-field">
                  <span>Módulo Destino</span>
                  <select
                    value={editor.moveToModId ?? editor.moduleId}
                    onChange={(e) => {
                      const nextMod = counter.modules.find((m) => m.id === e.target.value);
                      setEditor({
                        ...editor,
                        moveToModId: e.target.value,
                        moveToRow: Math.min(editor.moveToRow ?? 0, (nextMod?.rows || 1) - 1),
                        moveToCol: Math.min(editor.moveToCol ?? 0, (nextMod?.cols || 1) - 1),
                      });
                    }}
                  >
                    {counter.modules.map((m, i) => (
                      <option key={m.id} value={m.id}>
                        M{i + 1} · {m.title}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="counter-cfg-field">
                  <span>Linha</span>
                  <select
                    value={editor.moveToRow ?? 0}
                    onChange={(e) =>
                      setEditor({ ...editor, moveToRow: parseInt(e.target.value, 10) || 0 })
                    }
                  >
                    {Array.from({ length: moveTargetModule?.rows || 1 }).map((_, r) => (
                      <option key={r} value={r}>
                        Linha {r + 1}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="counter-cfg-field">
                  <span>Coluna</span>
                  <select
                    value={editor.moveToCol ?? 0}
                    onChange={(e) =>
                      setEditor({ ...editor, moveToCol: parseInt(e.target.value, 10) || 0 })
                    }
                  >
                    {Array.from({ length: moveTargetModule?.cols || 1 }).map((_, c) => (
                      <option key={c} value={c}>
                        Coluna {c + 1}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </div>
          )}

          <label className="counter-cfg-field">
            <span>Observação (opcional)</span>
            <input
              type="text"
              value={editor.notes}
              onChange={(e) => setEditor({ ...editor, notes: e.target.value })}
              placeholder="Ex: Corte fino, manter gelo renovado, acrílico lado direito..."
            />
          </label>

          <div className="counter-modal-footer">
            <div className="bar-group">
              {(editor.existingId || (editor.zone === 'tray' && editor.name)) && (
                <button
                  type="button"
                  className="btn btn-warn"
                  onClick={handleDeleteFromEditor}
                >
                  {editor.zone === 'tray' ? '🧹 Limpar' : '🗑️ Remover'}
                </button>
              )}
              {editor.zone === 'tray' && editor.existingId && (
                <button
                  type="button"
                  className="btn"
                  onClick={handleDuplicateTray}
                  title="Duplicar este corte na próxima bandeja vazia do módulo"
                >
                  ⧉ Duplicar
                </button>
              )}
            </div>
            <div className="bar-group">
              <button type="button" className="btn" onClick={() => setEditor(null)}>
                Cancelar
              </button>
              <button type="submit" className="btn btn-gold">
                💾 Salvar
              </button>
            </div>
          </div>
        </form>
      </div>
    );
  };

  return (
    <div className="counter-container" data-testid="butcher-counter-view">
      {viewMode === 'labels' ? (
        <ButcherCounterLabelsPanel
          key={`${store.id}:${labelModuleFilter}`}
          store={store}
          counter={counter}
          crestSrc={crestSrc}
          initialModuleFilter={labelModuleFilter}
          pdfGenerating={pdfGenerating}
          onBackToCounter={() => setViewMode('counter')}
          onPrint={onPrint}
          onExportPdf={onExportPdf}
          onNotify={onNotify}
        />
      ) : viewMode === 'front' ? (
        <>
          <div className="counter-mode-tabs no-print" role="tablist" aria-label="Modos do Balcão">
            <button
              type="button"
              role="tab"
              aria-selected={false}
              className="btn"
              onClick={() => setViewMode('counter')}
            >
              ✏️ Editar Balcão
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={true}
              className="btn btn-pa"
              data-testid="counter-front-tab-btn"
              onClick={() => setViewMode('front')}
            >
              🏬 Frente Montada
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={false}
              className="btn"
              data-testid="counter-mirror-tab-btn"
              onClick={() => setViewMode('mirror')}
            >
              🪞 Espelho do Balcão
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={false}
              className="btn"
              data-testid="counter-open-labels-btn"
              onClick={() => {
                setLabelModuleFilter('all');
                setViewMode('labels');
              }}
            >
              🏷️ Etiquetas ({stats.totalProducts})
            </button>
          </div>
          {showConfig && (
            <ButcherCounterStructurePanel
              counter={counter}
              onApply={(next) => {
                onChangeCounter(next, 'Aplicar alterações da estrutura do balcão');
                setShowConfig(false);
                onNotify?.('✅ Estrutura aplicada ao balcão!');
              }}
              onClose={() => setShowConfig(false)}
            />
          )}
          <ButcherCounterFrontElevation
            store={store}
            counter={counter}
            editable={true}
            showStructure={showConfig}
            onToggleStructure={() => setShowConfig((v) => !v)}
            pdfGenerating={pdfGenerating}
            onEditSlot={handleMirrorSlotJump}
            onChangeCounter={onChangeCounter}
            onOpenMirror={() => setViewMode('mirror')}
            onOpenLabels={() => {
              setLabelModuleFilter('all');
              setViewMode('labels');
            }}
            onPrint={onPrint}
            onExportPdf={onExportPdf}
            onNotify={onNotify}
          />
          {renderEditModal()}
        </>
      ) : viewMode === 'mirror' ? (
        <>
          <div className="counter-mode-tabs no-print" role="tablist" aria-label="Modos do Balcão">
            <button
              type="button"
              role="tab"
              aria-selected={false}
              className="btn"
              onClick={() => setViewMode('counter')}
            >
              ✏️ Editar Balcão
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={false}
              className="btn"
              data-testid="counter-front-tab-btn"
              onClick={() => setViewMode('front')}
            >
              🏬 Frente Montada
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={true}
              className="btn btn-gold"
              data-testid="counter-mirror-tab-btn"
              onClick={() => setViewMode('mirror')}
            >
              🪞 Espelho do Balcão
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={false}
              className="btn"
              data-testid="counter-open-labels-btn"
              onClick={() => {
                setLabelModuleFilter('all');
                setViewMode('labels');
              }}
            >
              🏷️ Etiquetas ({stats.totalProducts})
            </button>
          </div>
          <ButcherCounterMirror
            store={store}
            counter={counter}
            crestSrc={crestSrc}
            pdfGenerating={pdfGenerating}
            onEditSlot={handleMirrorSlotJump}
            onChangeCounter={onChangeCounter}
            onBackToEdit={() => setViewMode('counter')}
            onOpenLabels={() => {
              setLabelModuleFilter('all');
              setViewMode('labels');
            }}
            onPrint={onPrint}
            onExportPdf={onExportPdf}
            onNotify={onNotify}
          />
          {renderEditModal()}
        </>
      ) : (
        <>
          {/* ==================== MODE TABS + TOOLBAR ==================== */}
          <div className="counter-mode-tabs no-print" role="tablist" aria-label="Modos do Balcão">
            <button
              type="button"
              role="tab"
              aria-selected={true}
              className="btn btn-pa"
              onClick={() => setViewMode('counter')}
            >
              ✏️ Editar Balcão
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={false}
              className="btn"
              data-testid="counter-front-tab-btn"
              onClick={() => setViewMode('front')}
            >
              🏬 Frente Montada
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={false}
              className="btn btn-gold"
              data-testid="counter-mirror-tab-btn"
              onClick={() => setViewMode('mirror')}
            >
              🪞 Espelho do Balcão (Resultado Final)
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={false}
              className="btn"
              data-testid="counter-open-labels-btn"
              onClick={() => {
                setLabelModuleFilter('all');
                setViewMode('labels');
              }}
            >
              🏷️ Etiquetas ({stats.totalProducts})
            </button>
          </div>

          <div className="counter-toolbar no-print">
            <div className="counter-toolbar-left">
              <span className="info-pill counter-info-pill">
                🥩 {stats.modulesCount} mód. • {stats.traySlotsFilled}/{stats.traySlotsTotal} bandejas ({stats.occupancyPercent}%) • {stats.acrylicTotalCount} acrílicos • {stats.lateralModulesCount} lat.
              </span>
              <button
                type="button"
                className={`btn ${counter.preset === '36_4x3x3' ? 'btn-gold' : ''}`}
                onClick={() => {
                  onChangeCounter(createCounterPreset36(), 'Aplicar modelo 36 bandejas (4×3×3)');
                  onNotify?.('📐 Modelo Boutique 36 bandejas (Vermelho Traseiro/Dianteiro + Aves/Miúdos + Suínos + Acrílicos) carregado!');
                }}
              >
                36 Band. (4×3×3)
              </button>
              <button
                type="button"
                className={`btn ${counter.preset === '25_5x5' ? 'btn-gold' : ''}`}
                onClick={() => {
                  onChangeCounter(createCounterPreset25(), 'Aplicar modelo 25 bandejas (5×5)');
                  onNotify?.('📐 Modelo Executivo 25 bandejas (5×5) carregado!');
                }}
              >
                25 Band. (5×5)
              </button>
            </div>
            <div className="counter-toolbar-actions">
              <button
                type="button"
                className={`btn ${showLiveMirror ? 'btn-gold' : ''}`}
                onClick={() => setShowLiveMirror((v) => !v)}
              >
                {showLiveMirror ? '🪞 Ocultar Espelho' : '🪞 Espelho ao Vivo'}
              </button>
              <button
                type="button"
                className={`btn ${showReference ? 'btn-active-ref' : ''}`}
                onClick={() => setShowReference((v) => !v)}
              >
                📷 Referência
              </button>
              <button
                type="button"
                className={`btn ${showConfig ? 'btn-pa' : ''}`}
                onClick={() => setShowConfig((v) => !v)}
              >
                ⚙️ Estrutura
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
                {pdfGenerating ? '⏳ PDF...' : '📄 Baixar PDF'}
              </button>
            </div>
          </div>

          {/* ==================== VISUAL REFERENCE DRAWER ==================== */}
          {showReference && (
            <section className="counter-ref-drawer no-print" aria-label="Imagens de referência do balcão">
              <div className="counter-ref-head">
                <strong>📷 Referências Visuais Aprovadas — Balcão Boutique de Carnes</strong>
                <button type="button" className="btn" onClick={() => setShowReference(false)}>
                  ✖ Fechar
                </button>
              </div>
              <div className="counter-ref-grid">
                <figure className="counter-ref-card">
                  <img
                    src={COUNTER_REFERENCE_IMAGES.photo}
                    alt="Referência frontal realista do Balcão Boutique de Carnes Adonai"
                  />
                  <figcaption>Foto Conceitual: 4 módulos × 3×3 (36 bandejas) + gancheira + 4 balanças Prix</figcaption>
                </figure>
                <figure className="counter-ref-card">
                  <img
                    src={COUNTER_REFERENCE_IMAGES.blueprint}
                    alt="Desenho técnico executivo do Balcão com módulo lateral em 45 graus"
                  />
                  <figcaption>Projeto Técnico: módulo lateral 45° (ganchos + cubas de acrílico Frango/Toscana/Miúdos) + senha</figcaption>
                </figure>
              </div>
            </section>
          )}

          {/* ==================== STRUCTURE SETTINGS (WITH EXPLICIT APLICAR) ==================== */}
          {showConfig && (
            <ButcherCounterStructurePanel
              counter={counter}
              onApply={(next) => {
                onChangeCounter(next, 'Aplicar alterações da estrutura do balcão');
                setShowConfig(false);
                onNotify?.('✅ Estrutura aplicada ao balcão!');
              }}
              onClose={() => setShowConfig(false)}
            />
          )}

          {/* ==================== BOUTIQUE DE CARNES CANOPY HEADER ==================== */}
          <header className="counter-canopy">
            <NeonSilhouettes />
            <div className="counter-canopy-main">
              <div>
                <div className="counter-kicker">ADONAI SUPERMERCADOS • BOUTIQUE DE CARNES</div>
                <h2 className="counter-main-title">{counter.title}</h2>
                <p className="counter-store-line">
                  <strong>{store.name}</strong>
                  {store.addr ? ` — ${store.addr}` : ''}
                  {counter.subtitle ? ` • ${counter.subtitle}` : ''}
                </p>
              </div>
              <div className="counter-kpi-grid">
                <div className="counter-kpi">
                  <strong>{stats.traySlotsFilled}/{stats.traySlotsTotal}</strong>
                  <span>Bandejas</span>
                </div>
                <div className="counter-kpi">
                  <strong>{stats.acrylicTotalCount}</strong>
                  <span>Acrílicos</span>
                </div>
                <div className="counter-kpi">
                  <strong>{counter.scalesCount}</strong>
                  <span>Balanças</span>
                </div>
                <div className="counter-kpi">
                  <strong>{stats.emptyTraySlots === 0 ? 'OK' : `${stats.emptyTraySlots} F`}</strong>
                  <span>{stats.emptyTraySlots === 0 ? 'Zero Furos' : 'Furos'}</span>
                </div>
              </div>
            </div>
          </header>

          {/* ==================== LIVE MINI MIRROR (OPTIONAL IN-PLACE PREVIEW) ==================== */}
          {showLiveMirror && (
            <div className="counter-inline-mirror-wrap no-print">
              <div className="counter-inline-mirror-bar">
                <strong>🪞 Espelho Ao Vivo (atualiza a cada edição)</strong>
                <button
                  type="button"
                  className="btn btn-gold"
                  onClick={() => setViewMode('mirror')}
                >
                  Abrir Espelho Completo &amp; Tabela →
                </button>
              </div>
              <ButcherCounterMirror
                store={store}
                counter={counter}
                crestSrc={crestSrc}
                compact={true}
                onEditSlot={handleMirrorSlotJump}
              />
            </div>
          )}

          {/* ==================== MAIN INTERACTIVE ELEVATION ==================== */}
          <div className="mobile-swipe-hint no-print" aria-hidden="true">
            ↔ Deslize lateralmente para editar gancheira, vitrine, acrílicos lado a lado e canto 45°
          </div>
          <div className="counter-blueprint-layout">
            <div className="counter-front-column">
              {/* ---------- 1. OVERHEAD AERIAL HOOK DISPLAY ---------- */}
              {counter.hasAerial && (
                <section className="counter-band counter-aerial-band" aria-label="Gancheira e expositor aéreo superior">
                  <div className="counter-band-hdr">
                    <span>1. BOUTIQUE DE CARNES — EXPOSITOR AÉREO / GANCHEIRA SUPERIOR</span>
                    <button
                      type="button"
                      className="counter-mini-add no-print"
                      disabled={counter.aerialBays.length >= MAX_COUNTER_AERIAL_BAYS}
                      onClick={() =>
                        onChangeCounter(addCounterAerialBay(counter), 'Adicionar vão aéreo')
                      }
                    >
                      + Vão
                    </button>
                  </div>
                  <div
                    className="counter-aerial-grid"
                    style={{
                      gridTemplateColumns: `repeat(${Math.max(1, counter.aerialBays.length)}, minmax(170px, 1fr))`,
                    }}
                  >
                    {counter.aerialBays.map((bay, bIdx) => (
                      <div key={bay.id} className="counter-aerial-bay">
                        <div className="counter-aerial-bay-hdr">
                          <input
                            type="text"
                            className="counter-inline-title no-print"
                            value={bay.title}
                            onChange={(e) =>
                              onChangeCounter(
                                updateCounterAerialBayTitle(counter, bay.id, e.target.value),
                                'Renomear vão aéreo'
                              )
                            }
                            aria-label={`Título do vão aéreo ${bIdx + 1}`}
                          />
                          <span className="counter-print-only">{bay.title}</span>
                          {counter.aerialBays.length > 1 && (
                            <button
                              type="button"
                              className="counter-icon-del no-print"
                              onClick={() =>
                                onChangeCounter(
                                  removeCounterAerialBay(counter, bay.id),
                                  'Remover vão aéreo'
                                )
                              }
                              title="Remover vão"
                            >
                              ×
                            </button>
                          )}
                        </div>

                        <div className="counter-hook-rail" aria-label="Barra de ganchos">
                          {bay.hooks.map((it, hIdx) => (
                            <div
                              key={it.id}
                              className="counter-hook-card"
                              style={{ borderTopColor: it.color }}
                            >
                              <div
                                className="counter-hook-main"
                                onClick={() =>
                                  openListEditor(
                                    'aerial_hook',
                                    `${bay.title} · Gancho G${hIdx + 1}`,
                                    bay.id,
                                    it
                                  )
                                }
                                role="button"
                                tabIndex={0}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter' || e.key === ' ') {
                                    e.preventDefault();
                                    openListEditor('aerial_hook', `${bay.title} · Gancho G${hIdx + 1}`, bay.id, it);
                                  }
                                }}
                              >
                                <span className="counter-hook-pin">🪝 G{hIdx + 1}</span>
                                <strong>{it.name}</strong>
                                <small>
                                  Cód. {it.code}
                                  {it.qty ? ` · ${it.qty}` : ''}
                                </small>
                              </div>
                              <div className="counter-hook-mini-bar no-print">
                                <button
                                  type="button"
                                  disabled={hIdx === 0}
                                  onClick={() =>
                                    onChangeCounter(
                                      moveCounterListItem(counter, 'aerial_hook', it.id, -1, bay.id),
                                      'Reordenar gancho'
                                    )
                                  }
                                  title="Mover à esquerda"
                                >
                                  ←
                                </button>
                                <button
                                  type="button"
                                  disabled={hIdx >= bay.hooks.length - 1}
                                  onClick={() =>
                                    onChangeCounter(
                                      moveCounterListItem(counter, 'aerial_hook', it.id, 1, bay.id),
                                      'Reordenar gancho'
                                    )
                                  }
                                  title="Mover à direita"
                                >
                                  →
                                </button>
                                <button
                                  type="button"
                                  className="is-del"
                                  onClick={() =>
                                    onChangeCounter(
                                      removeCounterListItem(counter, 'aerial_hook', it.id, bay.id),
                                      `Remover ${it.name}`
                                    )
                                  }
                                  title="Remover gancho"
                                >
                                  ×
                                </button>
                              </div>
                            </div>
                          ))}
                          <button
                            type="button"
                            className="counter-add-slot no-print"
                            disabled={bay.hooks.length >= MAX_COUNTER_LIST_ITEMS}
                            onClick={() =>
                              openListEditor('aerial_hook', `${bay.title} · Novo Gancho`, bay.id)
                            }
                          >
                            + Gancho
                          </button>
                        </div>

                        <div className="counter-aerial-base">
                          <span className="counter-sub-label">Base (Medalhões / Rodelas)</span>
                          <div className="counter-base-list">
                            {bay.baseItems.map((it, baseIdx) => (
                              <div
                                key={it.id}
                                className="counter-base-chip-wrap"
                                style={{
                                  backgroundColor: it.color,
                                  color: getSectorContrastText(it.color),
                                }}
                              >
                                <button
                                  type="button"
                                  className="counter-base-chip-btn"
                                  style={{ color: getSectorContrastText(it.color) }}
                                  onClick={() =>
                                    openListEditor(
                                      'aerial_base',
                                      `${bay.title} · Base B${baseIdx + 1}`,
                                      bay.id,
                                      it
                                    )
                                  }
                                >
                                  <strong>{it.name}</strong>
                                  <span>Cód. {it.code}</span>
                                </button>
                                <button
                                  type="button"
                                  className="counter-base-chip-del no-print"
                                  style={{ color: getSectorContrastText(it.color) }}
                                  title="Remover da base"
                                  onClick={() =>
                                    onChangeCounter(
                                      removeCounterListItem(counter, 'aerial_base', it.id, bay.id),
                                      `Remover ${it.name}`
                                    )
                                  }
                                >
                                  ×
                                </button>
                              </div>
                            ))}
                            <button
                              type="button"
                              className="counter-mini-add is-dark no-print"
                              disabled={bay.baseItems.length >= MAX_COUNTER_LIST_ITEMS}
                              onClick={() =>
                                openListEditor('aerial_base', `${bay.title} · Novo Item na Base`, bay.id)
                              }
                            >
                              + Base
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* ---------- 2. SERVICE PASS-THROUGH (PRIX SCALES + TICKET) ---------- */}
              <section className="counter-service-bar" aria-label="Faixa de atendimento e balanças digitais">
                <div className="counter-scales-row">
                  {Array.from({ length: counter.scalesCount }).map((_, idx) => (
                    <div key={idx} className="counter-scale-unit">
                      <div className="counter-scale-screen">PRIX • {idx + 1}</div>
                      <span className="counter-scale-lbl">Balança {idx + 1}</span>
                    </div>
                  ))}
                  {counter.hasTicketDispenser && (
                    <div className="counter-ticket-dispenser">
                      <span>🎟️</span>
                      <strong>Retire sua Senha</strong>
                    </div>
                  )}
                </div>
              </section>

              {/* ---------- 3. MAIN REFRIGERATED VITRINE (TRAYS + FULL CONTROLS) ---------- */}
              <section className="counter-band counter-vitrine-band" aria-label="Vitrine refrigerada principal de bandejas">
                <div className="counter-band-hdr is-vitrine">
                  <span>
                    3. VITRINE REFRIGERADA — {stats.traySlotsTotal} BANDEJAS INOX (ARRASTE P/ MOVER OU CLIQUE P/ EDITAR)
                  </span>
                  <button
                    type="button"
                    className="counter-mini-add no-print"
                    disabled={counter.modules.length >= MAX_COUNTER_MODULES}
                    onClick={() => {
                      onChangeCounter(addCounterModule(counter), 'Adicionar módulo na vitrine');
                      onNotify?.('➕ Novo módulo adicionado!');
                    }}
                  >
                    + Módulo
                  </button>
                </div>

                <div className="counter-modules-grid">
                  {counter.modules.map((mod, mIdx) => {
                    const isModEditing = editingModId === mod.id;
                    const filledCount = Object.keys(mod.trays).length;
                    const totalSlots = mod.cols * mod.rows;
                    return (
                      <div key={mod.id} className="counter-module-card">
                        <div
                          className="counter-module-hdr"
                          style={{
                            backgroundColor: mod.color,
                            color: getSectorContrastText(mod.color),
                          }}
                        >
                          <div className="counter-module-title-wrap">
                            <strong>{mod.title}</strong>
                            <small>
                              {mod.subtitle ? `${mod.subtitle} · ` : ''}
                              {mod.cols} col × {mod.rows} lin ({filledCount}/{totalSlots})
                            </small>
                          </div>
                          <div className="counter-mod-actions no-print">
                            <button
                              type="button"
                              className="counter-mod-btn"
                              disabled={mIdx === 0}
                              title="Mover módulo para esquerda"
                              onClick={() =>
                                onChangeCounter(moveCounterModule(counter, mod.id, -1), 'Mover módulo')
                              }
                            >
                              ←
                            </button>
                            <button
                              type="button"
                              className="counter-mod-btn"
                              disabled={mIdx >= counter.modules.length - 1}
                              title="Mover módulo para direita"
                              onClick={() =>
                                onChangeCounter(moveCounterModule(counter, mod.id, 1), 'Mover módulo')
                              }
                            >
                              →
                            </button>
                            <button
                              type="button"
                              className="counter-mod-btn"
                              disabled={counter.modules.length >= MAX_COUNTER_MODULES}
                              title="Duplicar módulo"
                              onClick={() => {
                                onChangeCounter(duplicateCounterModule(counter, mod.id), 'Duplicar módulo');
                                onNotify?.('⧉ Módulo duplicado!');
                              }}
                            >
                              ⧉
                            </button>
                            <button
                              type="button"
                              className="counter-mod-btn"
                              title="Etiquetas deste módulo"
                              onClick={() => {
                                setLabelModuleFilter(mod.id);
                                setViewMode('labels');
                              }}
                            >
                              🏷️
                            </button>
                            <button
                              type="button"
                              className="counter-mod-btn"
                              title="Editar nome, subtítulo, setor, colunas e linhas"
                              onClick={() => setEditingModId(isModEditing ? null : mod.id)}
                            >
                              ⚙️
                            </button>
                            {counter.modules.length > MIN_COUNTER_MODULES && (
                              <button
                                type="button"
                                className="counter-mod-btn is-del"
                                title="Excluir módulo"
                                onClick={() => {
                                  if (editingModId === mod.id) setEditingModId(null);
                                  if (labelModuleFilter === mod.id) setLabelModuleFilter('all');
                                  onChangeCounter(
                                    removeCounterModule(counter, mod.id),
                                    `Excluir ${mod.title}`
                                  );
                                }}
                              >
                                ×
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Quick 1-click tray resize bar */}
                        <div className="counter-mod-quickbar no-print">
                          <div className="counter-quick-group">
                            <span>Colunas:</span>
                            <button
                              type="button"
                              disabled={mod.cols <= MIN_COUNTER_COLS}
                              onClick={() =>
                                onChangeCounter(
                                  updateCounterModule(counter, mod.id, { cols: mod.cols - 1 }),
                                  'Remover coluna de bandejas'
                                )
                              }
                            >
                              − Col
                            </button>
                            <strong>{mod.cols}</strong>
                            <button
                              type="button"
                              disabled={mod.cols >= MAX_COUNTER_COLS}
                              onClick={() =>
                                onChangeCounter(
                                  updateCounterModule(counter, mod.id, { cols: mod.cols + 1 }),
                                  'Adicionar coluna de bandejas'
                                )
                              }
                            >
                              + Col
                            </button>
                          </div>
                          <div className="counter-quick-group">
                            <span>Fileiras:</span>
                            <button
                              type="button"
                              disabled={mod.rows <= MIN_COUNTER_ROWS}
                              onClick={() =>
                                onChangeCounter(
                                  updateCounterModule(counter, mod.id, { rows: mod.rows - 1 }),
                                  'Remover fileira de bandejas'
                                )
                              }
                            >
                              − Lin
                            </button>
                            <strong>{mod.rows}</strong>
                            <button
                              type="button"
                              disabled={mod.rows >= MAX_COUNTER_ROWS}
                              onClick={() =>
                                onChangeCounter(
                                  updateCounterModule(counter, mod.id, { rows: mod.rows + 1 }),
                                  'Adicionar fileira de bandejas'
                                )
                              }
                            >
                              + Lin
                            </button>
                          </div>
                        </div>

                        {isModEditing && (
                          <div className="counter-mod-config no-print">
                            <input
                              type="text"
                              value={mod.title}
                              placeholder="Nome do módulo"
                              onChange={(e) =>
                                onChangeCounter(
                                  updateCounterModule(counter, mod.id, { title: e.target.value }),
                                  'Renomear módulo'
                                )
                              }
                              aria-label="Nome do módulo"
                            />
                            <input
                              type="text"
                              value={mod.subtitle}
                              placeholder="Subtítulo (ex: 1ª do Traseiro, Dianteiro...)"
                              onChange={(e) =>
                                onChangeCounter(
                                  updateCounterModule(counter, mod.id, { subtitle: e.target.value }),
                                  'Editar subtítulo do módulo'
                                )
                              }
                              aria-label="Subtítulo do módulo"
                            />
                            <div className="counter-color-dots">
                              {COUNTER_SECTOR_COLORS.map((sc) => (
                                <button
                                  key={sc.color}
                                  type="button"
                                  title={sc.label}
                                  className={`counter-color-dot ${mod.color === sc.color ? 'is-active' : ''}`}
                                  style={{ backgroundColor: sc.color }}
                                  onClick={() =>
                                    onChangeCounter(
                                      updateCounterModule(counter, mod.id, { color: sc.color }),
                                      'Alterar cor do módulo'
                                    )
                                  }
                                />
                              ))}
                            </div>
                          </div>
                        )}

                        <div
                          className="counter-trays-grid"
                          style={{
                            gridTemplateColumns: `repeat(${mod.cols}, minmax(96px, 1fr))`,
                          }}
                        >
                          {Array.from({ length: mod.rows }).map((_, rIdx) =>
                            Array.from({ length: mod.cols }).map((__, cIdx) => {
                              const key = trayCellKey(rIdx, cIdx);
                              const dropId = `${mod.id}:${key}`;
                              const item = mod.trays[key];
                              const textCol = item ? getSectorContrastText(item.color) : '#475569';
                              return (
                                <div
                                  key={key}
                                  draggable={Boolean(item)}
                                  onDragStart={() => {
                                    if (item) setDragTray({ moduleId: mod.id, row: rIdx, col: cIdx });
                                  }}
                                  onDragEnd={() => {
                                    setDragTray(null);
                                    setDragOverKey(null);
                                  }}
                                  onDragOver={(e) => {
                                    if (!dragTray) return;
                                    e.preventDefault();
                                    if (dragOverKey !== dropId) setDragOverKey(dropId);
                                  }}
                                  onDragLeave={() => {
                                    if (dragOverKey === dropId) setDragOverKey(null);
                                  }}
                                  onDrop={(e) => {
                                    e.preventDefault();
                                    handleTrayDrop(mod.id, rIdx, cIdx);
                                  }}
                                  className={`counter-tray-cell ${item ? 'is-filled' : 'is-empty'} ${
                                    dragOverKey === dropId ? 'is-drag-over' : ''
                                  }`}
                                  style={item ? { borderTopColor: item.color } : undefined}
                                >
                                  <div className="counter-tray-top-row">
                                    <span className="counter-tray-pos">
                                      L{rIdx + 1}C{cIdx + 1}
                                    </span>
                                    {item && (
                                      <button
                                        type="button"
                                        className="counter-tray-clear-btn no-print"
                                        title="Limpar esta bandeja"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          onChangeCounter(
                                            setCounterTrayItem(counter, mod.id, rIdx, cIdx, null),
                                            `Limpar ${item.name}`
                                          );
                                          onNotify?.(`🧹 Bandeja L${rIdx + 1}C${cIdx + 1} limpa.`);
                                        }}
                                      >
                                        ×
                                      </button>
                                    )}
                                  </div>
                                  <button
                                    type="button"
                                    className="counter-tray-body-btn"
                                    onClick={() => openTrayEditor(mod.id, mIdx, rIdx, cIdx, item, mod.color)}
                                  >
                                    {item ? (
                                      <>
                                        <strong className="counter-tray-name">{item.name}</strong>
                                        <div className="counter-tray-meta">
                                          <span
                                            className="counter-tray-code"
                                            style={{ backgroundColor: item.color, color: textCol }}
                                          >
                                            {item.code}
                                          </span>
                                          {item.qty && <small>{item.qty}</small>}
                                        </div>
                                      </>
                                    ) : (
                                      <span className="counter-tray-empty-lbl">+ Inserir</span>
                                    )}
                                  </button>
                                </div>
                              );
                            })
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>

            </div>

            {/* ---------- 4. 45° ANGLED LATERAL MODULES (BOVINOS + BASE + ACRÍLICOS LADO A LADO + 2º MÓD. SUÍNOS) ---------- */}
            {counter.corner.enabled && (
              <div className="counter-lateral-modules-row">
                {/* 1st 45° Lateral Module: Bovinos + Beef Base + Side-by-Side Lower Acrylics */}
                <aside className="counter-corner-col" aria-label="Módulo lateral angulado 45 graus" data-testid="corner-primary-col">
                  <div className="counter-corner-hdr">
                    <div className="counter-corner-hdr-top">
                      <input
                        type="text"
                        className="counter-inline-title is-corner no-print"
                        value={counter.corner.title}
                        onChange={(e) =>
                          onChangeCounter(
                            updateCounterCorner(counter, { title: e.target.value }),
                            'Renomear canto 45°'
                          )
                        }
                        aria-label="Título do módulo lateral 45°"
                      />
                      <button
                        type="button"
                        className="counter-mod-btn is-del no-print"
                        title="Remover módulo lateral 45°"
                        onClick={() =>
                          onChangeCounter(
                            updateCounterCorner(counter, { enabled: false }),
                            'Desativar módulo lateral 45°'
                          )
                        }
                      >
                        ×
                      </button>
                    </div>
                    <strong className="counter-print-only">{counter.corner.title}</strong>
                    <div className="counter-corner-hdr-sub">
                      <span>Vitrine Lateral 45°</span>
                      {sideModules.length < MAX_COUNTER_LATERAL_MODULES && (
                        <button
                          type="button"
                          className="counter-mini-add no-print"
                          data-testid="add-lateral-module-btn"
                          title="Adicionar 2º módulo lateral ao lado (ex: Suínos)"
                          onClick={() => {
                            onChangeCounter(
                              addCounterLateralModule(counter, 'suinos'),
                              'Adicionar 2º módulo lateral (Suínos)'
                            );
                            onNotify?.('➕ 2º Módulo Lateral (Suínos) adicionado ao lado!');
                          }}
                        >
                          + 2º Mód. (Suínos)
                        </button>
                      )}
                    </div>
                  </div>

                  {counter.corner.hasTicketPanel && (
                    <div className="counter-senha-box">
                      <span>SENHA</span>
                      <strong>218</strong>
                    </div>
                  )}

                  {/* Upper Hanging Beef Hooks */}
                  <div className="counter-corner-section">
                    <div className="counter-corner-sec-hdr">
                      <span>🪝 Ganchos — Vermelho Fresco</span>
                      <button
                        type="button"
                        className="counter-mini-add no-print"
                        disabled={counter.corner.hooks.length >= MAX_COUNTER_LIST_ITEMS}
                        onClick={() =>
                          openListEditor('corner_hook', `${counter.corner.title} · Novo Gancho`)
                        }
                      >
                        +
                      </button>
                    </div>
                    <div className="counter-corner-list">
                      {counter.corner.hooks.map((it, idx) => (
                        <div key={it.id} className="counter-corner-item">
                          <button
                            type="button"
                            className="counter-corner-item-main"
                            style={{ borderLeftColor: it.color }}
                            onClick={() =>
                              openListEditor(
                                'corner_hook',
                                `${counter.corner.title} · Gancho G${idx + 1}`,
                                undefined,
                                it
                              )
                            }
                          >
                            <strong>G{idx + 1} · {it.name}</strong>
                            <small>
                              Cód. {it.code}
                              {it.qty ? ` · ${it.qty}` : ''}
                            </small>
                          </button>
                          <div className="counter-corner-move no-print">
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() =>
                                onChangeCounter(
                                  moveCounterListItem(counter, 'corner_hook', it.id, -1),
                                  'Mover gancho para cima'
                                )
                              }
                              aria-label="Mover para cima"
                            >
                              ↑
                            </button>
                            <button
                              type="button"
                              disabled={idx >= counter.corner.hooks.length - 1}
                              onClick={() =>
                                onChangeCounter(
                                  moveCounterListItem(counter, 'corner_hook', it.id, 1),
                                  'Mover gancho para baixo'
                                )
                              }
                              aria-label="Mover para baixo"
                            >
                              ↓
                            </button>
                            <button
                              type="button"
                              className="is-del"
                              onClick={() =>
                                onChangeCounter(
                                  removeCounterListItem(counter, 'corner_hook', it.id),
                                  `Remover ${it.name}`
                                )
                              }
                              aria-label="Remover gancho"
                            >
                              ×
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Base Cortes Bovinos (ex: Lagarto Bovino, igual ao Aéreo) */}
                  <div className="counter-corner-section counter-corner-base-sec" data-testid="corner-base-section">
                    <div className="counter-corner-sec-hdr is-base">
                      <span>🥩 Base — Cortes Bovinos</span>
                      <button
                        type="button"
                        className="counter-mini-add no-print"
                        data-testid="add-corner-base-btn"
                        disabled={(counter.corner.baseItems || []).length >= MAX_COUNTER_LIST_ITEMS}
                        onClick={() =>
                          openListEditor(
                            'corner_base',
                            `${counter.corner.title} · Novo Corte Bovino na Base`,
                            undefined,
                            undefined,
                            '#991b1b'
                          )
                        }
                      >
                        + Base Bovino
                      </button>
                    </div>
                    <div className="counter-corner-list">
                      {(counter.corner.baseItems || []).length === 0 ? (
                        <div className="cm-empty-note">Sem cortes bovinos na base. Clique em + Base Bovino.</div>
                      ) : (
                        (counter.corner.baseItems || []).map((it, idx) => (
                          <div key={it.id} className="counter-corner-item">
                            <button
                              type="button"
                              className="counter-corner-item-main"
                              style={{ borderLeftColor: it.color }}
                              onClick={() =>
                                openListEditor(
                                  'corner_base',
                                  `${counter.corner.title} · Base Bovinos B${idx + 1}`,
                                  undefined,
                                  it
                                )
                              }
                            >
                              <strong>B{idx + 1} · {it.name}</strong>
                              <small>
                                Cód. {it.code}
                                {it.qty ? ` · ${it.qty}` : ''}
                              </small>
                            </button>
                            <div className="counter-corner-move no-print">
                              <button
                                type="button"
                                disabled={idx === 0}
                                onClick={() =>
                                  onChangeCounter(
                                    moveCounterListItem(counter, 'corner_base', it.id, -1),
                                    'Mover corte da base'
                                  )
                                }
                                aria-label="Mover para cima"
                              >
                                ↑
                              </button>
                              <button
                                type="button"
                                disabled={idx >= (counter.corner.baseItems || []).length - 1}
                                onClick={() =>
                                  onChangeCounter(
                                    moveCounterListItem(counter, 'corner_base', it.id, 1),
                                    'Mover corte da base'
                                  )
                                }
                                aria-label="Mover para baixo"
                              >
                                ↓
                              </button>
                              <button
                                type="button"
                                className="is-del"
                                onClick={() =>
                                  onChangeCounter(
                                    removeCounterListItem(counter, 'corner_base', it.id),
                                    `Remover ${it.name}`
                                  )
                                }
                                aria-label="Remover corte da base"
                              >
                                ×
                              </button>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>

                  {/* Lower Side-by-Side Acrylic Sections (in place of Cubas: Frango | Toscana | Miúdos + Add/Remove) */}
                  <div className="counter-corner-section is-cubas" data-testid="corner-acrylics-section">
                    <div className="counter-corner-sec-hdr">
                      <span>🧊 Acrílicos Lado a Lado ({acrylicSections.length})</span>
                      {lowerAcrylicEnabled && acrylicSections.length < MAX_COUNTER_ACRYLIC_SECTIONS ? (
                        <button
                          type="button"
                          className="counter-mini-add no-print"
                          data-testid="add-acrylic-section-btn"
                          onClick={() => {
                            onChangeCounter(
                              addCounterAcrylicSection(counter, 'Novo Acrílico', '#991b1b'),
                              'Adicionar módulo de acrílico'
                            );
                            onNotify?.('➕ Novo bloco de acrílico adicionado!');
                          }}
                        >
                          + Acrílico
                        </button>
                      ) : !lowerAcrylicEnabled ? (
                        <button
                          type="button"
                          className="counter-mini-add no-print"
                          onClick={() =>
                            onChangeCounter(
                              updateCounterLowerAcrylic(counter, { enabled: true }),
                              'Ativar acrílicos inferiores'
                            )
                          }
                        >
                          Ativar
                        </button>
                      ) : null}
                    </div>

                    {!lowerAcrylicEnabled ? (
                      <div className="cm-empty-note" style={{ padding: '8px' }}>
                        Acrílicos inferiores ocultos (clique em Ativar ou ajuste em Estrutura).
                      </div>
                    ) : (
                      <div className="counter-corner-acrylics-grid">
                        {acrylicSections.map((sec, sIdx) => (
                          <div
                            key={sec.id}
                            className="counter-acrylic-side"
                            style={{ borderTop: `3.5px solid ${sec.color}` }}
                            data-testid={`acrylic-section-card-${sIdx}`}
                          >
                            <div className="counter-acrylic-side-hdr">
                              <input
                                type="text"
                                className="counter-inline-title is-dark-text no-print"
                                value={sec.title}
                                onChange={(e) =>
                                  onChangeCounter(
                                    updateCounterAcrylicSection(counter, sec.id, { title: e.target.value }),
                                    'Renomear bloco de acrílico'
                                  )
                                }
                                aria-label={`Título do acrílico ${sIdx + 1}`}
                              />
                              <span className="counter-print-only">{sec.title}</span>
                              <div className="counter-hook-mini-bar no-print" style={{ marginTop: 0, paddingTop: 0, borderTop: 'none' }}>
                                <button
                                  type="button"
                                  disabled={sIdx === 0}
                                  title="Mover bloco à esquerda"
                                  onClick={() =>
                                    onChangeCounter(
                                      moveCounterAcrylicSection(counter, sec.id, -1),
                                      'Reordenar acrílico'
                                    )
                                  }
                                >
                                  ←
                                </button>
                                <button
                                  type="button"
                                  disabled={sIdx >= acrylicSections.length - 1}
                                  title="Mover bloco à direita"
                                  onClick={() =>
                                    onChangeCounter(
                                      moveCounterAcrylicSection(counter, sec.id, 1),
                                      'Reordenar acrílico'
                                    )
                                  }
                                >
                                  →
                                </button>
                                <button
                                  type="button"
                                  className="is-del"
                                  title={`Remover bloco ${sec.title}`}
                                  aria-label={`Remover bloco ${sec.title}`}
                                  onClick={() => {
                                    onChangeCounter(
                                      removeCounterAcrylicSection(counter, sec.id),
                                      `Remover ${sec.title}`
                                    );
                                    onNotify?.(`🗑️ Bloco "${sec.title}" removido.`);
                                  }}
                                >
                                  ×
                                </button>
                              </div>
                            </div>

                            <div className="counter-acrylic-subtools no-print">
                              <select
                                value={sec.color}
                                onChange={(e) =>
                                  onChangeCounter(
                                    updateCounterAcrylicSection(counter, sec.id, { color: e.target.value }),
                                    'Alterar setor do acrílico'
                                  )
                                }
                                aria-label={`Setor de ${sec.title}`}
                              >
                                {COUNTER_SECTOR_COLORS.map((sc) => (
                                  <option key={sc.color} value={sc.color}>
                                    {sc.shortLabel}
                                  </option>
                                ))}
                              </select>
                              <button
                                type="button"
                                className="counter-mini-add is-dark"
                                disabled={sec.items.length >= MAX_COUNTER_ACRYLIC_ITEMS}
                                onClick={() =>
                                  openListEditor(
                                    'acrylic_section',
                                    `${sec.title} · Nova Cuba`,
                                    sec.id,
                                    undefined,
                                    sec.color
                                  )
                                }
                              >
                                + Cuba
                              </button>
                            </div>

                            <div className="counter-corner-list" style={{ padding: 0 }}>
                              {sec.items.length === 0 ? (
                                <div className="cm-empty-note">Sem cubas. Clique em + Cuba.</div>
                              ) : (
                                sec.items.map((it, idx) => (
                                  <div key={it.id} className="counter-corner-item">
                                    <button
                                      type="button"
                                      className="counter-corner-item-main"
                                      style={{ borderLeftColor: it.color }}
                                      onClick={() =>
                                        openListEditor(
                                          'acrylic_section',
                                          `${sec.title} · Cuba ${idx + 1}`,
                                          sec.id,
                                          it,
                                          sec.color
                                        )
                                      }
                                    >
                                      <strong>A{sIdx + 1}.{idx + 1} · {it.name}</strong>
                                      <small>
                                        Cód. {it.code}
                                        {it.qty ? ` · ${it.qty}` : ''}
                                      </small>
                                    </button>
                                    <div className="counter-corner-move no-print">
                                      <button
                                        type="button"
                                        disabled={idx === 0}
                                        onClick={() =>
                                          onChangeCounter(
                                            moveCounterListItem(counter, 'acrylic_section', it.id, -1, sec.id),
                                            'Reordenar cuba'
                                          )
                                        }
                                        aria-label="Mover para cima"
                                      >
                                        ↑
                                      </button>
                                      <button
                                        type="button"
                                        disabled={idx >= sec.items.length - 1}
                                        onClick={() =>
                                          onChangeCounter(
                                            moveCounterListItem(counter, 'acrylic_section', it.id, 1, sec.id),
                                            'Reordenar cuba'
                                          )
                                        }
                                        aria-label="Mover para baixo"
                                      >
                                        ↓
                                      </button>
                                      <button
                                        type="button"
                                        className="is-del"
                                        onClick={() =>
                                          onChangeCounter(
                                            removeCounterListItem(counter, 'acrylic_section', it.id, sec.id),
                                            `Remover ${it.name}`
                                          )
                                        }
                                        aria-label="Remover cuba"
                                      >
                                        ×
                                      </button>
                                    </div>
                                  </div>
                                ))
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </aside>

                {/* 2nd+ Side-by-Side Lateral Modules (Suínos & Especiais, 100% Editable) */}
                {sideModules.map((sm, smIdx) => (
                  <aside
                    key={sm.id}
                    className="counter-corner-col is-side-module"
                    aria-label={sm.title}
                    data-testid={`lateral-module-card-${smIdx}`}
                  >
                    <div
                      className="counter-corner-hdr"
                      style={{
                        background: `linear-gradient(135deg, ${sm.color} 0%, #0e223d 100%)`,
                      }}
                    >
                      <div className="counter-corner-hdr-top">
                        <input
                          type="text"
                          className="counter-inline-title is-corner no-print"
                          value={sm.title}
                          onChange={(e) =>
                            onChangeCounter(
                              updateCounterLateralModule(counter, sm.id, { title: e.target.value }),
                              'Renomear módulo lateral'
                            )
                          }
                          aria-label={`Título do módulo lateral ${smIdx + 2}`}
                        />
                        <div className="counter-mod-actions no-print">
                          <button
                            type="button"
                            className="counter-mod-btn"
                            disabled={smIdx === 0}
                            title="Mover módulo à esquerda"
                            onClick={() =>
                              onChangeCounter(
                                moveCounterLateralModule(counter, sm.id, -1),
                                'Mover módulo lateral'
                              )
                            }
                          >
                            ←
                          </button>
                          <button
                            type="button"
                            className="counter-mod-btn"
                            disabled={smIdx >= sideModules.length - 1}
                            title="Mover módulo à direita"
                            onClick={() =>
                              onChangeCounter(
                                moveCounterLateralModule(counter, sm.id, 1),
                                'Mover módulo lateral'
                              )
                            }
                          >
                            →
                          </button>
                          <button
                            type="button"
                            className="counter-mod-btn is-del"
                            title={`Remover ${sm.title}`}
                            aria-label={`Remover ${sm.title}`}
                            onClick={() => {
                              onChangeCounter(
                                removeCounterLateralModule(counter, sm.id),
                                `Remover ${sm.title}`
                              );
                              onNotify?.(`🗑️ ${sm.title} removido.`);
                            }}
                          >
                            ×
                          </button>
                        </div>
                      </div>
                      <strong className="counter-print-only">{sm.title}</strong>
                      <div className="counter-corner-hdr-sub">
                        <input
                          type="text"
                          className="counter-inline-title is-corner no-print"
                          style={{ fontSize: '9.5px', textAlign: 'left' }}
                          value={sm.subtitle}
                          placeholder="Subtítulo..."
                          onChange={(e) =>
                            onChangeCounter(
                              updateCounterLateralModule(counter, sm.id, { subtitle: e.target.value }),
                              'Editar subtítulo do módulo lateral'
                            )
                          }
                          aria-label={`Subtítulo de ${sm.title}`}
                        />
                        <select
                          className="counter-mini-select no-print"
                          value={sm.color}
                          onChange={(e) =>
                            onChangeCounter(
                              updateCounterLateralModule(counter, sm.id, { color: e.target.value }),
                              'Alterar setor do módulo lateral'
                            )
                          }
                          aria-label={`Setor de ${sm.title}`}
                        >
                          {COUNTER_SECTOR_COLORS.map((sc) => (
                            <option key={sc.color} value={sc.color}>
                              {sc.shortLabel}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {/* Side Module Hooks */}
                    <div className="counter-corner-section">
                      <div className="counter-corner-sec-hdr">
                        <span>🪝 Ganchos ({sm.hooks.length})</span>
                        <button
                          type="button"
                          className="counter-mini-add no-print"
                          disabled={sm.hooks.length >= MAX_COUNTER_LIST_ITEMS}
                          onClick={() =>
                            openListEditor(
                              'lateral_hook',
                              `${sm.title} · Novo Gancho`,
                              sm.id,
                              undefined,
                              sm.color
                            )
                          }
                        >
                          +
                        </button>
                      </div>
                      <div className="counter-corner-list">
                        {sm.hooks.map((it, idx) => (
                          <div key={it.id} className="counter-corner-item">
                            <button
                              type="button"
                              className="counter-corner-item-main"
                              style={{ borderLeftColor: it.color }}
                              onClick={() =>
                                openListEditor(
                                  'lateral_hook',
                                  `${sm.title} · Gancho G${idx + 1}`,
                                  sm.id,
                                  it,
                                  sm.color
                                )
                              }
                            >
                              <strong>G{idx + 1} · {it.name}</strong>
                              <small>Cód. {it.code}{it.qty ? ` · ${it.qty}` : ''}</small>
                            </button>
                            <div className="counter-corner-move no-print">
                              <button
                                type="button"
                                disabled={idx === 0}
                                onClick={() =>
                                  onChangeCounter(
                                    moveCounterListItem(counter, 'lateral_hook', it.id, -1, sm.id),
                                    'Reordenar gancho'
                                  )
                                }
                              >
                                ↑
                              </button>
                              <button
                                type="button"
                                disabled={idx >= sm.hooks.length - 1}
                                onClick={() =>
                                  onChangeCounter(
                                    moveCounterListItem(counter, 'lateral_hook', it.id, 1, sm.id),
                                    'Reordenar gancho'
                                  )
                                }
                              >
                                ↓
                              </button>
                              <button
                                type="button"
                                className="is-del"
                                onClick={() =>
                                  onChangeCounter(
                                    removeCounterListItem(counter, 'lateral_hook', it.id, sm.id),
                                    `Remover ${it.name}`
                                  )
                                }
                              >
                                ×
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Side Module Base Items */}
                    <div className="counter-corner-section counter-corner-base-sec">
                      <div className="counter-corner-sec-hdr is-base">
                        <span>🥩 Base — Cortes ({sm.baseItems.length})</span>
                        <button
                          type="button"
                          className="counter-mini-add no-print"
                          disabled={sm.baseItems.length >= MAX_COUNTER_LIST_ITEMS}
                          onClick={() =>
                            openListEditor(
                              'lateral_base',
                              `${sm.title} · Novo Item na Base`,
                              sm.id,
                              undefined,
                              sm.color
                            )
                          }
                        >
                          + Base
                        </button>
                      </div>
                      <div className="counter-corner-list">
                        {sm.baseItems.map((it, idx) => (
                          <div key={it.id} className="counter-corner-item">
                            <button
                              type="button"
                              className="counter-corner-item-main"
                              style={{ borderLeftColor: it.color }}
                              onClick={() =>
                                openListEditor(
                                  'lateral_base',
                                  `${sm.title} · Base B${idx + 1}`,
                                  sm.id,
                                  it,
                                  sm.color
                                )
                              }
                            >
                              <strong>B{idx + 1} · {it.name}</strong>
                              <small>Cód. {it.code}{it.qty ? ` · ${it.qty}` : ''}</small>
                            </button>
                            <div className="counter-corner-move no-print">
                              <button
                                type="button"
                                disabled={idx === 0}
                                onClick={() =>
                                  onChangeCounter(
                                    moveCounterListItem(counter, 'lateral_base', it.id, -1, sm.id),
                                    'Reordenar item da base'
                                  )
                                }
                              >
                                ↑
                              </button>
                              <button
                                type="button"
                                disabled={idx >= sm.baseItems.length - 1}
                                onClick={() =>
                                  onChangeCounter(
                                    moveCounterListItem(counter, 'lateral_base', it.id, 1, sm.id),
                                    'Reordenar item da base'
                                  )
                                }
                              >
                                ↓
                              </button>
                              <button
                                type="button"
                                className="is-del"
                                onClick={() =>
                                  onChangeCounter(
                                    removeCounterListItem(counter, 'lateral_base', it.id, sm.id),
                                    `Remover ${it.name}`
                                  )
                                }
                              >
                                ×
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Side Module Modular Acrylics */}
                    <div className="counter-corner-section is-cubas">
                      <div className="counter-corner-sec-hdr">
                        <span>🧊 Acrílicos ({sm.acrylicSections.length})</span>
                        {sm.acrylicSections.length < MAX_COUNTER_ACRYLIC_SECTIONS && (
                          <button
                            type="button"
                            className="counter-mini-add no-print"
                            onClick={() =>
                              onChangeCounter(
                                addCounterLateralAcrylicSection(counter, sm.id, 'Novo Acrílico', sm.color),
                                'Adicionar acrílico no módulo lateral'
                              )
                            }
                          >
                            + Acrílico
                          </button>
                        )}
                      </div>
                      <div className="counter-corner-acrylics-grid">
                        {sm.acrylicSections.map((sec, sIdx) => (
                          <div
                            key={sec.id}
                            className="counter-acrylic-side"
                            style={{ borderTop: `3.5px solid ${sec.color}` }}
                          >
                            <div className="counter-acrylic-side-hdr">
                              <input
                                type="text"
                                className="counter-inline-title is-dark-text no-print"
                                value={sec.title}
                                onChange={(e) =>
                                  onChangeCounter(
                                    updateCounterLateralAcrylicSection(counter, sm.id, sec.id, {
                                      title: e.target.value,
                                    }),
                                    'Renomear acrílico lateral'
                                  )
                                }
                                aria-label={`Título do acrílico ${sIdx + 1} de ${sm.title}`}
                              />
                              <div className="counter-hook-mini-bar no-print" style={{ marginTop: 0, paddingTop: 0, borderTop: 'none' }}>
                                <button
                                  type="button"
                                  disabled={sIdx === 0}
                                  onClick={() =>
                                    onChangeCounter(
                                      moveCounterLateralAcrylicSection(counter, sm.id, sec.id, -1),
                                      'Reordenar acrílico lateral'
                                    )
                                  }
                                >
                                  ←
                                </button>
                                <button
                                  type="button"
                                  disabled={sIdx >= sm.acrylicSections.length - 1}
                                  onClick={() =>
                                    onChangeCounter(
                                      moveCounterLateralAcrylicSection(counter, sm.id, sec.id, 1),
                                      'Reordenar acrílico lateral'
                                    )
                                  }
                                >
                                  →
                                </button>
                                <button
                                  type="button"
                                  className="is-del"
                                  title={`Remover ${sec.title}`}
                                  onClick={() =>
                                    onChangeCounter(
                                      removeCounterLateralAcrylicSection(counter, sm.id, sec.id),
                                      `Remover ${sec.title}`
                                    )
                                  }
                                >
                                  ×
                                </button>
                              </div>
                            </div>
                            <div className="counter-acrylic-subtools no-print">
                              <select
                                value={sec.color}
                                onChange={(e) =>
                                  onChangeCounter(
                                    updateCounterLateralAcrylicSection(counter, sm.id, sec.id, {
                                      color: e.target.value,
                                    }),
                                    'Alterar setor do acrílico lateral'
                                  )
                                }
                              >
                                {COUNTER_SECTOR_COLORS.map((sc) => (
                                  <option key={sc.color} value={sc.color}>
                                    {sc.shortLabel}
                                  </option>
                                ))}
                              </select>
                              <button
                                type="button"
                                className="counter-mini-add is-dark"
                                disabled={sec.items.length >= MAX_COUNTER_ACRYLIC_ITEMS}
                                onClick={() =>
                                  openListEditor(
                                    'lateral_acrylic',
                                    `${sm.title} · ${sec.title} · Nova Cuba`,
                                    `${sm.id}::${sec.id}`,
                                    undefined,
                                    sec.color
                                  )
                                }
                              >
                                + Cuba
                              </button>
                            </div>
                            <div className="counter-corner-list" style={{ padding: 0 }}>
                              {sec.items.map((it, idx) => (
                                <div key={it.id} className="counter-corner-item">
                                  <button
                                    type="button"
                                    className="counter-corner-item-main"
                                    style={{ borderLeftColor: it.color }}
                                    onClick={() =>
                                      openListEditor(
                                        'lateral_acrylic',
                                        `${sm.title} · ${sec.title} · Cuba ${idx + 1}`,
                                        `${sm.id}::${sec.id}`,
                                        it,
                                        sec.color
                                      )
                                    }
                                  >
                                    <strong>C{idx + 1} · {it.name}</strong>
                                    <small>Cód. {it.code}{it.qty ? ` · ${it.qty}` : ''}</small>
                                  </button>
                                  <div className="counter-corner-move no-print">
                                    <button
                                      type="button"
                                      disabled={idx === 0}
                                      onClick={() =>
                                        onChangeCounter(
                                          moveCounterListItem(counter, 'lateral_acrylic', it.id, -1, `${sm.id}::${sec.id}`),
                                          'Reordenar cuba lateral'
                                        )
                                      }
                                    >
                                      ↑
                                    </button>
                                    <button
                                      type="button"
                                      disabled={idx >= sec.items.length - 1}
                                      onClick={() =>
                                        onChangeCounter(
                                          moveCounterListItem(counter, 'lateral_acrylic', it.id, 1, `${sm.id}::${sec.id}`),
                                          'Reordenar cuba lateral'
                                        )
                                      }
                                    >
                                      ↓
                                    </button>
                                    <button
                                      type="button"
                                      className="is-del"
                                      onClick={() =>
                                        onChangeCounter(
                                          removeCounterListItem(counter, 'lateral_acrylic', it.id, `${sm.id}::${sec.id}`),
                                          `Remover ${it.name}`
                                        )
                                      }
                                    >
                                      ×
                                    </button>
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </aside>
                ))}
              </div>
            )}
          </div>

          {/* ==================== ALWAYS-VISIBLE FINAL RESULT CTA STRIP ==================== */}
          <div className="counter-result-cta no-print">
            <div>
              <strong>
                {stats.emptyTraySlots === 0
                  ? '✓ Vitrine 100% preenchida!'
                  : `⚠️ ${stats.emptyTraySlots} bandeja(s) vazia(s) (FURO)`}
              </strong>
              <small>
                {stats.totalProducts} itens totais • {stats.pendingCodeCount} código(s) pendente(s) • Veja a qualquer momento como ficou o resultado final no espelho.
              </small>
            </div>
            <div className="bar-group">
              <button
                type="button"
                className="btn"
                onClick={() => setShowLiveMirror((v) => !v)}
              >
                {showLiveMirror ? 'Ocultar Espelho Rápido' : '👁️ Ver Espelho Aqui'}
              </button>
              <button
                type="button"
                className="btn btn-gold"
                onClick={() => setViewMode('mirror')}
              >
                🪞 Abrir Espelho do Balcão →
              </button>
            </div>
          </div>

          {/* ==================== OPERATIONAL NOTES ==================== */}
          <section className="counter-notes-bar">
            <strong>📌 Diretriz Operacional:</strong>
            <input
              type="text"
              className="no-print"
              value={counter.notes || ''}
              placeholder="Anotações de temperatura, iluminação, acrílicos lado a lado ou reposição..."
              onChange={(e) =>
                onChangeCounter(
                  updateCounterMeta(counter, { notes: e.target.value }),
                  'Editar observação do balcão'
                )
              }
            />
            <span className="counter-print-only">{counter.notes || '—'}</span>
          </section>

          <footer className="islands-print-footer">
            <div>
              <strong>Adonai Studio de Padronização de Açougue</strong> • Balcão de Atendimento • {store.name}
              {todayStr ? ` • Emitido em ${todayStr}` : ''}
            </div>
            <div className="islands-sign-line">Visto Encarregado / Gerência</div>
          </footer>

          {renderEditModal()}
        </>
      )}
    </div>
  );
};
