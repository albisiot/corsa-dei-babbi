// Registry dei poteri. Gli handler leggono lo stato e restituiscono effetti o opzioni;
// le mutazioni avvengono solo nel risolutore (race.ts), tranne i contatori "una volta per gara".
import { getBabbo } from './babbi';
import {
  customArrival,
  customFace,
  customFinish,
  customMainPass,
  customMoveMods,
  customPass,
  customTurnStart,
  describeRule,
  onceInChain,
  substituteRules,
} from './custom';
import {
  abilityOf,
  activeRacers,
  drawDie,
  has,
  isActive,
  labelById,
  leaders,
  log,
  playerTotal,
  priorityOrder,
  race,
  racerLabel,
} from './core';
import { cellAt, getTrack } from './tracks';
import type { DecisionOption, GameState, RaceRacer, TurnState } from './types';

export interface Src {
  kind: 'main' | 'cell' | 'ability';
  racerId?: string;
  abilityId?: string;
  text: string;
}

export type Effect =
  | { t: 'move'; racerId: string; delta: number; main?: boolean; src: Src; ifAt?: number; oncePerRound?: string }
  | { t: 'warp'; racerId: string; to: number; src: Src; ifAt?: number }
  | { t: 'trip'; racerId: string; src: Src; ifAt?: number }
  | {
      t: 'points';
      playerId: string;
      delta: number;
      src: Src;
      racerId?: string;
      ifRacerAt?: { racerId: string; pos: number };
    }
  /** Scambio di posizione atomico (poteri personalizzati). */
  | { t: 'swap'; a: string; b: string; src: Src }
  /** Turno extra subito dopo quello in corso (poteri personalizzati). */
  | { t: 'extra'; racerId: string; src: Src }
  /** Punti tolti a un giocatore e dati a un altro, fino a quelli che ha (poteri personalizzati). */
  | { t: 'steal'; from: string; to: string; amount: number; racerId: string; src: Src }
  /** Affittacamere: il giocatore del Babbo arrivato paga 1 punto, oppure il Babbo inciampa. */
  | { t: 'toll'; guest: string; host: string; at: number; src: Src }
  /** Il motorino passa a chi si ferma accanto a chi guida. */
  | { t: 'scooter'; from: string; to: string; at: number }
  /** Pallone: la gara finisce subito. */
  | { t: 'stop'; racerId: string; src: Src }
  /** La gara finisce subito, senza premi (poteri personalizzati). */
  | { t: 'finale'; racerId: string; src: Src }
  /** Il Babbo è eliminato dalla gara (poteri personalizzati). */
  | { t: 'out'; racerId: string; src: Src; ifAt?: number }
  /** Copia il potere di un Babbo in gara, uno indicato o, senza indicazioni, uno pescato a caso. */
  | { t: 'copy'; racerId: string; from?: string; power?: string; more?: boolean; src: Src }
  /** Sfida ai dadi fra due Babbi: a pari merito vince chi sfida (poteri personalizzati). */
  | { t: 'duel'; racerId: string; rival: string; src: Src; ifAt?: number; outcome: (won: boolean) => Effect[] }
  /** Tira un dado e guarda se esce la stessa faccia (poteri personalizzati). */
  | { t: 'match'; racerId: string; face: number; src: Src; outcome: (same: boolean) => Effect[] }
  /** Il turno successivo è suo e l'ordine riparte da lui (poteri personalizzati). */
  | { t: 'next'; racerId: string; src: Src }
  /** I due Babbi si scambiano il giocatore (poteri personalizzati). */
  | { t: 'swapOwner'; a: string; b: string; src: Src }
  /** Correrà anche nelle gare successive (poteri personalizzati). */
  | { t: 'rerun'; racerId: string; src: Src }
  /** Prende il primo posto a premio ancora libero (pronostico sul vincitore). */
  | { t: 'place'; racerId: string; src: Src }
  /** Effetti decisi solo quando tocca a loro: secondi effetti e «se non può» (poteri personalizzati). */
  | { t: 'lazy'; run: (state: GameState) => Effect[] };

function abilitySrc(r: RaceRacer, abilityId: string): Src {
  const b = getBabbo(abilityId);
  return { kind: 'ability', racerId: r.id, abilityId, text: b.power };
}

/** Poteri con un numero massimo di utilizzi (o di punti) per gara. */
export const USE_LIMITS: Record<string, number> = {
  navigatore: 3, faidate: 1, briscola: 2, barbecue: 2, fotografo: 2,
  invidioso: 2, rimorchio: 3, giardiniere: 2, selfie: 2,
};

/** Il Pallone chiude la gara se tutti gli altri sono almeno a questa distanza davanti a lui. */
export const PALLONE_GAP = 7;

export function usesLeft(r: RaceRacer, abilityId: string): number {
  return (USE_LIMITS[abilityId] ?? Infinity) - (r.mem.uses[abilityId] ?? 0);
}

/** Elenco dei poteri implementati (tutti hanno test in abilities.test.ts). */
export const IMPLEMENTED_ABILITIES = [
  'navigatore', 'pantofola', 'barbecue', 'telecomando', 'faidate', 'natale', 'tassista',
  'brontolone', 'palestrato', 'cuoco', 'divano', 'pescatore', 'golfista', 'fotografo',
  'automobilista', 'maratoneta', 'ragioniere', 'burlone', 'briscola', 'ciclista', 'valigione',
  'zen', 'capostazione', 'copione', 'smartphone', 'tifoso', 'cane', 'karaoke',
  'retromarcia', 'parcheggio', 'passeggiata', 'motorino', 'tallonatore', 'affittacamere', 'deltaplano',
  'invidioso', 'condominio', 'vigile', 'tombola', 'fungaiolo', 'bussolotto', 'cognato',
  'raccomandato', 'rimonta', 'guastafeste', 'pattinatore', 'fenomeno', 'rimorchio', 'trofeo',
  'pallone', 'allenatore', 'selfie', 'barzelletta', 'giardiniere',
] as const;

// ---------- Preparazione gara ----------

export function raceSetup(state: GameState): void {
  for (const r of race(state).racers) {
    if (r.babboId === 'smartphone') {
      r.pos = 5;
      r.tripped = true;
      log(state, 'ability', `${racerLabel(state, r)} parte dalla casella 5, ma salterà il primo movimento: aggiornamento in corso.`, {
        racerId: r.id,
        abilityId: 'smartphone',
      });
    }
    if (r.babboId === 'raccomandato') {
      r.pos = 4;
      log(state, 'ability', `${racerLabel(state, r)} conosce qualcuno: parte dalla casella 4.`, { racerId: r.id, abilityId: 'raccomandato' });
    }
    if (r.babboId === 'motorino') {
      r.mem.scooters = 1;
      log(state, 'ability', `${racerLabel(state, r)} parte in motorino.`, { racerId: r.id, abilityId: 'motorino' });
    }
  }
}

// ---------- Inizio turno ----------

export function updateCopione(state: GameState, r: RaceRacer): void {
  if (r.babboId !== 'copione' || !isActive(r)) return;
  const candidates = leaders(state, r.id).filter((l) => l.babboId !== 'copione');
  if (candidates.length === 0) return;
  const order = priorityOrder(state).map((x) => x.id);
  candidates.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
  const source = candidates[0];
  if (r.copied !== source.babboId) {
    r.copied = source.babboId;
    const b = getBabbo(source.babboId);
    log(state, 'ability', `${racerLabel(state, r)} copia il potere di ${racerLabel(state, source)}: «${b.power}».`, {
      racerId: r.id,
      abilityId: 'copione',
    });
  }
}

export function turnStartEffects(state: GameState, r: RaceRacer): Effect[] {
  const out: Effect[] = [];
  if (has(r, 'cane') && activeRacers(state).some((o) => o.id !== r.id && o.pos > r.pos)) {
    out.push({ t: 'move', racerId: r.id, delta: 1, src: abilitySrc(r, 'cane') });
  }
  if (has(r, 'pallone')) {
    const others = activeRacers(state).filter((o) => o.id !== r.id);
    if (others.length > 0 && others.every((o) => o.pos >= r.pos + PALLONE_GAP)) out.push({ t: 'stop', racerId: r.id, src: abilitySrc(r, 'pallone') });
  }
  out.push(...customTurnStart(state, r));
  return out;
}

// ---------- Scelte del Babbo attivo ----------

export function preTargetsCuoco(state: GameState, r: RaceRacer): RaceRacer[] {
  const order = priorityOrder(state).map((x) => x.id);
  return activeRacers(state)
    .filter((o) => o.id !== r.id && o.pos > r.pos && o.pos <= r.pos + 3)
    .sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
}

/** Babbi più avanti tra gli altri (a pari merito), esclusi quelli ancora al via. */
function topOthers(state: GameState, r: RaceRacer): RaceRacer[] {
  return leaders(state, r.id).filter((o) => o.pos > 0);
}

/** Campione dell'Allenatore: il prossimo Babbo in gara nell'ordine di turno. */
export function championOf(state: GameState, coach: RaceRacer, finisherId?: string): RaceRacer | null {
  const rc = race(state);
  const n = rc.order.length;
  const at = rc.order.indexOf(coach.id);
  for (let k = 1; k < n; k++) {
    const id = rc.order[(at + k) % n];
    const o = rc.racers.find((x) => x.id === id);
    if (o && (isActive(o) || o.id === finisherId)) return o;
  }
  return null;
}

/** Condominio: chi viene convocato (entro 5 caselle, nei due sensi). */
export function condominioTargets(state: GameState, r: RaceRacer): RaceRacer[] {
  return priorityOrder(state).filter((o) => isActive(o) && o.id !== r.id && Math.abs(o.pos - r.pos) <= 5);
}

/** Rimorchio: casella dietro al Babbo più vicino davanti, se porta avanti. */
export function rimorchioCell(state: GameState, r: RaceRacer): number | null {
  const ahead = activeRacers(state).filter((o) => o.pos > r.pos).map((o) => o.pos);
  if (ahead.length === 0) return null;
  const to = Math.min(...ahead) - 1;
  return to > r.pos ? to : null;
}

function targetList(state: GameState, prefix: string, verb: string, targets: RaceRacer[]): DecisionOption[] {
  return targets
    .slice()
    .sort((a, b) => b.pos - a.pos)
    .map((t) => ({ id: `${prefix}:${t.id}`, label: `${verb} ${racerLabel(state, t)}`, detail: `casella ${t.pos}`, targetId: t.id }));
}

/** Poteri del gioco da proporre prima di muoversi, nell'ordine (più d'uno solo per chi ne accumula). */
export function preAbilities(r: RaceRacer): (string | null)[] {
  return [abilityOf(r), ...(r.muted ? [] : (r.copiedMore ?? []))];
}

export function preOptions(state: GameState, r: RaceRacer, ab: string | null = abilityOf(r)): { title: string; options: DecisionOption[] } | null {
  if (ab === 'telecomando' && !r.mem.once.telecomando) {
    const targets = activeRacers(state).filter((o) => o.id !== r.id && !o.tripped);
    if (targets.length === 0) return null;
    return {
      title: 'Pausa pubblicità: vuoi far inciampare qualcuno? (una volta per gara)',
      options: [
        ...targets
          .slice()
          .sort((a, b) => b.pos - a.pos)
          .map((t) => ({
            id: `trip:${t.id}`,
            label: `Fai inciampare ${racerLabel(state, t)}`,
            detail: `casella ${t.pos}`,
            targetId: t.id,
          })),
        { id: 'skip', label: 'Non ora' },
      ],
    };
  }
  if (ab === 'cuoco' && !r.mem.once.cuoco) {
    const targets = preTargetsCuoco(state, r);
    if (targets.length === 0) return null;
    return {
      title: 'A tavola! Vuoi richiamare sulla tua casella chi è fino a 3 caselle davanti? (una volta per gara)',
      options: [
        {
          id: 'use',
          label: `Chiama a tavola ${targets.length === 1 ? '1 Babbo' : `${targets.length} Babbi`}`,
          detail: targets.map((t) => racerLabel(state, t)).join(', '),
        },
        { id: 'skip', label: 'Non ora' },
      ],
    };
  }
  if (ab === 'ragioniere') {
    return {
      title: 'Pari o dispari? Se indovini +2 passi, se sbagli −1.',
      options: [
        { id: 'pari', label: 'Pari' },
        { id: 'dispari', label: 'Dispari' },
        { id: 'skip', label: 'Non dichiaro' },
      ],
    };
  }
  const notNow: DecisionOption = { id: 'skip', label: 'Non ora' };
  if (ab === 'parcheggio' && !r.mem.once.parcheggio) {
    const targets = activeRacers(state).filter((o) => o.pos > r.pos && o.pos <= r.pos + 6);
    if (targets.length === 0) return null;
    return {
      title: 'Quel posto è mio: vuoi scambiarti con qualcuno? (una volta per gara)',
      options: [...targetList(state, 'swap', 'Scambiati con', targets), notNow],
    };
  }
  if (ab === 'invidioso' && usesLeft(r, 'invidioso') > 0) {
    const targets = topOthers(state, r).filter((o) => o.pos > r.pos && !o.tripped);
    if (targets.length === 0) return null;
    return {
      title: `L'erba del vicino: fai inciampare chi è in testa? (ancora ${usesLeft(r, 'invidioso')} su 2)`,
      options: [...targetList(state, 'trip', 'Fai inciampare', targets), notNow],
    };
  }
  if (ab === 'condominio' && !r.mem.once.condominio && r.pos > 0) {
    const targets = condominioTargets(state, r);
    if (targets.length === 0) return null;
    return {
      title: 'Assemblea straordinaria: convochi tutti entro 5 caselle? (una volta per gara)',
      options: [
        { id: 'use', label: `Convoca ${targets.length === 1 ? '1 Babbo' : `${targets.length} Babbi`}`, detail: targets.map((t) => racerLabel(state, t)).join(', ') },
        notNow,
      ],
    };
  }
  if (ab === 'rimorchio' && usesLeft(r, 'rimorchio') > 0) {
    const to = rimorchioCell(state, r);
    if (to === null) return null;
    return {
      title: `Gancio traino: ti agganci a chi ti precede? (ancora ${usesLeft(r, 'rimorchio')} su 3)`,
      options: [{ id: 'use', label: `Vai alla casella ${to}`, detail: `+${to - r.pos}, poi ti muovi normalmente` }, notNow],
    };
  }
  if (ab === 'giardiniere' && usesLeft(r, 'giardiniere') > 0) {
    const near = activeRacers(state).filter((o) => o.pos > r.pos && o.pos <= r.pos + 6);
    if (near.length === 0) return null;
    return {
      title: `Irrigazione: apri il tubo? (ancora ${usesLeft(r, 'giardiniere')} su 2)`,
      options: [{ id: 'use', label: 'Apri il tubo', detail: 'Tiri un dado: inciampa chi è davanti fino a quella distanza' }, notNow],
    };
  }
  return null;
}

export function applyPre(state: GameState, r: RaceRacer, turn: TurnState, optionId: string, ab: string | null = abilityOf(r)): Effect[] {
  if (optionId === 'skip') return [];
  if (ab === 'telecomando' && optionId.startsWith('trip:')) {
    const targetId = optionId.slice(5);
    r.mem.once.telecomando = true;
    log(state, 'ability', `${racerLabel(state, r)} preme «pausa»: ${labelById(state, targetId)} inciampa.`, {
      racerId: r.id,
      abilityId: 'telecomando',
    });
    return [{ t: 'trip', racerId: targetId, src: abilitySrc(r, 'telecomando') }];
  }
  if (ab === 'cuoco' && optionId === 'use') {
    const targets = preTargetsCuoco(state, r);
    r.mem.once.cuoco = true;
    log(state, 'ability', `${racerLabel(state, r)} grida «A tavola!»`, { racerId: r.id, abilityId: 'cuoco' });
    return targets.map((t) => ({ t: 'warp', racerId: t.id, to: r.pos, src: abilitySrc(r, 'cuoco') }) as Effect);
  }
  if (ab === 'ragioniere' && (optionId === 'pari' || optionId === 'dispari')) {
    turn.parity = optionId;
    log(state, 'info', `${racerLabel(state, r)} dichiara: ${optionId}.`, { racerId: r.id });
  }
  const say = (text: string, abilityId: string) => log(state, 'ability', `${racerLabel(state, r)} ${text}`, { racerId: r.id, abilityId });
  const spend = (abilityId: string) => {
    r.mem.uses[abilityId] = (r.mem.uses[abilityId] ?? 0) + 1;
  };
  if (ab === 'parcheggio' && optionId.startsWith('swap:')) {
    r.mem.once.parcheggio = true;
    say('ha visto un posto migliore.', ab);
    return [{ t: 'swap', a: r.id, b: optionId.slice(5), src: abilitySrc(r, ab) }];
  }
  if (ab === 'invidioso' && optionId.startsWith('trip:')) {
    spend(ab);
    say(`non sopporta di vedere ${labelById(state, optionId.slice(5))} in testa.`, ab);
    return [{ t: 'trip', racerId: optionId.slice(5), src: abilitySrc(r, ab) }];
  }
  if (ab === 'condominio' && optionId === 'use') {
    const targets = condominioTargets(state, r);
    r.mem.once.condominio = true;
    say('convoca l\'assemblea.', ab);
    const src = abilitySrc(r, ab);
    return [
      ...targets.map((t) => ({ t: 'warp', racerId: t.id, to: r.pos, src }) as Effect),
      ...targets.map((t) => ({ t: 'trip', racerId: t.id, ifAt: r.pos, src }) as Effect),
    ];
  }
  if (ab === 'rimorchio' && optionId === 'use') {
    const to = rimorchioCell(state, r);
    if (to === null) return [];
    spend(ab);
    say('lancia il gancio traino.', ab);
    return [{ t: 'warp', racerId: r.id, to, src: abilitySrc(r, ab) }];
  }
  if (ab === 'giardiniere' && optionId === 'use') {
    spend(ab);
    const reach = drawDie(state);
    say(`apre il tubo: bagna fino a ${reach} ${reach === 1 ? 'casella' : 'caselle'} davanti.`, ab);
    return priorityOrder(state)
      .filter((o) => isActive(o) && o.pos > r.pos && o.pos <= r.pos + reach)
      .map((o) => ({ t: 'trip', racerId: o.id, src: abilitySrc(r, ab) }) as Effect);
  }
  return [];
}

export function actionOptions(state: GameState, r: RaceRacer): DecisionOption[] {
  const opts: DecisionOption[] = [{ id: 'roll', label: 'Tira il dado' }];
  if (has(r, 'palestrato')) {
    opts.push({
      id: 'legs',
      label: 'Corri di 4 passi',
      detail: r.mem.legsLastTurn ? 'Secondo turno di fila: a fine movimento inciampi' : 'Senza tirare il dado',
    });
  }
  if (has(r, 'divano') && !r.mem.rested) {
    opts.push({ id: 'nap', label: 'Pisolino', detail: 'Resti fermo, il prossimo movimento vale doppio' });
  }
  if (has(r, 'fungaiolo') && !activeRacers(state).some((o) => o.id !== r.id && Math.abs(o.pos - r.pos) <= 1)) {
    opts.push({ id: 'fungo', label: 'Posto segreto: 5 passi', detail: 'Senza tirare il dado' });
  }
  for (const s of substituteRules(state, r)) {
    opts.push({ id: `custom:${s.index}`, label: `Usa «${s.def.power}»`, detail: describeRule(s.rule) });
  }
  return opts;
}

export function postOptions(state: GameState, r: RaceRacer, turn: TurnState): DecisionOption[] | null {
  const face = turn.face;
  if (face === null) return null;
  if (has(r, 'faidate') && usesLeft(r, 'faidate') > 0) {
    return [
      { id: 'flip', label: `Capovolgi il dado: ${face} → ${7 - face}`, detail: 'Una sola volta per gara' },
      { id: 'keep', label: `Tieni ${face}` },
    ];
  }
  if (has(r, 'fenomeno') && !turn.bust) {
    const last = turn.lastPush ?? face;
    if (last === 6) return null;
    const total = face + (turn.extraRoll ?? 0);
    return [
      { id: 'push', label: 'Tira ancora un dado', detail: `Serve più di ${last}, altrimenti resti fermo e inciampi` },
      { id: 'keep', label: `Fermati a ${total}` },
    ];
  }
  if (has(r, 'briscola') && usesLeft(r, 'briscola') > 0) {
    const lf = race(state).lastFace;
    if (lf && lf.racerId !== r.id && lf.face !== face) {
      return [
        { id: 'swap', label: `Usa il dado di ${labelById(state, lf.racerId)}: ${lf.face}`, detail: `Ancora ${usesLeft(r, 'briscola')} su 2 in questa gara` },
        { id: 'keep', label: `Tieni ${face}` },
      ];
    }
  }
  return null;
}

export function applyPost(state: GameState, r: RaceRacer, turn: TurnState, optionId: string): void {
  if (optionId === 'keep' || turn.face === null) return;
  if (optionId === 'flip' && has(r, 'faidate')) {
    const before = turn.face;
    turn.face = 7 - before;
    r.mem.uses.faidate = (r.mem.uses.faidate ?? 0) + 1;
    log(state, 'ability', `${racerLabel(state, r)} capovolge il dado: ${before} diventa ${turn.face}.`, {
      racerId: r.id,
      abilityId: 'faidate',
    });
  }
  if (optionId === 'push' && has(r, 'fenomeno')) {
    const last = turn.lastPush ?? turn.face;
    const v = drawDie(state);
    if (v > last) {
      turn.extraRoll = (turn.extraRoll ?? 0) + v;
      turn.lastPush = v;
      log(state, 'ability', `${racerLabel(state, r)} aggiunge un ${v}: tutti guardano!`, { racerId: r.id, abilityId: 'fenomeno' });
    } else {
      turn.bust = true;
      log(state, 'ability', `${racerLabel(state, r)} tira ${v}, che non supera ${last}: figuraccia!`, { racerId: r.id, abilityId: 'fenomeno' });
    }
  }
  if (optionId === 'swap' && has(r, 'briscola')) {
    const lf = race(state).lastFace;
    if (lf) {
      const before = turn.face;
      turn.face = lf.face;
      r.mem.uses.briscola = (r.mem.uses.briscola ?? 0) + 1;
      log(state, 'ability', `${racerLabel(state, r)} cala la briscola: il suo ${before} diventa ${lf.face}.`, {
        racerId: r.id,
        abilityId: 'briscola',
      });
    }
  }
}

// ---------- Dado ----------

export function rerollsFor(r: RaceRacer): number {
  return has(r, 'navigatore') && usesLeft(r, 'navigatore') > 0 ? 1 : 0;
}

export function faceTriggers(state: GameState, roller: RaceRacer, face: number): Effect[] {
  const out: Effect[] = [];
  for (const a of priorityOrder(state)) {
    if (!isActive(a)) continue;
    if (a.id === roller.id && has(a, 'pescatore') && face === 1) {
      out.push({ t: 'points', playerId: a.ownerId, delta: 1, racerId: a.id, src: abilitySrc(a, 'pescatore') });
    }
    if (a.id !== roller.id && has(a, 'burlone') && face === 1 && roller.pos > a.pos) {
      out.push({ t: 'move', racerId: a.id, delta: 2, src: abilitySrc(a, 'burlone'), oncePerRound: 'burlone' });
    }
    if (a.id === roller.id) {
      if ((has(a, 'deltaplano') && face === 6) || (has(a, 'fenomeno') && race(state).turn?.bust)) {
        out.push({ t: 'trip', racerId: a.id, src: abilitySrc(a, abilityOf(a) as string) });
      }
      if (has(a, 'tombola')) out.push(...tombolaPrize(state, a, face));
    } else if (has(a, 'cognato') && a.mem.lastRound.cognato !== race(state).round) {
      const v = drawDie(state);
      log(state, v === face ? 'ability' : 'info', `${racerLabel(state, a)}: «Anch'io!» Tira ${v}${v === face ? ', lo stesso numero.' : ' e resta dov\'è.'}`, {
        racerId: a.id,
        abilityId: v === face ? 'cognato' : undefined,
      });
      if (v === face) out.push({ t: 'move', racerId: a.id, delta: 2, src: abilitySrc(a, 'cognato'), oncePerRound: 'cognato' });
    }
    out.push(...customFace(state, a, roller, face));
  }
  return out;
}

function tombolaPrize(state: GameState, r: RaceRacer, face: number): Effect[] {
  const src = abilitySrc(r, 'tombola');
  switch (face) {
    case 2:
      return [{ t: 'points', playerId: r.ownerId, delta: 1, racerId: r.id, src }];
    case 3:
      return topOthers(state, r).map((o) => ({ t: 'trip', racerId: o.id, src }) as Effect);
    case 4:
      return [{ t: 'extra', racerId: r.id, src }];
    case 5:
      return topOthers(state, r).map((o) => ({ t: 'move', racerId: o.id, delta: -2, src }) as Effect);
    case 6:
      return [{ t: 'trip', racerId: r.id, src }];
    default:
      return [];
  }
}

export interface MainMove {
  base: number;
  /** `inBase`: il modificatore è già compreso nella base (dado minimo) o la moltiplica. */
  mods: { abilityId: string; racerId: string; delta: number; text: string; inBase?: boolean }[];
  doubled: boolean;
  distance: number;
  /** Il movimento va all'indietro: chi l'ha causato. */
  reverse?: Src;
  /** Effetti da risolvere dopo il movimento (poteri personalizzati). */
  after: Effect[];
}

export function computeMainMove(state: GameState, r: RaceRacer, turn: TurnState): MainMove {
  const rc = race(state);
  const track = getTrack(rc.trackId);
  const mods: MainMove['mods'] = [];
  const custom = customMoveMods(state, r, turn);
  if (custom.extraDie && !turn.substitute) {
    const v = drawDie(state);
    turn.extraRoll = (turn.extraRoll ?? 0) + v;
    mods.push({ abilityId: custom.extraDie.abilityId, racerId: r.id, delta: v, text: `secondo dado: ${v}`, inBase: true });
  }
  let base: number;
  if (turn.substitute === 'legs') {
    base = 4;
  } else if (turn.substitute === 'fungo') {
    base = 5;
  } else if (turn.substitute === 'custom') {
    base = turn.subSteps ?? 0;
  } else {
    const face = turn.face ?? 0;
    base = face;
    if (has(r, 'pantofola')) {
      const nb = Math.max(3, face);
      if (nb !== face) mods.push({ abilityId: 'pantofola', racerId: r.id, delta: nb - face, text: `il ${face} vale ${nb}`, inBase: true });
      base = nb;
    }
    if (custom.minDie && base < custom.minDie.value) {
      const nb = custom.minDie.value;
      mods.push({ abilityId: custom.minDie.abilityId, racerId: r.id, delta: nb - base, text: `il ${base} vale ${nb}`, inBase: true });
      base = nb;
    }
    if (custom.maxDie && base > custom.maxDie.value) {
      const nb = custom.maxDie.value;
      mods.push({ abilityId: custom.maxDie.abilityId, racerId: custom.maxDie.racerId, delta: nb - base, text: `il ${base} vale ${nb}`, inBase: true });
      base = nb;
    }
    const joker = r.pos > 0 && base > 3 ? priorityOrder(state).find((a) => a.id !== r.id && has(a, 'barzelletta') && Math.abs(a.pos - r.pos) <= 1) : undefined;
    if (joker) {
      mods.push({ abilityId: 'barzelletta', racerId: joker.id, delta: 3 - base, text: `il ${base} vale 3, ${racerLabel(state, r)} ride troppo`, inBase: true });
      base = 3;
    }
    if (has(r, 'retromarcia') && alone(state, r, 'last')) {
      mods.push({ abilityId: 'retromarcia', racerId: r.id, delta: base * 2, text: 'è ultimo da solo, dado triplo', inBase: true });
      base *= 3;
    }
    if (turn.dieDoubled) base *= 2;
    if (turn.extraRoll !== null) base += turn.extraRoll;
  }
  const others = activeRacers(state).filter((o) => o.id !== r.id);
  if (has(r, 'natale') && others.every((o) => o.pos >= r.pos)) {
    mods.push({ abilityId: 'natale', racerId: r.id, delta: 2, text: 'è ultimo, +2' });
  }
  for (const a of priorityOrder(state)) {
    if (a.id !== r.id && has(a, 'brontolone') && a.pos === r.pos && r.pos > 0) {
      mods.push({ abilityId: 'brontolone', racerId: a.id, delta: -2, text: `−2 da ${racerLabel(state, a)}` });
    }
  }
  if (has(r, 'maratoneta') && r.pos >= track.secondCornerIndex) {
    mods.push({ abilityId: 'maratoneta', racerId: r.id, delta: 2, text: '+2' });
  }
  if (has(r, 'ciclista') && r.pos > 0 && others.some((o) => o.pos === r.pos)) {
    mods.push({ abilityId: 'ciclista', racerId: r.id, delta: 2, text: '+2' });
  }
  if (has(r, 'ragioniere') && turn.parity && turn.face !== null) {
    const isEven = turn.face % 2 === 0;
    const right = (turn.parity === 'pari') === isEven;
    mods.push({ abilityId: 'ragioniere', racerId: r.id, delta: right ? 2 : -1, text: right ? 'indovinato, +2' : 'sbagliato, −1' });
  }
  const own = (abilityId: string, delta: number) => {
    if (delta !== 0) mods.push({ abilityId, racerId: r.id, delta, text: delta > 0 ? `+${delta}` : `−${-delta}` });
  };
  if (has(r, 'deltaplano')) own('deltaplano', 3);
  if (has(r, 'passeggiata')) own('passeggiata', -1);
  if (has(r, 'rimonta')) own('rimonta', Math.min(2, Math.floor(others.filter((o) => o.pos > r.pos).length / 2)));
  if (has(r, 'trofeo')) own('trofeo', Math.min(2, Math.floor(playerTotal(state, r.ownerId) / 3)));
  if (turn.sliding) own('pattinatore', 1);
  own('motorino', 2 * (r.mem.scooters ?? 0));
  for (const a of priorityOrder(state)) {
    if (a.id !== r.id && has(a, 'allenatore') && championOf(state, a)?.id === r.id) {
      mods.push({ abilityId: 'allenatore', racerId: a.id, delta: 1, text: `+1 a ${racerLabel(state, r)}` });
    }
  }
  mods.push(...custom.steps);
  const additive = mods.filter((m) => !m.inBase).reduce((s, m) => s + m.delta, 0);
  let total = base + additive;
  if (custom.double) {
    mods.push({ abilityId: custom.double.abilityId, racerId: r.id, delta: 0, text: 'passi raddoppiati', inBase: true });
    total *= 2;
  }
  if (custom.triple) {
    mods.push({ abilityId: custom.triple.abilityId, racerId: r.id, delta: 0, text: 'passi triplicati', inBase: true });
    total *= 3;
  }
  if (custom.cancel) {
    // Movimento annullato da un altro Babbo: il riposo del Divano resta da usare.
    mods.push({ abilityId: custom.cancel.abilityId, racerId: custom.cancel.racerId, delta: 0, text: custom.cancel.text, inBase: true });
    return { base, mods, doubled: false, distance: 0, after: custom.after };
  }
  if ((has(r, 'deltaplano') && !turn.substitute && turn.face === 6) || turn.bust) {
    mods.push({ abilityId: abilityOf(r) as string, racerId: r.id, delta: 0, text: 'niente passi', inBase: true });
    return { base, mods, doubled: false, distance: 0, after: custom.after };
  }
  // Due inversioni di marcia si annullano; più Vigili valgono come uno.
  const ownReverse = has(r, 'retromarcia') && alone(state, r, 'first');
  const officer = !turn.substitute && turn.face === 3 ? priorityOrder(state).find((a) => a.id !== r.id && has(a, 'vigile')) : undefined;
  if (ownReverse) mods.push({ abilityId: 'retromarcia', racerId: r.id, delta: 0, text: 'è in testa da solo, va in retromarcia', inBase: true });
  if (officer) mods.push({ abilityId: 'vigile', racerId: officer.id, delta: 0, text: `ha tirato 3, ${racerLabel(state, r)} inverte la marcia`, inBase: true });
  for (const c of [custom.reverseOwn, custom.reverseBy]) {
    if (c) mods.push({ abilityId: c.abilityId as string, racerId: c.racerId as string, delta: 0, text: `${racerLabel(state, r)} va all'indietro`, inBase: true });
  }
  const mine = ownReverse ? abilitySrc(r, 'retromarcia') : custom.reverseOwn;
  const imposed = officer ? abilitySrc(officer, 'vigile') : custom.reverseBy;
  const reverse = mine && imposed ? undefined : (mine ?? imposed ?? undefined);
  const doubled = r.mem.rested;
  if (doubled) total = total * 2 + 1;
  if (custom.leap && total > 0) {
    const far = leapDistance(others.map((o) => o.pos), r.pos, total, reverse ? -1 : 1, track.finishIndex);
    if (far !== total) mods.push({ abilityId: custom.leap.abilityId as string, racerId: r.id, delta: 0, text: `salta ${far - total === 1 ? '1 casella occupata' : `${far - total} caselle occupate`}`, inBase: true });
    total = far;
  }
  return { base, mods, doubled, distance: Math.max(0, total), reverse, after: custom.after };
}

/** Distanza coperta se le caselle occupate dagli altri non consumano passi. */
function leapDistance(busy: number[], from: number, steps: number, dir: 1 | -1, finish: number): number {
  let at = from;
  let left = steps;
  while (left > 0) {
    at += dir;
    if (at <= 0 || at >= finish || !busy.includes(at)) left -= 1;
  }
  return Math.abs(at - from);
}

/** È da solo all'ultimo (o al primo) posto? */
function alone(state: GameState, r: RaceRacer, where: 'last' | 'first'): boolean {
  const others = activeRacers(state).filter((o) => o.id !== r.id);
  return others.length > 0 && others.every((o) => (where === 'last' ? o.pos > r.pos : o.pos < r.pos));
}

// ---------- Movimento ----------

export function arrivalTriggers(state: GameState, r: RaceRacer, src: Src): Effect[] {
  const rc = race(state);
  const track = getTrack(rc.trackId);
  const at = r.pos;
  const out: Effect[] = [];
  if (at <= 0 || at >= track.finishIndex) return out;
  // 1. Effetti della pista
  const cell = cellAt(track, at);
  if (cell.kind === 'arrow' && cell.value) {
    out.push({
      t: 'move',
      racerId: r.id,
      delta: cell.value,
      ifAt: at,
      src: { kind: 'cell', text: cell.value > 0 ? `scorciatoia +${cell.value}` : `fila alla cassa ${cell.value}` },
    });
  } else if (cell.kind === 'trip') {
    out.push({ t: 'trip', racerId: r.id, ifAt: at, src: { kind: 'cell', text: 'pozzanghera' } });
  } else if (cell.kind === 'star') {
    out.push({
      t: 'points',
      playerId: r.ownerId,
      delta: 1,
      racerId: r.id,
      ifRacerAt: { racerId: r.id, pos: at },
      src: { kind: 'cell', text: 'bancarella dei premi' },
    });
  }
  // 2. Poteri: prima l'attivo, poi gli altri in ordine di turno
  const actives = activeRacers(state);
  for (const a of priorityOrder(state)) {
    if (!isActive(a)) continue;
    if (a.id !== r.id && a.pos === at) {
      if (has(a, 'barbecue') && usesLeft(a, 'barbecue') > 0) {
        out.push({
          t: 'points',
          playerId: a.ownerId,
          delta: 1,
          racerId: a.id,
          ifRacerAt: { racerId: r.id, pos: at },
          src: abilitySrc(a, 'barbecue'),
        });
      }
      if (has(a, 'tassista') && src.abilityId !== 'tassista' && onceInChain(state, `tassista#${a.id}#${r.id}`)) {
        out.push({ t: 'move', racerId: r.id, delta: 2, ifAt: at, src: abilitySrc(a, 'tassista') });
        out.push({ t: 'move', racerId: a.id, delta: 2, ifAt: at, src: abilitySrc(a, 'tassista') });
      }
      if (has(a, 'karaoke')) {
        out.push({ t: 'move', racerId: r.id, delta: -1, ifAt: at, src: abilitySrc(a, 'karaoke') });
      }
      if (has(a, 'affittacamere') && a.ownerId !== r.ownerId && onceInChain(state, `affittacamere#${a.id}#${r.id}`)) {
        out.push({ t: 'toll', guest: r.id, host: a.id, at, src: abilitySrc(a, 'affittacamere') });
      }
      if (a.mem.scooters) out.push({ t: 'scooter', from: a.id, to: r.id, at });
    }
    out.push(...customArrival(state, a, r, at, src));
    if (a.id === r.id && has(a, 'fotografo') && usesLeft(r, 'fotografo') > 0) {
      const company = actives.filter((o) => o.id !== r.id && o.pos === at).length;
      if (company >= 2) {
        out.push({
          t: 'points',
          playerId: r.ownerId,
          delta: 1,
          racerId: r.id,
          ifRacerAt: { racerId: r.id, pos: at },
          src: abilitySrc(r, 'fotografo'),
        });
      }
    }
  }
  return out;
}

export function passTriggers(state: GameState, mover: RaceRacer, passed: RaceRacer[], src: Src): Effect[] {
  const out: Effect[] = [];
  const order = priorityOrder(state).map((x) => x.id);
  const sorted = passed.slice().sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
  for (const o of sorted) {
    // Una volta per catena: con un Karaoke e una scorciatoia il giro si ripeterebbe all'infinito.
    if (has(o, 'automobilista') && onceInChain(state, `automobilista#${o.id}#${mover.id}`)) {
      out.push({ t: 'move', racerId: mover.id, delta: -1, src: abilitySrc(o, 'automobilista') });
    }
    if (has(o, 'tifoso')) {
      out.push({ t: 'move', racerId: o.id, delta: 1, src: abilitySrc(o, 'tifoso'), oncePerRound: 'tifoso' });
    }
    if (has(o, 'pattinatore')) out.push({ t: 'trip', racerId: o.id, src: abilitySrc(o, 'pattinatore') });
    out.push(...customPass(state, mover, o, src));
  }
  if (passed.length > 0 && src.kind === 'main' && has(mover, 'selfie') && usesLeft(mover, 'selfie') > 0) {
    out.push({ t: 'points', playerId: mover.ownerId, delta: 1, racerId: mover.id, src: abilitySrc(mover, 'selfie') });
  }
  if (passed.length > 0 && src.kind === 'main') out.push(...customMainPass(state, mover));
  return out;
}

/** Reazioni a chi taglia il traguardo (solo poteri personalizzati). */
export function finishTriggers(state: GameState, finisher: RaceRacer): Effect[] {
  const out: Effect[] = [];
  for (const a of priorityOrder(state)) {
    if (isActive(a)) out.push(...customFinish(state, a, finisher));
  }
  return out;
}
