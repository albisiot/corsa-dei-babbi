// Poteri personalizzati: regole a blocchi "quando / se / chi / cosa" create nell'editor
// e interpretate dal motore. Qui stanno il vocabolario dei blocchi, la validazione,
// la descrizione automatica in italiano e gli agganci usati da abilities.ts e race.ts.
import type { Effect, Src } from './abilities';
import { BABBI, customDefOf, getBabbo, hasBabbo, isBuiltInBabbo, setGameBabbi } from './babbi';
import { activeRacers, drawDie, isActive, log, playerTotal, priorityOrder, race, racerLabel } from './core';
import { shuffle } from './rng';
import { cellAt, getTrack } from './tracks';
import type {
  BabboLook,
  Category,
  CustomBabboDef,
  CustomCondition,
  CustomEffect,
  CustomLink,
  CustomRule,
  CustomScale,
  CustomStake,
  CustomTarget,
  CustomTrigger,
  GameState,
  RaceRacer,
  TurnState,
} from './types';

// ---------- Vocabolario ----------

export type TriggerKind =
  | 'aura' | 'passive' | 'stand' | 'setup' | 'reaction' | 'ownTurn' | 'substitute' | 'dice' | 'modifier' | 'prevent' | 'roll' | 'force' | 'final';

export interface TriggerInfo {
  id: CustomTrigger;
  label: string;
  kind: TriggerKind;
  /** C'è un altro Babbo coinvolto ("quel Babbo"). */
  other: boolean;
  /** Come si chiama l'altro Babbo nelle descrizioni. */
  otherName?: string;
  /** C'è un dado di riferimento per le condizioni sul dado. */
  face: boolean;
}

export const TRIGGERS: TriggerInfo[] = [
  { id: 'raceStart', label: "All'inizio della gara", kind: 'setup', other: false, face: false },
  { id: 'turnStart', label: "All'inizio del suo turno", kind: 'reaction', other: false, face: false },
  { id: 'beforeMove', label: 'Nel suo turno, prima di muoversi', kind: 'ownTurn', other: false, face: false },
  { id: 'insteadOfRoll', label: 'Al posto del tiro', kind: 'substitute', other: false, face: false },
  { id: 'afterRoll', label: 'Dopo il suo tiro', kind: 'dice', other: false, face: true },
  { id: 'ownMove', label: 'Quando si muove col dado', kind: 'modifier', other: false, face: true },
  { id: 'othersMove', label: 'Quando un altro Babbo si muove col dado', kind: 'modifier', other: true, face: true },
  { id: 'ownFace', label: 'Quando tira il dado', kind: 'reaction', other: false, face: true },
  { id: 'otherFace', label: 'Quando un altro Babbo tira il dado', kind: 'reaction', other: true, face: true },
  { id: 'stops', label: 'Quando si ferma su una casella', kind: 'reaction', other: false, face: false },
  { id: 'otherStopsHere', label: 'Quando un altro Babbo si ferma sulla sua casella', kind: 'reaction', other: true, face: false },
  { id: 'passes', label: 'Quando sorpassa un altro Babbo', kind: 'reaction', other: true, otherName: 'il Babbo sorpassato', face: false },
  { id: 'passed', label: 'Quando un altro Babbo lo sorpassa', kind: 'reaction', other: true, otherName: 'chi lo sorpassa', face: false },
  { id: 'otherFinishes', label: 'Quando un altro Babbo taglia il traguardo', kind: 'reaction', other: true, face: false },
  { id: 'turnEnd', label: 'Alla fine del suo turno', kind: 'ownTurn', other: false, face: false },
  { id: 'wouldTrip', label: 'Quando dovrebbe inciampare', kind: 'prevent', other: true, otherName: 'chi lo fa inciampare', face: false },
  {
    id: 'wouldGoBack',
    label: 'Quando altri o una casella lo farebbero arretrare',
    kind: 'prevent',
    other: true,
    otherName: 'chi lo fa arretrare',
    face: false,
  },
  { id: 'rolling', label: 'Quando sta per tirare il dado', kind: 'roll', other: false, face: false },
  { id: 'otherRolled', label: 'Appena un altro Babbo ha tirato il dado', kind: 'force', other: true, face: true },
  { id: 'otherStops', label: 'Quando un altro Babbo si ferma su una casella qualsiasi', kind: 'reaction', other: true, face: false },
  { id: 'otherOvershoots', label: 'Quando un altro Babbo supererebbe il traguardo', kind: 'prevent', other: true, face: false },
  { id: 'raceEnd', label: 'A fine gara', kind: 'final', other: false, face: false },
  { id: 'otherTurnEnd', label: 'Quando un altro Babbo finisce il suo turno', kind: 'reaction', other: true, face: false },
  { id: 'otherWouldFinish', label: 'Quando un altro Babbo sta per tagliare il traguardo', kind: 'prevent', other: true, face: false },
  { id: 'otherLeaves', label: 'Quando un altro Babbo parte dalla sua stessa casella', kind: 'reaction', other: true, face: false },
  { id: 'otherPower', label: 'Quando scatta il potere di un altro Babbo', kind: 'reaction', other: true, face: false },
  { id: 'mainPasses', label: 'Quando il movimento del suo turno sorpassa almeno un Babbo', kind: 'reaction', other: false, face: false },
  { id: 'trippedTurn', label: 'Quando inizia il turno da inciampato', kind: 'stand', other: false, face: false },
  { id: 'aura', label: 'Sempre, su ogni altro Babbo', kind: 'aura', other: true, face: false },
  { id: 'always', label: 'Sempre, finché è in gara', kind: 'passive', other: false, face: false },
];

const TRIGGER_BY_ID = new Map(TRIGGERS.map((t) => [t.id, t]));

export function triggerInfo(id: CustomTrigger): TriggerInfo {
  const t = TRIGGER_BY_ID.get(id);
  if (!t) throw new Error(`Momento sconosciuto: ${id}`);
  return t;
}

export interface NumberSpec {
  min: number;
  max: number;
  def: number;
  /** Lo zero non è ammesso. */
  noZero?: boolean;
}

export interface ConditionInfo {
  id: CustomCondition;
  label: string;
  needs?: 'face' | 'other' | 'final';
  /** Ha senso solo in questo momento. */
  only?: CustomTrigger;
  value?: NumberSpec;
}

export const CONDITIONS: ConditionInfo[] = [
  { id: 'always', label: 'sempre' },
  { id: 'isLast', label: 'se è ultimo' },
  { id: 'isLeader', label: 'se è in testa' },
  { id: 'someoneAhead', label: 'se qualcuno è davanti a lui' },
  { id: 'firstHalf', label: 'se non ha ancora raggiunto metà pista' },
  { id: 'secondHalf', label: 'se ha raggiunto metà pista' },
  { id: 'sharesCell', label: 'se è su una casella con altri Babbi' },
  { id: 'alone', label: 'se è da solo sulla sua casella' },
  { id: 'groupAtLeast', label: 'se sulla sua casella ci sono almeno N altri Babbi', value: { min: 1, max: 6, def: 2 } },
  { id: 'faceIs', label: 'se il dado fa N', needs: 'face', value: { min: 1, max: 6, def: 6 } },
  { id: 'faceAtMost', label: 'se il dado fa N o meno', needs: 'face', value: { min: 1, max: 6, def: 2 } },
  { id: 'faceAtLeast', label: 'se il dado fa N o più', needs: 'face', value: { min: 1, max: 6, def: 5 } },
  { id: 'otherAhead', label: 'se quel Babbo è davanti a lui', needs: 'other' },
  { id: 'otherBehind', label: 'se quel Babbo è dietro di lui', needs: 'other' },
  { id: 'otherSameCell', label: 'se quel Babbo è sulla sua casella', needs: 'other' },
  { id: 'cellSpecial', label: 'se è su una casella speciale' },
  { id: 'cellPlain', label: 'se è su una casella normale' },
  { id: 'cellStar', label: 'se è su una bancarella dei premi' },
  { id: 'cellTrip', label: 'se è su una pozzanghera' },
  { id: 'cellForward', label: 'se è su una scorciatoia' },
  { id: 'cellBack', label: 'se è su una fila alla cassa' },
  { id: 'notLast', label: 'se non è ultimo' },
  { id: 'notLeader', label: 'se non è in testa' },
  { id: 'lastAlone', label: 'se è ultimo da solo' },
  { id: 'leadAlone', label: 'se è in testa da solo' },
  { id: 'leadBy', label: 'se ha almeno N caselle di vantaggio su tutti', value: { min: 1, max: 15, def: 4 } },
  { id: 'othersFarAhead', label: 'se tutti gli altri sono almeno N caselle più avanti', value: { min: 1, max: 15, def: 5 } },
  { id: 'someoneWithin', label: 'se c’è un altro Babbo entro N caselle, davanti o dietro', value: { min: 1, max: 10, def: 1 } },
  { id: 'nobodyWithin', label: 'se non c’è nessun altro entro N caselle, davanti o dietro', value: { min: 1, max: 10, def: 1 } },
  { id: 'someoneExactly', label: 'se c’è un Babbo esattamente N caselle davanti a lui', value: { min: 1, max: 10, def: 1 } },
  { id: 'groupExactly', label: 'se sulla sua casella ci sono esattamente N altri Babbi', value: { min: 1, max: 6, def: 1 } },
  { id: 'notPastHalf', label: 'se non ha superato metà pista' },
  { id: 'pointsAtLeast', label: 'se il suo giocatore ha almeno N punti', value: { min: 1, max: 20, def: 3 } },
  { id: 'pointsAtMost', label: 'se il suo giocatore ha al massimo N punti', value: { min: 0, max: 20, def: 2 } },
  { id: 'otherWithin', label: 'se quel Babbo è entro N caselle da lui', needs: 'other', value: { min: 1, max: 10, def: 1 } },
  { id: 'otherPointsAtLeast', label: 'se il giocatore di quel Babbo ha almeno N punti', needs: 'other', value: { min: 1, max: 20, def: 1 } },
  { id: 'otherCellExactly', label: 'se dove si trova quel Babbo ci sono esattamente N Babbi in tutto', needs: 'other', value: { min: 1, max: 7, def: 2 } },
  { id: 'onPodium', label: 'se ha preso un posto a premio', needs: 'final' },
  { id: 'offPodium', label: 'se non ha preso un posto a premio', needs: 'final' },
  { id: 'placeIs', label: 'se è arrivato al posto N', needs: 'final', value: { min: 1, max: 6, def: 2 } },
  { id: 'otherMovedAtMost', label: 'se quel Babbo è finito a N caselle o meno da dove era partito', needs: 'other', only: 'otherTurnEnd', value: { min: 0, max: 6, def: 1 } },
  { id: 'noWinnerYet', label: 'se nessuno ha ancora vinto la gara' },
  { id: 'ruleFired', label: 'se la sua regola N è già scattata in questa gara', value: { min: 1, max: 10, def: 1 } },
  { id: 'wasTripped', label: 'se in questo turno era inciampato' },
  { id: 'bondWithin', label: 'se il compagno scelto al via è entro N caselle', value: { min: 1, max: 10, def: 5 } },
  { id: 'otherIsNext', label: 'se quel Babbo è il prossimo dopo di lui nell’ordine dei turni', needs: 'other' },
  { id: 'otherWon', label: 'se quel Babbo è arrivato primo', needs: 'other', only: 'otherFinishes' },
  { id: 'turnFaceIs', label: 'se in questo turno il suo dado ha fatto N', value: { min: 1, max: 6, def: 6 } },
];

const CONDITION_BY_ID = new Map(CONDITIONS.map((c) => [c.id, c]));

export interface TargetInfo {
  id: CustomTarget;
  label: string;
  /** Come compare nelle descrizioni, se diverso dall'etichetta. */
  text?: string;
  single: boolean;
  plural: boolean;
  range?: NumberSpec;
}

export const TARGETS: TargetInfo[] = [
  { id: 'self', label: 'lui stesso', single: true, plural: false },
  { id: 'trigger', label: 'quel Babbo', single: true, plural: false },
  { id: 'chosen', label: 'un Babbo a sua scelta', single: true, plural: false },
  { id: 'allOthers', label: 'tutti gli altri Babbi', single: false, plural: true },
  { id: 'sameCell', label: 'gli altri Babbi sulla sua casella', single: false, plural: true },
  { id: 'aheadWithin', label: 'chi è davanti a lui entro N caselle', single: false, plural: false, range: { min: 1, max: 10, def: 3 } },
  { id: 'behindWithin', label: 'chi è dietro di lui entro N caselle', single: false, plural: false, range: { min: 1, max: 10, def: 3 } },
  { id: 'leader', label: 'il Babbo più avanti', single: true, plural: false },
  { id: 'last', label: 'il Babbo più indietro', single: true, plural: false },
  { id: 'nearestAhead', label: 'il Babbo più vicino davanti a lui', single: true, plural: false },
  { id: 'nearestBehind', label: 'il Babbo più vicino dietro di lui', single: true, plural: false },
  { id: 'allLast', label: 'tutti i Babbi più indietro (a pari merito, anche lui)', text: 'tutti i Babbi più indietro', single: false, plural: true },
  { id: 'allLeaders', label: 'tutti i Babbi più avanti (a pari merito, anche lui)', text: 'tutti i Babbi più avanti', single: false, plural: true },
  { id: 'chosenHere', label: 'uno a sua scelta sulla sua casella', single: true, plural: false },
  { id: 'drawnOne', label: 'un Babbo fuori gara pescato a caso', single: true, plural: false },
  { id: 'drawnThree', label: 'uno a sua scelta fra tre Babbi pescati fuori gara', single: true, plural: false },
  { id: 'lastWinner', label: 'chi ha vinto la gara precedente', single: true, plural: false },
  { id: 'chosenNear', label: 'uno a sua scelta entro N caselle', single: true, plural: false, range: { min: 1, max: 10, def: 1 } },
  { id: 'pairCell', label: 'uno a sua scelta in un’altra casella con esattamente due Babbi', single: true, plural: false },
  { id: 'bonded', label: 'il compagno scelto al via', single: true, plural: false },
  { id: 'aheadRoll', label: 'chi è davanti a lui fino al risultato di un dado', single: false, plural: false },
  { id: 'same', label: 'gli stessi Babbi del primo effetto', single: false, plural: true },
];

/** Bersagli della copia che non sono Babbi in pista. */
const OFF_TRACK: CustomTarget[] = ['drawnOne', 'drawnThree', 'lastWinner'];

/** Il bersaglio lo sceglie chi gioca. */
export function isChoice(who: CustomTarget): boolean {
  return who === 'chosen' || who === 'chosenHere' || who === 'chosenNear' || who === 'pairCell';
}

const TARGET_BY_ID = new Map(TARGETS.map((t) => [t.id, t]));

export interface EffectInfo {
  id: CustomEffect;
  label: string;
  amount?: NumberSpec;
}

export const EFFECTS: EffectInfo[] = [
  { id: 'move', label: 'avanza o arretra', amount: { min: -6, max: 6, def: 1, noZero: true } },
  { id: 'trip', label: 'inciampa (salta il prossimo movimento)' },
  { id: 'points', label: 'punti per il suo giocatore', amount: { min: -5, max: 5, def: 1, noZero: true } },
  { id: 'warpToMe', label: 'viene teletrasportato sulla sua casella' },
  { id: 'warpToTarget', label: 'lui si teletrasporta dove si trova il bersaglio' },
  { id: 'warpToStart', label: 'torna alla partenza' },
  { id: 'swap', label: 'scambia posizione con il bersaglio' },
  { id: 'extraTurn', label: 'gioca un turno extra' },
  { id: 'losePoints', label: 'il giocatore del bersaglio perde punti', amount: { min: 1, max: 3, def: 1 } },
  { id: 'steal', label: 'ruba punti al giocatore del bersaglio', amount: { min: 1, max: 3, def: 1 } },
  { id: 'steps', label: 'passi in più o in meno', amount: { min: -6, max: 6, def: 1, noZero: true } },
  { id: 'minDie', label: 'il dado vale almeno N', amount: { min: 2, max: 6, def: 3 } },
  { id: 'double', label: 'passi raddoppiati' },
  { id: 'extraDie', label: 'tira un altro dado e somma i passi' },
  { id: 'cancelMove', label: 'non si muove (movimento annullato)' },
  { id: 'doubleDie', label: 'può raddoppiare il dado' },
  { id: 'reroll', label: 'può ritirare il dado' },
  { id: 'flip', label: 'può capovolgere il dado (7 meno il tiro)' },
  { id: 'setFace', label: 'può trasformare il dado in N', amount: { min: 1, max: 6, def: 6 } },
  { id: 'triple', label: 'passi triplicati' },
  { id: 'maxDie', label: 'il dado vale al massimo N', amount: { min: 1, max: 5, def: 3 } },
  { id: 'reverse', label: "si muove all'indietro" },
  { id: 'rollBest', label: 'tira N dadi e tiene il più alto', amount: { min: 2, max: 4, def: 2 } },
  { id: 'rollWorst', label: 'tira N dadi e tiene il più basso', amount: { min: 2, max: 4, def: 2 } },
  { id: 'rollSum', label: 'tira N dadi e li somma', amount: { min: 2, max: 3, def: 2 } },
  { id: 'forceReroll', label: 'quel Babbo deve ritirare il dado' },
  { id: 'walk', label: 'fa il suo movimento di N passi senza tirare', amount: { min: 1, max: 8, def: 5 } },
  { id: 'endRace', label: 'la gara finisce subito' },
  { id: 'none', label: "nient'altro" },
  { id: 'eliminate', label: 'viene eliminato dalla gara' },
  { id: 'copy', label: 'copia il potere del bersaglio' },
  { id: 'duel', label: 'duello: sfida il bersaglio ai dadi' },
  { id: 'guessFace', label: 'pronostica il numero che tirerà' },
  { id: 'guessParity', label: 'pronostica se tirerà pari o dispari' },
  { id: 'predictWinner', label: 'pronostica chi vincerà la gara' },
  { id: 'takePlace', label: 'prende subito il primo posto a premio libero' },
  { id: 'offerReroll', label: 'quel Babbo può ritirare il dado, se vuole' },
  { id: 'match', label: 'tira un dado e spera nello stesso numero' },
  { id: 'moveFace', label: 'avanza di quanto segna quel dado' },
  { id: 'bluff', label: 'sceglie in segreto quanti passi fare: un avversario prova a indovinare' },
  { id: 'leap', label: 'le caselle occupate non consumano passi' },
  { id: 'moveCloser', label: 'si avvicina a lui', amount: { min: 1, max: 6, def: 1 } },
  { id: 'nextTurn', label: 'prende il turno successivo (l’ordine riparte da lui)' },
  { id: 'mark', label: 'si trasforma (accende le regole con «è già scattata»)' },
  { id: 'copyMore', label: 'aggiunge il potere del bersaglio a quelli già copiati' },
  { id: 'silence', label: 'perde il suo potere' },
  { id: 'slide', label: 'si rialza e si muove lo stesso' },
  { id: 'rerun', label: 'corre anche nelle gare successive, in più' },
  { id: 'push', label: 'può aggiungere dadi finché crescono (se no perde il movimento)' },
  { id: 'bond', label: 'sceglie un compagno per tutta la gara' },
  { id: 'warpBehind', label: 'lui si teletrasporta subito dietro il bersaglio' },
  { id: 'rollPair', label: 'tira N dadi e sceglie un numero uscito almeno due volte', amount: { min: 3, max: 6, def: 6 } },
  { id: 'swapOwner', label: 'scambia il giocatore con il bersaglio' },
  { id: 'mount', label: 'parte in motorino (+2 passi, passa a chi si ferma accanto)' },
  { id: 'follow', label: 'lo segue fino a dove arriva' },
];

const EFFECT_BY_ID = new Map(EFFECTS.map((e) => [e.id, e]));

export interface StakeInfo {
  id: CustomStake;
  label: string;
  amount?: NumberSpec;
}

/** Che cosa si gioca in un duello. */
export const STAKES: StakeInfo[] = [
  { id: 'winnerMoves', label: 'chi vince avanza', amount: { min: 1, max: 6, def: 2 } },
  { id: 'loserBack', label: 'chi perde arretra', amount: { min: 1, max: 6, def: 2 } },
  { id: 'loserTrips', label: 'chi perde inciampa' },
  { id: 'winnerPoints', label: 'chi vince guadagna punti', amount: { min: 1, max: 3, def: 1 } },
  { id: 'winnerSteals', label: 'chi vince ruba punti a chi perde', amount: { min: 1, max: 3, def: 1 } },
  { id: 'loserOut', label: 'chi perde viene eliminato' },
  { id: 'nothing', label: 'solo il secondo effetto' },
];

const STAKE_BY_ID = new Map(STAKES.map((x) => [x.id, x]));

/** Pronostici: senza un secondo effetto non farebbero nulla. */
const GUESSES: CustomEffect[] = ['guessFace', 'guessParity', 'predictWinner'];

export function isGuess(effect: CustomEffect): boolean {
  return GUESSES.includes(effect);
}

/** La regola deve avere un secondo effetto. */
export function linkRequired(rule: Pick<CustomRule, 'effect' | 'stake'>): boolean {
  return isGuess(rule.effect) || rule.effect === 'match' || (rule.effect === 'duel' && rule.stake === 'nothing');
}

export interface ScaleInfo {
  id: CustomScale;
  label: string;
}

export const SCALES: ScaleInfo[] = [
  { id: 'othersOnCell', label: 'per ogni altro Babbo sulla sua casella' },
  { id: 'othersAhead', label: 'per ogni Babbo davanti a lui' },
  { id: 'othersBehind', label: 'per ogni Babbo dietro di lui' },
  { id: 'ownPoints', label: 'per ogni punto del suo giocatore' },
];

const SCALE_BY_ID = new Map(SCALES.map((x) => [x.id, x]));
const SCALABLE: CustomEffect[] = ['move', 'points', 'losePoints', 'steal', 'steps'];

/** La quantità della regola può valere "per ogni…"? */
export function scaleAllowed(rule: Pick<CustomRule, 'when' | 'effect'>): boolean {
  return !['setup', 'final'].includes(triggerInfo(rule.when).kind) && SCALABLE.includes(rule.effect);
}

/** Le regole d'inizio e fine gara valgono una volta sola: niente limiti d'uso. */
export function limitAllowed(when: CustomTrigger): boolean {
  return !['setup', 'final', 'aura', 'passive'].includes(triggerInfo(when).kind);
}

/** Per la casella di partenza: "parte dalla casella N". */
const START_SPEC: NumberSpec = { min: 1, max: 10, def: 3 };

export const CATEGORIES: Category[] = ['velocità', 'dadi', 'controllo', 'reazioni', 'punti', 'turno', 'copia'];

export const MAX_RULES = 10;

// ---------- Combinazioni ammesse ----------

const REACTION_EFFECTS: CustomEffect[] = [
  'move', 'trip', 'points', 'losePoints', 'steal', 'warpToMe', 'warpToTarget', 'warpToStart', 'swap', 'extraTurn', 'endRace', 'eliminate', 'duel', 'copy',
  'copyMore', 'moveCloser', 'warpBehind', 'nextTurn', 'swapOwner', 'mark',
];

const FINAL_CONDITIONS: CustomCondition[] = [
  'always', 'isLast', 'notLast', 'lastAlone', 'firstHalf', 'secondHalf', 'notPastHalf', 'pointsAtLeast', 'pointsAtMost',
];

export function allowedConditions(when: CustomTrigger): CustomCondition[] {
  const t = triggerInfo(when);
  if (t.kind === 'setup') return ['always'];
  return CONDITIONS.filter((c) => {
    if (c.only && c.only !== when) return false;
    if (c.needs === 'face') return t.face;
    if (c.needs === 'other') return t.other;
    if (c.needs === 'final') return t.kind === 'final';
    // A fine gara molti sono già al traguardo: le caselle e i gruppi non dicono più nulla.
    return t.kind !== 'final' || FINAL_CONDITIONS.includes(c.id);
  }).map((c) => c.id);
}

export function allowedEffects(when: CustomTrigger): CustomEffect[] {
  const t = triggerInfo(when);
  switch (t.kind) {
    case 'setup':
      return ['move', 'trip', 'points', 'copy', 'predictWinner', 'bond', 'mount'];
    case 'aura':
      return ['silence'];
    case 'passive':
      return ['copy'];
    case 'stand':
      return ['slide'];
    case 'substitute':
      return ['move', 'trip', 'points', 'losePoints', 'steal', 'warpToMe', 'warpToTarget', 'warpToStart', 'swap', 'walk', 'endRace', 'eliminate', 'duel', 'bluff', 'warpBehind', 'moveCloser', 'swapOwner'];
    case 'dice':
      return ['reroll', 'flip', 'setFace', 'doubleDie', 'push'];
    case 'modifier':
      return when === 'ownMove'
        ? ['steps', 'minDie', 'double', 'extraDie', 'maxDie', 'triple', 'reverse', 'cancelMove', 'leap']
        : ['steps', 'cancelMove', 'maxDie', 'reverse'];
    case 'roll':
      return ['rollBest', 'rollWorst', 'rollSum', 'rollPair'];
    case 'force':
      return ['forceReroll', 'offerReroll'];
    case 'final':
      return ['points', 'losePoints', 'rerun'];
    case 'prevent':
      return ['none', 'move', 'trip', 'points', 'losePoints', 'steal', 'warpToMe', 'warpToTarget', 'warpToStart', 'swap', 'eliminate', 'duel'];
    default:
      if (when === 'beforeMove') return [...REACTION_EFFECTS, 'guessFace', 'guessParity'];
      if (when === 'otherLeaves') return ['follow', ...REACTION_EFFECTS];
      return t.face ? [...REACTION_EFFECTS, 'match'] : REACTION_EFFECTS;
  }
}

/** Effetti che agiscono su qualcuno (gli altri riguardano solo chi ha il potere). */
const TARGETED: CustomEffect[] = ['move', 'trip', 'warpToMe', 'warpToTarget', 'warpToStart', 'swap', 'losePoints', 'steal', 'eliminate', 'copy', 'duel',
  'copyMore', 'moveCloser', 'warpBehind', 'swapOwner', 'bond', 'silence', 'follow',
];
/** Effetti che vogliono un solo bersaglio. */
const ONE_TARGET: CustomEffect[] = ['warpToTarget', 'swap', 'steal', 'copy', 'duel', 'copyMore', 'warpBehind', 'swapOwner'];

export function allowedTargets(when: CustomTrigger, effect: CustomEffect): CustomTarget[] {
  const t = triggerInfo(when);
  if (when === 'othersMove' || when === 'otherRolled' || effect === 'follow' || effect === 'silence') return ['trigger'];
  if (effect === 'bond') return ['chosen'];
  // Un pescato a caso cambierebbe in continuazione.
  if (t.kind === 'passive') return freeTargets(t, effect, false).filter((w) => w !== 'drawnOne');
  if (!TARGETED.includes(effect)) return ['self'];
  if (t.kind === 'final') return ['allOthers'];
  if (t.kind === 'setup' && effect === 'copy') return ['chosen', 'drawnThree', 'drawnOne', 'lastWinner'];
  if (t.kind === 'setup') return effect === 'trip' ? ['self', 'allOthers'] : ['self'];
  return freeTargets(t, effect, t.kind === 'ownTurn' || t.kind === 'substitute');
}

/** Bersagli possibili di un effetto che sposta, fa inciampare o toglie punti. */
function freeTargets(t: TriggerInfo, effect: CustomEffect, canChoose: boolean): CustomTarget[] {
  const all: CustomTarget[] = [
    'self',
    'trigger',
    'chosen',
    'chosenHere',
    'allOthers',
    'sameCell',
    'aheadWithin',
    'behindWithin',
    'leader',
    'last',
    'nearestAhead',
    'nearestBehind',
    'allLast',
    'allLeaders',
    'chosenNear',
    'pairCell',
    'bonded',
    'aheadRoll',
    'drawnOne',
  ];
  return all.filter((w) => {
    // Chi ha tagliato il traguardo non è più in pista.
    if (w === 'trigger' && (!t.other || t.id === 'otherFinishes')) return false;
    if (isChoice(w) && !canChoose) return false;
    if (OFF_TRACK.includes(w)) return effect === 'copy' || effect === 'copyMore';
    if (w === 'pairCell') return effect === 'warpToTarget';
    // Spostarsi dove si è già non serve a nulla.
    if (w === 'chosenHere' && ['warpToMe', 'warpToTarget', 'swap'].includes(effect)) return false;
    if (ONE_TARGET.includes(effect)) return w !== 'self' && TARGET_BY_ID.get(w)?.single === true;
    if (effect === 'losePoints' || effect === 'moveCloser') return w !== 'self';
    if (effect === 'warpToMe') return w !== 'self' && w !== 'sameCell';
    return true;
  });
}

/** Avviso per le regole che, senza limiti, possono bloccare o troncare la gara. */
export function ruleWarning(rule: CustomRule): string | null {
  if (rule.limit !== 'always') return null;
  if (rule.when === 'othersMove' && ['cancelMove', 'reverse'].includes(rule.effect)) {
    return 'Attenzione: se scatta spesso, gli altri non avanzano più e la gara può bloccarsi. Meglio un limite o una condizione sul dado.';
  }
  const toStart = (effect?: CustomEffect, who?: CustomTarget) => effect === 'warpToStart' && who !== 'self';
  if (toStart(rule.effect, rule.who) || toStart(rule.effect2, rule.who2)) {
    return 'Attenzione: se scatta spesso, nessuno arriva al traguardo. Meglio un limite d’uso.';
  }
  const out = (effect?: CustomEffect, who?: CustomTarget) => effect === 'eliminate' && who !== 'self';
  const duelOut = rule.effect === 'duel' && rule.stake === 'loserOut';
  if (rule.cond === 'always' && (out(rule.effect, rule.who) || out(rule.effect2, rule.who2) || duelOut)) {
    return 'Attenzione: senza un limite o una condizione può eliminare quasi tutti e chiudere la gara in pochi turni.';
  }
  if (rule.when === 'otherWouldFinish' && rule.effect !== 'eliminate') {
    return 'Attenzione: senza un limite nessun altro può arrivare al traguardo.';
  }
  if (rule.effect === 'nextTurn' && rule.cond === 'always') {
    return 'Attenzione: se scatta sempre, gli altri possono non giocare più. Meglio un limite o una condizione.';
  }
  if (rule.effect === 'endRace' && rule.cond === 'always') {
    return 'Attenzione: senza una condizione la gara finisce appena la regola scatta.';
  }
  return null;
}

/** Come si può collegare un secondo effetto a questa regola. */
export function allowedLinks(rule: Pick<CustomRule, 'when' | 'effect' | 'who' | 'amount'>): CustomLink[] {
  if (isGuess(rule.effect) || rule.effect === 'duel' || rule.effect === 'match') return ['win', 'lose'];
  if (['aura', 'passive', 'stand'].includes(triggerInfo(rule.when).kind) || ['bluff', 'push', 'rerun'].includes(rule.effect)) return [];
  if (triggerInfo(rule.when).kind === 'setup' || rule.effect === 'none') return [];
  if (OFF_TRACK.includes(rule.who)) return ['and'];
  const canFail = TARGETED.includes(rule.effect) || (rule.effect === 'points' && (rule.amount ?? 0) < 0);
  return canFail ? ['and', 'else'] : ['and'];
}

/** Secondi effetti possibili. */
export function allowedEffects2(when: CustomTrigger, effect?: CustomEffect): CustomEffect[] {
  if (effect === 'predictWinner') return ['takePlace', 'points', 'losePoints', 'move', 'trip', 'eliminate'];
  if (triggerInfo(when).kind === 'final') return ['points', 'losePoints'];
  return [
    'move', 'trip', 'points', 'losePoints', 'steal', 'warpToMe', 'warpToTarget', 'warpToStart', 'swap', 'extraTurn', 'eliminate',
    'copy', 'moveCloser', 'warpBehind', 'nextTurn', ...(triggerInfo(when).face && triggerInfo(when).kind === 'reaction' ? ['moveFace' as const] : []),
  ];
}

/** Bersagli del secondo effetto: anche "gli stessi del primo", mai un'altra scelta. */
export function allowedTargets2(rule: Pick<CustomRule, 'when' | 'effect' | 'who'>, effect2: CustomEffect): CustomTarget[] {
  if (!TARGETED.includes(effect2)) return ['self'];
  const t = triggerInfo(rule.when);
  if (t.kind === 'final') return ['allOthers'];
  const free = freeTargets(t, effect2, false);
  const single = TARGET_BY_ID.get(rule.who)?.single === true;
  const same = TARGETED.includes(rule.effect) && !OFF_TRACK.includes(rule.who) && rule.who !== 'self' && rule.who !== 'trigger' && (single || !ONE_TARGET.includes(effect2));
  return same ? ['same', ...free] : free;
}

/** Il secondo effetto visto come una regola a sé. */
function secondRule(rule: CustomRule): CustomRule {
  return {
    when: rule.when, cond: 'always', limit: 'always',
    effect: rule.effect2 ?? 'none', who: rule.who2 ?? 'self', range: rule.range2, amount: rule.amount2,
  };
}

/** Le regole nel proprio turno possono essere facoltative; dadi e sostituzioni lo sono sempre. */
export function optionalMode(when: CustomTrigger): 'never' | 'choice' | 'always' {
  const k = triggerInfo(when).kind;
  if (k === 'ownTurn' || k === 'force') return 'choice';
  if (k === 'substitute' || k === 'dice') return 'always';
  return 'never';
}

export function amountSpec(rule: Pick<CustomRule, 'when' | 'effect' | 'who' | 'stake'>): NumberSpec | null {
  if (rule.effect === 'duel') return STAKE_BY_ID.get(rule.stake ?? 'winnerMoves')?.amount ?? null;
  if (rule.when === 'raceStart' && rule.effect === 'move') return START_SPEC;
  return EFFECT_BY_ID.get(rule.effect)?.amount ?? null;
}

function clampSpec(v: number | undefined, spec: NumberSpec): number {
  let n = typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : spec.def;
  n = Math.max(spec.min, Math.min(spec.max, n));
  if (spec.noZero && n === 0) n = spec.def;
  return n;
}

/** Corregge una regola perché usi solo combinazioni ammesse (usato dall'editor a ogni modifica). */
export function normalizeRule(input: Partial<CustomRule>): CustomRule {
  const when: CustomTrigger = TRIGGER_BY_ID.has(input.when as CustomTrigger) ? (input.when as CustomTrigger) : 'turnStart';
  const conds = allowedConditions(when);
  const cond = conds.includes(input.cond as CustomCondition) ? (input.cond as CustomCondition) : 'always';
  const effects = allowedEffects(when);
  const effect = effects.includes(input.effect as CustomEffect) ? (input.effect as CustomEffect) : effects[0];
  const targets = allowedTargets(when, effect);
  const who = targets.includes(input.who as CustomTarget) ? (input.who as CustomTarget) : targets[0];
  const rule: CustomRule = { when, cond, who, effect, limit: 'always' };
  const cv = CONDITION_BY_ID.get(cond)?.value;
  if (cv) rule.condValue = clampSpec(input.condValue, cv);
  const cond2 = input.cond2;
  if (cond !== 'always' && cond2 && cond2 !== 'always' && cond2 !== cond && conds.includes(cond2)) {
    rule.cond2 = cond2;
    const cv2 = CONDITION_BY_ID.get(cond2)?.value;
    if (cv2) rule.cond2Value = clampSpec(input.cond2Value, cv2);
  }
  const rs = TARGET_BY_ID.get(who)?.range;
  if (rs) rule.range = clampSpec(input.range, rs);
  if (effect === 'duel') rule.stake = STAKE_BY_ID.has(input.stake as CustomStake) ? input.stake : 'winnerMoves';
  const as = amountSpec(rule);
  if (as) rule.amount = clampSpec(input.amount, as);
  if (input.per && SCALE_BY_ID.has(input.per) && scaleAllowed(rule)) rule.per = input.per;
  if (triggerInfo(when).kind === 'dice' && input.selfTrip === true) rule.selfTrip = true;
  const links = allowedLinks(rule);
  const link = input.link && links.includes(input.link) ? input.link : linkRequired(rule) ? links[0] : undefined;
  if (link) {
    const effects2 = allowedEffects2(when, effect);
    rule.link = link;
    rule.effect2 = effects2.includes(input.effect2 as CustomEffect) ? (input.effect2 as CustomEffect) : effects2[0];
    const targets2 = allowedTargets2(rule, rule.effect2);
    rule.who2 = targets2.includes(input.who2 as CustomTarget) ? (input.who2 as CustomTarget) : targets2[0];
    const rs2 = TARGET_BY_ID.get(rule.who2)?.range;
    if (rs2) rule.range2 = clampSpec(input.range2, rs2);
    const as2 = EFFECT_BY_ID.get(rule.effect2)?.amount;
    if (as2) rule.amount2 = clampSpec(input.amount2, as2);
  }
  const om = optionalMode(when);
  if (om === 'always') rule.optional = true;
  else if (om === 'choice') rule.optional = input.optional === true && effect !== 'offerReroll';
  if (limitAllowed(when)) {
    const limit = input.limit === 'perRace' || input.limit === 'perRound' ? input.limit : 'always';
    rule.limit = limit;
    if ((effect === 'extraTurn' || rule.effect2 === 'extraTurn') && limit === 'always') rule.limit = 'perRace';
    if (rule.limit === 'perRace') rule.limitCount = clampSpec(input.limitCount, { min: 1, max: 9, def: 1 });
  }
  return rule;
}

function sameRule(a: CustomRule, b: CustomRule): boolean {
  const keys: (keyof CustomRule)[] = [
    'when', 'cond', 'condValue', 'cond2', 'cond2Value', 'who', 'range', 'effect', 'amount', 'per', 'limit', 'limitCount',
    'link', 'effect2', 'who2', 'range2', 'amount2', 'stake',
  ];
  return keys.every((k) => a[k] === b[k]) && !!a.optional === !!b.optional && !!a.selfTrip === !!b.selfTrip;
}

const LOOK_HATS: BabboLook['hat'][] = [
  'none', 'cap', 'santa', 'chef', 'helmet', 'hardhat', 'beanie', 'conductor', 'headphones', 'visor', 'band', 'hood', 'bucket', 'beret', 'top',
];
const LOOK_BEARDS: BabboLook['beard'][] = ['none', 'full', 'mustache', 'goatee', 'stubble', 'walrus'];
const LOOK_GLASSES: BabboLook['glasses'][] = ['none', 'round', 'sun', 'square'];
const HEX = /^#[0-9a-fA-F]{6}$/;

export const LOOK_OPTIONS = { hats: LOOK_HATS, beards: LOOK_BEARDS, glasses: LOOK_GLASSES };

export const NAME_MAX = 28;
export const POWER_MAX = 32;
export const TEXT_MAX = 240;

/** Controlla un Babbo personalizzato (anche se arriva da un file importato). */
export function validateCustomBabbo(def: unknown): string[] {
  const errors: string[] = [];
  if (!def || typeof def !== 'object') return ['Babbo non valido.'];
  const d = def as Partial<CustomBabboDef>;
  const who = typeof d.name === 'string' && d.name.trim() ? `«${d.name.trim()}»` : 'Un Babbo';
  if (d.custom !== true) errors.push(`${who}: manca il segno di Babbo personalizzato.`);
  if (typeof d.id !== 'string' || !/^[a-z0-9-]{3,40}$/.test(d.id)) errors.push(`${who}: identificativo non valido.`);
  else if (isBuiltInBabbo(d.id)) errors.push(`${who}: identificativo già usato da un Babbo del gioco.`);
  if (typeof d.name !== 'string' || !d.name.trim()) errors.push(`${who}: serve un nome.`);
  else if (d.name.trim().length > NAME_MAX) errors.push(`${who}: nome troppo lungo (massimo ${NAME_MAX} caratteri).`);
  if (typeof d.power !== 'string' || !d.power.trim()) errors.push(`${who}: serve il nome del potere.`);
  else if (d.power.trim().length > POWER_MAX) errors.push(`${who}: nome del potere troppo lungo (massimo ${POWER_MAX}).`);
  if (typeof d.text !== 'string' || d.text.length > TEXT_MAX) errors.push(`${who}: descrizione troppo lunga (massimo ${TEXT_MAX}).`);
  if (!CATEGORIES.includes(d.category as Category)) errors.push(`${who}: tipo non valido.`);
  if (typeof d.rating !== 'number' || d.rating < 1 || d.rating > 10) errors.push(`${who}: la forza per la CPU va da 1 a 10.`);
  const l = d.look as Partial<BabboLook> | undefined;
  if (
    !l ||
    !HEX.test(String(l.skin)) ||
    !HEX.test(String(l.hair)) ||
    !HEX.test(String(l.shirt)) ||
    !LOOK_HATS.includes(l.hat as BabboLook['hat']) ||
    !LOOK_BEARDS.includes(l.beard as BabboLook['beard']) ||
    !LOOK_GLASSES.includes(l.glasses as BabboLook['glasses']) ||
    (l.hatColor !== undefined && !HEX.test(String(l.hatColor))) ||
    (l.bald !== undefined && typeof l.bald !== 'boolean')
  ) {
    errors.push(`${who}: aspetto non valido.`);
  }
  if (!Array.isArray(d.rules) || d.rules.length < 1 || d.rules.length > MAX_RULES) {
    errors.push(`${who}: servono da 1 a ${MAX_RULES} regole.`);
  } else {
    d.rules.forEach((r, i) => {
      if (!r || typeof r !== 'object' || !TRIGGER_BY_ID.has((r as CustomRule).when)) {
        errors.push(`${who}: la regola ${i + 1} non è valida.`);
        return;
      }
      if (!sameRule(normalizeRule(r), r as CustomRule)) errors.push(`${who}: la regola ${i + 1} usa una combinazione non ammessa.`);
    });
  }
  return errors;
}

// ---------- Descrizione automatica ----------

function nPassi(n: number): string {
  return `${n} ${n === 1 ? 'passo' : 'passi'}`;
}

function targetText(rule: CustomRule): string {
  const t = triggerInfo(rule.when);
  if (rule.who === 'trigger') return t.otherName ?? 'quel Babbo';
  const info = TARGET_BY_ID.get(rule.who);
  const label = info?.text ?? info?.label ?? 'qualcuno';
  return label.replace('N caselle', `${rule.range ?? 3} ${rule.range === 1 ? 'casella' : 'caselle'}`);
}

function oneCondText(when: CustomTrigger, cond: CustomCondition | undefined, value: number | undefined): string {
  const c = cond ? CONDITION_BY_ID.get(cond) : undefined;
  if (!c || cond === 'always') return '';
  const t = triggerInfo(when);
  let s = c.label;
  if (cond === 'groupExactly' && value === 1) {
    s = 'se sulla sua casella c’è esattamente un altro Babbo';
  } else if (cond === 'groupAtLeast') {
    const n = value ?? 2;
    s = n === 1 ? 'se sulla sua casella c’è almeno un altro Babbo' : `se sulla sua casella ci sono almeno ${n} altri Babbi`;
  } else {
    s = s.replace('N', String(value ?? ''));
    if (value === 1) s = s.replace('1 caselle', '1 casella').replace('1 punti', '1 punto').replace('ci sono esattamente 1 Babbi', 'c’è esattamente 1 Babbo');
  }
  if (c.needs === 'other' && t.otherName) s = s.replace('quel Babbo', t.otherName);
  return s;
}

function condText(rule: CustomRule): string {
  const first = oneCondText(rule.when, rule.cond, rule.condValue);
  const second = oneCondText(rule.when, rule.cond2, rule.cond2Value).replace(/^se /, '');
  return second ? `${first} e ${second}` : first;
}

/** "di" + articolo: "del Babbo più avanti", "degli altri Babbi", "di chi lo sorpassa". */
function di(subj: string): string {
  const m = /^(il|lo|la|i|gli|le) (.*)$/.exec(subj);
  if (!m) return `di ${subj}`;
  const art: Record<string, string> = { il: 'del', lo: 'dello', la: 'della', i: 'dei', gli: 'degli', le: 'delle' };
  return `${art[m[1]]} ${m[2]}`;
}

/** `first` è il bersaglio del primo effetto, quando si descrive il secondo. */
function mainClause(rule: CustomRule, first?: CustomTarget): string {
  const n = Math.abs(rule.amount ?? 0);
  const sameOne = rule.who === 'same' && first !== undefined && TARGET_BY_ID.get(first)?.single === true;
  const subj = sameOne ? 'lo stesso Babbo' : rule.who === 'same' ? 'gli stessi Babbi' : targetText(rule);
  const plural = !sameOne && TARGET_BY_ID.get(rule.who)?.plural === true;
  const self = rule.who === 'self';
  const withSubj = (verb: string) => (self ? verb : `${subj} ${verb}`);
  const per = rule.per ? ` ${SCALE_BY_ID.get(rule.per)?.label ?? ''}` : '';
  const pts = `${n} ${n === 1 ? 'punto' : 'punti'}`;
  switch (rule.effect) {
    case 'move':
      if (rule.when === 'raceStart') return `parte dalla casella ${rule.amount ?? 3}`;
      return withSubj(
        (rule.amount ?? 0) > 0 ? `${plural ? 'avanzano' : 'avanza'} di ${n}${per}` : `${plural ? 'arretrano' : 'arretra'} di ${n}${per}`,
      );
    case 'trip':
      return withSubj(plural ? 'inciampano' : 'inciampa');
    case 'warpToMe':
      return withSubj(plural ? 'vengono teletrasportati sulla sua casella' : 'viene teletrasportato sulla sua casella');
    case 'warpToTarget':
      return `si teletrasporta dove si trova ${subj}`;
    case 'warpToStart':
      return withSubj(plural ? 'tornano alla partenza' : 'torna alla partenza');
    case 'swap':
      return `scambia posizione con ${subj}`;
    case 'points':
      return `${(rule.amount ?? 0) > 0 ? 'guadagna' : 'perde'} ${pts}${per}`;
    case 'extraTurn':
      return 'gioca un turno extra';
    case 'losePoints':
      return plural ? `i giocatori ${di(subj)} perdono ${pts}${per}` : `il giocatore ${di(subj)} perde ${pts}${per}`;
    case 'steal':
      return `ruba ${pts} al giocatore ${di(subj)}${per}`;
    case 'steps':
      return withSubj(`fa ${nPassi(n)} ${(rule.amount ?? 0) > 0 ? 'in più' : 'in meno'}${per}`);
    case 'minDie':
      return `il dado gli vale almeno ${rule.amount ?? 3}`;
    case 'double':
      return 'i suoi passi raddoppiano';
    case 'extraDie':
      return 'tira un altro dado e aggiunge il risultato ai passi';
    case 'cancelMove':
      return withSubj('non si muove');
    case 'doubleDie':
      return 'può raddoppiare il dado';
    case 'reroll':
      return 'può ritirare il dado e tenere il nuovo risultato';
    case 'flip':
      return 'può capovolgere il dado (7 meno il tiro)';
    case 'setFace':
      return `può trasformare il dado in ${rule.amount ?? 6}`;
    case 'triple':
      return 'i suoi passi triplicano';
    case 'maxDie':
      return `${self ? 'il dado gli' : `il dado ${di(subj)}`} vale al massimo ${rule.amount ?? 3}`;
    case 'reverse':
      return withSubj("si muove all'indietro");
    case 'rollBest':
      return `tira ${rule.amount ?? 2} dadi e tiene il più alto`;
    case 'rollWorst':
      return `tira ${rule.amount ?? 2} dadi e tiene il più basso`;
    case 'rollSum':
      return `tira ${rule.amount ?? 2} dadi e li somma`;
    case 'forceReroll':
      return `${subj} deve ritirarlo`;
    case 'walk':
      return `si muove di ${nPassi(rule.amount ?? 5)} senza tirare`;
    case 'endRace':
      return 'la gara finisce subito';
    case 'none':
      return '';
    case 'eliminate':
      return withSubj(plural ? 'vengono eliminati dalla gara' : 'viene eliminato dalla gara');
    case 'copy':
      return `copia il potere ${di(subj)}`;
    case 'duel':
      return `sfida ai dadi ${subj} (a pari vince lui)${stakeText(rule)}`;
    case 'guessFace':
      return 'pronostica il numero che tirerà';
    case 'guessParity':
      return 'pronostica se tirerà pari o dispari';
    case 'predictWinner':
      return 'pronostica chi vincerà la gara';
    case 'takePlace':
      return 'prende subito il primo posto a premio ancora libero';
    case 'offerReroll':
      return `${subj} può ritirarlo`;
    case 'match':
      return 'tira un dado anche lui';
    case 'moveFace':
      return 'avanza di quanto segna quel dado';
    case 'bluff':
      return 'sceglie in segreto un numero da 1 a 6 e il giocatore prima di lui prova a indovinarlo: se indovina resta fermo, se no fa quei passi';
    case 'leap':
      return 'le caselle occupate dagli altri non gli consumano passi';
    case 'moveCloser':
      return withSubj(`${plural ? 'si avvicinano' : 'si avvicina'} a lui di ${n}`);
    case 'nextTurn':
      return 'prende il turno successivo, e l’ordine riparte da lui';
    case 'mark':
      return 'si trasforma';
    case 'copyMore':
      return `aggiunge ai suoi il potere ${di(subj)}`;
    case 'silence':
      return withSubj('perde il suo potere');
    case 'slide':
      return 'si rialza e si muove lo stesso';
    case 'rerun':
      return 'si iscrive anche alle gare successive, come Babbo in più del suo giocatore';
    case 'push':
      return 'può aggiungere un altro dado finché ne esce uno più alto del precedente; se no perde tutto il movimento';
    case 'bond':
      return 'sceglie un compagno per tutta la gara';
    case 'warpBehind':
      return `si teletrasporta subito dietro ${subj}`;
    case 'rollPair':
      return `tira ${rule.amount ?? 6} dadi e sceglie un numero uscito almeno due volte (se non c’è, resta fermo)`;
    case 'swapOwner':
      return `scambia il giocatore con ${subj}`;
    case 'mount':
      return 'parte in motorino: chi lo guida fa 2 passi in più, e passa a chi si ferma accanto';
    case 'follow':
      return 'lo segue fino a dove arriva, se va avanti';
  }
}

function stakeText(rule: CustomRule): string {
  const n = rule.amount ?? 1;
  const pts = `${n} ${n === 1 ? 'punto' : 'punti'}`;
  switch (rule.stake ?? 'winnerMoves') {
    case 'winnerMoves':
      return `: chi vince avanza di ${n}`;
    case 'loserBack':
      return `: chi perde arretra di ${n}`;
    case 'loserTrips':
      return ': chi perde inciampa';
    case 'winnerPoints':
      return `: chi vince guadagna ${pts}`;
    case 'winnerSteals':
      return `: chi vince ruba ${pts} a chi perde`;
    case 'loserOut':
      return ': chi perde viene eliminato';
    case 'nothing':
      return '';
  }
}

/** ", e poi …" oppure "; se non può, …". */
function linkText(rule: CustomRule): string {
  if (!rule.link) return '';
  const second = secondRule(rule);
  if (rule.link === 'win' || rule.link === 'lose') {
    const won = rule.link === 'win';
    const head = rule.effect === 'match' ? (won ? 'se esce lo stesso numero' : 'se esce un altro numero') : rule.effect === 'duel' ? (won ? 'se vince lui' : 'se perde lui') : won ? 'se indovina' : 'se sbaglia';
    return `; ${head}, ${mainClause(second, rule.who)}`;
  }
  // Se il primo effetto parla d'altri, il soggetto va ripetuto.
  const who = second.who === 'self' && (rule.who !== 'self' || rule.effect === 'endRace') ? 'lui ' : '';
  const text = who + mainClause(second, rule.who);
  return rule.link === 'and' ? `, e poi ${text}` : `; se non può, ${text}`;
}

function limitText(rule: CustomRule): string {
  if (rule.limit === 'perRound') return ' Al massimo una volta per giro.';
  if (rule.limit === 'perRace') {
    const n = rule.limitCount ?? 1;
    return n === 1 ? ' Una volta per gara.' : ` Al massimo ${n} volte per gara.`;
  }
  return '';
}

export function describeRule(input: CustomRule): string {
  const rule = normalizeRule(input);
  const t = triggerInfo(rule.when);
  const cond = condText(rule);
  const head = cond ? `${t.label}, ${cond}` : t.label;
  const main = mainClause(rule) + (rule.selfTrip ? ', ma poi inciampa' : '') + linkText(rule);
  if (t.kind === 'prevent') {
    const verb = rule.when === 'wouldTrip' ? 'non inciampa' : rule.when === 'wouldGoBack' ? 'non arretra' : 'quel Babbo resta dov’è';
    return `${head}, ${verb}${main ? `${rule.when === 'otherOvershoots' || rule.when === 'otherWouldFinish' ? ' e' : ': invece'} ${main}` : ''}.${limitText(rule)}`;
  }
  const maybe = rule.optional && t.kind !== 'dice' ? 'se vuole, ' : '';
  const sep = rule.when === 'raceStart' && !cond ? ' ' : ', ';
  return `${head}${sep}${maybe}${main}.${limitText(rule)}`;
}

export function describeRules(rules: CustomRule[]): string {
  return rules.map(describeRule).join(' ');
}

/** Il testo mostrato sulle carte: quello scritto dall'autore o, se vuoto, quello automatico. */
export function withAutoText(def: CustomBabboDef): CustomBabboDef {
  return def.text.trim() ? def : { ...def, text: describeRules(def.rules) };
}

// ---------- Registro della partita ----------

/** Allinea il registro dei Babbi personalizzati con quelli della partita indicata. */
export function syncGameBabbi(state: Pick<GameState, 'config'>): void {
  setGameBabbi((state.config.customBabbi ?? []).map(withAutoText));
}

// ---------- Interprete ----------

export interface RuleCtx {
  /** L'altro Babbo coinvolto, se c'è. */
  other?: RaceRacer;
  /** Il dado di riferimento, se c'è. */
  face?: number | null;
  /** Fine gara: contano anche i Babbi già arrivati. */
  final?: boolean;
  /** La regola N dello stesso Babbo è già scattata in questa gara? */
  fired?: (n: number) => boolean;
}

/** Gli altri Babbi da considerare: quelli in pista o, a fine gara, tutti. */
function othersOf(state: GameState, owner: RaceRacer, ctx: RuleCtx): RaceRacer[] {
  return (ctx.final ? race(state).racers.filter((o) => o.status !== 'out') : activeRacers(state)).filter((o) => o.id !== owner.id);
}

/** Un Babbo personalizzato che ne ha copiati altri: le regole copiate vengono dopo le sue. */
interface JoinedDef extends CustomBabboDef {
  parts: { id: string; start: number }[];
}

/** Regole che valgono per chi copia: non le preparazioni di inizio gara né altre copie. */
function copiedRules(def: CustomBabboDef): CustomRule[] {
  const kept = def.rules.filter((x) => x.when !== 'raceStart' && x.effect !== 'copy' && x.effect !== 'copyMore' && x.effect2 !== 'copy' && x.effect !== 'rerun');
  if (kept.length === def.rules.length) return kept;
  // «Se la regola N è già scattata»: i numeri seguono le regole rimaste (0 = regola non copiata, mai scattata).
  const moved = (n: number | undefined) => kept.indexOf(def.rules[(n ?? 1) - 1]) + 1;
  return kept.map((x) => {
    if (!usesFired(x)) return x;
    return { ...x, condValue: x.cond === 'ruleFired' ? moved(x.condValue) : x.condValue, cond2Value: x.cond2 === 'ruleFired' ? moved(x.cond2Value) : x.cond2Value };
  });
}

/** Regole personalizzate effettive del Babbo: le sue, più quelle eventualmente copiate. */
function rulesOf(r: RaceRacer): CustomBabboDef | null {
  const own = r.babboId === 'copione' ? null : customDefOf(r.babboId);
  if (!own) {
    const id = r.babboId === 'copione' ? r.copied : r.babboId;
    return id ? customDefOf(id) : null;
  }
  const extras = [...(r.copied ? [r.copied] : []), ...(r.copiedMore ?? [])].map(customDefOf).filter((d) => d !== null);
  if (extras.length === 0) return own;
  const joined: JoinedDef = { ...own, power: [own, ...extras].map((d) => d.power).join(' + '), rules: own.rules.slice(), parts: [{ id: own.id, start: 0 }] };
  for (const extra of extras) {
    joined.parts.push({ id: extra.id, start: joined.rules.length });
    joined.rules.push(...copiedRules(extra));
  }
  return joined;
}

/** Potere personalizzato effettivo del Babbo (anche copiato), se è ancora in pista. */
export function customOf(r: RaceRacer): CustomBabboDef | null {
  return isActive(r) && !r.muted ? rulesOf(r) : null;
}

function ruleKey(def: CustomBabboDef | JoinedDef, i: number): string {
  const part = partOf(def, i);
  return `${part.id}#${i - part.start}`;
}

function partOf(def: CustomBabboDef | JoinedDef, i: number): { id: string; start: number } {
  return ('parts' in def ? def.parts.filter((p) => p.start <= i).pop() : undefined) ?? { id: def.id, start: 0 };
}

const usesFired = (rule: CustomRule) => rule.cond === 'ruleFired' || rule.cond2 === 'ruleFired';

// ---------- Copia dei poteri ----------

/** Poteri del gioco che agiscono solo nella preparazione: copiarli non darebbe nulla. */
const START_ONLY = ['smartphone', 'raccomandato', 'motorino'];

function copyableId(id: string): boolean {
  if (id === 'copione' || START_ONLY.includes(id)) return false;
  const def = customDefOf(id);
  return def ? copiedRules(def).length > 0 : hasBabbo(id);
}

/** Potere che `r` otterrebbe copiando `from`; null se non c'è nulla da copiare. */
export function copyablePower(r: RaceRacer, from: RaceRacer): string | null {
  const id = from.babboId === 'copione' ? from.copied : from.babboId;
  return id && id !== r.babboId && copyableId(id) ? id : null;
}

/** Assegna un potere copiato: le regole copiate prima non ci sono più, quelle nuove sono da usare. */
export function setCopied(state: GameState, r: RaceRacer, id: string, more: boolean): boolean {
  if (id === r.copied || r.copiedMore?.includes(id)) return false;
  if (more) {
    r.copiedMore = [...(r.copiedMore ?? []), id];
  } else {
    r.copied = id;
    const turn = race(state).turn;
    const own = customDefOf(r.babboId)?.rules.length ?? 0;
    if (turn?.racerId === r.id) {
      turn.cUsed = turn.cUsed?.filter((i) => i < own);
      turn.guesses = turn.guesses?.filter((g) => g.rule < own);
    }
  }
  const b = getBabbo(id);
  log(state, 'ability', `${racerLabel(state, r)} ${more ? 'aggiunge' : 'copia'} il potere di ${b.name}: «${b.power}».`, { racerId: r.id, abilityId: r.babboId });
  return true;
}

/** Regole sempre valide: poteri annullati e copie continue. Da richiamare dopo ogni cambiamento. */
export function refreshPassive(state: GameState): void {
  const rc = race(state);
  const having = (when: CustomTrigger) =>
    rc.racers.filter((r) => isActive(r) && rulesOf(r)?.rules.some((x) => x.when === when)).sort((a, b) => a.pos - b.pos || rc.order.indexOf(a.id) - rc.order.indexOf(b.id));
  // Dal più indietro: un potere annullato non ne annulla altri.
  const muted = new Set<string>();
  for (const a of having('aura')) {
    const def = rulesOf(a);
    if (!def || muted.has(a.id)) continue;
    def.rules.forEach((rule, i) => {
      if (rule.when !== 'aura') return;
      for (const other of activeRacers(state)) if (other.id !== a.id && ruleReady(state, a, def, i, rule, { other })) muted.add(other.id);
    });
  }
  for (const r of rc.racers) {
    if (muted.has(r.id) === (r.muted === true)) continue;
    if (muted.has(r.id)) r.muted = true;
    else delete r.muted;
    if (isActive(r)) log(state, 'info', `${racerLabel(state, r)} ${r.muted ? 'resta senza potere' : 'ritrova il suo potere'}.`, { racerId: r.id });
  }
  for (const a of having('always')) {
    const def = customOf(a);
    def?.rules.forEach((rule, i) => {
      if (rule.when !== 'always' || !ruleReady(state, a, def, i, rule, {})) return;
      const from = ruleTargets(state, a, rule, {})[0];
      const id = from ? copyablePower(a, from) : null;
      if (id) setCopied(state, a, id, false);
    });
  }
}

/** Pesca fino a n poteri fra i Babbi della partita che non sono in questa gara. */
export function drawPowers(state: GameState, n: number): string[] {
  const inRace = new Set(race(state).racers.map((r) => r.babboId));
  const pool = state.config.pool ?? [...BABBI.map((b) => b.id), ...(state.config.customBabbi ?? []).map((b) => b.id)];
  return shuffle(state, pool.filter((id) => !inRace.has(id) && copyableId(id))).slice(0, n);
}

/** Potere del vincitore della gara precedente, se si può copiare. */
function lastWinnerPower(state: GameState, r: RaceRacer): string | null {
  const id = state.history[state.history.length - 1]?.podium[0]?.babboId;
  return id && id !== r.babboId && copyableId(id) ? id : null;
}

function condOk(state: GameState, owner: RaceRacer, rule: CustomRule, ctx: RuleCtx): boolean {
  if (!oneCondOk(state, owner, rule.cond, rule.condValue ?? 0, ctx)) return false;
  return !rule.cond2 || oneCondOk(state, owner, rule.cond2, rule.cond2Value ?? 0, ctx);
}

/** Entro n caselle, davanti o dietro (anche sulla stessa; al via nessuno è vicino a nessuno). */
function near(owner: RaceRacer, o: RaceRacer, n: number): boolean {
  return !(owner.pos === 0 && o.pos === 0) && Math.abs(o.pos - owner.pos) <= n;
}

function oneCondOk(state: GameState, owner: RaceRacer, cond: CustomCondition, v: number, ctx: RuleCtx): boolean {
  const others = othersOf(state, owner, ctx);
  const track = getTrack(race(state).trackId);
  const face = ctx.face ?? null;
  const cell = cellAt(track, owner.pos);
  switch (cond) {
    case 'always':
      return true;
    case 'isLast':
      return others.every((o) => o.pos >= owner.pos);
    case 'isLeader':
      return others.every((o) => o.pos <= owner.pos);
    case 'someoneAhead':
      return others.some((o) => o.pos > owner.pos);
    case 'firstHalf':
      return owner.pos < track.secondCornerIndex;
    case 'secondHalf':
      return owner.pos >= track.secondCornerIndex;
    case 'sharesCell':
      return owner.pos > 0 && others.some((o) => o.pos === owner.pos);
    case 'alone':
      return !others.some((o) => o.pos === owner.pos);
    case 'groupAtLeast':
      return owner.pos > 0 && others.filter((o) => o.pos === owner.pos).length >= v;
    case 'faceIs':
      return face !== null && face === v;
    case 'faceAtMost':
      return face !== null && face <= v;
    case 'faceAtLeast':
      return face !== null && face >= v;
    case 'otherAhead':
      return !!ctx.other && ctx.other.pos > owner.pos;
    case 'otherBehind':
      return !!ctx.other && ctx.other.pos < owner.pos;
    case 'otherSameCell':
      return !!ctx.other && owner.pos > 0 && ctx.other.pos === owner.pos;
    case 'cellSpecial':
      return cell.kind !== 'normal';
    case 'cellPlain':
      return cell.kind === 'normal';
    case 'cellStar':
      return cell.kind === 'star';
    case 'cellTrip':
      return cell.kind === 'trip';
    case 'cellForward':
      return cell.kind === 'arrow' && (cell.value ?? 0) > 0;
    case 'cellBack':
      return cell.kind === 'arrow' && (cell.value ?? 0) < 0;
    case 'notLast':
      return others.some((o) => o.pos < owner.pos);
    case 'notLeader':
      return others.some((o) => o.pos > owner.pos);
    case 'lastAlone':
      return others.length > 0 && others.every((o) => o.pos > owner.pos);
    case 'leadAlone':
      return others.length > 0 && others.every((o) => o.pos < owner.pos);
    case 'leadBy':
      return others.length > 0 && others.every((o) => owner.pos - o.pos >= v);
    case 'othersFarAhead':
      return others.length > 0 && others.every((o) => o.pos - owner.pos >= v);
    case 'someoneWithin':
      return others.some((o) => near(owner, o, v));
    case 'nobodyWithin':
      return !others.some((o) => near(owner, o, v));
    case 'someoneExactly':
      return others.some((o) => o.pos === owner.pos + v);
    case 'groupExactly':
      return owner.pos > 0 && others.filter((o) => o.pos === owner.pos).length === v;
    case 'notPastHalf':
      return owner.pos <= track.secondCornerIndex;
    case 'pointsAtLeast':
      return playerTotal(state, owner.ownerId) >= v;
    case 'pointsAtMost':
      return playerTotal(state, owner.ownerId) <= v;
    case 'otherWithin':
      return !!ctx.other && near(owner, ctx.other, v);
    case 'otherPointsAtLeast':
      return !!ctx.other && playerTotal(state, ctx.other.ownerId) >= v;
    case 'otherCellExactly': {
      const at = ctx.other?.pos ?? 0;
      return at > 0 && activeRacers(state).filter((o) => o.pos === at).length === v;
    }
    case 'onPodium':
      return owner.place !== null;
    case 'offPodium':
      return owner.place === null;
    case 'placeIs':
      return owner.place === v;
    case 'otherMovedAtMost': {
      const from = race(state).turn?.from;
      return !!ctx.other && from !== undefined && Math.abs(ctx.other.pos - from) <= v;
    }
    case 'noWinnerYet':
      return race(state).podium.length === 0;
    case 'ruleFired':
      return ctx.fired?.(v) === true;
    case 'wasTripped':
      return race(state).turn?.racerId === owner.id && race(state).turn?.slid === true;
    case 'bondWithin': {
      const bond = others.find((o) => o.id === owner.mem.bond);
      return !!bond && near(owner, bond, v);
    }
    case 'otherIsNext':
      return !!ctx.other && nextInOrder(state, owner, ctx.other)?.id === ctx.other.id;
    case 'otherWon':
      return ctx.other?.place === 1;
    case 'turnFaceIs': {
      const turn = race(state).turn;
      return turn?.racerId === owner.id && !turn.substitute && turn.face === v;
    }
  }
}

/** Il prossimo Babbo in pista dopo `r` nell'ordine dei turni (conta anche `also`, se è appena arrivato). */
function nextInOrder(state: GameState, r: RaceRacer, also: RaceRacer): RaceRacer | undefined {
  const rc = race(state);
  const at = rc.order.indexOf(r.id);
  for (let k = 1; k < rc.order.length; k++) {
    const o = rc.racers.find((x) => x.id === rc.order[(at + k) % rc.order.length]);
    if (o && (isActive(o) || o.id === also.id)) return o;
  }
  return undefined;
}

/** La regola può scattare adesso (limiti e condizione)? */
export function ruleReady(state: GameState, owner: RaceRacer, def: CustomBabboDef, i: number, rule: CustomRule, ctx: RuleCtx): boolean {
  // Chi ha copiato una regola di copia non può usarla per cambiare ancora potere.
  if ((rule.effect === 'copy' || rule.effect === 'copyMore') && owner.babboId === 'copione') return false;
  const key = ruleKey(def, i);
  if (rule.limit === 'perRace' && (owner.mem.uses[key] ?? 0) >= (rule.limitCount ?? 1)) return false;
  if (rule.limit === 'perRound' && owner.mem.lastRound[key] === race(state).round) return false;
  if (rule.per && scaleCount(state, owner, rule) === 0) return false;
  const start = partOf(def, i).start;
  return condOk(state, owner, rule, usesFired(rule) ? { ...ctx, fired: (n) => n > 0 && owner.mem.fired?.[ruleKey(def, start + n - 1)] === true } : ctx);
}

/** Moltiplicatore "per ogni…" visto dal Babbo che ha il potere (1 se la regola non lo usa). */
export function scaleCount(state: GameState, owner: RaceRacer, rule: CustomRule): number {
  if (!rule.per) return 1;
  const others = activeRacers(state).filter((o) => o.id !== owner.id);
  switch (rule.per) {
    case 'othersOnCell':
      return owner.pos > 0 ? others.filter((o) => o.pos === owner.pos).length : 0;
    case 'othersAhead':
      return others.filter((o) => o.pos > owner.pos).length;
    case 'othersBehind':
      return others.filter((o) => o.pos < owner.pos).length;
    case 'ownPoints':
      return playerTotal(state, owner.ownerId);
  }
}

export function consumeRule(state: GameState, owner: RaceRacer, def: CustomBabboDef, i: number, rule: CustomRule): void {
  const key = ruleKey(def, i);
  if (rule.limit === 'perRace') owner.mem.uses[key] = (owner.mem.uses[key] ?? 0) + 1;
  if (rule.limit === 'perRound') owner.mem.lastRound[key] = race(state).round;
  if (def.rules.some(usesFired)) owner.mem.fired = { ...owner.mem.fired, [key]: true };
}

function byPriority(state: GameState, list: RaceRacer[]): RaceRacer[] {
  const order = priorityOrder(state).map((x) => x.id);
  return list.slice().sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
}

/** Bersagli della regola; per "a sua scelta" restituisce i candidati. */
export function ruleTargets(state: GameState, owner: RaceRacer, rule: CustomRule, ctx: RuleCtx): RaceRacer[] {
  const found = targetsOf(state, owner, rule, ctx);
  return rule.effect === 'copy' || rule.effect === 'copyMore' ? found.filter((t) => copyablePower(owner, t) !== null) : found;
}

function targetsOf(state: GameState, owner: RaceRacer, rule: CustomRule, ctx: RuleCtx): RaceRacer[] {
  const others = byPriority(state, othersOf(state, owner, ctx));
  const range = rule.range ?? 3;
  const pickBy = (list: RaceRacer[], better: (a: RaceRacer, b: RaceRacer) => boolean): RaceRacer[] => {
    let best: RaceRacer | null = null;
    for (const o of list) if (!best || better(o, best)) best = o;
    return best ? [best] : [];
  };
  switch (rule.who) {
    case 'self':
      return [owner];
    case 'trigger':
      // Si può copiare chi è appena stato eliminato e seguire chi è appena arrivato.
      return ctx.other && (isActive(ctx.other) || rule.effect === 'copy' || rule.effect === 'follow') && ctx.other.id !== owner.id ? [ctx.other] : [];
    case 'chosen':
    case 'allOthers':
      return others;
    case 'sameCell':
    case 'chosenHere':
      return owner.pos > 0 ? others.filter((o) => o.pos === owner.pos) : [];
    case 'aheadWithin':
      return others.filter((o) => o.pos > owner.pos && o.pos <= owner.pos + range);
    case 'behindWithin':
      return others.filter((o) => o.pos < owner.pos && o.pos >= owner.pos - range);
    case 'leader':
      return pickBy(others, (a, b) => a.pos > b.pos);
    case 'last':
      return pickBy(others, (a, b) => a.pos < b.pos);
    case 'nearestAhead':
      return pickBy(
        others.filter((o) => o.pos > owner.pos),
        (a, b) => a.pos < b.pos,
      );
    case 'nearestBehind':
      return pickBy(
        others.filter((o) => o.pos < owner.pos),
        (a, b) => a.pos > b.pos,
      );
    case 'allLast':
    case 'allLeaders': {
      const all = byPriority(state, activeRacers(state));
      if (all.length === 0) return [];
      const ps = all.map((o) => o.pos);
      const edge = rule.who === 'allLast' ? Math.min(...ps) : Math.max(...ps);
      return all.filter((o) => o.pos === edge);
    }
    case 'chosenNear':
      return others.filter((o) => near(owner, o, range));
    case 'pairCell':
      return others.filter((o) => o.pos > 0 && o.pos !== owner.pos && others.filter((x) => x.pos === o.pos).length === 2);
    case 'bonded':
      return others.filter((o) => o.id === owner.mem.bond);
    case 'aheadRoll': // il dado si tira quando la regola si applica: vedi ruleEffects
      return others.filter((o) => o.pos > owner.pos && o.pos <= owner.pos + 6);
    case 'same': // risolto da secondEffects
    case 'drawnOne': // questi non sono in pista: vedi l'effetto «copy»
    case 'drawnThree':
    case 'lastWinner':
      return [];
  }
}

/** Effetti che hanno bisogno di almeno un bersaglio per avere senso. */
export function needsTargets(rule: CustomRule): boolean {
  return TARGETED.includes(rule.effect) && rule.who !== 'self' && !OFF_TRACK.includes(rule.who);
}

/** Senza bersagli la regola non può fare nulla (nemmeno il suo «se non può»). */
export function lacksTargets(rule: CustomRule, targets: RaceRacer[]): boolean {
  return needsTargets(rule) && targets.length === 0 && rule.link !== 'else';
}

export function customSrc(owner: RaceRacer, def: CustomBabboDef): Src {
  return { kind: 'ability', racerId: owner.id, abilityId: def.id, text: def.power };
}

interface EffectOpts {
  /** Gli effetti valgono solo se i bersagli sono ancora dove erano (reazioni agli arrivi). */
  snapshot?: boolean;
  /** I punti valgono solo se questo Babbo è ancora su questa casella. */
  pointsIf?: { racerId: string; pos: number };
  /** Contesto della regola, per i bersagli del secondo effetto. */
  ctx?: RuleCtx;
}

/** Effetti generati da una regola, compreso l'eventuale secondo effetto collegato. */
export function ruleEffects(
  state: GameState,
  owner: RaceRacer,
  def: CustomBabboDef,
  rule: CustomRule,
  targets: RaceRacer[],
  opts: EffectOpts = {},
): Effect[] {
  if (rule.who === 'aheadRoll') {
    const run = (st: GameState): Effect[] => {
      const reach = drawDie(st);
      log(st, 'ability', `${racerLabel(st, owner)} tira ${reach}: colpisce fino a ${reach} ${reach === 1 ? 'casella' : 'caselle'} davanti («${def.power}»).`, { racerId: owner.id, abilityId: def.id });
      const near: CustomRule = { ...rule, who: 'aheadWithin', range: reach };
      const hit = ruleTargets(st, owner, near, opts.ctx ?? {});
      return lacksTargets(near, hit) ? [] : ruleEffects(st, owner, def, near, hit, opts);
    };
    return [{ t: 'lazy', run }];
  }
  if (rule.link !== 'and' && rule.link !== 'else') return firstEffects(state, owner, def, rule, targets, opts);
  const seen = targets.map((t) => t.pos);
  // Si decide quando tocca all'effetto: nel frattempo punti e posizioni possono essere cambiati.
  return [{ t: 'lazy', run: (st) => linkedEffects(st, owner, def, rule, opts.snapshot ? targets.filter((t, k) => t.pos === seen[k]) : targets, targets.length > 0, opts) }];
}

function linkedEffects(state: GameState, owner: RaceRacer, def: CustomBabboDef, rule: CustomRule, targets: RaceRacer[], had: boolean, opts: EffectOpts): Effect[] {
  if (had && targets.length === 0) return []; // i bersagli se ne sono già andati
  if (rule.link === 'and') {
    const first = firstEffects(state, owner, def, rule, targets, opts);
    const second = secondEffects(owner, def, rule, targets, opts);
    // Chiusa la gara non succede più nulla: il secondo effetto passa avanti.
    return rule.effect === 'endRace' ? [...second, ...first] : [...first, ...second];
  }
  const outcome = targets.map((t) => feasible(state, owner, rule, t));
  const ok = targets.filter((_, k) => outcome[k] === 'yes');
  const failed = targets.filter((_, k) => outcome[k] === 'no');
  const first = ok.length > 0 ? firstEffects(state, owner, def, rule, ok, opts) : [];
  const instead = rule.who2 === 'same' ? failed.length > 0 : ok.length === 0 && (failed.length > 0 || targets.length === 0);
  return instead ? [...first, ...secondEffects(owner, def, rule, failed, opts)] : first;
}

/** Il primo effetto può riuscire su questo bersaglio? 'exempt': non lo riguarda (compagni di squadra). */
function feasible(state: GameState, owner: RaceRacer, rule: CustomRule, t: RaceRacer): 'yes' | 'no' | 'exempt' {
  const yes = (b: boolean) => (b ? 'yes' : 'no');
  switch (rule.effect) {
    case 'losePoints':
    case 'steal':
      return t.ownerId === owner.ownerId ? 'exempt' : yes(playerTotal(state, t.ownerId) > 0);
    case 'points':
      return yes((rule.amount ?? 0) > 0 || playerTotal(state, owner.ownerId) > 0);
    case 'trip':
      return yes(!t.tripped);
    case 'move':
      return yes((rule.amount ?? 0) > 0 || t.pos > 0);
    case 'warpToStart':
      return yes(t.pos > 0);
    case 'warpToMe':
    case 'warpToTarget':
    case 'swap':
      return yes(t.pos !== owner.pos);
    default:
      return 'yes';
  }
}

/** Secondo effetto di una regola; `same` sono i Babbi colpiti (o mancati) dal primo. */
export function secondEffects(owner: RaceRacer, def: CustomBabboDef, rule: CustomRule, same: RaceRacer[], opts: EffectOpts = {}): Effect[] {
  if (!rule.link) return [];
  const second = secondRule(rule);
  return [
    {
      t: 'lazy',
      run: (st) => {
        // Chi è già arrivato può ancora prendere o togliere punti, non spostare gli altri accanto a sé.
        if (owner.status === 'finished' && ['warpToMe', 'warpToTarget', 'swap'].includes(second.effect)) return [];
        if (second.who === 'aheadRoll') return ruleEffects(st, owner, def, second, [], opts);
        const targets = second.who === 'same' ? same.filter((t) => isActive(t) || second.effect === 'copy') : ruleTargets(st, owner, second, opts.ctx ?? {});
        return needsTargets(second) && targets.length === 0 ? [] : firstEffects(st, owner, def, second, targets, { ctx: opts.ctx });
      },
    },
  ];
}

/** Effetti di movimento, inciampo e punti di un singolo effetto. */
function firstEffects(
  state: GameState,
  owner: RaceRacer,
  def: CustomBabboDef,
  rule: CustomRule,
  targets: RaceRacer[],
  opts: EffectOpts = {},
): Effect[] {
  const src = customSrc(owner, def);
  const at = (t: RaceRacer) => (opts.snapshot ? t.pos : undefined);
  const k = scaleCount(state, owner, rule);
  if (k === 0) return [];
  const amount = (rule.amount ?? 1) * k;
  switch (rule.effect) {
    case 'move':
      return targets.map((t) => ({ t: 'move', racerId: t.id, delta: amount, src, ifAt: at(t) }) as Effect);
    case 'trip':
      return targets.map((t) => ({ t: 'trip', racerId: t.id, src, ifAt: at(t) }) as Effect);
    case 'points':
      return [{ t: 'points', playerId: owner.ownerId, delta: amount, racerId: owner.id, src, ifRacerAt: opts.pointsIf }];
    case 'warpToMe':
      return targets.map((t) => ({ t: 'warp', racerId: t.id, to: owner.pos, src, ifAt: at(t) }) as Effect);
    case 'warpToStart':
      return targets.map((t) => ({ t: 'warp', racerId: t.id, to: 0, src, ifAt: at(t) }) as Effect);
    case 'warpToTarget':
      return targets.length ? [{ t: 'warp', racerId: owner.id, to: targets[0].pos, src, ifAt: at(owner) }] : [];
    case 'swap':
      return targets.length ? [{ t: 'swap', a: owner.id, b: targets[0].id, src }] : [];
    case 'extraTurn':
      return [{ t: 'extra', racerId: owner.id, src }];
    case 'endRace':
      return [{ t: 'finale', racerId: owner.id, src }];
    case 'losePoints': {
      // Una volta per giocatore colpito, mai il proprio.
      const players = [...new Set(targets.map((t) => t.ownerId))].filter((p) => p !== owner.ownerId);
      return players.map((p) => ({ t: 'points', playerId: p, delta: -amount, racerId: owner.id, src, ifRacerAt: opts.pointsIf }) as Effect);
    }
    case 'steal':
      return targets.length && targets[0].ownerId !== owner.ownerId
        ? [{ t: 'steal', from: targets[0].ownerId, to: owner.ownerId, amount, racerId: owner.id, src }]
        : [];
    case 'eliminate':
      return targets.map((t) => ({ t: 'out', racerId: t.id, src, ifAt: at(t) }) as Effect);
    case 'copy': {
      if (rule.who === 'drawnOne') return [{ t: 'copy', racerId: owner.id, src }];
      const power = rule.who === 'lastWinner' ? lastWinnerPower(state, owner) : null;
      if (power) return [{ t: 'copy', racerId: owner.id, power, src }];
      return targets.length ? [{ t: 'copy', racerId: owner.id, from: targets[0].id, src }] : [];
    }
    case 'duel': {
      if (targets.length === 0) return [];
      const rival = targets[0];
      const outcome = (won: boolean): Effect[] => [
        ...stakeEffects(rule, won ? owner : rival, won ? rival : owner, src),
        ...(rule.link === (won ? 'win' : 'lose') ? secondEffects(owner, def, rule, [rival], opts) : []),
      ];
      return [{ t: 'duel', racerId: owner.id, rival: rival.id, src, ifAt: at(rival), outcome }];
    }
    case 'takePlace':
      return [{ t: 'place', racerId: owner.id, src }];
    case 'copyMore':
      if (rule.who === 'drawnOne') return [{ t: 'copy', racerId: owner.id, more: true, src }];
      return targets.length ? [{ t: 'copy', racerId: owner.id, from: targets[0].id, more: true, src }] : [];
    case 'moveCloser':
      return targets
        .filter((t) => t.pos !== owner.pos)
        .map((t) => ({ t: 'move', racerId: t.id, delta: closer(owner, t, amount), src, ifAt: at(t) }) as Effect);
    case 'warpBehind':
      return targets.length ? [{ t: 'warp', racerId: owner.id, to: Math.max(0, targets[0].pos - 1), src, ifAt: at(owner) }] : [];
    case 'nextTurn':
      return [{ t: 'next', racerId: owner.id, src }];
    case 'swapOwner':
      return targets.length ? [{ t: 'swapOwner', a: owner.id, b: targets[0].id, src }] : [];
    case 'rerun':
      return [{ t: 'rerun', racerId: owner.id, src }];
    case 'moveFace':
      return opts.ctx?.face ? [{ t: 'move', racerId: owner.id, delta: opts.ctx.face, src }] : [];
    case 'match': {
      const outcome = (same: boolean) => (rule.link === (same ? 'win' : 'lose') ? secondEffects(owner, def, rule, [], opts) : []);
      return opts.ctx?.face ? [{ t: 'match', racerId: owner.id, face: opts.ctx.face, src, outcome }] : [];
    }
    case 'mark':
    case 'mount':
      return [
        {
          t: 'lazy',
          run: (st) => {
            if (rule.effect === 'mount') owner.mem.scooters = (owner.mem.scooters ?? 0) + 1;
            log(st, 'ability', `${racerLabel(st, owner)} ${rule.effect === 'mount' ? 'parte in motorino' : 'si trasforma'} («${def.power}»).`, { racerId: owner.id, abilityId: def.id });
            return [];
          },
        },
      ];
    case 'follow': {
      const leader = targets[0];
      const from = owner.pos;
      // Si decide a movimento concluso, comprese le frecce.
      return leader ? [{ t: 'lazy', run: () => (leader.pos > from ? [{ t: 'warp', racerId: owner.id, to: leader.pos, src, ifAt: from }] : []) }] : [];
    }
    default:
      return [];
  }
}

/** Spostamento di `t` verso chi ha il potere, senza superarlo. */
function closer(owner: RaceRacer, t: RaceRacer, n: number): number {
  const gap = owner.pos - t.pos;
  return Math.sign(gap) * Math.min(n, Math.abs(gap));
}

/** Posta del duello. */
function stakeEffects(rule: CustomRule, winner: RaceRacer, loser: RaceRacer, src: Src): Effect[] {
  const n = rule.amount ?? 1;
  switch (rule.stake ?? 'winnerMoves') {
    case 'winnerMoves':
      return [{ t: 'move', racerId: winner.id, delta: n, src }];
    case 'loserBack':
      return [{ t: 'move', racerId: loser.id, delta: -n, src }];
    case 'loserTrips':
      return [{ t: 'trip', racerId: loser.id, src }];
    case 'winnerPoints':
      return [{ t: 'points', playerId: winner.ownerId, delta: n, racerId: winner.id, src }];
    case 'winnerSteals':
      return [{ t: 'steal', from: loser.ownerId, to: winner.ownerId, amount: n, racerId: winner.id, src }];
    case 'loserOut':
      return [{ t: 'out', racerId: loser.id, src }];
    case 'nothing':
      return [];
  }
}

/**
 * Anti-ciclo: durante una stessa catena di effetti ogni reazione personalizzata scatta
 * al massimo una volta per ciascun Babbo coinvolto. Restituisce false se è già scattata.
 */
function firstInChain(state: GameState, owner: RaceRacer, def: CustomBabboDef, i: number, other?: RaceRacer): boolean {
  return onceInChain(state, `${owner.id}#${ruleKey(def, i)}#${other?.id ?? '-'}`);
}

/** Vero la prima volta che la chiave compare nella catena di effetti in corso. */
export function onceInChain(state: GameState, key: string): boolean {
  const rc = race(state);
  if (!rc.chain) return true;
  if (rc.chain[key]) return false;
  rc.chain[key] = true;
  return true;
}

/** Regole automatiche di un certo momento per un Babbo: controlla, consuma e produce gli effetti. */
function autoRules(
  state: GameState,
  owner: RaceRacer,
  trigger: CustomTrigger,
  ctx: RuleCtx,
  opts: EffectOpts & { causedBy?: Src } = {},
): Effect[] {
  const def = customOf(owner);
  if (!def) return [];
  // Un potere non reagisce agli spostamenti che ha causato lui stesso: evita catene infinite.
  if (opts.causedBy && opts.causedBy.abilityId === def.id && opts.causedBy.racerId === owner.id) return [];
  const out: Effect[] = [];
  def.rules.forEach((rule, i) => {
    if (rule.when !== trigger) return;
    if (!ruleReady(state, owner, def, i, rule, ctx)) return;
    const targets = ruleTargets(state, owner, rule, ctx);
    if (lacksTargets(rule, targets)) return;
    if (!firstInChain(state, owner, def, i, ctx.other)) return;
    consumeRule(state, owner, def, i, rule);
    // Una condizione sulla casella guarda la casella d'arrivo: l'effetto vale anche se una
    // freccia ha già spostato il Babbo (altrimenti «si ferma su una scorciatoia» non varrebbe mai).
    const ruleOpts = { ...opts, ctx, ...(hasCellCondition(rule) ? { snapshot: false, pointsIf: undefined } : {}) };
    out.push(...ruleEffects(state, owner, def, rule, targets, ruleOpts));
  });
  return out;
}

function hasCellCondition(rule: CustomRule): boolean {
  return [rule.cond, rule.cond2].some((c) => c !== undefined && c.startsWith('cell'));
}

// ---------- Agganci per abilities.ts ----------

/** Inizio gara: posizioni di partenza (non sono movimenti) e altri effetti da risolvere. */
export function customRaceStart(state: GameState): Effect[] {
  const rc = race(state);
  const track = getTrack(rc.trackId);
  const out: Effect[] = [];
  for (const id of rc.order) {
    const r = rc.racers.find((x) => x.id === id);
    if (!r || !isActive(r)) continue;
    const def = customDefOf(r.babboId);
    if (!def) continue;
    def.rules.forEach((rule, i) => {
      if (rule.when !== 'raceStart' || !ruleReady(state, r, def, i, rule, {})) return;
      consumeRule(state, r, def, i, rule);
      if (rule.effect === 'move') {
        r.pos = Math.max(0, Math.min(track.finishIndex - 1, rule.amount ?? 0));
        log(state, 'ability', `${racerLabel(state, r)} parte dalla casella ${r.pos} («${def.power}»).`, { racerId: r.id, abilityId: def.id });
        return;
      }
      if (rule.effect === 'predictWinner' || rule.who === 'chosen' || rule.who === 'drawnThree') {
        rc.startChoices = [...(rc.startChoices ?? []), { racerId: r.id, rule: i }];
        return;
      }
      out.push(...ruleEffects(state, r, def, rule, ruleTargets(state, r, rule, {})));
    });
  }
  return out;
}

export function customTurnStart(state: GameState, r: RaceRacer): Effect[] {
  return autoRules(state, r, 'turnStart', {});
}

export function customFace(state: GameState, a: RaceRacer, roller: RaceRacer, face: number): Effect[] {
  if (a.id === roller.id) return autoRules(state, a, 'ownFace', { face });
  return autoRules(state, a, 'otherFace', { face, other: roller });
}

export interface CustomMods {
  steps: { abilityId: string; racerId: string; delta: number; text: string }[];
  /** Le caselle occupate non consumano passi. */
  leap: Src | null;
  minDie: { abilityId: string; racerId: string; value: number } | null;
  double: { abilityId: string; racerId: string } | null;
  triple: { abilityId: string; racerId: string } | null;
  maxDie: { abilityId: string; racerId: string; value: number } | null;
  /** Inversioni di marcia: quella del suo potere e quella imposta da un altro Babbo. */
  reverseOwn: Src | null;
  reverseBy: Src | null;
  /** Secondi effetti («e poi…»), da risolvere dopo il movimento. */
  after: Effect[];
  /** Un dado in più da tirare e sommare (una sola volta anche se più regole lo chiedono). */
  extraDie: { abilityId: string; racerId: string } | null;
  /** Un altro Babbo annulla il movimento. */
  cancel: { abilityId: string; racerId: string; text: string } | null;
}

/** Modificatori del movimento col dado: quelli del Babbo che si muove e quelli degli altri. */
export function customMoveMods(state: GameState, r: RaceRacer, turn: TurnState): CustomMods {
  const res: CustomMods = {
    steps: [], minDie: null, double: null, extraDie: null, cancel: null,
    leap: null, triple: null, maxDie: null, reverseOwn: null, reverseBy: null, after: [],
  };
  const cap = (racerId: string, abilityId: string, value: number) => {
    if (!res.maxDie || value < res.maxDie.value) res.maxDie = { abilityId, racerId, value };
  };
  const face = turn.substitute ? null : turn.face;
  const own = customOf(r);
  if (own) {
    own.rules.forEach((rule, i) => {
      if (rule.when !== 'ownMove' || !ruleReady(state, r, own, i, rule, { face })) return;
      consumeRule(state, r, own, i, rule);
      const n = (rule.amount ?? 0) * scaleCount(state, r, rule);
      if (rule.effect === 'steps') res.steps.push({ abilityId: own.id, racerId: r.id, delta: n, text: n > 0 ? `+${n}` : `−${-n}` });
      if (rule.effect === 'minDie' && (!res.minDie || n > res.minDie.value)) res.minDie = { abilityId: own.id, racerId: r.id, value: n };
      if (rule.effect === 'double') res.double = { abilityId: own.id, racerId: r.id };
      if (rule.effect === 'extraDie' && !turn.substitute) res.extraDie = { abilityId: own.id, racerId: r.id };
      if (rule.effect === 'triple') res.triple = { abilityId: own.id, racerId: r.id };
      if (rule.effect === 'maxDie') cap(r.id, own.id, n);
      if (rule.effect === 'reverse') res.reverseOwn = customSrc(r, own);
      if (rule.effect === 'leap') res.leap = customSrc(r, own);
      if (rule.effect === 'cancelMove') res.cancel ??= { abilityId: own.id, racerId: r.id, text: `${racerLabel(state, r)} rinuncia al movimento` };
      res.after.push(...secondEffects(r, own, rule, [], { ctx: { face } }));
    });
  }
  for (const a of priorityOrder(state)) {
    if (a.id === r.id) continue;
    const def = customOf(a);
    if (!def) continue;
    def.rules.forEach((rule, i) => {
      if (rule.when !== 'othersMove') return;
      if (rule.effect === 'cancelMove' && res.cancel) return;
      if (!ruleReady(state, a, def, i, rule, { face, other: r })) return;
      consumeRule(state, a, def, i, rule);
      res.after.push(...secondEffects(a, def, rule, [r], { ctx: { face, other: r } }));
      if (rule.effect === 'maxDie') cap(a.id, def.id, rule.amount ?? 3);
      if (rule.effect === 'reverse') res.reverseBy ??= customSrc(a, def);
      if (rule.effect === 'cancelMove') {
        res.cancel = { abilityId: def.id, racerId: a.id, text: `${racerLabel(state, a)} annulla il movimento di ${racerLabel(state, r)}` };
        return;
      }
      if (rule.effect !== 'steps') return;
      const n = (rule.amount ?? 0) * scaleCount(state, a, rule);
      res.steps.push({ abilityId: def.id, racerId: a.id, delta: n, text: `${n > 0 ? '+' : '−'}${Math.abs(n)} da ${racerLabel(state, a)}` });
    });
  }
  return res;
}

/** Arrivo di `mover` sulla casella `at`, visto dal Babbo `a`. */
export function customArrival(state: GameState, a: RaceRacer, mover: RaceRacer, at: number, src: Src): Effect[] {
  if (a.id === mover.id) return autoRules(state, a, 'stops', {}, { snapshot: true, pointsIf: { racerId: a.id, pos: at }, causedBy: src });
  const opts = { snapshot: true, pointsIf: { racerId: mover.id, pos: at }, causedBy: src };
  const here = a.pos === at && at > 0 ? autoRules(state, a, 'otherStopsHere', { other: mover }, opts) : [];
  return [...here, ...autoRules(state, a, 'otherStops', { other: mover }, opts)];
}

/** `mover` ha sorpassato `o`. */
export function customPass(state: GameState, mover: RaceRacer, o: RaceRacer, src: Src): Effect[] {
  return [
    ...autoRules(state, o, 'passed', { other: mover }, { causedBy: src }),
    ...autoRules(state, mover, 'passes', { other: o }, { causedBy: src }),
  ];
}

/** Il movimento del turno di `mover` ha sorpassato almeno un Babbo. */
export function customMainPass(state: GameState, mover: RaceRacer): Effect[] {
  return autoRules(state, mover, 'mainPasses', {});
}

/** `mover` è partito dalla casella dove si trova `a`. */
export function customLeave(state: GameState, a: RaceRacer, mover: RaceRacer, src: Src): Effect[] {
  return autoRules(state, a, 'otherLeaves', { other: mover }, { causedBy: src });
}

/** `mover` ha finito il turno. */
export function customOtherTurnEnd(state: GameState, mover: RaceRacer): Effect[] {
  return priorityOrder(state).flatMap((a) => (a.id === mover.id ? [] : autoRules(state, a, 'otherTurnEnd', { other: mover })));
}

/** Il Babbo inciampato può muoversi lo stesso? */
export function customSlide(state: GameState, r: RaceRacer): boolean {
  const def = customOf(r);
  const i = def ? def.rules.findIndex((rule, k) => rule.when === 'trippedTurn' && ruleReady(state, r, def, k, rule, {})) : -1;
  if (!def || i < 0) return false;
  consumeRule(state, r, def, i, def.rules[i]);
  log(state, 'ability', `${racerLabel(state, r)} si rialza e si muove lo stesso («${def.power}»).`, { racerId: r.id, abilityId: def.id });
  return true;
}

/**
 * Regole «quando scatta il potere di un altro»: si leggono le nuove voci di cronaca, una volta per
 * potere e per passo del turno. Ciò che ne deriva non conta, o due Babbi così si rincorrerebbero.
 */
export function customPowerSeen(state: GameState): Effect[] {
  const rc = race(state);
  const listeners = priorityOrder(state).filter((a) => customOf(a)?.rules.some((x) => x.when === 'otherPower'));
  if (listeners.length === 0) return [];
  const seen = rc.powerSeen;
  rc.powerSeen = state.nextLogId;
  if (seen === undefined || seen === state.nextLogId) return [];
  const fired = new Map<string, RaceRacer>();
  for (const l of state.log) {
    if (l.id <= seen || !l.abilityId) continue;
    const id = l.abilityId;
    const owners = rc.racers.filter((r) => r.babboId === id || r.copied === id || r.copiedMore?.includes(id));
    const by = owners.find((r) => r.id === l.racerId) ?? owners[0];
    if (by) fired.set(`${by.id}#${id}`, by);
  }
  return listeners.flatMap((a) => [...fired.values()].filter((o) => o.id !== a.id).flatMap((other) => autoRules(state, a, 'otherPower', { other })));
}

export function customFinish(state: GameState, a: RaceRacer, finisher: RaceRacer): Effect[] {
  if (a.id === finisher.id) return [];
  return autoRules(state, a, 'otherFinishes', { other: finisher });
}

/** Se il Babbo ha una regola "quando dovrebbe inciampare", l'inciampo è annullato: restituisce gli effetti sostitutivi. */
export function customWouldTrip(state: GameState, r: RaceRacer, src: Src): Effect[] | null {
  return customPrevent(state, r, src, 'wouldTrip', 'non inciampa');
}

/**
 * Se il Babbo ha una regola "quando altri o una casella lo farebbero arretrare", lo spostamento
 * indietro è annullato: restituisce gli effetti sostitutivi. I propri poteri non contano.
 */
export function customWouldGoBack(state: GameState, r: RaceRacer, src: Src): Effect[] | null {
  if (src.racerId === r.id) return null;
  return customPrevent(state, r, src, 'wouldGoBack', 'non arretra');
}

function customPrevent(state: GameState, r: RaceRacer, src: Src, trigger: 'wouldTrip' | 'wouldGoBack', verb: string): Effect[] | null {
  const def = customOf(r);
  if (!def) return null;
  const source = src.racerId ? race(state).racers.find((x) => x.id === src.racerId) : undefined;
  const ctx: RuleCtx = { other: source && source.id !== r.id ? source : undefined };
  for (let i = 0; i < def.rules.length; i++) {
    const rule = def.rules[i];
    if (rule.when !== trigger || !ruleReady(state, r, def, i, rule, ctx)) continue;
    if (!firstInChain(state, r, def, i, ctx.other)) continue;
    const targets = ruleTargets(state, r, rule, ctx);
    consumeRule(state, r, def, i, rule);
    log(state, 'ability', `${racerLabel(state, r)} ${verb} («${def.power}»).`, { racerId: r.id, abilityId: def.id });
    return lacksTargets(rule, targets) ? [] : ruleEffects(state, r, def, rule, targets, { ctx });
  }
  return null;
}

/** Un altro Babbo vieta a `mover` di superare (o di tagliare) il traguardo: il movimento è annullato e valgono questi effetti. */
export function customOvershoot(state: GameState, mover: RaceRacer, trigger: 'otherOvershoots' | 'otherWouldFinish' = 'otherOvershoots'): Effect[] | null {
  for (const a of priorityOrder(state)) {
    const def = a.id !== mover.id ? customOf(a) : null;
    if (!def) continue;
    const ctx: RuleCtx = { other: mover };
    for (let i = 0; i < def.rules.length; i++) {
      const rule = def.rules[i];
      if (rule.when !== trigger || !ruleReady(state, a, def, i, rule, ctx)) continue;
      consumeRule(state, a, def, i, rule);
      log(state, 'ability', `${racerLabel(state, mover)} ${trigger === 'otherOvershoots' ? 'supererebbe' : 'taglierebbe'} il traguardo: resta dov'è («${def.power}»).`, { racerId: a.id, abilityId: def.id });
      // Il divieto vale sempre; il resto una volta per catena, o potrebbe ripetersi all'infinito.
      const targets = ruleTargets(state, a, rule, ctx);
      return firstInChain(state, a, def, i, mover) && !lacksTargets(rule, targets) ? ruleEffects(state, a, def, rule, targets, { ctx }) : [];
    }
  }
  return null;
}

/** Quanti dadi tira il Babbo e come li legge; null se tira normalmente. */
export function customDicePool(state: GameState, r: RaceRacer): { mode: 'rollBest' | 'rollWorst' | 'rollSum' | 'rollPair'; count: number; def: CustomBabboDef; after: Effect[] } | null {
  const def = customOf(r);
  if (!def) return null;
  for (let i = 0; i < def.rules.length; i++) {
    const rule = def.rules[i];
    if (rule.when !== 'rolling' || !ruleReady(state, r, def, i, rule, {})) continue;
    if (rule.effect !== 'rollBest' && rule.effect !== 'rollWorst' && rule.effect !== 'rollSum' && rule.effect !== 'rollPair') continue;
    consumeRule(state, r, def, i, rule);
    return { mode: rule.effect, count: rule.amount ?? 2, def, after: secondEffects(r, def, rule, []) };
  }
  return null;
}

/** Regole che fanno ritirare il dado a `roller`: ognuna può scattare una volta per tiro. */
export function customForcedRerolls(state: GameState, roller: RaceRacer, face: () => number, reroll: (a: RaceRacer, def: CustomBabboDef, after: Effect[]) => boolean): void {
  for (const a of priorityOrder(state)) {
    const def = a.id !== roller.id ? customOf(a) : null;
    if (!def) continue;
    for (let i = 0; i < def.rules.length; i++) {
      const rule = def.rules[i];
      const ctx: RuleCtx = { other: roller, face: face() };
      if (rule.when !== 'otherRolled' || rule.effect !== 'forceReroll' || rule.optional || !ruleReady(state, a, def, i, rule, ctx)) continue;
      consumeRule(state, a, def, i, rule);
      if (!reroll(a, def, secondEffects(a, def, rule, [roller], { ctx }))) return;
    }
  }
}

/** Primo ritiro da proporre: offerto a chi ha tirato, o a scelta di chi ha il potere. Uno per regola e per turno. */
export function customOffer(state: GameState, roller: RaceRacer, turn: TurnState): { owner: RaceRacer; def: CustomBabboDef; index: number; rule: CustomRule; key: string } | null {
  for (const owner of priorityOrder(state)) {
    const def = owner.id !== roller.id ? customOf(owner) : null;
    for (const [index, rule] of (def?.rules ?? []).entries()) {
      const key = `${owner.id}#${index}`;
      if (!def || rule.when !== 'otherRolled' || (rule.effect === 'forceReroll' && !rule.optional) || turn.offers?.includes(key)) continue;
      if (ruleReady(state, owner, def, index, rule, { other: roller, face: turn.face })) return { owner, def, index, rule, key };
    }
  }
  return null;
}

/** Fine gara: premi e perdite, anche per chi è già arrivato. */
export function customRaceEnd(state: GameState, r: RaceRacer): Effect[] {
  const def = rulesOf(r);
  if (!def) return [];
  const ctx: RuleCtx = { final: true };
  return def.rules.flatMap((rule, i) =>
    rule.when === 'raceEnd' && (r.status !== 'out' || rule.effect === 'rerun') && ruleReady(state, r, def, i, rule, ctx) ? ruleEffects(state, r, def, rule, ruleTargets(state, r, rule, ctx), { ctx }) : [],
  );
}

/** Regole "al posto del tiro" utilizzabili adesso. */
export function substituteRules(state: GameState, r: RaceRacer): { index: number; rule: CustomRule; def: CustomBabboDef }[] {
  const def = customOf(r);
  if (!def) return [];
  const out: { index: number; rule: CustomRule; def: CustomBabboDef }[] = [];
  def.rules.forEach((rule, i) => {
    if (rule.when !== 'insteadOfRoll' || !ruleReady(state, r, def, i, rule, {})) return;
    if (needsTargets(rule) && ruleTargets(state, r, rule, {}).length === 0) return;
    out.push({ index: i, rule, def });
  });
  return out;
}

// ---------- Valutazione per le CPU ----------

/** Stima grossolana del vantaggio di una regola per il suo proprietario (in "caselle"). */
export function ruleValue(owner: RaceRacer, rule: CustomRule, targets: RaceRacer[], state?: GameState): number {
  if (!rule.link || !state) return effectValue(owner, rule, targets, state);
  if (rule.link === 'and') return effectValue(owner, rule, targets, state) + secondValue(state, owner, rule, targets);
  if (rule.link === 'win' || rule.link === 'lose') {
    const p = rule.link === 'win' ? winChance(rule.effect) : 1 - winChance(rule.effect);
    return effectValue(owner, rule, targets, state) + p * secondValue(state, owner, rule, targets);
  }
  const split = (want: string) => targets.filter((t) => feasible(state, owner, rule, t) === want);
  const ok = split('yes');
  const instead = rule.who2 === 'same' || ok.length === 0 ? secondValue(state, owner, rule, split('no')) : 0;
  return (ok.length > 0 ? effectValue(owner, rule, ok, state) : 0) + instead;
}

/** Valore del solo secondo effetto. */
export function secondValue(state: GameState, owner: RaceRacer, rule: CustomRule, same: RaceRacer[]): number {
  if (!rule.link) return 0;
  const second = secondRule(rule);
  return effectValue(owner, second, second.who === 'same' ? same : ruleTargets(state, owner, second, {}), state);
}

/** Probabilità di vincere un duello (a pari vince chi sfida) o di indovinare. */
function winChance(effect: CustomEffect): number {
  return effect === 'duel' ? 21 / 36 : effect === 'guessFace' || effect === 'match' ? 1 / 6 : 0.5;
}

/** Quanto costa a un Babbo essere eliminato: di più se è già avanti. */
function outCost(r: RaceRacer): number {
  return 8 + r.pos / 2;
}

function effectValue(owner: RaceRacer, rule: CustomRule, targets: RaceRacer[], state?: GameState): number {
  const k = state ? scaleCount(state, owner, rule) : 1;
  const amount = (rule.amount ?? 0) * k;
  // Punti tolti: contano solo quelli che il giocatore colpito ha davvero.
  const takeable = (playerId: string) => Math.min(amount, state ? playerTotal(state, playerId) : amount);
  const side = (t: RaceRacer) => (t.id === owner.id ? 1 : t.ownerId === owner.ownerId ? 0.5 : -1);
  switch (rule.effect) {
    case 'move':
      return targets.reduce((s, t) => s + side(t) * amount, 0);
    case 'trip':
      return targets.reduce((s, t) => s - side(t) * 3.5, 0);
    case 'points':
      return amount * 3;
    case 'warpToMe':
      return targets.reduce((s, t) => s + side(t) * (owner.pos - t.pos), 0);
    case 'warpToStart':
      return targets.reduce((s, t) => s - side(t) * t.pos, 0);
    case 'warpToTarget':
      return targets.length ? targets[0].pos - owner.pos : 0;
    case 'swap':
      return targets.length ? targets[0].pos - owner.pos + side(targets[0]) * (owner.pos - targets[0].pos) : 0;
    case 'extraTurn':
      return 3.5;
    case 'walk':
      return amount;
    case 'endRace':
      // Conviene a chi è indietro, non a chi può ancora vincere.
      return state && activeRacers(state).some((o) => o.pos >= owner.pos + 6) ? 4 : -6;
    case 'losePoints': {
      const players = [...new Set(targets.map((t) => t.ownerId))].filter((p) => p !== owner.ownerId);
      return players.reduce((s, p) => s + takeable(p) * 3, 0);
    }
    case 'steal':
      return targets.length && targets[0].ownerId !== owner.ownerId ? takeable(targets[0].ownerId) * 6 : 0;
    case 'eliminate':
      return targets.reduce((s, t) => s - side(t) * outCost(t), 0);
    case 'takePlace':
      return 15;
    case 'moveCloser':
      return targets.reduce((s, t) => s + side(t) * closer(owner, t, amount), 0);
    case 'warpBehind':
      return targets.length ? targets[0].pos - 1 - owner.pos : 0;
    case 'nextTurn':
    case 'moveFace':
      return 3.5;
    case 'bluff':
      return 4;
    case 'mark':
      return 1;
    case 'swapOwner':
      // Conviene prendersi un Babbo più avanti o più forte.
      return targets.length && targets[0].ownerId !== owner.ownerId
        ? targets[0].pos - owner.pos + (getBabbo(targets[0].babboId).rating - getBabbo(owner.babboId).rating) / 2
        : 0;
    case 'copyMore':
      return OFF_TRACK.includes(rule.who) || targets.length ? 4 : 0;
    case 'copy': {
      // Cambiare conviene solo se il potere nuovo è più forte di quello che ha già copiato.
      const now = owner.copied ? getBabbo(owner.copied).rating : 0;
      const power = targets.length ? copyablePower(owner, targets[0]) : null;
      if (OFF_TRACK.includes(rule.who)) return 5 - now;
      return power && power !== owner.copied ? getBabbo(power).rating - now : 0;
    }
    case 'duel': {
      if (targets.length === 0) return 0;
      const rival = targets[0];
      const p = winChance('duel');
      // Valore per il vincitore / per il perdente, dal loro punto di vista.
      const n = rule.amount ?? 1;
      const both = (gain: (r: RaceRacer) => number, winner: boolean) => {
        const mine = gain(owner) * (winner ? p : 1 - p);
        return mine + side(rival) * gain(rival) * (winner ? 1 - p : p);
      };
      switch (rule.stake ?? 'winnerMoves') {
        case 'winnerMoves':
          return both(() => n, true);
        case 'loserBack':
          return both((r) => -Math.min(n, r.pos), false);
        case 'loserTrips':
          return both((r) => (r.tripped ? 0 : -3.5), false);
        case 'winnerPoints':
          return both(() => n * 3, true);
        case 'winnerSteals':
          return rival.ownerId === owner.ownerId ? 0 : (p * takeable(rival.ownerId) - (1 - p) * takeable(owner.ownerId)) * 6;
        case 'loserOut':
          return both((r) => -outCost(r), false);
        default:
          return 0;
      }
    }
    default:
      return 0;
  }
}
