// Impostazioni della sandbox salvate in questo browser. Si salva solo la preparazione, mai la gara:
// la gara di prova vive in memoria e non può sostituire la partita normale.
import { defaultSandboxSetup, getTrack, SANDBOX_MAX_DICE, SANDBOX_MAX_PLAYERS, SANDBOX_MAX_RACERS, TRACKS } from '../engine';
import type { Controller, SandboxPlayer, SandboxRacer, SandboxSetup } from '../engine';

const KEY = 'corsa-dei-babbi.sandbox.v1';

function int(v: unknown, min: number, max: number, def: number): number {
  return typeof v === 'number' && Number.isInteger(v) ? Math.max(min, Math.min(max, v)) : def;
}

/**
 * Rende utilizzabili impostazioni lette dal browser: valori fuori misura vengono corretti e i
 * Babbi che non esistono più (per esempio cancellati dall'editor) vengono sostituiti.
 */
export function cleanSandboxSetup(data: unknown, knownBabbi: Set<string>): SandboxSetup {
  const def = defaultSandboxSetup();
  if (!data || typeof data !== 'object') return def;
  const d = data as Partial<SandboxSetup>;
  const trackId = TRACKS.some((t) => t.id === d.trackId) ? (d.trackId as string) : def.trackId;
  const finish = getTrack(trackId).finishIndex;
  const players: SandboxPlayer[] = (Array.isArray(d.players) ? d.players : [])
    .slice(0, SANDBOX_MAX_PLAYERS)
    .filter((p): p is SandboxPlayer => !!p && typeof p === 'object')
    .map((p, i) => ({
      name: typeof p.name === 'string' && p.name.trim() ? p.name.slice(0, 18) : `Giocatore ${i + 1}`,
      color: typeof p.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(p.color) ? p.color : undefined,
      controller: (p.controller === 'bot' ? 'bot' : 'human') as Controller,
    }));
  if (players.length === 0) return def;
  const fallback = [...knownBabbi][0] ?? 'natale';
  const racers: SandboxRacer[] = (Array.isArray(d.racers) ? d.racers : [])
    .slice(0, SANDBOX_MAX_RACERS)
    .filter((r): r is SandboxRacer => !!r && typeof r === 'object')
    .map((r) => ({
      babboId: typeof r.babboId === 'string' && knownBabbi.has(r.babboId) ? r.babboId : fallback,
      owner: int(r.owner, 0, players.length - 1, 0),
      pos: int(r.pos, 0, finish - 1, 0),
      tripped: r.tripped === true,
    }));
  if (racers.length < 2) return { ...def, players };
  const dice = (Array.isArray(d.dice) ? d.dice : []).filter((x) => Number.isInteger(x) && x >= 1 && x <= 6).slice(0, SANDBOX_MAX_DICE);
  return {
    trackId,
    players,
    racers,
    dice,
    seed: int(d.seed, 0, 2 ** 31 - 1, def.seed),
    raceStart: d.raceStart !== false,
  };
}

export function loadSandboxSetup(knownBabbi: Set<string>): SandboxSetup {
  try {
    const raw = window.localStorage.getItem(KEY);
    return cleanSandboxSetup(raw ? JSON.parse(raw) : null, knownBabbi);
  } catch {
    return defaultSandboxSetup();
  }
}

export function saveSandboxSetup(setup: SandboxSetup): void {
  try {
    // I Babbi personalizzati restano nella libreria: qui basta il loro identificativo.
    const { customBabbi: _omit, ...rest } = setup;
    void _omit;
    window.localStorage.setItem(KEY, JSON.stringify(rest));
  } catch {
    // Archiviazione non disponibile: le impostazioni valgono solo per questa visita.
  }
}
