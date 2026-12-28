import React, { useEffect, useRef, useState } from 'react';
import { BoardExtraFrame, PhotoFitMode, PhotoState } from '../types';
import { clampPhotoScale, compressImageFile, computePhotoImgStyle } from '../utils/photoUtils';

interface BoardExtraFrameCardProps {
  frameIndex: number;
  frame: BoardExtraFrame;
  slideScale: number;
  onChange: (nextFrame: BoardExtraFrame, persist?: boolean) => void;
  onRemoveFrame: () => void;
  onOpenStudio: (targetId: string) => void;
  onNotify: (msg: string) => void;
}

export const BoardExtraFrameCard: React.FC<BoardExtraFrameCardProps> = ({
  frameIndex,
  frame,
  slideScale,
  onChange,
  onRemoveFrame,
  onOpenStudio,
  onNotify,
}) => {
  const frameRef = useRef<HTMLDivElement | null>(null);
  const [frameSize, setFrameSize] = useState<{ w: number; h: number }>({ w: 220, h: 165 });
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

  const latestFrameRef = useRef(frame);
  latestFrameRef.current = frame;

  const latestOnChangeRef = useRef(onChange);
  latestOnChangeRef.current = onChange;

  const latestScaleRef = useRef(slideScale);
  latestScaleRef.current = slideScale || 1;

  useEffect(() => {
    const el = frameRef.current;
    if (!el) return;
    const onNativeWheel = (e: WheelEvent) => {
      const curr = latestFrameRef.current;
      if (!curr.photo.src || curr.photo.locked) return;
      if (e.cancelable) e.preventDefault();
      const delta = e.deltaY < 0 ? 0.08 : -0.08;
      const nextZoom = clampPhotoScale((curr.photo.zoom || 1) + delta, 0.3, 3.5);
      latestOnChangeRef.current({ ...curr, photo: { ...curr.photo, zoom: nextZoom } }, true);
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
  }, [frame.id]);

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
          const curr = latestFrameRef.current;
          onChange(
            {
              ...curr,
              photo: {
                ...curr.photo,
                x: committed.x,
                y: committed.y,
              },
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

  const photo = frame.photo;
  const updatePhoto = (nextPhoto: PhotoState, persist = true) => {
    onChange({ ...frame, photo: nextPhoto }, persist);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const compressed = await compressImageFile(file);
      updatePhoto(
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
      onNotify(`🖼️ Foto carregada no ${frame.title || `Quadro ${frameIndex + 1}`}!`);
    } catch {
      onNotify('❌ Erro ao carregar foto do quadro.');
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

  const setFitMode = (nextFit: PhotoFitMode) => {
    if (photo.locked) return onNotify('🔒 Destrave o quadro para ajustar.');
    if (nextFit === 'fill') {
      updatePhoto(
        { ...photo, fit: 'fill', x: 0, y: 0, zoom: 1, stretchX: 1, stretchY: 1, tilt: 0 },
        true
      );
      return;
    }
    updatePhoto({ ...photo, fit: nextFit }, true);
  };

  const effectivePhoto: PhotoState = dragOffset
    ? { ...photo, x: dragOffset.x, y: dragOffset.y }
    : photo;
  const imgStyle = computePhotoImgStyle(effectivePhoto, frameSize.w, frameSize.h);

  return (
    <div
      className="card extra-frame-card"
      data-testid={`extra-frame-card-${frameIndex + 1}`}
    >
      <div className="extra-frame-hdr">
        <input
          type="text"
          className="extra-frame-title-input"
          aria-label={`Título do Quadro ${frameIndex + 1}`}
          value={frame.title}
          onChange={(e) => onChange({ ...frame, title: e.target.value }, true)}
        />
        <button
          type="button"
          className="pt-btn no-print"
          style={{ background: '#6d28d9' }}
          title="Abrir impressão A4 e Mosaico deste quadro"
          data-testid={`open-studio-q${frameIndex + 1}`}
          onClick={() => onOpenStudio(frame.id)}
        >
          🖨️ A4
        </button>
        <button
          type="button"
          className="pt-btn extra-frame-remove-btn no-print"
          title={`Remover Quadro ${frameIndex + 1}`}
          aria-label={`Remover Quadro ${frameIndex + 1}`}
          data-testid={`remove-extra-frame-${frameIndex + 1}`}
          onClick={onRemoveFrame}
        >
          ✖
        </button>
      </div>

      <div
        ref={frameRef}
        className={`photo-frame extra-photo-frame ${photo.src ? 'has-photo' : ''} ${
          photo.locked ? 'locked' : photo.src ? 'draggable' : ''
        }`}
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
          src={photo.src || undefined}
          alt={frame.title || `Quadro ${frameIndex + 1}`}
          style={imgStyle}
          draggable={false}
          referrerPolicy="no-referrer"
        />
        <span className="lock-pill">🔒 TRAVADO</span>
        {!photo.src && (
          <div className="photo-empty-hint">
            <strong>[ QUADRO {frameIndex + 1} ]</strong>
            <br />
            <span>Complemento do projeto · Clique em 📷</span>
          </div>
        )}
      </div>

      <div className="photo-tools extra-frame-tools no-print">
        <div className="photo-tools-row">
          <label className="pt-btn" style={{ background: '#0f766e' }}>
            📷 Foto
            <input type="file" accept="image/*" hidden onChange={handleFileChange} />
          </label>
          <button
            type="button"
            className="pt-btn"
            onClick={() => {
              if (photo.locked) return onNotify('🔒 Destrave o quadro.');
              updatePhoto({ ...photo, rot90: (((photo.rot90 || 0) + 90) % 360 + 360) % 360 }, true);
            }}
            title="Girar 90°"
            aria-label={`Girar ${frame.title || `Quadro ${frameIndex + 1}`} 90 graus`}
          >
            ↻90°
          </button>
          <button
            type="button"
            className={`pt-btn ${photo.fit === 'cover' ? 'fit-on' : ''}`}
            onClick={() => setFitMode('cover')}
            title="Cobrir quadro"
          >
            Cobrir
          </button>
          <button
            type="button"
            className={`pt-btn ${photo.fit === 'contain' ? 'fit-on' : ''}`}
            onClick={() => setFitMode('contain')}
            title="Mostrar foto inteira"
          >
            Inteira
          </button>
          <button
            type="button"
            className={`pt-btn ${photo.fit === 'fill' ? 'stretch-on' : ''}`}
            onClick={() => setFitMode('fill')}
            title="Esticar no quadro"
            aria-label={`Esticar foto no ${frame.title || `Quadro ${frameIndex + 1}`}`}
          >
            ↔️
          </button>
          <button
            type="button"
            className={`pt-btn ${photo.locked ? 'locked-on' : ''}`}
            onClick={() => updatePhoto({ ...photo, locked: !photo.locked }, true)}
            title={photo.locked ? 'Destravar' : 'Travar'}
            aria-label={photo.locked ? 'Destravar foto do quadro' : 'Travar foto do quadro'}
          >
            {photo.locked ? '🔒' : '🔓'}
          </button>
          {photo.src && (
            <button
              type="button"
              className="pt-btn"
              style={{ background: '#991b1b' }}
              onClick={() => {
                if (photo.locked) return onNotify('🔒 Destrave para remover.');
                updatePhoto(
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
              }}
              title="Remover foto"
              aria-label={`Remover foto do ${frame.title || `Quadro ${frameIndex + 1}`}`}
            >
              🗑️
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
