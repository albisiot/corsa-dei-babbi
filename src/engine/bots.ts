// Bot "semplice": usa la stessa API dei giocatori umani e solo informazioni pubbliche.
// La casualità dei bot deriva da un hash dello stato, separata dal PRNG della partita.
import { getBabbo } from './babbi';
import { condominioTargets, preAbilities, rimorchioCell } from './abilities';
import { activeRacers, getPlayer, getRacer, has, race } from './core';
import { customOf, isChoice, ruleTargets, ruleValue, secondValue, syncGameBabbi } from './custom';
import { getLegalCommands, pendingPlayers } from './game';
import { hashInts, nextFloat } from './rng';
import { cellAt, getTrack } from './tracks';
import type { Command, GameState, RaceRacer } from './types';

function botRng(state: GameState, salt: number): { rng: number } {
  return { rng: hashInts(state.nextLogId, state.nextDecisionId, state.nextId, salt) };
}

const CHAOS_AFFINITY: Record<string, number> = { zen: 2, valigione: 1, fotografo: 1, karaoke: 1 };
const PLAIN_AFFINITY: Record<string, number> = { pantofola: 1, maratoneta: 1, natale: 1 };

function cardScore(state: GameState, babboId: string, trackId: string | null): number {
  const b = getBabbo(babboId);
  let s = b.rating;
  // Il Bis rende di più quante più gare restano: si schiera subito, mai all'ultima.
  if (babboId === 'bis' && state.selection) s += state.raceIndex + 1 < state.config.racesCount ? 2 * (state.config.racesCount - state.raceIndex) - 2 : -2;
  if (trackId === 'sagra') s += CHAOS_AFFINITY[babboId] ?? 0;
  if (trackId === 'domenica') s += PLAIN_AFFINITY[babboId] ?? 0;
  return s;
}

/** Valuta grossolanamente dove si arriva con una certa distanza. */
function landingValue(state: GameState, r: RaceRacer, distance: number): number {
  const rc = race(state);
  const track = getTrack(rc.trackId);
  const to = Math.min(track.finishIndex, r.pos + distance);
  if (to >= track.finishIndex) return 100 + distance;
  const cell = cellAt(track, to);
  let v = to;
  if (cell.kind === 'arrow') v += cell.value ?? 0;
  if (cell.kind === 'trip') v -= has(r, 'zen') ? -2 : 3.5;
  if (cell.kind === 'star') v += 2;
  return v;
}

function chooseOption(state: GameState): string {
  const d = state.decision;
  if (!d) throw new Error('Nessuna decisione');
  const r = getRacer(state, d.racerId);
  const rc = race(state);
  const turn = rc.turn;
  const rnd = botRng(state, d.id);
  const ids = d.options.map((o) => o.id);
  switch (d.kind) {
    case 'pre': {
      if (ids.includes('pari')) return nextFloat(rnd) < 0.5 ? 'pari' : 'dispari';
      const ab = preAbilities(r)[turn?.preAb ?? 0];
      const rivals = activeRacers(state).filter((o) => o.ownerId !== r.ownerId);
      if (ab === 'rimorchio') {
        const to = rimorchioCell(state, r);
        return to !== null && landingValue(state, r, to - r.pos) - r.pos >= 3 ? 'use' : 'skip';
      }
      if (ab === 'condominio') {
        // Conviene se nel complesso toglie ai rivali più di un paio di turni.
        const gain = condominioTargets(state, r).reduce((s, o) => s + (o.ownerId === r.ownerId ? -1 : 1) * (o.pos - r.pos + 3.5), 0);
        return gain >= 6 ? 'use' : 'skip';
      }
      if (ab === 'giardiniere') return rivals.some((o) => o.pos > r.pos && o.pos <= r.pos + 3) ? 'use' : 'skip';
      if (ab === 'parcheggio') {
        const best = rivals.filter((o) => ids.includes(`swap:${o.id}`)).sort((a, b) => b.pos - a.pos)[0];
        return best && best.pos - r.pos >= 4 ? `swap:${best.id}` : 'skip';
      }
      if (ab === 'invidioso') {
        const best = rivals.find((o) => ids.includes(`trip:${o.id}`));
        return best && best.pos >= 8 ? `trip:${best.id}` : 'skip';
      }
      if (ids.includes('use')) {
        // Cuoco: conviene se richiama almeno un avversario.
        const opponents = activeRacers(state).filter(
          (o) => o.ownerId !== r.ownerId && o.pos > r.pos && o.pos <= r.pos + 3,
        );
        return opponents.length > 0 ? 'use' : 'skip';
      }
      // Telecomando: colpisce l'avversario più avanti, se è a metà pista o oltre.
      const track = getTrack(rc.trackId);
      const targets = d.options
        .filter((o) => o.targetId)
        .map((o) => ({ o, t: getRacer(state, o.targetId as string) }))
        .filter((x) => x.t.ownerId !== r.ownerId)
        .sort((a, b) => b.t.pos - a.t.pos);
      if (targets.length > 0 && targets[0].t.pos >= track.finishIndex / 2) return targets[0].o.id;
      return 'skip';
    }
    case 'action': {
      // Mosse personalizzate al posto del tiro: conviene se valgono più di un tiro medio.
      const own = customOf(r);
      if (own) {
        let best: string | null = null;
        let bestValue = 3.5;
        for (const id of ids.filter((x) => x.startsWith('custom:'))) {
          const rule = own.rules[Number(id.slice(7))];
          if (!rule) continue;
          const targets = ruleTargets(state, r, rule, {});
          const v =
            isChoice(rule.who) ? Math.max(0, ...targets.map((t) => ruleValue(r, rule, [t], state))) : ruleValue(r, rule, targets, state);
          if (v > bestValue) {
            bestValue = v;
            best = id;
          }
        }
        if (best) return best;
      }
      if (ids.includes('legs') && !r.mem.legsLastTurn) return 'legs';
      if (ids.includes('fungo')) return 'fungo';
      if (ids.includes('nap')) {
        const track = getTrack(rc.trackId);
        if (r.pos < track.finishIndex - 12 && nextFloat(rnd) < 0.3) return 'nap';
      }
      return 'roll';
    }
    case 'reroll': {
      const face = turn?.face ?? 3;
      const keep = landingValue(state, r, face);
      const avg = [1, 2, 3, 4, 5, 6].reduce((s, f) => s + landingValue(state, r, f), 0) / 6;
      return keep < avg ? 'reroll' : 'keep';
    }
    case 'post': {
      const face = turn?.face ?? 3;
      if (ids.includes('push')) {
        // Rischia finché il guadagno medio supera passi persi e inciampo.
        const sum = face + (turn?.extraRoll ?? 0);
        const last = turn?.lastPush ?? face;
        const win = (6 - last) / 6;
        if (r.pos + sum >= getTrack(rc.trackId).finishIndex) return 'keep';
        return win * ((last + 7) / 2) > (1 - win) * (sum + 3.5) ? 'push' : 'keep';
      }
      const alt = ids.includes('flip') ? 7 - face : (rc.lastFace?.face ?? face);
      const useId = ids.includes('flip') ? 'flip' : 'swap';
      return landingValue(state, r, alt) > landingValue(state, r, face) ? useId : 'keep';
    }
    case 'extra':
      return r.tripped ? 'skip' : 'use';
    case 'offer': {
      const face = turn?.face ?? 3;
      const many = ids.filter((x) => x.startsWith('pick:') || x.startsWith('bet:'));
      if (ids[0].startsWith('pick:')) return many.reduce((best, x) => (landingValue(state, r, Number(x.slice(5))) > landingValue(state, r, Number(best.slice(5))) ? x : best), many[0]);
      // Di solito si scelgono numeri alti; il numero segreto non viene mai guardato.
      if (ids[0].startsWith('bet:')) return `bet:${4 + Math.floor(nextFloat(rnd) * 3)}`;
      const roller = turn ? getRacer(state, turn.racerId) : r;
      const avg = [1, 2, 3, 4, 5, 6].reduce((s, f) => s + landingValue(state, roller, f), 0) / 6;
      const better = landingValue(state, roller, face) < avg;
      return better === (roller.ownerId === r.ownerId) ? 'use' : 'skip';
    }
    case 'start': {
      // Prima del via si conoscono solo i poteri: si sceglie il più forte.
      const rating = (id: string) => getBabbo(id.startsWith('power:') ? id.slice(6) : getRacer(state, id.slice(7)).babboId).rating;
      return ids.reduce((best, id) => (rating(id) > rating(best) ? id : best), ids[0]);
    }
    case 'custom':
      return chooseCustom(state, r, d.ruleIndex ?? -1, ids);
  }
}

/** Scelte sui poteri personalizzati: dado, bersaglio o "usare / non usare". */
function chooseCustom(state: GameState, r: RaceRacer, ruleIndex: number, ids: string[]): string {
  const def = customOf(r);
  const rule = def?.rules[ruleIndex];
  const fallback = ids.includes('skip') ? 'skip' : ids[0];
  if (!rule) return fallback;
  const turn = race(state).turn;
  const face = turn?.face ?? null;
  // Prezzo di un inciampo: circa un turno perso (niente se è immune agli inciampi).
  const cost = (rule.selfTrip && !has(r, 'zen') ? 3.5 : 0) - (ids.some((x) => x.startsWith('target:')) ? 0 : secondValue(state, r, rule, []));
  const k = turn?.dieDoubled ? 2 : 1;
  if (rule.effect === 'reroll' && face !== null) {
    const avg = [1, 2, 3, 4, 5, 6].reduce((s, f) => s + landingValue(state, r, f * k), 0) / 6;
    return landingValue(state, r, face * k) < avg - cost ? 'use' : 'skip';
  }
  if ((rule.effect === 'flip' || rule.effect === 'setFace' || rule.effect === 'doubleDie') && face !== null) {
    const alt = rule.effect === 'flip' ? (7 - face) * k : rule.effect === 'setFace' ? (rule.amount ?? 6) * k : face * 2;
    return landingValue(state, r, alt) - cost > landingValue(state, r, face * k) ? 'use' : 'skip';
  }
  if (ids[0].startsWith('bluff:')) return `bluff:${4 + Math.floor(nextFloat(botRng(state, ruleIndex)) * 3)}`;
  if (rule.effect === 'push' && face !== null) {
    const sum = face + (turn?.extraRoll ?? 0);
    const last = turn?.lastPush ?? face;
    const win = (6 - last) / 6;
    if (r.pos + sum >= getTrack(race(state).trackId).finishIndex) return 'skip';
    return win * ((last + 7) / 2) > (1 - win) * sum + cost ? 'use' : 'skip';
  }
  const guesses = ids.filter((x) => x.startsWith('guess:'));
  if (guesses.length > 0) {
    if (ids.includes('skip') && ruleValue(r, rule, [], state) <= 0) return 'skip';
    return guesses[Math.floor(nextFloat(botRng(state, ruleIndex)) * guesses.length)];
  }
  const targetIds = ids.filter((x) => x.startsWith('target:'));
  if (targetIds.length > 0) {
    let best = targetIds[0];
    let bestValue = -Infinity;
    for (const id of targetIds) {
      const v = ruleValue(r, rule, [getRacer(state, id.slice(7))], state);
      if (v > bestValue) {
        bestValue = v;
        best = id;
      }
    }
    return bestValue <= 0 && ids.includes('skip') ? 'skip' : best;
  }
  if (ids.includes('use')) return ruleValue(r, rule, ruleTargets(state, r, rule, { face }), state) > 0 ? 'use' : 'skip';
  return fallback;
}

/** Comando che il bot vuole eseguire per il giocatore indicato, se tocca a lui. */
export function botCommand(state: GameState, playerId: string): Command | null {
  syncGameBabbi(state);
  const p = getPlayer(state, playerId);
  if (p.controller !== 'bot') return null;
  if (!pendingPlayers(state).includes(playerId)) return null;
  const rnd = botRng(state, p.seat * 7919);
  switch (state.phase) {
    case 'draft': {
      const market = state.draft?.market ?? [];
      let best = market[0];
      let bestScore = -Infinity;
      for (const c of market) {
        const s = cardScore(state, c.babboId, null) + nextFloat(rnd) * 3;
        if (s > bestScore) {
          bestScore = s;
          best = c;
        }
      }
      return best ? { type: 'DRAFT_PICK', playerId, cardId: best.id } : null;
    }
    case 'selection': {
      const trackId = state.config.trackIds[state.raceIndex] ?? null;
      const legal = getLegalCommands(state, playerId).filter(
        (c): c is Extract<Command, { type: 'LOCK_SELECTION' }> => c.type === 'LOCK_SELECTION',
      );
      if (legal.length === 0) return null;
      // Gare finali valgono di più: nelle prime gare il bot tende a risparmiare i Babbi migliori.
      const racesLeft = state.config.racesCount - state.raceIndex;
      const save = racesLeft > 1 ? 0.6 : 0;
      let best = legal[0];
      let bestScore = -Infinity;
      for (const c of legal) {
        const s =
          c.cardIds.reduce((sum, id) => {
            const card = p.hand.find((h) => h.id === id);
            if (!card) return sum;
            const base = cardScore(state, card.babboId, trackId);
            return sum + base - save * getBabbo(card.babboId).rating;
          }, 0) +
          nextFloat(rnd) * 2;
        if (s > bestScore) {
          bestScore = s;
          best = c;
        }
      }
      return best;
    }
    case 'racing': {
      const d = state.decision;
      if (!d) return null;
      return { type: 'ANSWER', playerId, decisionId: d.id, optionId: chooseOption(state) };
    }
    default:
      return null;
  }
}
