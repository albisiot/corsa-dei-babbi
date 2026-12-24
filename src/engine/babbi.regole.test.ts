// I Babbi del mazzo costruiti con le regole dell'editor.
import { describe, expect, it } from 'vitest';
import { BABBI, customDefOf, getBabbo } from './babbi';
import { validateCustomBabbo } from './custom';
import { createGame } from './game';
import { botConfig, runGame } from './simulation';
import { answer, makeRaceState, playTurn, pos, racerAt } from './testkit';
import type { GameState } from './types';

const NEW = ['lunapiena', 'poker', 'arbitro', 'sosia', 'collezionista', 'blackout', 'rivale', 'bis', 'compare', 'turbo', 'baratto', 'controfigura'];
/** Valigione: innocuo in questi test. */
const V = 'valigione';
type R = { babbo: string; pos?: number };
const race = (racers: R[], dice: number[] = [], setup = false) => makeRaceState({ racers, dice, setup });
const ids = (s: GameState) => s.decision?.options.map((o) => o.id) ?? [];

describe('catalogo', () => {
  it('le regole sono combinazioni ammesse dall\'editor e i testi stanno nei limiti', () => {
    expect(BABBI.filter((b) => customDefOf(b.id)).map((b) => b.id)).toEqual(NEW);
    for (const id of NEW) {
      expect(validateCustomBabbo({ ...customDefOf(id), id: `prova-${id}` }), id).toEqual([]);
      // Nel catalogo sono Babbi del gioco, non «creati da te».
      expect('custom' in getBabbo(id)).toBe(false);
    }
  });

  it('entrano nel mazzo di una partita normale, senza doppioni con nome o potere', () => {
    expect(BABBI).toHaveLength(66);
    expect(new Set(BABBI.map((b) => b.name)).size).toBe(66);
    expect(new Set(BABBI.map((b) => b.power)).size).toBe(66);
    const dealt = JSON.stringify(createGame(botConfig(16, 3, { distribution: 'random' })).players);
    expect(NEW.filter((id) => dealt.includes(`"${id}"`)).length).toBeGreaterThan(9);
  });
});

describe('poteri', () => {
  it('Luna Piena: con 1 o 2 si trasforma ed elimina chi sorpassa', () => {
    const f = [{ babbo: 'lunapiena', pos: 5 }, { babbo: V, pos: 6 }, { babbo: V }];
    expect(racerAt(playTurn(race(f, [2])), 1).status).toBe('out');
    expect(racerAt(playTurn(race(f, [3])), 1).status).toBe('active');
  });

  it('Poker: resta fermo solo se indovinano', () => {
    const s = race([{ babbo: 'poker' }, { babbo: V }]);
    const hidden = answer(answer(s, ids(s).find((x) => x !== 'roll') as string), 'bluff:6');
    expect([pos(answer(hidden, 'bet:6'), 0), pos(answer(hidden, 'bet:1'), 0)]).toEqual([0, 6]);
  });

  it('Arbitro: fa ritirare solo chi è davanti', () => {
    const f = (p: number) => answer(race([{ babbo: V, pos: p }, { babbo: 'arbitro', pos: 5 }], [6, 1]), 'roll');
    expect(pos(answer(f(8), 'use'), 0)).toBe(9);
    expect(pos(answer(f(8), 'skip'), 0)).toBe(14);
    expect(f(2).decision?.kind).not.toBe('offer');
  });

  it('Sosia: elimina il primo che sta per vincere e ne prende il potere', () => {
    const s = playTurn(race([{ babbo: 'maratoneta', pos: 28 }, { babbo: 'sosia', pos: 3 }, { babbo: V }], [6]));
    expect(racerAt(s, 0)).toMatchObject({ status: 'out', place: null });
    expect(racerAt(s, 1).copied).toBe('maratoneta');
  });

  it('Collezionista: con 1 o 2 aggiunge un potere pescato fuori gara', () => {
    const f = [{ babbo: 'collezionista' }, { babbo: V }];
    const got = racerAt(playTurn(race(f, [1])), 0).copiedMore ?? [];
    expect(got).toHaveLength(1);
    expect(['collezionista', V, 'copione', 'controfigura', 'bis']).not.toContain(got[0]);
    expect(racerAt(playTurn(race(f, [3])), 0).copiedMore).toBeUndefined();
  });

  it('Blackout: chi è davanti perde potere e un passo', () => {
    const f = (p: number) => race([{ babbo: 'pantofola', pos: p }, { babbo: 'blackout', pos: 5 }], [2]);
    expect(pos(playTurn(f(8)), 0)).toBe(9);
    expect(pos(playTurn(f(2)), 0)).toBe(5);
  });

  it('Rivale: avanza del numero uscito a entrambi, solo contro chi è davanti', () => {
    const f = (p: number) => [{ babbo: V, pos: p }, { babbo: 'rivale', pos: 5 }, { babbo: V }];
    expect([pos(playTurn(race(f(9), [4, 4])), 1), pos(playTurn(race(f(9), [4, 5])), 1)]).toEqual([9, 5]);
    expect(pos(playTurn(race(f(0), [2, 2])), 1)).toBe(5);
  });

  it('Compare: sceglie prima del via e raggiunge il compare se è vicino', () => {
    const s = race([{ babbo: 'compare', pos: 2 }, { babbo: V, pos: 7 }, { babbo: V, pos: 12 }], [1], true);
    expect(ids(s).sort()).toEqual(['target:x1', 'target:x2']);
    expect([pos(playTurn(answer(s, 'target:x1')), 0), pos(playTurn(answer(s, 'target:x2')), 0)]).toEqual([8, 3]);
  });

  it('Turbo: passi per i punti del giocatore, ma è eliminato se scappa', () => {
    const s = race([{ babbo: 'turbo' }, { babbo: V }], [2]);
    s.ledger.push({ id: 9001, playerId: 'p1', race: 0, delta: 3, reason: 'prova', kind: 'bonus' });
    expect(pos(playTurn(s), 0)).toBe(5);
    expect(racerAt(race([{ babbo: 'turbo', pos: 9 }, { babbo: V, pos: 5 }, { babbo: V }]), 0).status).toBe('out');
  });

  it('Baratto: scambia chi guida, solo da vicino', () => {
    const f = (p: number) => playTurn(race([{ babbo: 'baratto' }, { babbo: V, pos: p }, { babbo: V }], [3]), ['roll', 'target:x1']);
    expect([racerAt(f(4), 0).ownerId, racerAt(f(4), 1).ownerId, pos(f(4), 0)]).toEqual(['p2', 'p1', 3]);
    expect(racerAt(f(9), 0).ownerId).toBe('p1');
  });

  it('Controfigura: copia per tutta la gara il potere scelto', () => {
    const s = race([{ babbo: 'controfigura' }, { babbo: 'pantofola' }], [1], true);
    const c = s.decision ? answer(s, 'target:x1') : s;
    expect(racerAt(c, 0).copied).toBe('pantofola');
    expect(pos(playTurn(c), 0)).toBe(3);
  });

  it('il Copione può copiare anche questi poteri', () => {
    const s = race([{ babbo: 'copione', pos: 2 }, { babbo: 'lunapiena', pos: 9 }, { babbo: V, pos: 3 }], [2]);
    expect(racerAt(s, 0).copied).toBe('lunapiena');
    expect(racerAt(playTurn(s), 2).status).toBe('out');
  });

  it('Bis: dopo la prima gara corre in tutte le altre', () => {
    let checked = 0;
    for (let seed = 1; seed <= 6 && checked < 2; seed++) {
      const pool = ['bis', V, 'pantofola', 'zen', 'maratoneta', 'natale', 'ciclista', 'cane', 'golfista', 'pescatore', 'tifoso', 'karaoke'];
      const end = runGame(botConfig(3, seed, { pool })).state;
      const at = end.history.findIndex((h) => h.racers.some((r) => r.babboId === 'bis'));
      if (at < 0 || at === end.history.length - 1) continue;
      checked += 1;
      for (const h of end.history.slice(at + 1)) expect(h.racers.filter((r) => r.babboId === 'bis')).toHaveLength(1);
      expect(end.history[at + 1].racers).toHaveLength(end.history[at].racers.length + 1);
    }
    expect(checked).toBeGreaterThan(0);
  });
});
