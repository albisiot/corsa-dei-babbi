// API pubblica del motore: creazione partita, comandi validati, viste.
import { BABBI, isBuiltInBabbo } from './babbi';
import { getPlayer, log, newId } from './core';
import { syncGameBabbi, validateCustomBabbo } from './custom';
import { shuffle } from './rng';
import { answerRaceDecision, dieOff, startRace } from './race';
import {
  MAX_PLAYERS,
  MAX_RACES,
  MIN_PLAYERS,
  draftWaveOrder,
  handSize,
  picksPerWave,
  racersPerRace,
} from './rules';
import { getTrack } from './tracks';
import type { Card, Command, CommandResult, GameConfig, GameState, Player } from './types';

export const RULESET_VERSION = 'babbi-1.0';
export const SCHEMA_VERSION = 1 as const;

export function validateConfig(config: GameConfig): string[] {
  const errors: string[] = [];
  const n = config.players.length;
  if (n < MIN_PLAYERS || n > MAX_PLAYERS) errors.push(`Servono da ${MIN_PLAYERS} a ${MAX_PLAYERS} giocatori.`);
  if (config.racesCount < 1 || config.racesCount > MAX_RACES) errors.push(`Le gare devono essere da 1 a ${MAX_RACES}.`);
  if (config.trackIds.length !== config.racesCount) errors.push('Serve una pista per ogni gara.');
  for (const t of config.trackIds) {
    try {
      getTrack(t);
    } catch {
      errors.push(`Pista sconosciuta: ${t}`);
    }
  }
  config.players.forEach((p, i) => {
    if (!p.name.trim()) errors.push(`Il giocatore ${i + 1} non ha un nome.`);
  });
  const custom = config.customBabbi ?? [];
  const customIds = new Set<string>();
  for (const def of custom) {
    errors.push(...validateCustomBabbo(def));
    if (customIds.has(def.id)) errors.push(`Babbo personalizzato ripetuto: ${def.name}`);
    customIds.add(def.id);
  }
  const pool = defaultPool(config);
  if (pool.length < 4) errors.push('Servono almeno 4 Babbi nel mazzo.');
  for (const id of pool) if (!isBuiltInBabbo(id) && !customIds.has(id)) errors.push(`Babbo sconosciuto: ${id}`);
  return errors;
}

/** Babbi nel mazzo: quelli indicati, oppure tutti quelli del gioco più i personalizzati. */
function defaultPool(config: GameConfig): string[] {
  return config.pool ?? [...BABBI.map((b) => b.id), ...(config.customBabbi ?? []).map((b) => b.id)];
}

/** Mazzo di carte con id unici; se servono più carte del catalogo, si aggiungono copie. */
function buildDeck(state: GameState, pool: string[], needed: number): Card[] {
  const deck: Card[] = [];
  while (deck.length < needed) {
    for (const babboId of shuffle(state, pool)) deck.push({ id: newId(state, 'c'), babboId });
  }
  return deck;
}

export function createGame(config: GameConfig): GameState {
  const errors = validateConfig(config);
  if (errors.length) throw new Error(errors.join(' '));
  syncGameBabbi({ config });
  const players: Player[] = config.players.map((p, i) => ({
    id: `p${i + 1}`,
    seat: i + 1,
    name: p.name.trim(),
    color: p.color,
    controller: p.controller,
    hand: [],
    used: [],
  }));
  const state: GameState = {
    schemaVersion: SCHEMA_VERSION,
    rulesetVersion: RULESET_VERSION,
    config: structuredClone(config),
    phase: 'selection',
    players,
    rng: config.seed | 0,
    draft: null,
    selection: null,
    race: null,
    raceIndex: 0,
    decision: null,
    nextDecisionId: 0,
    ledger: [],
    log: [],
    nextLogId: 0,
    nextId: 0,
    history: [],
    nextStartPlayerId: null,
  };
  const n = players.length;
  const hand = handSize(n, config.racesCount, config.doubleRacers);
  const deck = buildDeck(state, defaultPool(config), n * hand);
  log(state, 'info', `Nuova partita: ${n} giocatori, ${config.racesCount} ${config.racesCount === 1 ? 'gara' : 'gare'}, ${hand} Babbi a testa.`);
  if (config.distribution === 'random') {
    for (let k = 0; k < hand; k++) {
      for (const p of players) p.hand.push(deck.shift() as Card);
    }
    log(state, 'info', 'Squadre distribuite a caso.');
    enterSelection(state);
  } else {
    const first = dieOff(state, players.map((p) => p.id), 'primo a scegliere nel draft');
    const firstIndex = players.findIndex((p) => p.id === first);
    state.phase = 'draft';
    state.draft = {
      wave: 0,
      totalWaves: Math.ceil(hand / picksPerWave(n)),
      market: [],
      order: [],
      pickIndex: 0,
      deck,
      firstPlayerIndex: firstIndex,
    };
    openWave(state);
  }
  return state;
}

function openWave(state: GameState): void {
  const d = state.draft;
  if (!d) return;
  const n = state.players.length;
  const hand = handSize(n, state.config.racesCount, state.config.doubleRacers);
  const remaining = hand - state.players[0].hand.length;
  const k = Math.min(picksPerWave(n), remaining);
  d.market = d.deck.splice(0, n * k);
  d.order = draftWaveOrder(
    state.players.map((p) => p.id),
    (d.firstPlayerIndex + d.wave) % n,
    k,
  );
  d.pickIndex = 0;
  log(state, 'info', `Draft, ondata ${d.wave + 1} di ${d.totalWaves}: ${d.market.length} Babbi sul mercato.`);
}

function enterSelection(state: GameState): void {
  state.phase = 'selection';
  state.draft = null;
  state.decision = null;
  state.race = null;
  state.selection = { locked: {} };
  const rpr = racersPerRace(state.players.length, state.config.doubleRacers);
  // Se a un giocatore restano esattamente le carte necessarie, la scelta è obbligata.
  for (const p of state.players) {
    if (p.hand.length === rpr) state.selection.locked[p.id] = p.hand.map((c) => c.id);
  }
  maybeStartRace(state);
}

function maybeStartRace(state: GameState): void {
  const sel = state.selection;
  if (!sel) return;
  if (state.players.every((p) => sel.locked[p.id])) {
    log(state, 'info', 'Tutte le scelte sono state rivelate.');
    startRace(state);
  }
}

/** Chi deve agire adesso (può essere più di un giocatore nella selezione). */
export function pendingPlayers(state: GameState): string[] {
  switch (state.phase) {
    case 'draft': {
      const d = state.draft;
      return d ? [d.order[d.pickIndex]] : [];
    }
    case 'selection': {
      const sel = state.selection;
      return sel ? state.players.filter((p) => !sel.locked[p.id]).map((p) => p.id) : [];
    }
    case 'racing':
      return state.decision ? [state.decision.playerId] : [];
    default:
      return [];
  }
}

export function getLegalCommands(state: GameState, playerId: string): Command[] {
  syncGameBabbi(state);
  const cmds: Command[] = [];
  if (state.phase === 'draft' && state.draft && state.draft.order[state.draft.pickIndex] === playerId) {
    for (const c of state.draft.market) cmds.push({ type: 'DRAFT_PICK', playerId, cardId: c.id });
  }
  if (state.phase === 'selection' && state.selection && !state.selection.locked[playerId]) {
    const p = getPlayer(state, playerId);
    const rpr = racersPerRace(state.players.length, state.config.doubleRacers);
    if (rpr === 1) {
      for (const c of p.hand) cmds.push({ type: 'LOCK_SELECTION', playerId, cardIds: [c.id] });
    } else {
      for (const a of p.hand) for (const b of p.hand) if (a.id !== b.id) cmds.push({ type: 'LOCK_SELECTION', playerId, cardIds: [a.id, b.id] });
    }
  }
  if (state.phase === 'racing' && state.decision && state.decision.playerId === playerId) {
    for (const o of state.decision.options) {
      cmds.push({ type: 'ANSWER', playerId, decisionId: state.decision.id, optionId: o.id });
    }
  }
  if (state.phase === 'raceResults') cmds.push({ type: 'CONTINUE' });
  return cmds;
}

/** Applica un comando validato. Lo stato in ingresso non viene mai modificato. */
export function applyCommand(input: GameState, cmd: Command): CommandResult {
  const fail = (error: string): CommandResult => ({ state: input, ok: false, error });
  syncGameBabbi(input);
  const state = structuredClone(input);
  switch (cmd.type) {
    case 'DRAFT_PICK': {
      const d = state.draft;
      if (state.phase !== 'draft' || !d) return fail('Non siamo nel draft.');
      if (d.order[d.pickIndex] !== cmd.playerId) return fail('Non è il tuo turno di scelta.');
      const idx = d.market.findIndex((c) => c.id === cmd.cardId);
      if (idx < 0) return fail('Carta non disponibile sul mercato.');
      const [card] = d.market.splice(idx, 1);
      const p = getPlayer(state, cmd.playerId);
      p.hand.push(card);
      d.pickIndex += 1;
      if (d.pickIndex >= d.order.length) {
        d.wave += 1;
        if (d.wave >= d.totalWaves) {
          log(state, 'info', 'Draft concluso.');
          enterSelection(state);
        } else {
          openWave(state);
        }
      }
      return { state, ok: true };
    }
    case 'LOCK_SELECTION': {
      const sel = state.selection;
      if (state.phase !== 'selection' || !sel) return fail('Non siamo nella scelta pre-gara.');
      if (sel.locked[cmd.playerId]) return fail('Scelta già confermata.');
      const p = getPlayer(state, cmd.playerId);
      const rpr = racersPerRace(state.players.length, state.config.doubleRacers);
      if (cmd.cardIds.length !== rpr) return fail(`Devi scegliere ${rpr === 1 ? '1 Babbo' : `${rpr} Babbi`}.`);
      if (new Set(cmd.cardIds).size !== cmd.cardIds.length) return fail('Carte duplicate.');
      if (!cmd.cardIds.every((id) => p.hand.some((c) => c.id === id))) return fail('Carta non nella tua squadra.');
      sel.locked[cmd.playerId] = cmd.cardIds.slice();
      maybeStartRace(state);
      return { state, ok: true };
    }
    case 'ANSWER': {
      const d = state.decision;
      if (state.phase !== 'racing' || !d) return fail('Nessuna decisione in sospeso.');
      if (d.id !== cmd.decisionId) return fail('Decisione scaduta.');
      if (d.playerId !== cmd.playerId) return fail('Non tocca a te decidere.');
      if (!d.options.some((o) => o.id === cmd.optionId)) return fail('Opzione non valida.');
      answerRaceDecision(state, cmd.optionId);
      return { state, ok: true };
    }
    case 'CONTINUE': {
      if (state.phase !== 'raceResults') return fail('Niente da proseguire.');
      state.raceIndex += 1;
      if (state.raceIndex >= state.config.racesCount) {
        state.phase = 'gameResults';
        state.race = null;
        log(state, 'race', 'Campionato concluso!');
      } else {
        enterSelection(state);
      }
      return { state, ok: true };
    }
  }
}
