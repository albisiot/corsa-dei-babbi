// Strumenti per test e sandbox: costruiscono una gara con posizioni e dadi imposti.
import { syncGameBabbi } from './custom';
import { applyCommand, RULESET_VERSION, SCHEMA_VERSION } from './game';
import { advance, setupRace } from './race';
import { placesFor, PLAYER_COLORS } from './rules';
import type { CustomBabboDef, GameState, Player, RaceRacer } from './types';

export interface TestRacer {
  babbo: string;
  pos?: number;
  owner?: number;
  tripped?: boolean;
  copied?: string;
}

export interface TestRaceOptions {
  racers: TestRacer[];
  track?: string;
  dice?: number[];
  places?: number;
  setup?: boolean;
  racesCount?: number;
  /** Babbi personalizzati disponibili nella gara. */
  custom?: CustomBabboDef[];
}

export function makeRaceState(opts: TestRaceOptions): GameState {
  const owners = opts.racers.map((r, i) => r.owner ?? i);
  const nPlayers = Math.max(...owners) + 1;
  const players: Player[] = Array.from({ length: nPlayers }, (_, i) => ({
    id: `p${i + 1}`,
    seat: i + 1,
    name: `G${i + 1}`,
    color: PLAYER_COLORS[i % PLAYER_COLORS.length],
    controller: 'human',
    hand: [],
    used: [],
  }));
  const trackId = opts.track ?? 'domenica';
  const racers: RaceRacer[] = opts.racers.map((r, i) => ({
    id: `x${i}`,
    cardId: `card${i}`,
    babboId: r.babbo,
    ownerId: `p${owners[i] + 1}`,
    pos: r.pos ?? 0,
    status: 'active',
    tripped: r.tripped ?? false,
    copied: r.copied ?? null,
    place: null,
    mem: { once: {}, uses: {}, lastRound: {}, legsLastTurn: false, rested: false },
  }));
  const racesCount = opts.racesCount ?? 1;
  const state: GameState = {
    schemaVersion: SCHEMA_VERSION,
    rulesetVersion: RULESET_VERSION,
    config: {
      players: players.map((p) => ({ name: p.name, color: p.color, controller: 'human' })),
      racesCount,
      distribution: 'random',
      doubleRacers: false,
      trackIds: Array.from({ length: racesCount }, () => trackId),
      seed: 42,
      customBabbi: opts.custom,
    },
    phase: 'racing',
    players,
    rng: 42,
    draft: null,
    selection: null,
    race: {
      index: 0,
      trackId,
      places: opts.places ?? placesFor(racers.length),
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
      startPlayerId: 'p1',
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
    forcedDice: opts.dice ? opts.dice.slice() : [],
  };
  syncGameBabbi(state);
  if (opts.setup) setupRace(state);
  advance(state);
  return state;
}

/** Risponde alla decisione pendente con l'opzione indicata. */
export function answer(state: GameState, optionId: string): GameState {
  const d = state.decision;
  if (!d) throw new Error('Nessuna decisione pendente');
  const res = applyCommand(state, { type: 'ANSWER', playerId: d.playerId, decisionId: d.id, optionId });
  if (!res.ok) throw new Error(res.error);
  return res.state;
}

/** Gioca il turno corrente scegliendo le opzioni in ordine, poi "roll"/"keep"/"skip" per default. */
export function playTurn(state: GameState, choices: string[] = []): GameState {
  const startTurn = state.race?.turnsPlayed ?? 0;
  let s = state;
  const queue = choices.slice();
  let guard = 0;
  while (s.phase === 'racing' && s.race && s.race.turnsPlayed === startTurn && s.decision) {
    if (guard++ > 20) throw new Error('playTurn: troppe decisioni');
    const d = s.decision;
    const ids = d.options.map((o) => o.id);
    let pick = queue.length > 0 && ids.includes(queue[0]) ? (queue.shift() as string) : null;
    if (!pick) pick = ['roll', 'keep', 'skip'].find((x) => ids.includes(x)) ?? ids[0];
    s = answer(s, pick);
  }
  return s;
}

export function pos(state: GameState, index: number): number {
  return state.race?.racers[index].pos ?? -1;
}

export function racerAt(state: GameState, index: number): RaceRacer {
  const r = state.race?.racers[index];
  if (!r) throw new Error('racer mancante');
  return r;
}

export function points(state: GameState, playerIndex: number): number {
  return state.ledger.filter((e) => e.playerId === `p${playerIndex + 1}`).reduce((s, e) => s + e.delta, 0);
}

export function activations(state: GameState, abilityId: string): number {
  return state.log.filter((l) => l.kind === 'ability' && l.abilityId === abilityId).length;
}
