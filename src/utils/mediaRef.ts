import { BoardKey, StoreState } from '../types';

export const MEDIA_REF_PREFIX = 'media://';
export const MAX_CLOUD_MEDIA_CHARS = 650_000;
const BOARD_KEYS: BoardKey[] = ['pa', 'pb', 'bov', 'sui', 'ave'];

export function isMediaRef(src: string | null | undefined): src is string {
  return typeof src === 'string' && src.startsWith(MEDIA_REF_PREFIX);
}

export function extractMediaIdFromRef(ref: string | null | undefined): string | null {
  if (!isMediaRef(ref)) return null;
  const raw = ref.slice(MEDIA_REF_PREFIX.length).trim();
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(raw)) return null;
  return raw;
}

export function buildMediaRef(mediaId: string): string {
  return `${MEDIA_REF_PREFIX}${mediaId}`;
}

export function computeMediaId(dataUrl: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < dataUrl.length; i += 1) {
    const ch = dataUrl.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + (i & 255);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  const hex1 = (h1 >>> 0).toString(16).padStart(8, '0');
  const hex2 = (h2 >>> 0).toString(16).padStart(8, '0');
  return `img_${hex1}${hex2}_${dataUrl.length}`;
}

export function extractMimeTypeFromDataUrl(dataUrl: string): 'image/jpeg' | 'image/png' | 'image/webp' {
  const lower = dataUrl.slice(0, 48).toLowerCase();
  if (lower.startsWith('data:image/png')) return 'image/png';
  if (lower.startsWith('data:image/webp')) return 'image/webp';
  return 'image/jpeg';
}

export function collectMediaIdsFromRawStoreDoc(rawDoc: unknown): string[] {
  if (!rawDoc || typeof rawDoc !== 'object') return [];
  const d = rawDoc as Record<string, unknown>;
  const ids = new Set<string>();

  const addIfRef = (val: unknown) => {
    if (typeof val === 'string') {
      const id = extractMediaIdFromRef(val);
      if (id) ids.add(id);
    }
  };

  if (d.photos && typeof d.photos === 'object') {
    for (const bk of BOARD_KEYS) {
      const p = (d.photos as Record<string, unknown>)[bk];
      if (p && typeof p === 'object') {
        addIfRef((p as Record<string, unknown>).src);
      }
    }
  }

  if (d.boardFrames && typeof d.boardFrames === 'object') {
    for (const bk of BOARD_KEYS) {
      const list = (d.boardFrames as Record<string, unknown>)[bk];
      if (Array.isArray(list)) {
        list.forEach((frame) => {
          if (frame && typeof frame === 'object') {
            const p = (frame as Record<string, unknown>).photo;
            if (p && typeof p === 'object') {
              addIfRef((p as Record<string, unknown>).src);
            }
          }
        });
      }
    }
  }

  if (Array.isArray(d.bookExtras)) {
    d.bookExtras.forEach((extra) => {
      if (extra && typeof extra === 'object') {
        addIfRef((extra as Record<string, unknown>).src);
      }
    });
  }

  if (Array.isArray(d.cutSheets)) {
    d.cutSheets.forEach((cs) => {
      if (cs && typeof cs === 'object') {
        addIfRef((cs as Record<string, unknown>).photoSrc);
      }
    });
  }

  if (d.doorLabels && typeof d.doorLabels === 'object') {
    addIfRef((d.doorLabels as Record<string, unknown>).customLogoSrc);
  }

  return [...ids];
}

export function indexLocalMediaById(state: StoreState | null | undefined, map = new Map<string, string>()): Map<string, string> {
  if (!state) return map;
  const register = (src: string | null | undefined) => {
    if (typeof src === 'string' && src.startsWith('data:image/')) {
      map.set(computeMediaId(src), src);
    }
  };

  for (const bk of BOARD_KEYS) {
    register(state.photos?.[bk]?.src);
    const frames = state.boardFrames?.[bk];
    if (Array.isArray(frames)) {
      frames.forEach((f) => register(f?.photo?.src));
    }
  }
  state.bookExtras?.forEach((extra) => register(extra?.src));
  state.cutSheets?.forEach((cs) => register(cs?.photoSrc));
  register(state.doorLabels?.customLogoSrc);
  return map;
}

export function hydrateRawStoreDocMedia(
  rawDoc: unknown,
  mediaById: Map<string, string>
): unknown {
  if (!rawDoc || typeof rawDoc !== 'object') return rawDoc;
  const d = rawDoc as Record<string, unknown>;

  const resolveSrc = (val: unknown): unknown => {
    if (typeof val !== 'string') return val;
    const id = extractMediaIdFromRef(val);
    if (!id) return val;
    return mediaById.get(id) ?? null;
  };

  const next: Record<string, unknown> = { ...d };

  if (d.photos && typeof d.photos === 'object') {
    const nextPhotos: Record<string, unknown> = { ...(d.photos as Record<string, unknown>) };
    for (const bk of BOARD_KEYS) {
      const p = nextPhotos[bk];
      if (p && typeof p === 'object') {
        nextPhotos[bk] = {
          ...(p as Record<string, unknown>),
          src: resolveSrc((p as Record<string, unknown>).src),
        };
      }
    }
    next.photos = nextPhotos;
  }

  if (d.boardFrames && typeof d.boardFrames === 'object') {
    const nextFrames: Record<string, unknown> = { ...(d.boardFrames as Record<string, unknown>) };
    for (const bk of BOARD_KEYS) {
      const list = nextFrames[bk];
      if (Array.isArray(list)) {
        nextFrames[bk] = list.map((frame) => {
          if (!frame || typeof frame !== 'object') return frame;
          const fObj = frame as Record<string, unknown>;
          const p = fObj.photo;
          if (!p || typeof p !== 'object') return frame;
          return {
            ...fObj,
            photo: {
              ...(p as Record<string, unknown>),
              src: resolveSrc((p as Record<string, unknown>).src),
            },
          };
        });
      }
    }
    next.boardFrames = nextFrames;
  }

  if (Array.isArray(d.bookExtras)) {
    next.bookExtras = d.bookExtras
      .map((extra) => {
        if (!extra || typeof extra !== 'object') return null;
        const eObj = extra as Record<string, unknown>;
        const hydrated = resolveSrc(eObj.src);
        if (typeof hydrated !== 'string' || !hydrated) return null;
        return { ...eObj, src: hydrated };
      })
      .filter((x) => x !== null);
  }

  if (Array.isArray(d.cutSheets)) {
    next.cutSheets = d.cutSheets.map((cs) => {
      if (!cs || typeof cs !== 'object') return cs;
      const csObj = cs as Record<string, unknown>;
      return {
        ...csObj,
        photoSrc: resolveSrc(csObj.photoSrc),
      };
    });
  }

  if (d.doorLabels && typeof d.doorLabels === 'object') {
    const dlObj = d.doorLabels as Record<string, unknown>;
    next.doorLabels = {
      ...dlObj,
      customLogoSrc: resolveSrc(dlObj.customLogoSrc),
    };
  }

  return next;
}

export async function transformStoreMediaAsync(
  state: StoreState,
  mapSrcToRef: (dataUrl: string) => Promise<string | null>
): Promise<StoreState> {
  const nextPhotos = { ...state.photos };
  for (const bk of BOARD_KEYS) {
    const p = nextPhotos[bk];
    if (p?.src && p.src.startsWith('data:image/')) {
      nextPhotos[bk] = { ...p, src: await mapSrcToRef(p.src) };
    }
  }

  const nextFrames = state.boardFrames ? { ...state.boardFrames } : undefined;
  if (nextFrames) {
    for (const bk of BOARD_KEYS) {
      const list = nextFrames[bk];
      if (Array.isArray(list)) {
        nextFrames[bk] = await Promise.all(
          list.map(async (frame) => {
            if (!frame.photo?.src || !frame.photo.src.startsWith('data:image/')) return frame;
            return {
              ...frame,
              photo: {
                ...frame.photo,
                src: await mapSrcToRef(frame.photo.src),
              },
            };
          })
        );
      }
    }
  }

  const nextBookExtras = Array.isArray(state.bookExtras)
    ? (
        await Promise.all(
          state.bookExtras.map(async (extra) => {
            if (!extra?.src) return null;
            if (!extra.src.startsWith('data:image/')) return extra;
            const mapped = await mapSrcToRef(extra.src);
            if (!mapped) return null;
            return { ...extra, src: mapped };
          })
        )
      ).filter((item): item is NonNullable<typeof item> => item !== null)
    : undefined;

  const nextCutSheets = Array.isArray(state.cutSheets)
    ? await Promise.all(
        state.cutSheets.map(async (cs) => {
          if (!cs?.photoSrc || !cs.photoSrc.startsWith('data:image/')) return cs;
          return {
            ...cs,
            photoSrc: await mapSrcToRef(cs.photoSrc),
          };
        })
      )
    : undefined;

  let nextDoorLabels = state.doorLabels;
  if (
    state.doorLabels?.customLogoSrc &&
    state.doorLabels.customLogoSrc.startsWith('data:image/')
  ) {
    nextDoorLabels = {
      ...state.doorLabels,
      customLogoSrc: await mapSrcToRef(state.doorLabels.customLogoSrc),
    };
  }

  return {
    ...state,
    photos: nextPhotos,
    ...(nextFrames ? { boardFrames: nextFrames } : {}),
    ...(nextBookExtras ? { bookExtras: nextBookExtras } : {}),
    ...(nextCutSheets ? { cutSheets: nextCutSheets } : {}),
    ...(nextDoorLabels ? { doorLabels: nextDoorLabels } : {}),
  };
}
