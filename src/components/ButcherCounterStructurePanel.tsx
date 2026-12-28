import React, { useEffect, useMemo, useState } from 'react';
import { ButcherCounterData, ButcherCounterLateralSide } from '../types';
import {
  addCounterAcrylicSection,
  addCounterAerialBay,
  addCounterLateralModule,
  addCounterModule,
  applyCounterLateralSidePreset,
  clampAcrylicWidthCm,
  cloneButcherCounter,
  COUNTER_ACRYLIC_WIDTH_PRESETS,
  COUNTER_SECTOR_COLORS,
  createCounterPreset25,
  createCounterPreset36,
  duplicateCounterModule,
  getCounterLateralSideMode,
  getLowerAcrylicSections,
  MAX_COUNTER_ACRYLIC_SECTIONS,
  MAX_COUNTER_AERIAL_BAYS,
  MAX_COUNTER_COLS,
  MAX_COUNTER_LATERAL_MODULES,
  MAX_COUNTER_MODULES,
  MAX_COUNTER_ROWS,
  MAX_COUNTER_SCALES,
  MIN_COUNTER_COLS,
  MIN_COUNTER_MODULES,
  MIN_COUNTER_ROWS,
  MIN_COUNTER_SCALES,
  normalizeLateralSide,
  removeCounterAcrylicSection,
  removeCounterAerialBay,
  removeCounterLateralModule,
  removeCounterModule,
  updateCounterAcrylicSection,
  updateCounterAerialBayTitle,
  updateCounterCorner,
  updateCounterLateralModule,
  updateCounterLowerAcrylic,
  updateCounterMeta,
  updateCounterModule,
} from '../utils/butcherCounter';

interface ButcherCounterStructurePanelProps {
  counter: ButcherCounterData;
  onApply: (next: ButcherCounterData) => void;
  onClose: () => void;
}

export const ButcherCounterStructurePanel: React.FC<ButcherCounterStructurePanelProps> = ({
  counter,
  onApply,
  onClose,
}) => {
  const [draft, setDraft] = useState<ButcherCounterData>(() => cloneButcherCounter(counter));

  useEffect(() => {
    setDraft(cloneButcherCounter(counter));
  }, [counter]);

  const isDirty = useMemo(
    () => JSON.stringify(draft) !== JSON.stringify(counter),
    [draft, counter]
  );

  const lowerAcrylic = draft.lowerAcrylic;
  const acrylicEnabled = lowerAcrylic ? lowerAcrylic.enabled : true;
  const acrylicSections = getLowerAcrylicSections(draft);
  const sideModules = draft.corner.sideModules || [];
  const lateralSideMode = getCounterLateralSideMode(draft);
  const primaryCornerSide = normalizeLateralSide(draft.corner.side, 'right');
  const lateralSideMode = getCounterLateralSideMode(draft);
  const primaryCornerSide = normalizeLateralSide(draft.corner.side, 'right');

  const handleDiscard = () => {
    setDraft(cloneButcherCounter(counter));
  };

  const handleApply = () => {
    onApply(cloneButcherCounter(draft));
  };

  return (
    <section
      className="counter-config-panel no-print"
      data-testid="counter-structure-panel"
      aria-label="Configurações da estrutura do balcão"
    >
      <div className="counter-cfg-top-bar">
        <div>
          <strong>⚙️ Estrutura Completa do Balcão</strong>
          <small>
            Ajuste módulos, vãos aéreos, acrílicos lado a lado e módulos laterais, depois clique em{' '}
            <strong>Aplicar Alterações</strong>.
          </small>
        </div>
        <div className="bar-group">
          <button
            type="button"
            className={`btn ${draft.preset === '36_4x3x3' ? 'btn-gold' : ''}`}
            onClick={() => setDraft(createCounterPreset36())}
          >
            Modelo 36 Band. (4×3×3)
          </button>
          <button
            type="button"
            className={`btn ${draft.preset === '25_5x5' ? 'btn-gold' : ''}`}
            onClick={() => setDraft(createCounterPreset25())}
          >
            Modelo 25 Band. (5×5)
          </button>
        </div>
      </div>

      {/* 1. Meta & Scales */}
      <div className="counter-config-grid">
        <label className="counter-cfg-field">
          <span>Título do Balcão</span>
          <input
            type="text"
            data-testid="structure-title-input"
            value={draft.title}
            onChange={(e) => setDraft((prev) => updateCounterMeta(prev, { title: e.target.value }))}
          />
        </label>
        <label className="counter-cfg-field">
          <span>Subtítulo / Observação curta</span>
          <input
            type="text"
            data-testid="structure-subtitle-input"
            value={draft.subtitle}
            onChange={(e) =>
              setDraft((prev) => updateCounterMeta(prev, { subtitle: e.target.value }))
            }
          />
        </label>
        <div className="counter-cfg-field">
          <span>Balanças Digitais (Prix)</span>
          <div className="counter-stepper">
            <button
              type="button"
              className="btn"
              disabled={draft.scalesCount <= MIN_COUNTER_SCALES}
              onClick={() =>
                setDraft((prev) => updateCounterMeta(prev, { scalesCount: prev.scalesCount - 1 }))
              }
            >
              −
            </button>
            <strong>{draft.scalesCount}</strong>
            <button
              type="button"
              className="btn"
              disabled={draft.scalesCount >= MAX_COUNTER_SCALES}
              onClick={() =>
                setDraft((prev) => updateCounterMeta(prev, { scalesCount: prev.scalesCount + 1 }))
              }
            >
              +
            </button>
          </div>
        </div>
      </div>

      {/* 2. Section visibility toggles */}
      <div className="counter-cfg-toggles">
        <label className="counter-toggle">
          <input
            type="checkbox"
            checked={draft.hasAerial}
            onChange={(e) =>
              setDraft((prev) => updateCounterMeta(prev, { hasAerial: e.target.checked }))
            }
          />
          <span>Exibir Gancheira / Expositor Aéreo</span>
        </label>
        <label className="counter-toggle">
          <input
            type="checkbox"
            checked={draft.hasTicketDispenser}
            onChange={(e) =>
              setDraft((prev) =>
                updateCounterMeta(prev, { hasTicketDispenser: e.target.checked })
              )
            }
          />
          <span>Dispensador &ldquo;Retire sua Senha&rdquo;</span>
        </label>
        <label className="counter-toggle">
          <input
            type="checkbox"
            checked={draft.corner.enabled}
            onChange={(e) =>
              setDraft((prev) => updateCounterCorner(prev, { enabled: e.target.checked }))
            }
          />
          <span>Módulo Lateral Angulado (45°)</span>
        </label>
        <label className="counter-toggle">
          <input
            type="checkbox"
            checked={draft.corner.hasTicketPanel}
            onChange={(e) =>
              setDraft((prev) =>
                updateCounterCorner(prev, { hasTicketPanel: e.target.checked })
              )
            }
          />
          <span>Painel Digital de Senha no Canto 45°</span>
        </label>
        <label className="counter-toggle">
          <input
            type="checkbox"
            checked={acrylicEnabled}
            onChange={(e) =>
              setDraft((prev) =>
                updateCounterLowerAcrylic(prev, { enabled: e.target.checked })
              )
            }
          />
          <span>Acrílicos Inferiores Lado a Lado (no Lateral 45°)</span>
        </label>
      </div>

      {/* 3. Modular Lists inside Structure (Vitrine, Acrylics, Lateral Modules, Aerial) */}
      <div className="counter-cfg-sections-grid">
        {/* Vitrine Modules */}
        <div className="counter-cfg-box">
          <div className="counter-cfg-box-hdr">
            <strong>🥩 Módulos da Vitrine ({draft.modules.length})</strong>
            <button
              type="button"
              className="btn btn-gold"
              disabled={draft.modules.length >= MAX_COUNTER_MODULES}
              onClick={() => setDraft((prev) => addCounterModule(prev))}
            >
              + Módulo
            </button>
          </div>
          <div className="counter-cfg-rows">
            {draft.modules.map((m, idx) => (
              <div key={m.id} className="counter-cfg-row">
                <span className="counter-cfg-idx">M{idx + 1}</span>
                <input
                  type="text"
                  value={m.title}
                  onChange={(e) =>
                    setDraft((prev) =>
                      updateCounterModule(prev, m.id, { title: e.target.value })
                    )
                  }
                  aria-label={`Título do módulo ${idx + 1}`}
                />
                <div className="counter-cfg-mini-dims">
                  <button
                    type="button"
                    disabled={m.cols <= MIN_COUNTER_COLS}
                    onClick={() =>
                      setDraft((prev) =>
                        updateCounterModule(prev, m.id, { cols: m.cols - 1 })
                      )
                    }
                    title="Remover coluna"
                  >
                    C−
                  </button>
                  <span>{m.cols}×{m.rows}</span>
                  <button
                    type="button"
                    disabled={m.cols >= MAX_COUNTER_COLS}
                    onClick={() =>
                      setDraft((prev) =>
                        updateCounterModule(prev, m.id, { cols: m.cols + 1 })
                      )
                    }
                    title="Adicionar coluna"
                  >
                    C+
                  </button>
                  <button
                    type="button"
                    disabled={m.rows <= MIN_COUNTER_ROWS}
                    onClick={() =>
                      setDraft((prev) =>
                        updateCounterModule(prev, m.id, { rows: m.rows - 1 })
                      )
                    }
                    title="Remover fileira"
                  >
                    L−
                  </button>
                  <button
                    type="button"
                    disabled={m.rows >= MAX_COUNTER_ROWS}
                    onClick={() =>
                      setDraft((prev) =>
                        updateCounterModule(prev, m.id, { rows: m.rows + 1 })
                      )
                    }
                    title="Adicionar fileira"
                  >
                    L+
                  </button>
                </div>
                <button
                  type="button"
                  className="counter-cfg-icon-btn"
                  disabled={draft.modules.length >= MAX_COUNTER_MODULES}
                  onClick={() => setDraft((prev) => duplicateCounterModule(prev, m.id))}
                  title="Duplicar módulo"
                >
                  ⧉
                </button>
                <button
                  type="button"
                  className="counter-cfg-icon-btn is-del"
                  disabled={draft.modules.length <= MIN_COUNTER_MODULES}
                  onClick={() => setDraft((prev) => removeCounterModule(prev, m.id))}
                  title="Remover módulo"
                >
                  ×
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Lower Narrow 15-20 cm Acrylic Modules (Vertical Parameter Columns) */}
        <div className="counter-cfg-box">
          <div className="counter-cfg-box-hdr">
            <strong>🧊 Acrílicos Estreitos 15–20 cm ({acrylicSections.length})</strong>
            <button
              type="button"
              className="btn"
              disabled={acrylicSections.length >= MAX_COUNTER_ACRYLIC_SECTIONS}
              onClick={() =>
                setDraft((prev) =>
                  addCounterAcrylicSection(prev, 'Novo Acrílico', '#991b1b')
                )
              }
            >
              + Acrílico
            </button>
          </div>
          <div className="counter-cfg-rows">
            {acrylicSections.length === 0 ? (
              <div className="counter-cfg-empty">Nenhum bloco de acrílico ativo. Clique em + Acrílico.</div>
            ) : (
              acrylicSections.map((sec, idx) => (
                <div key={sec.id} className="counter-cfg-row">
                  <span className="counter-cfg-idx" style={{ backgroundColor: sec.color, color: '#fff' }}>
                    A{idx + 1}
                  </span>
                  <input
                    type="text"
                    value={sec.title}
                    onChange={(e) =>
                      setDraft((prev) =>
                        updateCounterAcrylicSection(prev, sec.id, { title: e.target.value })
                      )
                    }
                    aria-label={`Título do acrílico ${idx + 1}`}
                  />
                  <select
                    className="counter-cfg-width-select"
                    value={clampAcrylicWidthCm(sec.widthCm)}
                    onChange={(e) =>
                      setDraft((prev) =>
                        updateCounterAcrylicSection(prev, sec.id, {
                          widthCm: Number(e.target.value),
                        })
                      )
                    }
                    aria-label={`Largura em cm do acrílico ${idx + 1}`}
                  >
                    {COUNTER_ACRYLIC_WIDTH_PRESETS.map((cm) => (
                      <option key={cm} value={cm}>
                        {cm} cm
                      </option>
                    ))}
                  </select>
                  <select
                    value={sec.color}
                    onChange={(e) =>
                      setDraft((prev) =>
                        updateCounterAcrylicSection(prev, sec.id, { color: e.target.value })
                      )
                    }
                    aria-label={`Setor do acrílico ${idx + 1}`}
                  >
                    {COUNTER_SECTOR_COLORS.map((sc) => (
                      <option key={sc.color} value={sc.color}>
                        {sc.shortLabel}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    className="counter-cfg-icon-btn is-del"
                    onClick={() =>
                      setDraft((prev) => removeCounterAcrylicSection(prev, sec.id))
                    }
                    title="Remover bloco acrílico"
                  >
                    ×
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Lateral Doors (Porta 1, Porta 2... — Left, Right, or Both Sides) */}
        <div className="counter-cfg-box">
          <div className="counter-cfg-box-hdr">
            <strong>🚪 Portas Laterais ({draft.corner.enabled ? 1 + sideModules.length : 0})</strong>
            <div className="bar-group">
              <div className="counter-side-preset-group" role="group" aria-label="Disposição das portas laterais">
                <button
                  type="button"
                  className={`counter-side-quick-pill ${lateralSideMode === 'left' ? 'is-active' : ''}`}
                  onClick={() => setDraft((prev) => applyCounterLateralSidePreset(prev, 'left'))}
                >
                  ◧ Esquerda
                </button>
                <button
                  type="button"
                  className={`counter-side-quick-pill ${lateralSideMode === 'right' ? 'is-active' : ''}`}
                  onClick={() => setDraft((prev) => applyCounterLateralSidePreset(prev, 'right'))}
                >
                  ◨ Direita
                </button>
                <button
                  type="button"
                  className={`counter-side-quick-pill ${lateralSideMode === 'both' ? 'is-active' : ''}`}
                  onClick={() => setDraft((prev) => applyCounterLateralSidePreset(prev, 'both'))}
                >
                  ◫ 2 Lados
                </button>
              </div>
              <button
                type="button"
                className="btn btn-gold"
                disabled={sideModules.length >= MAX_COUNTER_LATERAL_MODULES}
                onClick={() => setDraft((prev) => addCounterLateralModule(prev, 'suinos', 'left'))}
              >
                + Porta Esq.
              </button>
              <button
                type="button"
                className="btn"
                disabled={sideModules.length >= MAX_COUNTER_LATERAL_MODULES}
                onClick={() => setDraft((prev) => addCounterLateralModule(prev, 'suinos', 'right'))}
              >
                + Porta Dir.
              </button>
            </div>
          </div>
          <div className="counter-cfg-rows">
            <div className="counter-cfg-row">
              <span className="counter-cfg-door-badge">PORTA 1</span>
              <input
                type="text"
                value={draft.corner.title}
                onChange={(e) =>
                  setDraft((prev) =>
                    updateCounterCorner(prev, { title: e.target.value })
                  )
                }
                aria-label="Título da Porta 1"
              />
              <select
                className="counter-cfg-side-select"
                value={primaryCornerSide}
                onChange={(e) =>
                  setDraft((prev) =>
                    updateCounterCorner(prev, {
                      side: e.target.value as ButcherCounterLateralSide,
                    })
                  )
                }
                aria-label="Lado da Porta 1"
              >
                <option value="left">◀ Esquerda</option>
                <option value="right">Direita ▶</option>
              </select>
              <button
                type="button"
                className="counter-cfg-icon-btn is-del"
                title={draft.corner.enabled ? 'Desativar portas laterais' : 'Ativar portas laterais'}
                onClick={() =>
                  setDraft((prev) =>
                    updateCounterCorner(prev, { enabled: !prev.corner.enabled })
                  )
                }
              >
                {draft.corner.enabled ? '×' : '+'}
              </button>
            </div>
            {sideModules.map((sm, idx) => (
              <div key={sm.id} className="counter-cfg-row">
                <span className="counter-cfg-door-badge" style={{ backgroundColor: sm.color, color: '#fff' }}>
                  PORTA {idx + 2}
                </span>
                <input
                  type="text"
                  value={sm.title}
                  onChange={(e) =>
                    setDraft((prev) =>
                      updateCounterLateralModule(prev, sm.id, { title: e.target.value })
                    )
                  }
                  aria-label={`Título da Porta ${idx + 2}`}
                />
                <select
                  className="counter-cfg-side-select"
                  value={normalizeLateralSide(sm.side, 'right')}
                  onChange={(e) =>
                    setDraft((prev) =>
                      updateCounterLateralModule(prev, sm.id, {
                        side: e.target.value as ButcherCounterLateralSide,
                      })
                    )
                  }
                  aria-label={`Lado da Porta ${idx + 2}`}
                >
                  <option value="left">◀ Esquerda</option>
                  <option value="right">Direita ▶</option>
                </select>
                <select
                  value={sm.color}
                  onChange={(e) =>
                    setDraft((prev) =>
                      updateCounterLateralModule(prev, sm.id, { color: e.target.value })
                    )
                  }
                  aria-label={`Setor da Porta ${idx + 2}`}
                >
                  {COUNTER_SECTOR_COLORS.map((sc) => (
                    <option key={sc.color} value={sc.color}>
                      {sc.shortLabel}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className="counter-cfg-icon-btn is-del"
                  onClick={() =>
                    setDraft((prev) => removeCounterLateralModule(prev, sm.id))
                  }
                  title="Remover porta lateral"
                >
                  ×
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Aerial Bays */}
        {draft.hasAerial && (
          <div className="counter-cfg-box">
            <div className="counter-cfg-box-hdr">
              <strong>🪝 Vãos do Expositor Aéreo ({draft.aerialBays.length})</strong>
              <button
                type="button"
                className="btn"
                disabled={draft.aerialBays.length >= MAX_COUNTER_AERIAL_BAYS}
                onClick={() => setDraft((prev) => addCounterAerialBay(prev))}
              >
                + Vão Aéreo
              </button>
            </div>
            <div className="counter-cfg-rows">
              {draft.aerialBays.map((b, idx) => (
                <div key={b.id} className="counter-cfg-row">
                  <span className="counter-cfg-idx">V{idx + 1}</span>
                  <input
                    type="text"
                    value={b.title}
                    onChange={(e) =>
                      setDraft((prev) =>
                        updateCounterAerialBayTitle(prev, b.id, e.target.value)
                      )
                    }
                    aria-label={`Título do vão aéreo ${idx + 1}`}
                  />
                  <button
                    type="button"
                    className="counter-cfg-icon-btn is-del"
                    disabled={draft.aerialBays.length <= 1}
                    onClick={() =>
                      setDraft((prev) => removeCounterAerialBay(prev, b.id))
                    }
                    title="Remover vão aéreo"
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Explicit Apply / Discard / Cancel Footer */}
      <div className="counter-cfg-apply-bar">
        <span className={`counter-cfg-status ${isDirty ? 'is-dirty' : ''}`}>
          {isDirty
            ? '● Alterações pendentes — clique em Aplicar para atualizar o balcão'
            : '✓ Estrutura atual sincronizada'}
        </span>
        <div className="bar-group">
          <button
            type="button"
            className="btn"
            disabled={!isDirty}
            onClick={handleDiscard}
            data-testid="structure-discard-btn"
          >
            Descartar
          </button>
          <button
            type="button"
            className="btn"
            onClick={onClose}
            data-testid="structure-cancel-btn"
          >
            Fechar
          </button>
          <button
            type="button"
            className="btn btn-gold"
            onClick={handleApply}
            data-testid="structure-apply-btn"
          >
            ✓ Aplicar Alterações
          </button>
        </div>
      </div>
    </section>
  );
};
