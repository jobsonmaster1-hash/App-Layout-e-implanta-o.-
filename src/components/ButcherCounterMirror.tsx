import React, { useMemo, useState } from 'react';
import {
  ButcherCounterData,
  ButcherCounterItem,
  ButcherCounterLateralModule,
  ButcherCounterZoneKey,
  StoreInfo,
} from '../types';
import {
  clampAcrylicWidthCm,
  computeButcherCounterStats,
  COUNTER_HOOK_WIDTH_CM,
  getCounterLateralDoorsBySide,
  getCounterSectorLabel,
  getLowerAcrylicSections,
  normalizeLateralSide,
  trayCellKey,
} from '../utils/butcherCounter';
import { isIslandCodePending } from '../utils/islandLabels';
import { getSectorContrastText } from '../utils/sectorColors';
import { ButcherCounterFrontElevation } from './ButcherCounterFrontElevation';

export interface MirrorSlotJumpTarget {
  zone: ButcherCounterZoneKey;
  moduleId?: string;
  modIdx?: number;
  row?: number;
  col?: number;
  bayId?: string;
  titleLabel: string;
  existing?: ButcherCounterItem;
  defaultColor?: string;
}

interface ButcherCounterMirrorProps {
  store: StoreInfo;
  counter: ButcherCounterData;
  crestSrc?: string | null;
  pdfGenerating?: boolean;
  compact?: boolean;
  onEditSlot?: (target: MirrorSlotJumpTarget) => void;
  onChangeCounter?: (next: ButcherCounterData, undoLabel?: string) => void;
  onBackToEdit?: () => void;
  onOpenLabels?: () => void;
  onPrint?: () => void;
  onExportPdf?: () => void;
  onNotify?: (msg: string) => void;
}

interface MirrorRow {
  id: string;
  address: string;
  zoneLabel: string;
  groupTitle: string;
  sectorLabel: string;
  color: string;
  name: string;
  code: string;
  isPending: boolean;
  packaging: string;
  qty: string;
  notes: string;
  target: MirrorSlotJumpTarget;
}

export const ButcherCounterMirror: React.FC<ButcherCounterMirrorProps> = ({
  store,
  counter,
  crestSrc,
  pdfGenerating = false,
  compact = false,
  onEditSlot,
  onChangeCounter,
  onBackToEdit,
  onOpenLabels,
  onPrint,
  onExportPdf,
  onNotify,
}) => {
  const [mirrorVisual, setMirrorVisual] = useState<'realistic' | 'schematic'>('realistic');
  const stats = useMemo(() => computeButcherCounterStats(counter), [counter]);

  const lowerAcrylic = counter.lowerAcrylic;
  const hasLowerAcrylic = Boolean(lowerAcrylic && lowerAcrylic.enabled);
  const acrylicSections = useMemo(() => getLowerAcrylicSections(counter), [counter]);
  const sideModules = counter.corner.sideModules || [];
  const lateralDoors = useMemo(() => getCounterLateralDoorsBySide(counter), [counter]);
  const primaryCornerSide = normalizeLateralSide(counter.corner.side, 'right');

  const mirrorRows = useMemo<MirrorRow[]>(() => {
    const rows: MirrorRow[] = [];
    const push = (
      id: string,
      address: string,
      zoneLabel: string,
      groupTitle: string,
      it: ButcherCounterItem,
      target: MirrorSlotJumpTarget
    ) => {
      const isPending = isIslandCodePending(it.code);
      rows.push({
        id,
        address,
        zoneLabel,
        groupTitle,
        sectorLabel: getCounterSectorLabel(it.color),
        color: it.color,
        name: it.name,
        code: isPending ? 'PEND.' : it.code,
        isPending,
        packaging: it.packaging,
        qty: it.qty || '—',
        notes: it.notes || '—',
        target,
      });
    };

    if (counter.hasAerial) {
      counter.aerialBays.forEach((bay, bIdx) => {
        bay.hooks.forEach((it, idx) => {
          const addr = `V${bIdx + 1} · G${idx + 1}`;
          push(it.id, addr, `Aéreo · Gancho ${COUNTER_HOOK_WIDTH_CM} cm`, bay.title, it, {
            zone: 'aerial_hook',
            bayId: bay.id,
            titleLabel: `${bay.title} · Gancho G${idx + 1}`,
            existing: it,
            defaultColor: it.color,
          });
        });
        bay.baseItems.forEach((it, idx) => {
          const addr = `V${bIdx + 1} · B${idx + 1}`;
          push(it.id, addr, 'Aéreo · Base', bay.title, it, {
            zone: 'aerial_base',
            bayId: bay.id,
            titleLabel: `${bay.title} · Base B${idx + 1}`,
            existing: it,
            defaultColor: it.color,
          });
        });
      });
    }

    counter.modules.forEach((mod, mIdx) => {
      for (let r = 0; r < mod.rows; r += 1) {
        for (let c = 0; c < mod.cols; c += 1) {
          const it = mod.trays[trayCellKey(r, c)];
          if (!it) continue;
          const addr = `M${mIdx + 1} · L${r + 1}C${c + 1}`;
          push(it.id, addr, 'Vitrine · Bandeja', mod.title, it, {
            zone: 'tray',
            moduleId: mod.id,
            modIdx: mIdx,
            row: r,
            col: c,
            titleLabel: `Módulo ${mIdx + 1} · Linha ${r + 1}, Coluna ${c + 1}`,
            existing: it,
            defaultColor: mod.color,
          });
        }
      }
    });

    if (counter.corner.enabled) {
      const pSideLbl = primaryCornerSide === 'left' ? 'Esq.' : 'Dir.';
      counter.corner.hooks.forEach((it, idx) => {
        const addr = `45° · G${idx + 1}`;
        push(it.id, addr, `Porta 1 (${pSideLbl}) · Gancho ${COUNTER_HOOK_WIDTH_CM} cm`, counter.corner.title, it, {
          zone: 'corner_hook',
          titleLabel: `${counter.corner.title} · Gancho G${idx + 1}`,
          existing: it,
          defaultColor: '#991b1b',
        });
      });
      (counter.corner.baseItems || []).forEach((it, idx) => {
        const addr = `45° · B${idx + 1}`;
        push(it.id, addr, `Porta 1 (${pSideLbl}) · Base Bovinos`, counter.corner.title, it, {
          zone: 'corner_base',
          titleLabel: `${counter.corner.title} · Base Bovinos B${idx + 1}`,
          existing: it,
          defaultColor: it.color,
        });
      });
      if (hasLowerAcrylic) {
        acrylicSections.forEach((sec, sIdx) => {
          const wCm = clampAcrylicWidthCm(sec.widthCm);
          sec.items.forEach((it, idx) => {
            const addr = `45° · A${sIdx + 1}.${idx + 1}`;
            push(it.id, addr, `Porta 1 (${pSideLbl}) · Acrílico ${wCm} cm`, sec.title, it, {
              zone: 'acrylic_section',
              bayId: sec.id,
              titleLabel: `${sec.title} (${wCm} cm) · Corte ${idx + 1}`,
              existing: it,
              defaultColor: sec.color,
            });
          });
        });
      }
      counter.corner.cubas.forEach((it, idx) => {
        const addr = `45° · C${idx + 1}`;
        push(it.id, addr, `Porta 1 (${pSideLbl}) · Cuba`, counter.corner.title, it, {
          zone: 'corner_cuba',
          titleLabel: `${counter.corner.title} · Cuba C${idx + 1}`,
          existing: it,
          defaultColor: it.color,
        });
      });

      sideModules.forEach((sm, smIdx) => {
        const modNum = smIdx + 2;
        const sSideLbl = normalizeLateralSide(sm.side, 'right') === 'left' ? 'Esq.' : 'Dir.';
        sm.hooks.forEach((it, idx) => {
          const addr = `L${modNum} · G${idx + 1}`;
          push(it.id, addr, `Porta ${modNum} (${sSideLbl}) · Gancho ${COUNTER_HOOK_WIDTH_CM} cm`, sm.title, it, {
            zone: 'lateral_hook',
            bayId: sm.id,
            titleLabel: `${sm.title} · Gancho G${idx + 1}`,
            existing: it,
            defaultColor: sm.color,
          });
        });
        sm.baseItems.forEach((it, idx) => {
          const addr = `L${modNum} · B${idx + 1}`;
          push(it.id, addr, `Porta ${modNum} (${sSideLbl}) · Base`, sm.title, it, {
            zone: 'lateral_base',
            bayId: sm.id,
            titleLabel: `${sm.title} · Base B${idx + 1}`,
            existing: it,
            defaultColor: sm.color,
          });
        });
        sm.acrylicSections.forEach((sec, sIdx) => {
          const wCm = clampAcrylicWidthCm(sec.widthCm);
          sec.items.forEach((it, idx) => {
            const addr = `L${modNum} · A${sIdx + 1}.${idx + 1}`;
            push(it.id, addr, `Porta ${modNum} (${sSideLbl}) · Acrílico ${wCm} cm`, `${sm.title} · ${sec.title}`, it, {
              zone: 'lateral_acrylic',
              bayId: `${sm.id}::${sec.id}`,
              titleLabel: `${sm.title} · ${sec.title} (${wCm} cm) · Corte ${idx + 1}`,
              existing: it,
              defaultColor: sec.color,
            });
          });
        });
      });
    }

    return rows;
  }, [counter, hasLowerAcrylic, acrylicSections, sideModules, primaryCornerSide]);

  const todayStr = useMemo(() => {
    try {
      return new Date().toLocaleDateString('pt-BR');
    } catch {
      return '';
    }
  }, []);

  const zeroGaps = stats.emptyTraySlots === 0;

  const handleSlotClick = (target: MirrorSlotJumpTarget) => {
    if (onEditSlot) onEditSlot(target);
  };

  const renderPrimaryCmBox = () => (
    <aside
      key="cm-door-primary"
      className={`cm-corner-box is-side-${primaryCornerSide}`}
      aria-label="Espelho da Porta 1 lateral"
    >
      <div className="cm-corner-hdr">
        <strong>{counter.corner.title}</strong>
        <span>Porta 1 · {primaryCornerSide === 'left' ? 'Esq.' : 'Dir.'} · 45°</span>
      </div>
      {counter.corner.hasTicketPanel && (
        <div className="cm-senha-display">
          <span>SENHA</span>
          <strong>218</strong>
        </div>
      )}
      <div className="cm-corner-sec">
        <div className="cm-corner-sec-lbl">🪝 Ganchos · {COUNTER_HOOK_WIDTH_CM} cm/peça</div>
        <div className="cm-corner-hooks-strip">
          {counter.corner.hooks.length === 0 ? (
            <div className="cm-empty-note">Sem ganchos</div>
          ) : (
            counter.corner.hooks.map((it, idx) => (
              <button
                key={it.id}
                type="button"
                className="cm-mini-slot is-lateral-hook"
                style={{ borderTopColor: it.color }}
                onClick={() =>
                  handleSlotClick({
                    zone: 'corner_hook',
                    titleLabel: `${counter.corner.title} · Gancho G${idx + 1}`,
                    existing: it,
                    defaultColor: '#991b1b',
                  })
                }
              >
                <span className="cm-slot-pos">G{idx + 1}</span>
                <strong>{it.name}</strong>
                <small>{isIslandCodePending(it.code) ? 'PEND.' : it.code}</small>
              </button>
            ))
          )}
        </div>
      </div>

      {/* Beef Base Row inside Porta 1 */}
      <div className="cm-corner-sec is-base">
        <div className="cm-corner-sec-lbl">🥩 Base — Cortes Bovinos</div>
        {(counter.corner.baseItems || []).length === 0 ? (
          <div className="cm-empty-note">Sem cortes na base</div>
        ) : (
          (counter.corner.baseItems || []).map((it, idx) => (
            <button
              key={it.id}
              type="button"
              className="cm-corner-row"
              style={{ borderLeftColor: it.color }}
              onClick={() =>
                handleSlotClick({
                  zone: 'corner_base',
                  titleLabel: `${counter.corner.title} · Base Bovinos B${idx + 1}`,
                  existing: it,
                  defaultColor: it.color,
                })
              }
            >
              <strong>B{idx + 1} · {it.name}</strong>
              <small>Cód. {it.code}{it.qty ? ` · ${it.qty}` : ''}</small>
            </button>
          ))
        )}
      </div>

      {/* Narrow 15-20 cm Lower Acrylic Sections — Vertical Parameter Stack */}
      {hasLowerAcrylic && (
        <div className="cm-corner-sec is-cubas">
          <div className="cm-corner-sec-lbl">🧊 Acrílicos ({acrylicSections.length}) · 15–20 cm</div>
          <div className="cm-corner-acrylics-grid is-narrow-vertical">
            {acrylicSections.map((sec, sIdx) => {
              const wCm = clampAcrylicWidthCm(sec.widthCm);
              return (
                <div
                  key={sec.id}
                  className="cm-acrylic-col is-narrow-vertical"
                  style={{
                    borderTop: `3px solid ${sec.color}`,
                    ['--acrylic-cm' as string]: wCm,
                  }}
                >
                  <div className="cm-acrylic-col-hdr">
                    <span>{sec.title}</span>
                    <small>{wCm}cm</small>
                  </div>
                  <div className="cm-acrylic-items is-vertical-param">
                    {sec.items.length === 0 ? (
                      <div className="cm-empty-note">Vazio</div>
                    ) : (
                      sec.items.map((it, idx) => (
                        <button
                          key={it.id}
                          type="button"
                          className="cm-acrylic-tub is-vertical-param"
                          style={{ borderLeftColor: it.color }}
                          onClick={() =>
                            handleSlotClick({
                              zone: 'acrylic_section',
                              bayId: sec.id,
                              titleLabel: `${sec.title} (${wCm} cm) · Corte ${idx + 1}`,
                              existing: it,
                              defaultColor: sec.color,
                            })
                          }
                        >
                          <span
                            className="cm-acrylic-plu"
                            style={{
                              backgroundColor: it.color,
                              color: getSectorContrastText(it.color),
                            }}
                          >
                            {isIslandCodePending(it.code) ? 'PEND.' : it.code}
                          </span>
                          <strong>{it.name}</strong>
                          <span className="cm-slot-pos">A{sIdx + 1}.{idx + 1}</span>
                        </button>
                      ))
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

  const renderExtraCmBox = (sm: ButcherCounterLateralModule, smIdx: number) => {
    const doorSide = normalizeLateralSide(sm.side, 'right');
    const doorNumber = smIdx + 2;
    return (
      <aside
        key={sm.id}
        className={`cm-corner-box is-side-module is-side-${doorSide}`}
        aria-label={`Porta ${doorNumber} — ${sm.title}`}
      >
        <div className="cm-corner-hdr" style={{ background: sm.color }}>
          <strong>{sm.title}</strong>
          <span>Porta {doorNumber} · {doorSide === 'left' ? 'Esq.' : 'Dir.'}</span>
        </div>
        <div className="cm-corner-sec">
          <div className="cm-corner-sec-lbl">🪝 Ganchos · {COUNTER_HOOK_WIDTH_CM} cm/peça</div>
          <div className="cm-corner-hooks-strip">
            {sm.hooks.length === 0 ? (
              <div className="cm-empty-note">Sem ganchos</div>
            ) : (
              sm.hooks.map((it, idx) => (
                <button
                  key={it.id}
                  type="button"
                  className="cm-mini-slot is-lateral-hook"
                  style={{ borderTopColor: it.color }}
                  onClick={() =>
                    handleSlotClick({
                      zone: 'lateral_hook',
                      bayId: sm.id,
                      titleLabel: `${sm.title} · Gancho G${idx + 1}`,
                      existing: it,
                      defaultColor: sm.color,
                    })
                  }
                >
                  <span className="cm-slot-pos">G{idx + 1}</span>
                  <strong>{it.name}</strong>
                  <small>{isIslandCodePending(it.code) ? 'PEND.' : it.code}</small>
                </button>
              ))
            )}
          </div>
        </div>
        <div className="cm-corner-sec is-base">
          <div className="cm-corner-sec-lbl">🥩 Base — Cortes</div>
          {sm.baseItems.length === 0 ? (
            <div className="cm-empty-note">Sem base</div>
          ) : (
            sm.baseItems.map((it, idx) => (
              <button
                key={it.id}
                type="button"
                className="cm-corner-row"
                style={{ borderLeftColor: it.color }}
                onClick={() =>
                  handleSlotClick({
                    zone: 'lateral_base',
                    bayId: sm.id,
                    titleLabel: `${sm.title} · Base B${idx + 1}`,
                    existing: it,
                    defaultColor: sm.color,
                  })
                }
              >
                <strong>B{idx + 1} · {it.name}</strong>
                <small>Cód. {it.code}{it.qty ? ` · ${it.qty}` : ''}</small>
              </button>
            ))
          )}
        </div>
        <div className="cm-corner-sec is-cubas">
          <div className="cm-corner-sec-lbl">🧊 Acrílicos ({sm.acrylicSections.length}) · 15–20 cm</div>
          <div className="cm-corner-acrylics-grid is-narrow-vertical">
            {sm.acrylicSections.map((sec, sIdx) => {
              const wCm = clampAcrylicWidthCm(sec.widthCm);
              return (
                <div
                  key={sec.id}
                  className="cm-acrylic-col is-narrow-vertical"
                  style={{
                    borderTop: `3px solid ${sec.color}`,
                    ['--acrylic-cm' as string]: wCm,
                  }}
                >
                  <div className="cm-acrylic-col-hdr">
                    <span>{sec.title}</span>
                    <small>{wCm}cm</small>
                  </div>
                  <div className="cm-acrylic-items is-vertical-param">
                    {sec.items.length === 0 ? (
                      <div className="cm-empty-note">Vazio</div>
                    ) : (
                      sec.items.map((it, idx) => (
                        <button
                          key={it.id}
                          type="button"
                          className="cm-acrylic-tub is-vertical-param"
                          style={{ borderLeftColor: it.color }}
                          onClick={() =>
                            handleSlotClick({
                              zone: 'lateral_acrylic',
                              bayId: `${sm.id}::${sec.id}`,
                              titleLabel: `${sm.title} · ${sec.title} (${wCm} cm) · Corte ${idx + 1}`,
                              existing: it,
                              defaultColor: sec.color,
                            })
                          }
                        >
                          <span
                            className="cm-acrylic-plu"
                            style={{
                              backgroundColor: it.color,
                              color: getSectorContrastText(it.color),
                            }}
                          >
                            {isIslandCodePending(it.code) ? 'PEND.' : it.code}
                          </span>
                          <strong>{it.name}</strong>
                          <span className="cm-slot-pos">A{sIdx + 1}.{idx + 1}</span>
                        </button>
                      ))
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
      className={`counter-mirror-sheet ${compact ? 'is-compact' : ''}`}
      data-testid={compact ? 'counter-live-mini-mirror' : 'counter-mirror-view'}
      aria-label="Espelho do Balcão de Açougue"
    >
      {!compact && (
        <div className="counter-mirror-nav no-print">
          <div className="counter-mirror-nav-left">
            {onBackToEdit && (
              <button type="button" className="btn" onClick={onBackToEdit}>
                ← Voltar para Edição
              </button>
            )}
            <span className={`bvm-gap-status ${zeroGaps ? 'ok' : 'warn'}`}>
              {zeroGaps
                ? '✓ Zero Furos na Vitrine'
                : `⚠️ ${stats.emptyTraySlots} ${stats.emptyTraySlots === 1 ? 'Furo' : 'Furos'} / Bandeja Vazia`}
            </span>
          </div>
          <div className="counter-mirror-nav-actions">
            {onOpenLabels && (
              <button type="button" className="btn btn-gold" onClick={onOpenLabels}>
                🏷️ Etiquetas ({stats.totalProducts})
              </button>
            )}
            {onPrint && (
              <button type="button" className="btn btn-green" onClick={onPrint}>
                🖨️ Imprimir Espelho
              </button>
            )}
            {onExportPdf && (
              <button
                type="button"
                className="btn btn-pa"
                onClick={onExportPdf}
                disabled={pdfGenerating}
              >
                {pdfGenerating ? '⏳ PDF...' : '📄 Baixar PDF'}
              </button>
            )}
          </div>
        </div>
      )}

      {/* ==================== EXECUTIVE HEADER ==================== */}
      <header className="cm-hero-banner">
        <div className="cm-hero-brand">
          {crestSrc && (
            <img src={crestSrc} alt="Brasão Adonai" className="cm-hero-crest" />
          )}
          <div>
            <div className="cm-hero-kicker">
              ADONAI SUPERMERCADOS • ESPELHO OFICIAL DO BALCÃO DE AÇOUGUE
            </div>
            <h2 className="cm-hero-title">{counter.title}</h2>
            <p className="cm-hero-sub">
              <strong>{store.name}</strong>
              {store.addr ? ` — ${store.addr}` : ''}
              {todayStr ? ` • Emitido em ${todayStr}` : ''}
              {counter.subtitle ? ` • ${counter.subtitle}` : ''}
            </p>
          </div>
        </div>
        <div className="cm-hero-badge-col">
          <span className={`cm-audit-pill ${zeroGaps ? 'is-ok' : 'is-warn'}`}>
            {zeroGaps ? '✓ 100% PADRÃO' : `⚠ ${stats.emptyTraySlots} FURO(S)`}
          </span>
          <span className="cm-hero-occ">
            Ocupação Vitrine: <strong>{stats.occupancyPercent}%</strong> ({stats.traySlotsFilled}/
            {stats.traySlotsTotal})
          </span>
        </div>
      </header>

      {/* ==================== KPI & SECTOR PROPORTION STRIP ==================== */}
      <section className="cm-kpi-strip" aria-label="Indicadores do balcão">
        <div className="cm-kpi-box">
          <strong>{stats.traySlotsFilled}/{stats.traySlotsTotal}</strong>
          <span>Bandejas Inox</span>
        </div>
        <div className="cm-kpi-box">
          <strong>{stats.aerialHooksCount + stats.aerialBaseCount}</strong>
          <span>Aéreo / Ganchos</span>
        </div>
        <div className="cm-kpi-box">
          <strong>{stats.acrylicTotalCount}</strong>
          <span>Acrílicos 45°</span>
        </div>
        <div className="cm-kpi-box">
          <strong>{counter.scalesCount}</strong>
          <span>Balanças Prix</span>
        </div>
        <div className="cm-kpi-box">
          <strong>
            {counter.corner.enabled
              ? `${stats.lateralModulesCount} mód (${stats.cornerHooksCount + stats.cornerBaseCount + stats.cornerCubasCount})`
              : '—'}
          </strong>
          <span>Laterais 45°</span>
        </div>
        <div className={`cm-kpi-box ${stats.pendingCodeCount > 0 ? 'is-warn' : 'is-ok'}`}>
          <strong>{stats.pendingCodeCount}</strong>
          <span>Cód. Pendentes</span>
        </div>
      </section>

      {stats.sectorBreakdown.length > 0 && (
        <section className="cm-sector-bar-wrap" aria-label="Distribuição por setor do balcão">
          <div className="cm-sector-stacked" role="img" aria-label="Proporção de setores">
            {stats.sectorBreakdown.map((sec) => (
              <div
                key={sec.color}
                className="cm-sector-segment"
                style={{
                  width: `${Math.max(3, (sec.count / Math.max(1, stats.totalProducts)) * 100)}%`,
                  backgroundColor: sec.color,
                }}
                title={`${sec.label}: ${sec.count} itens`}
              />
            ))}
          </div>
          <div className="cm-sector-legend">
            {stats.sectorBreakdown.map((sec) => (
              <span key={sec.color} className="cm-sector-chip">
                <i style={{ backgroundColor: sec.color }} />
                {sec.label}: <strong>{sec.count}</strong>
              </span>
            ))}
          </div>
        </section>
      )}

      {/* ==================== VISUAL ELEVATION SWITCHER ==================== */}
      <div className="cm-visual-switch no-print" role="tablist" aria-label="Visualização do espelho frontal">
        <button
          type="button"
          role="tab"
          aria-selected={mirrorVisual === 'realistic'}
          className={`cm-vis-btn ${mirrorVisual === 'realistic' ? 'is-active' : ''}`}
          data-testid="cm-vis-realistic-btn"
          onClick={() => setMirrorVisual('realistic')}
        >
          🏬 Frente Montada (Realista)
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mirrorVisual === 'schematic'}
          className={`cm-vis-btn ${mirrorVisual === 'schematic' ? 'is-active' : ''}`}
          data-testid="cm-vis-schematic-btn"
          onClick={() => setMirrorVisual('schematic')}
        >
          📐 Esquema Técnico
        </button>
      </div>

      {/* ==================== SCALED FRONTAL ELEVATION MIRROR ==================== */}
      {mirrorVisual === 'realistic' ? (
        <ButcherCounterFrontElevation
          store={store}
          counter={counter}
          compact={true}
          editable={Boolean(onChangeCounter) && !compact}
          onEditSlot={onEditSlot}
          onChangeCounter={onChangeCounter}
          onNotify={onNotify}
        />
      ) : (
        <>
          <div className="mobile-swipe-hint no-print" aria-hidden="true">
            ↔ Deslize lateralmente para visualizar o espelho frontal completo
          </div>
          <div className="cm-elevation-scroll">
            <div className="cm-elevation-layout">
          {lateralDoors.left.length > 0 && (
            <div className="cm-lateral-group is-left" data-testid="cm-lateral-left-group">
              {lateralDoors.left.map((door) =>
                door.kind === 'primary'
                  ? renderPrimaryCmBox()
                  : renderExtraCmBox(
                      sideModules[door.doorNumber - 2] as ButcherCounterLateralModule,
                      door.doorNumber - 2
                    )
              )}
            </div>
          )}
          <div className="cm-elevation-main">
            {/* 1. Overhead Aerial Hook Bays */}
            {counter.hasAerial && (
              <div className="cm-zone-block is-aerial">
                <div className="cm-zone-title">
                  <span>1. EXPOSITOR AÉREO / GANCHEIRA SUPERIOR ({COUNTER_HOOK_WIDTH_CM} CM/PEÇA)</span>
                  <small>{counter.aerialBays.length} vão(s) • {stats.aerialHooksCount} ganchos • {stats.aerialBaseCount} base</small>
                </div>
                <div
                  className="cm-aerial-grid"
                  style={{
                    gridTemplateColumns: `repeat(${Math.max(1, counter.aerialBays.length)}, minmax(140px, 1fr))`,
                  }}
                >
                  {counter.aerialBays.map((bay, bIdx) => (
                    <div key={bay.id} className="cm-aerial-bay">
                      <div className="cm-aerial-bay-name">{bay.title}</div>
                      <div className="cm-aerial-hooks">
                        {bay.hooks.length === 0 ? (
                          <div className="cm-empty-note">Sem ganchos</div>
                        ) : (
                          bay.hooks.map((it, idx) => (
                            <button
                              key={it.id}
                              type="button"
                              className="cm-mini-slot"
                              style={{ borderTopColor: it.color }}
                              onClick={() =>
                                handleSlotClick({
                                  zone: 'aerial_hook',
                                  bayId: bay.id,
                                  titleLabel: `${bay.title} · Gancho G${idx + 1}`,
                                  existing: it,
                                  defaultColor: it.color,
                                })
                              }
                            >
                              <span className="cm-slot-pos">V{bIdx + 1}·G{idx + 1}</span>
                              <strong>{it.name}</strong>
                              <small>Cód. {it.code}</small>
                            </button>
                          ))
                        )}
                      </div>
                      {bay.baseItems.length > 0 && (
                        <div className="cm-aerial-base-row">
                          {bay.baseItems.map((it, idx) => (
                            <button
                              key={it.id}
                              type="button"
                              className="cm-base-pill"
                              style={{
                                backgroundColor: it.color,
                                color: getSectorContrastText(it.color),
                              }}
                              onClick={() =>
                                handleSlotClick({
                                  zone: 'aerial_base',
                                  bayId: bay.id,
                                  titleLabel: `${bay.title} · Base B${idx + 1}`,
                                  existing: it,
                                  defaultColor: it.color,
                                })
                              }
                            >
                              {it.name}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* 2. Service Pass-Through Bar */}
            <div className="cm-service-bar">
              <span>2. BANCADA DE ATENDIMENTO</span>
              <div className="cm-scales-strip">
                {Array.from({ length: counter.scalesCount }).map((_, idx) => (
                  <span key={idx} className="cm-scale-chip">
                    PRIX {idx + 1}
                  </span>
                ))}
                {counter.hasTicketDispenser && (
                  <span className="cm-ticket-chip">🎟️ Retire sua Senha</span>
                )}
              </div>
            </div>

            {/* 3. Main Refrigerated Vitrine Trays */}
            <div className="cm-zone-block is-vitrine">
              <div className="cm-zone-title">
                <span>
                  3. VITRINE REFRIGERADA — {stats.traySlotsTotal} BANDEJAS INOX (VERMELHO 1ª TRASEIRO · DIANTEIRO · AVES/MIÚDOS · SUÍNOS)
                </span>
                <small>
                  {stats.traySlotsFilled}/{stats.traySlotsTotal} preenchidas
                </small>
              </div>
              <div
                className="cm-modules-row"
                style={{
                  gridTemplateColumns: `repeat(${Math.max(1, Math.min(4, counter.modules.length))}, minmax(190px, 1fr))`,
                }}
              >
                {counter.modules.map((mod, mIdx) => {
                  const filledCount = Object.keys(mod.trays).length;
                  const modTotal = mod.cols * mod.rows;
                  return (
                    <div key={mod.id} className="cm-mod-box">
                      <div
                        className="cm-mod-hdr"
                        style={{
                          backgroundColor: mod.color,
                          color: getSectorContrastText(mod.color),
                        }}
                      >
                        <div>
                          <strong>{mod.title}</strong>
                          {mod.subtitle && <small>{mod.subtitle}</small>}
                        </div>
                        <span className="cm-mod-count">
                          {filledCount}/{modTotal}
                        </span>
                      </div>
                      <div
                        className="cm-trays-grid"
                        style={{
                          gridTemplateColumns: `repeat(${mod.cols}, minmax(0, 1fr))`,
                        }}
                      >
                        {Array.from({ length: mod.rows }).map((_, rIdx) =>
                          Array.from({ length: mod.cols }).map((__, cIdx) => {
                            const it = mod.trays[trayCellKey(rIdx, cIdx)];
                            const isPending = it ? isIslandCodePending(it.code) : false;
                            return (
                              <button
                                key={`${rIdx}_${cIdx}`}
                                type="button"
                                className={`cm-tray-cell ${it ? 'is-filled' : 'is-gap'}`}
                                style={it ? { borderTopColor: it.color } : undefined}
                                onClick={() =>
                                  handleSlotClick({
                                    zone: 'tray',
                                    moduleId: mod.id,
                                    modIdx: mIdx,
                                    row: rIdx,
                                    col: cIdx,
                                    titleLabel: `Módulo ${mIdx + 1} · Linha ${rIdx + 1}, Coluna ${cIdx + 1}`,
                                    existing: it,
                                    defaultColor: mod.color,
                                  })
                                }
                                title={onEditSlot ? 'Clique para editar esta bandeja' : undefined}
                              >
                                <span className="cm-tray-pos">
                                  L{rIdx + 1}C{cIdx + 1}
                                </span>
                                {it ? (
                                  <>
                                    <strong className="cm-tray-name">{it.name}</strong>
                                    <div className="cm-tray-meta">
                                      <span
                                        className={`cm-tray-code ${isPending ? 'is-pending' : ''}`}
                                        style={
                                          isPending
                                            ? undefined
                                            : {
                                                backgroundColor: it.color,
                                                color: getSectorContrastText(it.color),
                                              }
                                        }
                                      >
                                        {isPending ? 'PEND.' : it.code}
                                      </span>
                                      {it.qty && <small>{it.qty}</small>}
                                    </div>
                                  </>
                                ) : (
                                  <span className="cm-gap-tag">FURO</span>
                                )}
                              </button>
                            );
                          })
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* 4. Right Lateral Doors (Porta 1 / Porta 2...) */}
          {lateralDoors.right.length > 0 && (
            <div className="cm-lateral-group is-right" data-testid="cm-lateral-right-group">
              {lateralDoors.right.map((door) =>
                door.kind === 'primary'
                  ? renderPrimaryCmBox()
                  : renderExtraCmBox(
                      sideModules[door.doorNumber - 2] as ButcherCounterLateralModule,
                      door.doorNumber - 2
                    )
              )}
            </div>
          )}
        </div>
      </div>
        </>
      )}

      {/* ==================== FULL ADDRESSING & AUDIT TABLE ==================== */}
      {!compact && (
        <>
          <section className="cm-table-section" aria-label="Tabela espelho de endereçamento do balcão">
            <div className="cm-table-hdr">
              <strong>📋 Espelho Completo de Endereçamento &amp; Conferência ({mirrorRows.length} itens)</strong>
              <small>Clique em qualquer linha para abrir e editar o item</small>
            </div>
            <div className="a4-table-scroll">
              <table className="cm-audit-table">
                <thead>
                  <tr>
                    <th>End.</th>
                    <th>Zona / Módulo</th>
                    <th>Setor</th>
                    <th>Corte / Produto</th>
                    <th>PLU</th>
                    <th>Recipiente</th>
                    <th>Qtd.</th>
                    <th>Obs.</th>
                    <th className="is-center">OK</th>
                  </tr>
                </thead>
                <tbody>
                  {mirrorRows.map((row) => (
                    <tr
                      key={`${row.address}_${row.id}`}
                      onClick={() => handleSlotClick(row.target)}
                      className={onEditSlot ? 'is-clickable' : undefined}
                    >
                      <td>
                        <span
                          className="cm-addr-badge"
                          style={{
                            backgroundColor: row.color,
                            color: getSectorContrastText(row.color),
                          }}
                        >
                          {row.address}
                        </span>
                      </td>
                      <td>
                        <div className="cm-tbl-zone">
                          <strong>{row.zoneLabel}</strong>
                          <small>{row.groupTitle}</small>
                        </div>
                      </td>
                      <td>{row.sectorLabel}</td>
                      <td className="cm-tbl-name">{row.name}</td>
                      <td>
                        <span className={`cm-tbl-code ${row.isPending ? 'is-pending' : ''}`}>
                          {row.code}
                        </span>
                      </td>
                      <td>{row.packaging}</td>
                      <td>{row.qty}</td>
                      <td className="cm-tbl-notes">{row.notes}</td>
                      <td className="is-center">☐</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {counter.notes && (
            <div className="cm-notes-strip">
              <strong>📌 Diretriz Operacional:</strong> {counter.notes}
            </div>
          )}

          <footer className="cm-sign-footer">
            <div className="cm-sign-col">
              <span className="cm-sign-line" />
              <strong>Encarregado de Açougue</strong>
              <small>Conferência de cortes &amp; acrílicos</small>
            </div>
            <div className="cm-sign-col">
              <span className="cm-sign-line" />
              <strong>Perecíveis</strong>
              <small>Auditoria de exposição &amp; FIFO</small>
            </div>
            <div className="cm-sign-col">
              <span className="cm-sign-line" />
              <strong>Gerente da Loja (G1)</strong>
              <small>Aprovação final do padrão</small>
            </div>
          </footer>
        </>
      )}
    </div>
  );
};
