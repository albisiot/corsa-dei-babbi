// Poteri personalizzati: regole a blocchi "quando / se / chi / cosa" create nell'editor
// e interpretate dal motore. Qui stanno il vocabolario dei blocchi, la validazione,
// la descrizione automatica in italiano e gli agganci usati da abilities.ts e race.ts.
import type { Effect, Src } from './abilities';
import { customDefOf, isBuiltInBabbo, setGameBabbi } from './babbi';
import { abilityOf, activeRacers, isActive, log, playerTotal, priorityOrder, race, racerLabel } from './core';
import { cellAt, getTrack } from './tracks';
import type {
  BabboLook,
  Category,
  CustomBabboDef,
  CustomCondition,
  CustomEffect,
  CustomRule,
  CustomScale,
  CustomTarget,
  CustomTrigger,
  GameState,
  RaceRacer,
  TurnState,
} from './types';

// ---------- Vocabolario ----------

export type TriggerKind = 'setup' | 'reaction' | 'ownTurn' | 'substitute' | 'dice' | 'modifier' | 'prevent';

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
  { id: 'otherFinishes', label: 'Quando un altro Babbo taglia il traguardo', kind: 'reaction', other: false, face: false },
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
  needs?: 'face' | 'other';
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
];

const TARGET_BY_ID = new Map(TARGETS.map((t) => [t.id, t]));

export interface EffectInfo {
  id: CustomEffect;
  label: string;
  amount?: NumberSpec;
}

export const EFFECTS: EffectInfo[] = [
  { id: 'move', label: 'avanza o arretra', amount: { min: -6, max: 6, def: 1, noZero: true } },
  { id: 'trip', label: 'inciampa (salta il prossimo movimento)' },
  { id: 'points', label: 'punti per il suo giocatore', amount: { min: -3, max: 3, def: 1, noZero: true } },
  { id: 'warpToMe', label: 'viene teletrasportato sulla sua casella' },
  { id: 'warpToTarget', label: 'lui si teletrasporta dove si trova il bersaglio' },
  { id: 'warpToStart', label: 'torna alla partenza' },
  { id: 'swap', label: 'scambia posizione con il bersaglio' },
  { id: 'extraTurn', label: 'gioca un turno extra' },
  { id: 'losePoints', label: 'il giocatore del bersaglio perde punti', amount: { min: 1, max: 3, def: 1 } },
  { id: 'steal', label: 'ruba punti al giocatore del bersaglio', amount: { min: 1, max: 3, def: 1 } },
  { id: 'steps', label: 'passi in più o in meno', amount: { min: -4, max: 4, def: 1, noZero: true } },
  { id: 'minDie', label: 'il dado vale almeno N', amount: { min: 2, max: 6, def: 3 } },
  { id: 'double', label: 'passi raddoppiati' },
  { id: 'extraDie', label: 'tira un altro dado e somma i passi' },
  { id: 'cancelMove', label: 'non si muove (movimento annullato)' },
  { id: 'doubleDie', label: 'può raddoppiare il dado' },
  { id: 'reroll', label: 'può ritirare il dado' },
  { id: 'flip', label: 'può capovolgere il dado (7 meno il tiro)' },
  { id: 'setFace', label: 'può trasformare il dado in N', amount: { min: 1, max: 6, def: 6 } },
  { id: 'none', label: "nient'altro" },
];

const EFFECT_BY_ID = new Map(EFFECTS.map((e) => [e.id, e]));

export interface ScaleInfo {
  id: CustomScale;
  label: string;
}

export const SCALES: ScaleInfo[] = [
  { id: 'othersOnCell', label: 'per ogni altro Babbo sulla sua casella' },
  { id: 'othersAhead', label: 'per ogni Babbo davanti a lui' },
  { id: 'othersBehind', label: 'per ogni Babbo dietro di lui' },
];

const SCALE_BY_ID = new Map(SCALES.map((x) => [x.id, x]));
const SCALABLE: CustomEffect[] = ['move', 'points', 'losePoints', 'steal', 'steps'];

/** La quantità della regola può valere "per ogni…"? */
export function scaleAllowed(rule: Pick<CustomRule, 'when' | 'effect'>): boolean {
  return rule.when !== 'raceStart' && SCALABLE.includes(rule.effect);
}

/** Per la casella di partenza: "parte dalla casella N". */
const START_SPEC: NumberSpec = { min: 1, max: 10, def: 3 };

export const CATEGORIES: Category[] = ['velocità', 'dadi', 'controllo', 'reazioni', 'punti', 'turno', 'copia'];

export const MAX_RULES = 3;

// ---------- Combinazioni ammesse ----------

const REACTION_EFFECTS: CustomEffect[] = [
  'move', 'trip', 'points', 'losePoints', 'steal', 'warpToMe', 'warpToTarget', 'warpToStart', 'swap', 'extraTurn',
];

export function allowedConditions(when: CustomTrigger): CustomCondition[] {
  const t = triggerInfo(when);
  if (t.kind === 'setup') return ['always'];
  return CONDITIONS.filter((c) => (c.needs === 'face' ? t.face : c.needs === 'other' ? t.other : true)).map((c) => c.id);
}

export function allowedEffects(when: CustomTrigger): CustomEffect[] {
  const t = triggerInfo(when);
  switch (t.kind) {
    case 'setup':
      return ['move', 'trip', 'points'];
    case 'substitute':
      return ['move', 'trip', 'points', 'losePoints', 'steal', 'warpToMe', 'warpToTarget', 'warpToStart', 'swap'];
    case 'dice':
      return ['reroll', 'flip', 'setFace', 'doubleDie'];
    case 'modifier':
      return when === 'ownMove' ? ['steps', 'minDie', 'double', 'extraDie'] : ['steps', 'cancelMove'];
    case 'prevent':
      return ['none', 'move', 'trip', 'points', 'losePoints', 'steal', 'warpToMe', 'warpToTarget', 'warpToStart', 'swap'];
    default:
      return REACTION_EFFECTS;
  }
}

export function allowedTargets(when: CustomTrigger, effect: CustomEffect): CustomTarget[] {
  const t = triggerInfo(when);
  if (when === 'othersMove') return ['trigger'];
  if (['points', 'extraTurn', 'steps', 'minDie', 'double', 'extraDie', 'reroll', 'flip', 'setFace', 'doubleDie', 'none'].includes(effect)) {
    return ['self'];
  }
  if (t.kind === 'setup') return effect === 'trip' ? ['self', 'allOthers'] : ['self'];
  const canChoose = t.kind === 'ownTurn' || t.kind === 'substitute';
  const all: CustomTarget[] = [
    'self',
    'trigger',
    'chosen',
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
  ];
  return all.filter((w) => {
    if (w === 'trigger' && !t.other) return false;
    if (w === 'chosen' && !canChoose) return false;
    if (effect === 'warpToTarget' || effect === 'swap' || effect === 'steal') return w !== 'self' && TARGET_BY_ID.get(w)?.single === true;
    if (effect === 'losePoints') return w !== 'self';
    if (effect === 'warpToMe') return w !== 'self' && w !== 'sameCell';
    return true;
  });
}

/** Le regole nel proprio turno possono essere facoltative; dadi e sostituzioni lo sono sempre. */
export function optionalMode(when: CustomTrigger): 'never' | 'choice' | 'always' {
  const k = triggerInfo(when).kind;
  if (k === 'ownTurn') return 'choice';
  if (k === 'substitute' || k === 'dice') return 'always';
  return 'never';
}

export function amountSpec(rule: Pick<CustomRule, 'when' | 'effect' | 'who'>): NumberSpec | null {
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
  const as = amountSpec(rule);
  if (as) rule.amount = clampSpec(input.amount, as);
  if (input.per && SCALE_BY_ID.has(input.per) && scaleAllowed(rule)) rule.per = input.per;
  if (triggerInfo(when).kind === 'dice' && input.selfTrip === true) rule.selfTrip = true;
  const om = optionalMode(when);
  if (om === 'always') rule.optional = true;
  else if (om === 'choice') rule.optional = input.optional === true;
  if (triggerInfo(when).kind !== 'setup') {
    const limit = input.limit === 'perRace' || input.limit === 'perRound' ? input.limit : 'always';
    rule.limit = limit;
    if (effect === 'extraTurn' && limit === 'always') rule.limit = 'perRace';
    if (rule.limit === 'perRace') rule.limitCount = clampSpec(input.limitCount, { min: 1, max: 9, def: 1 });
  }
  return rule;
}

function sameRule(a: CustomRule, b: CustomRule): boolean {
  const keys: (keyof CustomRule)[] = [
    'when', 'cond', 'condValue', 'cond2', 'cond2Value', 'who', 'range', 'effect', 'amount', 'per', 'limit', 'limitCount',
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
  if (cond === 'groupAtLeast') {
    const n = value ?? 2;
    s = n === 1 ? 'se sulla sua casella c’è almeno un altro Babbo' : `se sulla sua casella ci sono almeno ${n} altri Babbi`;
  } else {
    s = s.replace('N', String(value ?? ''));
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

function mainClause(rule: CustomRule): string {
  const n = Math.abs(rule.amount ?? 0);
  const subj = targetText(rule);
  const plural = TARGET_BY_ID.get(rule.who)?.plural === true;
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
    case 'none':
      return '';
  }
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
  const main = mainClause(rule) + (rule.selfTrip ? ', ma poi inciampa' : '');
  if (rule.when === 'wouldTrip' || rule.when === 'wouldGoBack') {
    const verb = rule.when === 'wouldTrip' ? 'non inciampa' : 'non arretra';
    return `${head}, ${verb}${main ? `: invece ${main}` : ''}.${limitText(rule)}`;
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
}

/** Potere personalizzato effettivo del Babbo (anche copiato dal Copione), se attivo. */
export function customOf(r: RaceRacer): CustomBabboDef | null {
  if (!isActive(r)) return null;
  const ab = abilityOf(r);
  return ab ? customDefOf(ab) : null;
}

function ruleKey(def: CustomBabboDef, i: number): string {
  return `${def.id}#${i}`;
}

function condOk(state: GameState, owner: RaceRacer, rule: CustomRule, ctx: RuleCtx): boolean {
  if (!oneCondOk(state, owner, rule.cond, rule.condValue ?? 0, ctx)) return false;
  return !rule.cond2 || oneCondOk(state, owner, rule.cond2, rule.cond2Value ?? 0, ctx);
}

function oneCondOk(state: GameState, owner: RaceRacer, cond: CustomCondition, v: number, ctx: RuleCtx): boolean {
  const others = activeRacers(state).filter((o) => o.id !== owner.id);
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
  }
}

/** La regola può scattare adesso (limiti e condizione)? */
export function ruleReady(state: GameState, owner: RaceRacer, def: CustomBabboDef, i: number, rule: CustomRule, ctx: RuleCtx): boolean {
  const key = ruleKey(def, i);
  if (rule.limit === 'perRace' && (owner.mem.uses[key] ?? 0) >= (rule.limitCount ?? 1)) return false;
  if (rule.limit === 'perRound' && owner.mem.lastRound[key] === race(state).round) return false;
  if (rule.per && scaleCount(state, owner, rule) === 0) return false;
  return condOk(state, owner, rule, ctx);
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
  }
}

export function consumeRule(state: GameState, owner: RaceRacer, def: CustomBabboDef, i: number, rule: CustomRule): void {
  const key = ruleKey(def, i);
  if (rule.limit === 'perRace') owner.mem.uses[key] = (owner.mem.uses[key] ?? 0) + 1;
  if (rule.limit === 'perRound') owner.mem.lastRound[key] = race(state).round;
}

function byPriority(state: GameState, list: RaceRacer[]): RaceRacer[] {
  const order = priorityOrder(state).map((x) => x.id);
  return list.slice().sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
}

/** Bersagli della regola; per "a sua scelta" restituisce i candidati. */
export function ruleTargets(state: GameState, owner: RaceRacer, rule: CustomRule, ctx: RuleCtx): RaceRacer[] {
  const others = byPriority(
    state,
    activeRacers(state).filter((o) => o.id !== owner.id),
  );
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
      return ctx.other && isActive(ctx.other) && ctx.other.id !== owner.id ? [ctx.other] : [];
    case 'chosen':
    case 'allOthers':
      return others;
    case 'sameCell':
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
  }
}

/** Effetti che hanno bisogno di almeno un bersaglio per avere senso. */
export function needsTargets(rule: CustomRule): boolean {
  return ['move', 'trip', 'warpToMe', 'warpToTarget', 'warpToStart', 'swap', 'losePoints', 'steal'].includes(rule.effect) && rule.who !== 'self';
}

export function customSrc(owner: RaceRacer, def: CustomBabboDef): Src {
  return { kind: 'ability', racerId: owner.id, abilityId: def.id, text: def.power };
}

interface EffectOpts {
  /** Gli effetti valgono solo se i bersagli sono ancora dove erano (reazioni agli arrivi). */
  snapshot?: boolean;
  /** I punti valgono solo se questo Babbo è ancora su questa casella. */
  pointsIf?: { racerId: string; pos: number };
}

/** Effetti di movimento, inciampo e punti generati da una regola. */
export function ruleEffects(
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
    case 'losePoints': {
      // Una volta per giocatore colpito, mai il proprio.
      const players = [...new Set(targets.map((t) => t.ownerId))].filter((p) => p !== owner.ownerId);
      return players.map((p) => ({ t: 'points', playerId: p, delta: -amount, racerId: owner.id, src, ifRacerAt: opts.pointsIf }) as Effect);
    }
    case 'steal':
      return targets.length && targets[0].ownerId !== owner.ownerId
        ? [{ t: 'steal', from: targets[0].ownerId, to: owner.ownerId, amount, racerId: owner.id, src }]
        : [];
    default:
      return [];
  }
}

/**
 * Anti-ciclo: durante una stessa catena di effetti ogni reazione personalizzata scatta
 * al massimo una volta per ciascun Babbo coinvolto. Restituisce false se è già scattata.
 */
function firstInChain(state: GameState, owner: RaceRacer, def: CustomBabboDef, i: number, other?: RaceRacer): boolean {
  return onceInChain(state, `${owner.id}#${def.id}#${i}#${other?.id ?? '-'}`);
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
    if (needsTargets(rule) && targets.length === 0) return;
    if (!firstInChain(state, owner, def, i, ctx.other)) return;
    consumeRule(state, owner, def, i, rule);
    // Una condizione sulla casella guarda la casella d'arrivo: l'effetto vale anche se una
    // freccia ha già spostato il Babbo (altrimenti «si ferma su una scorciatoia» non varrebbe mai).
    const ruleOpts = hasCellCondition(rule) ? { ...opts, snapshot: false, pointsIf: undefined } : opts;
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
      if (rule.effect === 'move') {
        r.pos = Math.max(0, Math.min(track.finishIndex - 1, rule.amount ?? 0));
        log(state, 'ability', `${racerLabel(state, r)} parte dalla casella ${r.pos} («${def.power}»).`, { racerId: r.id, abilityId: def.id });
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
  minDie: { abilityId: string; racerId: string; value: number } | null;
  double: { abilityId: string; racerId: string } | null;
  /** Un dado in più da tirare e sommare (una sola volta anche se più regole lo chiedono). */
  extraDie: { abilityId: string; racerId: string } | null;
  /** Un altro Babbo annulla il movimento. */
  cancel: { abilityId: string; racerId: string; text: string } | null;
}

/** Modificatori del movimento col dado: quelli del Babbo che si muove e quelli degli altri. */
export function customMoveMods(state: GameState, r: RaceRacer, turn: TurnState): CustomMods {
  const res: CustomMods = { steps: [], minDie: null, double: null, extraDie: null, cancel: null };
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
  if (a.pos === at && at > 0) {
    return autoRules(state, a, 'otherStopsHere', { other: mover }, { snapshot: true, pointsIf: { racerId: mover.id, pos: at }, causedBy: src });
  }
  return [];
}

/** `mover` ha sorpassato `o`. */
export function customPass(state: GameState, mover: RaceRacer, o: RaceRacer, src: Src): Effect[] {
  return [
    ...autoRules(state, o, 'passed', { other: mover }, { causedBy: src }),
    ...autoRules(state, mover, 'passes', { other: o }, { causedBy: src }),
  ];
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
    return needsTargets(rule) && targets.length === 0 ? [] : ruleEffects(state, r, def, rule, targets);
  }
  return null;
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
    case 'losePoints': {
      const players = [...new Set(targets.map((t) => t.ownerId))].filter((p) => p !== owner.ownerId);
      return players.reduce((s, p) => s + takeable(p) * 3, 0);
    }
    case 'steal':
      return targets.length && targets[0].ownerId !== owner.ownerId ? takeable(targets[0].ownerId) * 6 : 0;
    default:
      return 0;
  }
}
