// Registry dei poteri. Gli handler leggono lo stato e restituiscono effetti o opzioni;
// le mutazioni avvengono solo nel risolutore (race.ts), tranne i contatori "una volta per gara".
import { getBabbo } from './babbi';
import {
  customArrival,
  customFace,
  customFinish,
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
  | { t: 'steal'; from: string; to: string; amount: number; racerId: string; src: Src };

function abilitySrc(r: RaceRacer, abilityId: string): Src {
  const b = getBabbo(abilityId);
  return { kind: 'ability', racerId: r.id, abilityId, text: b.power };
}

/** Poteri con un numero massimo di utilizzi (o di punti) per gara. */
export const USE_LIMITS: Record<string, number> = { navigatore: 3, faidate: 1, briscola: 2, barbecue: 2, fotografo: 2 };

export function usesLeft(r: RaceRacer, abilityId: string): number {
  return (USE_LIMITS[abilityId] ?? Infinity) - (r.mem.uses[abilityId] ?? 0);
}

/** Elenco dei poteri implementati (tutti hanno test in abilities.test.ts). */
export const IMPLEMENTED_ABILITIES = [
  'navigatore', 'pantofola', 'barbecue', 'telecomando', 'faidate', 'natale', 'tassista',
  'brontolone', 'palestrato', 'cuoco', 'divano', 'pescatore', 'golfista', 'fotografo',
  'automobilista', 'maratoneta', 'ragioniere', 'burlone', 'briscola', 'ciclista', 'valigione',
  'zen', 'capostazione', 'copione', 'smartphone', 'tifoso', 'cane', 'karaoke',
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

export function preOptions(state: GameState, r: RaceRacer): { title: string; options: DecisionOption[] } | null {
  const ab = abilityOf(r);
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
  return null;
}

export function applyPre(state: GameState, r: RaceRacer, turn: TurnState, optionId: string): Effect[] {
  const ab = abilityOf(r);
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
    out.push(...customFace(state, a, roller, face));
  }
  return out;
}

export interface MainMove {
  base: number;
  /** `inBase`: il modificatore è già compreso nella base (dado minimo) o la moltiplica. */
  mods: { abilityId: string; racerId: string; delta: number; text: string; inBase?: boolean }[];
  doubled: boolean;
  distance: number;
}

export function computeMainMove(state: GameState, r: RaceRacer, turn: TurnState): MainMove {
  const rc = race(state);
  const track = getTrack(rc.trackId);
  const mods: MainMove['mods'] = [];
  const custom = customMoveMods(state, r, turn);
  if (custom.extraDie && turn.substitute !== 'legs') {
    const v = drawDie(state);
    turn.extraRoll = (turn.extraRoll ?? 0) + v;
    mods.push({ abilityId: custom.extraDie.abilityId, racerId: r.id, delta: v, text: `secondo dado: ${v}`, inBase: true });
  }
  let base: number;
  if (turn.substitute === 'legs') {
    base = 4;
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
  mods.push(...custom.steps);
  const additive = mods.filter((m) => !m.inBase).reduce((s, m) => s + m.delta, 0);
  let total = base + additive;
  if (custom.double) {
    mods.push({ abilityId: custom.double.abilityId, racerId: r.id, delta: 0, text: 'passi raddoppiati', inBase: true });
    total *= 2;
  }
  if (custom.cancel) {
    // Movimento annullato da un altro Babbo: il riposo del Divano resta da usare.
    mods.push({ abilityId: custom.cancel.abilityId, racerId: custom.cancel.racerId, delta: 0, text: custom.cancel.text, inBase: true });
    return { base, mods, doubled: false, distance: 0 };
  }
  const doubled = r.mem.rested;
  if (doubled) total = total * 2 + 1;
  return { base, mods, doubled, distance: Math.max(0, total) };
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
    const ab = abilityOf(a);
    if (a.id !== r.id && a.pos === at) {
      if (ab === 'barbecue' && usesLeft(a, 'barbecue') > 0) {
        out.push({
          t: 'points',
          playerId: a.ownerId,
          delta: 1,
          racerId: a.id,
          ifRacerAt: { racerId: r.id, pos: at },
          src: abilitySrc(a, 'barbecue'),
        });
      } else if (ab === 'tassista' && src.abilityId !== 'tassista' && onceInChain(state, `tassista#${a.id}#${r.id}`)) {
        out.push({ t: 'move', racerId: r.id, delta: 2, ifAt: at, src: abilitySrc(a, 'tassista') });
        out.push({ t: 'move', racerId: a.id, delta: 2, ifAt: at, src: abilitySrc(a, 'tassista') });
      } else if (ab === 'karaoke') {
        out.push({ t: 'move', racerId: r.id, delta: -1, ifAt: at, src: abilitySrc(a, 'karaoke') });
      }
    }
    out.push(...customArrival(state, a, r, at, src));
    if (a.id === r.id && ab === 'fotografo' && usesLeft(r, 'fotografo') > 0) {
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
    if (has(o, 'automobilista')) {
      out.push({ t: 'move', racerId: mover.id, delta: -1, src: abilitySrc(o, 'automobilista') });
    }
    if (has(o, 'tifoso')) {
      out.push({ t: 'move', racerId: o.id, delta: 1, src: abilitySrc(o, 'tifoso'), oncePerRound: 'tifoso' });
    }
    out.push(...customPass(state, mover, o, src));
  }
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
