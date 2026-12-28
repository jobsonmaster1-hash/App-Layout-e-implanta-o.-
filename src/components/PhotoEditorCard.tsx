import React, { useEffect, useRef, useState } from 'react';
import { BoardKey, PhotoFitMode, PhotoState } from '../types';
import { clampPhotoScale, compressImageFile, computePhotoImgStyle } from '../utils/photoUtils';

interface PhotoEditorCardProps {
  boardKey: BoardKey;
  photo: PhotoState;
  colsCount: number;
  rowsCount: number;
  totMeters: string;
  slideScale: number;
  extraFramesCount?: number;
  canRemoveSection?: boolean;
  onChange: (next: PhotoState, persist?: boolean) => void;
  onAddExtraFrame?: () => void;
  onOpenStudio?: () => void;
  onRemoveSection?: () => void;
  onNotify: (msg: string) => void;
}

export const PhotoEditorCard: React.FC<PhotoEditorCardProps> = ({
  boardKey,
  photo,
  colsCount,
  rowsCount,
  totMeters,
  slideScale,
  extraFramesCount = 0,
  canRemoveSection = false,
  onChange,
  onAddExtraFrame,
  onOpenStudio,
  onRemoveSection,
  onNotify,
}) => {
  const frameRef = useRef<HTMLDivElement | null>(null);
  const [frameSize, setFrameSize] = useState<{ w: number; h: number }>({ w: 0, h: 0 });
  const [dragOffset, setDragOffset] = useState<{ x: number; y: number } | null>(null);
  const latestDragOffsetRef = useRef<{ x: number; y: number } | null>(null);
  const rafRef = useRef<number | null>(null);
  const dragRef = useRef<{
    active: boolean;
    sx: number;
    sy: number;
    ox: number;
    oy: number;
  } | null>(null);

  const latestPhotoRef = useRef(photo);
  latestPhotoRef.current = photo;

  const latestOnChangeRef = useRef(onChange);
  latestOnChangeRef.current = onChange;

  const latestScaleRef = useRef(slideScale);
  latestScaleRef.current = slideScale || 1;

  useEffect(() => {
    const el = frameRef.current;
    if (!el) return;
    const onNativeWheel = (e: WheelEvent) => {
      const curr = latestPhotoRef.current;
      if (!curr.src || curr.locked) return;
      if (e.cancelable) e.preventDefault();
      const delta = e.deltaY < 0 ? 0.08 : -0.08;
      const nextZoom = clampPhotoScale((curr.zoom || 1) + delta, 0.3, 3.5);
      latestOnChangeRef.current({ ...curr, zoom: nextZoom }, true);
    };
    el.addEventListener('wheel', onNativeWheel, { passive: false });
    return () => el.removeEventListener('wheel', onNativeWheel);
  }, []);

  useEffect(() => {
    setDragOffset(null);
    latestDragOffsetRef.current = null;
    dragRef.current = null;

    const el = frameRef.current;
    if (!el) return;

    const measure = () => {
      const sc = latestScaleRef.current || 1;
      const w = Math.round(el.clientWidth || el.getBoundingClientRect().width / sc);
      const h = Math.round(el.clientHeight || el.getBoundingClientRect().height / sc);
      if (w > 0 && h > 0) {
        setFrameSize((prev) =>
          Math.abs(prev.w - w) < 2 && Math.abs(prev.h - h) < 2 ? prev : { w, h }
        );
      }
    };

    measure();
    let roRafId: number | null = null;
    const scheduleMeasure = () => {
      if (roRafId !== null) return;
      roRafId = window.requestAnimationFrame(() => {
        roRafId = null;
        measure();
      });
    };
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(scheduleMeasure);
      ro.observe(el);
      return () => {
        if (roRafId !== null) window.cancelAnimationFrame(roRafId);
        ro.disconnect();
      };
    }
    window.addEventListener('resize', scheduleMeasure, { passive: true });
    return () => {
      if (roRafId !== null) window.cancelAnimationFrame(roRafId);
      window.removeEventListener('resize', scheduleMeasure);
    };
  }, [boardKey, extraFramesCount]);

  useEffect(() => {
    const handleMove = (clientX: number, clientY: number) => {
      const d = dragRef.current;
      if (!d || !d.active) return;
      const sc = latestScaleRef.current || 1;
      const dx = (clientX - d.sx) / sc;
      const dy = (clientY - d.sy) / sc;
      const nextPos = {
        x: Math.round(d.ox + dx),
        y: Math.round(d.oy + dy),
      };
      latestDragOffsetRef.current = nextPos;
      if (rafRef.current === null) {
        rafRef.current = window.requestAnimationFrame(() => {
          rafRef.current = null;
          if (latestDragOffsetRef.current) {
            setDragOffset(latestDragOffsetRef.current);
          }
        });
      }
    };

    const onMouseMove = (e: MouseEvent) => handleMove(e.clientX, e.clientY);
    const onTouchMove = (e: TouchEvent) => {
      if (!dragRef.current?.active) return;
      if (e.cancelable) e.preventDefault();
      const pt = e.touches[0];
      if (pt) handleMove(pt.clientX, pt.clientY);
    };
    const onEnd = () => {
      if (dragRef.current?.active) {
        dragRef.current = null;
        if (rafRef.current !== null) {
          window.cancelAnimationFrame(rafRef.current);
          rafRef.current = null;
        }
        const committed = latestDragOffsetRef.current;
        latestDragOffsetRef.current = null;
        setDragOffset(null);
        if (committed) {
          onChange(
            {
              ...latestPhotoRef.current,
              x: committed.x,
              y: committed.y,
            },
            true
          );
        }
      }
    };

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('touchmove', onTouchMove, { passive: false });
    window.addEventListener('mouseup', onEnd);
    window.addEventListener('touchend', onEnd);
    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('mouseup', onEnd);
      window.removeEventListener('touchend', onEnd);
    };
  }, [onChange]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const compressed = await compressImageFile(file);
      onChange(
        {
          src: compressed,
          x: 0,
          y: 0,
          zoom: 1,
          stretchX: 1,
          stretchY: 1,
          rot90: 0,
          tilt: 0,
          fit: 'cover',
          locked: false,
        },
        true
      );
      onNotify('📷 Foto carregada!');
    } catch {
      onNotify('❌ Erro ao carregar a foto.');
    }
  };

  const startDrag = (clientX: number, clientY: number) => {
    if (!photo.src || photo.locked) return;
    dragRef.current = {
      active: true,
      sx: clientX,
      sy: clientY,
      ox: photo.x || 0,
      oy: photo.y || 0,
    };
  };

  const rotateBy = (deg: number) => {
    if (photo.locked) return onNotify('🔒 Destrave a imagem para girar.');
    const nextRot = (((photo.rot90 || 0) + deg) % 360 + 360) % 360;
    onChange({ ...photo, rot90: nextRot }, true);
  };

  const setTilt = (val: number) => {
    if (photo.locked) return onNotify('🔒 Travada!');
    onChange({ ...photo, tilt: val }, true);
  };

  const setZoom = (val: number) => {
    if (photo.locked) return onNotify('🔒 Travada!');
    onChange({ ...photo, zoom: clampPhotoScale(val, 0.3, 3.5) }, true);
  };

  const setStretch = (axis: 'stretchX' | 'stretchY', val: number) => {
    if (photo.locked) return onNotify('🔒 Travada!');
    onChange({ ...photo, [axis]: clampPhotoScale(val, 0.4, 2.5) }, true);
  };

  const resetStretch = () => {
    if (photo.locked) return onNotify('🔒 Destrave a imagem para redefinir.');
    onChange({ ...photo, stretchX: 1, stretchY: 1 }, true);
    onNotify('📐 Proporção 1:1 restaurada.');
  };

  const centerPhoto = () => {
    if (photo.locked) return onNotify('🔒 Destrave a imagem para centralizar.');
    onChange({ ...photo, x: 0, y: 0, zoom: 1, stretchX: 1, stretchY: 1, tilt: 0 }, true);
    onNotify('🎯 Foto centralizada e alinhada!');
  };

  const setFitMode = (nextFit: PhotoFitMode) => {
    if (photo.locked) return onNotify('🔒 Destrave a imagem para ajustar.');
    if (nextFit === 'fill') {
      onChange(
        {
          ...photo,
          fit: 'fill',
          x: 0,
          y: 0,
          zoom: 1,
          stretchX: 1,
          stretchY: 1,
          tilt: 0,
        },
        true
      );
      onNotify('↔️ Foto esticada para encaixe total no documento!');
      return;
    }
    onChange({ ...photo, fit: nextFit }, true);
    onNotify(nextFit === 'contain' ? '🖼️ Modo: Mostrar inteira' : '🖼️ Modo: Preencher quadro');
  };

  const toggleLock = () => {
    const nextLocked = !photo.locked;
    onChange({ ...photo, locked: nextLocked }, true);
    onNotify(nextLocked ? '🔒 Travada!' : '🔓 Destravada!');
  };

  const removePhoto = () => {
    if (photo.locked) return onNotify('🔒 Destrave a imagem para remover.');
    onChange(
      {
        src: null,
        x: 0,
        y: 0,
        zoom: 1,
        stretchX: 1,
        stretchY: 1,
        rot90: 0,
        tilt: 0,
        fit: 'cover',
        locked: false,
      },
      true
    );
    onNotify('🗑️ Foto removida.');
  };

  const stretchX = clampPhotoScale(photo.stretchX, 0.4, 2.5);
  const stretchY = clampPhotoScale(photo.stretchY, 0.4, 2.5);
  const zoomVal = clampPhotoScale(photo.zoom, 0.3, 3.5);
  const effectivePhoto: PhotoState = dragOffset
    ? { ...photo, x: dragOffset.x, y: dragOffset.y }
    : photo;
  const imgStyle = computePhotoImgStyle(effectivePhoto, frameSize.w, frameSize.h);

  return (
    <div className="card photo-card">
      <div
        ref={frameRef}
        className={`photo-frame ${photo.src ? 'has-photo' : ''} ${
          photo.locked ? 'locked' : photo.src ? 'draggable' : ''
        }`}
        id={`frame-${boardKey}`}
        onMouseDown={(e) => {
          if (!photo.src || photo.locked) return;
          e.preventDefault();
          startDrag(e.clientX, e.clientY);
        }}
        onTouchStart={(e) => {
          const pt = e.touches[0];
          if (pt) startDrag(pt.clientX, pt.clientY);
        }}
      >
        <img
          id={`img-${boardKey}`}
          src={photo.src || undefined}
          alt="Foto da loja"
          style={imgStyle}
          draggable={false}
          referrerPolicy="no-referrer"
        />
        <span className="lock-pill">🔒 TRAVADA</span>
        {!photo.src && (
          <div id={`txt-${boardKey}`} className="photo-empty-hint">
            <strong>[ FOTO DA LOJA — CLIQUE EM &quot;📷 FOTO&quot; ABAIXO ]</strong>
            <br />
            <span>Use ↔️ Esticar, Zoom, Est. Larg./Alt. ou ↺90° para alinhar ao quadro</span>
          </div>
        )}
      </div>

      <div className="photo-tools no-print">
        <div className="photo-tools-row">
          <label className="pt-btn" style={{ background: '#0f766e' }}>
            📷 Foto
            <input type="file" accept="image/*" hidden onChange={handleFileChange} />
          </label>
          <button
            type="button"
            className="pt-btn"
            onClick={() => rotateBy(-90)}
            title="Girar 90° esquerda"
            aria-label="Girar foto 90 graus para a esquerda"
          >
            ↺90°
          </button>
          <button
            type="button"
            className="pt-btn"
            onClick={() => rotateBy(90)}
            title="Girar 90° direita"
            aria-label="Girar foto 90 graus para a direita"
          >
            ↻90°
          </button>
          <span className="pt-lbl">📐Estab:</span>
          <input
            aria-label="Estabilizar inclinação"
            className="pt-range"
            type="range"
            min={-15}
            max={15}
            step={0.5}
            value={photo.tilt || 0}
            disabled={photo.locked}
            onChange={(e) => setTilt(parseFloat(e.target.value))}
          />
          <button type="button" className="pt-btn" onClick={() => setTilt(0)} title="Zerar inclinação">
            0°
          </button>
          <button
            type="button"
            className={`pt-btn ${photo.fit === 'cover' ? 'fit-on' : ''}`}
            onClick={() => setFitMode('cover')}
            title="Preencher sem distorcer"
          >
            🖼️Cobrir
          </button>
          <button
            type="button"
            className={`pt-btn ${photo.fit === 'contain' ? 'fit-on' : ''}`}
            onClick={() => setFitMode('contain')}
            title="Mostrar foto inteira"
          >
            🖼️Inteira
          </button>
          <button
            type="button"
            className={`pt-btn ${photo.fit === 'fill' ? 'stretch-on' : ''}`}
            onClick={() => setFitMode('fill')}
            title="Esticar foto para encaixar perfeitamente em toda a moldura"
          >
            ↔️Esticar
          </button>
          <button type="button" className="pt-btn" onClick={centerPhoto} title="Centralizar e alinhar">
            🎯Centralizar
          </button>
          <button
            type="button"
            className={`pt-btn ${photo.locked ? 'locked-on' : ''}`}
            onClick={toggleLock}
          >
            {photo.locked ? '🔒Travada' : '🔓Travar'}
          </button>
          {photo.src && (
            <button
              type="button"
              className="pt-btn"
              style={{ background: '#991b1b' }}
              onClick={removePhoto}
              title="Remover foto"
              aria-label="Remover foto"
            >
              🗑️
            </button>
          )}
        </div>

        <div className="photo-tools-row">
          <span className="pt-lbl">🔍Zoom:</span>
          <input
            aria-label="Zoom da foto"
            className="pt-range"
            type="range"
            min={0.3}
            max={3.5}
            step={0.05}
            value={zoomVal}
            disabled={photo.locked}
            onChange={(e) => setZoom(parseFloat(e.target.value))}
          />
          <span className="pt-val" data-testid="photo-zoom-val">
            {Math.round(zoomVal * 100)}%
          </span>

          <span className="pt-lbl">↔️Est.Larg:</span>
          <input
            aria-label="Esticar largura"
            className="pt-range"
            type="range"
            min={0.5}
            max={2.0}
            step={0.02}
            value={stretchX}
            disabled={photo.locked}
            onChange={(e) => setStretch('stretchX', parseFloat(e.target.value))}
          />
          <span className="pt-val" data-testid="photo-stretchx-val">
            {stretchX.toFixed(2)}×
          </span>

          <span className="pt-lbl">↕️Est.Alt:</span>
          <input
            aria-label="Esticar altura"
            className="pt-range"
            type="range"
            min={0.5}
            max={2.0}
            step={0.02}
            value={stretchY}
            disabled={photo.locked}
            onChange={(e) => setStretch('stretchY', parseFloat(e.target.value))}
          />
          <span className="pt-val" data-testid="photo-stretchy-val">
            {stretchY.toFixed(2)}×
          </span>

          <button
            type="button"
            className="pt-btn"
            onClick={resetStretch}
            title="Restaurar proporção original (1.00× / 1.00×)"
          >
            1:1
          </button>
        </div>
      </div>

      <div className="photo-caption">
        <span>
          📏 {colsCount} Frentes ({totMeters}m) · {rowsCount} Níveis
        </span>
        <div className="bar-group" style={{ gap: '4px' }}>
          {onAddExtraFrame && extraFramesCount < 4 && (
            <button
              type="button"
              className="pt-btn no-print"
              data-testid="photo-card-add-frame"
              style={{ background: '#0f766e', padding: '1.5px 6px', fontSize: '8.4px' }}
              onClick={onAddExtraFrame}
              title="Adicionar novo quadro complementar nesta prancha (máx. 4)"
            >
              ➕ Quadro
            </button>
          )}
          {onOpenStudio ? (
            <button
              type="button"
              className="pt-btn no-print"
              style={{ background: '#6d28d9', padding: '1.5px 6px', fontSize: '8.4px' }}
              onClick={onOpenStudio}
              title="Abrir Estúdio de Quadros & Impressão Epson (1, 2, 4, 6 folhas)"
            >
              🖼️ Quadros &amp; Mosaico
            </button>
          ) : (
            !onAddExtraFrame && (
              <span>Clique no cabeçalho colorido para editar/mover/excluir coluna</span>
            )
          )}
          {canRemoveSection && onRemoveSection && (
            <button
              type="button"
              className="pt-btn no-print"
              data-testid="remove-photo-section-btn"
              style={{ background: '#991b1b', padding: '1.5px 6px', fontSize: '8.4px' }}
              onClick={onRemoveSection}
              title="Remover o bloco de foto desta prancha (pode adicionar novamente depois)"
            >
              ✖ Foto
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

