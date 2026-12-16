// Sandbox: una gara singola costruita a mano (pista, Babbi, posizioni, inciampi, ordine e dadi)
// per provare le combinazioni di poteri. Vive fuori dalla partita normale e non viene salvata
// al suo posto, così non si può usare per barare.
import { getBabbo, hasBabbo } from './babbi';
import { syncGameBabbi, validateCustomBabbo } from './custom';
import { applyCommand, RULESET_VERSION, SCHEMA_VERSION } from './game';
import { advance, setupRace } from './race';
import { placesFor, PLAYER_COLORS } from './rules';
import { autoCommand } from './simulation';
import { getTrack, TRACKS } from './tracks';
import type { Controller, CustomBabboDef, GameState, Player, RaceRacer } from './types';

export const SANDBOX_MIN_RACERS = 2;
export const SANDBOX_MAX_RACERS = 6;
export const SANDBOX_MAX_PLAYERS = 6;
export const SANDBOX_MAX_DICE = 60;

export interface SandboxPlayer {
  name: string;
  color?: string;
  controller: Controller;
}

export interface SandboxRacer {
  babboId: string;
  /** Indice del giocatore proprietario in `players`. */
  owner: number;
  /** Casella di partenza. */
  pos: number;
  tripped?: boolean;
  /** Solo per il Copione: il potere che ha già copiato. */
  copied?: string;
}

export interface SandboxSetup {
  trackId: string;
  players: SandboxPlayer[];
  /** I Babbi in pista, nell'ordine di turno. */
  racers: SandboxRacer[];
  /** Dadi imposti, usati in ordine; finiti questi si tira a caso. */
  dice: number[];
  seed: number;
  /** Applica i poteri d'inizio gara (che possono cambiare le posizioni scelte). */
  raceStart: boolean;
  /** Posti a premio; di default come in una gara normale con quei Babbi. */
  places?: number;
  /** Quante gare conta il campionato finto (cambia solo i premi). */
  racesCount?: number;
  customBabbi?: CustomBabboDef[];
}

/** Controlla le impostazioni; l'elenco vuoto vuol dire che si può partire. */
export function validateSandbox(setup: SandboxSetup): string[] {
  const errors: string[] = [];
  const track = TRACKS.find((t) => t.id === setup.trackId);
  if (!track) errors.push('Pista sconosciuta.');
  if (setup.players.length < 1 || setup.players.length > SANDBOX_MAX_PLAYERS) {
    errors.push(`Servono da 1 a ${SANDBOX_MAX_PLAYERS} giocatori.`);
  }
  setup.players.forEach((p, i) => {
    if (!p.name.trim()) errors.push(`Il giocatore ${i + 1} non ha un nome.`);
  });
  if (setup.racers.length < SANDBOX_MIN_RACERS || setup.racers.length > SANDBOX_MAX_RACERS) {
    errors.push(`In pista servono da ${SANDBOX_MIN_RACERS} a ${SANDBOX_MAX_RACERS} Babbi.`);
  }
  for (const c of setup.customBabbi ?? []) errors.push(...validateCustomBabbo(c));
  const custom = new Set((setup.customBabbi ?? []).map((c) => c.id));
  setup.racers.forEach((r, i) => {
    const n = i + 1;
    if (!custom.has(r.babboId) && !hasBabbo(r.babboId)) errors.push(`Babbo ${n}: personaggio sconosciuto.`);
    if (!Number.isInteger(r.owner) || r.owner < 0 || r.owner >= setup.players.length) errors.push(`Babbo ${n}: giocatore non valido.`);
    if (track && (!Number.isInteger(r.pos) || r.pos < 0 || r.pos >= track.finishIndex)) {
      errors.push(`Babbo ${n}: la casella va da 0 a ${track.finishIndex - 1}.`);
    }
  });
  if (setup.dice.length > SANDBOX_MAX_DICE) errors.push(`Al massimo ${SANDBOX_MAX_DICE} dadi imposti.`);
  if (setup.dice.some((d) => !Number.isInteger(d) || d < 1 || d > 6)) errors.push('I dadi imposti vanno da 1 a 6.');
  if (!Number.isInteger(setup.seed)) errors.push('Il seme deve essere un numero intero.');
  return errors;
}

/** Costruisce la gara della sandbox, pronta per il primo turno. */
export function createSandboxRace(setup: SandboxSetup): GameState {
  const errors = validateSandbox(setup);
  if (errors.length) throw new Error(errors.join(' '));
  const players: Player[] = setup.players.map((p, i) => ({
    id: `p${i + 1}`,
    seat: i + 1,
    name: p.name.trim(),
    color: p.color ?? PLAYER_COLORS[i % PLAYER_COLORS.length],
    controller: p.controller,
    hand: [],
    used: [],
  }));
  const racers: RaceRacer[] = setup.racers.map((r, i) => ({
    id: `x${i}`,
    cardId: `card${i}`,
    babboId: r.babboId,
    ownerId: players[r.owner].id,
    pos: r.pos,
    status: 'active',
    tripped: r.tripped === true,
    copied: r.copied ?? null,
    place: null,
    mem: { once: {}, uses: {}, lastRound: {}, legsLastTurn: false, rested: false },
  }));
  const racesCount = setup.racesCount ?? 1;
  const seed = setup.seed >>> 0;
  const state: GameState = {
    schemaVersion: SCHEMA_VERSION,
    rulesetVersion: RULESET_VERSION,
    config: {
      players: players.map((p) => ({ name: p.name, color: p.color, controller: p.controller })),
      racesCount,
      distribution: 'random',
      doubleRacers: false,
      trackIds: Array.from({ length: racesCount }, () => setup.trackId),
      seed,
      customBabbi: setup.customBabbi?.length ? setup.customBabbi : undefined,
      sandbox: true,
    },
    phase: 'racing',
    players,
    rng: seed,
    draft: null,
    selection: null,
    race: {
      index: 0,
      trackId: setup.trackId,
      places: setup.places ?? placesFor(racers.length),
      racers,
      order: racers.map((r) => r.id),
      pointer: 0,
      round: 1,
      podium: [],
      turn: null,
      extraNext: null,
      lastFace: null,
      lastRoll: null,
      turnsPlayed: 0,
      ended: false,
      endReason: null,
      startPlayerId: racers[0].ownerId,
    },
    raceIndex: 0,
    decision: null,
    nextDecisionId: 0,
    ledger: [],
    log: [],
    nextLogId: 0,
    nextId: 1000,
    history: [],
    nextStartPlayerId: null,
    forcedDice: setup.dice.slice(),
  };
  syncGameBabbi(state);
  if (setup.raceStart) setupRace(state);
  advance(state);
  return state;
}

/** Aggiunge dadi imposti in coda (o li sostituisce tutti). Solo per la sandbox. */
export function withForcedDice(state: GameState, dice: number[], replace = false): GameState {
  if (!state.config.sandbox) throw new Error('I dadi imposti si usano solo nella sandbox.');
  const clean = dice.filter((d) => Number.isInteger(d) && d >= 1 && d <= 6);
  const queue = replace ? clean : [...(state.forcedDice ?? []), ...clean];
  return { ...state, forcedDice: queue.slice(0, SANDBOX_MAX_DICE) };
}

/**
 * Fa giocare le CPU al posto di tutti (umani compresi) fino alla fine del turno in corso
 * o fino alla fine della gara.
 */
export function autoPlay(state: GameState, until: 'turn' | 'race'): GameState {
  let s = state;
  const startTurn = s.race?.turnsPlayed ?? 0;
  for (let guard = 0; guard < 50000; guard++) {
    if (s.phase !== 'racing' || !s.decision) break;
    if (until === 'turn' && (s.race?.turnsPlayed ?? 0) !== startTurn) break;
    const cmd = autoCommand(s);
    if (!cmd) break;
    const res = applyCommand(s, cmd);
    if (!res.ok) break;
    s = res.state;
  }
  return s;
}

/** Legge una sequenza di dadi scritta a mano ("6 1 3", "6,1,3", "613"). */
export function parseDice(text: string): number[] {
  const digits = text.match(/[1-6]/g) ?? [];
  return digits.map(Number).slice(0, SANDBOX_MAX_DICE);
}

export const SANDBOX_FORMAT = 'corsa-dei-babbi/sandbox';

/** Impostazioni, seme e registro della gara, da salvare o condividere. */
export function exportSandbox(setup: SandboxSetup, state: GameState): string {
  const rc = state.race;
  const finished = state.phase !== 'racing' || rc?.ended === true;
  const podium = state.history[0]?.podium ?? rc?.podium ?? [];
  const data = {
    format: SANDBOX_FORMAT,
    schemaVersion: 1,
    rulesetVersion: RULESET_VERSION,
    setup,
    seed: setup.seed,
    finished,
    turnsPlayed: rc?.turnsPlayed ?? 0,
    podium: podium.map((p) => ({ place: p.place, babbo: getBabbo(p.babboId).name, player: state.players.find((x) => x.id === p.playerId)?.name })),
    points: state.players.map((p) => ({
      player: p.name,
      total: state.ledger.filter((e) => e.playerId === p.id).reduce((s, e) => s + e.delta, 0),
    })),
    events: state.log.map((l) => ({ kind: l.kind, text: l.text })),
  };
  return JSON.stringify(data, null, 2);
}

/** Impostazioni di partenza: due Babbi del gioco sulla pista più semplice. */
export function defaultSandboxSetup(): SandboxSetup {
  const track = getTrack('domenica');
  return {
    trackId: track.id,
    players: [
      { name: 'Tu', controller: 'human' },
      { name: 'CPU', controller: 'bot' },
    ],
    racers: [
      { babboId: 'natale', owner: 0, pos: 0 },
      { babboId: 'ciclista', owner: 1, pos: 0 },
    ],
    dice: [],
    seed: 1,
    raceStart: true,
  };
}
