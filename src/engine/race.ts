// Macchina a stati della gara: scheduler dei turni, pipeline del turno e risolutore degli effetti.
import {
  actionOptions,
  applyPost,
  applyPre,
  arrivalTriggers,
  computeMainMove,
  faceTriggers,
  finishTriggers,
  passTriggers,
  postOptions,
  preOptions,
  raceSetup,
  rerollsFor,
  turnStartEffects,
  updateCopione,
  USE_LIMITS,
  usesLeft,
  type Effect,
  type Src,
} from './abilities';
import { getBabbo } from './babbi';
import {
  activeRacers,
  addPoints,
  getPlayer,
  getRacer,
  has,
  isActive,
  log,
  playerTotal,
  race,
  racerLabel,
} from './core';
import { rollDie } from './rng';
import { placePoints, placesFor, racersPerRace } from './rules';
import { getTrack } from './tracks';
import type { DecisionKind, DecisionOption, GameState, RaceRacer, RaceSummary, TurnState } from './types';

/** Limite tecnico di effetti per singola azione (non è una regola di gioco). */
export const MAX_EFFECTS_PER_ACTION = 400;
/** Limite tecnico di turni per gara, contro gli stalli. */
export const MAX_TURNS_PER_RACE = 4000;

// ---------- Spareggi ----------

/** Spareggio col dado: vince il risultato più alto non condiviso; altrimenti si ritira. */
export function dieOff(state: GameState, playerIds: string[], reason: string): string {
  if (playerIds.length === 1) return playerIds[0];
  for (let round = 0; round < 50; round++) {
    const rolls = playerIds.map((id) => ({ id, v: rollDie(state) }));
    const counts = new Map<number, number>();
    for (const r of rolls) counts.set(r.v, (counts.get(r.v) ?? 0) + 1);
    const unique = rolls.filter((r) => counts.get(r.v) === 1).sort((a, b) => b.v - a.v);
    if (unique.length > 0) {
      const w = unique[0];
      log(state, 'info', `Spareggio col dado (${reason}): ${rolls.map((r) => `${getPlayer(state, r.id).name} ${r.v}`).join(', ')}. Vince ${getPlayer(state, w.id).name}.`);
      return w.id;
    }
  }
  return playerIds[0];
}

// ---------- Avvio gara ----------

export function startRace(state: GameState): void {
  const idx = state.raceIndex;
  const trackId = state.config.trackIds[idx];
  const track = getTrack(trackId);
  const sel = state.selection;
  if (!sel) throw new Error('Selezione mancante');
  const ids = state.players.map((p) => p.id);
  const startPlayerId =
    idx > 0 && state.nextStartPlayerId ? state.nextStartPlayerId : dieOff(state, ids, 'chi parte per primo');
  const startSeat = ids.indexOf(startPlayerId);
  const seatOrder = ids.map((_, k) => ids[(startSeat + k) % ids.length]);
  const rpr = racersPerRace(state.players.length, state.config.doubleRacers);

  const racers: RaceRacer[] = [];
  for (let slot = 0; slot < rpr; slot++) {
    for (const pid of seatOrder) {
      const player = getPlayer(state, pid);
      const cardId = sel.locked[pid][slot];
      const card = player.hand.find((c) => c.id === cardId);
      if (!card) throw new Error(`Carta non in mano: ${cardId}`);
      racers.push({
        id: `r${idx}-${card.id}`,
        cardId: card.id,
        babboId: card.babboId,
        ownerId: pid,
        pos: 0,
        status: 'active',
        tripped: false,
        copied: null,
        place: null,
        mem: { once: {}, uses: {}, lastRound: {}, legsLastTurn: false, rested: false },
      });
    }
  }
  // Le carte schierate lasciano la mano.
  for (const p of state.players) {
    const chosen = new Set(sel.locked[p.id]);
    p.used.push(...p.hand.filter((c) => chosen.has(c.id)));
    p.hand = p.hand.filter((c) => !chosen.has(c.id));
  }
  state.race = {
    index: idx,
    trackId,
    places: placesFor(racers.length),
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
    startPlayerId,
  };
  state.selection = null;
  state.phase = 'racing';
  const pts = placePoints(idx, state.config.racesCount, state.race.places);
  log(
    state,
    'race',
    `Gara ${idx + 1} di ${state.config.racesCount}: ${track.name}. In palio ${pts.map((p, i) => `${i + 1}° ${p} pt`).join(', ')}. Parte ${getPlayer(state, startPlayerId).name}.`,
  );
  log(state, 'info', `In gara: ${racers.map((r) => racerLabel(state, r)).join(', ')}.`);
  raceSetup(state);
  advance(state);
}

// ---------- Scheduler ----------

function ask(state: GameState, kind: DecisionKind, r: RaceRacer, title: string, options: DecisionOption[]): void {
  state.nextDecisionId += 1;
  state.decision = { id: state.nextDecisionId, kind, racerId: r.id, playerId: r.ownerId, title, options };
}

function beginTurn(state: GameState): void {
  const rc = race(state);
  if (rc.turnsPlayed >= MAX_TURNS_PER_RACE) {
    rc.ended = true;
    rc.endReason = 'Stallo: limite tecnico di turni raggiunto, posti residui non assegnati.';
    log(state, 'warning', rc.endReason);
    return;
  }
  let racerId: string | null = null;
  let isExtra = false;
  if (rc.extraNext && isActive(getRacer(state, rc.extraNext))) {
    racerId = rc.extraNext;
    isExtra = true;
  } else {
    const n = rc.order.length;
    for (let k = 0; k < n; k++) {
      const idx = (rc.pointer + k) % n;
      if (isActive(getRacer(state, rc.order[idx]))) {
        if (rc.pointer + k >= n) rc.round += 1;
        rc.pointer = idx;
        racerId = rc.order[idx];
        break;
      }
    }
  }
  rc.extraNext = null;
  if (!racerId) {
    rc.ended = true;
    rc.endReason = 'Nessun Babbo ancora in gara.';
    return;
  }
  rc.turn = {
    racerId,
    stage: 'start',
    number: rc.turnsPlayed + 1,
    face: null,
    extraRoll: null,
    rerollsLeft: 0,
    substitute: null,
    parity: null,
    usedLegs: false,
    isExtra,
    postDone: false,
  };
  const r = getRacer(state, racerId);
  log(state, 'turn', `${isExtra ? 'Turno extra' : 'Tocca a'} ${racerLabel(state, r)} (casella ${r.pos}).`, { racerId });
}

function finishTurn(state: GameState): void {
  const rc = race(state);
  const turn = rc.turn;
  if (!turn) return;
  rc.turnsPlayed += 1;
  if (!turn.isExtra) {
    const next = rc.order.indexOf(turn.racerId) + 1;
    if (next >= rc.order.length) rc.round += 1;
    rc.pointer = next % rc.order.length;
  }
  rc.turn = null;
  checkRaceEnd(state);
}

/** Avanza la gara finché serve una decisione o la gara termina. */
export function advance(state: GameState): void {
  for (let guard = 0; guard < 20000; guard++) {
    if (state.phase !== 'racing' || !state.race) return;
    const rc = state.race;
    if (rc.ended) {
      endRace(state);
      return;
    }
    if (state.decision) return;
    if (!rc.turn) {
      beginTurn(state);
      continue;
    }
    stepTurn(state, rc.turn);
  }
  throw new Error('advance: ciclo inatteso');
}

function stepTurn(state: GameState, turn: TurnState): void {
  const rc = race(state);
  const r = getRacer(state, turn.racerId);
  if (!isActive(r) && turn.stage !== 'end') {
    turn.stage = 'end';
  }
  switch (turn.stage) {
    case 'start': {
      updateCopione(state, r);
      resolve(state, turnStartEffects(state, r));
      if (rc.ended) return;
      if (!isActive(r)) {
        turn.stage = 'end';
        return;
      }
      if (r.tripped) {
        r.tripped = false;
        r.mem.legsLastTurn = false;
        log(state, 'trip', `${racerLabel(state, r)} si rialza: salta il movimento senza tirare il dado.`, { racerId: r.id });
        rc.lastRoll = { racerId: r.id, face: null, extra: null, distance: 0, note: 'Inciampato: salta il movimento' };
        turn.stage = 'end';
        return;
      }
      turn.stage = 'pre';
      return;
    }
    case 'pre': {
      const pre = preOptions(state, r);
      if (pre) {
        ask(state, 'pre', r, pre.title, pre.options);
        return;
      }
      turn.stage = 'action';
      return;
    }
    case 'action': {
      ask(state, 'action', r, `${getBabbo(r.babboId).name}: come ti muovi?`, actionOptions(state, r));
      return;
    }
    case 'reroll': {
      if (turn.rerollsLeft > 0 && turn.face !== null) {
        ask(state, 'reroll', r, `Hai tirato ${turn.face}. Ricalcolo il percorso?`, [
          { id: 'keep', label: `Tieni ${turn.face}` },
          { id: 'reroll', label: 'Ritira il dado', detail: `Terrai il nuovo risultato. Ancora ${usesLeft(r, 'navigatore')} su 3 in questa gara` },
        ]);
        return;
      }
      turn.stage = 'post';
      return;
    }
    case 'post': {
      const opts = turn.postDone ? null : postOptions(state, r, turn);
      if (opts) {
        ask(state, 'post', r, `Hai tirato ${turn.face}. Usi il tuo potere?`, opts);
        return;
      }
      turn.stage = 'commit';
      return;
    }
    case 'commit': {
      const face = turn.face ?? 0;
      rc.lastFace = { racerId: r.id, face };
      resolve(state, faceTriggers(state, r, face));
      turn.stage = 'move';
      return;
    }
    case 'move': {
      const mm = computeMainMove(state, r, turn);
      for (const m of mm.mods) {
        log(state, 'ability', `${getBabbo(m.abilityId).power}: ${m.text}.`, { racerId: m.racerId, abilityId: m.abilityId });
      }
      if (mm.doubled) {
        r.mem.rested = false;
        log(state, 'ability', `${racerLabel(state, r)} è riposato: movimento raddoppiato +1.`, { racerId: r.id, abilityId: 'divano' });
      }
      const parts: string[] = [];
      if (turn.substitute === 'legs') parts.push('4 passi senza dado');
      else parts.push(`dado ${turn.face}${turn.extraRoll !== null ? ` + ${turn.extraRoll}` : ''}`);
      log(state, 'move', `${racerLabel(state, r)}: ${parts.join('')} → ${mm.distance} ${mm.distance === 1 ? 'passo' : 'passi'}.`, {
        racerId: r.id,
      });
      rc.lastRoll = {
        racerId: r.id,
        face: turn.substitute === 'legs' ? null : turn.face,
        extra: turn.extraRoll,
        distance: mm.distance,
        note: turn.substitute === 'legs' ? 'Giorno di gambe: 4 passi' : '',
      };
      if (mm.distance > 0) {
        resolve(state, [
          { t: 'move', racerId: r.id, delta: mm.distance, main: true, src: { kind: 'main', racerId: r.id, text: 'movimento' } },
        ]);
      }
      turn.stage = 'end';
      return;
    }
    case 'end': {
      if (rc.ended) return;
      if (isActive(r) && turn.usedLegs && r.mem.legsLastTurn) {
        log(state, 'ability', `${racerLabel(state, r)} ha i crampi dopo due giorni di gambe.`, { racerId: r.id, abilityId: 'palestrato' });
        resolve(state, [{ t: 'trip', racerId: r.id, src: { kind: 'ability', racerId: r.id, abilityId: 'palestrato', text: 'crampi' } }]);
        if (rc.ended) return;
      }
      r.mem.legsLastTurn = turn.usedLegs;
      if (isActive(r) && has(r, 'capostazione') && !r.mem.once.capostazione && !turn.isExtra) {
        ask(state, 'extra', r, 'Fischio di partenza: vuoi giocare subito un turno extra? (una volta per gara)', [
          { id: 'use', label: 'Turno extra adesso' },
          { id: 'skip', label: 'Non ora' },
        ]);
        // La risposta chiude il turno (vedi answerRaceDecision), quindi non viene richiesto di nuovo.
        return;
      }
      finishTurn(state);
      return;
    }
  }
}

/** Dado del movimento: usa i dadi imposti (test/sandbox) se presenti. */
function mainDie(state: GameState): number {
  if (state.forcedDice && state.forcedDice.length > 0) return state.forcedDice.shift() as number;
  return rollDie(state);
}

function doRoll(state: GameState, r: RaceRacer, turn: TurnState, again: boolean): void {
  turn.face = mainDie(state);
  turn.extraRoll = null;
  log(state, 'roll', `${racerLabel(state, r)} ${again ? 'ritira' : 'tira'}: ${turn.face}.`, { racerId: r.id });
  if (has(r, 'golfista') && turn.face === 6) {
    turn.extraRoll = mainDie(state);
    log(state, 'ability', `Drive potente! Secondo tiro: ${turn.extraRoll}.`, { racerId: r.id, abilityId: 'golfista' });
  }
}

/** Applica la risposta del giocatore alla decisione di gara pendente. */
export function answerRaceDecision(state: GameState, optionId: string): void {
  const d = state.decision;
  const rc = race(state);
  const turn = rc.turn;
  if (!d || !turn) throw new Error('Nessuna decisione pendente');
  const r = getRacer(state, d.racerId);
  state.decision = null;
  switch (d.kind) {
    case 'pre': {
      const effects = applyPre(state, r, turn, optionId);
      resolve(state, effects);
      turn.stage = 'action';
      break;
    }
    case 'action': {
      if (optionId === 'legs') {
        turn.substitute = 'legs';
        turn.usedLegs = true;
        log(state, 'ability', `${racerLabel(state, r)} non tira: giorno di gambe, 4 passi.`, { racerId: r.id, abilityId: 'palestrato' });
        turn.stage = 'move';
      } else if (optionId === 'nap') {
        r.mem.rested = true;
        log(state, 'ability', `${racerLabel(state, r)} schiaccia un pisolino: resta fermo, il prossimo movimento varrà doppio.`, {
          racerId: r.id,
          abilityId: 'divano',
        });
        rc.lastRoll = { racerId: r.id, face: null, extra: null, distance: 0, note: 'Pisolino' };
        turn.stage = 'end';
      } else {
        doRoll(state, r, turn, false);
        turn.rerollsLeft = rerollsFor(r);
        turn.stage = 'reroll';
      }
      break;
    }
    case 'reroll': {
      if (optionId === 'reroll') {
        turn.rerollsLeft -= 1;
        r.mem.uses.navigatore = (r.mem.uses.navigatore ?? 0) + 1;
        log(state, 'ability', `${racerLabel(state, r)} ricalcola il percorso.`, { racerId: r.id, abilityId: 'navigatore' });
        doRoll(state, r, turn, true);
        if (turn.rerollsLeft <= 0) turn.stage = 'post';
      } else {
        turn.rerollsLeft = 0;
        turn.stage = 'post';
      }
      break;
    }
    case 'post': {
      applyPost(state, r, turn, optionId);
      turn.postDone = true;
      turn.stage = 'commit';
      break;
    }
    case 'extra': {
      if (optionId === 'use') {
        r.mem.once.capostazione = true;
        rc.extraNext = r.id;
        log(state, 'ability', `${racerLabel(state, r)} fischia: turno extra!`, { racerId: r.id, abilityId: 'capostazione' });
      }
      finishTurn(state);
      break;
    }
  }
  advance(state);
}

// ---------- Risolutore ----------

/**
 * Risolve una catena di effetti in profondità: le reazioni generate da un effetto
 * vengono risolte prima di riprendere la sequenza sospesa.
 */
export function resolve(state: GameState, initial: Effect[]): void {
  const rc = race(state);
  const queue: Effect[] = initial.slice();
  let steps = 0;
  while (queue.length > 0) {
    if (rc.ended) {
      queue.length = 0;
      break;
    }
    steps += 1;
    if (steps > MAX_EFFECTS_PER_ACTION) {
      log(state, 'warning', `Catena di effetti interrotta dopo ${MAX_EFFECTS_PER_ACTION} passaggi (limite tecnico).`);
      queue.length = 0;
      break;
    }
    const e = queue.shift() as Effect;
    const children = applyEffect(state, e);
    queue.unshift(...children);
  }
  checkRaceEnd(state);
}

/** Descrive la causa di un effetto; omette il nome se il Babbo è quello già citato nella frase. */
function srcText(state: GameState, src: Src, selfId?: string): string {
  if (src.kind === 'ability' && src.racerId && src.racerId !== selfId) {
    const r = getRacer(state, src.racerId);
    return `${getBabbo(r.babboId).name} – ${src.text}`;
  }
  return src.text;
}

function applyEffect(state: GameState, e: Effect): Effect[] {
  switch (e.t) {
    case 'move': {
      const r = getRacer(state, e.racerId);
      if (!isActive(r)) return [];
      if (e.ifAt !== undefined && r.pos !== e.ifAt) return [];
      if (e.delta === 0) return [];
      if (e.oncePerRound) {
        const rc = race(state);
        if (r.mem.lastRound[e.oncePerRound] === rc.round) return [];
        r.mem.lastRound[e.oncePerRound] = rc.round;
      }
      if (e.delta < 0 && has(r, 'valigione') && e.src.racerId !== r.id) {
        log(state, 'ability', `${racerLabel(state, r)} non si sposta indietro: bagaglio pesante.`, { racerId: r.id, abilityId: 'valigione' });
        return [];
      }
      return doMove(state, r, r.pos + e.delta, e.src, e.main === true);
    }
    case 'warp': {
      const r = getRacer(state, e.racerId);
      if (!isActive(r)) return [];
      if (e.ifAt !== undefined && r.pos !== e.ifAt) return [];
      if (e.to === r.pos) return [];
      if (e.to < r.pos && has(r, 'valigione') && e.src.racerId !== r.id) {
        log(state, 'ability', `${racerLabel(state, r)} non si sposta indietro: bagaglio pesante.`, { racerId: r.id, abilityId: 'valigione' });
        return [];
      }
      const track = getTrack(race(state).trackId);
      const from = r.pos;
      r.pos = Math.max(0, Math.min(track.finishIndex, e.to));
      log(state, 'move', `${racerLabel(state, r)} viene teletrasportato da ${from} a ${r.pos} (${srcText(state, e.src, r.id)}).`, {
        racerId: r.id,
        abilityId: e.src.abilityId,
      });
      if (r.pos >= track.finishIndex) {
        finishRacer(state, r);
        return finishTriggers(state, r);
      }
      return arrivalTriggers(state, r, e.src);
    }
    case 'trip': {
      const r = getRacer(state, e.racerId);
      if (!isActive(r)) return [];
      if (e.ifAt !== undefined && r.pos !== e.ifAt) return [];
      if (has(r, 'zen')) {
        addPoints(state, r.ownerId, 1, 'Babbo Zen: respira invece di inciampare', 'bonus', r.id);
        log(state, 'ability', `${racerLabel(state, r)} respira e non inciampa: +1 punto.`, { racerId: r.id, abilityId: 'zen' });
        return [];
      }
      if (r.tripped) {
        log(state, 'trip', `${racerLabel(state, r)} è già inciampato.`, { racerId: r.id });
        return [];
      }
      r.tripped = true;
      log(state, 'trip', `${racerLabel(state, r)} inciampa (${srcText(state, e.src, r.id)}): salterà il prossimo movimento.`, {
        racerId: r.id,
        abilityId: e.src.abilityId,
      });
      return [];
    }
    case 'points': {
      if (e.ifRacerAt) {
        const t = getRacer(state, e.ifRacerAt.racerId);
        if (!isActive(t) || t.pos !== e.ifRacerAt.pos) return [];
      }
      const limited = e.src.abilityId && e.racerId && USE_LIMITS[e.src.abilityId] !== undefined;
      if (limited) {
        const owner = getRacer(state, e.racerId as string);
        if (usesLeft(owner, e.src.abilityId as string) <= 0) return [];
        owner.mem.uses[e.src.abilityId as string] = (owner.mem.uses[e.src.abilityId as string] ?? 0) + 1;
      }
      const applied = addPoints(state, e.playerId, e.delta, srcText(state, e.src), 'bonus', e.racerId);
      if (applied !== 0) {
        log(state, 'points', `${getPlayer(state, e.playerId).name} ${applied > 0 ? '+' : ''}${applied} punto (${srcText(state, e.src)}).`, {
          racerId: e.racerId,
          abilityId: e.src.abilityId,
        });
      }
      return [];
    }
  }
}

function doMove(state: GameState, r: RaceRacer, target: number, src: Src, main: boolean): Effect[] {
  const rc = race(state);
  const track = getTrack(rc.trackId);
  const from = r.pos;
  const to = Math.max(0, Math.min(track.finishIndex, target));
  if (to === from) return [];
  const passed = to > from ? activeRacers(state).filter((o) => o.id !== r.id && o.pos > from && o.pos < to) : [];
  r.pos = to;
  const verb = to > from ? 'avanza' : 'arretra';
  const why = main ? '' : ` (${srcText(state, src, r.id)})`;
  log(state, 'move', `${racerLabel(state, r)} ${verb} da ${from} a ${to}${why}.`, { racerId: r.id, abilityId: src.abilityId });
  if (to >= track.finishIndex) {
    finishRacer(state, r);
    return finishTriggers(state, r);
  }
  return [...arrivalTriggers(state, r, src), ...passTriggers(state, r, passed)];
}

function finishRacer(state: GameState, r: RaceRacer): void {
  const rc = race(state);
  if (r.status !== 'active') return;
  r.status = 'finished';
  r.tripped = false;
  if (rc.podium.length < rc.places) {
    rc.podium.push(r.id);
    r.place = rc.podium.length;
    log(state, 'finish', `${racerLabel(state, r)} taglia il traguardo: ${r.place}° posto!`, { racerId: r.id });
  } else {
    log(state, 'finish', `${racerLabel(state, r)} taglia il traguardo.`, { racerId: r.id });
  }
  checkRaceEnd(state);
}

export function checkRaceEnd(state: GameState): void {
  const rc = race(state);
  if (rc.ended) return;
  if (rc.podium.length >= rc.places) {
    rc.ended = true;
    rc.endReason = 'Podio completo.';
    return;
  }
  const actives = activeRacers(state);
  if (actives.length === 0) {
    rc.ended = true;
    rc.endReason = 'Tutti i Babbi hanno terminato.';
    return;
  }
  if (actives.length === 1 && rc.podium.length < rc.places) {
    const last = actives[0];
    last.status = 'finished';
    rc.podium.push(last.id);
    last.place = rc.podium.length;
    log(state, 'finish', `${racerLabel(state, last)} è l'ultimo in gara e prende il ${last.place}° posto.`, { racerId: last.id });
    rc.ended = true;
    rc.endReason = 'Rimasto un solo Babbo in gara.';
  }
}

// ---------- Fine gara ----------

function endRace(state: GameState): void {
  const rc = race(state);
  if (state.phase !== 'racing') return;
  state.decision = null;
  const pts = placePoints(rc.index, state.config.racesCount, rc.places);
  const podium: RaceSummary['podium'] = rc.podium.map((rid, i) => {
    const r = getRacer(state, rid);
    addPoints(state, r.ownerId, pts[i], `${i + 1}° posto nella gara ${rc.index + 1}`, 'place', rid);
    return { racerId: rid, babboId: r.babboId, playerId: r.ownerId, place: i + 1, points: pts[i] };
  });
  const bonus: Record<string, number> = {};
  for (const p of state.players) {
    bonus[p.id] = state.ledger
      .filter((e) => e.playerId === p.id && e.race === rc.index && e.kind === 'bonus')
      .reduce((s, e) => s + e.delta, 0);
  }
  state.history.push({
    index: rc.index,
    trackId: rc.trackId,
    podium,
    bonus,
    endReason: rc.endReason ?? '',
    racers: rc.racers.map((r) => ({ racerId: r.id, babboId: r.babboId, playerId: r.ownerId, pos: r.pos, place: r.place })),
  });
  log(state, 'race', `Fine gara ${rc.index + 1}. ${rc.endReason ?? ''}`);

  // Chi parte nella prossima gara.
  const rpr = racersPerRace(state.players.length, state.config.doubleRacers);
  let candidates: string[];
  if (rpr === 2) {
    const racePts = (pid: string) =>
      state.ledger.filter((e) => e.playerId === pid && e.race === rc.index).reduce((s, e) => s + e.delta, 0);
    const min = Math.min(...state.players.map((p) => racePts(p.id)));
    candidates = state.players.filter((p) => racePts(p.id) === min).map((p) => p.id);
  } else {
    const left = rc.racers.filter((r) => r.place === null);
    if (left.length > 0) {
      const minPos = Math.min(...left.map((r) => r.pos));
      candidates = [...new Set(left.filter((r) => r.pos === minPos).map((r) => r.ownerId))];
    } else {
      candidates = state.players.map((p) => p.id);
    }
  }
  state.nextStartPlayerId =
    rc.index + 1 < state.config.racesCount ? dieOff(state, candidates, 'chi parte nella prossima gara') : null;
  state.phase = 'raceResults';
}

export function standings(state: GameState): { playerId: string; total: number; winner: boolean }[] {
  const rows = state.players.map((p) => ({ playerId: p.id, total: playerTotal(state, p.id), winner: false }));
  const max = Math.max(...rows.map((r) => r.total));
  for (const r of rows) r.winner = r.total === max;
  return rows.sort((a, b) => b.total - a.total);
}
