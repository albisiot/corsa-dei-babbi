// Blocchi dell'editor aggiunti per ricreare i poteri dei documenti: condizioni sulle distanze e
// sui punti, dado e movimento, effetti collegati, fine gara.
import { describe, expect, it } from 'vitest';
import {
  CONDITIONS, EFFECTS, TARGETS, TRIGGERS,
  allowedConditions, allowedEffects, allowedEffects2, allowedLinks, allowedTargets, allowedTargets2, linkRequired,
  describeRule, normalizeRule, ruleWarning, validateCustomBabbo,
} from './custom';
import { botConfig, runGame } from './simulation';
import { answer, makeRaceState, playTurn, points, pos, racerAt } from './testkit';
import type { CustomBabboDef, CustomRule, GameState } from './types';

function babbo(id: string, rules: Partial<CustomRule>[]): CustomBabboDef {
  return {
    id: `mio-${id}`, custom: true, name: `Babbo ${id}`, power: `Potere ${id}`, text: '', category: 'velocità', rating: 5,
    look: { skin: '#f3cfb1', hair: '#6b4a2b', shirt: '#2f6fb3', hat: 'none', beard: 'none', glasses: 'none' },
    rules: rules.map((r) => normalizeRule(r)),
  };
}

type R = { babbo: string; pos?: number; owner?: number; tripped?: boolean };
const race = (b: CustomBabboDef, racers: R[], opts: { dice?: number[]; places?: number } = {}): GameState => {
  expect(validateCustomBabbo(b)).toEqual([]);
  return makeRaceState({ racers, custom: [b], ...opts });
};
/** Pescatore: potere innocuo (conta solo con un 1). */
const P = 'pescatore';
const give = (s: GameState, player: number, n: number): GameState => {
  const c = structuredClone(s);
  c.ledger.push({ id: 9000 + player, playerId: `p${player + 1}`, race: 0, delta: n, reason: 'prova', kind: 'bonus' });
  return c;
};

describe('nuove condizioni', () => {
  const step = (cond: CustomRule['cond'], condValue?: number) => babbo('cond', [{ when: 'ownMove', cond, condValue, effect: 'steps', amount: 2 }]);
  const cases: [CustomRule['cond'], number | undefined, number, number[], boolean][] = [
    ['notLast', undefined, 5, [3, 9], true],
    ['notLast', undefined, 3, [3, 9], false],
    ['notLeader', undefined, 5, [3, 9], true],
    ['notLeader', undefined, 9, [3, 9], false],
    ['lastAlone', undefined, 2, [3, 9], true],
    ['lastAlone', undefined, 3, [3, 9], false],
    ['leadAlone', undefined, 10, [3, 9], true],
    ['leadAlone', undefined, 9, [3, 9], false],
    ['leadBy', 4, 13, [3, 9], true],
    ['leadBy', 4, 12, [3, 9], false],
    ['othersFarAhead', 5, 2, [7, 9], true],
    ['othersFarAhead', 5, 3, [7, 9], false],
    ['someoneWithin', 1, 4, [3, 9], true],
    ['someoneWithin', 1, 6, [3, 9], false],
    ['nobodyWithin', 1, 6, [3, 9], true],
    ['nobodyWithin', 1, 8, [3, 9], false],
    ['nobodyWithin', 1, 0, [0, 0], true],
    ['someoneExactly', 1, 8, [3, 9], true],
    ['someoneExactly', 1, 7, [3, 9], false],
    ['groupExactly', 1, 3, [3, 9], true],
    ['groupExactly', 1, 3, [3, 3], false],
    ['notPastHalf', undefined, 15, [3, 9], true],
    ['notPastHalf', undefined, 16, [3, 9], false],
  ];
  it.each(cases)('%s %s dalla casella %i con altri a %j: %s', (cond, v, at, others, yes) => {
    const b = step(cond, v);
    const s = playTurn(race(b, [{ babbo: b.id, pos: at }, ...others.map((p) => ({ babbo: P, pos: p }))], { dice: [3] }));
    expect(pos(s, 0)).toBe(at + (yes ? 5 : 3));
  });

  it('punti del proprio giocatore', () => {
    const b = step('pointsAtLeast', 3);
    const s = race(b, [{ babbo: b.id }, { babbo: P, pos: 9 }], { dice: [3] });
    expect(pos(playTurn(give(s, 0, 2)), 0)).toBe(3);
    expect(pos(playTurn(give(s, 0, 3)), 0)).toBe(5);
  });

  it("condizioni sull'altro Babbo: distanza e punti", () => {
    const b = babbo('vicino', [{ when: 'othersMove', cond: 'otherWithin', condValue: 1, cond2: 'otherPointsAtLeast', cond2Value: 2, effect: 'steps', amount: -2 }]);
    const s = race(b, [{ babbo: P, pos: 4 }, { babbo: b.id, pos: 5 }], { dice: [4] });
    expect(pos(playTurn(s), 0)).toBe(8);
    expect(pos(playTurn(give(s, 0, 2)), 0)).toBe(6);
  });
});

describe('dado e movimento', () => {
  it('Blunderdog: triplica se ultimo, altrimenti va all\'indietro', () => {
    const b = babbo('cane', [
      { when: 'ownMove', cond: 'isLast', effect: 'triple' },
      { when: 'ownMove', cond: 'notLast', effect: 'reverse' },
    ]);
    expect(pos(playTurn(race(b, [{ babbo: b.id, pos: 2 }, { babbo: P, pos: 9 }], { dice: [3] })), 0)).toBe(11);
    expect(pos(playTurn(race(b, [{ babbo: b.id, pos: 9 }, { babbo: P, pos: 2 }], { dice: [3] })), 0)).toBe(6);
  });

  it('Le Saboteur: il 3 altrui va all\'indietro, e due inversioni si annullano', () => {
    const b = babbo('sab', [{ when: 'othersMove', cond: 'faceIs', condValue: 3, effect: 'reverse' }]);
    expect(pos(playTurn(race(b, [{ babbo: P, pos: 9 }, { babbo: b.id, pos: 5 }], { dice: [3] })), 0)).toBe(6);
    expect(pos(playTurn(race(b, [{ babbo: P, pos: 9 }, { babbo: b.id, pos: 5 }], { dice: [4] })), 0)).toBe(13);
    // Il Babbo Retromarcia in testa da solo andrebbe già all'indietro.
    expect(pos(playTurn(race(b, [{ babbo: 'retromarcia', pos: 9 }, { babbo: b.id, pos: 5 }], { dice: [3] })), 0)).toBe(12);
  });

  it('Stunner: i dadi dei vicini valgono 1', () => {
    const b = babbo('stun', [{ when: 'othersMove', cond: 'otherWithin', condValue: 1, effect: 'maxDie', amount: 1 }]);
    expect(pos(playTurn(race(b, [{ babbo: P, pos: 4 }, { babbo: b.id, pos: 5 }], { dice: [6] })), 0)).toBe(5);
    expect(pos(playTurn(race(b, [{ babbo: P, pos: 3 }, { babbo: b.id, pos: 5 }], { dice: [6] })), 0)).toBe(9);
  });

  it('Party Pooper: fa ritirare i 6 e avanza di 1', () => {
    const b = babbo('party', [{ when: 'otherRolled', cond: 'faceIs', condValue: 6, effect: 'forceReroll', link: 'and', effect2: 'move', who2: 'self', amount2: 1 }]);
    const s = playTurn(race(b, [{ babbo: P }, { babbo: b.id, pos: 8 }], { dice: [6, 2] }));
    expect([pos(s, 0), pos(s, 1)]).toEqual([2, 9]);
    const n = playTurn(race(b, [{ babbo: P }, { babbo: b.id, pos: 8 }], { dice: [5, 2] }));
    expect([pos(n, 0), pos(n, 1)]).toEqual([5, 8]);
  });

  it('più dadi: il più alto, il più basso, la somma', () => {
    const roll = (effect: CustomRule['effect'], amount: number, dice: number[]) => {
      const b = babbo('dadi', [{ when: 'rolling', effect, amount }]);
      return pos(playTurn(race(b, [{ babbo: b.id }, { babbo: P, pos: 20 }], { dice })), 0);
    };
    expect(roll('rollBest', 3, [2, 5, 4])).toBe(5);
    expect(roll('rollWorst', 2, [2, 5])).toBe(2);
    expect(roll('rollSum', 3, [6, 5, 4])).toBe(15);
  });

  it('Gambe e Talpa: movimento senza tirare, con i modificatori', () => {
    const b = babbo('talpa', [
      { when: 'insteadOfRoll', cond: 'nobodyWithin', condValue: 1, effect: 'walk', amount: 6, link: 'and', effect2: 'points', amount2: 1 },
      { when: 'ownMove', effect: 'steps', amount: 1 },
    ]);
    const s = playTurn(race(b, [{ babbo: b.id, pos: 3 }, { babbo: P, pos: 9 }]), ['custom:0']);
    expect(pos(s, 0)).toBe(10);
    expect(points(s, 0)).toBe(1);
    const near = race(b, [{ babbo: b.id, pos: 3 }, { babbo: P, pos: 4 }]);
    expect(near.decision?.options.map((o) => o.id)).toEqual(['roll']);
  });
});

describe('effetti collegati', () => {
  it('Cheerleader: gli ultimi avanzano di 2, e poi lui di 1', () => {
    const b = babbo('cheer', [{ when: 'beforeMove', who: 'allLast', effect: 'move', amount: 2, optional: true, link: 'and', effect2: 'move', who2: 'self', amount2: 1 }]);
    const s = race(b, [{ babbo: b.id, pos: 5 }, { babbo: P, pos: 2 }, { babbo: P, pos: 2 }], { dice: [3] });
    const used = playTurn(s, ['use']);
    expect([0, 1, 2].map((i) => pos(used, i))).toEqual([9, 4, 4]);
    const no = playTurn(s, ['skip']);
    expect([0, 1, 2].map((i) => pos(no, i))).toEqual([8, 2, 2]);
  });

  it('Kraken: raduna tutti e li fa inciampare, una volta per gara', () => {
    const b = babbo('krak', [{ when: 'beforeMove', who: 'allOthers', effect: 'warpToMe', optional: true, limit: 'perRace', link: 'and', effect2: 'trip', who2: 'same' }]);
    const s = answer(race(b, [{ babbo: b.id, pos: 5 }, { babbo: P, pos: 9 }, { babbo: P, pos: 2 }]), 'use');
    expect([pos(s, 1), pos(s, 2)]).toEqual([5, 5]);
    expect([racerAt(s, 1).tripped, racerAt(s, 2).tripped]).toEqual([true, true]);
  });

  it('Hotel: chi arriva paga 1 punto o inciampa; i compagni di squadra sono esenti', () => {
    const b = babbo('hotel', [{ when: 'otherStopsHere', who: 'trigger', effect: 'steal', amount: 1, link: 'else', effect2: 'trip', who2: 'trigger' }]);
    const s = race(b, [{ babbo: P, pos: 2 }, { babbo: b.id, pos: 5 }], { dice: [3] });
    const poor = playTurn(s);
    expect([racerAt(poor, 0).tripped, points(poor, 1)]).toEqual([true, 0]);
    const rich = playTurn(give(s, 0, 2));
    expect([racerAt(rich, 0).tripped, points(rich, 0), points(rich, 1)]).toEqual([false, 1, 1]);
    const mate = playTurn(race(b, [{ babbo: P, pos: 2, owner: 0 }, { babbo: b.id, pos: 5, owner: 0 }, { babbo: P, pos: 9, owner: 1 }], { dice: [3] }));
    expect(racerAt(mate, 0).tripped).toBe(false);
  });

  it('«se non può»: senza bersagli vale il secondo effetto', () => {
    const b = babbo('alt', [{ when: 'turnStart', who: 'aheadWithin', range: 2, effect: 'trip', link: 'else', effect2: 'points', amount2: 1 }]);
    expect(points(race(b, [{ babbo: b.id, pos: 5 }, { babbo: P, pos: 9 }]), 0)).toBe(1);
    const hit = race(b, [{ babbo: b.id, pos: 5 }, { babbo: P, pos: 7 }]);
    expect([points(hit, 0), racerAt(hit, 1).tripped]).toEqual([0, true]);
  });

  it('«gli stessi»: solo chi non può pagare subisce l\'alternativa', () => {
    const b = babbo('tassa', [{ when: 'turnEnd', who: 'allOthers', effect: 'losePoints', amount: 1, link: 'else', effect2: 'trip', who2: 'same' }]);
    const s = playTurn(give(race(b, [{ babbo: b.id }, { babbo: P, pos: 9 }, { babbo: P, pos: 12 }], { dice: [2] }), 1, 1));
    expect([racerAt(s, 1).tripped, racerAt(s, 2).tripped, points(s, 1)]).toEqual([false, true, 0]);
  });

  it('Diva: da ultima si scambia col primo, altrimenti con l\'ultimo', () => {
    const b = babbo('diva', [
      { when: 'turnStart', cond: 'isLast', who: 'leader', effect: 'swap' },
      { when: 'turnStart', cond: 'notLast', who: 'last', effect: 'swap' },
    ]);
    const last = race(b, [{ babbo: b.id, pos: 2 }, { babbo: P, pos: 9 }, { babbo: P, pos: 5 }]);
    expect([0, 1, 2].map((i) => pos(last, i))).toEqual([9, 2, 5]);
    const mid = race(b, [{ babbo: b.id, pos: 7 }, { babbo: P, pos: 9 }, { babbo: P, pos: 5 }]);
    expect([0, 1, 2].map((i) => pos(mid, i))).toEqual([5, 9, 7]);
  });

  it('Hopfrog e Romantico', () => {
    const hop = babbo('hop', [{ when: 'turnEnd', cond: 'someoneExactly', condValue: 1, effect: 'extraTurn', limit: 'perRace', limitCount: 9 }]);
    expect(playTurn(race(hop, [{ babbo: hop.id }, { babbo: P, pos: 4 }], { dice: [3] })).race?.turn?.racerId).toBe('x0');
    const rom = babbo('rom', [
      { when: 'stops', cond: 'groupExactly', condValue: 1, effect: 'move', who: 'self', amount: 2 },
      { when: 'otherStops', cond: 'otherCellExactly', condValue: 2, effect: 'move', who: 'self', amount: 2 },
    ]);
    const pair = playTurn(race(rom, [{ babbo: P }, { babbo: rom.id, pos: 9 }, { babbo: P, pos: 3 }], { dice: [3] }));
    expect(pos(pair, 1)).toBe(11);
    const single = playTurn(race(rom, [{ babbo: P }, { babbo: rom.id, pos: 9 }, { babbo: P, pos: 3 }], { dice: [4] }));
    expect(pos(single, 1)).toBe(9);
    expect(pos(playTurn(race(rom, [{ babbo: rom.id }, { babbo: P, pos: 3 }], { dice: [3] })), 0)).toBe(5);
  });
});

describe('fine gara', () => {
  it('Spoilsport: chiude la gara e prende 3 punti; i posti rimasti non si assegnano', () => {
    const b = babbo('spoil', [{ when: 'turnStart', cond: 'othersFarAhead', condValue: 5, effect: 'endRace', link: 'and', effect2: 'points', amount2: 3 }]);
    const s = race(b, [{ babbo: b.id, pos: 1 }, { babbo: P, pos: 6 }]);
    expect(s.phase).toBe('raceResults');
    expect([points(s, 0), points(s, 1)]).toEqual([3, 0]);
    expect(race(b, [{ babbo: b.id, pos: 2 }, { babbo: P, pos: 6 }]).phase).toBe('racing');
  });

  it('Gloth: 3 punti a fine gara se non ha superato metà pista', () => {
    const b = babbo('gloth', [{ when: 'raceEnd', cond: 'notPastHalf', effect: 'points', amount: 3 }]);
    const end = (at: number) => playTurn(race(b, [{ babbo: P, pos: 29 }, { babbo: b.id, pos: at }, { babbo: P, pos: 3 }], { dice: [2], places: 1 }));
    expect(end(15).history[0].bonus.p2).toBe(3);
    expect(end(16).history[0].bonus.p2).toBe(0);
  });

  it('premio a chi è arrivato in un certo posto', () => {
    const b = babbo('primo', [
      { when: 'raceEnd', cond: 'placeIs', condValue: 1, effect: 'points', amount: 2 },
      { when: 'raceEnd', cond: 'offPodium', effect: 'points', amount: 1 },
    ]);
    const win = playTurn(race(b, [{ babbo: b.id, pos: 29 }, { babbo: P, pos: 3 }], { dice: [2], places: 1 }));
    expect(win.history[0].bonus.p1).toBe(2);
    const lose = playTurn(race(b, [{ babbo: P, pos: 29 }, { babbo: b.id, pos: 3 }], { dice: [2], places: 1 }));
    expect(lose.history[0].bonus.p2).toBe(1);
  });

  it('Precisino: gli altri arrivano al traguardo solo con il numero esatto', () => {
    const b = babbo('preciso', [{ when: 'otherOvershoots', effect: 'none' }]);
    const go = (die: number) => playTurn(race(b, [{ babbo: P, pos: 27 }, { babbo: b.id, pos: 3 }, { babbo: P, pos: 5 }], { dice: [die] }));
    expect(pos(go(4), 0)).toBe(27);
    expect(racerAt(go(3), 0).place).toBe(1);
    const self = playTurn(race(b, [{ babbo: b.id, pos: 27 }, { babbo: P, pos: 3 }, { babbo: P, pos: 5 }], { dice: [6] }));
    expect(racerAt(self, 0).place).toBe(1);
  });
});

describe('descrizioni e combinazioni', () => {
  it('descrive gli effetti collegati e la fine gara', () => {
    const d = (r: Partial<CustomRule>) => describeRule(normalizeRule(r));
    expect(d({ when: 'otherStopsHere', who: 'trigger', effect: 'steal', amount: 1, link: 'else', effect2: 'trip', who2: 'trigger' })).toBe(
      'Quando un altro Babbo si ferma sulla sua casella, ruba 1 punto al giocatore di quel Babbo; se non può, quel Babbo inciampa.',
    );
    expect(d({ when: 'turnStart', who: 'allLast', effect: 'move', amount: 2, link: 'and', effect2: 'move', who2: 'self', amount2: 1 })).toBe(
      "All'inizio del suo turno, tutti i Babbi più indietro avanzano di 2, e poi lui avanza di 1.",
    );
    expect(d({ when: 'otherOvershoots', effect: 'none' })).toBe('Quando un altro Babbo supererebbe il traguardo, quel Babbo resta dov’è.');
    expect(d({ when: 'raceEnd', cond: 'notPastHalf', effect: 'points', amount: 3 })).toBe('A fine gara, se non ha superato metà pista, guadagna 3 punti.');
    expect(d({ when: 'otherRolled', cond: 'faceIs', condValue: 6, effect: 'forceReroll' })).toBe(
      'Appena un altro Babbo ha tirato il dado, se il dado fa 6, quel Babbo deve ritirarlo.',
    );
  });

  it('i Babbi salvati prima dei nuovi blocchi restano identici', () => {
    const old: CustomRule = { when: 'turnStart', cond: 'always', who: 'self', effect: 'move', amount: 1, limit: 'always', optional: undefined };
    expect(validateCustomBabbo({ ...babbo('vecchio', [{}]), rules: [old] })).toEqual([]);
    expect(normalizeRule(old).link).toBeUndefined();
  });

  it('segnala le regole che possono bloccare la gara', () => {
    const stop: Partial<CustomRule> = { when: 'othersMove', effect: 'reverse' };
    expect(ruleWarning(normalizeRule(stop))).toContain('bloccarsi');
    expect(ruleWarning(normalizeRule({ ...stop, limit: 'perRace' }))).toBeNull();
    expect(ruleWarning(normalizeRule({ when: 'turnStart', effect: 'endRace' }))).toContain('condizione');
    expect(ruleWarning(normalizeRule({ when: 'turnStart', effect: 'move' }))).toBeNull();
  });

  // Sono decine di migliaia: si raccolgono gli errori e si controlla una volta sola per momento.
  it.each(TRIGGERS.map((t) => [t.id, t] as const))('ogni combinazione offerta dall\'editor è valida e descritta: %s', (_, t) => {
    const wrong: string[] = [];
    let seen = 0;
    {
      for (const effect of allowedEffects(t.id)) {
        for (const who of allowedTargets(t.id, effect)) {
          const base = normalizeRule({ when: t.id, effect, who });
          for (const link of [...(linkRequired(base) ? [] : [undefined]), ...allowedLinks(base)]) {
            for (const effect2 of link ? allowedEffects2(t.id, effect) : [undefined]) {
              for (const who2 of effect2 ? allowedTargets2(base, effect2) : [undefined]) {
                const rule = normalizeRule({ ...base, link, effect2, who2 });
                const same = rule.effect === effect && rule.who === who && rule.link === link && rule.effect2 === effect2 && rule.who2 === who2;
                const text = describeRule(rule);
                seen += 1;
                if (!same || JSON.stringify(normalizeRule(rule)) !== JSON.stringify(rule) || /\bN\b|undefined|NaN| {2}/.test(text)) wrong.push(`${JSON.stringify(rule)} ${text}`);
              }
            }
          }
        }
      }
      for (const cond of allowedConditions(t.id)) {
        expect(describeRule(normalizeRule({ when: t.id, cond }))).not.toMatch(/\bN\b|undefined/);
      }
    }
    expect(seen).toBeGreaterThan(0);
    expect(wrong).toEqual([]);
  });

  it('nessun nome doppio nel vocabolario', () => {
    expect(new Set([...CONDITIONS, ...EFFECTS, ...TARGETS].map((x) => x.id)).size).toBe(CONDITIONS.length + EFFECTS.length + TARGETS.length);
  });

  it('CPU: campionati con Babbi dalle regole casuali, senza catene infinite né blocchi', () => {
    let seed = 7;
    const rnd = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    const pick = <T,>(list: readonly T[]): T => list[rnd(list.length)];
    const randomRule = (): CustomRule => {
      const when = pick(TRIGGERS).id;
      const effect = pick(allowedEffects(when));
      const base = normalizeRule({
        when, effect, who: pick(allowedTargets(when, effect)), cond: pick(allowedConditions(when)), condValue: rnd(6) + 1,
        amount: rnd(9) - 4, range: rnd(6) + 1, optional: rnd(2) === 0, limit: pick(['always', 'perRound', 'perRace'] as const),
      });
      const link = pick([undefined, ...allowedLinks(base)]);
      const effect2 = pick(allowedEffects2(when, effect));
      const rule = normalizeRule({ ...base, link, effect2, who2: pick(allowedTargets2(base, effect2)), amount2: rnd(7) - 3 });
      // Le regole che l'editor segnala possono davvero bloccare una gara: qui hanno un limite.
      return ruleWarning(rule) ? normalizeRule({ ...rule, limit: 'perRace', limitCount: 2 }) : rule;
    };
    for (let k = 0; k < 12; k++) {
      const defs = Array.from({ length: 24 }, (_, i) => babbo(`caso-${k}-${i}`, [randomRule(), randomRule(), randomRule()]));
      const res = runGame(botConfig(3 + (k % 4), 5000 + k, { customBabbi: defs, pool: defs.map((d) => d.id) }));
      expect(res.state.phase).toBe('gameResults');
      const cut = res.state.log.filter((l) => l.kind === 'warning').map((l) => l.text);
      expect(cut).toEqual([]);
    }
  });
});
