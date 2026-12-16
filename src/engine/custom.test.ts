import { describe, expect, it } from 'vitest';
import { getBabbo } from './babbi';
import { describeRule, normalizeRule, syncGameBabbi, validateCustomBabbo, withAutoText } from './custom';
import { applyCommand, createGame, validateConfig } from './game';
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
    expect(validateCustomBabbo({ ...babbo('f', [{}]), rules: [{}, {}, {}, {}].map((r) => normalizeRule(r)) }).join(' ')).toContain('regole');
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
