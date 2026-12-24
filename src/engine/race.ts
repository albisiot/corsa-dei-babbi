// Macchina a stati della gara: scheduler dei turni, pipeline del turno e risolutore degli effetti.
import {
  actionOptions,
  applyPost,
  applyPre,
  arrivalTriggers,
  championOf,
  computeMainMove,
  faceTriggers,
  finishTriggers,
  passTriggers,
  preAbilities,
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
import { customDefOf, getBabbo } from './babbi';
import {
  consumeRule,
  copyablePower,
  customDicePool,
  customForcedRerolls,
  customLeave,
  customOffer,
  customOtherTurnEnd,
  customPowerSeen,
  customSlide,
  customOf,
  customOvershoot,
  customRaceEnd,
  customSrc,
  customRaceStart,
  customWouldGoBack,
  customWouldTrip,
  describeRule,
  drawPowers,
  isChoice,
  isGuess,
  lacksTargets,
  refreshPassive,
  ruleEffects,
  ruleReady,
  ruleTargets,
  secondEffects,
  setCopied,
} from './custom';
import {
  abilityOf,
  activeRacers,
  addPoints,
  drawDie,
  getPlayer,
  getRacer,
  has,
  isActive,
  log,
  playerTotal,
  priorityOrder,
  race,
  racerLabel,
} from './core';
import { rollDie } from './rng';
import { placePoints, placesFor, racersPerRace } from './rules';
import { getTrack } from './tracks';
import type {
  CustomBabboDef,
  CustomRule,
  CustomTrigger,
  DecisionKind,
  DecisionOption,
  GameState,
  RaceRacer,
  RaceSummary,
  TurnState,
} from './types';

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
  const enter = (card: { id: string; babboId: string }, ownerId: string) =>
    racers.push({
      id: `r${idx}-${card.id}`,
      cardId: card.id,
      babboId: card.babboId,
      ownerId,
      pos: 0,
      status: 'active',
      tripped: false,
      copied: null,
      place: null,
      mem: { once: {}, uses: {}, lastRound: {}, legsLastTurn: false, rested: false },
    });
  for (let slot = 0; slot < rpr; slot++) {
    for (const pid of seatOrder) {
      const player = getPlayer(state, pid);
      const cardId = sel.locked[pid][slot];
      const card = player.hand.find((c) => c.id === cardId);
      if (!card) throw new Error(`Carta non in mano: ${cardId}`);
      enter(card, pid);
    }
  }
  for (const x of state.reruns ?? []) enter({ id: x.cardId, babboId: x.babboId }, x.playerId);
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
  setupRace(state);
  advance(state);
}

/** Preparazione: poteri di partenza del gioco e dei Babbi personalizzati. */
export function setupRace(state: GameState): void {
  raceSetup(state);
  resolve(state, customRaceStart(state));
  refreshPassive(state);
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
    if (rc.turnTo && isActive(getRacer(state, rc.turnTo))) {
      const to = rc.order.indexOf(rc.turnTo);
      if (to < rc.pointer) rc.round += 1;
      rc.pointer = to;
    }
    delete rc.turnTo;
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
    from: getRacer(state, racerId).pos,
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
  const mover = getRacer(state, turn.racerId);
  const reactions = isActive(mover) && !rc.ended ? customOtherTurnEnd(state, mover) : [];
  if (reactions.length > 0) resolve(state, reactions);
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
    refreshPassive(state);
    const echoes = customPowerSeen(state);
    if (echoes.length > 0) {
      resolve(state, echoes);
      rc.powerSeen = state.nextLogId;
      continue;
    }
    if (!rc.turn) {
      if (rc.startChoices?.length) {
        askStart(state);
        continue;
      }
      beginTurn(state);
      continue;
    }
    stepTurn(state, rc.turn);
  }
  throw new Error('advance: ciclo inatteso');
}

// ---------- Scelte prima del via (poteri personalizzati) ----------

function askStart(state: GameState): void {
  const rc = race(state);
  const next = rc.startChoices?.[0];
  if (!next) return;
  const r = getRacer(state, next.racerId);
  const def = customDefOf(r.babboId);
  const rule = def?.rules[next.rule];
  let options: DecisionOption[] = [];
  if (def && rule && isActive(r)) {
    if (rule.effect === 'predictWinner') {
      options = priorityOrder(state)
        .filter(isActive)
        .map((o) => ({ id: `target:${o.id}`, label: `Vincerà ${racerLabel(state, o)}`, targetId: o.id }));
    } else if (rule.who === 'drawnThree') {
      options = drawPowers(state, 3).map((id) => ({ id: `power:${id}`, label: `Copia ${getBabbo(id).name}: «${getBabbo(id).power}»`, detail: getBabbo(id).text }));
    } else {
      options = targetOptions(state, rule, ruleTargets(state, r, rule, {}));
    }
  }
  if (!def || !rule || options.length === 0) {
    rc.startChoices = rc.startChoices?.slice(1);
    return;
  }
  ask(state, 'start', r, `«${def.power}»: ${describeRule(rule)}`, options);
}

function answerStart(state: GameState, r: RaceRacer, optionId: string): void {
  const rc = race(state);
  const next = rc.startChoices?.[0];
  rc.startChoices = rc.startChoices?.slice(1);
  const def = customDefOf(r.babboId);
  const rule = next && def?.rules[next.rule];
  if (!next || !def || !rule) return;
  const picked = optionId.slice(optionId.indexOf(':') + 1);
  if (rule.effect === 'predictWinner') {
    rc.predictions = [...(rc.predictions ?? []), { racerId: r.id, targetId: picked, rule: next.rule }];
    log(state, 'ability', `${racerLabel(state, r)} pronostica: vincerà ${racerLabel(state, getRacer(state, picked))}.`, { racerId: r.id, abilityId: def.id });
    return;
  }
  if (rule.effect === 'bond') {
    r.mem.bond = picked;
    log(state, 'ability', `${racerLabel(state, r)} sceglie come compagno ${racerLabel(state, getRacer(state, picked))}.`, { racerId: r.id, abilityId: def.id });
    return;
  }
  const src = customSrc(r, def);
  resolve(state, [optionId.startsWith('power:') ? { t: 'copy', racerId: r.id, power: picked, src } : { t: 'copy', racerId: r.id, from: picked, src }]);
}

/** La gara ha un vincitore: si verificano i pronostici. */
function settlePredictions(state: GameState, winner: RaceRacer): void {
  const rc = race(state);
  const list = rc.predictions;
  if (!list) return;
  delete rc.predictions;
  const effects: { last: boolean; list: Effect[] }[] = [];
  for (const p of list) {
    const r = getRacer(state, p.racerId);
    const def = customDefOf(r.babboId);
    const rule = def?.rules[p.rule];
    if (!def || !rule || r.status === 'out') continue;
    const right = p.targetId === winner.id;
    log(state, 'ability', `${racerLabel(state, r)} ${right ? 'aveva previsto' : 'non aveva previsto'} il vincitore («${def.power}»).`, { racerId: r.id, abilityId: def.id });
    if (rule.link === (right ? 'win' : 'lose')) effects.push({ last: rule.effect2 === 'takePlace', list: secondEffects(r, def, rule, []) });
  }
  // Prendere un posto può chiudere la gara: prima si applica tutto il resto.
  const ordered = [...effects.filter((e) => !e.last), ...effects.filter((e) => e.last)].flatMap((e) => e.list);
  if (ordered.length > 0) resolve(state, ordered);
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
      if (r.tripped && has(r, 'pattinatore')) {
        r.tripped = false;
        turn.sliding = true;
        log(state, 'ability', `${racerLabel(state, r)} si rialza con una piroetta e riparte.`, { racerId: r.id, abilityId: 'pattinatore' });
      }
      if (r.tripped && customSlide(state, r)) {
        r.tripped = false;
        turn.slid = true;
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
      const powers = preAbilities(r);
      for (let k = turn.preAb ?? 0; k < powers.length; k++) {
        const pre = preOptions(state, r, powers[k]);
        if (!pre) continue;
        if (k > 0) turn.preAb = k;
        ask(state, 'pre', r, pre.title, pre.options);
        return;
      }
      if (runCustom(state, r, turn, 'beforeMove')) return;
      turn.stage = 'action';
      return;
    }
    case 'action': {
      ask(state, 'action', r, `${getBabbo(r.babboId).name}: come ti muovi?`, actionOptions(state, r));
      return;
    }
    case 'substitute': {
      const def = customOf(r);
      const i = turn.subRule ?? -1;
      const rule = def?.rules[i];
      if (!def || !rule || turn.cUsed?.includes(i)) {
        turn.stage = 'end';
        return;
      }
      if (rule.effect === 'bluff') {
        stepBluff(state, r, turn, def, i);
        return;
      }
      const targets = ruleTargets(state, r, rule, {});
      if (isChoice(rule.who) && targets.length > 0) {
        askCustom(state, r, i, `«${def.power}»: scegli il bersaglio.`, targetOptions(state, rule, targets));
        return;
      }
      applyRule(state, r, turn, def, i, rule, targets);
      turn.stage = rule.effect === 'walk' ? 'move' : 'end';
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
      if (askRollChoice(state, r, turn)) return;
      const opts = turn.postDone ? null : postOptions(state, r, turn);
      if (opts) {
        ask(state, 'post', r, `Hai tirato ${turn.face}. Usi il tuo potere?`, opts);
        return;
      }
      if (runCustom(state, r, turn, 'afterRoll')) return;
      turn.stage = 'commit';
      return;
    }
    case 'commit': {
      const face = turn.face ?? 0;
      rc.lastFace = { racerId: r.id, face };
      resolve(state, faceTriggers(state, r, face));
      settleGuesses(state, r, turn, face);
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
      else if (turn.substitute === 'fungo') parts.push('5 passi senza dado');
      else if (turn.substitute === 'custom') parts.push(`${turn.subSteps} ${turn.subSteps === 1 ? 'passo' : 'passi'} senza dado`);
      else parts.push(`dado ${turn.face}${turn.dieDoubled ? ' ×2' : ''}${turn.extraRoll !== null ? ` + ${turn.extraRoll}` : ''}`);
      log(state, 'move', `${racerLabel(state, r)}: ${parts.join('')} → ${mm.distance} ${mm.distance === 1 ? 'passo' : 'passi'}${mm.reverse ? ' all\'indietro' : ''}.`, {
        racerId: r.id,
      });
      rc.lastRoll = {
        racerId: r.id,
        face: turn.substitute ? null : turn.face,
        extra: turn.extraRoll,
        distance: mm.distance,
        note: turn.substitute === 'legs' ? 'Giorno di gambe: 4 passi' : turn.substitute === 'fungo' ? 'Posto segreto: 5 passi' : turn.substitute === 'custom' ? `Senza dado: ${mm.distance} ${mm.distance === 1 ? 'passo' : 'passi'}` : mm.reverse ? 'All\'indietro!' : '',
      };
      if (mm.distance > 0) {
        resolve(state, [
          mm.reverse
            ? { t: 'move', racerId: r.id, delta: -mm.distance, src: mm.reverse }
            : { t: 'move', racerId: r.id, delta: mm.distance, main: true, src: { kind: 'main', racerId: r.id, text: 'movimento' } },
        ]);
      }
      const own = turn.substitute === 'custom' ? customOf(r) : null;
      const walked = own?.rules[turn.subRule ?? -1];
      const after = own && walked ? [...mm.after, ...secondEffects(r, own, walked, [])] : mm.after;
      if (after.length > 0) resolve(state, after);
      turn.stage = 'end';
      return;
    }
    case 'end': {
      if (rc.ended) return;
      if (!turn.endBase) {
        if (isActive(r) && turn.usedLegs && r.mem.legsLastTurn) {
          log(state, 'ability', `${racerLabel(state, r)} ha i crampi dopo due giorni di gambe.`, { racerId: r.id, abilityId: 'palestrato' });
          resolve(state, [{ t: 'trip', racerId: r.id, src: { kind: 'ability', racerId: r.id, abilityId: 'palestrato', text: 'crampi' } }]);
          if (rc.ended) return;
        }
        r.mem.legsLastTurn = turn.usedLegs;
        turn.endBase = true;
        if (has(r, 'tallonatore') && activeRacers(state).some((o) => o.pos === r.pos + 1)) {
          resolve(state, [{ t: 'extra', racerId: r.id, src: { kind: 'ability', racerId: r.id, abilityId: 'tallonatore', text: getBabbo('tallonatore').power } }]);
        }
      }
      if (isActive(r) && runCustom(state, r, turn, 'turnEnd')) return;
      if (rc.ended) return;
      if (isActive(r) && has(r, 'capostazione') && !r.mem.once.capostazione && !turn.isExtra && !rc.extraNext) {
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

/** Scelte sul tiro prima dei poteri di chi ha tirato: quale dado tenere, ritiri offerti o imposti da altri. */
function askRollChoice(state: GameState, r: RaceRacer, turn: TurnState): boolean {
  if (turn.picks) {
    ask(state, 'offer', r, 'Quale numero tieni?', turn.picks.map((v) => ({ id: `pick:${v}`, label: `Tieni ${v}` })));
    return true;
  }
  const offer = customOffer(state, r, turn);
  if (!offer || turn.face === null) return false;
  turn.offers = [...(turn.offers ?? []), offer.key];
  const mine = offer.rule.effect === 'offerReroll';
  const title = mine
    ? `Hai tirato ${turn.face}. ${racerLabel(state, offer.owner)} ti offre di ritirare il dado («${offer.def.power}»).`
    : `${racerLabel(state, r)} ha tirato ${turn.face}. ${racerLabel(state, offer.owner)}: glielo fai ritirare («${offer.def.power}»)?`;
  ask(state, 'offer', mine ? r : offer.owner, title, [
    { id: 'use', label: mine ? 'Ritira il dado' : 'Fallo ritirare', detail: 'Vale il nuovo risultato' },
    { id: 'skip', label: mine ? `Tieni ${turn.face}` : 'Lascia stare' },
  ]);
  if (state.decision) state.decision.offer = { racerId: offer.owner.id, rule: offer.index };
  return true;
}

function answerOffer(state: GameState, turn: TurnState, optionId: string, offer?: { racerId: string; rule: number }): void {
  const r = getRacer(state, turn.racerId);
  if (optionId.startsWith('pick:')) {
    turn.face = Number(optionId.slice(5));
    delete turn.picks;
    log(state, 'ability', `${racerLabel(state, r)} tiene il ${turn.face}.`, { racerId: r.id, abilityId: r.babboId });
    return;
  }
  if (optionId.startsWith('bet:')) {
    settleBluff(state, r, turn, Number(optionId.slice(4)));
    return;
  }
  const owner = offer ? getRacer(state, offer.racerId) : null;
  const def = owner ? customOf(owner) : null;
  const rule = offer && def?.rules[offer.rule];
  if (optionId !== 'use' || !owner || !def || !rule || !offer) return;
  consumeRule(state, owner, def, offer.rule, rule);
  log(state, 'ability', `${racerLabel(state, r)} ritira il dado: ${racerLabel(state, owner)} usa «${def.power}».`, { racerId: owner.id, abilityId: def.id });
  // Il secondo effetto arriva prima del nuovo tiro.
  resolve(state, secondEffects(owner, def, rule, [r], { ctx: { other: r, face: turn.face } }));
  if (!race(state).ended && isActive(r)) doRoll(state, r, turn, true);
}

/** Numero scelto in segreto: prima lo sceglie chi muove, poi prova a indovinarlo l'avversario che lo precede. */
function stepBluff(state: GameState, r: RaceRacer, turn: TurnState, def: CustomBabboDef, i: number): void {
  const numbers = (prefix: string) => [1, 2, 3, 4, 5, 6].map((v) => ({ id: `${prefix}:${v}`, label: String(v) }));
  if (turn.bluff === undefined) {
    askCustom(state, r, i, `«${def.power}»: scegli in segreto quanti passi fare. Gli altri non guardino!`, numbers('bluff'));
    return;
  }
  const rc = race(state);
  const at = rc.order.indexOf(r.id);
  const n = rc.order.length;
  const rival = Array.from({ length: n - 1 }, (_, k) => getRacer(state, rc.order[(at - 1 - k + 2 * n) % n])).find((o) => isActive(o) && o.ownerId !== r.ownerId);
  if (!rival) {
    settleBluff(state, r, turn, 0);
    return;
  }
  ask(state, 'offer', rival, `${getPlayer(state, rival.ownerId).name}, che numero ha scelto in segreto ${racerLabel(state, r)}? Se indovini resta fermo.`, numbers('bet'));
}

function settleBluff(state: GameState, r: RaceRacer, turn: TurnState, bet: number): void {
  const value = turn.bluff ?? 0;
  const caught = bet === value;
  log(state, 'ability', `${racerLabel(state, r)} aveva scelto ${value}: ${caught ? 'indovinato, resta fermo' : 'nessuno ha indovinato'}.`, { racerId: r.id, abilityId: r.babboId });
  if (caught) {
    turn.stage = 'end';
    return;
  }
  turn.substitute = 'custom';
  turn.subSteps = value;
  turn.stage = 'move';
}

/** Pronostici sul dado: si confronta la faccia definitiva, dopo ritiri e modifiche. */
function settleGuesses(state: GameState, r: RaceRacer, turn: TurnState, face: number): void {
  const def = customOf(r);
  for (const g of def ? (turn.guesses ?? []) : []) {
    const rule = def?.rules[g.rule];
    if (!def || !rule || !isGuess(rule.effect) || race(state).ended) continue;
    const right = g.value === String(face) || g.value === (face % 2 === 0 ? 'pari' : 'dispari');
    log(state, 'ability', `${racerLabel(state, r)} ${right ? 'ha indovinato' : 'non ha indovinato'}: è uscito ${face} («${def.power}»).`, { racerId: r.id, abilityId: def.id });
    if (rule.link === (right ? 'win' : 'lose')) resolve(state, secondEffects(r, def, rule, [], { ctx: { face } }));
  }
}

/** Dado del movimento: usa i dadi imposti (test/sandbox) se presenti. */
function mainDie(state: GameState): number {
  return drawDie(state);
}

/** Tira il dado del movimento, o più dadi se un potere personalizzato lo prevede. */
function rollMovementDie(state: GameState, r: RaceRacer, turn: TurnState, again: boolean): Effect[] {
  const pool = customDicePool(state, r);
  delete turn.picks;
  const verb = again ? 'ritira' : 'tira';
  if (!pool) {
    turn.face = mainDie(state);
    log(state, 'roll', `${racerLabel(state, r)} ${verb}: ${turn.face}.`, { racerId: r.id });
    return [];
  }
  const dice = Array.from({ length: pool.count }, () => mainDie(state));
  log(state, 'roll', `${racerLabel(state, r)} ${verb} ${pool.count} dadi: ${dice.join(', ')}.`, { racerId: r.id });
  if (pool.mode === 'rollPair') {
    const twice = [6, 5, 4, 3, 2, 1].filter((v) => dice.filter((d) => d === v).length >= 2);
    turn.face = twice[0] ?? Math.min(...dice);
    if (twice.length === 0) turn.bust = true;
    else delete turn.bust;
    if (twice.length > 1) turn.picks = twice;
    if (twice.length < 2) log(state, 'ability', twice.length === 0 ? `«${pool.def.power}»: nessun numero doppio, niente passi.` : `«${pool.def.power}»: vale il ${turn.face}.`, { racerId: r.id, abilityId: pool.def.id });
    return pool.after;
  }
  if (pool.mode === 'rollSum') {
    // Il primo è il dado del movimento, gli altri si sommano come un secondo tiro.
    turn.face = dice[0];
    turn.extraRoll = dice.slice(1).reduce((s, d) => s + d, 0);
  } else {
    turn.face = pool.mode === 'rollBest' ? Math.max(...dice) : Math.min(...dice);
  }
  const how = pool.mode === 'rollSum' ? `somma ${dice.reduce((s, d) => s + d, 0)}` : `tiene il ${turn.face}`;
  log(state, 'ability', `«${pool.def.power}»: ${how}.`, { racerId: r.id, abilityId: pool.def.id });
  return pool.after;
}

function doRoll(state: GameState, r: RaceRacer, turn: TurnState, again: boolean): void {
  turn.extraRoll = null;
  if (has(r, 'bussolotto')) {
    const d = [mainDie(state), mainDie(state), mainDie(state)].sort((a, b) => a - b);
    // Ordinati: se c'è una coppia, il dado di mezzo ne fa parte.
    const pair = d[1] === d[0] || d[1] === d[2];
    turn.face = pair ? d[1] : d[0];
    turn.dieDoubled = pair;
    log(state, 'roll', `${racerLabel(state, r)} tira tre dadi: ${d.join(', ')}.`, { racerId: r.id });
    log(state, 'ability', pair ? `Tre dadi al bar: coppia di ${d[1]}, vale doppio!` : `Tre dadi al bar: niente coppia, vale il più basso (${d[0]}).`, {
      racerId: r.id,
      abilityId: 'bussolotto',
    });
    return;
  }
  const after = rollMovementDie(state, r, turn, again);
  for (const g of priorityOrder(state)) {
    if (turn.face !== 6) break;
    if (g.id === r.id || !has(g, 'guastafeste')) continue;
    turn.face = mainDie(state);
    log(state, 'ability', `${racerLabel(state, g)}: «Così non vale!» Il 6 si ritira: ${turn.face}.`, { racerId: g.id, abilityId: 'guastafeste' });
    resolve(state, [{ t: 'move', racerId: g.id, delta: 1, src: { kind: 'ability', racerId: g.id, abilityId: 'guastafeste', text: getBabbo('guastafeste').power }, oncePerRound: 'guastafeste' }]);
    if (race(state).ended) return;
  }
  if (after.length > 0) resolve(state, after);
  customForcedRerolls(
    state,
    r,
    () => turn.face ?? 0,
    (a, def, then) => {
      log(state, 'ability', `${racerLabel(state, a)} fa ritirare il dado a ${racerLabel(state, r)} («${def.power}»).`, { racerId: a.id, abilityId: def.id });
      turn.extraRoll = null;
      resolve(state, [...rollMovementDie(state, r, turn, true), ...then]);
      return !race(state).ended;
    },
  );
  if (race(state).ended) return;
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
  if (d?.kind === 'start') {
    state.decision = null;
    answerStart(state, getRacer(state, d.racerId), optionId);
    advance(state);
    return;
  }
  if (!d || !turn) throw new Error('Nessuna decisione pendente');
  const r = getRacer(state, d.racerId);
  state.decision = null;
  switch (d.kind) {
    case 'pre': {
      const k = turn.preAb ?? 0;
      const effects = applyPre(state, r, turn, optionId, preAbilities(r)[k]);
      resolve(state, effects);
      // Un Babbo personalizzato ha ancora le sue regole e gli altri poteri copiati.
      if (customDefOf(r.babboId)) turn.preAb = k + 1;
      else turn.stage = 'action';
      break;
    }
    case 'action': {
      if (optionId === 'legs') {
        turn.substitute = 'legs';
        turn.usedLegs = true;
        log(state, 'ability', `${racerLabel(state, r)} non tira: giorno di gambe, 4 passi.`, { racerId: r.id, abilityId: 'palestrato' });
        turn.stage = 'move';
      } else if (optionId === 'fungo') {
        turn.substitute = 'fungo';
        log(state, 'ability', `${racerLabel(state, r)} non tira: taglia per il posto segreto, 5 passi.`, { racerId: r.id, abilityId: 'fungaiolo' });
        turn.stage = 'move';
      } else if (optionId.startsWith('custom:')) {
        const def = customOf(r);
        turn.subRule = Number(optionId.slice(7));
        log(state, 'ability', `${racerLabel(state, r)} non tira il dado: usa «${def?.power ?? ''}».`, { racerId: r.id, abilityId: def?.id });
        rc.lastRoll = { racerId: r.id, face: null, extra: null, distance: 0, note: `«${def?.power ?? ''}»` };
        turn.stage = 'substitute';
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
      // Il Fenomeno può continuare finché gli va bene.
      if (optionId === 'push' && !turn.bust) break;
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
    case 'offer': {
      answerOffer(state, turn, optionId, d.offer);
      break;
    }
    case 'custom': {
      const def = customOf(r);
      const i = d.ruleIndex ?? -1;
      const rule = def?.rules[i];
      if (def && rule && optionId.startsWith('bluff:')) {
        turn.bluff = Number(optionId.slice(6));
        consumeRule(state, r, def, i, rule);
        break;
      }
      if (def && rule && optionId.startsWith('guess:')) {
        const value = optionId.slice(6);
        turn.cUsed = [...(turn.cUsed ?? []), i];
        turn.guesses = [...(turn.guesses ?? []), { rule: i, value }];
        consumeRule(state, r, def, i, rule);
        log(state, 'ability', `${racerLabel(state, r)} pronostica: ${value} («${def.power}»).`, { racerId: r.id, abilityId: def.id });
      } else if (def && rule && optionId !== 'skip') {
        const targets = optionId.startsWith('target:')
          ? [getRacer(state, optionId.slice(7))]
          : ruleTargets(state, r, rule, { face: turn.face });
        applyRule(state, r, turn, def, i, rule, targets);
      } else {
        turn.cUsed = [...(turn.cUsed ?? []), i];
      }
      if (turn.stage === 'substitute') turn.stage = 'end';
      break;
    }
  }
  advance(state);
}

// ---------- Poteri personalizzati nel proprio turno ----------

function askCustom(state: GameState, r: RaceRacer, ruleIndex: number, title: string, options: DecisionOption[]): void {
  ask(state, 'custom', r, title, options);
  if (state.decision) state.decision.ruleIndex = ruleIndex;
}

function targetOptions(state: GameState, rule: CustomRule, targets: RaceRacer[]): DecisionOption[] {
  const verb: Record<string, string> = {
    losePoints: 'Togli punti a',
    steal: 'Ruba punti a',
    move: (rule.amount ?? 0) > 0 ? 'Fai avanzare' : 'Fai arretrare',
    trip: 'Fai inciampare',
    warpToMe: 'Chiama sulla tua casella',
    warpToTarget: 'Raggiungi',
    swap: 'Scambiati con',
    warpToStart: 'Rimanda alla partenza',
    eliminate: 'Elimina',
    copy: 'Copia',
    copyMore: 'Aggiungi il potere di',
    bond: 'Scegli',
    warpBehind: 'Vai subito dietro a',
    moveCloser: 'Fai avvicinare',
    swapOwner: 'Scambia il giocatore con',
    duel: 'Sfida ai dadi',
  };
  return targets
    .slice()
    .sort((a, b) => b.pos - a.pos)
    .map((t) => ({ id: `target:${t.id}`, label: `${verb[rule.effect] ?? 'Scegli'} ${racerLabel(state, t)}`, detail: rule.effect === 'copy' ? `«${getBabbo(copiedId(t)).power}»` : `casella ${t.pos}`, targetId: t.id }));
}

function copiedId(t: RaceRacer): string {
  return t.babboId === 'copione' && t.copied ? t.copied : t.babboId;
}

/** Opzioni da proporre per una regola; null se è automatica, 'skip' se ora non cambierebbe nulla. */
function customOptions(state: GameState, turn: TurnState, def: CustomBabboDef, rule: CustomRule, targets: RaceRacer[]): DecisionOption[] | null | 'skip' {
  const face = turn.face;
  const skip = (label: string): DecisionOption => ({ id: 'skip', label });
  const cost = rule.selfTrip ? 'Poi inciampi: salterai il prossimo movimento' : undefined;
  switch (rule.effect) {
    case 'reroll':
      if (face === null) return 'skip';
      return [{ id: 'use', label: 'Ritira il dado', detail: cost ?? 'Terrai il nuovo risultato' }, skip(`Tieni ${face}`)];
    case 'flip':
      if (face === null) return 'skip';
      return [{ id: 'use', label: `Capovolgi il dado: ${face} → ${7 - face}`, detail: cost }, skip(`Tieni ${face}`)];
    case 'setFace': {
      const n = rule.amount ?? 6;
      if (face === null || face === n) return 'skip';
      return [{ id: 'use', label: `Trasforma il ${face} in ${n}`, detail: cost }, skip(`Tieni ${face}`)];
    }
    case 'push': {
      const last = turn.lastPush ?? face;
      if (face === null || last === null || last === 6 || turn.bust) return 'skip';
      return [{ id: 'use', label: 'Tira ancora un dado', detail: `Serve più di ${last}, altrimenti resti fermo` }, skip(`Fermati a ${face + (turn.extraRoll ?? 0)}`)];
    }
    case 'doubleDie':
      if (face === null || turn.dieDoubled) return 'skip';
      return [{ id: 'use', label: `Raddoppia il dado: ${face} → ${face * 2}`, detail: cost }, skip(`Tieni ${face}`)];
  }
  if (isGuess(rule.effect)) {
    const values = rule.effect === 'guessFace' ? ['1', '2', '3', '4', '5', '6'] : ['pari', 'dispari'];
    return [
      ...values.map((v) => ({ id: `guess:${v}`, label: rule.effect === 'guessFace' ? `Uscirà ${v}` : v === 'pari' ? 'Pari' : 'Dispari' })),
      ...(rule.optional ? [skip('Nessun pronostico')] : []),
    ];
  }
  if (isChoice(rule.who) && targets.length > 0) return [...targetOptions(state, rule, targets), ...(rule.optional ? [skip('Non ora')] : [])];
  if (rule.optional) return [{ id: 'use', label: `Usa «${def.power}»`, detail: describeRule(rule) }, skip('Non ora')];
  return null;
}

/** Applica una regola del proprio turno (automatica o appena scelta dal giocatore). */
function applyRule(state: GameState, r: RaceRacer, turn: TurnState, def: CustomBabboDef, i: number, rule: CustomRule, targets: RaceRacer[]): void {
  turn.cUsed = [...(turn.cUsed ?? []), i];
  consumeRule(state, r, def, i, rule);
  const face = turn.face;
  if (['reroll', 'flip', 'setFace', 'doubleDie', 'push'].includes(rule.effect)) {
    if (rule.effect === 'push') {
      const last = turn.lastPush ?? face ?? 0;
      const v = drawDie(state);
      if (v > last) {
        turn.extraRoll = (turn.extraRoll ?? 0) + v;
        turn.lastPush = v;
        // Può continuare: la regola resta disponibile.
        turn.cUsed = turn.cUsed.filter((k) => k !== i);
        turn.cIdx = i;
      } else {
        turn.bust = true;
      }
      log(state, 'ability', `${racerLabel(state, r)} tira ancora: ${v}${v > last ? '' : `, che non supera ${last}: resta fermo`} («${def.power}»).`, { racerId: r.id, abilityId: def.id });
    } else if (rule.effect === 'reroll') {
      log(state, 'ability', `${racerLabel(state, r)} ritira il dado («${def.power}»).`, { racerId: r.id, abilityId: def.id });
      doRoll(state, r, turn, true);
    } else if (rule.effect === 'doubleDie' && face !== null) {
      turn.dieDoubled = true;
      log(state, 'ability', `${racerLabel(state, r)} raddoppia il dado: ${face} vale ${face * 2} («${def.power}»).`, {
        racerId: r.id,
        abilityId: def.id,
      });
    } else if (face !== null) {
      turn.face = rule.effect === 'flip' ? 7 - face : (rule.amount ?? 6);
      log(state, 'ability', `${racerLabel(state, r)} cambia il dado: ${face} diventa ${turn.face} («${def.power}»).`, {
        racerId: r.id,
        abilityId: def.id,
      });
    }
    // Il prezzo della scelta: l'inciampo vale dal prossimo movimento, non tronca quello in corso.
    if (rule.selfTrip) resolve(state, [{ t: 'trip', racerId: r.id, src: customSrc(r, def) }]);
    if (rule.link) resolve(state, secondEffects(r, def, rule, []));
    return;
  }
  log(state, 'ability', `${racerLabel(state, r)} usa «${def.power}».`, { racerId: r.id, abilityId: def.id });
  if (rule.effect === 'walk') {
    turn.substitute = 'custom';
    turn.subSteps = rule.amount ?? 5;
    return; // il movimento, e l'eventuale secondo effetto, arrivano nella fase «move»
  }
  resolve(state, ruleEffects(state, r, def, rule, targets));
}

/** Regole personalizzate di un momento del proprio turno. Restituisce true se aspetta una scelta. */
function runCustom(state: GameState, r: RaceRacer, turn: TurnState, trigger: CustomTrigger): boolean {
  const rc = race(state);
  for (let i = turn.cIdx ?? 0; ; i++) {
    // Riletto ogni volta: una regola può aver appena copiato un altro potere.
    const def = customOf(r);
    if (!def || i >= def.rules.length) break;
    const rule = def.rules[i];
    if (rule.when !== trigger || turn.cUsed?.includes(i)) continue;
    const ctx = { face: turn.face };
    if (!ruleReady(state, r, def, i, rule, ctx)) continue;
    const targets = ruleTargets(state, r, rule, ctx);
    if (lacksTargets(rule, targets)) continue;
    const options = customOptions(state, turn, def, rule, targets);
    if (options === 'skip') continue;
    if (options) {
      turn.cIdx = i + 1;
      askCustom(state, r, i, `«${def.power}»: ${describeRule(rule)}`, options);
      return true;
    }
    applyRule(state, r, turn, def, i, rule, targets);
    if (rc.ended || !isActive(r)) break;
  }
  turn.cIdx = 0;
  return false;
}

// ---------- Risolutore ----------

/**
 * Risolve una catena di effetti in profondità: le reazioni generate da un effetto
 * vengono risolte prima di riprendere la sequenza sospesa.
 */
export function resolve(state: GameState, initial: Effect[]): void {
  const rc = race(state);
  const outer = !rc.chain;
  if (outer) rc.chain = {};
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
    refreshPassive(state);
    queue.unshift(...children);
  }
  if (outer) delete rc.chain;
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
      if (e.delta < 0) {
        const instead = customWouldGoBack(state, r, e.src);
        if (instead) return instead;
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
      if (e.to < r.pos) {
        const instead = customWouldGoBack(state, r, e.src);
        if (instead) return instead;
      }
      const track = getTrack(race(state).trackId);
      if (e.to >= track.finishIndex) {
        const blocked = customOvershoot(state, r, 'otherWouldFinish');
        if (blocked) return blocked;
      }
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
      const instead = customWouldTrip(state, r, e.src);
      if (instead) return instead;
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
        log(state, 'points', `${getPlayer(state, e.playerId).name} ${applied > 0 ? '+' : ''}${applied} ${Math.abs(applied) === 1 ? 'punto' : 'punti'} (${srcText(state, e.src)}).`, {
          racerId: e.racerId,
          abilityId: e.src.abilityId,
        });
      }
      return [];
    }
    case 'swap': {
      const a = getRacer(state, e.a);
      const b = getRacer(state, e.b);
      if (!isActive(a) || !isActive(b) || a.pos === b.pos) return [];
      const back = a.pos > b.pos ? a : b;
      if (has(back, 'valigione') && e.src.racerId !== back.id) {
        log(state, 'ability', `${racerLabel(state, back)} non si sposta indietro: bagaglio pesante.`, { racerId: back.id, abilityId: 'valigione' });
        return [];
      }
      const insteadBack = customWouldGoBack(state, back, e.src);
      if (insteadBack) return insteadBack;
      const pa = a.pos;
      a.pos = b.pos;
      b.pos = pa;
      log(state, 'move', `${racerLabel(state, a)} e ${racerLabel(state, b)} si scambiano di posto (${srcText(state, e.src, a.id)}): ora sono a ${a.pos} e ${b.pos}.`, {
        racerId: a.id,
        abilityId: e.src.abilityId,
      });
      return [...arrivalTriggers(state, a, e.src), ...arrivalTriggers(state, b, e.src)];
    }
    case 'steal': {
      if (e.from === e.to) return [];
      const reason = srcText(state, e.src);
      const taken = -addPoints(state, e.from, -e.amount, reason, 'bonus', e.racerId);
      const thief = getPlayer(state, e.to).name;
      const victim = getPlayer(state, e.from).name;
      if (taken <= 0) {
        log(state, 'points', `${thief} non ruba nulla a ${victim}: non ha punti (${reason}).`, { racerId: e.racerId, abilityId: e.src.abilityId });
        return [];
      }
      addPoints(state, e.to, taken, reason, 'bonus', e.racerId);
      log(state, 'points', `${thief} ruba ${taken} ${taken === 1 ? 'punto' : 'punti'} a ${victim} (${reason}).`, {
        racerId: e.racerId,
        abilityId: e.src.abilityId,
      });
      return [];
    }
    case 'toll': {
      const guest = getRacer(state, e.guest);
      const host = getRacer(state, e.host);
      if (!isActive(guest) || guest.pos !== e.at) return [];
      const paid = -addPoints(state, guest.ownerId, -1, srcText(state, e.src), 'bonus', host.id);
      if (paid <= 0) return [{ t: 'trip', racerId: guest.id, src: e.src, ifAt: e.at }];
      addPoints(state, host.ownerId, paid, srcText(state, e.src), 'bonus', host.id);
      log(state, 'points', `${getPlayer(state, guest.ownerId).name} paga 1 punto a ${getPlayer(state, host.ownerId).name} (${srcText(state, e.src)}).`, {
        racerId: host.id,
        abilityId: e.src.abilityId,
      });
      return [];
    }
    case 'scooter': {
      const from = getRacer(state, e.from);
      const to = getRacer(state, e.to);
      if (!from.mem.scooters || !isActive(to) || from.pos !== e.at || to.pos !== e.at) return [];
      to.mem.scooters = (to.mem.scooters ?? 0) + from.mem.scooters;
      from.mem.scooters = 0;
      log(state, 'ability', `${racerLabel(state, to)} porta via il motorino a ${racerLabel(state, from)}.`, { racerId: to.id, abilityId: 'motorino' });
      return [];
    }
    case 'stop': {
      const r = getRacer(state, e.racerId);
      const rc = race(state);
      addPoints(state, r.ownerId, 3, srcText(state, e.src), 'bonus', r.id);
      log(state, 'ability', `${racerLabel(state, r)} si porta via il pallone: gara finita, +3 punti!`, { racerId: r.id, abilityId: 'pallone' });
      rc.ended = true;
      rc.endReason = 'Babbo Pallone è andato a casa col pallone: i posti rimasti non si assegnano.';
      return [];
    }
    case 'finale': {
      const r = getRacer(state, e.racerId);
      const rc = race(state);
      log(state, 'ability', `${racerLabel(state, r)} chiude la gara («${e.src.text}»).`, { racerId: r.id, abilityId: e.src.abilityId });
      rc.ended = true;
      rc.endReason = `${getBabbo(r.babboId).name} ha chiuso la gara: i posti rimasti non si assegnano.`;
      return [];
    }
    case 'lazy':
      return e.run(state);
    case 'out': {
      const r = getRacer(state, e.racerId);
      if (!isActive(r)) return [];
      if (e.ifAt !== undefined && r.pos !== e.ifAt) return [];
      r.status = 'out';
      r.tripped = false;
      log(state, 'ability', `${racerLabel(state, r)} è eliminato dalla gara (${srcText(state, e.src, r.id)}).`, { racerId: r.id, abilityId: e.src.abilityId });
      return [];
    }
    case 'copy': {
      const r = getRacer(state, e.racerId);
      if (!isActive(r) || r.babboId === 'copione') return [];
      const id = e.power ?? (e.from ? copyablePower(r, getRacer(state, e.from)) : drawPowers(state, 1)[0]);
      if (id) setCopied(state, r, id, e.more === true);
      return [];
    }
    case 'match': {
      const r = getRacer(state, e.racerId);
      if (!isActive(r)) return [];
      const v = drawDie(state);
      log(state, 'ability', `${racerLabel(state, r)} tira ${v}${v === e.face ? ', lo stesso numero' : ''} («${e.src.text}»).`, { racerId: r.id, abilityId: e.src.abilityId });
      return e.outcome(v === e.face);
    }
    case 'next': {
      const r = getRacer(state, e.racerId);
      if (!isActive(r)) return [];
      race(state).turnTo = r.id;
      log(state, 'ability', `${racerLabel(state, r)} prende il turno successivo («${e.src.text}»).`, { racerId: r.id, abilityId: e.src.abilityId });
      return [];
    }
    case 'swapOwner': {
      const a = getRacer(state, e.a);
      const b = getRacer(state, e.b);
      if (!isActive(a) || !isActive(b) || a.ownerId === b.ownerId) return [];
      [a.ownerId, b.ownerId] = [b.ownerId, a.ownerId];
      log(state, 'ability', `Scambio di giocatori («${e.src.text}»): ora in gara ci sono ${racerLabel(state, a)} e ${racerLabel(state, b)}.`, { racerId: a.id, abilityId: e.src.abilityId });
      return [];
    }
    case 'rerun': {
      const r = getRacer(state, e.racerId);
      if (state.reruns?.some((x) => x.cardId === r.cardId)) return [];
      if (state.raceIndex + 1 >= state.config.racesCount) return [];
      state.reruns = [...(state.reruns ?? []), { playerId: r.ownerId, cardId: r.cardId, babboId: r.babboId }];
      log(state, 'ability', `${racerLabel(state, r)} correrà anche nelle prossime gare («${e.src.text}»).`, { racerId: r.id, abilityId: e.src.abilityId });
      return [];
    }
    case 'duel': {
      const a = getRacer(state, e.racerId);
      const b = getRacer(state, e.rival);
      if (!isActive(a) || !isActive(b)) return [];
      if (e.ifAt !== undefined && b.pos !== e.ifAt) return [];
      const va = drawDie(state);
      const vb = drawDie(state);
      const won = va >= vb;
      log(state, 'ability', `Duello (${e.src.text}): ${racerLabel(state, a)} tira ${va}, ${racerLabel(state, b)} tira ${vb}. Vince ${racerLabel(state, won ? a : b)}.`, {
        racerId: a.id,
        abilityId: e.src.abilityId,
      });
      return e.outcome(won);
    }
    case 'place': {
      const r = getRacer(state, e.racerId);
      const rc = race(state);
      if (r.status === 'out' || rc.podium.length >= rc.places) return [];
      if (!isActive(r)) {
        // Aveva previsto sé stesso: prende anche il premio successivo.
        if (r.place !== 1 || rc.podium.length !== 1) return [];
        rc.podium.push(r.id);
        log(state, 'ability', `${racerLabel(state, r)} prende anche il 2° premio grazie al pronostico.`, { racerId: r.id, abilityId: e.src.abilityId });
        return [];
      }
      log(state, 'ability', `${racerLabel(state, r)} prende il ${rc.podium.length + 1}° posto grazie al pronostico.`, { racerId: r.id, abilityId: e.src.abilityId });
      r.pos = getTrack(rc.trackId).finishIndex;
      finishRacer(state, r);
      return finishTriggers(state, r);
    }
    case 'extra': {
      const r = getRacer(state, e.racerId);
      const rc = race(state);
      if (!isActive(r) || rc.extraNext) return [];
      if (rc.turn?.isExtra && rc.turn.racerId === r.id) return [];
      rc.extraNext = r.id;
      log(state, 'ability', `${racerLabel(state, r)} si guadagna un turno extra (${srcText(state, e.src, r.id)}).`, { racerId: r.id, abilityId: e.src.abilityId });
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
  if (target > track.finishIndex) {
    const blocked = customOvershoot(state, r);
    if (blocked) return blocked;
  }
  if (to >= track.finishIndex) {
    const stopped = customOvershoot(state, r, 'otherWouldFinish');
    if (stopped) return stopped;
  }
  const passed = to > from ? activeRacers(state).filter((o) => o.id !== r.id && o.pos > from && o.pos < to) : [];
  r.pos = to;
  const verb = to > from ? 'avanza' : 'arretra';
  const why = main ? '' : ` (${srcText(state, src, r.id)})`;
  log(state, 'move', `${racerLabel(state, r)} ${verb} da ${from} a ${to}${why}.`, { racerId: r.id, abilityId: src.abilityId });
  const left = priorityOrder(state).filter((o) => o.id !== r.id && isActive(o) && o.pos === from).flatMap((o) => customLeave(state, o, r, src));
  if (to >= track.finishIndex) {
    finishRacer(state, r);
    return [...finishTriggers(state, r), ...left];
  }
  return [...arrivalTriggers(state, r, src), ...passTriggers(state, r, passed, src), ...left];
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
    if (r.place === 1) {
      for (const a of activeRacers(state)) {
        if (!has(a, 'allenatore') || championOf(state, a, r.id)?.id !== r.id) continue;
        addPoints(state, a.ownerId, 3, 'Babbo Allenatore: il suo campione ha vinto', 'bonus', a.id);
        log(state, 'ability', `${racerLabel(state, a)} festeggia il suo campione: +3 punti.`, { racerId: a.id, abilityId: 'allenatore' });
      }
      settlePredictions(state, r);
    }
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
    rc.endReason = rc.racers.some((r) => r.status === 'out') ? 'Non resta nessun Babbo in gara.' : 'Tutti i Babbi hanno terminato.';
    return;
  }
  if (actives.length === 1 && rc.podium.length < rc.places) {
    const last = actives[0];
    last.status = 'finished';
    rc.podium.push(last.id);
    last.place = rc.podium.length;
    log(state, 'finish', `${racerLabel(state, last)} è l'ultimo in gara e prende il ${last.place}° posto.`, { racerId: last.id });
    if (last.place === 1) settlePredictions(state, last);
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
  for (const r of activeRacers(state)) {
    if (abilityOf(r) !== 'passeggiata' || r.pos > getTrack(rc.trackId).secondCornerIndex) continue;
    addPoints(state, r.ownerId, 4, 'Babbo Passeggiata: se l\'è presa comoda', 'bonus', r.id);
    log(state, 'ability', `${racerLabel(state, r)} se l'è presa comoda: +4 punti.`, { racerId: r.id, abilityId: 'passeggiata' });
  }
  for (const r of priorityOrder(state)) {
    // La gara è chiusa: qui passano solo punti, senza le reazioni della pista.
    const queue = customRaceEnd(state, r);
    while (queue.length > 0) queue.unshift(...applyEffect(state, queue.shift() as Effect));
  }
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
