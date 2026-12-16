// Salvataggio locale. localStorage può mancare o lanciare eccezioni: ogni accesso è protetto.
import { RULESET_VERSION } from '../engine';
import type { GameState } from '../engine';

export type BotSpeed = 'lento' | 'normale' | 'veloce' | 'istantaneo';

export interface Settings {
  botSpeed: BotSpeed;
  secretSelection: boolean;
}

export interface SaveFile {
  schemaVersion: 1;
  rulesetVersion: string;
  savedAt: string;
  game: GameState | null;
  settings: Settings;
}

const KEY = 'corsa-dei-babbi.save.v1';

export const DEFAULT_SETTINGS: Settings = { botSpeed: 'normale', secretSelection: true };

export const BOT_DELAY: Record<BotSpeed, number> = { lento: 1300, normale: 700, veloce: 250, istantaneo: 0 };

export function isValidSave(data: unknown): data is SaveFile {
  if (!data || typeof data !== 'object') return false;
  const d = data as Partial<SaveFile>;
  if (d.schemaVersion !== 1 || !d.settings) return false;
  if (d.game) {
    const g = d.game as Partial<GameState>;
    if (g.schemaVersion !== 1 || g.rulesetVersion !== RULESET_VERSION || !Array.isArray(g.players)) return false;
  }
  return true;
}

export function makeSave(game: GameState | null, settings: Settings): SaveFile {
  return { schemaVersion: 1, rulesetVersion: RULESET_VERSION, savedAt: new Date().toISOString(), game, settings };
}

export function loadLocal(): SaveFile | null {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return null;
    const data: unknown = JSON.parse(raw);
    return isValidSave(data) ? data : null;
  } catch {
    return null;
  }
}

export function saveLocal(save: SaveFile): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(save));
  } catch {
    // Archiviazione non disponibile: la partita continua solo in memoria.
  }
}

/** Seme casuale per una partita nuova (fuori dal render dei componenti). */
export function randomSeed(): number {
  return Math.floor(Math.random() * 2 ** 31);
}
