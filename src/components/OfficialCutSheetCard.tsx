import React, { useMemo, useState } from 'react';
import { CutOrientation, CutProtein, CutSheetItem, PhotoFitMode, PhotoState } from '../types';
import {
  applyTraySelectionToSheet,
  formatKgLabel,
  formatTrayTareDetail,
  TRAY_TARE_OPTIONS,
} from '../utils/cutSheets';
import {
  applyPhotoStateToCutSheet,
  centerPhotoTransform,
  compressImageFile,
  cutSheetToPhotoState,
  rotatePhotoState,
} from '../utils/photoUtils';
import { BookPhotoControlBar, InteractivePhotoViewport } from './BookPhotoControls';

interface OfficialCutSheetCardProps {
  sheet: CutSheetItem;
  index: number;
  total: number;
  crestSrc?: string | null;
  onChange: (next: CutSheetItem) => void;
  onMove: (index: number, delta: -1 | 1) => void;
  onDuplicate: (sheet: CutSheetItem) => void;
  onDelete: (id: string) => void;
  onNotify: (msg: string) => void;
}

const BARCODE_BARS = [
  3, 1.5, 2, 1.5, 4, 1.5, 1.5, 3, 2, 1.5, 3.5, 1.5, 2, 1.5, 4, 1.5, 2, 2.5, 1.5, 3, 1.5, 2, 3.5,
  1.5, 1.5, 2.5, 3, 1.5, 2, 1.5, 3,
];

const AdonaiLionEmblem: React.FC = () => (
  <svg
    viewBox="0 0 100 100"
    className="cut-sheet-lion-svg"
    aria-hidden="true"
  >
    <circle cx="50" cy="50" r="45" fill="none" stroke="#ffffff" strokeWidth="4.2" />
    <circle cx="50" cy="50" r="38" fill="none" stroke="#ffffff" strokeWidth="1.6" strokeDasharray="4 2" opacity="0.45" />
    {/* Mane */}
    <path
      d="M27 72 C19 60 19 42 30 29 C38 20 53 16 67 23 C79 30 82 47 74 63 C69 72 60 79 49 82 C40 84 32 79 27 72 Z"
      fill="#ffffff"
    />
    {/* Navy profile silhouette cut inside mane */}
    <path
      d="M52 25 C41 25 34 32 33 41 C31 45 27 48 27 52 C27 55 31 56 34 57 C35 61 32 65 34 68 C37 71 42 70 46 67 C50 70 55 72 60 72 C57 67 57 62 61 57 C65 53 68 48 66 41 C65 33 59 25 52 25 Z"
      fill="#072253"
    />
    {/* Crown hair tufts & eye */}
    <path
      d="M44 29 L48 22 L53 28 L59 23 L60 31 Z"
      fill="#ffffff"
    />
    <circle cx="42" cy="43" r="2.6" fill="#ffffff" />
    <path d="M32 52 Q38 54 43 51" stroke="#ffffff" strokeWidth="2.4" strokeLinecap="round" fill="none" />
  </svg>
);

function renderMeatMedallions(orientation: CutOrientation, count: number) {
  const safeCount = Math.max(1, Math.min(6, count || 2));

  if (orientation === 'ground') {
    return (
      <g>
        <rect x="64" y="34" width="332" height="198" rx="34" fill="#c4383d" />
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <path
            key={i}
            d={`M82 ${58 + i * 28} Q150 ${46 + i * 28} 230 ${58 + i * 28} T378 ${58 + i * 28}`}
            fill="none"
            stroke="#e0676b"
            strokeWidth="5"
            strokeLinecap="round"
            opacity="0.65"
          />
        ))}
      </g>
    );
  }

  if (orientation === 'cubes') {
    const coords = [
      [88, 52],
      [172, 46],
      [256, 54],
      [330, 50],
      [80, 114],
      [164, 112],
      [246, 116],
      [326, 112],
      [94, 174],
      [180, 172],
      [264, 176],
      [334, 170],
    ];
    return (
      <g>
        {coords.map(([cx, cy], idx) => (
          <rect
            key={idx}
            x={cx}
            y={cy}
            width="62"
            height="46"
            rx="14"
            fill={idx % 2 === 0 ? '#be373b' : '#b22e33'}
            stroke="#e27175"
            strokeWidth="2"
          />
        ))}
      </g>
    );
  }

  if (orientation === 'piece') {
    return (
      <g>
        <rect
          x="74"
          y="42"
          width="312"
          height="180"
          rx="58"
          fill="#bc3438"
          stroke="#e5777a"
          strokeWidth="3"
        />
        <path
          d="M110 72 C170 55, 290 55, 345 78"
          fill="none"
          stroke="#f8d7da"
          strokeWidth="7"
          strokeLinecap="round"
          opacity="0.55"
        />
      </g>
    );
  }

  if (orientation === 'medallions') {
    const coordsByCount: Record<number, { r: number; pts: Array<[number, number]> }> = {
      1: { r: 64, pts: [[230, 134]] },
      2: { r: 54, pts: [[160, 134], [300, 134]] },
      3: { r: 46, pts: [[124, 134], [230, 134], [336, 134]] },
      4: { r: 43, pts: [[166, 82], [294, 82], [166, 186], [294, 186]] },
      5: {
        r: 40,
        pts: [
          [172, 70],
          [288, 70],
          [230, 134],
          [172, 198],
          [288, 198],
        ],
      },
      6: {
        r: 39,
        pts: [
          [130, 82],
          [230, 82],
          [330, 82],
          [130, 186],
          [230, 186],
          [330, 186],
        ],
      },
    };
    const preset = coordsByCount[safeCount] || coordsByCount[5];
    const rx = preset.r * 1.05;
    const ry = preset.r * 0.96;
    return (
      <g>
        {preset.pts.map(([cx, cy], idx) => (
          <g key={idx}>
            <ellipse cx={cx} cy={cy + 4} rx={rx} ry={ry} fill="#7f1d22" />
            <ellipse
              cx={cx}
              cy={cy}
              rx={rx}
              ry={ry}
              fill="#be373b"
              stroke="#e9b2b4"
              strokeWidth="2.2"
            />
            <ellipse
              cx={cx - rx * 0.14}
              cy={cy - ry * 0.12}
              rx={rx * 0.56}
              ry={ry * 0.48}
              fill="#d85b5f"
              opacity="0.3"
            />
            <path
              d={`M${cx - rx * 0.42} ${cy + ry * 0.14} Q${cx} ${cy - ry * 0.28} ${cx + rx * 0.42} ${cy + ry * 0.08}`}
              fill="none"
              stroke="#f6d5d7"
              strokeWidth="2.4"
              strokeLinecap="round"
              opacity="0.28"
            />
          </g>
        ))}
      </g>
    );
  }

  if (orientation === 'horizontal') {
    const innerTop = 32;
    const innerH = 204;
    const gap = 8;
    const ry = Math.min(44, (innerH - gap * (safeCount - 1)) / (safeCount * 2));
    const step = innerH / safeCount;
    return (
      <g>
        {Array.from({ length: safeCount }).map((_, idx) => {
          const cy = innerTop + step * idx + step / 2;
          return (
            <g key={idx}>
              <ellipse cx="230" cy={cy} rx="164" ry={ry} fill="#be373b" />
              <ellipse
                cx="230"
                cy={cy - ry * 0.25}
                rx="132"
                ry={Math.max(4, ry * 0.28)}
                fill="#d85b5f"
                opacity="0.35"
              />
            </g>
          );
        })}
      </g>
    );
  }

  // Default: 'vertical' (like Ancho 2 vertical, Contrafilé 3 vertical, Baby Beef 3 vertical)
  const innerLeft = 58;
  const innerW = 344;
  const step = innerW / safeCount;
  const rx = Math.min(72, step * 0.45);
  return (
    <g>
      {Array.from({ length: safeCount }).map((_, idx) => {
        const cx = innerLeft + step * idx + step / 2;
        return (
          <g key={idx}>
            <ellipse cx={cx} cy="134" rx={rx} ry="98" fill="#be373b" />
            <ellipse
              cx={cx - rx * 0.2}
              cy="126"
              rx={Math.max(8, rx * 0.35)}
              ry="70"
              fill="#d85b5f"
              opacity="0.32"
            />
          </g>
        );
      })}
    </g>
  );
}

export const OfficialCutSheetCard: React.FC<OfficialCutSheetCardProps> = ({
  sheet,
  index,
  total,
  crestSrc,
  onChange,
  onMove,
  onDuplicate,
  onDelete,
  onNotify,
}) => {
  const [editing, setEditing] = useState(false);
  const [uploading, setUploading] = useState(false);

  const barcodeXPositions = useMemo(() => {
    const items: Array<{ x: number; w: number }> = [];
    let cursor = 0;
    BARCODE_BARS.forEach((w, idx) => {
      items.push({ x: cursor, w });
      cursor += w + (idx % 3 === 0 ? 2.4 : 1.7);
    });
    return items;
  }, []);

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploading(true);
    try {
      const compressed = await compressImageFile(file, 1100, 0.85);
      onChange({
        ...sheet,
        photoSrc: compressed,
        photoX: 0,
        photoY: 0,
        photoZoom: 1,
        photoStretchX: 1,
        photoStretchY: 1,
        photoRot90: 0,
        photoTilt: 0,
        photoFit: 'cover',
      });
      onNotify(`📷 Foto aplicada na ficha ${sheet.name}!`);
    } catch {
      onNotify('❌ Não foi possível processar a foto do corte.');
    } finally {
      setUploading(false);
    }
  };

  const cutPhotoState = useMemo(() => cutSheetToPhotoState(sheet), [sheet]);

  const handleCutPhotoStateChange = (nextPhoto: PhotoState) => {
    onChange(applyPhotoStateToCutSheet(sheet, nextPhoto));
  };

  const handleTrayChange = (nextSelection: string) => {
    const [rawTray, rawTareStr] = nextSelection.split('|');
    const customTare = rawTareStr ? Number(rawTareStr) : undefined;
    onChange(applyTraySelectionToSheet(sheet, rawTray, customTare));
  };

  const handleUnitOrCountChange = (nextUnitG: number, nextCount: number, nextUnitLabel: string) => {
    const safeUnit = Math.max(0, Math.round(nextUnitG));
    const safeCount = Math.max(0, Math.min(12, Math.round(nextCount)));
    const netWeightG = safeCount > 0 ? safeUnit * safeCount : sheet.netWeightG;
    const grossWeightG = netWeightG + (sheet.tareG || 0);
    const effectiveOri =
      !sheet.orientationManual &&
      /MEDALH/i.test(sheet.name) &&
      (sheet.orientation === 'horizontal' || sheet.orientation === 'vertical')
        ? 'medallions'
        : sheet.orientation;
    const unitPrefix =
      effectiveOri === 'medallions'
        ? 'Medalhão'
        : effectiveOri === 'ground'
          ? 'Porção moída'
          : effectiveOri === 'cubes'
            ? 'Cubos / preparo'
            : effectiveOri === 'piece'
              ? 'Peça'
              : 'Bife';

    onChange({
      ...sheet,
      unitWeightG: safeUnit,
      pieceCount: safeCount,
      pieceUnitLabel: nextUnitLabel,
      netWeightG,
      grossWeightG,
      unitSpecLabel:
        safeUnit > 0 ? `${unitPrefix}: máx. ${safeUnit} g por unidade` : sheet.unitSpecLabel,
    });
  };

  const handleNetChange = (nextNet: number) => {
    const safeNet = Math.max(0, nextNet);
    onChange({
      ...sheet,
      netWeightG: safeNet,
      grossWeightG: safeNet + (sheet.tareG || 0),
    });
  };

  const handleTareChange = (nextTare: number) => {
    const safeTare = Math.max(0, Math.round(nextTare));
    onChange({
      ...sheet,
      tareG: safeTare,
      grossWeightG: (sheet.netWeightG || 0) + safeTare,
      tareDetail: formatTrayTareDetail(sheet.trayCode, safeTare),
    });
  };

  const effectiveOrientation: CutOrientation =
    !sheet.orientationManual &&
    /MEDALH/i.test(sheet.name) &&
    (sheet.orientation === 'horizontal' || sheet.orientation === 'vertical')
      ? 'medallions'
      : sheet.orientation;
  const traySelectValue =
    (sheet.trayCode === 'B-3' || sheet.trayCode === 'B-4') && sheet.tareG === 12
      ? `${sheet.trayCode}|12`
      : sheet.trayCode;
  const tarePresetChoices = TRAY_TARE_OPTIONS[sheet.trayCode] || [];

  // Split tareDetail nicely if it has parenthetical breakdown
  const tareMatch = sheet.tareDetail.match(/^([^(]+)(\(.+\))$/);
  const tareMain = tareMatch ? tareMatch[1].trim() : sheet.tareDetail;
  const tareParen = tareMatch ? tareMatch[2].trim() : '';

  const cutTitleForLabel =
    sheet.name.length > 18 ? `${sheet.name.slice(0, 17).trim()}.` : sheet.name;
  const cutLabelLine = `${cutTitleForLabel} ${sheet.code || '---'}`;
  const labelTitleFontSize =
    cutLabelLine.length > 22 ? 8.2 : cutLabelLine.length > 18 ? 9.1 : 10.2;
  const kgText = formatKgLabel(sheet.netWeightG);

  return (
    <article
      className="cut-sheet-page"
      data-testid={`cut-sheet-${sheet.code || sheet.id}`}
    >
      {/* Card Management Bar (hidden on Print/PDF) */}
      <div className="cut-sheet-admin-bar no-print">
        <div className="cut-sheet-admin-meta">
          <span className="cut-sheet-index-pill">
            Ficha {index + 1}/{total}
          </span>
          <span className="cut-sheet-protein-pill">{sheet.protein}</span>
          <span className={`tray-badge ${sheet.trayCode}`}>{sheet.trayCode}</span>
          <span className="cut-sheet-tare-pill">Tara {sheet.tareG}g</span>
        </div>
        <div className="cut-sheet-admin-actions">
          <label className="btn btn-green" style={{ cursor: 'pointer' }}>
            {uploading ? '⏳ Enviando...' : sheet.photoSrc ? '📷 Trocar Foto' : '📷 Foto Real'}
            <input type="file" accept="image/*" hidden onChange={(e) => void handlePhotoUpload(e)} />
          </label>
          {sheet.photoSrc && (
            <button
              type="button"
              className="btn"
              onClick={() =>
                onChange({
                  ...sheet,
                  photoSrc: null,
                  photoX: 0,
                  photoY: 0,
                  photoZoom: 1,
                  photoStretchX: 1,
                  photoStretchY: 1,
                  photoRot90: 0,
                  photoTilt: 0,
                  photoFit: 'cover',
                })
              }
              title="Remover foto carregada"
            >
              🧹 Limpar Foto
            </button>
          )}
          <button
            type="button"
            className={`btn ${editing ? 'btn-gold' : ''}`}
            onClick={() => setEditing((v) => !v)}
          >
            {editing ? '✅ Fechar Edição' : '✏️ Editar Ficha'}
          </button>
          <button
            type="button"
            className="btn"
            disabled={index === 0}
            onClick={() => onMove(index, -1)}
            title="Mover para cima"
            aria-label={`Mover ficha ${sheet.name} para cima`}
          >
            ⬆️
          </button>
          <button
            type="button"
            className="btn"
            disabled={index === total - 1}
            onClick={() => onMove(index, 1)}
            title="Mover para baixo"
            aria-label={`Mover ficha ${sheet.name} para baixo`}
          >
            ⬇️
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => onDuplicate(sheet)}
            title="Duplicar ficha"
            aria-label={`Duplicar ficha ${sheet.name}`}
          >
            📑
          </button>
          <button
            type="button"
            className="btn btn-red"
            onClick={() => onDelete(sheet.id)}
            title="Remover ficha deste álbum"
            aria-label={`Remover ficha ${sheet.name} deste álbum`}
          >
            🗑️
          </button>
        </div>
      </div>

      {/* Inline Editor Drawer (hidden on Print/PDF) */}
      {editing && (
        <div className="cut-sheet-editor no-print">
          <div className="cut-sheet-editor-grid">
            <label>
              Nome do Corte
              <input
                type="text"
                value={sheet.name}
                onChange={(e) => onChange({ ...sheet, name: e.target.value.toUpperCase() })}
              />
            </label>
            <label>
              Código Balança
              <input
                type="text"
                value={sheet.code}
                onChange={(e) => onChange({ ...sheet, code: e.target.value })}
              />
            </label>
            <label>
              Proteína
              <select
                value={sheet.protein}
                onChange={(e) => onChange({ ...sheet, protein: e.target.value as CutProtein })}
              >
                <option value="Bovinos">🐂 Bovinos</option>
                <option value="Suínos">🐷 Suínos</option>
                <option value="Aves">🐔 Aves</option>
                <option value="Peixes/Outros">🐟 Peixes/Outros</option>
              </select>
            </label>
            <label>
              Tipo de Embalagem / Bandeja
              <select
                value={traySelectValue}
                onChange={(e) => handleTrayChange(e.target.value)}
              >
                <option value="B-3">Bandeja B3 (Tara 14g — padrão)</option>
                <option value="B-3|12">Bandeja B3 (Tara 12g)</option>
                <option value="B-2">Bandeja B2 (Tara 10g)</option>
                <option value="B-4">Bandeja B4 (Tara 18g — padrão)</option>
                <option value="B-4|12">Bandeja B4 (Tara 12g)</option>
                <option value="ATM">Bandeja ATM (Tara 26g)</option>
                <option value="VÁC">Embalagem Vácuo (Tara 18g)</option>
                <option value="PCT">Pacote PCT (Tara 15g)</option>
                <option value="KIT">Kit Especial (Tara 35g)</option>
              </select>
            </label>
            <label>
              Etiqueta da Bandeja (Badge)
              <input
                type="text"
                value={sheet.trayBadgeLabel}
                onChange={(e) => onChange({ ...sheet, trayBadgeLabel: e.target.value.toUpperCase() })}
              />
            </label>
            <label>
              Disposição no Diagrama
              <select
                value={effectiveOrientation}
                onChange={(e) =>
                  onChange({
                    ...sheet,
                    orientation: e.target.value as CutOrientation,
                    orientationManual: true,
                  })
                }
              >
                <option value="medallions">Medalhões Arredondados (ex: Alcatra, Mignon)</option>
                <option value="vertical">Cortes Verticais (ex: Ancho, Contrafilé)</option>
                <option value="horizontal">Cortes Horizontais (ex: Chorizo, Bife Alcatra)</option>
                <option value="cubes">Cubos / Picados</option>
                <option value="ground">Moída / Desfiada</option>
                <option value="piece">Peça Inteira</option>
              </select>
            </label>
            <label>
              Peso Máx. por Unidade (g)
              <input
                type="number"
                min={0}
                value={sheet.unitWeightG}
                onChange={(e) =>
                  handleUnitOrCountChange(
                    Number(e.target.value) || 0,
                    sheet.pieceCount,
                    sheet.pieceUnitLabel
                  )
                }
              />
            </label>
            <label>
              Qtd. Cortes na Bandeja
              <input
                type="number"
                min={0}
                max={12}
                value={sheet.pieceCount}
                onChange={(e) =>
                  handleUnitOrCountChange(
                    sheet.unitWeightG,
                    Number(e.target.value) || 0,
                    sheet.pieceUnitLabel
                  )
                }
              />
            </label>
            <label>
              Rótulo da Unidade
              <input
                type="text"
                value={sheet.pieceUnitLabel}
                onChange={(e) => onChange({ ...sheet, pieceUnitLabel: e.target.value })}
              />
            </label>
            <label>
              Peso Líquido Máx. (g)
              <input
                type="number"
                min={0}
                value={sheet.netWeightG}
                onChange={(e) => handleNetChange(Number(e.target.value) || 0)}
              />
            </label>
            <label>
              Tara Padrão (g)
              <div className="cut-sheet-tare-input-row">
                <input
                  type="number"
                  min={0}
                  value={sheet.tareG}
                  onChange={(e) => handleTareChange(Number(e.target.value) || 0)}
                />
                {tarePresetChoices.length > 1 && (
                  <div className="cut-sheet-tare-presets">
                    {tarePresetChoices.map((g) => (
                      <button
                        key={g}
                        type="button"
                        className={`cut-sheet-tare-chip ${sheet.tareG === g ? 'is-active' : ''}`}
                        onClick={() => handleTareChange(g)}
                      >
                        {g}g
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </label>
            <label>
              Peso Bruto Máx. (g)
              <input
                type="number"
                min={0}
                value={sheet.grossWeightG}
                onChange={(e) =>
                  onChange({ ...sheet, grossWeightG: Number(e.target.value) || 0 })
                }
              />
            </label>
            <label>
              Espessura (Opcional)
              <input
                type="text"
                placeholder="Ex: 2,5 cm"
                value={sheet.thickness || ''}
                onChange={(e) => onChange({ ...sheet, thickness: e.target.value })}
              />
            </label>
            <label className="is-wide">
              Linha Descritiva do Corte
              <input
                type="text"
                value={sheet.unitSpecLabel}
                onChange={(e) => onChange({ ...sheet, unitSpecLabel: e.target.value })}
              />
            </label>
            <label className="is-wide">
              Instrução de Filme PVC / Selagem
              <input
                type="text"
                value={sheet.filmInstruction}
                onChange={(e) => onChange({ ...sheet, filmInstruction: e.target.value })}
              />
            </label>
            <label className="is-wide">
              Detalhamento da Tara
              <input
                type="text"
                value={sheet.tareDetail}
                onChange={(e) => onChange({ ...sheet, tareDetail: e.target.value })}
              />
            </label>
            {sheet.photoSrc && (
              <>
                <label>
                  Zoom da Foto ({Math.round((sheet.photoZoom || 1) * 100)}%)
                  <input
                    type="range"
                    min={0.4}
                    max={2.5}
                    step={0.05}
                    value={sheet.photoZoom || 1}
                    onChange={(e) =>
                      onChange({ ...sheet, photoZoom: parseFloat(e.target.value) || 1 })
                    }
                  />
                </label>
                <label>
                  Encaixe da Foto
                  <select
                    value={sheet.photoFit || 'cover'}
                    onChange={(e) =>
                      onChange({ ...sheet, photoFit: e.target.value as PhotoFitMode })
                    }
                  >
                    <option value="cover">Preencher (Cobrir)</option>
                    <option value="contain">Mostrar Inteira</option>
                    <option value="fill">Esticar na Moldura</option>
                  </select>
                </label>
                <div className="cut-sheet-photo-edit-actions">
                  <span>Rotação &amp; Posição</span>
                  <div>
                    <button
                      type="button"
                      className="btn"
                      onClick={() => handleCutPhotoStateChange(rotatePhotoState(cutPhotoState, -90))}
                    >
                      ↺90°
                    </button>
                    <button
                      type="button"
                      className="btn"
                      onClick={() => handleCutPhotoStateChange(rotatePhotoState(cutPhotoState, 90))}
                    >
                      ↻90°
                    </button>
                    <button
                      type="button"
                      className="btn"
                      onClick={() => handleCutPhotoStateChange(centerPhotoTransform(cutPhotoState))}
                    >
                      🎯 Centralizar
                    </button>
                  </div>
                </div>
              </>
            )}
            <label className={sheet.photoSrc ? '' : 'is-wide'}>
              Nota Técnica / Preparo (opcional)
              <input
                type="text"
                placeholder="Ex: Capa de gordura uniforme, alinhamento vertical..."
                value={sheet.preparationNote || ''}
                onChange={(e) => onChange({ ...sheet, preparationNote: e.target.value })}
              />
            </label>
          </div>
        </div>
      )}

      {/* ==================== OFFICIAL ADONAI SHEET LAYOUT ==================== */}
      <div className="cut-sheet-paper">
        {/* Top Navy Header with Red Divider */}
        <header className="cut-sheet-banner">
          <div className="cut-sheet-brand-left">
            <div className="cut-sheet-crest-wrap">
              {crestSrc ? (
                <img src={crestSrc} alt="Brasão Adonai" className="cut-sheet-custom-crest" />
              ) : (
                <AdonaiLionEmblem />
              )}
            </div>
            <div className="cut-sheet-brand-text">
              <strong>ADONAI</strong>
              <span>SUPERMERCADO</span>
            </div>
          </div>
          <div className="cut-sheet-brand-divider" aria-hidden="true" />
          <div className="cut-sheet-brand-slogan">
            Qualidade em{' '}
            <br />
            tudo que você{' '}
            <br />
            precisa!
          </div>
        </header>
        <div className="cut-sheet-red-rule" />

        {/* Body Content */}
        <div className="cut-sheet-body">
          {/* Hero: Photo Left + Technical Cut Specs Right */}
          <div className="cut-sheet-hero">
            <div className="cut-sheet-photo-col">
              {sheet.photoSrc ? (
                <InteractivePhotoViewport
                  photo={cutPhotoState}
                  alt={sheet.name}
                  className="cut-sheet-photo-frame has-photo"
                  onChangePhoto={handleCutPhotoStateChange}
                  onNotify={onNotify}
                />
              ) : (
                <div className="cut-sheet-photo-frame">
                  <div className="cut-sheet-photo-fallback" aria-label="Prévia esquemática do corte">
                    <svg viewBox="0 0 460 268" className="cut-sheet-preview-tray-svg">
                      <rect x="26" y="16" width="408" height="236" rx="28" fill="#525252" />
                      <rect x="44" y="30" width="372" height="208" rx="20" fill="#3a3a3a" />
                      {renderMeatMedallions(effectiveOrientation, sheet.pieceCount)}
                    </svg>
                    <label className="cut-sheet-photo-cta no-print">
                      📷 Carregar foto real da bandeja
                      <input
                        type="file"
                        accept="image/*"
                        hidden
                        onChange={(e) => void handlePhotoUpload(e)}
                      />
                    </label>
                  </div>
                </div>
              )}
              {sheet.photoSrc && (
                <BookPhotoControlBar
                  label={`ficha ${sheet.name}`}
                  photo={cutPhotoState}
                  compact
                  onChangePhoto={handleCutPhotoStateChange}
                  onNotify={onNotify}
                />
              )}
            </div>

            <div className="cut-sheet-specs">
              <h2 className="cut-sheet-title">{sheet.name}</h2>
              <div className="cut-sheet-tray-pill">{sheet.trayBadgeLabel}</div>

              <div className="cut-sheet-spec-lines">
                {sheet.unitSpecLabel && <p>{sheet.unitSpecLabel}</p>}
                <p>
                  Bandeja: máx. {sheet.netWeightG} g líquido
                  {sheet.pieceCount > 0 ? ` (${sheet.pieceCount} ${sheet.pieceUnitLabel})` : ''}
                </p>
                <p>
                  Tara: {sheet.tareG} g&nbsp;&nbsp;&nbsp;Bruto: máx. {sheet.grossWeightG} g
                </p>
                {sheet.thickness && <p>Espessura: {sheet.thickness}</p>}
                <p className="cut-sheet-code-line">
                  Código: <strong>{sheet.code || '---'}</strong>
                </p>
              </div>
            </div>
          </div>

          {/* Assembly Section */}
          <section className="cut-sheet-assembly">
            <h3 className="cut-sheet-assembly-title">
              MONTAGEM DA {sheet.trayBadgeLabel}
            </h3>

            {/* Callouts + Arrows */}
            <div className="cut-sheet-callouts">
              <div className="cut-sheet-callout is-left">
                <strong>{sheet.sealTitle}</strong>
                <span>{sheet.sealPos}</span>
                <svg viewBox="0 0 24 44" className="cut-sheet-arrow-down" aria-hidden="true">
                  <line x1="12" y1="2" x2="12" y2="38" stroke="#072253" strokeWidth="2.2" />
                  <polyline
                    points="6,31 12,39 18,31"
                    fill="none"
                    stroke="#072253"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </div>

              <div className="cut-sheet-callout is-right">
                <strong>{sheet.labelTitle}</strong>
                <span>{sheet.labelPos}</span>
                <svg viewBox="0 0 24 44" className="cut-sheet-arrow-down" aria-hidden="true">
                  <line x1="12" y1="2" x2="12" y2="38" stroke="#072253" strokeWidth="2.2" />
                  <polyline
                    points="6,31 12,39 18,31"
                    fill="none"
                    stroke="#072253"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </div>
            </div>

            {/* Tray Assembly Diagram SVG */}
            <div className="cut-sheet-diagram-wrap">
              <svg
                viewBox="0 0 460 272"
                className="cut-sheet-diagram-svg"
                role="img"
                aria-label={`Diagrama de montagem ${sheet.trayBadgeLabel} - ${sheet.name}`}
              >
                {/* Tray outer shadow & body */}
                <rect x="20" y="6" width="420" height="256" rx="30" fill="#464646" />
                <rect x="34" y="18" width="392" height="232" rx="22" fill="#3b3b3b" />

                {/* Meat Cuts Inside Tray */}
                {renderMeatMedallions(effectiveOrientation, sheet.pieceCount)}

                {/* Top-Left Boutique Seal */}
                <g transform="translate(88, 66)">
                  <circle cx="0" cy="0" r="46" fill="#c81e24" />
                  <circle cx="0" cy="0" r="40" fill="#072253" stroke="#e11d25" strokeWidth="2" />
                  <text
                    x="0"
                    y="-11"
                    textAnchor="middle"
                    fill="#ffffff"
                    fontSize="10.2"
                    fontWeight="800"
                    fontFamily="Inter, Arial, sans-serif"
                  >
                    BOUTIQUE
                  </text>
                  <text
                    x="0"
                    y="3"
                    textAnchor="middle"
                    fill="#ffffff"
                    fontSize="10.2"
                    fontWeight="800"
                    fontFamily="Inter, Arial, sans-serif"
                  >
                    DE CARNES
                  </text>
                  <text
                    x="0"
                    y="17"
                    textAnchor="middle"
                    fill="#ffffff"
                    fontSize="10.2"
                    fontWeight="900"
                    fontFamily="Inter, Arial, sans-serif"
                  >
                    ADONAI
                  </text>
                </g>

                {/* Top-Right Price & Scale Label */}
                <g transform="translate(242, 22)">
                  <rect x="0" y="0" width="176" height="122" rx="8" fill="#ffffff" />
                  <path
                    d="M0 8 C0 3.5 3.5 0 8 0 L168 0 C172.5 0 176 3.5 176 8 L176 26 L0 26 Z"
                    fill="#d61f26"
                  />
                  <text
                    x="88"
                    y="17"
                    textAnchor="middle"
                    fill="#ffffff"
                    fontSize="10.5"
                    fontWeight="900"
                    fontFamily="Inter, Arial, sans-serif"
                  >
                    AÇOUGUE ADONAI
                  </text>
                  <text
                    x="11"
                    y="42"
                    fill="#0f172a"
                    fontSize={labelTitleFontSize}
                    fontWeight="900"
                    fontFamily="Inter, Arial, sans-serif"
                  >
                    {cutLabelLine}
                  </text>
                  <text
                    x="11"
                    y="56"
                    fill="#1e293b"
                    fontSize="10"
                    fontWeight="700"
                    fontFamily="Inter, Arial, sans-serif"
                  >
                    Líq. {kgText}
                  </text>
                  <text
                    x="11"
                    y="71"
                    fill="#0f172a"
                    fontSize="10.5"
                    fontWeight="900"
                    fontFamily="Inter, Arial, sans-serif"
                  >
                    Total R$ _______
                  </text>
                  {/* Crisp Barcode */}
                  <g transform="translate(14, 82)">
                    {barcodeXPositions.map((bar, bIdx) => (
                      <rect
                        key={bIdx}
                        x={bar.x * 1.15}
                        y="0"
                        width={bar.w}
                        height="26"
                        fill="#0f172a"
                      />
                    ))}
                  </g>
                </g>

                {/* Diagonal Glossy PVC Film Sheen */}
                <polygon
                  points="322,12 344,12 414,254 392,254"
                  fill="#ffffff"
                  opacity="0.16"
                />
                <polygon
                  points="356,12 368,12 428,254 418,254"
                  fill="#ffffff"
                  opacity="0.11"
                />
              </svg>
            </div>

            {/* Bottom Arrow + Film & Tare Notes */}
            <div className="cut-sheet-footer-note">
              <svg viewBox="0 0 24 34" className="cut-sheet-arrow-up" aria-hidden="true">
                <line x1="12" y1="32" x2="12" y2="5" stroke="#072253" strokeWidth="2.2" />
                <polyline
                  points="6,12 12,4 18,12"
                  fill="none"
                  stroke="#072253"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              <p className="cut-sheet-film-line">{sheet.filmInstruction}</p>
              <p className="cut-sheet-tare-line">
                <strong>{tareMain}</strong>
                {tareParen && <span> {tareParen}</span>}
              </p>
            </div>
          </section>
        </div>
      </div>
    </article>
  );
};
