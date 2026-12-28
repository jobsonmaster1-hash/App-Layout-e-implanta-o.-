import { StoreInfo } from '../types';
import { isValidStoreId } from './storageKeys';

export const MAX_CUSTOM_STORES = 100;
export const MAX_STORE_NAME_LEN = 160;
export const MAX_STORE_ADDR_LEN = 240;
export const MAX_STORE_OS_CODE_LEN = 8;

/**
 * Generates a safe Firestore/localStorage identifier slug from a store display name.
 */
export function slugifyStoreId(rawName: string): string {
  const cleaned = rawName
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/^adonai\s+supermercados\s+/i, '')
    .replace(/^supermercado\s+adonai\s+/i, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 64);
  return cleaned || 'nova_loja';
}

/**
 * Suggests a concise uppercase OS code (3 chars) from a store display name.
 */
export function suggestStoreOsCode(rawName: string): string {
  const stripped = rawName
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/^adonai\s+supermercados\s+/i, '')
    .replace(/^supermercado\s+adonai\s+/i, '')
    .replace(/[^a-zA-Z0-9\s]/g, ' ')
    .trim();

  const words = stripped.split(/\s+/).filter(Boolean);
  if (words.length >= 3) {
    return (words[0][0] + words[1][0] + words[2][0]).toUpperCase();
  }
  if (words.length === 2) {
    return (words[0].slice(0, 2) + words[1][0]).toUpperCase();
  }
  if (words.length === 1) {
    return words[0].slice(0, 3).toUpperCase();
  }
  return 'LOJ';
}

export function sanitizeOsCode(rawCode: string, fallbackName: string): string {
  const cleaned = rawCode
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]/g, '')
    .toUpperCase()
    .slice(0, MAX_STORE_OS_CODE_LEN);
  return cleaned || suggestStoreOsCode(fallbackName);
}

/**
 * Builds a unique store ID that does not collide with existing stores.
 */
export function ensureUniqueStoreId(baseSlug: string, existingStores: StoreInfo[]): string {
  const used = new Set(existingStores.map((s) => s.id.toLowerCase()));
  const safeBase = isValidStoreId(baseSlug) ? baseSlug : 'nova_loja';
  if (!used.has(safeBase.toLowerCase())) return safeBase;
  let counter = 2;
  while (counter < 999) {
    const candidate = `${safeBase.slice(0, 58)}_${counter}`;
    if (!used.has(candidate.toLowerCase())) return candidate;
    counter += 1;
  }
  return `${safeBase.slice(0, 48)}_${Date.now().toString(36)}`;
}

export function sanitizeStoreInfoEntry(raw: unknown): StoreInfo | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const id = typeof obj.id === 'string' ? obj.id.trim() : '';
  const name = typeof obj.name === 'string' ? obj.name.trim().slice(0, MAX_STORE_NAME_LEN) : '';
  const addr = typeof obj.addr === 'string' ? obj.addr.trim().slice(0, MAX_STORE_ADDR_LEN) : '';
  if (!isValidStoreId(id) || name.length < 2) return null;
  const rawOsCode = typeof obj.osCode === 'string' ? obj.osCode.trim() : '';
  const osCode = rawOsCode ? sanitizeOsCode(rawOsCode, name) : undefined;
  return {
    id,
    name,
    addr,
    ...(osCode ? { osCode } : {}),
    isCustom: true,
  };
}

export function safeParseCustomStores(raw: string | null): StoreInfo[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>();
    const result: StoreInfo[] = [];
    for (const item of parsed) {
      const clean = sanitizeStoreInfoEntry(item);
      if (!clean || seen.has(clean.id)) continue;
      seen.add(clean.id);
      result.push(clean);
      if (result.length >= MAX_CUSTOM_STORES) break;
    }
    return result;
  } catch {
    return [];
  }
}

export function mergeStoresList(baseStores: StoreInfo[], customStores: StoreInfo[]): StoreInfo[] {
  const seen = new Set(baseStores.map((s) => s.id));
  const merged = [...baseStores];
  for (const store of customStores) {
    if (!store || !isValidStoreId(store.id) || seen.has(store.id)) continue;
    seen.add(store.id);
    merged.push({ ...store, isCustom: true });
  }
  return merged;
}

export function validateNewStoreInput(
  input: { name: string; addr: string; osCode: string },
  existingStores: StoreInfo[]
): { ok: true; store: StoreInfo } | { ok: false; error: string } {
  const trimmedName = input.name.trim();
  if (trimmedName.length < 2) {
    return { ok: false, error: 'Informe o nome da loja (mínimo 2 caracteres).' };
  }
  if (trimmedName.length > MAX_STORE_NAME_LEN) {
    return { ok: false, error: `O nome deve ter no máximo ${MAX_STORE_NAME_LEN} caracteres.` };
  }

  const normalizedName = trimmedName.toLowerCase();
  const duplicateName = existingStores.some((s) => s.name.trim().toLowerCase() === normalizedName);
  if (duplicateName) {
    return { ok: false, error: 'Já existe uma loja cadastrada com este nome.' };
  }

  const trimmedAddr = input.addr.trim().slice(0, MAX_STORE_ADDR_LEN);
  const baseSlug = slugifyStoreId(trimmedName);
  const uniqueId = ensureUniqueStoreId(baseSlug, existingStores);
  const osCode = sanitizeOsCode(input.osCode, trimmedName);

  return {
    ok: true,
    store: {
      id: uniqueId,
      name: trimmedName,
      addr: trimmedAddr,
      osCode,
      isCustom: true,
    },
  };
}
