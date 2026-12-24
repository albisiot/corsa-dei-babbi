// I personaggi che prima l'editor non sapeva ricreare: ognuno è fatto solo con i blocchi.
import { describe, expect, it } from 'vitest';
import { customDefOf } from './babbi';
import { describeRule, normalizeRule, validateCustomBabbo } from './custom';
import { botConfig, runGame } from './simulation';
import { answer, makeRaceState, playTurn, points, pos, racerAt } from './testkit';
import type { CustomBabboDef, CustomRule, GameState } from './types';

/** Ogni scelta deve esistere nell'editor: se una venisse corretta, il personaggio non sarebbe ricreabile. */
function babbo(id: string, rules: Partial<CustomRule>[]): CustomBabboDef {
  return {
    id: `mio-${id}`, custom: true, name: `Babbo ${id}`, power: `Potere ${id}`, text: '', category: 'copia', rating: 5,
    look: { skin: '#f3cfb1', hair: '#6b4a2b', shirt: '#2f6fb3', hat: 'none', beard: 'none', glasses: 'none' },
    rules: rules.map((r) => {
      const full = normalizeRule(r);
      expect(full).toMatchObject(r);
      return full;
    }),
  };
}
type R = { babbo: string; pos?: number; owner?: number; tripped?: boolean; copied?: string };
const race = (custom: CustomBabboDef[], racers: R[], opts: { dice?: number[]; places?: number; setup?: boolean; racesCount?: number } = {}): GameState => {
  for (const b of custom) expect(validateCustomBabbo(b)).toEqual([]);
  return makeRaceState({ racers, custom, ...opts });
};
const ids = (s: GameState) => s.decision?.options.map((o) => o.id) ?? [];
const give = (s: GameState, player: number, n: number): GameState => {
  const c = structuredClone(s);
  c.ledger.push({ id: 9000 + player, playerId: `p${player + 1}`, race: 0, delta: n, reason: 'prova', kind: 'bonus' });
  return c;
};
/** Babbo senza effetti in questi test. */
const N = babbo('nulla', [{ when: 'raceEnd', cond: 'placeIs', condValue: 6, effect: 'points' }]);
const P = N.id;
const fast = babbo('turbo', [{ when: 'ownMove', effect: 'steps', amount: 2 }]);

const C = {
  morso: babbo('morso', [
    { when: 'ownFace', cond: 'faceAtMost', condValue: 2, effect: 'mark' },
    { when: 'passes', cond: 'ruleFired', condValue: 1, who: 'trigger', effect: 'eliminate' },
  ]),
  bluff: babbo('bluff', [{ when: 'insteadOfRoll', effect: 'bluff' }]),
  critico: babbo('critico', [{ when: 'otherRolled', cond: 'otherAhead', effect: 'forceReroll', optional: true }]),
  dadologo: babbo('dadologo', [
    { when: 'otherRolled', effect: 'offerReroll', link: 'and', effect2: 'move', who2: 'self', amount2: 1 },
    { when: 'afterRoll', effect: 'reroll' },
  ]),
  doppio: babbo('doppio', [{ when: 'otherWouldFinish', cond: 'noWinnerYet', who: 'trigger', effect: 'eliminate', link: 'and', effect2: 'copy', who2: 'trigger', limit: 'perRace' }]),
  cinghiale: babbo('cinghiale', [{ when: 'raceStart', effect: 'mount' }]),
  rospo: babbo('rospo', [{ when: 'ownMove', effect: 'leap' }]),
  nemesi: babbo('nemesi', [{ when: 'otherFace', effect: 'match', link: 'win', effect2: 'moveFace' }]),
  nullo: babbo('nullo', [
    { when: 'aura', cond: 'otherAhead', effect: 'silence' },
    { when: 'othersMove', cond: 'otherAhead', effect: 'steps', amount: -1 },
  ]),
  festa: babbo('festa', [{ when: 'turnStart', who: 'allOthers', effect: 'moveCloser', amount: 1 }, { when: 'ownMove', effect: 'steps', amount: 1, per: 'othersOnCell' }]),
  pinguino: babbo('pinguino', [
    { when: 'passed', who: 'self', effect: 'trip' },
    { when: 'trippedTurn', effect: 'slide' },
    { when: 'ownMove', cond: 'wasTripped', effect: 'double' },
  ]),
  ripeti: babbo('ripeti', [{ when: 'raceEnd', effect: 'rerun' }]),
  scatto: babbo('scatto', [{ when: 'otherPower', who: 'self', effect: 'move', amount: 1 }]),
  spaccone: babbo('spaccone', [{ when: 'afterRoll', effect: 'push' }]),
  skipper: babbo('skipper', [
    { when: 'otherFace', cond: 'faceIs', condValue: 1, effect: 'nextTurn' },
    { when: 'ownFace', cond: 'faceIs', condValue: 1, effect: 'nextTurn' },
  ]),
  anima: babbo('anima', [
    { when: 'raceStart', who: 'chosen', effect: 'bond' },
    { when: 'turnStart', cond: 'bondWithin', condValue: 5, who: 'bonded', effect: 'warpToTarget' },
  ]),
  demone: babbo('demone', [
    { when: 'ownMove', effect: 'steps', amount: 1, per: 'ownPoints' },
    { when: 'turnStart', cond: 'leadBy', condValue: 4, who: 'self', effect: 'eliminate' },
  ]),
  patrigno: babbo('patrigno', [
    { when: 'othersMove', cond: 'otherIsNext', effect: 'steps', amount: 2 },
    { when: 'otherFinishes', cond: 'otherWon', cond2: 'otherIsNext', effect: 'points', amount: 3 },
  ]),
  streaker: babbo('streaker', [{ when: 'mainPasses', effect: 'points', amount: 1 }]),
  scroccone: babbo('scroccone', [{ when: 'otherLeaves', who: 'trigger', effect: 'follow' }]),
  scambista: babbo('scambista', [{ when: 'turnEnd', who: 'chosenNear', range: 1, effect: 'swapOwner', optional: true }]),
  coda: babbo('coda', [{ when: 'beforeMove', who: 'nearestAhead', effect: 'warpBehind', optional: true }]),
  idrante: babbo('idrante', [{ when: 'turnEnd', who: 'aheadRoll', effect: 'trip' }]),
  terzo: babbo('terzo', [{ when: 'beforeMove', who: 'pairCell', effect: 'warpToTarget', optional: true }]),
  dadi: babbo('dadi', [{ when: 'rolling', effect: 'rollPair', amount: 6 }]),
  disturbo: babbo('disturbo', [{ when: 'otherTurnEnd', cond: 'otherMovedAtMost', condValue: 1, who: 'self', effect: 'move', amount: 2 }]),
  magico: babbo('magico', [
    { when: 'ownMove', cond: 'faceIs', condValue: 1, effect: 'steps', amount: 6 },
    { when: 'ownFace', cond: 'faceIs', condValue: 2, who: 'allLast', effect: 'warpToMe' },
    { when: 'ownMove', cond: 'faceIs', condValue: 2, effect: 'cancelMove' },
    { when: 'ownFace', cond: 'faceIs', condValue: 3, who: 'leader', effect: 'warpToTarget', link: 'and', effect2: 'trip', who2: 'sameCell' },
    { when: 'ownMove', cond: 'faceIs', condValue: 3, effect: 'cancelMove' },
    { when: 'turnEnd', cond: 'turnFaceIs', condValue: 4, effect: 'extraTurn', limit: 'perRace', limitCount: 9 },
    { when: 'ownFace', cond: 'faceIs', condValue: 5, who: 'allLeaders', effect: 'move', amount: -5 },
    { when: 'ownMove', cond: 'faceIs', condValue: 5, effect: 'cancelMove' },
    { when: 'passes', cond: 'turnFaceIs', condValue: 6, who: 'trigger', effect: 'trip' },
  ]),
  funghi: babbo('funghi', [{ when: 'ownFace', cond: 'faceAtMost', condValue: 2, who: 'drawnOne', effect: 'copyMore' }]),
  siamese: babbo('siamese', [{ when: 'always', who: 'leader', effect: 'copy' }]),
  lepre: babbo('lepre', [{ when: 'ownMove', effect: 'steps', amount: 2 }, { when: 'ownMove', cond: 'leadAlone', effect: 'cancelMove' }]),
};
const go = (b: CustomBabboDef, racers: R[], dice: number[], choices: string[] = [], extra: CustomBabboDef[] = []) => playTurn(race([b, N, ...extra], racers, { dice }), choices);

describe('trasformazioni e poteri degli altri', () => {
  it('Bite Mark: con 1 o 2 si trasforma e da lì elimina chi supera', () => {
    const f = [{ babbo: C.morso.id, pos: 10 }, { babbo: P, pos: 11 }, { babbo: P, pos: 14 }];
    const s = go(C.morso, f, [2, 1, 4]);
    expect(racerAt(s, 1).status).toBe('out');
    expect(racerAt(s, 2).status).toBe('active');
    // Resta trasformato anche nei turni dopo, con qualunque dado.
    let t = s;
    while (t.race && t.race.turn?.racerId !== 'x0') t = playTurn(t);
    expect(racerAt(playTurn(t), 2).status).toBe('out');
    expect(racerAt(go(C.morso, f, [3]), 1).status).toBe('active');
  });

  it('una trasformazione copiata continua a guardare la regola giusta', () => {
    const b = babbo('morso2', [{ when: 'raceStart', effect: 'points', amount: 1 }, { when: 'ownFace', cond: 'faceAtMost', condValue: 2, effect: 'mark' }, { when: 'passes', cond: 'ruleFired', condValue: 2, who: 'trigger', effect: 'eliminate' }]);
    const run = (die: number) => racerAt(go(fast, [{ babbo: fast.id, pos: 10, copied: b.id }, { babbo: P, pos: 11 }, { babbo: P }], [die], [], [b]), 1).status;
    expect([run(2), run(3)]).toEqual(['out', 'active']);
  });

  it('Doppelgängster: il primo che starebbe per vincere è eliminato e gli lascia il potere', () => {
    const s = race([C.doppio, fast, N], [{ babbo: fast.id, pos: 28 }, { babbo: C.doppio.id, pos: 3 }, { babbo: P, pos: 28 }, { babbo: P }], { dice: [6, 1, 6] });
    const one = playTurn(s);
    expect(racerAt(one, 0)).toMatchObject({ status: 'out', place: null });
    expect(racerAt(one, 1).copied).toBe(fast.id);
    // Vale solo per il primo: il successivo vince davvero.
    expect(racerAt(playTurn(playTurn(one)), 2).place).toBe(1);
  });

  it('<NULL>: chi è davanti perde il potere e un passo, e lo ritrova se resta indietro', () => {
    const f = (p: number) => race([C.nullo, fast], [{ babbo: fast.id, pos: p }, { babbo: C.nullo.id, pos: 9 }], { dice: [2] });
    expect(racerAt(f(11), 0).muted).toBe(true);
    expect(pos(playTurn(f(11)), 0)).toBe(12);
    expect(racerAt(f(3), 0).muted).toBeUndefined();
    expect(pos(playTurn(f(3)), 0)).toBe(7);
    // Annulla anche i poteri del gioco.
    expect(ids(race([C.nullo], [{ babbo: 'telecomando', pos: 11 }, { babbo: C.nullo.id, pos: 9 }]))).toEqual(['roll']);
  });

  it('Scoocher: avanza di 1 quando scatta il potere di un altro', () => {
    const f = (b: string) => race([C.scatto, fast, N], [{ babbo: b, pos: 3 }, { babbo: C.scatto.id, pos: 9 }], { dice: [2] });
    expect(pos(playTurn(f(fast.id)), 1)).toBe(10);
    expect(pos(playTurn(f(P)), 1)).toBe(9);
  });

  it('Mush accumula i poteri; Siamese ha sempre quello di chi è in testa', () => {
    let s = race([C.funghi, N], [{ babbo: C.funghi.id }, { babbo: P }], { dice: [1, 3, 2, 3, 1] });
    s = playTurn(s);
    expect(racerAt(s, 0).copiedMore).toHaveLength(1);
    s = playTurn(playTurn(s));
    expect(new Set(racerAt(s, 0).copiedMore).size).toBe(2);
    const two = race([C.funghi, fast, N], [{ babbo: C.funghi.id }, { babbo: P }], { dice: [1] });
    racerAt(two, 0).copiedMore = [fast.id, 'pantofola'];
    // Con un 1 pescherebbe un altro potere a caso: qui fuori gara non c'è nessuno.
    two.config.pool = [C.funghi.id, P];
    // Il dado vale almeno 3 (Pantofola), più i 2 passi dell'altro potere.
    expect(pos(playTurn(two), 0)).toBe(5);
    // Cambia nel mezzo del turno di un altro, senza aspettare il proprio.
    const c = race([C.siamese, fast, N], [{ babbo: P, pos: 5 }, { babbo: C.siamese.id }, { babbo: fast.id, pos: 7 }], { dice: [6] });
    expect(racerAt(c, 1).copied).toBe(fast.id);
    expect(racerAt(playTurn(c), 1).copied).toBe(P);
  });
});

describe('dadi', () => {
  it('Cheatah: sceglie in segreto, resta fermo solo se l\'avversario indovina', () => {
    const s = race([C.bluff, N], [{ babbo: C.bluff.id }, { babbo: P }, { babbo: P }]);
    const sub = ids(s).find((x) => x !== 'roll') as string;
    const hidden = answer(answer(s, sub), 'bluff:5');
    expect(hidden.decision).toMatchObject({ kind: 'offer', playerId: 'p3' });
    // Il numero non compare da nessuna parte prima della risposta.
    expect(JSON.stringify([hidden.decision, hidden.log])).not.toMatch(/scelto 5|bluff:5/);
    expect(pos(answer(hidden, 'bet:5'), 0)).toBe(0);
    expect(pos(answer(hidden, 'bet:4'), 0)).toBe(5);
  });

  it('Critic: impone un solo ritiro a turno, a chi è davanti', () => {
    const f = (p: number) => answer(race([C.critico, N], [{ babbo: P, pos: p }, { babbo: C.critico.id, pos: 5 }], { dice: [6, 2] }), 'roll');
    expect(f(9).decision).toMatchObject({ kind: 'offer', playerId: 'p2' });
    expect(pos(answer(f(9), 'use'), 0)).toBe(11);
    expect(pos(answer(f(9), 'skip'), 0)).toBe(15);
    expect(pos(f(3), 0)).toBe(9);
  });

  it('Dadologo: chi tira può ritirare, e lui avanza di 1', () => {
    const s = answer(race([C.dadologo, N], [{ babbo: P }, { babbo: C.dadologo.id, pos: 5 }], { dice: [1, 6] }), 'roll');
    expect(s.decision).toMatchObject({ kind: 'offer', playerId: 'p1' });
    const used = answer(s, 'use');
    expect([pos(used, 0), pos(used, 1)]).toEqual([6, 6]);
    const kept = answer(s, 'skip');
    expect([pos(kept, 0), pos(kept, 1)]).toEqual([1, 5]);
  });

  it('Nemesis: se tira lo stesso numero avanza di quel numero', () => {
    const f = [{ babbo: P }, { babbo: C.nemesi.id, pos: 5 }, { babbo: P }];
    expect(pos(go(C.nemesi, f, [4, 4]), 1)).toBe(9);
    expect(pos(go(C.nemesi, f, [4, 3]), 1)).toBe(5);
  });

  it('Mr. Dice Guy: sceglie fra i numeri usciti almeno due volte', () => {
    const f = [{ babbo: C.dadi.id }, { babbo: P }];
    const s = answer(race([C.dadi, N], f, { dice: [5, 5, 2, 2, 1, 3] }), 'roll');
    expect(ids(s)).toEqual(['pick:5', 'pick:2']);
    expect(pos(answer(s, 'pick:2'), 0)).toBe(2);
    expect(pos(go(C.dadi, f, [4, 4, 1, 2, 3, 6]), 0)).toBe(4);
    expect(pos(go(C.dadi, f, [1, 2, 3, 4, 5, 6]), 0)).toBe(0);
  });

  it('Show-Off: somma finché i dadi crescono, altrimenti perde tutto', () => {
    const f = [{ babbo: C.spaccone.id }, { babbo: P }];
    expect(pos(go(C.spaccone, f, [1, 3, 5], ['roll', 'use', 'use', 'skip']), 0)).toBe(9);
    expect(pos(go(C.spaccone, f, [2, 4, 4], ['roll', 'use', 'use']), 0)).toBe(0);
    expect(pos(go(C.spaccone, f, [2], ['roll', 'skip']), 0)).toBe(2);
  });

  it('Magical Athlete: un effetto diverso per ogni faccia', () => {
    const f = [{ babbo: C.magico.id, pos: 10 }, { babbo: P, pos: 4 }, { babbo: P, pos: 14 }];
    const face = (n: number) => go(C.magico, f, [n]);
    expect(pos(face(1), 0)).toBe(17);
    expect([pos(face(2), 0), pos(face(2), 1)]).toEqual([10, 10]);
    expect([pos(face(3), 0), racerAt(face(3), 2).tripped]).toEqual([14, true]);
    expect([pos(face(4), 0), face(4).race?.turn?.racerId]).toEqual([14, 'x0']);
    expect([pos(face(5), 0), pos(face(5), 2)]).toEqual([10, 9]);
    expect([pos(face(6), 0), racerAt(face(6), 2).tripped]).toEqual([16, true]);
  });
});

describe('movimento', () => {
  it('Rospo Saltatore: le caselle occupate non consumano passi', () => {
    expect(pos(go(C.rospo, [{ babbo: C.rospo.id }, { babbo: P, pos: 1 }, { babbo: P, pos: 3 }], [2]), 0)).toBe(4);
    expect(pos(go(C.rospo, [{ babbo: C.rospo.id }, { babbo: P, pos: 9 }], [2]), 0)).toBe(2);
  });

  it('Pinguino: inciampa se superato, ma da inciampato si muove il doppio', () => {
    const s = go(C.pinguino, [{ babbo: P }, { babbo: C.pinguino.id, pos: 2 }, { babbo: P }], [4, 3]);
    // Tocca subito a lui, che si rialza e gioca: si guarda la cronaca.
    expect(s.log.some((l) => l.kind === 'trip' && l.racerId === 'x1')).toBe(true);
    const t = playTurn(s);
    expect([pos(t, 1), racerAt(t, 1).tripped]).toEqual([8, false]);
    expect(pos(go(C.pinguino, [{ babbo: C.pinguino.id, pos: 2 }, { babbo: P }], [3]), 0)).toBe(5);
  });

  it('Pesce Scroccone: segue chi parte dalla sua casella, anche al traguardo', () => {
    expect(pos(go(C.scroccone, [{ babbo: P, pos: 3 }, { babbo: C.scroccone.id, pos: 3 }], [3]), 1)).toBe(6);
    expect(pos(go(C.scroccone, [{ babbo: P, pos: 3 }, { babbo: C.scroccone.id, pos: 4 }], [3]), 1)).toBe(4);
    const end = go(C.scroccone, [{ babbo: P, pos: 28 }, { babbo: C.scroccone.id, pos: 28 }, { babbo: P }], [6]);
    expect(end.history[0].podium.map((p) => p.racerId)).toEqual(['x0', 'x1']);
  });

  it('Coda, Terzo Incomodo e Soulmate si spostano prima di muoversi', () => {
    expect(pos(go(C.coda, [{ babbo: C.coda.id }, { babbo: P, pos: 9 }], [2], ['use']), 0)).toBe(10);
    const s = race([C.terzo, N], [{ babbo: C.terzo.id }, { babbo: P, pos: 9 }, { babbo: P, pos: 9 }, { babbo: P, pos: 12 }], { dice: [1] });
    expect(ids(s)).toEqual(['target:x1', 'target:x2', 'skip']);
    expect(pos(playTurn(s, ['target:x1']), 0)).toBe(10);
    const bond = race([C.anima, N], [{ babbo: C.anima.id, pos: 2 }, { babbo: P, pos: 7 }, { babbo: P, pos: 9 }], { dice: [1], setup: true });
    expect(ids(bond).sort()).toEqual(['target:x1', 'target:x2']);
    expect(pos(playTurn(answer(bond, 'target:x1')), 0)).toBe(8);
    expect(pos(playTurn(answer(bond, 'target:x2')), 0)).toBe(3);
  });

  it('Anima della Festa: gli altri si avvicinano senza superarlo e contano nei passi', () => {
    const s = go(C.festa, [{ babbo: C.festa.id, pos: 9 }, { babbo: P, pos: 8 }, { babbo: P, pos: 10 }, { babbo: P, pos: 9 }], [1]);
    expect([pos(s, 0), pos(s, 1), pos(s, 2), pos(s, 3)]).toEqual([13, 9, 9, 9]);
  });

  it('Speed Demon: +1 per punto, ma è eliminato se scappa troppo', () => {
    const f = (p: number) => race([C.demone, N], [{ babbo: C.demone.id, pos: p }, { babbo: P, pos: 5 }, { babbo: P, pos: 5 }], { dice: [2] });
    expect(pos(playTurn(give(f(5), 0, 3)), 0)).toBe(10);
    expect(racerAt(f(9), 0).status).toBe('out');
    expect(racerAt(f(8), 0).status).toBe('active');
  });

  it('Lepre: +2, ma si ferma se è in testa da sola', () => {
    expect(pos(go(C.lepre, [{ babbo: C.lepre.id, pos: 3 }, { babbo: P, pos: 9 }], [2]), 0)).toBe(7);
    expect(pos(go(C.lepre, [{ babbo: C.lepre.id, pos: 9 }, { babbo: P, pos: 3 }], [2]), 0)).toBe(9);
  });

  it('Hog Knight: parte con la cavalcatura e la cede a chi si ferma accanto', () => {
    const s = race([C.cinghiale, N], [{ babbo: C.cinghiale.id }, { babbo: P }], { dice: [2, 4], setup: true });
    const a = playTurn(s);
    expect(pos(a, 0)).toBe(4);
    const b = playTurn(a);
    expect([racerAt(b, 0).mem.scooters ?? 0, racerAt(b, 1).mem.scooters]).toEqual([0, 1]);
  });
});

describe('turni, punti e giocatori', () => {
  it('Skipper: con un 1 prende il turno e l\'ordine riparte da lui', () => {
    const s = race([C.skipper, N], [{ babbo: P }, { babbo: P }, { babbo: C.skipper.id }, { babbo: P }], { dice: [1, 3] });
    const a = playTurn(s);
    expect(a.race?.turn?.racerId).toBe('x2');
    expect(playTurn(a).race?.turn?.racerId).toBe('x3');
    const own = go(C.skipper, [{ babbo: C.skipper.id }, { babbo: P }], [1]);
    expect(own.race?.turn?.racerId).toBe('x0');
  });

  it('Disturbatore: avanza se un altro finisce vicino a dove era partito', () => {
    const f = (t = false) => [{ babbo: P, pos: 3, tripped: t }, { babbo: C.disturbo.id, pos: 8 }, { babbo: P }];
    expect(pos(go(C.disturbo, f(), [1]), 1)).toBe(10);
    expect(pos(go(C.disturbo, f(), [2]), 1)).toBe(8);
  });

  it('Disturbatore: conta anche chi si rialza', () => {
    const s = race([C.disturbo, N], [{ babbo: P, pos: 3, tripped: true }, { babbo: C.disturbo.id, pos: 8 }, { babbo: P }], { dice: [2] });
    expect(pos(s, 1)).toBe(10);
  });

  it('Streaker: un punto per movimento, anche con più sorpassi', () => {
    expect(points(go(C.streaker, [{ babbo: C.streaker.id }, { babbo: P, pos: 1 }, { babbo: P, pos: 2 }], [4]), 0)).toBe(1);
    expect(points(go(C.streaker, [{ babbo: C.streaker.id }, { babbo: P, pos: 9 }], [4]), 0)).toBe(0);
  });

  it('Stepdad: spinge il prossimo nell\'ordine e guadagna se vince', () => {
    const s = go(C.patrigno, [{ babbo: P, pos: 5 }, { babbo: P }, { babbo: C.patrigno.id }], [2]);
    expect(pos(s, 0)).toBe(9);
    const other = go(C.patrigno, [{ babbo: P, pos: 5 }, { babbo: C.patrigno.id }, { babbo: P }], [2]);
    expect(pos(other, 0)).toBe(7);
    const win = go(C.patrigno, [{ babbo: P, pos: 28 }, { babbo: P }, { babbo: C.patrigno.id }], [6]);
    expect(points(win, 2)).toBe(3);
  });

  it('The Hose: fa inciampare chi è davanti fino al risultato del dado', () => {
    const s = go(C.idrante, [{ babbo: C.idrante.id }, { babbo: P, pos: 9 }, { babbo: P, pos: 4 }, { babbo: P, pos: 7 }], [2, 5]);
    expect(s.log.filter((l) => l.kind === 'trip').map((l) => l.racerId)).toEqual(expect.arrayContaining(['x2', 'x3']));
    expect(racerAt(s, 1).tripped).toBe(false);
  });

  it('Switcharoo: scambia i giocatori, non le posizioni', () => {
    const s = race([C.scambista, N], [{ babbo: C.scambista.id }, { babbo: P, pos: 4 }, { babbo: P, pos: 9 }], { dice: [3] });
    const t = playTurn(s, ['roll', 'target:x1']);
    expect([racerAt(t, 0).ownerId, racerAt(t, 1).ownerId]).toEqual(['p2', 'p1']);
    expect([pos(t, 0), pos(t, 1)]).toEqual([3, 4]);
  });

  it('Mente Superiore che prevede sé stessa prende tutti e due i premi', () => {
    const b = babbo('mente', [{ when: 'raceStart', effect: 'predictWinner', link: 'win', effect2: 'takePlace' }]);
    const s = race([b, N], [{ babbo: b.id, pos: 28 }, { babbo: P }, { babbo: P }], { dice: [6], setup: true });
    const end = playTurn(answer(s, 'target:x0'));
    expect(end.history[0].podium.map((p) => p.racerId)).toEqual(['x0', 'x0']);
  });

  it('Re-Runner: corre in più in tutte le gare successive, una volta sola', () => {
    const others = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j', 'k', 'l'].map((x) => babbo(x, [{ when: 'ownMove', effect: 'steps', amount: 1 }]));
    const defs = [C.ripeti, ...others];
    let checked = 0;
    for (let seed = 1; seed <= 4; seed++) {
      const end = runGame(botConfig(3, seed, { customBabbi: defs, pool: defs.map((d) => d.id) })).state;
      expect(end.phase).toBe('gameResults');
      const first = end.log.find((l) => l.text.includes('correrà anche nelle prossime gare'));
      if (!first) continue;
      checked += 1;
      expect(end.reruns).toHaveLength(1);
      expect(end.log.filter((l) => l.text.includes('correrà anche nelle prossime gare'))).toHaveLength(1);
    }
    expect(checked).toBeGreaterThan(0);
  });
});

describe('tutti insieme', () => {
  it('ogni descrizione è completa', () => {
    for (const b of Object.values(C)) for (const r of b.rules) expect(describeRule(r)).toMatch(/^[A-Z].*[^ ]\.$/);
  });

  it.each([0, 1, 2, 3])('CPU: campionati con tutti i personaggi, senza blocchi né catene infinite (%i)', (part) => {
    const defs = Object.values(C);
    for (let k = part; k < 24; k += 4) {
      const pool = k % 8 < 4 ? defs.map((d) => d.id) : undefined;
      const res = runGame(botConfig(3 + (k % 5), 7000 + k, { customBabbi: defs, pool }));
      expect(res.state.phase).toBe('gameResults');
      expect(res.state.log.filter((l) => l.kind === 'warning').map((l) => l.text)).toEqual([]);
    }
    expect(customDefOf(P)).toBeNull();
  });
});
