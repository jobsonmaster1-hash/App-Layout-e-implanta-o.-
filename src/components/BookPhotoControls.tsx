import React, { useEffect, useMemo, useRef, useState } from 'react';
import { PhotoFitMode, PhotoState } from '../types';
import {
  centerPhotoTransform,
  clampPhotoOffset,
  clampPhotoScale,
  clampPhotoTilt,
  computePhotoImgStyle,
  nudgePhotoPosition,
  rotatePhotoState,
  setPhotoFitMode,
} from '../utils/photoUtils';

const NUDGE_STEP_PX = 16;

interface InteractivePhotoViewportProps {
  photo: PhotoState;
  alt: string;
  className?: string;
  emptyContent?: React.ReactNode;
  onChangePhoto: (next: PhotoState) => void;
  onNotify?: (msg: string) => void;
}

export const InteractivePhotoViewport: React.FC<InteractivePhotoViewportProps> = ({
  photo,
  alt,
  className = '',
  emptyContent,
  onChangePhoto,
  onNotify,
}) => {
  const boxRef = useRef<HTMLDivElement | null>(null);
  const [dims, setDims] = useState<{ w: number; h: number }>({ w: 320, h: 220 });
  const [dragPos, setDragPos] = useState<{ x: number; y: number } | null>(null);
  const latestDragPosRef = useRef<{ x: number; y: number } | null>(null);
  const dragSessionRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
  } | null>(null);
  const photoRef = useRef(photo);
  photoRef.current = photo;
  const onChangeRef = useRef(onChangePhoto);
  onChangeRef.current = onChangePhoto;

  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    let rafId: number | null = null;
    const measure = () => {
      const rect = el.getBoundingClientRect();
      const w = Math.round(el.clientWidth || rect.width);
      const h = Math.round(el.clientHeight || rect.height);
      if (w > 0 && h > 0) {
        setDims((prev) =>
          Math.abs(prev.w - w) < 2 && Math.abs(prev.h - h) < 2 ? prev : { w, h }
        );
      }
    };
    const scheduleMeasure = () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        measure();
      });
    };
    measure();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(scheduleMeasure);
      ro.observe(el);
      return () => {
        if (rafId !== null) window.cancelAnimationFrame(rafId);
        ro.disconnect();
      };
    }
    window.addEventListener('resize', scheduleMeasure, { passive: true });
    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', scheduleMeasure);
    };
  }, []);

  useEffect(() => {
    const handleMove = (clientX: number, clientY: number) => {
      const d = dragSessionRef.current;
      if (!d || !d.active) return;
      const next = {
        x: clampPhotoOffset(d.originX + (clientX - d.startX)),
        y: clampPhotoOffset(d.originY + (clientY - d.startY)),
      };
      latestDragPosRef.current = next;
      setDragPos(next);
    };

    const onMouseMove = (e: MouseEvent) => handleMove(e.clientX, e.clientY);
    const onTouchMove = (e: TouchEvent) => {
      if (!dragSessionRef.current?.active) return;
      if (e.cancelable) e.preventDefault();
      const pt = e.touches[0];
      if (pt) handleMove(pt.clientX, pt.clientY);
    };
    const onEnd = () => {
      if (!dragSessionRef.current?.active) return;
      dragSessionRef.current = null;
      const committed = latestDragPosRef.current;
      latestDragPosRef.current = null;
      setDragPos(null);
      if (committed) {
        onChangeRef.current({
          ...photoRef.current,
          x: committed.x,
          y: committed.y,
        });
      }
    };

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('touchmove', onTouchMove, { passive: false });
    window.addEventListener('mouseup', onEnd);
    window.addEventListener('touchend', onEnd);
    return () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('mouseup', onEnd);
      window.removeEventListener('touchend', onEnd);
    };
  }, []);

  const beginDrag = (clientX: number, clientY: number) => {
    if (!photo.src) return;
    if (photo.locked) {
      onNotify?.('🔒 Imagem travada. Destrave para reposicionar.');
      return;
    }
    dragSessionRef.current = {
      active: true,
      startX: clientX,
      startY: clientY,
      originX: photo.x || 0,
      originY: photo.y || 0,
    };
  };

  const effectivePhoto: PhotoState = dragPos
    ? { ...photo, x: dragPos.x, y: dragPos.y }
    : photo;

  const imgStyle = useMemo(
    () => computePhotoImgStyle(effectivePhoto, dims.w, dims.h),
    [effectivePhoto, dims.w, dims.h]
  );

  if (!photo.src) {
    return (
      <div ref={boxRef} className={className}>
        {emptyContent}
      </div>
    );
  }

  return (
    <div
      ref={boxRef}
      className={`${className} ${photo.locked ? 'is-locked' : 'is-draggable'}`.trim()}
      title={photo.locked ? 'Imagem travada' : 'Arraste para mover cima, baixo, esquerda ou direita'}
      onMouseDown={(e) => {
        e.preventDefault();
        beginDrag(e.clientX, e.clientY);
      }}
      onTouchStart={(e) => {
        const pt = e.touches[0];
        if (pt) beginDrag(pt.clientX, pt.clientY);
      }}
    >
      <img
        src={photo.src}
        alt={alt}
        draggable={false}
        referrerPolicy="no-referrer"
        style={imgStyle}
      />
    </div>
  );
};

interface BookPhotoControlBarProps {
  label: string;
  photo: PhotoState;
  compact?: boolean;
  onChangePhoto: (next: PhotoState) => void;
  onNotify?: (msg: string) => void;
}

export const BookPhotoControlBar: React.FC<BookPhotoControlBarProps> = ({
  label,
  photo,
  compact = false,
  onChangePhoto,
  onNotify,
}) => {
  if (!photo.src) return null;

  const guardLocked = () => {
    if (photo.locked) {
      onNotify?.('🔒 Destrave a imagem para ajustar.');
      return true;
    }
    return false;
  };

  const handleRotate = (deg: number) => {
    if (guardLocked()) return;
    onChangePhoto(rotatePhotoState(photo, deg));
  };

  const handleNudge = (dx: number, dy: number) => {
    if (guardLocked()) return;
    onChangePhoto(nudgePhotoPosition(photo, dx, dy));
  };

  const handleCenter = () => {
    if (guardLocked()) return;
    onChangePhoto(centerPhotoTransform(photo));
    onNotify?.('🎯 Imagem centralizada e alinhada!');
  };

  const handleFit = (fit: PhotoFitMode) => {
    if (guardLocked()) return;
    onChangePhoto(setPhotoFitMode(photo, fit));
  };

  const zoomVal = clampPhotoScale(photo.zoom, 0.4, 2.5);
  const tiltVal = clampPhotoTilt(photo.tilt);
  const rotDeg = ((photo.rot90 || 0) % 360 + 360) % 360;

  return (
    <div
      className={`book-photo-adjust-bar no-print ${compact ? 'is-compact' : ''}`}
      data-testid={`photo-adjust-bar-${label}`}
    >
      <div className="book-photo-adjust-row">
        <button
          type="button"
          className="book-adj-btn"
          aria-label={`Girar ${label} 90° esquerda`}
          title="Girar 90° esquerda"
          onClick={() => handleRotate(-90)}
        >
          ↺90°
        </button>
        <button
          type="button"
          className="book-adj-btn"
          aria-label={`Girar ${label} 90° direita`}
          title="Girar 90° direita"
          onClick={() => handleRotate(90)}
        >
          ↻90°
        </button>
        {rotDeg !== 0 && <span className="book-adj-deg">{rotDeg}°</span>}

        <span className="book-adj-sep" aria-hidden="true" />

        <button
          type="button"
          className="book-adj-btn"
          aria-label={`Mover ${label} para esquerda`}
          title="Mover para esquerda"
          onClick={() => handleNudge(-NUDGE_STEP_PX, 0)}
        >
          ⬅️
        </button>
        <button
          type="button"
          className="book-adj-btn"
          aria-label={`Mover ${label} para cima`}
          title="Mover para cima"
          onClick={() => handleNudge(0, -NUDGE_STEP_PX)}
        >
          ⬆️
        </button>
        <button
          type="button"
          className="book-adj-btn"
          aria-label={`Mover ${label} para baixo`}
          title="Mover para baixo"
          onClick={() => handleNudge(0, NUDGE_STEP_PX)}
        >
          ⬇️
        </button>
        <button
          type="button"
          className="book-adj-btn"
          aria-label={`Mover ${label} para direita`}
          title="Mover para direita"
          onClick={() => handleNudge(NUDGE_STEP_PX, 0)}
        >
          ➡️
        </button>

        <button
          type="button"
          className="book-adj-btn is-accent"
          aria-label={`Centralizar ${label}`}
          title="Centralizar foto e restaurar zoom 100%"
          onClick={handleCenter}
        >
          🎯 Centralizar
        </button>
      </div>

      <div className="book-photo-adjust-row">
        <button
          type="button"
          className={`book-adj-btn ${photo.fit === 'cover' ? 'is-on' : ''}`}
          aria-label={`Encaixe Cobrir (${label})`}
          title="Preencher quadro"
          onClick={() => handleFit('cover')}
        >
          Cobrir
        </button>
        <button
          type="button"
          className={`book-adj-btn ${photo.fit === 'contain' ? 'is-on' : ''}`}
          aria-label={`Encaixe Inteira (${label})`}
          title="Mostrar foto inteira"
          onClick={() => handleFit('contain')}
        >
          Inteira
        </button>
        <button
          type="button"
          className={`book-adj-btn ${photo.fit === 'fill' ? 'is-on' : ''}`}
          aria-label={`Encaixe Esticar (${label})`}
          title="Esticar na moldura"
          onClick={() => handleFit('fill')}
        >
          Esticar
        </button>

        <label className="book-adj-range-lbl">
          <span>🔍 {Math.round(zoomVal * 100)}%</span>
          <input
            type="range"
            aria-label={`Zoom ${label}`}
            min={0.4}
            max={2.5}
            step={0.05}
            value={zoomVal}
            disabled={photo.locked}
            onChange={(e) => {
              if (guardLocked()) return;
              onChangePhoto({
                ...photo,
                zoom: clampPhotoScale(parseFloat(e.target.value), 0.4, 2.5),
              });
            }}
          />
        </label>

        <label className="book-adj-range-lbl">
          <span>📐 {tiltVal}°</span>
          <input
            type="range"
            aria-label={`Inclinar ${label}`}
            min={-15}
            max={15}
            step={0.5}
            value={tiltVal}
            disabled={photo.locked}
            onChange={(e) => {
              if (guardLocked()) return;
              onChangePhoto({
                ...photo,
                tilt: clampPhotoTilt(parseFloat(e.target.value)),
              });
            }}
          />
        </label>
        {tiltVal !== 0 && (
          <button
            type="button"
            className="book-adj-btn"
            aria-label={`Zerar inclinação ${label}`}
            title="Zerar inclinação"
            onClick={() => {
              if (guardLocked()) return;
              onChangePhoto({ ...photo, tilt: 0 });
            }}
          >
            0°
          </button>
        )}
      </div>
    </div>
  );
};
