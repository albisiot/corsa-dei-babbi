// Libreria dei Babbi creati nell'editor: salvataggio locale, esportazione e importazione.
// localStorage può mancare o lanciare eccezioni: ogni accesso è protetto.
import { LOOK_OPTIONS, NAME_MAX, POWER_MAX, TEXT_MAX, isBuiltInBabbo, normalizeRule, validateCustomBabbo } from '../engine';
import type { BabboLook, CustomBabboDef } from '../engine';

const KEY = 'corsa-dei-babbi.babbi.v1';
export const LIBRARY_FORMAT = 'corsa-dei-babbi/babbi';

export interface LibraryFile {
  format: typeof LIBRARY_FORMAT;
  schemaVersion: 1;
  babbi: CustomBabboDef[];
}

/** Tiene solo i Babbi validi e senza identificativi ripetuti. */
export function cleanLibrary(list: unknown): CustomBabboDef[] {
  if (!Array.isArray(list)) return [];
  const seen = new Set<string>();
  const out: CustomBabboDef[] = [];
  for (const item of list) {
    if (validateCustomBabbo(item).length > 0) continue;
    const def = item as CustomBabboDef;
    if (seen.has(def.id)) continue;
    seen.add(def.id);
    out.push(def);
  }
  return out;
}

export function isLibraryFile(data: unknown): data is LibraryFile {
  if (!data || typeof data !== 'object') return false;
  const d = data as Partial<LibraryFile>;
  return d.schemaVersion === 1 && Array.isArray(d.babbi);
}

export function loadLibrary(): CustomBabboDef[] {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return [];
    const data: unknown = JSON.parse(raw);
    return isLibraryFile(data) ? cleanLibrary(data.babbi) : [];
  } catch {
    return [];
  }
}

export function makeLibraryFile(babbi: CustomBabboDef[]): LibraryFile {
  return { format: LIBRARY_FORMAT, schemaVersion: 1, babbi };
}

export function saveLibrary(babbi: CustomBabboDef[]): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(makeLibraryFile(babbi)));
  } catch {
    // Archiviazione non disponibile: la libreria resta solo in memoria.
  }
}

export function exportLibrary(babbi: CustomBabboDef[]): string {
  return JSON.stringify(makeLibraryFile(babbi), null, 2);
}

function slug(name: string): string {
  const s = name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 20);
  return s || 'babbo';
}

/** Nuovo identificativo libero (da chiamare negli eventi, non durante il render). */
export function newBabboId(name: string, taken: Iterable<string>): string {
  const used = new Set(taken);
  for (;;) {
    const id = `mio-${slug(name)}-${Math.random().toString(36).slice(2, 7)}`;
    if (!used.has(id) && !isBuiltInBabbo(id)) return id;
  }
}

const SKINS = ['#f6d7bd', '#f1c6a3', '#e0ac85', '#c98e64', '#a86f4a', '#7d4f32', '#5c3a24'];
const HAIRS = ['#2b1d14', '#4a3222', '#6b4a2b', '#a87443', '#d9b26b', '#c4c4c4', '#ececec', '#8a2f1d'];
const SHIRTS = ['#c0392b', '#2f6fb3', '#2e8b57', '#f0a020', '#7b4fa6', '#e0607e', '#1f8a8a', '#4b4b4b', '#e8e2d0'];

export const LOOK_PALETTES = { skins: SKINS, hairs: HAIRS, shirts: SHIRTS };

function pick<T>(list: readonly T[]): T {
  return list[Math.floor(Math.random() * list.length)];
}

/** Aspetto casuale (da chiamare negli eventi, non durante il render). */
export function randomLook(): BabboLook {
  const look: BabboLook = {
    skin: pick(SKINS),
    hair: pick(HAIRS),
    shirt: pick(SHIRTS),
    hat: pick(LOOK_OPTIONS.hats),
    beard: pick(LOOK_OPTIONS.beards),
    glasses: pick(LOOK_OPTIONS.glasses),
  };
  if (Math.random() < 0.5) look.hatColor = pick(SHIRTS);
  if (Math.random() < 0.2) look.bald = true;
  return look;
}

export function blankBabbo(taken: Iterable<string>): CustomBabboDef {
  return {
    id: newBabboId('nuovo', taken),
    custom: true,
    name: 'Nuovo Babbo',
    power: 'Potere segreto',
    text: '',
    category: 'velocità',
    rating: 5,
    look: randomLook(),
    rules: [normalizeRule({ when: 'ownMove', cond: 'isLast', effect: 'steps', amount: 1 })],
  };
}

export interface ImportResult {
  babbi: CustomBabboDef[];
  errors: string[];
}

/**
 * Legge un file di Babbi (anche un singolo Babbo o un elenco). I testi troppo lunghi vengono
 * accorciati, le regole corrette, e chi ha un identificativo già usato ne riceve uno nuovo.
 */
export function parseImport(text: string, taken: Iterable<string>): ImportResult {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { babbi: [], errors: ['Il testo non è un file di Babbi valido (JSON non leggibile).'] };
  }
  const list: unknown[] = isLibraryFile(data) ? data.babbi : Array.isArray(data) ? data : data && typeof data === 'object' ? [data] : [];
  if (list.length === 0) return { babbi: [], errors: ['Nel file non ci sono Babbi.'] };
  const used = new Set(taken);
  const babbi: CustomBabboDef[] = [];
  const errors: string[] = [];
  for (const raw of list) {
    if (!raw || typeof raw !== 'object') {
      errors.push('Un elemento del file non è un Babbo.');
      continue;
    }
    const r = raw as Partial<CustomBabboDef>;
    const name = typeof r.name === 'string' ? r.name.trim().slice(0, NAME_MAX) : '';
    const candidate: CustomBabboDef = {
      ...(r as CustomBabboDef),
      custom: true,
      name,
      power: typeof r.power === 'string' ? r.power.trim().slice(0, POWER_MAX) : '',
      text: typeof r.text === 'string' ? r.text.slice(0, TEXT_MAX) : '',
      rating: typeof r.rating === 'number' ? Math.max(1, Math.min(10, Math.round(r.rating))) : 5,
      rules: Array.isArray(r.rules) ? r.rules.slice(0, 3).map((x) => normalizeRule(x ?? {})) : [],
    };
    if (typeof candidate.id !== 'string' || used.has(candidate.id) || isBuiltInBabbo(candidate.id) || !/^[a-z0-9-]{3,40}$/.test(candidate.id)) {
      candidate.id = newBabboId(name || 'babbo', used);
    }
    const problems = validateCustomBabbo(candidate);
    if (problems.length > 0) {
      errors.push(...problems);
      continue;
    }
    used.add(candidate.id);
    babbi.push(candidate);
  }
  return { babbi, errors };
}
