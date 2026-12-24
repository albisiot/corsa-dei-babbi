// Funzioni di supporto condivise dal motore. Operano su una copia di lavoro dello stato.
import { getBabbo } from './babbi';
import { rollDie } from './rng';
import type { GameState, LogKind, Player, RaceRacer, RaceState } from './types';

/** Dado di gara: usa i dadi imposti (test/sandbox) se presenti. */
export function drawDie(state: GameState): number {
  if (state.forcedDice && state.forcedDice.length > 0) return state.forcedDice.shift() as number;
  return rollDie(state);
}

export function newId(state: GameState, prefix: string): string {
  state.nextId += 1;
  return `${prefix}${state.nextId}`;
}

export function log(
  state: GameState,
  kind: LogKind,
  text: string,
  extra: { racerId?: string; abilityId?: string } = {},
): void {
  state.nextLogId += 1;
  state.log.push({
    id: state.nextLogId,
    race: state.raceIndex,
    turn: state.race?.turn?.number ?? 0,
    kind,
    text,
    ...extra,
  });
  // Teniamo il registro entro limiti ragionevoli per il salvataggio.
  if (state.log.length > 1500) state.log.splice(0, state.log.length - 1200);
}

export function getPlayer(state: GameState, playerId: string): Player {
  const p = state.players.find((x) => x.id === playerId);
  if (!p) throw new Error(`Giocatore sconosciuto: ${playerId}`);
  return p;
}

export function race(state: GameState): RaceState {
  if (!state.race) throw new Error('Nessuna gara in corso');
  return state.race;
}

export function getRacer(state: GameState, racerId: string): RaceRacer {
  const r = race(state).racers.find((x) => x.id === racerId);
  if (!r) throw new Error(`Babbo in gara sconosciuto: ${racerId}`);
  return r;
}

/**
 * Potere effettivo: per il Copione è quello copiato. Un Babbo personalizzato che ha copiato un
 * potere lo aggiunge alle sue regole (vedi customOf), quindi anche qui vale quello copiato.
 */
export function abilityOf(r: RaceRacer): string | null {
  if (r.muted) return null;
  if (r.babboId === 'copione') return r.copied;
  return r.copied ?? r.babboId;
}

export function has(r: RaceRacer, abilityId: string): boolean {
  return r.status === 'active' && (abilityOf(r) === abilityId || (!r.muted && r.copiedMore?.includes(abilityId) === true));
}

export function isActive(r: RaceRacer): boolean {
  return r.status === 'active';
}

export function activeRacers(state: GameState): RaceRacer[] {
  return race(state).racers.filter(isActive);
}

/** Nome leggibile: "Babbo Natale (Giulia)". */
export function racerLabel(state: GameState, r: RaceRacer): string {
  const owner = getPlayer(state, r.ownerId);
  return `${getBabbo(r.babboId).name} (${owner.name})`;
}

export function labelById(state: GameState, racerId: string): string {
  return racerLabel(state, getRacer(state, racerId));
}

/**
 * Racer in ordine di priorità per trigger contemporanei: prima l'attivo,
 * poi gli altri secondo l'ordine di turno a partire da chi segue l'attivo.
 */
export function priorityOrder(state: GameState): RaceRacer[] {
  const rc = race(state);
  const activeId = rc.turn?.racerId ?? null;
  const n = rc.order.length;
  const startIdx = activeId ? rc.order.indexOf(activeId) : 0;
  const ids: string[] = [];
  for (let k = 0; k < n; k++) ids.push(rc.order[(startIdx + k + n) % n]);
  return ids.map((id) => getRacer(state, id));
}

export function playerTotal(state: GameState, playerId: string): number {
  return state.ledger.filter((e) => e.playerId === playerId).reduce((s, e) => s + e.delta, 0);
}

export function addPoints(
  state: GameState,
  playerId: string,
  delta: number,
  reason: string,
  kind: 'place' | 'bonus',
  racerId?: string,
): number {
  const total = playerTotal(state, playerId);
  const applied = Math.max(delta, -total); // il totale non scende sotto zero
  if (applied === 0) return 0;
  state.nextId += 1;
  state.ledger.push({
    id: state.nextId,
    playerId,
    race: state.raceIndex,
    delta: applied,
    reason,
    racerId,
    kind,
  });
  return applied;
}

export function leaders(state: GameState, exclude?: string): RaceRacer[] {
  const list = activeRacers(state).filter((r) => r.id !== exclude);
  if (list.length === 0) return [];
  const max = Math.max(...list.map((r) => r.pos));
  return list.filter((r) => r.pos === max);
}

export function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}
