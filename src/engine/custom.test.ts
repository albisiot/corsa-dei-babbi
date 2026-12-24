import { describe, expect, it } from 'vitest';
import { getBabbo } from './babbi';
import { MAX_RULES, describeRule, normalizeRule, syncGameBabbi, validateCustomBabbo, withAutoText } from './custom';
import { applyCommand, createGame, validateConfig } from './game';
import { botCommand } from './bots';
import { botConfig, runGame } from './simulation';
import { answer, makeRaceState, playTurn, points, pos, racerAt } from './testkit';
import type { CustomBabboDef, CustomRule, GameState } from './types';

const LOOK = { skin: '#f3cfb1', hair: '#6b4a2b', shirt: '#2f6fb3', hat: 'none', beard: 'none', glasses: 'none' } as const;

function babbo(id: string, rules: Partial<CustomRule>[], extra: Partial<CustomBabboDef> = {}): CustomBabboDef {
  return {
    id: `mio-${id}`,
    custom: true,
    name: `Babbo ${id}`,
    power: `Potere ${id}`,
    text: '',
    category: 'velocità',
    rating: 5,
    look: { ...LOOK },
    rules: rules.map((r) => normalizeRule(r)),
    ...extra,
  };
}

function race(b: CustomBabboDef, racers: { babbo: string; pos?: number }[], opts: { dice?: number[]; track?: string; setup?: boolean; places?: number } = {}): GameState {
  return makeRaceState({ racers, custom: [b], ...opts });
}

describe('editor: regole e descrizioni', () => {
  it('normalizeRule corregge le combinazioni non ammesse', () => {
    const r = normalizeRule({ when: 'afterRoll', effect: 'move', who: 'allOthers' });
    expect(r.effect).toBe('reroll');
    expect(r.who).toBe('self');
    expect(r.optional).toBe(true);
    const m = normalizeRule({ when: 'othersMove', effect: 'trip', who: 'self' });
    expect(m.effect).toBe('steps');
    expect(m.who).toBe('trigger');
    const x = normalizeRule({ when: 'turnEnd', effect: 'extraTurn', limit: 'always' });
    expect(x.limit).toBe('perRace');
    const c = normalizeRule({ when: 'turnStart', cond: 'faceIs', effect: 'move', amount: 0 });
    expect(c.cond).toBe('always');
    expect(c.amount).toBe(1);
  });

  it('descrive le regole in italiano', () => {
    expect(describeRule(normalizeRule({ when: 'otherStopsHere', who: 'trigger', effect: 'move', amount: -1 }))).toBe(
      'Quando un altro Babbo si ferma sulla sua casella, quel Babbo arretra di 1.',
    );
    expect(
      describeRule(normalizeRule({ when: 'beforeMove', who: 'chosen', effect: 'trip', optional: true, limit: 'perRace', limitCount: 1 })),
    ).toBe('Nel suo turno, prima di muoversi, se vuole, un Babbo a sua scelta inciampa. Una volta per gara.');
    expect(describeRule(normalizeRule({ when: 'raceStart', effect: 'move', amount: 4 }))).toBe("All'inizio della gara parte dalla casella 4.");
    expect(describeRule(normalizeRule({ when: 'wouldTrip', effect: 'points', amount: 1 }))).toBe(
      'Quando dovrebbe inciampare, non inciampa: invece guadagna 1 punto.',
    );
    expect(describeRule(normalizeRule({ when: 'ownMove', cond: 'isLast', effect: 'steps', amount: 2, limit: 'perRound' }))).toBe(
      'Quando si muove col dado, se è ultimo, fa 2 passi in più. Al massimo una volta per giro.',
    );
    const b = babbo('desc', [{ when: 'ownFace', cond: 'faceIs', condValue: 6, effect: 'points', amount: 2 }]);
    expect(withAutoText(b).text).toBe('Quando tira il dado, se il dado fa 6, guadagna 2 punti.');
    expect(withAutoText({ ...b, text: 'Scritto da me' }).text).toBe('Scritto da me');
  });

  it('validateCustomBabbo accetta un Babbo corretto e segnala gli errori', () => {
    expect(validateCustomBabbo(babbo('ok', [{ when: 'turnStart', effect: 'move', amount: 1 }]))).toEqual([]);
    expect(validateCustomBabbo(null).length).toBeGreaterThan(0);
    expect(validateCustomBabbo({ ...babbo('a', [{}]), id: 'natale' }).join(' ')).toContain('già usato');
    expect(validateCustomBabbo({ ...babbo('b', [{}]), name: '' }).join(' ')).toContain('nome');
    expect(validateCustomBabbo({ ...babbo('c', [{}]), rules: [] }).join(' ')).toContain('regole');
    const bad = babbo('d', [{}]);
    bad.rules = [{ when: 'afterRoll', cond: 'always', who: 'allOthers', effect: 'move', amount: 2, limit: 'always' }];
    expect(validateCustomBabbo(bad).join(' ')).toContain('combinazione');
    expect(validateCustomBabbo({ ...babbo('e', [{}]), look: { ...LOOK, hat: 'corona' } }).join(' ')).toContain('aspetto');
    expect(validateCustomBabbo({ ...babbo('f', [{}]), rules: Array.from({ length: MAX_RULES + 1 }, () => normalizeRule({})) }).join(' ')).toContain('regole');
  });
});

describe('poteri personalizzati in gara', () => {
  it('modificatore del proprio movimento con condizione', () => {
    const b = babbo('ultimo', [{ when: 'ownMove', cond: 'isLast', effect: 'steps', amount: 2 }]);
    let s = race(b, [{ babbo: b.id, pos: 0 }, { babbo: 'pescatore', pos: 5 }], { dice: [3] });
    s = playTurn(s);
    expect(pos(s, 0)).toBe(5);
    let t = race(b, [{ babbo: b.id, pos: 6 }, { babbo: 'pescatore', pos: 5 }], { dice: [3] });
    t = playTurn(t);
    expect(pos(t, 0)).toBe(9);
  });

  it('dado minimo e passi raddoppiati', () => {
    const min = babbo('min', [{ when: 'ownMove', effect: 'minDie', amount: 4 }]);
    let s = race(min, [{ babbo: min.id }, { babbo: 'pescatore', pos: 10 }], { dice: [1] });
    s = playTurn(s);
    expect(pos(s, 0)).toBe(4);
    expect(s.race?.lastFace?.face).toBe(1);
    const dbl = babbo('dbl', [{ when: 'ownMove', effect: 'double' }]);
    let d = race(dbl, [{ babbo: dbl.id }, { babbo: 'pescatore', pos: 10 }], { dice: [3] });
    d = playTurn(d);
    expect(pos(d, 0)).toBe(6);
  });

  it('modifica il movimento degli altri che partono dalla sua casella', () => {
    const b = babbo('freno', [{ when: 'othersMove', cond: 'otherSameCell', effect: 'steps', amount: -2 }]);
    let s = race(b, [{ babbo: 'pescatore', pos: 5 }, { babbo: b.id, pos: 5 }], { dice: [4] });
    s = playTurn(s);
    expect(pos(s, 0)).toBe(7);
    let t = race(b, [{ babbo: 'pescatore', pos: 4 }, { babbo: b.id, pos: 5 }], { dice: [4] });
    t = playTurn(t);
    expect(pos(t, 0)).toBe(8);
  });

  it('reagisce al proprio dado e a quello degli altri', () => {
    const six = babbo('sei', [{ when: 'ownFace', cond: 'faceIs', condValue: 6, effect: 'points', amount: 2 }]);
    let s = race(six, [{ babbo: six.id }, { babbo: 'pescatore', pos: 10 }], { dice: [6] });
    s = playTurn(s);
    expect(points(s, 0)).toBe(2);
    let n = race(six, [{ babbo: six.id }, { babbo: 'pescatore', pos: 10 }], { dice: [5] });
    n = playTurn(n);
    expect(points(n, 0)).toBe(0);

    const laugh = babbo('ride', [{ when: 'otherFace', cond: 'faceAtMost', condValue: 2, effect: 'move', who: 'self', amount: 2, limit: 'perRound' }]);
    let l = race(laugh, [{ babbo: 'pescatore', pos: 0 }, { babbo: laugh.id, pos: 3 }], { dice: [1] });
    l = playTurn(l);
    expect(pos(l, 1)).toBe(5);
  });

  it('trappola: chi si ferma sulla sua casella inciampa', () => {
    const b = babbo('trappola', [{ when: 'otherStopsHere', who: 'trigger', effect: 'trip' }]);
    let s = race(b, [{ babbo: 'pescatore', pos: 1 }, { babbo: b.id, pos: 4 }], { dice: [3] });
    s = playTurn(s);
    expect(racerAt(s, 0).tripped).toBe(true);
    let t = race(b, [{ babbo: 'pescatore', pos: 1 }, { babbo: b.id, pos: 4 }], { dice: [2] });
    t = playTurn(t);
    expect(racerAt(t, 0).tripped).toBe(false);
  });

  it('si ferma in compagnia e guadagna punti', () => {
    const b = babbo('festa', [{ when: 'stops', cond: 'groupAtLeast', condValue: 2, effect: 'points', amount: 1 }]);
    let s = race(b, [{ babbo: b.id }, { babbo: 'pescatore', pos: 4 }, { babbo: 'pescatore', pos: 4 }], { dice: [4] });
    s = playTurn(s);
    expect(points(s, 0)).toBe(1);
    let t = race(b, [{ babbo: b.id }, { babbo: 'pescatore', pos: 4 }, { babbo: 'pescatore', pos: 5 }], { dice: [4] });
    t = playTurn(t);
    expect(points(t, 0)).toBe(0);
  });

  it('sorpassi: chi sorpassa e chi viene sorpassato', () => {
    const push = babbo('spinta', [{ when: 'passes', who: 'trigger', effect: 'move', amount: -1 }]);
    let s = race(push, [{ babbo: push.id }, { babbo: 'pescatore', pos: 2 }, { babbo: 'pescatore', pos: 3 }], { dice: [5] });
    s = playTurn(s);
    expect([pos(s, 0), pos(s, 1), pos(s, 2)]).toEqual([5, 1, 2]);

    const fan = babbo('fan', [{ when: 'passed', who: 'self', effect: 'move', amount: 1, limit: 'perRound' }]);
    let f = race(fan, [{ babbo: 'pescatore', pos: 1 }, { babbo: fan.id, pos: 3 }], { dice: [4] });
    f = playTurn(f);
    expect(pos(f, 1)).toBe(4);
  });

  it('reagisce a chi taglia il traguardo', () => {
    const b = babbo('applauso', [{ when: 'otherFinishes', effect: 'points', amount: 1 }]);
    let s = race(b, [{ babbo: 'pescatore', pos: 28 }, { babbo: b.id }, { babbo: 'pescatore' }], { dice: [4], places: 2 });
    s = playTurn(s);
    expect(racerAt(s, 0).place).toBe(1);
    expect(points(s, 1)).toBe(1);
  });

  it('non inciampa e prende invece un punto', () => {
    const b = babbo('equilibrio', [{ when: 'wouldTrip', effect: 'points', amount: 1 }]);
    let s = race(b, [{ babbo: b.id, pos: 7 }, { babbo: 'pescatore' }], { dice: [3], track: 'sagra' });
    s = playTurn(s);
    expect(pos(s, 0)).toBe(10);
    expect(racerAt(s, 0).tripped).toBe(false);
    expect(points(s, 0)).toBe(1);
  });

  it("non inciampa e nient'altro, finché il limite lo permette", () => {
    const b = babbo('saldo', [{ when: 'wouldTrip', effect: 'none', limit: 'perRace', limitCount: 1 }]);
    expect(describeRule(b.rules[0])).toBe('Quando dovrebbe inciampare, non inciampa. Una volta per gara.');
    let s = race(b, [{ babbo: b.id, pos: 7 }, { babbo: 'pescatore', pos: 20 }], { dice: [3, 1, 3], track: 'sagra' });
    s = playTurn(s);
    expect(pos(s, 0)).toBe(10);
    expect(racerAt(s, 0).tripped).toBe(false);
    expect(points(s, 0)).toBe(0);
    expect(s.log.some((l) => l.text.includes('non inciampa'))).toBe(true);
    s = playTurn(s);
    // Rimesso davanti alla pozzanghera: il potere è già stato usato, quindi stavolta inciampa.
    racerAt(s, 0).pos = 7;
    s = playTurn(s);
    expect(pos(s, 0)).toBe(10);
    expect(racerAt(s, 0).tripped).toBe(true);
  });

  it('potere facoltativo prima di muoversi, una volta per gara', () => {
    const b = babbo('scatto', [{ when: 'beforeMove', who: 'self', effect: 'move', amount: 2, optional: true, limit: 'perRace', limitCount: 1 }]);
    let s = race(b, [{ babbo: b.id }, { babbo: 'pescatore', pos: 10 }], { dice: [3, 2, 1] });
    expect(s.decision?.kind).toBe('custom');
    s = answer(s, 'use');
    expect(pos(s, 0)).toBe(2);
    expect(s.decision?.kind).toBe('action');
    s = playTurn(s);
    expect(pos(s, 0)).toBe(5);
    s = playTurn(s);
    expect(s.decision?.kind).toBe('action');

    let k = race(b, [{ babbo: b.id }, { babbo: 'pescatore', pos: 10 }], { dice: [3] });
    k = answer(k, 'skip');
    expect(k.decision?.kind).toBe('action');
    expect(pos(k, 0)).toBe(0);
  });

  it('bersaglio a scelta', () => {
    const b = babbo('fischio', [{ when: 'beforeMove', who: 'chosen', effect: 'trip' }]);
    let s = race(b, [{ babbo: b.id }, { babbo: 'pescatore', pos: 4 }, { babbo: 'pescatore', pos: 8 }], { dice: [1] });
    const ids = s.decision?.options.map((o) => o.id) ?? [];
    expect(ids).toEqual(['target:x2', 'target:x1']);
    s = answer(s, 'target:x1');
    expect(racerAt(s, 1).tripped).toBe(true);
    expect(racerAt(s, 2).tripped).toBe(false);
  });

  it('al posto del tiro: teletrasporto dal più avanti e scambio scelto', () => {
    const warp = babbo('treno', [{ when: 'insteadOfRoll', who: 'leader', effect: 'warpToTarget' }]);
    let s = race(warp, [{ babbo: warp.id, pos: 2 }, { babbo: 'pescatore', pos: 9 }, { babbo: 'pescatore', pos: 6 }], { dice: [5] });
    expect(s.decision?.options.map((o) => o.id)).toContain('custom:0');
    s = answer(s, 'custom:0');
    expect(pos(s, 0)).toBe(9);
    expect(s.forcedDice).toEqual([5]);

    const swap = babbo('scambio', [{ when: 'insteadOfRoll', who: 'chosen', effect: 'swap' }]);
    let t = race(swap, [{ babbo: swap.id, pos: 2 }, { babbo: 'pescatore', pos: 9 }, { babbo: 'pescatore', pos: 6 }]);
    t = answer(t, 'custom:0');
    expect(t.decision?.kind).toBe('custom');
    t = answer(t, 'target:x2');
    expect([pos(t, 0), pos(t, 2)]).toEqual([6, 2]);
  });

  it('dopo il tiro: ritira il dado, e non chiede nulla se non cambierebbe', () => {
    const rr = babbo('ritiro', [{ when: 'afterRoll', effect: 'reroll', limit: 'perRace', limitCount: 1 }]);
    let s = race(rr, [{ babbo: rr.id }, { babbo: 'pescatore', pos: 10 }], { dice: [1, 5] });
    s = answer(s, 'roll');
    expect(s.decision?.kind).toBe('custom');
    s = answer(s, 'use');
    expect(pos(s, 0)).toBe(5);

    const set6 = babbo('sei', [{ when: 'afterRoll', effect: 'setFace', amount: 6 }]);
    let t = race(set6, [{ babbo: set6.id }, { babbo: 'pescatore', pos: 10 }], { dice: [6] });
    t = answer(t, 'roll');
    expect(pos(t, 0)).toBe(6);
    expect(t.decision?.racerId).toBe('x1');
  });

  it('dopo il tiro: capovolge il dado (7 meno il tiro) o lo tiene', () => {
    const b = babbo('sottosopra', [{ when: 'afterRoll', effect: 'flip', limit: 'perRace', limitCount: 1 }]);
    expect(describeRule(b.rules[0])).toBe('Dopo il suo tiro, può capovolgere il dado (7 meno il tiro). Una volta per gara.');
    let s = race(b, [{ babbo: b.id }, { babbo: 'pescatore', pos: 20 }], { dice: [2, 1, 2] });
    s = answer(s, 'roll');
    expect(s.decision?.kind).toBe('custom');
    expect(s.decision?.options.map((o) => [o.id, o.label])).toEqual([
      ['use', 'Capovolgi il dado: 2 → 5'],
      ['skip', 'Tieni 2'],
    ]);
    s = answer(s, 'use');
    expect(pos(s, 0)).toBe(5);
    expect(s.log.some((l) => l.text.includes('2 diventa 5'))).toBe(true);
    s = playTurn(s);
    // Limite di una volta per gara: al tiro successivo non viene più proposto.
    s = answer(s, 'roll');
    expect(pos(s, 0)).toBe(7);
    expect(s.decision?.racerId).toBe('x1');

    let k = race(b, [{ babbo: b.id }, { babbo: 'pescatore', pos: 20 }], { dice: [2] });
    k = answer(k, 'roll');
    k = answer(k, 'skip');
    expect(pos(k, 0)).toBe(2);
    expect(racerAt(k, 0).mem.uses[`${b.id}#0`]).toBeUndefined();
  });

  it('turno extra a fine turno, mai a catena', () => {
    const b = babbo('bis', [{ when: 'turnEnd', effect: 'extraTurn', limit: 'perRace', limitCount: 1 }]);
    let s = race(b, [{ babbo: b.id }, { babbo: 'pescatore' }], { dice: [2, 3, 4] });
    s = playTurn(s);
    expect(pos(s, 0)).toBe(2);
    expect(s.decision?.racerId).toBe('x0');
    expect(s.race?.turn?.isExtra).toBe(true);
    s = playTurn(s);
    expect(pos(s, 0)).toBe(5);
    expect(s.decision?.racerId).toBe('x1');
  });

  it('inizio gara: partenza avanzata e inciampo per gli altri', () => {
    const b = babbo('presto', [{ when: 'raceStart', effect: 'move', amount: 4 }]);
    const s = race(b, [{ babbo: b.id }, { babbo: 'pescatore' }], { setup: true });
    expect(pos(s, 0)).toBe(4);
    const t = babbo('sveglia', [{ when: 'raceStart', who: 'allOthers', effect: 'trip' }]);
    const u = race(t, [{ babbo: t.id }, { babbo: 'pescatore' }, { babbo: 'zen' }], { setup: true });
    expect(racerAt(u, 1).tripped).toBe(true);
    expect(racerAt(u, 2).tripped).toBe(false);
    expect(points(u, 2)).toBe(1);
  });

  it('inizio turno con condizione', () => {
    const b = babbo('capo', [{ when: 'turnStart', cond: 'isLeader', effect: 'points', amount: 1 }]);
    const s = race(b, [{ babbo: b.id, pos: 10 }, { babbo: 'pescatore', pos: 3 }]);
    expect(points(s, 0)).toBe(1);
    const t = race(b, [{ babbo: b.id, pos: 1 }, { babbo: 'pescatore', pos: 3 }]);
    expect(points(t, 0)).toBe(0);
  });

  it('il Copione copia anche i poteri personalizzati', () => {
    const b = babbo('razzo', [{ when: 'ownMove', effect: 'steps', amount: 3 }]);
    let s = race(b, [{ babbo: 'copione' }, { babbo: b.id, pos: 10 }], { dice: [2] });
    expect(racerAt(s, 0).copied).toBe(b.id);
    s = playTurn(s);
    expect(pos(s, 0)).toBe(5);
  });

  it('il Valigione resta immune e i poteri non reagiscono a sé stessi', () => {
    const b = babbo('spintone', [{ when: 'otherStopsHere', who: 'trigger', effect: 'move', amount: -2 }]);
    let s = race(b, [{ babbo: 'valigione', pos: 1 }, { babbo: b.id, pos: 4 }], { dice: [3] });
    s = playTurn(s);
    expect(pos(s, 0)).toBe(4);

    const loop = babbo('molla', [{ when: 'stops', effect: 'move', amount: 1 }]);
    let l = race(loop, [{ babbo: loop.id }, { babbo: 'pescatore', pos: 20 }], { dice: [3] });
    l = playTurn(l);
    expect(pos(l, 0)).toBe(4);
  });
});

/** Dà punti di partenza a un giocatore (p1, p2, …) per provare i poteri che li tolgono. */
function givePoints(s: GameState, playerIndex: number, n: number): void {
  s.ledger.push({ id: 9000 + playerIndex, playerId: `p${playerIndex + 1}`, race: 0, delta: n, reason: 'test', kind: 'bonus' });
}

describe('nuovi blocchi', () => {
  it('seconda condizione: corretta, descritta e controllata', () => {
    const rule = normalizeRule({ when: 'otherFace', cond: 'faceIs', condValue: 1, cond2: 'otherAhead', who: 'self', effect: 'move', amount: 2, limit: 'perRound' });
    expect(rule.cond2).toBe('otherAhead');
    expect(describeRule(rule)).toBe('Quando un altro Babbo tira il dado, se il dado fa 1 e quel Babbo è davanti a lui, avanza di 2. Al massimo una volta per giro.');
    expect(normalizeRule({ ...rule, cond: 'always' }).cond2).toBeUndefined();
    expect(normalizeRule({ ...rule, cond2: 'faceIs' }).cond2).toBeUndefined();
    expect(normalizeRule({ when: 'stops', cond: 'isLast', cond2: 'faceIs', effect: 'points' }).cond2).toBeUndefined();
    const two = normalizeRule({ when: 'stops', cond: 'groupAtLeast', condValue: 2, cond2: 'secondHalf', effect: 'points', amount: 1 });
    expect(describeRule(two)).toBe('Quando si ferma su una casella, se sulla sua casella ci sono almeno 2 altri Babbi e ha raggiunto metà pista, guadagna 1 punto.');

    // Il "Burlone" rifatto con l'editor: dado 1 e chi tira gli sta davanti.
    const b = babbo('burla', [rule]);
    let s = race(b, [{ babbo: 'pescatore', pos: 6 }, { babbo: b.id, pos: 3 }], { dice: [1] });
    s = playTurn(s);
    expect(pos(s, 1)).toBe(5);
    let t = race(b, [{ babbo: 'pescatore', pos: 1 }, { babbo: b.id, pos: 3 }], { dice: [1] });
    t = playTurn(t);
    expect(pos(t, 1)).toBe(3);
  });

  it('condizioni sulle caselle speciali', () => {
    const special = babbo('fiera', [{ when: 'turnStart', cond: 'cellSpecial', effect: 'points', amount: 1 }]);
    expect(points(race(special, [{ babbo: special.id, pos: 7 }, { babbo: 'pescatore', pos: 20 }], { track: 'sagra' }), 0)).toBe(1);
    expect(points(race(special, [{ babbo: special.id, pos: 6 }, { babbo: 'pescatore', pos: 20 }], { track: 'sagra' }), 0)).toBe(0);
    const plain = babbo('piano', [{ when: 'turnStart', cond: 'cellPlain', effect: 'points', amount: 1 }]);
    expect(points(race(plain, [{ babbo: plain.id, pos: 6 }, { babbo: 'pescatore', pos: 20 }], { track: 'sagra' }), 0)).toBe(1);

    // Bancarella: +1 della casella e +2 del potere.
    const star = babbo('stella', [{ when: 'stops', cond: 'cellStar', effect: 'points', amount: 2 }]);
    let s = race(star, [{ babbo: star.id, pos: 1 }, { babbo: 'pescatore', pos: 20 }], { dice: [6], track: 'sagra' });
    s = playTurn(s);
    expect(points(s, 0)).toBe(3);

    // Scorciatoia: il potere vale anche se la freccia lo ha già spostato.
    const fwd = babbo('freccia', [{ when: 'stops', cond: 'cellForward', effect: 'points', amount: 1 }]);
    let f = race(fwd, [{ babbo: fwd.id }, { babbo: 'pescatore', pos: 20 }], { dice: [4], track: 'sagra' });
    f = playTurn(f);
    expect(pos(f, 0)).toBe(6);
    expect(points(f, 0)).toBe(1);
    expect(describeRule(fwd.rules[0])).toBe('Quando si ferma su una casella, se è su una scorciatoia, guadagna 1 punto.');

    // Pozzanghera: inciampa e il potere lo fa comunque avanzare.
    const mud = babbo('fango', [{ when: 'stops', cond: 'cellTrip', effect: 'move', amount: 1 }]);
    let m = race(mud, [{ babbo: mud.id, pos: 7 }, { babbo: 'pescatore', pos: 20 }], { dice: [3], track: 'sagra' });
    m = playTurn(m);
    expect(pos(m, 0)).toBe(11);
    expect(racerAt(m, 0).tripped).toBe(true);
  });

  it('far perdere punti agli altri giocatori, mai sotto zero', () => {
    const b = babbo('dispetto', [{ when: 'passes', who: 'trigger', effect: 'losePoints', amount: 2 }]);
    expect(describeRule(b.rules[0])).toBe('Quando sorpassa un altro Babbo, il giocatore del Babbo sorpassato perde 2 punti.');
    expect(describeRule(normalizeRule({ when: 'turnStart', who: 'sameCell', effect: 'losePoints', amount: 1 }))).toBe(
      "All'inizio del suo turno, i giocatori degli altri Babbi sulla sua casella perdono 1 punto.",
    );
    let s = race(b, [{ babbo: b.id }, { babbo: 'pescatore', pos: 2 }, { babbo: 'pescatore', pos: 3 }], { dice: [5] });
    givePoints(s, 1, 3);
    givePoints(s, 2, 1);
    s = playTurn(s);
    expect([points(s, 0), points(s, 1), points(s, 2)]).toEqual([0, 1, 0]);

    const all = babbo('sirena', [{ when: 'turnStart', cond: 'isLast', who: 'allOthers', effect: 'losePoints', amount: 1 }]);
    const t = makeRaceState({
      racers: [{ babbo: all.id }, { babbo: 'pescatore', pos: 4, owner: 1 }, { babbo: 'zen', pos: 5, owner: 1 }],
      custom: [all],
    });
    // Due Babbi dello stesso giocatore: il punto si perde una volta sola (qui non ne aveva).
    expect(points(t, 1)).toBe(0);
    expect(t.log.some((l) => l.kind === 'points')).toBe(false);
  });

  it('rubare punti: al posto del tiro, a scelta', () => {
    const b = babbo('ladro', [{ when: 'insteadOfRoll', who: 'chosen', effect: 'steal', amount: 2, limit: 'perRace', limitCount: 1 }]);
    expect(describeRule(b.rules[0])).toBe('Al posto del tiro, se vuole, ruba 2 punti al giocatore di un Babbo a sua scelta. Una volta per gara.');
    let s = race(b, [{ babbo: b.id }, { babbo: 'pescatore', pos: 4 }, { babbo: 'pescatore', pos: 8 }]);
    givePoints(s, 1, 1);
    givePoints(s, 2, 5);
    expect(s.decision?.options.map((o) => o.id)).toContain('custom:0');
    s = answer(s, 'custom:0');
    expect(s.decision?.options.map((o) => o.label)).toEqual(['Ruba punti a Babbo Pescatore (G3)', 'Ruba punti a Babbo Pescatore (G2)']);
    s = answer(s, 'target:x1');
    expect([points(s, 0), points(s, 1), points(s, 2)]).toEqual([1, 0, 5]);
    expect(s.log.some((l) => l.text.includes('G1 ruba 1 punto a G2'))).toBe(true);
    expect(pos(s, 0)).toBe(0);
  });

  it('la CPU non spreca il turno a rubare a chi non ha punti', () => {
    const b = babbo('ladro', [{ when: 'insteadOfRoll', who: 'chosen', effect: 'steal', amount: 2, limit: 'perRace', limitCount: 1 }]);
    const poor = race(b, [{ babbo: b.id }, { babbo: 'pescatore', pos: 4 }]);
    poor.players[0].controller = 'bot';
    expect(botCommand(poor, 'p1')).toMatchObject({ optionId: 'roll' });
    const rich = race(b, [{ babbo: b.id }, { babbo: 'pescatore', pos: 4 }]);
    rich.players[0].controller = 'bot';
    givePoints(rich, 1, 4);
    expect(botCommand(rich, 'p1')).toMatchObject({ optionId: 'custom:0' });
  });

  it('i file importati con blocchi nuovi sono controllati', () => {
    const ok = babbo('doppio', [{ when: 'stops', cond: 'cellStar', cond2: 'isLast', effect: 'steal', who: 'leader', amount: 2 }]);
    expect(validateCustomBabbo(ok)).toEqual([]);
    const bad = { ...ok, rules: [{ ...ok.rules[0], cond2: 'faceIs', cond2Value: 6 }] };
    expect(validateCustomBabbo(bad)[0]).toMatch(/combinazione non ammessa/);
    const selfSteal = { ...ok, rules: [{ ...ok.rules[0], who: 'self' }] };
    expect(validateCustomBabbo(selfSteal)[0]).toMatch(/combinazione non ammessa/);
    const dieOnOthers = { ...ok, rules: [{ when: 'othersMove', cond: 'always', who: 'trigger', effect: 'extraDie', limit: 'always' }] };
    expect(validateCustomBabbo(dieOnOthers)[0]).toMatch(/combinazione non ammessa/);
  });

  it('dado in più: il Golfista rifatto con l’editor', () => {
    const b = babbo('drive', [{ when: 'ownMove', cond: 'faceIs', condValue: 6, effect: 'extraDie' }]);
    expect(describeRule(b.rules[0])).toBe('Quando si muove col dado, se il dado fa 6, tira un altro dado e aggiunge il risultato ai passi.');
    let s = race(b, [{ babbo: b.id }, { babbo: 'pescatore', pos: 20 }], { dice: [6, 3] });
    s = playTurn(s);
    expect(pos(s, 0)).toBe(9);
    expect(s.race?.lastRoll?.extra).toBe(3);
    expect(s.log.some((l) => l.text.includes('secondo dado: 3'))).toBe(true);
    let t = race(b, [{ babbo: b.id }, { babbo: 'pescatore', pos: 20 }], { dice: [5, 3] });
    t = playTurn(t);
    expect(pos(t, 0)).toBe(5);
  });

  it('quando altri o una casella lo farebbero arretrare', () => {
    // Come il Valigione: la fila alla cassa non lo fa arretrare.
    const b = babbo('roccia', [{ when: 'wouldGoBack', effect: 'none' }]);
    expect(describeRule(b.rules[0])).toBe('Quando altri o una casella lo farebbero arretrare, non arretra.');
    let s = race(b, [{ babbo: b.id, pos: 9 }, { babbo: 'pescatore', pos: 20 }], { dice: [4], track: 'sagra' });
    s = playTurn(s);
    expect(pos(s, 0)).toBe(13);
    expect(s.log.some((l) => l.text.includes('non arretra'))).toBe(true);

    // Chi lo farebbe arretrare inciampa al suo posto (Automobilista).
    const r = babbo('rimbalzo', [{ when: 'wouldGoBack', who: 'trigger', effect: 'trip' }]);
    let a = race(r, [{ babbo: r.id }, { babbo: 'automobilista', pos: 2 }], { dice: [4] });
    a = playTurn(a);
    expect(pos(a, 0)).toBe(4);
    expect(a.log.some((l) => l.text.startsWith('Babbo Automobilista (G2) inciampa'))).toBe(true);
    // Nel suo turno l'Automobilista salta il movimento.
    expect(pos(a, 1)).toBe(2);

    // Vale anche per i teletrasporti e gli scambi all'indietro.
    const swapper = babbo('scambio', [{ when: 'insteadOfRoll', who: 'leader', effect: 'swap' }]);
    let w = makeRaceState({ racers: [{ babbo: swapper.id, pos: 2 }, { babbo: b.id, pos: 9 }], custom: [swapper, b] });
    w = answer(w, 'custom:0');
    expect([pos(w, 0), pos(w, 1)]).toEqual([2, 9]);

    // I propri poteri invece contano: la regola non lo protegge da sé stesso.
    const self = babbo('passo', [
      { when: 'stops', effect: 'move', amount: -1 },
      { when: 'wouldGoBack', effect: 'none' },
    ]);
    let p = race(self, [{ babbo: self.id }, { babbo: 'pescatore', pos: 20 }], { dice: [3] });
    p = playTurn(p);
    expect(pos(p, 0)).toBe(2);

    // Con condizione sulla casella: protetto solo dalla fila alla cassa.
    const queue = babbo('coda', [{ when: 'wouldGoBack', cond: 'cellBack', effect: 'points', amount: 1 }]);
    let q = race(queue, [{ babbo: queue.id, pos: 9 }, { babbo: 'pescatore', pos: 20 }], { dice: [4], track: 'sagra' });
    q = playTurn(q);
    expect(pos(q, 0)).toBe(13);
    expect(points(q, 0)).toBe(1);
  });
});

describe('blocchi piccoli', () => {
  it('torna alla partenza', () => {
    const b = babbo('trappola', [{ when: 'passed', who: 'trigger', effect: 'warpToStart', limit: 'perRace', limitCount: 1 }]);
    expect(describeRule(b.rules[0])).toBe('Quando un altro Babbo lo sorpassa, chi lo sorpassa torna alla partenza. Una volta per gara.');
    let s = race(b, [{ babbo: 'pescatore' }, { babbo: b.id, pos: 2 }], { dice: [4] });
    s = playTurn(s);
    expect(pos(s, 0)).toBe(0);
    // Il Valigione non si lascia rimandare indietro.
    let v = race(b, [{ babbo: 'valigione' }, { babbo: b.id, pos: 2 }], { dice: [4] });
    v = playTurn(v);
    expect(pos(v, 0)).toBe(4);
  });

  it('quantità «per ogni…»', () => {
    const b = babbo('folla', [{ when: 'stops', effect: 'points', amount: 1, per: 'othersOnCell', limit: 'perRace', limitCount: 1 }]);
    expect(describeRule(b.rules[0])).toBe('Quando si ferma su una casella, guadagna 1 punto per ogni altro Babbo sulla sua casella. Una volta per gara.');
    let s = race(b, [{ babbo: b.id }, { babbo: 'pescatore', pos: 3 }, { babbo: 'pescatore', pos: 3 }], { dice: [3] });
    s = playTurn(s);
    expect(points(s, 0)).toBe(2);
    // Con il conto a zero la regola non scatta e non consuma l'uso per gara.
    let z = race(b, [{ babbo: b.id }, { babbo: 'pescatore', pos: 3 }, { babbo: 'pescatore', pos: 3 }], { dice: [2] });
    z = playTurn(z);
    expect(points(z, 0)).toBe(0);
    expect(racerAt(z, 0).mem.uses[`${b.id}#0`]).toBeUndefined();

    const chase = babbo('rincorsa', [{ when: 'ownMove', effect: 'steps', amount: 1, per: 'othersAhead' }]);
    expect(describeRule(chase.rules[0])).toBe('Quando si muove col dado, fa 1 passo in più per ogni Babbo davanti a lui.');
    let c = race(chase, [{ babbo: chase.id }, { babbo: 'pescatore', pos: 5 }, { babbo: 'pescatore', pos: 6 }], { dice: [2] });
    c = playTurn(c);
    expect(pos(c, 0)).toBe(4);

    const thief = normalizeRule({ when: 'passes', who: 'trigger', effect: 'steal', amount: 1, per: 'othersBehind' });
    expect(describeRule(thief)).toBe('Quando sorpassa un altro Babbo, ruba 1 punto al giocatore del Babbo sorpassato per ogni Babbo dietro di lui.');
    // Non vale per il dado minimo né per la casella di partenza.
    expect(normalizeRule({ when: 'ownMove', effect: 'minDie', amount: 3, per: 'othersAhead' }).per).toBeUndefined();
    expect(normalizeRule({ when: 'raceStart', effect: 'move', amount: 3, per: 'othersAhead' }).per).toBeUndefined();
  });

  it('tutti gli ultimi e tutti i primi, a pari merito', () => {
    const b = babbo('pacer', [{ when: 'turnStart', who: 'allLast', effect: 'move', amount: 2 }]);
    expect(describeRule(b.rules[0])).toBe("All'inizio del suo turno, tutti i Babbi più indietro avanzano di 2.");
    const s = race(b, [{ babbo: b.id, pos: 5 }, { babbo: 'pescatore', pos: 1 }, { babbo: 'pescatore', pos: 1 }, { babbo: 'pescatore', pos: 3 }]);
    expect([pos(s, 0), pos(s, 1), pos(s, 2), pos(s, 3)]).toEqual([5, 3, 3, 3]);
    // Se è tra gli ultimi avanza anche lui.
    const t = race(b, [{ babbo: b.id, pos: 1 }, { babbo: 'pescatore', pos: 1 }, { babbo: 'pescatore', pos: 4 }]);
    expect([pos(t, 0), pos(t, 1), pos(t, 2)]).toEqual([3, 3, 4]);

    const top = babbo('sgambetto', [{ when: 'turnStart', cond: 'isLast', who: 'allLeaders', effect: 'trip' }]);
    expect(describeRule(top.rules[0])).toBe("All'inizio del suo turno, se è ultimo, tutti i Babbi più avanti inciampano.");
    const u = race(top, [{ babbo: top.id, pos: 1 }, { babbo: 'pescatore', pos: 6 }, { babbo: 'pescatore', pos: 6 }, { babbo: 'pescatore', pos: 3 }]);
    expect([1, 2, 3].map((i) => racerAt(u, i).tripped)).toEqual([true, true, false]);
    // Bersagli multipli: non vanno bene per scambi e furti.
    expect(normalizeRule({ when: 'turnStart', who: 'allLeaders', effect: 'swap' }).who).not.toBe('allLeaders');
  });

  it('raddoppiare il dado, pagando con un inciampo', () => {
    const b = babbo('razzo', [{ when: 'afterRoll', effect: 'doubleDie', selfTrip: true, limit: 'perRace', limitCount: 1 }]);
    expect(describeRule(b.rules[0])).toBe('Dopo il suo tiro, può raddoppiare il dado, ma poi inciampa. Una volta per gara.');
    let s = race(b, [{ babbo: b.id }, { babbo: 'pescatore', pos: 20 }], { dice: [3, 2] });
    s = answer(s, 'roll');
    expect(s.decision?.options.map((o) => [o.id, o.label, o.detail])).toEqual([
      ['use', 'Raddoppia il dado: 3 → 6', 'Poi inciampi: salterai il prossimo movimento'],
      ['skip', 'Tieni 3', undefined],
    ]);
    s = answer(s, 'use');
    // Il movimento in corso non viene troncato; il prossimo sì.
    expect(pos(s, 0)).toBe(6);
    expect(s.log.some((l) => l.text.includes('dado 3 ×2 → 6 passi'))).toBe(true);
    expect(racerAt(s, 0).tripped).toBe(true);
    s = playTurn(s);
    s = playTurn(s);
    expect(pos(s, 0)).toBe(6);

    // Senza prezzo e con un altro potere sul dado: si raddoppia il risultato finale.
    const free = babbo('doppio', [
      { when: 'afterRoll', effect: 'setFace', amount: 5 },
      { when: 'afterRoll', effect: 'doubleDie' },
    ]);
    let f = race(free, [{ babbo: free.id }, { babbo: 'pescatore', pos: 20 }], { dice: [2] });
    f = answer(f, 'roll');
    f = answer(f, 'use');
    expect(f.decision?.options[0].label).toBe('Raddoppia il dado: 5 → 10');
    f = answer(f, 'use');
    expect(pos(f, 0)).toBe(10);
    expect(racerAt(f, 0).tripped).toBe(false);
    // Il prezzo vale solo per le scelte sul dado.
    expect(normalizeRule({ when: 'beforeMove', effect: 'move', amount: 2, selfTrip: true }).selfTrip).toBeUndefined();
  });

  it('la CPU raddoppia solo quando conviene pagare l’inciampo', () => {
    const b = babbo('razzo', [{ when: 'afterRoll', effect: 'doubleDie', selfTrip: true }]);
    for (const [face, choice] of [
      [1, 'skip'],
      [6, 'use'],
    ] as const) {
      let s = race(b, [{ babbo: b.id }, { babbo: 'pescatore', pos: 20 }], { dice: [face] });
      s = answer(s, 'roll');
      s.players[0].controller = 'bot';
      expect(botCommand(s, 'p1')).toMatchObject({ optionId: choice });
    }
  });

  it('annullare il movimento di un altro Babbo', () => {
    const b = babbo('vigile', [{ when: 'othersMove', cond: 'faceIs', condValue: 1, effect: 'cancelMove' }]);
    expect(describeRule(b.rules[0])).toBe('Quando un altro Babbo si muove col dado, se il dado fa 1, quel Babbo non si muove.');
    let s = race(b, [{ babbo: 'pescatore' }, { babbo: b.id, pos: 5 }], { dice: [1] });
    s = playTurn(s);
    expect(pos(s, 0)).toBe(0);
    expect(s.log.some((l) => l.text.includes('annulla il movimento di Babbo Pescatore (G1)'))).toBe(true);
    let t = race(b, [{ babbo: 'pescatore' }, { babbo: b.id, pos: 5 }], { dice: [2] });
    t = playTurn(t);
    expect(pos(t, 0)).toBe(2);
    // Può rinunciare anche al proprio movimento.
    const lazy = babbo('pigro', [{ when: 'ownMove', cond: 'faceIs', condValue: 1, effect: 'cancelMove' }]);
    expect(pos(playTurn(race(lazy, [{ babbo: lazy.id, pos: 5 }, { babbo: 'pescatore' }], { dice: [1] })), 0)).toBe(5);
    expect(pos(playTurn(race(lazy, [{ babbo: lazy.id, pos: 5 }, { babbo: 'pescatore' }], { dice: [2] })), 0)).toBe(7);
  });

  it('i file importati con i blocchi piccoli sono controllati', () => {
    const ok = babbo('misto', [
      { when: 'stops', cond: 'sharesCell', effect: 'points', amount: 1, per: 'othersOnCell' },
      { when: 'afterRoll', effect: 'doubleDie', selfTrip: true, limit: 'perRace', limitCount: 1 },
      { when: 'passed', who: 'allLeaders', effect: 'warpToStart', limit: 'perRound' },
    ]);
    expect(validateCustomBabbo(ok)).toEqual([]);
    const badPer = { ...ok, rules: [{ ...ok.rules[0], per: 'tutti' }] };
    expect(validateCustomBabbo(badPer)[0]).toMatch(/combinazione non ammessa/);
    const badTrip = { ...ok, rules: [{ ...ok.rules[0], selfTrip: true }] };
    expect(validateCustomBabbo(badTrip)[0]).toMatch(/combinazione non ammessa/);
  });
});

const SAMPLE: CustomBabboDef[] = [
  babbo('s1', [
    { when: 'beforeMove', who: 'chosen', effect: 'trip', optional: true, limit: 'perRace', limitCount: 1 },
    { when: 'ownMove', cond: 'secondHalf', effect: 'steps', amount: 1 },
  ]),
  babbo('s2', [{ when: 'insteadOfRoll', who: 'nearestAhead', effect: 'warpToTarget', limit: 'perRace', limitCount: 2 }]),
  babbo('s3', [
    { when: 'afterRoll', effect: 'reroll', limit: 'perRace', limitCount: 2 },
    { when: 'turnEnd', effect: 'extraTurn', optional: true, limit: 'perRace', limitCount: 1 },
  ]),
  babbo('s4', [
    { when: 'otherStopsHere', who: 'trigger', effect: 'move', amount: -1 },
    { when: 'wouldTrip', effect: 'points', amount: 1, limit: 'perRace', limitCount: 2 },
  ]),
  babbo('s5', [
    { when: 'raceStart', effect: 'move', amount: 3 },
    { when: 'passed', who: 'trigger', effect: 'trip', limit: 'perRound' },
  ]),
  babbo('s7', [
    { when: 'ownMove', cond: 'faceAtMost', condValue: 2, cond2: 'someoneAhead', effect: 'extraDie' },
    { when: 'wouldGoBack', who: 'trigger', effect: 'steal', amount: 1, limit: 'perRound' },
    { when: 'stops', cond: 'cellSpecial', who: 'leader', effect: 'losePoints', amount: 1 },
  ]),
  babbo('s8', [
    { when: 'afterRoll', effect: 'doubleDie', selfTrip: true, limit: 'perRace', limitCount: 2 },
    { when: 'othersMove', cond: 'faceIs', condValue: 1, effect: 'cancelMove', limit: 'perRound' },
    { when: 'passed', cond: 'secondHalf', who: 'allLeaders', effect: 'warpToStart', limit: 'perRace', limitCount: 1 },
  ]),
  babbo('s9', [
    { when: 'turnStart', who: 'allLast', effect: 'move', amount: 1, per: 'othersOnCell', limit: 'perRound' },
    { when: 'stops', effect: 'losePoints', who: 'sameCell', amount: 1, per: 'othersOnCell' },
  ]),
  babbo('s6', [
    { when: 'insteadOfRoll', who: 'chosen', effect: 'swap', limit: 'perRace', limitCount: 1 },
    { when: 'otherFace', cond: 'faceIs', condValue: 6, effect: 'move', who: 'self', amount: 1 },
    { when: 'turnStart', cond: 'isLast', who: 'aheadWithin', range: 2, effect: 'warpToMe', limit: 'perRace', limitCount: 1 },
  ]),
];

describe('partite complete con Babbi personalizzati', () => {
  it('le CPU completano campionati con Babbi personalizzati, in modo deterministico', () => {
    const pool = [...SAMPLE.map((b) => b.id), 'natale', 'tassista', 'cuoco', 'copione'];
    for (const n of [3, 5, 8]) {
      const config = botConfig(n, 900 + n, { customBabbi: SAMPLE, pool });
      const a = runGame(config);
      const b = runGame(config);
      expect(a.state.phase).toBe('gameResults');
      expect(a.standings).toEqual(b.standings);
      expect(a.state.log.some((l) => l.text.includes('limite tecnico'))).toBe(false);
      const used = new Set(a.state.players.flatMap((p) => p.used.map((c) => c.babboId)));
      expect([...used].some((id) => id.startsWith('mio-'))).toBe(true);
    }
  });

  it('la partita porta con sé la sua copia dei Babbi e sopravvive al salvataggio', () => {
    const config = botConfig(4, 77, { customBabbi: SAMPLE, pool: SAMPLE.map((b) => b.id) });
    const g = createGame(config);
    const saved = JSON.parse(JSON.stringify(g)) as GameState;
    syncGameBabbi({ config: { ...config, customBabbi: [] } });
    const res = applyCommand(saved, { type: 'DRAFT_PICK', playerId: saved.draft?.order[0] ?? '', cardId: saved.draft?.market[0].id ?? '' });
    expect(res.ok).toBe(true);
    expect(getBabbo(SAMPLE[0].id).name).toBe(SAMPLE[0].name);
    expect(getBabbo(SAMPLE[2].id).text).toContain('ritirare il dado');
  });

  it('la configurazione rifiuta Babbi sconosciuti o non validi', () => {
    const base = botConfig(4, 1);
    expect(validateConfig({ ...base, pool: ['natale', 'mio-assente', 'cuoco', 'zen'] }).join(' ')).toContain('sconosciuto');
    const broken = { ...SAMPLE[0], power: '' };
    expect(validateConfig({ ...base, customBabbi: [broken] }).join(' ')).toContain('potere');
    expect(validateConfig({ ...base, customBabbi: SAMPLE })).toEqual([]);
  });
});
