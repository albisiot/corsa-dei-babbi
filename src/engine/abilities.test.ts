import { describe, expect, it } from 'vitest';
import { BABBI, customDefOf } from './babbi';
import { IMPLEMENTED_ABILITIES } from './abilities';
import { activations, answer, makeRaceState, playTurn, points, pos, racerAt } from './testkit';

describe('catalogo', () => {
  it('ogni Babbo del catalogo ha un potere implementato', () => {
    const impl = new Set<string>(IMPLEMENTED_ABILITIES);
    for (const b of BABBI) expect(impl.has(b.id) !== (customDefOf(b.id) !== null), b.id).toBe(true);
    expect(new Set(BABBI.map((b) => b.id)).size).toBe(BABBI.length);
  });
});

describe('Babbo Navigatore', () => {
  it('può ritirare e tiene il nuovo risultato', () => {
    let s = makeRaceState({ racers: [{ babbo: 'navigatore' }, { babbo: 'zen' }], dice: [1, 5] });
    s = answer(s, 'roll');
    expect(s.decision?.kind).toBe('reroll');
    s = answer(s, 'reroll');
    expect(pos(s, 0)).toBe(5);
    expect(activations(s, 'navigatore')).toBe(1);
  });
  it('solo 3 rilanci per gara', () => {
    let s = makeRaceState({ racers: [{ babbo: 'navigatore' }, { babbo: 'zen' }], dice: [1, 1, 1, 1, 1, 1, 1, 1, 1] });
    for (let i = 0; i < 3; i++) {
      s = playTurn(s, ['roll', 'reroll']);
      s = playTurn(s);
    }
    s = answer(s, 'roll');
    expect(s.decision?.racerId).toBe('x1');
  });
  it('se tiene il tiro non ci sono altri dadi', () => {
    let s = makeRaceState({ racers: [{ babbo: 'navigatore' }, { babbo: 'zen' }], dice: [4, 6] });
    s = playTurn(s, ['roll', 'keep']);
    expect(pos(s, 0)).toBe(4);
  });
  it('gli altri Babbi non hanno rilanci', () => {
    let s = makeRaceState({ racers: [{ babbo: 'zen' }, { babbo: 'pantofola' }], dice: [1] });
    s = answer(s, 'roll');
    expect(pos(s, 0)).toBe(1);
    expect(s.decision?.racerId).toBe('x1');
  });
});

describe('Babbo Pantofola', () => {
  it('1 vale 3 senza cambiare la faccia del dado; 6 resta 6', () => {
    let s = makeRaceState({ racers: [{ babbo: 'pantofola' }, { babbo: 'zen' }], dice: [1, 2, 6] });
    s = playTurn(s);
    expect(pos(s, 0)).toBe(3);
    expect(s.race?.lastFace).toEqual({ racerId: 'x0', face: 1 });
    s = playTurn(s); // zen
    s = playTurn(s);
    expect(pos(s, 0)).toBe(9);
  });
  it('3 resta 3 e non conta come attivazione', () => {
    let s = makeRaceState({ racers: [{ babbo: 'pantofola' }, { babbo: 'zen' }], dice: [3] });
    s = playTurn(s);
    expect(pos(s, 0)).toBe(3);
    expect(activations(s, 'pantofola')).toBe(0);
  });
});

describe('Babbo Barbecue', () => {
  it('guadagna 1 punto quando un altro si ferma sulla sua casella', () => {
    let s = makeRaceState({ racers: [{ babbo: 'zen', pos: 2 }, { babbo: 'barbecue', pos: 5 }], dice: [3] });
    s = playTurn(s);
    expect(points(s, 1)).toBe(1);
  });
  it('al massimo 2 punti per gara', () => {
    let s = makeRaceState({
      racers: [{ babbo: 'zen', pos: 2 }, { babbo: 'pantofola', pos: 2 }, { babbo: 'golfista', pos: 2 }, { babbo: 'barbecue', pos: 5 }],
      dice: [3, 3, 3],
    });
    s = playTurn(s);
    s = playTurn(s);
    s = playTurn(s);
    expect([pos(s, 0), pos(s, 1), pos(s, 2)]).toEqual([5, 5, 5]);
    expect(points(s, 3)).toBe(2);
  });
  it('niente punti se ci si ferma altrove', () => {
    let s = makeRaceState({ racers: [{ babbo: 'zen', pos: 2 }, { babbo: 'barbecue', pos: 5 }], dice: [4] });
    s = playTurn(s);
    expect(points(s, 1)).toBe(0);
  });
});

describe('Babbo Telecomando', () => {
  it('fa inciampare un bersaglio una sola volta per gara', () => {
    let s = makeRaceState({ racers: [{ babbo: 'telecomando' }, { babbo: 'pantofola', pos: 3 }], dice: [2, 2] });
    expect(s.decision?.kind).toBe('pre');
    s = answer(s, 'trip:x1');
    expect(racerAt(s, 1).tripped).toBe(true);
    s = answer(s, 'roll');
    // Il bersaglio salta il turno, quindi tocca di nuovo al Telecomando, senza più potere.
    expect(pos(s, 1)).toBe(3);
    expect(racerAt(s, 1).tripped).toBe(false);
    expect(s.decision?.racerId).toBe('x0');
    expect(s.decision?.kind).toBe('action');
  });
  it('rinunciando nessuno inciampa', () => {
    let s = makeRaceState({ racers: [{ babbo: 'telecomando' }, { babbo: 'pantofola', pos: 3 }], dice: [2] });
    s = answer(s, 'skip');
    expect(racerAt(s, 1).tripped).toBe(false);
  });
});

describe('Babbo Fai-da-te', () => {
  it('capovolge il dado: 2 diventa 5', () => {
    let s = makeRaceState({ racers: [{ babbo: 'faidate' }, { babbo: 'zen' }], dice: [2] });
    s = answer(s, 'roll');
    expect(s.decision?.kind).toBe('post');
    s = answer(s, 'flip');
    expect(pos(s, 0)).toBe(5);
    expect(s.race?.lastFace?.face).toBe(5);
  });
  it('può tenere il tiro', () => {
    let s = makeRaceState({ racers: [{ babbo: 'faidate' }, { babbo: 'zen' }], dice: [2] });
    s = playTurn(s, ['roll', 'keep']);
    expect(pos(s, 0)).toBe(2);
  });
  it('una sola volta per gara', () => {
    let s = makeRaceState({ racers: [{ babbo: 'faidate' }, { babbo: 'zen' }], dice: [1, 1, 1] });
    s = playTurn(s, ['roll', 'flip']);
    s = playTurn(s);
    s = answer(s, 'roll');
    expect(pos(s, 0)).toBe(7);
    expect(s.decision?.racerId).toBe('x1');
  });
});

describe('Babbo Natale', () => {
  it('+2 se è ultimo, anche a pari merito', () => {
    let s = makeRaceState({ racers: [{ babbo: 'natale', pos: 3 }, { babbo: 'zen', pos: 5 }, { babbo: 'zen', pos: 3 }], dice: [2] });
    s = playTurn(s);
    expect(pos(s, 0)).toBe(7);
  });
  it('nessun bonus se qualcuno è dietro', () => {
    let s = makeRaceState({ racers: [{ babbo: 'natale', pos: 4 }, { babbo: 'zen', pos: 10 }, { babbo: 'zen', pos: 2 }], dice: [2] });
    s = playTurn(s);
    expect(pos(s, 0)).toBe(6);
  });
});

describe('Babbo Tassista', () => {
  it('porta avanti di 2 chi si ferma sulla sua casella, e parte anche lui', () => {
    let s = makeRaceState({ racers: [{ babbo: 'zen', pos: 2 }, { babbo: 'tassista', pos: 5 }], dice: [3] });
    s = playTurn(s);
    expect(pos(s, 0)).toBe(7);
    expect(pos(s, 1)).toBe(7);
  });
  it('chi arriva in taxi non attiva un altro Tassista', () => {
    let s = makeRaceState({
      racers: [{ babbo: 'zen', pos: 2 }, { babbo: 'tassista', pos: 5 }, { babbo: 'tassista', pos: 7 }],
      dice: [3],
    });
    s = playTurn(s);
    expect([pos(s, 0), pos(s, 1), pos(s, 2)]).toEqual([7, 7, 7]);
  });
});

describe('Babbo Brontolone', () => {
  it('−2 a chi parte dalla sua casella', () => {
    let s = makeRaceState({ racers: [{ babbo: 'zen', pos: 4 }, { babbo: 'brontolone', pos: 4 }], dice: [3] });
    s = playTurn(s);
    expect(pos(s, 0)).toBe(5);
  });
  it('al via non ha effetto', () => {
    let s = makeRaceState({ racers: [{ babbo: 'zen' }, { babbo: 'brontolone' }], dice: [3] });
    s = playTurn(s);
    expect(pos(s, 0)).toBe(3);
  });
});

describe('Babbo Palestrato', () => {
  it('corre di 4 senza dado; due volte di fila inciampa', () => {
    let s = makeRaceState({ racers: [{ babbo: 'palestrato' }, { babbo: 'zen' }], dice: [2, 2, 2] });
    s = answer(s, 'legs');
    expect(pos(s, 0)).toBe(4);
    expect(s.race?.lastFace).toBeNull();
    s = playTurn(s);
    s = answer(s, 'legs');
    expect(pos(s, 0)).toBe(8);
    expect(racerAt(s, 0).tripped).toBe(true);
  });
  it('alternando con il dado non inciampa', () => {
    let s = makeRaceState({ racers: [{ babbo: 'palestrato' }, { babbo: 'zen' }], dice: [1, 1, 1, 1] });
    s = answer(s, 'legs');
    s = playTurn(s);
    s = answer(s, 'roll');
    s = playTurn(s);
    s = answer(s, 'legs');
    expect(pos(s, 0)).toBe(9);
    expect(racerAt(s, 0).tripped).toBe(false);
  });
});

describe('Babbo Cuoco', () => {
  it('richiama chi è fino a 3 caselle davanti', () => {
    let s = makeRaceState({
      racers: [{ babbo: 'cuoco', pos: 3 }, { babbo: 'zen', pos: 4 }, { babbo: 'pantofola', pos: 6 }, { babbo: 'golfista', pos: 7 }],
    });
    expect(s.decision?.kind).toBe('pre');
    s = answer(s, 'use');
    expect([pos(s, 1), pos(s, 2), pos(s, 3)]).toEqual([3, 3, 7]);
    expect(s.decision?.kind).toBe('action');
  });
  it('senza bersagli a portata non chiede nulla', () => {
    const s = makeRaceState({ racers: [{ babbo: 'cuoco', pos: 3 }, { babbo: 'zen', pos: 7 }] });
    expect(s.decision?.kind).toBe('action');
  });
});

describe('Babbo Divano', () => {
  it('pisolino: resta fermo, poi movimento doppio +1', () => {
    let s = makeRaceState({ racers: [{ babbo: 'divano' }, { babbo: 'zen' }], dice: [1, 3] });
    s = answer(s, 'nap');
    expect(pos(s, 0)).toBe(0);
    s = playTurn(s);
    expect(s.decision?.options.map((o) => o.id)).not.toContain('nap');
    s = answer(s, 'roll');
    expect(pos(s, 0)).toBe(7);
    expect(racerAt(s, 0).mem.rested).toBe(false);
  });
  it('senza pisolino si muove normalmente', () => {
    let s = makeRaceState({ racers: [{ babbo: 'divano' }, { babbo: 'zen' }], dice: [3] });
    s = answer(s, 'roll');
    expect(pos(s, 0)).toBe(3);
  });
});

describe('Babbo Pescatore', () => {
  it('+1 punto con dado 1', () => {
    let s = makeRaceState({ racers: [{ babbo: 'pescatore' }, { babbo: 'zen' }], dice: [1] });
    s = playTurn(s);
    expect(points(s, 0)).toBe(1);
    expect(pos(s, 0)).toBe(1);
  });
  it('niente punti con 2', () => {
    let s = makeRaceState({ racers: [{ babbo: 'pescatore' }, { babbo: 'zen' }], dice: [2] });
    s = playTurn(s);
    expect(points(s, 0)).toBe(0);
  });
});

describe('Babbo Golfista', () => {
  it('con 6 tira di nuovo e somma', () => {
    let s = makeRaceState({ racers: [{ babbo: 'golfista' }, { babbo: 'zen' }], dice: [6, 4] });
    s = playTurn(s);
    expect(pos(s, 0)).toBe(10);
  });
  it('con 5 nessun secondo tiro', () => {
    let s = makeRaceState({ racers: [{ babbo: 'golfista' }, { babbo: 'zen' }], dice: [5, 4] });
    s = playTurn(s);
    expect(pos(s, 0)).toBe(5);
  });
});

describe('Babbo Fotografo', () => {
  it('+1 punto fermandosi con almeno altri due', () => {
    let s = makeRaceState({ racers: [{ babbo: 'fotografo', pos: 2 }, { babbo: 'zen', pos: 5 }, { babbo: 'zen', pos: 5 }], dice: [3] });
    s = playTurn(s);
    expect(points(s, 0)).toBe(1);
  });
  it('con un solo altro niente foto', () => {
    let s = makeRaceState({ racers: [{ babbo: 'fotografo', pos: 2 }, { babbo: 'zen', pos: 5 }], dice: [3] });
    s = playTurn(s);
    expect(points(s, 0)).toBe(0);
  });
});

describe('Babbo Automobilista', () => {
  it('chi lo sorpassa arretra di 1', () => {
    let s = makeRaceState({ racers: [{ babbo: 'zen', pos: 2 }, { babbo: 'automobilista', pos: 4 }], dice: [4] });
    s = playTurn(s);
    expect(pos(s, 0)).toBe(5);
  });
  it('fermarsi sulla sua casella non è un sorpasso', () => {
    let s = makeRaceState({ racers: [{ babbo: 'zen', pos: 2 }, { babbo: 'automobilista', pos: 4 }], dice: [2] });
    s = playTurn(s);
    expect(pos(s, 0)).toBe(4);
  });
});

describe('Babbo Maratoneta', () => {
  it('+2 dalla seconda curva', () => {
    let s = makeRaceState({ racers: [{ babbo: 'maratoneta', pos: 15 }, { babbo: 'zen' }], dice: [2] });
    s = playTurn(s);
    expect(pos(s, 0)).toBe(19);
  });
  it('prima della curva nessun bonus', () => {
    let s = makeRaceState({ racers: [{ babbo: 'maratoneta', pos: 14 }, { babbo: 'zen' }], dice: [2] });
    s = playTurn(s);
    expect(pos(s, 0)).toBe(16);
  });
});

describe('Babbo Ragioniere', () => {
  it('indovina pari: +2', () => {
    let s = makeRaceState({ racers: [{ babbo: 'ragioniere' }, { babbo: 'zen' }], dice: [4] });
    s = playTurn(s, ['pari']);
    expect(pos(s, 0)).toBe(6);
  });
  it('sbaglia: −1', () => {
    let s = makeRaceState({ racers: [{ babbo: 'ragioniere' }, { babbo: 'zen' }], dice: [4] });
    s = playTurn(s, ['dispari']);
    expect(pos(s, 0)).toBe(3);
  });
  it('senza dichiarazione nessun effetto', () => {
    let s = makeRaceState({ racers: [{ babbo: 'ragioniere' }, { babbo: 'zen' }], dice: [4] });
    s = playTurn(s, ['skip']);
    expect(pos(s, 0)).toBe(4);
  });
});

describe('Babbo Burlone', () => {
  it('avanza di 2 quando chi gli sta davanti fa 1, prima del suo movimento', () => {
    let s = makeRaceState({ racers: [{ babbo: 'zen', pos: 6 }, { babbo: 'burlone', pos: 3 }], dice: [1] });
    s = playTurn(s);
    expect(pos(s, 1)).toBe(5);
    expect(pos(s, 0)).toBe(7);
  });
  it('non ride di chi è dietro', () => {
    let s = makeRaceState({ racers: [{ babbo: 'zen' }, { babbo: 'burlone', pos: 3 }], dice: [1] });
    s = playTurn(s);
    expect(pos(s, 1)).toBe(3);
  });
  it('al massimo una volta per giro', () => {
    let s = makeRaceState({ racers: [{ babbo: 'zen', pos: 10 }, { babbo: 'pantofola', pos: 10 }, { babbo: 'burlone', pos: 3 }], dice: [1, 1, 1, 1] });
    s = playTurn(s); // zen 1: burlone +2
    s = playTurn(s); // pantofola 1 (vale 3): stesso giro, niente
    expect(pos(s, 2)).toBe(5);
    s = playTurn(s); // burlone 1: è il suo, niente
    s = playTurn(s); // nuovo giro, zen 1: burlone +2
    expect(pos(s, 2)).toBe(8);
  });
  it('non reagisce ad altri numeri né al proprio 1', () => {
    let s = makeRaceState({ racers: [{ babbo: 'zen', pos: 6 }, { babbo: 'burlone', pos: 3 }], dice: [2, 1] });
    s = playTurn(s);
    expect(pos(s, 1)).toBe(3);
    s = playTurn(s);
    expect(pos(s, 1)).toBe(4);
  });
});

describe('Babbo Briscola', () => {
  it("usa l'ultimo dado di un altro Babbo", () => {
    let s = makeRaceState({ racers: [{ babbo: 'briscola' }, { babbo: 'zen' }], dice: [2] });
    if (s.race) s.race.lastFace = { racerId: 'x1', face: 6 };
    s = answer(s, 'roll');
    expect(s.decision?.kind).toBe('post');
    s = answer(s, 'swap');
    expect(pos(s, 0)).toBe(6);
  });
  it('senza dadi altrui nessuna scelta', () => {
    let s = makeRaceState({ racers: [{ babbo: 'briscola' }, { babbo: 'zen' }], dice: [2] });
    s = answer(s, 'roll');
    expect(pos(s, 0)).toBe(2);
  });
});

describe('Babbo Ciclista', () => {
  it('+2 partendo in compagnia', () => {
    let s = makeRaceState({ racers: [{ babbo: 'ciclista', pos: 4 }, { babbo: 'zen', pos: 4 }], dice: [2] });
    s = playTurn(s);
    expect(pos(s, 0)).toBe(8);
  });
  it('al via nessuna scia', () => {
    let s = makeRaceState({ racers: [{ babbo: 'ciclista' }, { babbo: 'zen' }], dice: [2] });
    s = playTurn(s);
    expect(pos(s, 0)).toBe(2);
  });
});

describe('Babbo Valigione', () => {
  it('si muove normalmente', () => {
    let s = makeRaceState({ racers: [{ babbo: 'valigione' }, { babbo: 'zen' }], dice: [4] });
    s = playTurn(s);
    expect(pos(s, 0)).toBe(4);
  });
  it('non arretra per caselle o altri Babbi', () => {
    let s = makeRaceState({ racers: [{ babbo: 'valigione', pos: 11 }, { babbo: 'zen' }], track: 'sagra', dice: [2] });
    s = playTurn(s);
    expect(pos(s, 0)).toBe(13);
    let k = makeRaceState({ racers: [{ babbo: 'valigione', pos: 2 }, { babbo: 'karaoke', pos: 5 }], dice: [3] });
    k = playTurn(k);
    expect(pos(k, 0)).toBe(5);
  });
  it('gli altri invece arretrano sulla freccia negativa', () => {
    let s = makeRaceState({ racers: [{ babbo: 'zen', pos: 11 }, { babbo: 'pantofola' }], track: 'sagra', dice: [2] });
    s = playTurn(s);
    expect(pos(s, 0)).toBe(11);
  });
});

describe('Babbo Zen', () => {
  it('invece di inciampare prende 1 punto', () => {
    let s = makeRaceState({ racers: [{ babbo: 'zen', pos: 7 }, { babbo: 'pantofola' }], track: 'sagra', dice: [3] });
    s = playTurn(s);
    expect(pos(s, 0)).toBe(10);
    expect(racerAt(s, 0).tripped).toBe(false);
    expect(points(s, 0)).toBe(1);
  });
  it('gli altri inciampano', () => {
    let s = makeRaceState({ racers: [{ babbo: 'golfista', pos: 7 }, { babbo: 'pantofola' }], track: 'sagra', dice: [3] });
    s = playTurn(s);
    expect(racerAt(s, 0).tripped).toBe(true);
    expect(points(s, 0)).toBe(0);
  });
});

describe('Babbo Capostazione', () => {
  it('turno extra una volta per gara', () => {
    let s = makeRaceState({ racers: [{ babbo: 'capostazione' }, { babbo: 'zen' }], dice: [2, 3, 1] });
    s = answer(s, 'roll');
    expect(s.decision?.kind).toBe('extra');
    s = answer(s, 'use');
    expect(s.decision?.racerId).toBe('x0');
    expect(s.race?.turn?.isExtra).toBe(true);
    s = answer(s, 'roll');
    expect(pos(s, 0)).toBe(5);
    expect(s.decision?.racerId).toBe('x1');
    s = playTurn(s);
    s = answer(s, 'roll');
    expect(s.decision?.racerId).toBe('x1');
  });
  it('rinunciando il turno passa', () => {
    let s = makeRaceState({ racers: [{ babbo: 'capostazione' }, { babbo: 'zen' }], dice: [2] });
    s = answer(s, 'roll');
    s = answer(s, 'skip');
    expect(s.decision?.racerId).toBe('x1');
  });
});

describe('Babbo Copione', () => {
  it('copia il potere del Babbo in testa', () => {
    let s = makeRaceState({ racers: [{ babbo: 'copione' }, { babbo: 'natale', pos: 5 }, { babbo: 'zen', pos: 2 }], dice: [1] });
    expect(racerAt(s, 0).copied).toBe('natale');
    s = playTurn(s);
    expect(pos(s, 0)).toBe(3); // 1 + 2 Babbi davanti
  });
  it('non copia un altro Copione', () => {
    let s = makeRaceState({ racers: [{ babbo: 'copione' }, { babbo: 'copione', pos: 5 }], dice: [2] });
    expect(racerAt(s, 0).copied).toBeNull();
    s = playTurn(s);
    expect(pos(s, 0)).toBe(2);
  });
  it('aggiorna la copia quando cambia il leader', () => {
    let s = makeRaceState({ racers: [{ babbo: 'copione' }, { babbo: 'golfista', pos: 5 }, { babbo: 'pescatore', pos: 2 }], dice: [1, 1, 6] });
    expect(racerAt(s, 0).copied).toBe('golfista');
    s = playTurn(s); // copione: 1 -> casella 1
    s = playTurn(s); // golfista: 1 -> casella 6
    s = playTurn(s); // pescatore: 6 -> casella 8, nuovo leader
    expect(s.decision?.racerId).toBe('x0');
    expect(racerAt(s, 0).copied).toBe('pescatore');
    expect(activations(s, 'copione')).toBe(2);
  });
});

describe('Babbo Smartphone', () => {
  it('parte dalla 5 e salta il primo movimento', () => {
    const s = makeRaceState({ racers: [{ babbo: 'smartphone' }, { babbo: 'zen' }], setup: true });
    expect(pos(s, 0)).toBe(5);
    expect(racerAt(s, 0).tripped).toBe(false);
    expect(s.decision?.racerId).toBe('x1');
  });
  it('gli altri partono dal via', () => {
    const s = makeRaceState({ racers: [{ babbo: 'zen' }, { babbo: 'smartphone' }], setup: true });
    expect(pos(s, 0)).toBe(0);
  });
});

describe('Babbo Tifoso', () => {
  it('avanza di 1 ogni volta che viene sorpassato', () => {
    let s = makeRaceState({ racers: [{ babbo: 'zen', pos: 2 }, { babbo: 'tifoso', pos: 4 }], dice: [4] });
    s = playTurn(s);
    expect(pos(s, 0)).toBe(6);
    expect(pos(s, 1)).toBe(5);
  });
  it('al massimo una volta per giro', () => {
    let s = makeRaceState({ racers: [{ babbo: 'zen', pos: 2 }, { babbo: 'pantofola', pos: 2 }, { babbo: 'tifoso', pos: 4 }], dice: [4, 4] });
    s = playTurn(s);
    s = playTurn(s);
    expect(pos(s, 2)).toBe(5);
  });
  it('se lo raggiungono senza superarlo resta fermo', () => {
    let s = makeRaceState({ racers: [{ babbo: 'zen', pos: 2 }, { babbo: 'tifoso', pos: 4 }], dice: [2] });
    s = playTurn(s);
    expect(pos(s, 1)).toBe(4);
  });
});

describe('Babbo col Cane', () => {
  it('avanza di 1 a inizio turno anche se inciampato', () => {
    const s = makeRaceState({ racers: [{ babbo: 'cane', tripped: true }, { babbo: 'zen', pos: 3 }] });
    expect(pos(s, 0)).toBe(1);
    expect(racerAt(s, 0).tripped).toBe(false);
    expect(s.decision?.racerId).toBe('x1');
  });
  it('se è in testa il cane non tira', () => {
    const s = makeRaceState({ racers: [{ babbo: 'cane', pos: 6 }, { babbo: 'zen', pos: 3 }] });
    expect(pos(s, 0)).toBe(6);
  });
  it('gli altri inciampati restano fermi', () => {
    const s = makeRaceState({ racers: [{ babbo: 'zen', tripped: true }, { babbo: 'pantofola' }] });
    expect(pos(s, 0)).toBe(0);
  });
});

describe('Babbo Karaoke', () => {
  it('chi si ferma sulla sua casella scappa indietro di 1', () => {
    let s = makeRaceState({ racers: [{ babbo: 'zen', pos: 2 }, { babbo: 'karaoke', pos: 5 }], dice: [3] });
    s = playTurn(s);
    expect(pos(s, 0)).toBe(4);
  });
  it('fermarsi altrove non attiva nulla', () => {
    let s = makeRaceState({ racers: [{ babbo: 'zen', pos: 2 }, { babbo: 'karaoke', pos: 5 }], dice: [4] });
    s = playTurn(s);
    expect(pos(s, 0)).toBe(6);
  });
});
