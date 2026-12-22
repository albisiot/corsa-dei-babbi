// Babbi ispirati alle meccaniche dell'espansione: per ognuno un caso in cui il potere scatta e uno in cui no.
import { describe, expect, it } from 'vitest';
import { answer, makeRaceState, playTurn, points, pos, racerAt } from './testkit';
import type { TestRacer } from './testkit';
import type { GameState } from './types';

/** Un Babbo senza effetti sui movimenti altrui, usato come comparsa. */
const Z = (p = 0, owner?: number): TestRacer => ({ babbo: 'zen', pos: p, owner });
const B = (babbo: string, p = 0, more: Partial<TestRacer> = {}): TestRacer => ({ babbo, pos: p, ...more });
/** Costruisce la gara e gioca il primo turno. */
const go = (racers: TestRacer[], dice: number[], choices: string[] = []): GameState => playTurn(makeRaceState({ racers, dice }), choices);
/** È inciampato almeno una volta? (Chi gioca subito dopo si è già rialzato.) */
const fell = (s: GameState, i: number) => s.log.some((l) => l.kind === 'trip' && l.racerId === `x${i}` && l.text.includes('inciampa ('));
const ids = (s: GameState) => s.decision?.options.map((o) => o.id) ?? [];

describe('Babbo Retromarcia', () => {
  it('ultimo da solo: dado triplo', () => {
    expect(pos(go([B('retromarcia', 2), Z(5), Z(9)], [4]), 0)).toBe(14);
  });
  it('in testa da solo va all\'indietro', () => {
    expect(pos(go([B('retromarcia', 10), Z(5), Z(9)], [4]), 0)).toBe(6);
  });
  it('a pari merito o a metà gruppo si muove normalmente', () => {
    expect(pos(go([B('retromarcia', 5), Z(5), Z(9)], [4]), 0)).toBe(9);
    expect(pos(go([B('retromarcia', 9), Z(5), Z(9)], [4]), 0)).toBe(13);
  });
  it('con il Vigile le due inversioni si annullano', () => {
    expect(pos(go([B('retromarcia', 10), B('vigile', 5)], [3]), 0)).toBe(13);
  });
});

describe('Babbo Parcheggio', () => {
  it('si scambia di posto una sola volta per gara', () => {
    let s = go([B('parcheggio', 2), Z(8), Z(0)], [1], ['swap:x1']);
    expect([pos(s, 0), pos(s, 1)]).toEqual([9, 2]);
    s = playTurn(playTurn(s));
    expect(s.decision?.kind).toBe('action');
  });
  it('non arriva oltre 6 caselle e può rinunciare', () => {
    expect(ids(makeRaceState({ racers: [B('parcheggio', 2), Z(8), Z(9)] }))).toEqual(['swap:x1', 'skip']);
    expect(makeRaceState({ racers: [B('parcheggio', 2), Z(9)] }).decision?.kind).toBe('action');
    expect(pos(go([B('parcheggio', 2), Z(8)], [1], ['skip']), 0)).toBe(3);
  });
});

describe('Babbo Passeggiata', () => {
  const end = (p: number) => {
    let s = makeRaceState({ racers: [Z(29), Z(29), B('passeggiata', p)], dice: [1, 1] });
    s = playTurn(playTurn(s));
    expect(s.phase).toBe('raceResults');
    return points(s, 2);
  };
  it('−1 passo', () => {
    expect(pos(go([B('passeggiata', 3), Z()], [4]), 0)).toBe(6);
  });
  it('4 punti se a fine gara non ha superato la seconda curva', () => {
    expect(end(15)).toBe(4);
    expect(end(16)).toBe(0);
  });
});

describe('Babbo Motorino', () => {
  const start = (dice: number[], second: TestRacer) => makeRaceState({ racers: [B('motorino'), second, Z()], dice, setup: true });
  it('+2 passi finché è in sella', () => {
    expect(pos(playTurn(start([3], Z())), 0)).toBe(5);
  });
  it('chi si ferma sulla sua casella porta via il motorino e il bonus', () => {
    let s = playTurn(playTurn(start([3, 5, 1, 1, 1], Z())));
    expect([racerAt(s, 0).mem.scooters, racerAt(s, 1).mem.scooters]).toEqual([0, 1]);
    s = playTurn(playTurn(s));
    expect(pos(s, 0)).toBe(6);
    expect(pos(playTurn(s), 1)).toBe(8);
  });
  it('se è lui ad arrivare su un altro, non succede nulla', () => {
    expect(racerAt(playTurn(start([3], Z(5))), 0).mem.scooters).toBe(1);
  });
});

describe('Babbo Tallonatore', () => {
  it('turno extra se finisce 1 casella dietro, senza concatenarlo', () => {
    let s = go([B('tallonatore', 2), Z(6), Z(8)], [3, 2]);
    expect(s.decision?.racerId).toBe('x0');
    s = playTurn(s);
    expect(pos(s, 0)).toBe(7);
    expect(s.decision?.racerId).toBe('x1');
  });
  it('niente turno extra a 2 caselle o sulla stessa', () => {
    expect(go([B('tallonatore', 2), Z(7)], [3]).decision?.racerId).toBe('x1');
    expect(go([B('tallonatore', 2), Z(5)], [3]).decision?.racerId).toBe('x1');
  });
});

describe('Babbo Affittacamere', () => {
  it('riscuote 1 punto da chi ne ha', () => {
    const s0 = makeRaceState({ racers: [B('pantofola', 2), B('affittacamere', 5)], dice: [3] });
    s0.ledger.push({ id: 1, playerId: 'p1', race: 0, delta: 2, reason: 'prova', kind: 'bonus' });
    const s = playTurn(s0);
    expect([points(s, 0), points(s, 1)]).toEqual([1, 1]);
    expect(racerAt(s, 0).tripped).toBe(false);
  });
  it('chi non ha punti inciampa', () => {
    const s = playTurn(makeRaceState({ racers: [B('pantofola', 2), Z(9), B('affittacamere', 5)], dice: [3] }));
    expect(racerAt(s, 0).tripped).toBe(true);
    expect(points(s, 2)).toBe(0);
  });
  it('non fa pagare i Babbi dello stesso giocatore né chi passa', () => {
    expect(racerAt(go([B('pantofola', 2, { owner: 0 }), B('affittacamere', 5, { owner: 0 }), Z(0, 1)], [3]), 0).tripped).toBe(false);
    expect(racerAt(go([B('pantofola', 2), B('affittacamere', 5)], [4]), 0).tripped).toBe(false);
  });
});

describe('Babbo Deltaplano', () => {
  it('+3 passi', () => {
    expect(pos(go([B('deltaplano', 1), Z()], [5]), 0)).toBe(9);
  });
  it('col 6 resta fermo e inciampa', () => {
    const s = go([B('deltaplano', 1), Z(), Z()], [6]);
    expect(pos(s, 0)).toBe(1);
    expect(racerAt(s, 0).tripped).toBe(true);
  });
});

describe('Babbo Invidioso', () => {
  it('fa inciampare chi è in testa, al massimo 2 volte', () => {
    let s = makeRaceState({ racers: [B('invidioso'), B('pantofola', 12), Z(6)], dice: [1, 1, 1, 1, 1, 1] });
    expect(ids(s)).toEqual(['trip:x1', 'skip']);
    s = playTurn(s, ['trip:x1']);
    expect(fell(s, 1)).toBe(true);
    // x1 si rialza da solo, quindi si alternano x2 e x0.
    s = playTurn(playTurn(playTurn(s), ['trip:x1']));
    expect(s.decision?.racerId).toBe('x0');
    expect(s.decision?.kind).toBe('action');
  });
  it('non può se in testa c\'è lui', () => {
    expect(makeRaceState({ racers: [B('invidioso', 9), Z(6)] }).decision?.kind).toBe('action');
  });
});

describe('Babbo Condominio', () => {
  it('convoca e fa inciampare chi è entro 5 caselle, davanti e dietro', () => {
    const s = go([B('condominio', 10), B('pantofola', 15), B('pantofola', 5), B('pantofola', 16)], [1], ['use']);
    expect([1, 2, 3].map((i) => pos(s, i))).toEqual([10, 10, 16]);
    expect([1, 2, 3].map((i) => fell(s, i))).toEqual([true, true, false]);
  });
  it('non funziona dal via, e vale una volta sola', () => {
    expect(makeRaceState({ racers: [B('condominio'), Z(3)] }).decision?.kind).toBe('action');
    const s = playTurn(go([B('condominio', 10), Z(12)], [1, 1], ['use']));
    expect(s.decision?.kind).toBe('action');
  });
});

describe('Babbo Vigile', () => {
  it('con un 3 gli altri vanno all\'indietro, fino al via', () => {
    expect(pos(go([Z(10), B('vigile')], [3]), 0)).toBe(7);
    expect(pos(go([Z(1), B('vigile')], [3]), 0)).toBe(0);
  });
  it('non vale per altri numeri, per sé stesso o per il Valigione', () => {
    expect(pos(go([Z(10), B('vigile')], [4]), 0)).toBe(14);
    expect(pos(go([B('vigile', 10), Z()], [3]), 0)).toBe(13);
    expect(pos(go([B('valigione', 10), B('vigile')], [3]), 0)).toBe(10);
  });
});

describe('Babbo Tombola', () => {
  const t = (die: number) => go([B('tombola', 2), B('pantofola', 12), B('pantofola', 6)], [die]);
  it('1 non dà premi, 2 dà un punto', () => {
    expect([pos(t(1), 0), points(t(1), 0)]).toEqual([3, 0]);
    expect([pos(t(2), 0), points(t(2), 0)]).toEqual([4, 1]);
  });
  it('3 fa inciampare il primo, 5 lo fa arretrare di 2', () => {
    expect([fell(t(3), 1), fell(t(3), 2)]).toEqual([true, false]);
    expect([pos(t(5), 0), pos(t(5), 1), pos(t(5), 2)]).toEqual([7, 10, 6]);
  });
  it('4 dà un turno extra, 6 fa inciampare lui dopo il movimento', () => {
    expect(t(4).decision?.racerId).toBe('x0');
    expect(t(6).decision?.racerId).toBe('x1');
    expect([pos(t(6), 0), fell(t(6), 0)]).toEqual([8, true]);
    expect(fell(t(4), 0)).toBe(false);
  });
  it('i Babbi al via non subiscono nulla', () => {
    expect(fell(go([B('tombola'), B('pantofola')], [3]), 1)).toBe(false);
  });
});

describe('Babbo Fungaiolo', () => {
  it('5 passi senza dado se è isolato', () => {
    const s = go([B('fungaiolo', 5), Z(7), Z(3)], [1], ['fungo']);
    expect(pos(s, 0)).toBe(10);
    expect(s.race?.lastFace).toBeNull();
  });
  it('non disponibile con qualcuno a 0 o 1 casella', () => {
    for (const p of [4, 5, 6]) expect(ids(makeRaceState({ racers: [B('fungaiolo', 5), Z(p)] }))).toEqual(['roll']);
  });
});

describe('Babbo Bussolotto', () => {
  it('coppia o tris: il doppio di quel numero', () => {
    expect(pos(go([B('bussolotto'), Z()], [5, 2, 5]), 0)).toBe(10);
    expect(pos(go([B('bussolotto'), Z()], [2, 6, 2]), 0)).toBe(4);
    expect(pos(go([B('bussolotto'), Z()], [3, 3, 3]), 0)).toBe(6);
  });
  it('senza coppia vale il più basso', () => {
    const s = go([B('bussolotto'), Z()], [6, 2, 4]);
    expect(pos(s, 0)).toBe(2);
    expect(s.race?.lastFace?.face).toBe(2);
  });
});

describe('Babbo Cognato', () => {
  it('stesso numero: avanza di 2, una volta per giro', () => {
    let s = makeRaceState({ racers: [Z(), Z(), B('cognato')], dice: [4, 4, 4, 4] });
    s = playTurn(s);
    expect(pos(s, 2)).toBe(2);
    s = playTurn(s);
    expect([pos(s, 1), pos(s, 2)]).toEqual([4, 2]);
  });
  it('numero diverso: resta fermo', () => {
    expect(pos(go([Z(), B('cognato')], [4, 5]), 1)).toBe(0);
  });
});

describe('Babbo Raccomandato', () => {
  it('parte dalla casella 4 senza saltare turni', () => {
    let s = makeRaceState({ racers: [B('raccomandato'), Z()], dice: [2], setup: true });
    expect(pos(s, 0)).toBe(4);
    s = playTurn(s);
    expect(pos(s, 0)).toBe(6);
  });
  it('gli altri partono dal via', () => {
    expect(pos(makeRaceState({ racers: [B('raccomandato'), Z()], setup: true }), 1)).toBe(0);
  });
});

describe('Babbo Rimonta', () => {
  it('+1 ogni 2 Babbi davanti, massimo 2', () => {
    expect(pos(go([B('rimonta'), Z(5), Z(6), Z(7)], [1]), 0)).toBe(2);
    expect(pos(go([B('rimonta'), Z(5), Z(6), Z(7), Z(8), Z(9), Z(9)], [1]), 0)).toBe(3);
    expect(pos(go([B('rimonta'), Z(5), Z()], [1]), 0)).toBe(1);
  });
  it('nessun bonus se è in testa, anche a pari merito', () => {
    expect(pos(go([B('rimonta', 5), Z(5), Z(2)], [1]), 0)).toBe(6);
  });
});

describe('Babbo Guastafeste', () => {
  it('fa ritirare il 6 e avanza di 1', () => {
    const s = go([Z(), B('guastafeste')], [6, 2]);
    expect([pos(s, 0), pos(s, 1)]).toEqual([2, 1]);
  });
  it('ritirano tutti, ma lui avanza una sola volta per giro', () => {
    const s = playTurn(go([Z(), Z(), B('guastafeste')], [6, 2, 6, 3]));
    expect(s.race?.racers.map((r) => r.pos)).toEqual([2, 3, 1]);
  });
  it('un secondo 6 vale; gli altri numeri e i suoi 6 non contano', () => {
    expect(go([Z(), B('guastafeste')], [6, 6]).race?.racers.map((r) => r.pos)).toEqual([6, 1]);
    expect(go([Z(), B('guastafeste')], [5]).race?.racers.map((r) => r.pos)).toEqual([5, 0]);
    expect(pos(go([B('guastafeste'), Z()], [6]), 0)).toBe(6);
  });
});

describe('Babbo Pattinatore', () => {
  it('sorpassato inciampa, poi riparte lo stesso con +1', () => {
    let s = go([Z(1), B('pattinatore', 3)], [5, 2]);
    expect(fell(s, 1)).toBe(true);
    s = playTurn(s);
    expect(pos(s, 1)).toBe(6);
    expect(racerAt(s, 1).tripped).toBe(false);
  });
  it('senza inciampo niente bonus', () => {
    expect(pos(go([B('pattinatore', 3), Z()], [2]), 0)).toBe(5);
    expect(racerAt(go([Z(1), B('pattinatore', 6)], [5]), 1).tripped).toBe(false);
  });
});

describe('Babbo Fenomeno', () => {
  it('somma i dadi finché crescono', () => {
    const s = go([B('fenomeno'), Z()], [1, 3, 5], ['roll', 'push', 'push', 'keep']);
    expect(pos(s, 0)).toBe(9);
    expect(racerAt(s, 0).tripped).toBe(false);
  });
  it('un dado uguale o più basso lo ferma e lo fa inciampare', () => {
    const s = go([B('fenomeno', 4), Z(), Z()], [2, 4, 4], ['roll', 'push', 'push']);
    expect(pos(s, 0)).toBe(4);
    expect(racerAt(s, 0).tripped).toBe(true);
  });
  it('può fermarsi subito; dopo un 6 non rischia', () => {
    expect(pos(go([B('fenomeno'), Z()], [2], ['roll', 'keep']), 0)).toBe(2);
    const s = answer(makeRaceState({ racers: [B('fenomeno'), Z()], dice: [6] }), 'roll');
    expect([pos(s, 0), s.decision?.racerId]).toEqual([6, 'x1']);
  });
});

describe('Babbo Rimorchio', () => {
  it('va dietro al più vicino davanti e poi si muove', () => {
    expect(pos(go([B('rimorchio', 2), Z(9), Z(15)], [3], ['use']), 0)).toBe(11);
  });
  it('non serve se è già in coda o in testa; massimo 3 volte', () => {
    expect(makeRaceState({ racers: [B('rimorchio', 8), Z(9)] }).decision?.kind).toBe('action');
    expect(makeRaceState({ racers: [B('rimorchio', 9), Z(8)] }).decision?.kind).toBe('action');
    const s = makeRaceState({ racers: [Z(9), B('rimorchio', 2)], dice: [1] });
    racerAt(s, 1).mem.uses.rimorchio = 3;
    expect(playTurn(s).decision?.kind).toBe('action');
  });
});

describe('Babbo Trofeo', () => {
  const run = (total: number) => {
    const s = makeRaceState({ racers: [B('trofeo'), Z()], dice: [3] });
    if (total) s.ledger.push({ id: 1, playerId: 'p1', race: 0, delta: total, reason: 'prova', kind: 'bonus' });
    return pos(playTurn(s), 0);
  };
  it('+1 da 3 punti, +2 da 6; sotto i 3 punti niente', () => {
    expect([run(0), run(2), run(3), run(9)]).toEqual([3, 3, 4, 5]);
  });
});

describe('Babbo Pallone', () => {
  it('se tutti sono almeno 7 davanti chiude la gara e prende 3 punti', () => {
    const s = playTurn(makeRaceState({ racers: [Z(8), Z(12), B('pallone', 2)], dice: [1, 1] }));
    const end = playTurn(s);
    expect(end.phase).toBe('raceResults');
    expect(points(end, 2)).toBe(3);
    expect(end.history[0].podium).toEqual([]);
  });
  it('se uno è più vicino la gara continua', () => {
    const s = makeRaceState({ racers: [B('pallone', 2), Z(8), Z(20)] });
    expect(s.phase).toBe('racing');
    expect(points(s, 0)).toBe(0);
  });
});

describe('Babbo Allenatore', () => {
  it('+1 al Babbo che gioca dopo di lui, non agli altri', () => {
    const s = playTurn(playTurn(playTurn(makeRaceState({ racers: [B('allenatore'), Z(), Z()], dice: [2, 2, 2] }))));
    expect([0, 1, 2].map((i) => pos(s, i))).toEqual([2, 3, 2]);
  });
  it('3 punti se il campione vince, niente se vince un altro', () => {
    const win = playTurn(playTurn(makeRaceState({ racers: [B('allenatore'), Z(28), Z()], dice: [1, 1] })));
    expect(points(win, 0)).toBe(3);
    const lose = playTurn(playTurn(playTurn(makeRaceState({ racers: [B('allenatore'), Z(), Z(29)], dice: [1, 1, 1] }))));
    expect(racerAt(lose, 2).place).toBe(1);
    expect(points(lose, 0)).toBe(0);
  });
});

describe('Babbo Selfie', () => {
  it('1 punto per movimento con sorpassi, anche se sono due', () => {
    expect(points(go([B('selfie', 1), Z(3), Z(4)], [5]), 0)).toBe(1);
  });
  it('niente punto se raggiunge soltanto, e massimo 2 per gara', () => {
    expect(points(go([B('selfie', 1), Z(3)], [2]), 0)).toBe(0);
    const s = makeRaceState({ racers: [B('selfie', 1), Z(3)], dice: [5] });
    racerAt(s, 0).mem.uses.selfie = 2;
    expect(points(playTurn(s), 0)).toBe(0);
  });
});

describe('Babbo Barzelletta', () => {
  it('il dado di chi è vicino vale al massimo 3', () => {
    for (const p of [4, 5, 6]) expect(pos(go([Z(p), B('barzelletta', 5)], [6]), 0)).toBe(p + 3);
  });
  it('non cambia i dadi bassi, chi è lontano, chi è al via', () => {
    expect(pos(go([Z(5), B('barzelletta', 5)], [2]), 0)).toBe(7);
    expect(pos(go([Z(7), B('barzelletta', 5)], [6]), 0)).toBe(13);
    expect(pos(go([Z(0), B('barzelletta', 0)], [6]), 0)).toBe(6);
  });
});

describe('Babbo Giardiniere', () => {
  it('fa inciampare chi è davanti fino alla distanza del dado', () => {
    const s = go([B('giardiniere', 2), B('pantofola', 5), B('pantofola', 6), B('pantofola', 1)], [3, 1], ['use']);
    expect([1, 2, 3].map((i) => fell(s, i))).toEqual([true, false, false]);
    expect(pos(s, 0)).toBe(3);
  });
  it('niente scelta se davanti non c\'è nessuno entro 6, o dopo 2 usi', () => {
    expect(makeRaceState({ racers: [B('giardiniere', 2), Z(9)] }).decision?.kind).toBe('action');
    const s = makeRaceState({ racers: [Z(9), B('giardiniere', 7)], dice: [1] });
    racerAt(s, 1).mem.uses.giardiniere = 2;
    expect(playTurn(s).decision?.kind).toBe('action');
  });
});

describe('catene di effetti', () => {
  it('Automobilista, Karaoke e scorciatoia non si rimandano un Babbo all\'infinito', () => {
    const s = playTurn(makeRaceState({ racers: [Z(1), B('automobilista', 5), B('karaoke', 6)], track: 'sagra', dice: [3] }));
    expect(s.log.some((l) => l.kind === 'warning')).toBe(false);
  });
});
