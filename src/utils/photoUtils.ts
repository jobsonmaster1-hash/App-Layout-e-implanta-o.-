import type { CSSProperties } from 'react';
import { BookExtraPhoto, CutSheetItem, PhotoFitMode, PhotoState } from '../types';

export function clampPhotoScale(value: number | undefined, min = 0.4, max = 2.5): number {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) return 1;
  return Math.min(max, Math.max(min, Number(num.toFixed(2))));
}

export function clampPhotoOffset(value: number | undefined, limit = 1200): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return 0;
  return Math.min(limit, Math.max(-limit, Math.round(num)));
}

export function clampPhotoTilt(value: number | undefined): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return 0;
  return Math.min(25, Math.max(-25, Number(num.toFixed(1))));
}

export function normalizeRotationDeg(deg: number | undefined): number {
  const num = Number(deg);
  if (!Number.isFinite(num)) return 0;
  const snapped = Math.round(num / 90) * 90;
  return ((snapped % 360) + 360) % 360;
}

export function rotatePhotoState(photo: PhotoState, deltaDeg: number): PhotoState {
  return {
    ...photo,
    rot90: normalizeRotationDeg((photo.rot90 || 0) + deltaDeg),
  };
}

export function nudgePhotoPosition(photo: PhotoState, dx: number, dy: number): PhotoState {
  return {
    ...photo,
    x: clampPhotoOffset((photo.x || 0) + dx),
    y: clampPhotoOffset((photo.y || 0) + dy),
  };
}

export function centerPhotoTransform(photo: PhotoState): PhotoState {
  return {
    ...photo,
    x: 0,
    y: 0,
    zoom: 1,
    stretchX: 1,
    stretchY: 1,
    tilt: 0,
  };
}

export function setPhotoFitMode(photo: PhotoState, fit: PhotoFitMode): PhotoState {
  if (fit === 'fill') {
    return {
      ...photo,
      fit: 'fill',
      x: 0,
      y: 0,
      zoom: 1,
      stretchX: 1,
      stretchY: 1,
      tilt: 0,
    };
  }
  return {
    ...photo,
    fit,
  };
}

export function cutSheetToPhotoState(sheet: CutSheetItem): PhotoState {
  return {
    src: sheet.photoSrc,
    x: clampPhotoOffset(sheet.photoX),
    y: clampPhotoOffset(sheet.photoY),
    zoom: clampPhotoScale(sheet.photoZoom, 0.3, 3.5),
    stretchX: clampPhotoScale(sheet.photoStretchX, 0.4, 2.5),
    stretchY: clampPhotoScale(sheet.photoStretchY, 0.4, 2.5),
    rot90: normalizeRotationDeg(sheet.photoRot90),
    tilt: clampPhotoTilt(sheet.photoTilt),
    fit: sheet.photoFit === 'contain' || sheet.photoFit === 'fill' ? sheet.photoFit : 'cover',
    locked: false,
  };
}

export function applyPhotoStateToCutSheet(sheet: CutSheetItem, photo: PhotoState): CutSheetItem {
  return {
    ...sheet,
    photoSrc: photo.src,
    photoX: clampPhotoOffset(photo.x),
    photoY: clampPhotoOffset(photo.y),
    photoZoom: clampPhotoScale(photo.zoom, 0.3, 3.5),
    photoStretchX: clampPhotoScale(photo.stretchX, 0.4, 2.5),
    photoStretchY: clampPhotoScale(photo.stretchY, 0.4, 2.5),
    photoRot90: normalizeRotationDeg(photo.rot90),
    photoTilt: clampPhotoTilt(photo.tilt),
    photoFit: photo.fit === 'contain' || photo.fit === 'fill' ? photo.fit : 'cover',
  };
}

export function bookExtraToPhotoState(extra: BookExtraPhoto): PhotoState {
  return {
    src: extra.src,
    x: clampPhotoOffset(extra.x),
    y: clampPhotoOffset(extra.y),
    zoom: clampPhotoScale(extra.zoom, 0.3, 3.5),
    stretchX: clampPhotoScale(extra.stretchX, 0.4, 2.5),
    stretchY: clampPhotoScale(extra.stretchY, 0.4, 2.5),
    rot90: normalizeRotationDeg(extra.rot90),
    tilt: clampPhotoTilt(extra.tilt),
    fit: extra.fit === 'contain' || extra.fit === 'fill' ? extra.fit : 'cover',
    locked: false,
  };
}

export function applyPhotoStateToBookExtra(
  extra: BookExtraPhoto,
  photo: PhotoState
): BookExtraPhoto {
  return {
    ...extra,
    src: photo.src || extra.src,
    x: clampPhotoOffset(photo.x),
    y: clampPhotoOffset(photo.y),
    zoom: clampPhotoScale(photo.zoom, 0.3, 3.5),
    stretchX: clampPhotoScale(photo.stretchX, 0.4, 2.5),
    stretchY: clampPhotoScale(photo.stretchY, 0.4, 2.5),
    rot90: normalizeRotationDeg(photo.rot90),
    tilt: clampPhotoTilt(photo.tilt),
    fit: photo.fit === 'contain' || photo.fit === 'fill' ? photo.fit : 'cover',
  };
}

function renderCanvasCompressed(
  img: HTMLImageElement,
  maxDim: number,
  quality: number
): string | null {
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  if (!w || !h) return null;

  const scale = Math.min(1, maxDim / Math.max(w, h));
  const targetW = Math.max(1, Math.round(w * scale));
  const targetH = Math.max(1, Math.round(h * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, targetW, targetH);
  ctx.drawImage(img, 0, 0, targetW, targetH);
  return canvas.toDataURL('image/jpeg', quality);
}

export function compressDataUrlToMaxChars(
  dataUrl: string,
  maxChars = 560_000
): Promise<string> {
  if (
    !dataUrl ||
    !dataUrl.startsWith('data:image/') ||
    dataUrl.length <= maxChars ||
    typeof document === 'undefined' ||
    typeof Image === 'undefined'
  ) {
    return Promise.resolve(dataUrl);
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.onerror = () => resolve(dataUrl);
    img.onload = () => {
      try {
        const steps: Array<[number, number]> = [
          [1280, 0.8],
          [1100, 0.72],
          [960, 0.64],
          [800, 0.54],
          [640, 0.48],
        ];
        let best = dataUrl;
        for (const [dim, q] of steps) {
          const candidate = renderCanvasCompressed(img, dim, q);
          if (candidate && candidate.length < best.length) {
            best = candidate;
          }
          if (best.length <= maxChars) {
            break;
          }
        }
        resolve(best);
      } catch {
        resolve(dataUrl);
      }
    };
    img.src = dataUrl;
  });
}

export function compressImageFile(
  file: File,
  maxDim = 1400,
  quality = 0.84,
  maxChars = 480_000
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Falha ao ler arquivo de imagem.'));
    reader.onload = (ev) => {
      const dataUrl = ev.target?.result;
      if (typeof dataUrl !== 'string') {
        reject(new Error('Conteúdo de imagem inválido.'));
        return;
      }

      const img = new Image();
      img.onerror = () => resolve(dataUrl);
      img.onload = () => {
        try {
          const first = renderCanvasCompressed(img, maxDim, quality);
          let best = first && first.length < dataUrl.length ? first : dataUrl;
          if (best.length > maxChars) {
            const fallbacks: Array<[number, number]> = [
              [Math.min(maxDim, 1200), Math.min(quality, 0.76)],
              [Math.min(maxDim, 1000), 0.68],
              [Math.min(maxDim, 840), 0.58],
              [680, 0.5],
            ];
            for (const [dim, q] of fallbacks) {
              const candidate = renderCanvasCompressed(img, dim, q);
              if (candidate && candidate.length < best.length) {
                best = candidate;
              }
              if (best.length <= maxChars) break;
            }
          }
          resolve(best);
        } catch {
          resolve(dataUrl);
        }
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}

export function computePhotoImgStyle(
  photo: PhotoState,
  frameW: number,
  frameH: number
): CSSProperties {
  if (!photo.src) {
    return { display: 'none' };
  }

  const normalizedRot = ((photo.rot90 || 0) % 360 + 360) % 360;
  const isQuarterTurn = normalizedRot === 90 || normalizedRot === 270;
  const totalDeg = (photo.rot90 || 0) + (Number(photo.tilt) || 0);
  const zoom = clampPhotoScale(photo.zoom, 0.3, 3.5);
  const stretchX = clampPhotoScale(photo.stretchX, 0.4, 2.5);
  const stretchY = clampPhotoScale(photo.stretchY, 0.4, 2.5);
  const scaleX = Number((zoom * stretchX).toFixed(4));
  const scaleY = Number((zoom * stretchY).toFixed(4));
  const x = Number(photo.x) || 0;
  const y = Number(photo.y) || 0;

  // Use 100% sizing for 0/180 deg so the image automatically expands to match
  // the taller print/PDF frame when .photo-tools is hidden. For 90/270 deg,
  // container-query units track live container dimensions cleanly too.
  const hasDims = frameW > 0 && frameH > 0;
  const width = isQuarterTurn ? (hasDims ? `${frameH}px` : '100cqh') : '100%';
  const height = isQuarterTurn ? (hasDims ? `${frameW}px` : '100cqw') : '100%';

  const objectFit: CSSProperties['objectFit'] =
    photo.fit === 'contain' ? 'contain' : photo.fit === 'fill' ? 'fill' : 'cover';

  return {
    display: 'block',
    position: 'absolute',
    top: '50%',
    left: '50%',
    width,
    height,
    maxWidth: 'none',
    maxHeight: 'none',
    objectFit,
    transformOrigin: 'center center',
    transform: `translate(-50%, -50%) translate(${x}px, ${y}px) scale(${scaleX}, ${scaleY}) rotate(${totalDeg}deg)`,
    pointerEvents: 'none',
    userSelect: 'none',
  };
}
