// Copia dei poteri, pronostici, duelli ed eliminazione creati con l'editor.
import { describe, expect, it } from 'vitest';
import { STAKES, allowedLinks, describeRule, normalizeRule, ruleWarning, validateCustomBabbo } from './custom';
import { botConfig, runGame } from './simulation';
import { answer, makeRaceState, playTurn, points, pos, racerAt } from './testkit';
import type { CustomBabboDef, CustomRule, GameState } from './types';

function babbo(id: string, rules: Partial<CustomRule>[], rating = 5): CustomBabboDef {
  return {
    id: `mio-${id}`, custom: true, name: `Babbo ${id}`, power: `Potere ${id}`, text: '', category: 'copia', rating,
    look: { skin: '#f3cfb1', hair: '#6b4a2b', shirt: '#2f6fb3', hat: 'none', beard: 'none', glasses: 'none' },
    rules: rules.map((r) => normalizeRule(r)),
  };
}
type R = { babbo: string; pos?: number; owner?: number; tripped?: boolean; copied?: string };
const race = (custom: CustomBabboDef[], racers: R[], opts: { dice?: number[]; places?: number; setup?: boolean } = {}): GameState => {
  for (const b of custom) expect(validateCustomBabbo(b)).toEqual([]);
  return makeRaceState({ racers, custom, ...opts });
};
/** Pescatore: potere innocuo (conta solo con un 1). */
const P = 'pescatore';
const give = (s: GameState, player: number, n: number): GameState => {
  const c = structuredClone(s);
  c.ledger.push({ id: 9000 + player, playerId: `p${player + 1}`, race: 0, delta: n, reason: 'prova', kind: 'bonus' });
  return c;
};
const ids = (s: GameState) => s.decision?.options.map((o) => o.id) ?? [];

describe('eliminazione', () => {
  const mouth = babbo('bocca', [{ when: 'stops', cond: 'groupExactly', condValue: 1, who: 'sameCell', effect: 'eliminate' }]);

  it('B.O.C.C.A.: elimina chi trova da solo sulla casella d\'arrivo, non le coppie', () => {
    const s = playTurn(race([mouth], [{ babbo: mouth.id }, { babbo: P, pos: 3 }, { babbo: P, pos: 9 }], { dice: [3, 2] }));
    expect(racerAt(s, 1).status).toBe('out');
    expect(racerAt(s, 1).place).toBeNull();
    // Il turno passa a chi è ancora in gara.
    expect(s.race?.turn?.racerId).toBe('x2');
    const pair = playTurn(race([mouth], [{ babbo: mouth.id }, { babbo: P, pos: 3 }, { babbo: P, pos: 3 }], { dice: [3] }));
    expect([racerAt(pair, 1).status, racerAt(pair, 2).status]).toEqual(['active', 'active']);
  });

  it('Icaro: con un 6 è eliminato prima di muoversi', () => {
    const b = babbo('icaro', [{ when: 'ownFace', cond: 'faceIs', condValue: 6, who: 'self', effect: 'eliminate' }, { when: 'ownMove', effect: 'steps', amount: 3 }]);
    const racers = [{ babbo: b.id, pos: 5 }, { babbo: P }, { babbo: P }];
    const s = playTurn(race([b], racers, { dice: [6] }));
    expect([racerAt(s, 0).status, pos(s, 0)]).toEqual(['out', 5]);
    expect(pos(playTurn(race([b], racers, { dice: [5] })), 0)).toBe(13);
  });

  it('se resta un solo Babbo prende il primo posto libero; se non resta nessuno i posti non si assegnano', () => {
    const all = (who: CustomRule['who']) => babbo('fine', [{ when: 'turnStart', cond: 'isLast', who, effect: 'eliminate' }]);
    const b = all('allOthers');
    const s = race([b], [{ babbo: b.id }, { babbo: P, pos: 4 }, { babbo: P, pos: 7 }]);
    expect(s.phase).toBe('raceResults');
    expect(s.history[0].podium.map((p) => p.racerId)).toEqual(['x0']);
    const c = all('allLast');
    const none = race([c], [{ babbo: c.id }, { babbo: P }]);
    expect(none.phase).toBe('raceResults');
    expect(none.history[0].podium).toEqual([]);
  });

  it('un eliminato non prende i premi di fine gara', () => {
    const b = babbo('premio', [{ when: 'raceEnd', effect: 'points', amount: 3 }, { when: 'turnStart', who: 'self', effect: 'eliminate' }]);
    const s = race([b], [{ babbo: b.id }, { babbo: P, pos: 4 }]);
    expect(s.history[0].bonus.p1).toBe(0);
  });
});

describe('duelli', () => {
  const duel = (r: Partial<CustomRule>) => babbo('duello', [{ when: 'turnStart', who: 'leader', effect: 'duel', ...r }]);
  const start = (r: Partial<CustomRule>, dice: number[], rich = false) => {
    const b = babbo('duello', [{ when: 'turnEnd', who: 'leader', effect: 'duel', ...r }]);
    const s = race([b], [{ babbo: b.id, pos: 2 }, { babbo: P, pos: 9 }, { babbo: P, pos: 5 }], { dice: [1, ...dice] });
    return playTurn(rich ? give(give(s, 0, 3), 1, 3) : s);
  };

  it('Duellante: chi vince avanza di 2, e a pari vince lui', () => {
    expect([pos(start({}, [5, 4]), 0), pos(start({}, [5, 4]), 1)]).toEqual([5, 9]);
    expect([pos(start({}, [4, 4]), 0), pos(start({}, [4, 4]), 1)]).toEqual([5, 9]);
    expect([pos(start({}, [3, 4]), 0), pos(start({}, [3, 4]), 1)]).toEqual([3, 11]);
  });

  it('ogni posta colpisce chi deve', () => {
    const back = start({ stake: 'loserBack', amount: 2 }, [5, 4]);
    expect([pos(back, 0), pos(back, 1)]).toEqual([3, 7]);
    expect(racerAt(start({ stake: 'loserTrips' }, [2, 4]), 0).tripped).toBe(true);
    expect(points(start({ stake: 'winnerPoints', amount: 2 }, [2, 4]), 1)).toBe(2);
    const steal = start({ stake: 'winnerSteals', amount: 2 }, [5, 4], true);
    expect([points(steal, 0), points(steal, 1)]).toEqual([5, 1]);
    expect(racerAt(start({ stake: 'loserOut' }, [5, 4]), 1).status).toBe('out');
    expect(racerAt(start({ stake: 'loserOut' }, [3, 4]), 0).status).toBe('out');
  });

  it('secondo effetto solo se vince o solo se perde', () => {
    const lose: Partial<CustomRule> = { stake: 'nothing', link: 'lose', effect2: 'trip', who2: 'self' };
    expect(racerAt(start(lose, [3, 4]), 0).tripped).toBe(true);
    expect(racerAt(start(lose, [5, 4]), 0).tripped).toBe(false);
    const win: Partial<CustomRule> = { stake: 'winnerMoves', link: 'win', effect2: 'trip', who2: 'same' };
    // Tocca subito al rivale, che si rialza: si guarda la cronaca.
    const fell = (s: GameState) => s.log.some((l) => l.kind === 'trip' && l.racerId === 'x1' && l.text.includes(' inciampa ('));
    expect(fell(start(win, [5, 4]))).toBe(true);
    expect(fell(start(win, [3, 4]))).toBe(false);
  });

  it('sceglie il rivale solo fra chi è sulla sua casella, e può rinunciare', () => {
    const b = babbo('casella', [{ when: 'beforeMove', who: 'chosenHere', effect: 'duel', optional: true }]);
    const s = race([b], [{ babbo: b.id, pos: 4 }, { babbo: P, pos: 4 }, { babbo: P, pos: 9 }], { dice: [6, 1, 2] });
    expect(ids(s)).toEqual(['target:x1', 'skip']);
    expect(pos(playTurn(s, ['target:x1']), 0)).toBe(8);
    expect(ids(race([b], [{ babbo: b.id, pos: 4 }, { babbo: P, pos: 9 }]))).toEqual(['roll']);
  });

  it('i dadi del duello non fanno scattare i poteri sul dado', () => {
    const b = duel({ stake: 'winnerPoints', amount: 1 });
    const s = race([b], [{ babbo: b.id }, { babbo: P, pos: 9 }], { dice: [1, 1] });
    expect([points(s, 0), points(s, 1)]).toEqual([1, 0]);
  });
});

describe('pronostici', () => {
  it('Genio: se indovina il numero gioca un turno extra', () => {
    const b = babbo('genio', [{ when: 'beforeMove', effect: 'guessFace', link: 'win', effect2: 'extraTurn', limitCount: 9 }]);
    const s = race([b], [{ babbo: b.id }, { babbo: P }, { babbo: P }], { dice: [4] });
    expect(ids(s)).toEqual(['guess:1', 'guess:2', 'guess:3', 'guess:4', 'guess:5', 'guess:6']);
    expect(playTurn(s, ['guess:4']).race?.turn).toMatchObject({ racerId: 'x0', isExtra: true });
    expect(playTurn(s, ['guess:5']).race?.turn?.racerId).toBe('x1');
  });

  it('pari o dispari, con la conseguenza se sbaglia; conta il dado definitivo', () => {
    const b = babbo('pari', [
      { when: 'beforeMove', effect: 'guessParity', optional: true, link: 'lose', effect2: 'trip', who2: 'self' },
      { when: 'afterRoll', effect: 'setFace', amount: 6 },
    ]);
    const s = race([b], [{ babbo: b.id }, { babbo: P }, { babbo: P }], { dice: [3] });
    expect(racerAt(playTurn(s, ['guess:pari', 'roll', 'skip']), 0).tripped).toBe(true);
    expect(racerAt(playTurn(s, ['guess:pari', 'roll', 'use']), 0).tripped).toBe(false);
    expect(racerAt(playTurn(s, ['skip', 'roll', 'skip']), 0).tripped).toBe(false);
  });

  const mind = babbo('mente', [{ when: 'raceStart', effect: 'predictWinner', link: 'win', effect2: 'takePlace' }]);
  const field = [{ babbo: P, pos: 28 }, { babbo: mind.id, pos: 3 }, { babbo: P, pos: 5 }];

  it('Mente Superiore: se indovina il vincitore prende il secondo posto', () => {
    const s = race([mind], field, { dice: [6], setup: true });
    expect(s.decision).toMatchObject({ kind: 'start', racerId: 'x1' });
    expect(ids(s)).toEqual(['target:x0', 'target:x1', 'target:x2']);
    const right = playTurn(answer(s, 'target:x0'));
    expect(right.phase).toBe('raceResults');
    expect(right.history[0].podium.map((p) => p.racerId)).toEqual(['x0', 'x1']);
    const wrong = playTurn(answer(s, 'target:x2'));
    expect(racerAt(wrong, 1).place).toBeNull();
    expect(wrong.race?.predictions).toBeUndefined();
  });

  it('il pronostico si verifica anche se la vittoria chiude la gara', () => {
    const b = babbo('scommessa', [{ when: 'raceStart', effect: 'predictWinner', link: 'win', effect2: 'points', amount2: 3 }]);
    const s = race([b], [{ babbo: P, pos: 28 }, { babbo: b.id, pos: 3 }, { babbo: P }], { dice: [6], setup: true, places: 1 });
    expect(playTurn(answer(s, 'target:x0')).history[0].bonus.p2).toBe(3);
  });

  it('due pronostici giusti: i punti arrivano anche se il posto chiude la gara', () => {
    const b = babbo('scommessa', [{ when: 'raceStart', effect: 'predictWinner', link: 'win', effect2: 'points', amount2: 3 }]);
    const s = race([mind, b], [...field, { babbo: b.id }], { dice: [6], setup: true, places: 2 });
    const end = playTurn(answer(answer(s, 'target:x0'), 'target:x0'));
    expect(end.phase).toBe('raceResults');
    expect(end.history[0].bonus.p4).toBe(3);
  });
});

describe('copia dei poteri', () => {
  const fast = babbo('turbo', [{ when: 'ownMove', effect: 'steps', amount: 2 }]);

  it('copia a inizio gara il potere di un Babbo scelto e tiene il proprio', () => {
    const b = babbo('sosia', [{ when: 'raceStart', who: 'chosen', effect: 'copy' }, { when: 'ownMove', effect: 'steps', amount: 1 }]);
    const s = race([b, fast], [{ babbo: b.id }, { babbo: fast.id }, { babbo: 'maratoneta' }], { dice: [3], setup: true });
    expect(ids(s)).toEqual(['target:x1', 'target:x2']);
    const custom = answer(s, 'target:x1');
    expect(racerAt(custom, 0).copied).toBe(fast.id);
    expect(pos(playTurn(custom), 0)).toBe(6);
  });

  it('copia i poteri del gioco: fissi, a scelta e di reazione', () => {
    const b = babbo('sosia', [{ when: 'turnStart', who: 'leader', effect: 'copy' }]);
    const pan = playTurn(race([b], [{ babbo: b.id }, { babbo: 'pantofola', pos: 9 }], { dice: [1] }));
    expect(pos(pan, 0)).toBe(3);
    const tele = race([b], [{ babbo: b.id }, { babbo: 'telecomando', pos: 9 }], { dice: [1] });
    expect(ids(tele)).toContain('trip:x1');
    const zen = race([b], [{ babbo: b.id }, { babbo: 'zen', pos: 9 }], { dice: [1] });
    expect(racerAt(zen, 0).copied).toBe('zen');
  });

  it('cambia potere quando cambia il bersaglio e non copia copie, copioni vuoti o poteri di partenza', () => {
    const b = babbo('sosia', [{ when: 'turnStart', who: 'leader', effect: 'copy' }]);
    const c = babbo('sosia2', [{ when: 'turnStart', who: 'leader', effect: 'copy' }]);
    const swap = race([b, fast], [{ babbo: b.id, copied: 'zen' }, { babbo: fast.id, pos: 9 }]);
    expect(racerAt(swap, 0).copied).toBe(fast.id);
    for (const other of [c.id, 'copione', 'smartphone', 'raccomandato', 'motorino']) {
      expect(racerAt(race([b, c], [{ babbo: b.id }, { babbo: other, pos: 9 }]), 0).copied).toBeNull();
    }
  });

  it('una regola copiata prima di muoversi vale già in quel turno', () => {
    const b = babbo('sosia', [{ when: 'beforeMove', who: 'chosen', effect: 'copy', optional: true, limit: 'perRace' }]);
    const s = race([b, fast], [{ babbo: b.id }, { babbo: fast.id, pos: 9 }], { dice: [3] });
    expect(pos(playTurn(s, ['target:x1']), 0)).toBe(5);
    expect(pos(playTurn(s, ['skip']), 0)).toBe(3);
  });

  it('i limiti d\'uso di un potere copiato valgono per tutta la gara', () => {
    const once = babbo('scatto', [{ when: 'turnEnd', effect: 'move', amount: 4, limit: 'perRace' }]);
    const b = babbo('sosia', [{ when: 'turnStart', who: 'leader', effect: 'copy' }]);
    let s = race([b, once], [{ babbo: b.id }, { babbo: once.id, pos: 20 }], { dice: [1, 1, 1] });
    s = playTurn(s);
    expect(pos(s, 0)).toBe(5);
    s = playTurn(playTurn(s));
    expect(pos(s, 0)).toBe(6);
  });

  it('Uovo: sceglie fra tre Babbi pescati fuori gara', () => {
    const b = babbo('uovo', [{ when: 'raceStart', who: 'drawnThree', effect: 'copy' }]);
    const s = race([b], [{ babbo: b.id }, { babbo: P }], { setup: true });
    expect(ids(s)).toHaveLength(3);
    expect(new Set(ids(s)).size).toBe(3);
    expect(ids(s)).not.toContain(`power:${P}`);
    expect(`power:${racerAt(answer(s, ids(s)[1]), 0).copied}`).toBe(ids(s)[1]);
  });

  it('pesca a caso durante la gara e copia il vincitore precedente', () => {
    const b = babbo('funghi', [{ when: 'ownFace', cond: 'faceAtMost', condValue: 2, who: 'drawnOne', effect: 'copy' }]);
    expect(racerAt(playTurn(race([b], [{ babbo: b.id }, { babbo: P }], { dice: [2] })), 0).copied).not.toBeNull();
    expect(racerAt(playTurn(race([b], [{ babbo: b.id }, { babbo: P }], { dice: [3] })), 0).copied).toBeNull();
    const twin = babbo('gemello', [{ when: 'raceStart', who: 'lastWinner', effect: 'copy' }]);
    const res = runGame(botConfig(3, 11, { customBabbi: [twin, babbo('a', [{}]), babbo('b', [{}])], pool: undefined }));
    expect(res.state.phase).toBe('gameResults');
    // Alla prima gara non c'è nessuno da copiare.
    expect(racerAt(race([twin], [{ babbo: twin.id }, { babbo: P }], { setup: true }), 0).copied).toBeNull();
  });

  it('il gemello copia davvero chi ha vinto la gara prima', () => {
    const twin = babbo('gemello', [{ when: 'raceStart', who: 'lastWinner', effect: 'copy' }]);
    let copied = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const pool = [twin.id, 'pantofola', 'zen', 'maratoneta', 'natale', 'ciclista', 'cane', 'golfista', 'pescatore', 'tifoso', 'karaoke', 'divano', 'burlone', 'barbecue', 'tassista', 'cuoco'];
      const log = runGame(botConfig(4, seed, { customBabbi: [twin], pool })).state;
      for (const l of log.log.filter((x) => x.abilityId === twin.id && x.text.includes('copia il potere di'))) {
        const winner = log.history[l.race - 1].podium[0].babboId;
        expect(log.race).toBeNull();
        expect(l.text).toContain(names[winner] ?? '?');
        copied += 1;
      }
    }
    expect(copied).toBeGreaterThan(0);
  });
});

const names: Record<string, string> = {
  pantofola: 'Pantofola', zen: 'Zen', maratoneta: 'Maratoneta', natale: 'Natale', ciclista: 'Ciclista', cane: 'Cane', golfista: 'Golfista',
  pescatore: 'Pescatore', tifoso: 'Tifoso', karaoke: 'Karaoke', divano: 'Divano', burlone: 'Burlone', barbecue: 'Barbecue', tassista: 'Tassista', cuoco: 'Cuoco',
};

describe('regole ed editor', () => {
  it('descrizioni', () => {
    const d = (r: Partial<CustomRule>) => describeRule(normalizeRule(r));
    expect(d({ when: 'otherStopsHere', who: 'trigger', effect: 'duel' })).toBe(
      'Quando un altro Babbo si ferma sulla sua casella, sfida ai dadi quel Babbo (a pari vince lui): chi vince avanza di 2.',
    );
    expect(d({ when: 'beforeMove', effect: 'guessFace', link: 'win', effect2: 'points', amount2: 2 })).toBe(
      'Nel suo turno, prima di muoversi, pronostica il numero che tirerà; se indovina, guadagna 2 punti.',
    );
    expect(d({ when: 'raceStart', effect: 'predictWinner' })).toBe(
      "All'inizio della gara pronostica chi vincerà la gara; se indovina, prende subito il primo posto a premio ancora libero.",
    );
    expect(d({ when: 'turnStart', who: 'leader', effect: 'copy' })).toBe("All'inizio del suo turno, copia il potere del Babbo più avanti.");
    expect(d({ when: 'passes', who: 'trigger', effect: 'eliminate' })).toBe('Quando sorpassa un altro Babbo, il Babbo sorpassato viene eliminato dalla gara.');
  });

  it('i pronostici hanno sempre un secondo effetto e ogni posta è valida', () => {
    const g = normalizeRule({ when: 'beforeMove', effect: 'guessFace' });
    expect(g.link).toBe('win');
    expect(allowedLinks(g)).toEqual(['win', 'lose']);
    for (const s of STAKES) {
      const r = normalizeRule({ when: 'turnStart', who: 'leader', effect: 'duel', stake: s.id });
      expect(normalizeRule(r)).toEqual(r);
      expect(r.link).toBe(s.id === 'nothing' ? 'win' : undefined);
      expect(r.amount === undefined).toBe(s.amount === undefined);
    }
    expect(ruleWarning(normalizeRule({ when: 'passes', who: 'trigger', effect: 'eliminate' }))).toContain('eliminare');
  });

  it('CPU: campionati pieni di copie, pronostici, duelli ed eliminazioni', () => {
    const defs = [
      babbo('c1', [{ when: 'raceStart', who: 'chosen', effect: 'copy' }]),
      babbo('c2', [{ when: 'raceStart', who: 'drawnThree', effect: 'copy' }]),
      babbo('c3', [{ when: 'turnStart', who: 'leader', effect: 'copy' }]),
      babbo('c4', [{ when: 'ownFace', cond: 'faceAtMost', condValue: 2, who: 'drawnOne', effect: 'copy' }]),
      babbo('p1', [{ when: 'raceStart', effect: 'predictWinner' }]),
      babbo('p2', [{ when: 'beforeMove', effect: 'guessFace', link: 'win', effect2: 'extraTurn', limitCount: 9 }]),
      babbo('p3', [{ when: 'beforeMove', effect: 'guessParity', optional: true, link: 'win', effect2: 'move', amount2: 2 }]),
      babbo('d1', [{ when: 'otherStopsHere', who: 'trigger', effect: 'duel' }, { when: 'beforeMove', who: 'chosenHere', effect: 'duel', optional: true }]),
      babbo('d2', [{ when: 'stops', who: 'nearestAhead', effect: 'duel', stake: 'loserBack', amount: 3 }]),
      babbo('d3', [{ when: 'turnEnd', who: 'leader', effect: 'duel', stake: 'loserOut', limit: 'perRace' }]),
      babbo('e1', [{ when: 'stops', cond: 'groupExactly', condValue: 1, who: 'sameCell', effect: 'eliminate' }]),
      babbo('e2', [{ when: 'ownFace', cond: 'faceIs', condValue: 6, who: 'self', effect: 'eliminate' }, { when: 'ownMove', effect: 'steps', amount: 3 }]),
      babbo('e3', [{ when: 'passes', who: 'trigger', effect: 'eliminate', limit: 'perRace' }]),
      babbo('x1', [{ when: 'insteadOfRoll', who: 'chosen', effect: 'duel', stake: 'winnerSteals', amount: 1 }]),
      babbo('x2', [{ when: 'wouldTrip', who: 'trigger', effect: 'duel', stake: 'loserTrips' }]),
      babbo('x3', [{ when: 'beforeMove', who: 'chosen', effect: 'copy', limit: 'perRace' }]),
    ];
    const seen: Record<string, number> = { copia: 0, Duello: 0, eliminato: 0, indovinato: 0, previsto: 0 };
    for (let k = 0; k < 12; k++) {
      // Metà campionati anche con i Babbi del gioco, da copiare.
      const pool = k % 2 === 0 ? defs.map((d) => d.id) : undefined;
      const res = runGame(botConfig(3 + (k % 2), 900 + k, { customBabbi: defs, pool }));
      expect(res.state.phase).toBe('gameResults');
      expect(res.state.log.filter((l) => l.kind === 'warning').map((l) => l.text)).toEqual([]);
      for (const w of Object.keys(seen)) seen[w] += res.state.log.filter((l) => l.text.includes(w)).length;
    }
    for (const w of Object.keys(seen)) expect(seen[w], w).toBeGreaterThan(0);
  });
});
