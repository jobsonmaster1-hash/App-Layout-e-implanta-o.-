import React, { useMemo, useState } from 'react';
import {
  ButcherCounterData,
  ButcherCounterItem,
  ButcherCounterLateralModule,
  ButcherCounterLateralSide,
  StoreInfo,
} from '../types';
import {
  addCounterAcrylicSection,
  addCounterAerialBay,
  addCounterLateralAcrylicSection,
  addCounterLateralModule,
  addCounterModule,
  applyCounterLateralSidePreset,
  clampAcrylicWidthCm,
  computeButcherCounterStats,
  COUNTER_ACRYLIC_WIDTH_PRESETS,
  COUNTER_HOOK_WIDTH_CM,
  duplicateCounterModule,
  getCounterLateralDoorsBySide,
  getCounterLateralSideMode,
  getCounterSectorLabel,
  getLowerAcrylicSections,
  MAX_COUNTER_ACRYLIC_ITEMS,
  MAX_COUNTER_ACRYLIC_SECTIONS,
  MAX_COUNTER_AERIAL_BAYS,
  MAX_COUNTER_COLS,
  MAX_COUNTER_LATERAL_MODULES,
  MAX_COUNTER_LIST_ITEMS,
  MAX_COUNTER_MODULES,
  MAX_COUNTER_ROWS,
  MAX_COUNTER_SCALES,
  MIN_COUNTER_COLS,
  MIN_COUNTER_MODULES,
  MIN_COUNTER_ROWS,
  MIN_COUNTER_SCALES,
  moveCounterLateralModule,
  moveCounterModule,
  moveOrSwapCounterTray,
  normalizeLateralSide,
  removeCounterAcrylicSection,
  removeCounterAerialBay,
  removeCounterLateralAcrylicSection,
  removeCounterLateralModule,
  removeCounterModule,
  trayCellKey,
  updateCounterAcrylicSection,
  updateCounterAerialBayTitle,
  updateCounterCorner,
  updateCounterLateralAcrylicSection,
  updateCounterLateralModule,
  updateCounterLowerAcrylic,
  updateCounterMeta,
  updateCounterModule,
} from '../utils/butcherCounter';
import { isIslandCodePending } from '../utils/islandLabels';
import { getSectorContrastText } from '../utils/sectorColors';
import type { MirrorSlotJumpTarget } from './ButcherCounterMirror';

interface ButcherCounterFrontElevationProps {
  store: StoreInfo;
  counter: ButcherCounterData;
  /** Compact mode when embedded inside the Espelho or Live Preview */
  compact?: boolean;
  /** Show inline structural editing controls (rename, +/- col/row, +/- scales, add bay/module) */
  editable?: boolean;
  showStructure?: boolean;
  onToggleStructure?: () => void;
  onEditSlot?: (target: MirrorSlotJumpTarget) => void;
  onChangeCounter?: (next: ButcherCounterData, undoLabel?: string) => void;
  onOpenMirror?: () => void;
  onOpenLabels?: () => void;
  onPrint?: () => void;
  onExportPdf?: () => void;
  pdfGenerating?: boolean;
  onNotify?: (msg: string) => void;
}

interface DragRef {
  moduleId: string;
  row: number;
  col: number;
}

function classifyVisualKind(item: ButcherCounterItem): 'beef' | 'poultry' | 'pork' | 'sausage' | 'offal' {
  const n = `${item.name} ${item.notes || ''}`.toLowerCase();
  if (/lingui|toscana|calabresa|paio|chouri|embut|salsicha/.test(n)) return 'sausage';
  if (/frango|ave|coxa|sobrecoxa|asa|drumet|peito de frango|passarinho|galinha|chester|peru|sadia|perdig/.test(n)) return 'poultry';
  if (/mi[uú]do|f[ií]gado|cora[cç][aã]o|rim|bucho|dobrad|l[ií]ngua|rabo|mocot|tripa|moela/.test(n)) return 'offal';
  if (/su[ií]n|porco|pernil|paleta su|lombo|bisteca|costelinha|bacon|toucinho|joelho|orelha|p[eé] su/.test(n)) return 'pork';
  const sector = getCounterSectorLabel(item.color).toLowerCase();
  if (sector.includes('ave') || sector.includes('frango')) return 'poultry';
  if (sector.includes('su')) return 'pork';
  if (sector.includes('mi')) return 'offal';
  if (sector.includes('embut') || sector.includes('ling')) return 'sausage';
  return 'beef';
}

function clampColorHex(hex: string): string {
  return /^#[0-9a-fA-F]{6}$/.test(hex) ? hex : '#991b1b';
}

function tintHex(hex: string, factor: number): string {
  const safe = clampColorHex(hex).slice(1);
  const r = Math.min(255, Math.max(0, Math.round(parseInt(safe.slice(0, 2), 16) * factor)));
  const g = Math.min(255, Math.max(0, Math.round(parseInt(safe.slice(2, 4), 16) * factor)));
  const b = Math.min(255, Math.max(0, Math.round(parseInt(safe.slice(4, 6), 16) * factor)));
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

/** Realistic meat silhouette inside a stainless tray */
const TrayMeatGraphic: React.FC<{ item: ButcherCounterItem }> = ({ item }) => {
  const kind = classifyVisualKind(item);
  const base = clampColorHex(item.color);
  const deep = tintHex(base, 0.72);
  const light = tintHex(base, 1.28);

  if (kind === 'sausage') {
    return (
      <svg viewBox="0 0 80 34" className="cfe-meat-svg" aria-hidden="true">
        <ellipse cx="22" cy="19" rx="16" ry="8" fill={deep} transform="rotate(-12 22 19)" />
        <ellipse cx="22" cy="17" rx="15" ry="6.5" fill={base} transform="rotate(-12 22 17)" />
        <ellipse cx="44" cy="18" rx="16" ry="8" fill={deep} transform="rotate(8 44 18)" />
        <ellipse cx="44" cy="16" rx="15" ry="6.5" fill={base} transform="rotate(8 44 16)" />
        <ellipse cx="60" cy="20" rx="14" ry="7" fill={deep} transform="rotate(-8 60 20)" />
        <ellipse cx="60" cy="18" rx="13" ry="5.5" fill={base} transform="rotate(-8 60 18)" />
        <path d="M12 16 Q22 11 32 14 M35 14 Q45 11 54 15 M52 17 Q60 13 69 16" stroke="#fde68a" strokeOpacity="0.65" strokeWidth="1.4" fill="none" strokeLinecap="round" />
      </svg>
    );
  }

  if (kind === 'poultry') {
    return (
      <svg viewBox="0 0 80 34" className="cfe-meat-svg" aria-hidden="true">
        <path d="M10 21 C10 11 26 8 36 14 C40 17 39 23 33 26 C24 29 10 27 10 21 Z" fill="#f3d5a5" stroke="#c89554" strokeWidth="0.9" />
        <path d="M36 18 L45 19" stroke="#f8fafc" strokeWidth="2.8" strokeLinecap="round" />
        <path d="M34 15 C38 8 56 8 64 14 C70 18 68 25 58 27 C46 29 33 23 34 15 Z" fill="#f7e2be" stroke="#c89554" strokeWidth="0.9" />
        <ellipse cx="22" cy="16" rx="6" ry="2.2" fill="#fff7ed" fillOpacity="0.55" />
        <ellipse cx="52" cy="16" rx="8" ry="2.8" fill="#fff7ed" fillOpacity="0.5" />
      </svg>
    );
  }

  if (kind === 'pork') {
    return (
      <svg viewBox="0 0 80 34" className="cfe-meat-svg" aria-hidden="true">
        <path d="M9 22 C9 12 22 7 38 9 C54 10 70 14 71 21 C71 28 52 30 34 29 C19 29 9 27 9 22 Z" fill="#f4b6b6" stroke="#c27878" strokeWidth="0.9" />
        <path d="M14 21 C15 13 28 11 40 12 C52 13 64 16 65 20 C65 25 49 26 35 26 C22 26 14 24 14 21 Z" fill="#dc7d82" />
        <path d="M14 14 Q36 9 65 15" stroke="#fff1f2" strokeWidth="2.2" fill="none" strokeOpacity="0.85" />
        <path d="M22 21 Q38 18 56 21" stroke="#fecdd3" strokeWidth="1.2" fill="none" strokeOpacity="0.7" />
      </svg>
    );
  }

  if (kind === 'offal') {
    return (
      <svg viewBox="0 0 80 34" className="cfe-meat-svg" aria-hidden="true">
        <path d="M14 22 C12 13 24 8 36 12 C42 9 54 10 62 15 C69 19 66 27 54 27 C44 28 37 25 32 26 C21 28 15 26 14 22 Z" fill={deep} />
        <path d="M18 19 C17 13 27 11 36 14 C44 12 56 14 60 19 C57 24 44 24 35 22 C26 24 19 22 18 19 Z" fill={base} />
        <path d="M24 15 Q34 12 42 15" stroke="#fca5a5" strokeOpacity="0.45" strokeWidth="1.8" fill="none" strokeLinecap="round" />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 80 34" className="cfe-meat-svg" aria-hidden="true">
      <path d="M8 22 C8 13 18 8 32 8 C46 8 60 10 69 15 C74 18 73 25 65 27 C52 30 28 30 15 28 C10 27 8 25 8 22 Z" fill={deep} />
      <path d="M12 20 C12 14 21 10 34 10 C47 10 59 12 66 16 C69 19 68 23 62 25 C50 27 28 27 18 25 C14 24 12 22 12 20 Z" fill={base} />
      <path d="M16 14 C28 10 48 11 62 16" stroke="#fee2e2" strokeWidth="2.1" fill="none" strokeOpacity="0.82" strokeLinecap="round" />
      <path d="M20 20 Q32 16 42 19 T60 20" stroke={light} strokeWidth="1.3" fill="none" strokeOpacity="0.7" />
      <path d="M26 23 Q39 20 52 23" stroke="#fecaca" strokeWidth="1.1" fill="none" strokeOpacity="0.55" />
    </svg>
  );
};

/** Realistic hanging cut on a stainless steel S-hook */
const HangingHookCut: React.FC<{ item: ButcherCounterItem; index: number }> = ({ item, index }) => {
  const kind = classifyVisualKind(item);
  const base = clampColorHex(item.color);
  const deep = tintHex(base, 0.72);
  const isPoultryOrLight = kind === 'poultry';
  const fillBody = isPoultryOrLight ? '#f4d3a1' : kind === 'pork' ? '#e58c90' : base;
  const fillDeep = isPoultryOrLight ? '#c99352' : kind === 'pork' ? '#b85c62' : deep;
  const marbling = isPoultryOrLight ? '#fff7ed' : '#fee2e2';

  return (
    <svg viewBox="0 0 38 66" className="cfe-hook-svg" aria-hidden="true">
      {/* Stainless S-hook */}
      <path
        d="M19 1 C14 1 14 8 19 9 C24 10 22 16 19 18 L19 23"
        fill="none"
        stroke="#e2e8f0"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <circle cx="19" cy="23" r="1.7" fill="#cbd5e1" />
      {/* Hanging cut silhouette */}
      {kind === 'sausage' ? (
        <g>
          <path d="M19 22 C13 24 11 36 14 52 C15 58 20 60 23 55 C27 46 25 27 19 22 Z" fill={fillDeep} />
          <path d="M19 24 C15 26 13 36 15 49 C16 54 20 55 22 51 C24 44 23 28 19 24 Z" fill={fillBody} />
          <path d="M16 32 L22 33 M15 41 L23 42 M16 50 L22 50" stroke="#78350f" strokeWidth="1" strokeOpacity="0.45" />
        </g>
      ) : (
        <g>
          <path
            d={
              index % 2 === 0
                ? 'M18 22 C12 24 9 35 10 47 C11 56 15 62 21 61 C28 60 30 49 28 38 C26 28 23 23 18 22 Z'
                : 'M19 22 C13 24 10 32 10 44 C10 55 13 62 19 61 C25 60 29 51 27 40 C26 31 24 24 19 22 Z'
            }
            fill={fillDeep}
          />
          <path
            d="M18 25 C14 27 12 36 13 46 C14 54 17 58 21 57 C25 56 26 47 25 38 C23 30 21 26 18 25 Z"
            fill={fillBody}
          />
          <path
            d="M15 31 C19 30 22 35 22 44 C22 50 19 54 16 54"
            fill="none"
            stroke={marbling}
            strokeWidth="1.6"
            strokeOpacity="0.72"
            strokeLinecap="round"
          />
        </g>
      )}
    </svg>
  );
};

/** Canopy Neon LED animal silhouettes matching the executive blueprint */
const CanopyNeonStrip: React.FC = () => (
  <svg viewBox="0 0 980 62" preserveAspectRatio="xMidYMid meet" className="cfe-neon-svg" aria-hidden="true">
    {[0, 245, 490, 735].map((dx) => (
      <g key={dx} transform={`translate(${dx}, 2)`}>
        {/* Boi */}
        <path
          d="M14 44 C14 29 22 20 36 19 L74 19 C85 19 95 17 104 14 L112 8 L116 14 L123 11 L121 22 C125 27 125 34 119 38 L111 40 L108 55 L100 55 L100 42 L88 42 L86 55 L78 55 L78 42 L43 42 L41 55 L33 55 L33 42 L22 42 L22 55 L14 55 Z"
          fill="none"
          stroke="#e0f2fe"
          strokeWidth="2.1"
          strokeLinejoin="round"
          className="cfe-neon-path"
        />
        {/* Porco */}
        <path
          d="M138 43 C138 32 146 25 159 25 L176 25 C185 25 192 29 196 34 L203 36 L203 43 L195 45 L195 55 L186 55 L186 46 L157 46 L155 55 L147 55 L147 46 Z"
          fill="none"
          stroke="#e0f2fe"
          strokeWidth="2"
          strokeLinejoin="round"
          className="cfe-neon-path"
        />
        {/* Frango */}
        <path
          d="M214 52 C214 40 218 30 225 24 L227 17 L231 24 C236 30 234 38 232 45 L230 55 L216 55 Z"
          fill="none"
          stroke="#e0f2fe"
          strokeWidth="1.9"
          strokeLinejoin="round"
          className="cfe-neon-path"
        />
      </g>
    ))}
  </svg>
);

export const ButcherCounterFrontElevation: React.FC<ButcherCounterFrontElevationProps> = ({
  store,
  counter,
  compact = false,
  editable = false,
  showStructure = false,
  onToggleStructure,
  onEditSlot,
  onChangeCounter,
  onOpenMirror,
  onOpenLabels,
  onPrint,
  onExportPdf,
  pdfGenerating = false,
  onNotify,
}) => {
  const [showDimensions, setShowDimensions] = useState<boolean>(!compact);
  const [showGlassFx, setShowGlassFx] = useState<boolean>(true);
  const [dragRef, setDragRef] = useState<DragRef | null>(null);
  const [dragOverKey, setDragOverKey] = useState<string | null>(null);

  const stats = useMemo(() => computeButcherCounterStats(counter), [counter]);
  const lowerAcrylicEnabled = counter.lowerAcrylic ? counter.lowerAcrylic.enabled : true;
  const acrylicSections = useMemo(() => getLowerAcrylicSections(counter), [counter]);
  const sideModules = counter.corner.sideModules || [];
  const lateralDoors = useMemo(() => getCounterLateralDoorsBySide(counter), [counter]);
  const lateralSideMode = useMemo(() => getCounterLateralSideMode(counter), [counter]);
  const primaryCornerSide = normalizeLateralSide(counter.corner.side, 'right');
  const canMutate = editable && Boolean(onChangeCounter);
  const canSwapTrays = Boolean(onChangeCounter);
  const zeroGaps = stats.emptyTraySlots === 0;
  const totalWidthMeters = useMemo(
    () =>
      (counter.modules.length * 3 + (counter.corner.enabled ? 1.5 * (1 + sideModules.length) : 0))
        .toFixed(2)
        .replace('.', ','),
    [counter.modules.length, counter.corner.enabled, sideModules.length]
  );

  const handleDropTray = (targetModId: string, targetRow: number, targetCol: number) => {
    if (!dragRef || !onChangeCounter) return;
    const same =
      dragRef.moduleId === targetModId && dragRef.row === targetRow && dragRef.col === targetCol;
    setDragRef(null);
    setDragOverKey(null);
    if (same) return;
    const next = moveOrSwapCounterTray(
      counter,
      dragRef.moduleId,
      dragRef.row,
      dragRef.col,
      targetModId,
      targetRow,
      targetCol
    );
    onChangeCounter(next, 'Mover/trocar bandeja na frente montada');
    onNotify?.('🔄 Bandeja reposicionada na frente montada!');
  };

  const triggerSlotEdit = (target: MirrorSlotJumpTarget) => {
    if (onEditSlot) onEditSlot(target);
  };

  const renderPrimaryCornerWing = (side: ButcherCounterLateralSide) => (
    <aside
      key="cfe-door-primary"
      className={`cfe-corner-wing is-side-${side}`}
      aria-label={`Porta 1 — Módulo lateral (${side === 'left' ? 'Esquerdo' : 'Direito'})`}
      data-testid="cfe-corner-primary"
    >
      {/* Upper Angled Canopy Cap + PORTA 1 + SENHA LED + Actions */}
      <div className="cfe-corner-cap">
        <div className="cfe-door-cap-left">
          <span className="cfe-door-pill is-primary">PORTA 1</span>
          {counter.corner.hasTicketPanel ? (
            <div className="cfe-senha-box">
              <span className="cfe-senha-lbl">SENHA</span>
              <strong className="cfe-senha-num">218</strong>
            </div>
          ) : (
            <div className="cfe-senha-box is-off">
              <span className="cfe-senha-lbl">45°</span>
            </div>
          )}
        </div>
        {canMutate && onChangeCounter && (
          <div className="cfe-corner-cap-actions no-print">
            <button
              type="button"
              className="cfe-corner-cap-btn"
              title={`Mover Porta 1 para o lado ${primaryCornerSide === 'left' ? 'direito' : 'esquerdo'}`}
              onClick={() => {
                const nextSide: ButcherCounterLateralSide = primaryCornerSide === 'left' ? 'right' : 'left';
                onChangeCounter(
                  updateCounterCorner(counter, { side: nextSide }),
                  `Mover Porta 1 para o lado ${nextSide === 'left' ? 'esquerdo' : 'direito'}`
                );
                onNotify?.(`↔ Porta 1 movida para o lado ${nextSide === 'left' ? 'esquerdo' : 'direito'}.`);
              }}
            >
              {primaryCornerSide === 'left' ? '▶ Dir.' : '◀ Esq.'}
            </button>
            <button
              type="button"
              className="cfe-corner-cap-btn"
              title="Ligar/desligar painel digital de senha"
              onClick={() =>
                onChangeCounter(
                  updateCounterCorner(counter, { hasTicketPanel: !counter.corner.hasTicketPanel }),
                  'Alternar painel de senha 45°'
                )
              }
            >
              {counter.corner.hasTicketPanel ? 'Ocultar' : 'Senha'}
            </button>
            {sideModules.length < MAX_COUNTER_LATERAL_MODULES && (
              <button
                type="button"
                className="cfe-corner-cap-btn is-add-lat"
                data-testid="cfe-add-lateral-btn"
                title="Adicionar nova porta lateral"
                onClick={() => {
                  const targetSide: ButcherCounterLateralSide = primaryCornerSide === 'right' ? 'left' : 'right';
                  onChangeCounter(
                    addCounterLateralModule(counter, 'suinos', targetSide),
                    'Adicionar porta lateral'
                  );
                  onNotify?.(
                    `➕ Nova Porta ${sideModules.length + 2} adicionada ao lado ${targetSide === 'left' ? 'esquerdo' : 'direito'}!`
                  );
                }}
              >
                + Porta
              </button>
            )}
            <button
              type="button"
              className="cfe-hdr-del"
              title="Remover módulo lateral"
              onClick={() =>
                onChangeCounter(
                  updateCounterCorner(counter, { enabled: false }),
                  'Remover módulo lateral'
                )
              }
            >
              ×
            </button>
          </div>
        )}
      </div>

      {/* Header Label */}
      <div className="cfe-corner-title-bar">
        {canMutate && onChangeCounter ? (
          <input
            type="text"
            className="cfe-corner-title-input"
            value={counter.corner.title}
            aria-label="Título da Porta 1"
            onChange={(e) =>
              onChangeCounter(
                updateCounterCorner(counter, { title: e.target.value }),
                'Renomear Porta 1'
              )
            }
          />
        ) : (
          <strong>{counter.corner.title}</strong>
        )}
        <span className="cfe-scale-pill">{COUNTER_HOOK_WIDTH_CM} cm</span>
      </div>

      {/* Upper Narrow 12 cm Hanging Chamber */}
      <div className="cfe-corner-hooks-chamber">
        <div className="cfe-stainless-rail" aria-hidden="true" />
        <div className="cfe-corner-hooks-grid">
          {counter.corner.hooks.map((it, idx) => {
            const pending = isIslandCodePending(it.code);
            return (
              <button
                key={it.id}
                type="button"
                className={`cfe-corner-hook-btn ${pending ? 'is-pending' : ''}`}
                title={`${it.name} · PLU ${it.code} (${COUNTER_HOOK_WIDTH_CM} cm)`}
                onClick={() =>
                  triggerSlotEdit({
                    zone: 'corner_hook',
                    titleLabel: `${counter.corner.title} · Gancho G${idx + 1}`,
                    existing: it,
                    defaultColor: '#991b1b',
                  })
                }
              >
                <HangingHookCut item={it} index={idx} />
                <span className="cfe-corner-hook-lbl">{it.name}</span>
              </button>
            );
          })}
          {onEditSlot && counter.corner.hooks.length < MAX_COUNTER_LIST_ITEMS && (
            <button
              type="button"
              className="cfe-add-hook no-print"
              title="Adicionar gancho (12 cm)"
              onClick={() =>
                triggerSlotEdit({
                  zone: 'corner_hook',
                  titleLabel: `${counter.corner.title} · Novo Gancho`,
                  defaultColor: '#991b1b',
                })
              }
            >
              +
            </button>
          )}
        </div>
        {showGlassFx && <div className="cfe-glass-sheen" aria-hidden="true" />}
      </div>

      {/* Base Cortes Bovinos (Preserved) */}
      <div className="cfe-corner-base-row" data-testid="cfe-corner-base-row">
        <span className="cfe-corner-base-tag">BASE · BOVINOS</span>
        <div className="cfe-corner-base-items">
          {(counter.corner.baseItems || []).map((it, idx) => {
            const pending = isIslandCodePending(it.code);
            return (
              <button
                key={it.id}
                type="button"
                className={`cfe-medallion-chip ${pending ? 'is-pending' : ''}`}
                style={{ borderBottomColor: it.color }}
                onClick={() =>
                  triggerSlotEdit({
                    zone: 'corner_base',
                    titleLabel: `${counter.corner.title} · Base Bovinos B${idx + 1}`,
                    existing: it,
                    defaultColor: it.color,
                  })
                }
              >
                <span className="cfe-medallion-dot" style={{ backgroundColor: it.color }} />
                <span className="cfe-medallion-name">{it.name}</span>
                <small>{pending ? 'PEND.' : it.code}</small>
              </button>
            );
          })}
          {onEditSlot && (counter.corner.baseItems || []).length < MAX_COUNTER_LIST_ITEMS && (
            <button
              type="button"
              className="cfe-add-mini no-print"
              data-testid="cfe-add-corner-base-btn"
              title="Adicionar corte bovino na base"
              onClick={() =>
                triggerSlotEdit({
                  zone: 'corner_base',
                  titleLabel: `${counter.corner.title} · Novo Corte Bovino na Base`,
                  defaultColor: '#991b1b',
                })
              }
            >
              + Base
            </button>
          )}
        </div>
      </div>

      {/* Brushed Stainless Mid Rail */}
      <div className="cfe-corner-midrail">
        <span className="cfe-inox-handle" aria-hidden="true" />
        <span className="cfe-midrail-tag">PORTA 1 · INOX</span>
        <span className="cfe-inox-handle" aria-hidden="true" />
      </div>

      {/* Lower Narrow 15-20 cm Acrylics — Vertical Parameter Layout */}
      {lowerAcrylicEnabled && (
        <div className="cfe-corner-acrylics-wrap" data-testid="cfe-corner-acrylics">
          <div className="cfe-corner-acrylics-hdr">
            <span>🧊 ACRÍLICOS 15–20 CM (VERTICAL)</span>
            {canMutate && onChangeCounter && acrylicSections.length < MAX_COUNTER_ACRYLIC_SECTIONS && (
              <button
                type="button"
                className="cfe-add-mini no-print"
                data-testid="cfe-add-acrylic-section-btn"
                onClick={() => {
                  onChangeCounter(
                    addCounterAcrylicSection(counter, 'Novo Acrílico', '#991b1b'),
                    'Adicionar módulo de acrílico'
                  );
                  onNotify?.('➕ Novo bloco de acrílico estreito (18 cm) adicionado!');
                }}
              >
                + Acrílico
              </button>
            )}
          </div>
          <div className="cfe-corner-acrylic-cols is-narrow-vertical">
            {acrylicSections.map((sec, sIdx) => {
              const wCm = clampAcrylicWidthCm(sec.widthCm);
              return (
                <div
                  key={sec.id}
                  className="cfe-acrylic-zone is-corner-col is-narrow-vertical"
                  style={{
                    borderTopColor: sec.color,
                    ['--acrylic-cm' as string]: wCm,
                  }}
                  data-testid={`cfe-acrylic-section-${sIdx}`}
                >
                  <div className="cfe-acrylic-hdr">
                    <span
                      className="cfe-mod-sector-dot"
                      style={{ backgroundColor: sec.color }}
                    />
                    {canMutate && onChangeCounter ? (
                      <input
                        type="text"
                        className="cfe-acrylic-title-input"
                        value={sec.title}
                        aria-label={`Título do acrílico ${sIdx + 1}`}
                        onChange={(e) =>
                          onChangeCounter(
                            updateCounterAcrylicSection(counter, sec.id, { title: e.target.value }),
                            'Renomear bloco de acrílico'
                          )
                        }
                      />
                    ) : (
                      <strong>{sec.title}</strong>
                    )}
                    {canMutate && onChangeCounter ? (
                      <select
                        className="cfe-acrylic-cm-select no-print"
                        aria-label={`Largura do acrílico ${sec.title}`}
                        value={wCm}
                        onChange={(e) =>
                          onChangeCounter(
                            updateCounterAcrylicSection(counter, sec.id, {
                              widthCm: Number(e.target.value),
                            }),
                            `Alterar largura do acrílico ${sec.title}`
                          )
                        }
                      >
                        {COUNTER_ACRYLIC_WIDTH_PRESETS.map((cm) => (
                          <option key={cm} value={cm}>
                            {cm}cm
                          </option>
                        ))}
                      </select>
                    ) : (
                      <span className="cfe-acrylic-cm-badge">{wCm}cm</span>
                    )}
                    <span className="cfe-acrylic-cm-badge counter-print-only">{wCm}cm</span>
                    {canMutate && onChangeCounter && (
                      <button
                        type="button"
                        className="cfe-hdr-del no-print"
                        title={`Remover bloco ${sec.title}`}
                        onClick={() =>
                          onChangeCounter(
                            removeCounterAcrylicSection(counter, sec.id),
                            `Remover bloco ${sec.title}`
                          )
                        }
                      >
                        ×
                      </button>
                    )}
                  </div>
                  <div className="cfe-acrylic-tubs is-vertical-param">
                    {sec.items.map((it, idx) => {
                      const pending = isIslandCodePending(it.code);
                      return (
                        <button
                          key={it.id}
                          type="button"
                          className={`cfe-acrylic-tub is-vertical-param ${pending ? 'is-pending' : ''}`}
                          style={{ borderLeftColor: it.color }}
                          title={`${it.name} · PLU ${it.code} (${wCm} cm)`}
                          onClick={() =>
                            triggerSlotEdit({
                              zone: 'acrylic_section',
                              bayId: sec.id,
                              titleLabel: `${sec.title} (${wCm} cm) · Corte ${idx + 1}`,
                              existing: it,
                              defaultColor: sec.color,
                            })
                          }
                        >
                          <div
                            className="cfe-tub-tag"
                            style={{ backgroundColor: it.color, color: getSectorContrastText(it.color) }}
                          >
                            {pending ? 'PEND.' : it.code}
                          </div>
                          <span className="cfe-tub-name">{it.name}</span>
                        </button>
                      );
                    })}
                    {onEditSlot && sec.items.length < MAX_COUNTER_ACRYLIC_ITEMS && (
                      <button
                        type="button"
                        className="cfe-add-tub no-print"
                        onClick={() =>
                          triggerSlotEdit({
                            zone: 'acrylic_section',
                            bayId: sec.id,
                            titleLabel: `${sec.title} (${wCm} cm) · Novo Corte`,
                            defaultColor: sec.color,
                          })
                        }
                      >
                        + Corte
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </aside>
  );

  const renderExtraLateralWing = (
    sm: ButcherCounterLateralModule,
    smIdx: number,
    side: ButcherCounterLateralSide
  ) => {
    const doorNumber = smIdx + 2;
    const doorSide = normalizeLateralSide(sm.side, side);
    return (
      <aside
        key={sm.id}
        className={`cfe-corner-wing is-side-module is-side-${doorSide}`}
        aria-label={`Porta ${doorNumber} — ${sm.title}`}
        data-testid={`cfe-lateral-module-${smIdx}`}
      >
        <div className="cfe-corner-cap is-side-cap" style={{ borderBottomColor: sm.color }}>
          <div
            className="cfe-side-cap-badge"
            style={{ backgroundColor: sm.color, color: getSectorContrastText(sm.color) }}
          >
            <span>PORTA {doorNumber}</span>
          </div>
          {canMutate && onChangeCounter && (
            <div className="cfe-corner-cap-actions no-print">
              <button
                type="button"
                className="cfe-corner-cap-btn"
                title={`Mover Porta ${doorNumber} para o lado ${doorSide === 'left' ? 'direito' : 'esquerdo'}`}
                onClick={() => {
                  const nextSide: ButcherCounterLateralSide = doorSide === 'left' ? 'right' : 'left';
                  onChangeCounter(
                    updateCounterLateralModule(counter, sm.id, { side: nextSide }),
                    `Mover Porta ${doorNumber} para o lado ${nextSide === 'left' ? 'esquerdo' : 'direito'}`
                  );
                  onNotify?.(
                    `↔ Porta ${doorNumber} movida para o lado ${nextSide === 'left' ? 'esquerdo' : 'direito'}.`
                  );
                }}
              >
                {doorSide === 'left' ? '▶ Dir.' : '◀ Esq.'}
              </button>
              <button
                type="button"
                className="cfe-corner-cap-btn"
                disabled={smIdx === 0}
                title="Mover ordem para trás"
                onClick={() =>
                  onChangeCounter(
                    moveCounterLateralModule(counter, sm.id, -1),
                    'Mover porta lateral'
                  )
                }
              >
                ◄
              </button>
              <button
                type="button"
                className="cfe-corner-cap-btn"
                disabled={smIdx >= sideModules.length - 1}
                title="Mover ordem para frente"
                onClick={() =>
                  onChangeCounter(
                    moveCounterLateralModule(counter, sm.id, 1),
                    'Mover porta lateral'
                  )
                }
              >
                ►
              </button>
              <button
                type="button"
                className="cfe-hdr-del"
                title={`Remover ${sm.title}`}
                onClick={() => {
                  onChangeCounter(
                    removeCounterLateralModule(counter, sm.id),
                    `Remover ${sm.title}`
                  );
                  onNotify?.(`🗑️ ${sm.title} removida.`);
                }}
              >
                ×
              </button>
            </div>
          )}
        </div>

        <div className="cfe-corner-title-bar">
          {canMutate && onChangeCounter ? (
            <input
              type="text"
              className="cfe-corner-title-input"
              value={sm.title}
              aria-label={`Título da Porta ${doorNumber}`}
              onChange={(e) =>
                onChangeCounter(
                  updateCounterLateralModule(counter, sm.id, { title: e.target.value }),
                  `Renomear Porta ${doorNumber}`
                )
              }
            />
          ) : (
            <strong>{sm.title}</strong>
          )}
          <span className="cfe-scale-pill">{COUNTER_HOOK_WIDTH_CM} cm</span>
        </div>

        {/* Upper Narrow 12 cm Hanging Chamber */}
        <div className="cfe-corner-hooks-chamber">
          <div className="cfe-stainless-rail" aria-hidden="true" />
          <div className="cfe-corner-hooks-grid">
            {sm.hooks.map((it, idx) => {
              const pending = isIslandCodePending(it.code);
              return (
                <button
                  key={it.id}
                  type="button"
                  className={`cfe-corner-hook-btn ${pending ? 'is-pending' : ''}`}
                  title={`${it.name} · PLU ${it.code} (${COUNTER_HOOK_WIDTH_CM} cm)`}
                  onClick={() =>
                    triggerSlotEdit({
                      zone: 'lateral_hook',
                      bayId: sm.id,
                      titleLabel: `${sm.title} · Gancho G${idx + 1}`,
                      existing: it,
                      defaultColor: sm.color,
                    })
                  }
                >
                  <HangingHookCut item={it} index={idx} />
                  <span className="cfe-corner-hook-lbl">{it.name}</span>
                </button>
              );
            })}
            {onEditSlot && sm.hooks.length < MAX_COUNTER_LIST_ITEMS && (
              <button
                type="button"
                className="cfe-add-hook no-print"
                title={`Adicionar gancho em ${sm.title}`}
                onClick={() =>
                  triggerSlotEdit({
                    zone: 'lateral_hook',
                    bayId: sm.id,
                    titleLabel: `${sm.title} · Novo Gancho`,
                    defaultColor: sm.color,
                  })
                }
              >
                +
              </button>
            )}
          </div>
          {showGlassFx && <div className="cfe-glass-sheen" aria-hidden="true" />}
        </div>

        {/* Base Items Row */}
        <div className="cfe-corner-base-row">
          <span className="cfe-corner-base-tag">BASE · CORTES</span>
          <div className="cfe-corner-base-items">
            {sm.baseItems.map((it, idx) => {
              const pending = isIslandCodePending(it.code);
              return (
                <button
                  key={it.id}
                  type="button"
                  className={`cfe-medallion-chip ${pending ? 'is-pending' : ''}`}
                  style={{ borderBottomColor: it.color }}
                  onClick={() =>
                    triggerSlotEdit({
                      zone: 'lateral_base',
                      bayId: sm.id,
                      titleLabel: `${sm.title} · Base B${idx + 1}`,
                      existing: it,
                      defaultColor: it.color,
                    })
                  }
                >
                  <span className="cfe-medallion-dot" style={{ backgroundColor: it.color }} />
                  <span className="cfe-medallion-name">{it.name}</span>
                  <small>{pending ? 'PEND.' : it.code}</small>
                </button>
              );
            })}
            {onEditSlot && sm.baseItems.length < MAX_COUNTER_LIST_ITEMS && (
              <button
                type="button"
                className="cfe-add-mini no-print"
                onClick={() =>
                  triggerSlotEdit({
                    zone: 'lateral_base',
                    bayId: sm.id,
                    titleLabel: `${sm.title} · Novo Item na Base`,
                    defaultColor: sm.color,
                  })
                }
              >
                + Base
              </button>
            )}
          </div>
        </div>

        {/* Mid Rail */}
        <div className="cfe-corner-midrail">
          <span className="cfe-inox-handle" aria-hidden="true" />
          <span className="cfe-midrail-tag">{sm.subtitle || `PORTA ${doorNumber} · INOX`}</span>
          <span className="cfe-inox-handle" aria-hidden="true" />
        </div>

        {/* Lower Narrow 15-20 cm Acrylics — Vertical Parameter Layout */}
        <div className="cfe-corner-acrylics-wrap">
          <div className="cfe-corner-acrylics-hdr">
            <span>🧊 ACRÍLICOS 15–20 CM ({sm.acrylicSections.length})</span>
            {canMutate && onChangeCounter && sm.acrylicSections.length < MAX_COUNTER_ACRYLIC_SECTIONS && (
              <button
                type="button"
                className="cfe-add-mini no-print"
                onClick={() =>
                  onChangeCounter(
                    addCounterLateralAcrylicSection(counter, sm.id, 'Novo Acrílico', sm.color),
                    'Adicionar acrílico na porta lateral'
                  )
                }
              >
                + Acrílico
              </button>
            )}
          </div>
          <div className="cfe-corner-acrylic-cols is-narrow-vertical">
            {sm.acrylicSections.map((sec, sIdx) => {
              const wCm = clampAcrylicWidthCm(sec.widthCm);
              return (
                <div
                  key={sec.id}
                  className="cfe-acrylic-zone is-corner-col is-narrow-vertical"
                  style={{
                    borderTopColor: sec.color,
                    ['--acrylic-cm' as string]: wCm,
                  }}
                >
                  <div className="cfe-acrylic-hdr">
                    <span className="cfe-mod-sector-dot" style={{ backgroundColor: sec.color }} />
                    {canMutate && onChangeCounter ? (
                      <input
                        type="text"
                        className="cfe-acrylic-title-input"
                        value={sec.title}
                        aria-label={`Título do acrílico ${sIdx + 1} de ${sm.title}`}
                        onChange={(e) =>
                          onChangeCounter(
                            updateCounterLateralAcrylicSection(counter, sm.id, sec.id, {
                              title: e.target.value,
                            }),
                            'Renomear acrílico lateral'
                          )
                        }
                      />
                    ) : (
                      <strong>{sec.title}</strong>
                    )}
                    {canMutate && onChangeCounter ? (
                      <select
                        className="cfe-acrylic-cm-select no-print"
                        aria-label={`Largura do acrílico ${sec.title}`}
                        value={wCm}
                        onChange={(e) =>
                          onChangeCounter(
                            updateCounterLateralAcrylicSection(counter, sm.id, sec.id, {
                              widthCm: Number(e.target.value),
                            }),
                            `Alterar largura do acrílico ${sec.title}`
                          )
                        }
                      >
                        {COUNTER_ACRYLIC_WIDTH_PRESETS.map((cm) => (
                          <option key={cm} value={cm}>
                            {cm}cm
                          </option>
                        ))}
                      </select>
                    ) : (
                      <span className="cfe-acrylic-cm-badge">{wCm}cm</span>
                    )}
                    <span className="cfe-acrylic-cm-badge counter-print-only">{wCm}cm</span>
                    {canMutate && onChangeCounter && (
                      <button
                        type="button"
                        className="cfe-hdr-del no-print"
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
                    )}
                  </div>
                  <div className="cfe-acrylic-tubs is-vertical-param">
                    {sec.items.map((it, idx) => {
                      const pending = isIslandCodePending(it.code);
                      return (
                        <button
                          key={it.id}
                          type="button"
                          className={`cfe-acrylic-tub is-vertical-param ${pending ? 'is-pending' : ''}`}
                          style={{ borderLeftColor: it.color }}
                          title={`${it.name} · PLU ${it.code} (${wCm} cm)`}
                          onClick={() =>
                            triggerSlotEdit({
                              zone: 'lateral_acrylic',
                              bayId: `${sm.id}::${sec.id}`,
                              titleLabel: `${sm.title} · ${sec.title} (${wCm} cm) · Corte ${idx + 1}`,
                              existing: it,
                              defaultColor: sec.color,
                            })
                          }
                        >
                          <div
                            className="cfe-tub-tag"
                            style={{ backgroundColor: it.color, color: getSectorContrastText(it.color) }}
                          >
                            {pending ? 'PEND.' : it.code}
                          </div>
                          <span className="cfe-tub-name">{it.name}</span>
                        </button>
                      );
                    })}
                    {onEditSlot && sec.items.length < MAX_COUNTER_ACRYLIC_ITEMS && (
                      <button
                        type="button"
                        className="cfe-add-tub no-print"
                        onClick={() =>
                          triggerSlotEdit({
                            zone: 'lateral_acrylic',
                            bayId: `${sm.id}::${sec.id}`,
                            titleLabel: `${sm.title} · ${sec.title} (${wCm} cm) · Novo Corte`,
                            defaultColor: sec.color,
                          })
                        }
                      >
                        + Corte
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </aside>
    );
  };

  return (
    <div
      className={`cfe-wrapper ${compact ? 'is-compact' : ''} ${showGlassFx ? 'has-glass-fx' : ''}`}
      data-testid={compact ? 'counter-front-embedded' : 'counter-front-elevation-view'}
    >
      {/* Top control strip (only in standalone tab mode) */}
      {!compact && (
        <div className="cfe-top-bar no-print">
          <div className="cfe-top-left">
            <div className="cfe-heading-block">
              <span className="cfe-kicker">VISTA FRONTAL MONTADA • 100% EDITÁVEL</span>
              <h2 className="cfe-heading">{store.name} — {counter.title}</h2>
            </div>
            <span className={`bvm-gap-status ${zeroGaps ? 'ok' : 'warn'}`}>
              {zeroGaps
                ? '✓ Zero Furos'
                : `⚠ ${stats.emptyTraySlots} ${stats.emptyTraySlots === 1 ? 'Furo' : 'Furos'}`}
            </span>
          </div>
          <div className="cfe-top-actions">
            {canMutate && onChangeCounter && (
              <div className="counter-side-preset-group" role="group" aria-label="Posição das portas laterais">
                <button
                  type="button"
                  className={`counter-side-quick-pill ${lateralSideMode === 'left' ? 'is-active' : ''}`}
                  data-testid="cfe-side-left-btn"
                  onClick={() => {
                    onChangeCounter(
                      applyCounterLateralSidePreset(counter, 'left'),
                      'Posicionar portas laterais à esquerda'
                    );
                    onNotify?.('◧ Portas laterais posicionadas à esquerda!');
                  }}
                >
                  ◧ Esq.
                </button>
                <button
                  type="button"
                  className={`counter-side-quick-pill ${lateralSideMode === 'right' ? 'is-active' : ''}`}
                  data-testid="cfe-side-right-btn"
                  onClick={() => {
                    onChangeCounter(
                      applyCounterLateralSidePreset(counter, 'right'),
                      'Posicionar portas laterais à direita'
                    );
                    onNotify?.('◨ Portas laterais posicionadas à direita!');
                  }}
                >
                  ◨ Dir.
                </button>
                <button
                  type="button"
                  className={`counter-side-quick-pill ${lateralSideMode === 'both' ? 'is-active' : ''}`}
                  data-testid="cfe-side-both-btn"
                  onClick={() => {
                    onChangeCounter(
                      applyCounterLateralSidePreset(counter, 'both'),
                      'Ativar portas nos 2 lados'
                    );
                    onNotify?.('◫ Portas laterais ativadas nos 2 lados!');
                  }}
                >
                  ◫ 2 Lados
                </button>
              </div>
            )}
            {onToggleStructure && (
              <button
                type="button"
                className={`btn ${showStructure ? 'btn-pa' : ''}`}
                data-testid="cfe-structure-btn"
                onClick={onToggleStructure}
              >
                ⚙️ Estrutura
              </button>
            )}
            <button
              type="button"
              className={`btn ${showDimensions ? 'btn-pa' : ''}`}
              onClick={() => setShowDimensions((v) => !v)}
            >
              📐 Cotas
            </button>
            <button
              type="button"
              className={`btn ${showGlassFx ? 'btn-gold' : ''}`}
              onClick={() => setShowGlassFx((v) => !v)}
            >
              ✨ LED &amp; Vidro
            </button>
            {onOpenMirror && (
              <button type="button" className="btn" onClick={onOpenMirror}>
                🪞 Espelho Completo
              </button>
            )}
            {onOpenLabels && (
              <button type="button" className="btn" onClick={onOpenLabels}>
                🏷️ Etiquetas ({stats.totalProducts})
              </button>
            )}
            {onPrint && (
              <button type="button" className="btn btn-green" onClick={onPrint}>
                🖨️ Imprimir
              </button>
            )}
            {onExportPdf && (
              <button
                type="button"
                className="btn btn-pa"
                onClick={onExportPdf}
                disabled={pdfGenerating}
              >
                {pdfGenerating ? '⏳ PDF...' : '📄 PDF'}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Compact inline toolbar when embedded in Espelho */}
      {compact && (
        <div className="cfe-compact-bar no-print">
          <span className="cfe-compact-hint">
            Clique em qualquer corte, bandeja, gancho ou acrílico para editar direto no balcão montado
          </span>
          <div className="cfe-compact-toggles">
            <button
              type="button"
              className={`cfe-mini-pill ${showDimensions ? 'is-on' : ''}`}
              onClick={() => setShowDimensions((v) => !v)}
            >
              Cotas
            </button>
            <button
              type="button"
              className={`cfe-mini-pill ${showGlassFx ? 'is-on' : ''}`}
              onClick={() => setShowGlassFx((v) => !v)}
            >
              LED/Vidro
            </button>
          </div>
        </div>
      )}

      <div className="mobile-swipe-hint no-print" aria-hidden="true">
        ↔ Deslize lateralmente para inspecionar toda a frente montada do balcão
      </div>

      {/* Main Blueprint Scroll Stage */}
      <div className="cfe-stage-scroll">
        <div className={`cfe-blueprint-frame ${showDimensions ? 'has-ruler' : ''}`}>
          {/* Left Vertical Dimension Ruler (matching blueprint: 1,00m / 1,60m / 1,00m) */}
          {showDimensions && (
            <div className="cfe-ruler-left" aria-hidden="true">
              <div className="cfe-dim-seg is-canopy">
                <span>1,00m</span>
              </div>
              <div className="cfe-dim-seg is-upper">
                <span>1,60m</span>
              </div>
              <div className="cfe-dim-seg is-vitrine">
                <span>1,00m</span>
              </div>
              <div className="cfe-dim-total">
                <span>{totalWidthMeters}m</span>
              </div>
            </div>
          )}

          {/* FRONTAL MOUNTED COUNTER BODY (3-column proportional level-aligned grid: Left Doors | Center Vitrine | Right Doors) */}
          <div
            className={`cfe-counter-body ${lateralDoors.left.length > 0 ? 'has-left-wing' : ''} ${
              lateralDoors.right.length > 0 ? 'has-right-wing' : ''
            }`}
          >
            {/* ==================== LEFT LATERAL DOORS (PORTA 1 / PORTA 2...) ==================== */}
            {lateralDoors.left.length > 0 && (
              <div className="cfe-lateral-wing-group is-left" data-testid="cfe-lateral-left-group">
                {lateralDoors.left.map((door) =>
                  door.kind === 'primary'
                    ? renderPrimaryCornerWing('left')
                    : renderExtraLateralWing(
                        sideModules[door.doorNumber - 2] as ButcherCounterLateralModule,
                        door.doorNumber - 2,
                        'left'
                      )
                )}
              </div>
            )}

            {/* ==================== CENTER MAIN LINEAR SECTION ==================== */}
            <div className="cfe-linear-wing">
              {/* 1. NEON SILHOUETTE CANOPY */}
              <div className="cfe-canopy">
                <div className="cfe-canopy-top-trim" />
                <CanopyNeonStrip />
                <div className="cfe-canopy-caption">
                  {canMutate && onChangeCounter ? (
                    <input
                      type="text"
                      className="cfe-canopy-input"
                      value={counter.title}
                      aria-label="Título do balcão na testeira"
                      onChange={(e) =>
                        onChangeCounter(updateCounterMeta(counter, { title: e.target.value }), 'Renomear testeira do balcão')
                      }
                    />
                  ) : (
                    <span>{counter.title}</span>
                  )}
                  <small>BOUTIQUE DE CARNES · {store.name.toUpperCase()}</small>
                </div>
                <div className="cfe-canopy-led-bar" aria-hidden="true" />
              </div>

              {/* 2. UPPER GLASS AERIAL SHOWCASE (Gancheira / Expositor Aéreo) */}
              {counter.hasAerial && (
                <div className="cfe-aerial-case">
                  <div className="cfe-glass-rail-top" />
                  <div className="cfe-aerial-bays">
                    {counter.aerialBays.map((bay, bIdx) => (
                      <div key={bay.id} className="cfe-aerial-bay">
                        {/* Bay Dark Signage Header */}
                        <div className="cfe-aerial-hdr">
                          <span className="cfe-brand-diamond" aria-hidden="true">❖</span>
                          <span className="cfe-brand-tag">BOUTIQUE DE CARNES</span>
                          {canMutate && onChangeCounter ? (
                            <input
                              type="text"
                              className="cfe-bay-title-input"
                              value={bay.title}
                              aria-label={`Título do vão aéreo ${bIdx + 1}`}
                              onChange={(e) =>
                                onChangeCounter(
                                  updateCounterAerialBayTitle(counter, bay.id, e.target.value),
                                  'Renomear vão aéreo'
                                )
                              }
                            />
                          ) : (
                            <strong className="cfe-bay-title">{bay.title}</strong>
                          )}
                          <span className="cfe-scale-pill">{COUNTER_HOOK_WIDTH_CM} cm</span>
                          {canMutate && onChangeCounter && counter.aerialBays.length > 1 && (
                            <button
                              type="button"
                              className="cfe-hdr-del no-print"
                              title="Remover vão aéreo"
                              onClick={() => {
                                onChangeCounter(removeCounterAerialBay(counter, bay.id), 'Remover vão aéreo');
                                onNotify?.('Vão aéreo removido.');
                              }}
                            >
                              ×
                            </button>
                          )}
                        </div>

                        {/* Hanging Hooks Glass Chamber */}
                        <div className="cfe-hooks-chamber">
                          <div className="cfe-stainless-rail" aria-hidden="true" />
                          <div className="cfe-hooks-row">
                            {bay.hooks.map((it, idx) => {
                              const pending = isIslandCodePending(it.code);
                              return (
                                <button
                                  key={it.id}
                                  type="button"
                                  className={`cfe-hook-item ${pending ? 'is-pending' : ''}`}
                                  title={`${it.name} · PLU ${it.code} (clique para editar)`}
                                  onClick={() =>
                                    triggerSlotEdit({
                                      zone: 'aerial_hook',
                                      bayId: bay.id,
                                      titleLabel: `${bay.title} · Gancho G${idx + 1}`,
                                      existing: it,
                                      defaultColor: it.color,
                                    })
                                  }
                                >
                                  <HangingHookCut item={it} index={idx} />
                                  <span className="cfe-hook-tag">
                                    <strong>{it.name}</strong>
                                    <small>{pending ? 'PEND.' : it.code}</small>
                                  </span>
                                </button>
                              );
                            })}
                            {onEditSlot && bay.hooks.length < MAX_COUNTER_LIST_ITEMS && (
                              <button
                                type="button"
                                className="cfe-add-hook no-print"
                                title={`Adicionar gancho em ${bay.title}`}
                                onClick={() =>
                                  triggerSlotEdit({
                                    zone: 'aerial_hook',
                                    bayId: bay.id,
                                    titleLabel: `${bay.title} · Novo Gancho`,
                                    defaultColor: '#991b1b',
                                  })
                                }
                              >
                                +
                              </button>
                            )}
                          </div>
                          {showGlassFx && <div className="cfe-glass-sheen" aria-hidden="true" />}
                        </div>

                        {/* Stainless Base Trays Row inside Aerial Showcase */}
                        <div className="cfe-aerial-base-row">
                          {bay.baseItems.map((it, idx) => {
                            const pending = isIslandCodePending(it.code);
                            return (
                              <button
                                key={it.id}
                                type="button"
                                className={`cfe-medallion-chip ${pending ? 'is-pending' : ''}`}
                                style={{ borderBottomColor: it.color }}
                                onClick={() =>
                                  triggerSlotEdit({
                                    zone: 'aerial_base',
                                    bayId: bay.id,
                                    titleLabel: `${bay.title} · Base B${idx + 1}`,
                                    existing: it,
                                    defaultColor: it.color,
                                  })
                                }
                              >
                                <span className="cfe-medallion-dot" style={{ backgroundColor: it.color }} />
                                <span className="cfe-medallion-name">{it.name}</span>
                                <small>{pending ? 'PEND.' : it.code}</small>
                              </button>
                            );
                          })}
                          {onEditSlot && bay.baseItems.length < MAX_COUNTER_LIST_ITEMS && (
                            <button
                              type="button"
                              className="cfe-add-mini no-print"
                              title={`Adicionar item na base de ${bay.title}`}
                              onClick={() =>
                                triggerSlotEdit({
                                  zone: 'aerial_base',
                                  bayId: bay.id,
                                  titleLabel: `${bay.title} · Novo Item na Base`,
                                  defaultColor: '#991b1b',
                                })
                              }
                            >
                              + Base
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                  {canMutate && onChangeCounter && counter.aerialBays.length < MAX_COUNTER_AERIAL_BAYS && (
                    <button
                      type="button"
                      className="cfe-add-bay-rail no-print"
                      title="Adicionar vão na gancheira aérea"
                      onClick={() => {
                        onChangeCounter(addCounterAerialBay(counter), 'Adicionar vão aéreo');
                        onNotify?.('Novo vão aéreo adicionado!');
                      }}
                    >
                      + Vão
                    </button>
                  )}
                </div>
              )}

              {/* 3. MIDDLE STAINLESS PASS-THROUGH SERVICE BAR (Bancada + Balanças Prix + Senha) */}
              <div className="cfe-service-deck">
                <div className="cfe-service-backsplash">
                  <div className="cfe-service-note">
                    <strong>{counter.subtitle || 'Bancada de Atendimento em Aço Inox AISI 304'}</strong>
                  </div>
                  {canMutate && onChangeCounter && (
                    <div className="cfe-scale-stepper no-print" aria-label="Quantidade de balanças Prix">
                      <span>Balanças:</span>
                      <button
                        type="button"
                        disabled={counter.scalesCount <= MIN_COUNTER_SCALES}
                        onClick={() =>
                          onChangeCounter(
                            updateCounterMeta(counter, { scalesCount: counter.scalesCount - 1 }),
                            'Remover balança Prix'
                          )
                        }
                      >
                        −
                      </button>
                      <strong>{counter.scalesCount}</strong>
                      <button
                        type="button"
                        disabled={counter.scalesCount >= MAX_COUNTER_SCALES}
                        onClick={() =>
                          onChangeCounter(
                            updateCounterMeta(counter, { scalesCount: counter.scalesCount + 1 }),
                            'Adicionar balança Prix'
                          )
                        }
                      >
                        +
                      </button>
                      <button
                        type="button"
                        className={`cfe-ticket-toggle ${counter.hasTicketDispenser ? 'is-on' : ''}`}
                        onClick={() =>
                          onChangeCounter(
                            updateCounterMeta(counter, { hasTicketDispenser: !counter.hasTicketDispenser }),
                            'Alternar dispensador de senha'
                          )
                        }
                      >
                        🎟 Senha
                      </button>
                      <button
                        type="button"
                        className={`cfe-ticket-toggle ${counter.hasAerial ? 'is-on' : ''}`}
                        onClick={() =>
                          onChangeCounter(
                            updateCounterMeta(counter, { hasAerial: !counter.hasAerial }),
                            'Alternar expositor aéreo'
                          )
                        }
                      >
                        🪝 Aéreo
                      </button>
                    </div>
                  )}
                </div>

                {/* Brushed Stainless Countertop with Prix Scales */}
                <div className="cfe-service-bench">
                  <div className="cfe-scales-row">
                    {Array.from({ length: counter.scalesCount }).map((_, idx) => (
                      <div key={idx} className="cfe-prix-unit" aria-label={`Balança Prix ${idx + 1}`}>
                        <div className="cfe-prix-head">
                          <span className="cfe-prix-brand">PRIX</span>
                          <span className="cfe-prix-lcd">0,000 kg</span>
                        </div>
                        <div className="cfe-prix-neck" />
                        <div className="cfe-prix-pan" />
                      </div>
                    ))}
                  </div>
                  {counter.hasTicketDispenser && (
                    <div className="cfe-ticket-dispenser" title="Dispensador Retire sua Senha">
                      <div className="cfe-dispenser-body">
                        <span>RETIRE</span>
                        <strong>SENHA</strong>
                      </div>
                      <div className="cfe-dispenser-slip" />
                    </div>
                  )}
                </div>
              </div>

              {/* 4. LOWER SLANTED REFRIGERATED GLASS VITRINE (Bandejas Inox + Acrílicos Brancos) */}
              <div className="cfe-vitrine-wrap">
                <div className="cfe-vitrine-modules">
                  {counter.modules.map((mod, mIdx) => (
                    <section
                      key={mod.id}
                      className="cfe-module-bay"
                      style={{ flexGrow: Math.max(2, mod.cols) }}
                      data-testid={`cfe-module-${mIdx}`}
                    >
                      {/* Dark Angled Fascia Bar */}
                      <div className="cfe-mod-fascia">
                        <div className="cfe-mod-fascia-main">
                          <span
                            className="cfe-mod-sector-dot"
                            style={{ backgroundColor: mod.color }}
                            title={getCounterSectorLabel(mod.color)}
                          />
                          {canMutate && onChangeCounter ? (
                            <input
                              type="text"
                              className="cfe-mod-title-input"
                              value={mod.title}
                              aria-label={`Nome do módulo ${mIdx + 1}`}
                              onChange={(e) =>
                                onChangeCounter(
                                  updateCounterModule(counter, mod.id, { title: e.target.value }),
                                  'Renomear módulo do balcão'
                                )
                              }
                            />
                          ) : (
                            <strong className="cfe-mod-title">{mod.title}</strong>
                          )}
                          <span className="cfe-mod-dims">
                            {mod.rows}×{mod.cols}
                          </span>
                        </div>
                        {canMutate && onChangeCounter && (
                          <div className="cfe-mod-tools no-print">
                            <button
                              type="button"
                              title="Diminuir colunas"
                              disabled={mod.cols <= MIN_COUNTER_COLS}
                              onClick={() =>
                                onChangeCounter(
                                  updateCounterModule(counter, mod.id, { cols: mod.cols - 1 }),
                                  'Remover coluna'
                                )
                              }
                            >
                              C−
                            </button>
                            <button
                              type="button"
                              title="Aumentar colunas"
                              disabled={mod.cols >= MAX_COUNTER_COLS}
                              onClick={() =>
                                onChangeCounter(
                                  updateCounterModule(counter, mod.id, { cols: mod.cols + 1 }),
                                  'Adicionar coluna'
                                )
                              }
                            >
                              C+
                            </button>
                            <button
                              type="button"
                              title="Diminuir fileiras"
                              disabled={mod.rows <= MIN_COUNTER_ROWS}
                              onClick={() =>
                                onChangeCounter(
                                  updateCounterModule(counter, mod.id, { rows: mod.rows - 1 }),
                                  'Remover fileira'
                                )
                              }
                            >
                              L−
                            </button>
                            <button
                              type="button"
                              title="Aumentar fileiras"
                              disabled={mod.rows >= MAX_COUNTER_ROWS}
                              onClick={() =>
                                onChangeCounter(
                                  updateCounterModule(counter, mod.id, { rows: mod.rows + 1 }),
                                  'Adicionar fileira'
                                )
                              }
                            >
                              L+
                            </button>
                            <button
                              type="button"
                              title="Mover módulo para a esquerda"
                              disabled={mIdx === 0}
                              onClick={() =>
                                onChangeCounter(moveCounterModule(counter, mod.id, -1), 'Mover módulo')
                              }
                            >
                              ◄
                            </button>
                            <button
                              type="button"
                              title="Mover módulo para a direita"
                              disabled={mIdx === counter.modules.length - 1}
                              onClick={() =>
                                onChangeCounter(moveCounterModule(counter, mod.id, 1), 'Mover módulo')
                              }
                            >
                              ►
                            </button>
                            <button
                              type="button"
                              title="Duplicar módulo"
                              disabled={counter.modules.length >= MAX_COUNTER_MODULES}
                              onClick={() => {
                                onChangeCounter(duplicateCounterModule(counter, mod.id), 'Duplicar módulo');
                                onNotify?.('Módulo duplicado na frente montada!');
                              }}
                            >
                              ⧉
                            </button>
                            <button
                              type="button"
                              className="is-danger"
                              title="Remover módulo"
                              disabled={counter.modules.length <= MIN_COUNTER_MODULES}
                              onClick={() => {
                                onChangeCounter(removeCounterModule(counter, mod.id), 'Remover módulo');
                                onNotify?.('Módulo removido.');
                              }}
                            >
                              ×
                            </button>
                          </div>
                        )}
                      </div>

                      {/* Slanted 3D Stainless Trays Chamber */}
                      <div className="cfe-trays-chamber">
                        <div className="cfe-trays-plane">
                          {Array.from({ length: mod.rows }).map((_, r) => (
                            <div
                              key={r}
                              className="cfe-tray-row"
                              style={{
                                gridTemplateColumns: `repeat(${mod.cols}, minmax(0, 1fr))`,
                              }}
                            >
                              {Array.from({ length: mod.cols }).map((__, c) => {
                                const it = mod.trays[trayCellKey(r, c)];
                                const dropKey = `${mod.id}:${r}:${c}`;
                                const isDragOver = dragOverKey === dropKey;
                                const isDragging =
                                  dragRef?.moduleId === mod.id && dragRef.row === r && dragRef.col === c;

                                if (!it) {
                                  return (
                                    <button
                                      key={dropKey}
                                      type="button"
                                      className={`cfe-tray-slot is-empty ${isDragOver ? 'is-drag-over' : ''}`}
                                      onClick={() =>
                                        triggerSlotEdit({
                                          zone: 'tray',
                                          moduleId: mod.id,
                                          modIdx: mIdx,
                                          row: r,
                                          col: c,
                                          titleLabel: `Módulo ${mIdx + 1} · Linha ${r + 1}, Coluna ${c + 1}`,
                                          defaultColor: mod.color,
                                        })
                                      }
                                      onDragOver={(e) => {
                                        if (!canSwapTrays) return;
                                        e.preventDefault();
                                        setDragOverKey(dropKey);
                                      }}
                                      onDragLeave={() => {
                                        if (dragOverKey === dropKey) setDragOverKey(null);
                                      }}
                                      onDrop={(e) => {
                                        e.preventDefault();
                                        handleDropTray(mod.id, r, c);
                                      }}
                                    >
                                      <span className="cfe-empty-label">FURO</span>
                                      <small>+ Bandeja</small>
                                    </button>
                                  );
                                }

                                const pending = isIslandCodePending(it.code);
                                return (
                                  <button
                                    key={dropKey}
                                    type="button"
                                    draggable={canSwapTrays}
                                    className={`cfe-tray-slot is-filled ${pending ? 'is-pending' : ''} ${
                                      isDragOver ? 'is-drag-over' : ''
                                    } ${isDragging ? 'is-dragging' : ''}`}
                                    title={`${it.name} · PLU ${it.code} (${it.packaging}) — Clique para editar ou arraste para trocar`}
                                    onClick={() =>
                                      triggerSlotEdit({
                                        zone: 'tray',
                                        moduleId: mod.id,
                                        modIdx: mIdx,
                                        row: r,
                                        col: c,
                                        titleLabel: `Módulo ${mIdx + 1} · Linha ${r + 1}, Coluna ${c + 1}`,
                                        existing: it,
                                        defaultColor: mod.color,
                                      })
                                    }
                                    onDragStart={() => {
                                      if (!canSwapTrays) return;
                                      setDragRef({ moduleId: mod.id, row: r, col: c });
                                    }}
                                    onDragEnd={() => {
                                      setDragRef(null);
                                      setDragOverKey(null);
                                    }}
                                    onDragOver={(e) => {
                                      if (!canSwapTrays) return;
                                      e.preventDefault();
                                      setDragOverKey(dropKey);
                                    }}
                                    onDragLeave={() => {
                                      if (dragOverKey === dropKey) setDragOverKey(null);
                                    }}
                                    onDrop={(e) => {
                                      e.preventDefault();
                                      handleDropTray(mod.id, r, c);
                                    }}
                                  >
                                    {/* Front Acrylic Price Tag Lip */}
                                    <div
                                      className="cfe-tray-tag"
                                      style={{
                                        backgroundColor: pending ? '#fef3c7' : it.color,
                                        color: pending ? '#92400e' : getSectorContrastText(it.color),
                                      }}
                                    >
                                      <span className="cfe-tray-plu">{pending ? 'PEND.' : it.code}</span>
                                      {it.qty && <span className="cfe-tray-qty">{it.qty}</span>}
                                    </div>
                                    {/* Stainless Inox Pan with Realistic Cut */}
                                    <div className="cfe-tray-pan">
                                      <TrayMeatGraphic item={it} />
                                    </div>
                                    <span className="cfe-tray-name">{it.name}</span>
                                  </button>
                                );
                              })}
                            </div>
                          ))}
                        </div>
                        {showGlassFx && <div className="cfe-vitrine-glass-glare" aria-hidden="true" />}
                      </div>
                    </section>
                  ))}

                  {canMutate && onChangeCounter && counter.modules.length < MAX_COUNTER_MODULES && (
                    <button
                      type="button"
                      className="cfe-add-mod-btn no-print"
                      title="Adicionar novo módulo de bandejas"
                      onClick={() => {
                        onChangeCounter(addCounterModule(counter), 'Adicionar módulo na frente montada');
                        onNotify?.('Novo módulo adicionado na vitrine!');
                      }}
                    >
                      + Módulo
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* ==================== RIGHT LATERAL DOORS (PORTA 1 / PORTA 2...) ==================== */}
            {lateralDoors.right.length > 0 && (
              <div className="cfe-lateral-wing-group is-right" data-testid="cfe-lateral-right-group">
                {lateralDoors.right.map((door) =>
                  door.kind === 'primary'
                    ? renderPrimaryCornerWing('right')
                    : renderExtraLateralWing(
                        sideModules[door.doorNumber - 2] as ButcherCounterLateralModule,
                        door.doorNumber - 2,
                        'right'
                      )
                )}
              </div>
            )}

            {/* 6. BOTTOM STAINLESS KICKPLATE / PLINTH */}
            <div className="cfe-plinth" aria-hidden="true">
              <span>ESTRUTURA AÇO INOX AISI 304 ESCOVADO</span>
              <span>VIDRO TEMPERADO 8MM • LED 4000K</span>
            </div>
          </div>
        </div>
      </div>

      {/* Live Structural Summary Strip */}
      <div className="cfe-summary-strip">
        <div className="cfe-sum-item">
          <strong>{stats.traySlotsFilled}/{stats.traySlotsTotal}</strong>
          <span>Bandejas ({stats.occupancyPercent}%)</span>
        </div>
        <div className="cfe-sum-item">
          <strong>{stats.aerialHooksCount + stats.aerialBaseCount}</strong>
          <span>Aéreo / Ganchos</span>
        </div>
        <div className="cfe-sum-item">
          <strong>{stats.acrylicTotalCount}</strong>
          <span>Acrílicos Inf.</span>
        </div>
        <div className="cfe-sum-item">
          <strong>{counter.scalesCount}</strong>
          <span>Balanças Prix</span>
        </div>
        <div className="cfe-sum-item">
          <strong>
            {counter.corner.enabled
              ? `${stats.lateralModulesCount} mód (${stats.cornerHooksCount + stats.cornerBaseCount + stats.cornerCubasCount})`
              : '—'}
          </strong>
          <span>Laterais 45°</span>
        </div>
        <div className={`cfe-sum-item ${stats.pendingCodeCount > 0 ? 'is-warn' : 'is-ok'}`}>
          <strong>{stats.pendingCodeCount}</strong>
          <span>Cód. Pendentes</span>
        </div>
        {canMutate && onChangeCounter && !lowerAcrylicEnabled && (
          <button
            type="button"
            className="btn no-print"
            onClick={() =>
              onChangeCounter(
                updateCounterLowerAcrylic(counter, { enabled: true }),
                'Ativar acrílicos inferiores'
              )
            }
          >
            + Ativar Acrílicos
          </button>
        )}
        {canMutate && onChangeCounter && !counter.corner.enabled && (
          <button
            type="button"
            className="btn no-print"
            onClick={() =>
              onChangeCounter(
                updateCounterCorner(counter, { enabled: true }),
                'Ativar módulo lateral 45°'
              )
            }
          >
            + Ativar Canto 45°
          </button>
        )}
        {canMutate && onChangeCounter && counter.corner.enabled && sideModules.length < MAX_COUNTER_LATERAL_MODULES && (
          <>
            <button
              type="button"
              className="btn no-print"
              onClick={() =>
                onChangeCounter(
                  addCounterLateralModule(counter, 'suinos', 'left'),
                  'Adicionar porta lateral à esquerda'
                )
              }
            >
              + Porta Esq.
            </button>
            <button
              type="button"
              className="btn no-print"
              onClick={() =>
                onChangeCounter(
                  addCounterLateralModule(counter, 'suinos', 'right'),
                  'Adicionar porta lateral à direita'
                )
              }
            >
              + Porta Dir.
            </button>
          </>
        )}
      </div>
    </div>
  );
};
