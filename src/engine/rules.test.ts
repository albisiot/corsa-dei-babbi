import { describe, expect, it } from 'vitest';
import { applyCommand, createGame, pendingPlayers, validateConfig } from './game';
import { standings } from './race';
import { draftWaveOrder, placePoints, placesFor } from './rules';
import { autoCommand, botConfig, runGame } from './simulation';
import { getTrack, registerTrackUnchecked, TRACKS, validateTrack } from './tracks';
import { answer, makeRaceState, playTurn, points, pos, racerAt } from './testkit';
import type { GameState } from './types';

function runUntil(state: GameState, stop: (s: GameState) => boolean): GameState {
  let s = state;
  for (let i = 0; i < 100000 && !stop(s); i++) {
    const cmd = autoCommand(s);
    if (!cmd) throw new Error('nessun comando');
    const res = applyCommand(s, cmd);
    if (!res.ok) throw new Error(res.error);
    s = res.state;
  }
  return s;
}

describe('punteggi e podio', () => {
  it('tabella di riferimento con 4 gare e 2 posti', () => {
    expect([0, 1, 2, 3].map((r) => placePoints(r, 4, 2))).toEqual([
      [3, 1],
      [4, 2],
      [4, 2],
      [5, 3],
    ]);
  });
  it('più giocatori, più posti a premio', () => {
    expect([3, 5, 6, 8, 9, 12, 13, 16, 17, 20].map(placesFor)).toEqual([2, 2, 3, 3, 4, 4, 5, 5, 6, 6]);
    expect(placePoints(0, 4, 6)).toEqual([11, 9, 7, 5, 3, 1]);
  });
});

describe('draft', () => {
  it('serpentina a 4 giocatori con rotazione (T01)', () => {
    const ids = ['A', 'B', 'C', 'D'];
    expect(draftWaveOrder(ids, 0, 2).join('')).toBe('ABCDDCBA');
    expect(draftWaveOrder(ids, 1, 2).join('')).toBe('BCDAADCB');
  });
  it('a 2 giocatori: ABBAABBA poi BAABBAAB', () => {
    expect(draftWaveOrder(['A', 'B'], 0, 4).join('')).toBe('ABBAABBA');
    expect(draftWaveOrder(['A', 'B'], 1, 4).join('')).toBe('BAABBAAB');
  });
  it('4 giocatori: 4 carte uniche a testa', () => {
    const s = runUntil(createGame(botConfig(4, 7)), (x) => x.phase !== 'draft');
    expect(s.phase === 'racing' || s.phase === 'selection').toBe(true);
    const all = s.players.flatMap((p) => [...p.hand, ...p.used]);
    s.players.forEach((p) => expect(p.hand.length + p.used.length).toBe(4));
    expect(new Set(all.map((c) => c.id)).size).toBe(16);
    expect(new Set(all.map((c) => c.babboId)).size).toBe(16);
  });
  it('2 giocatori: 8 Babbi a testa e 4 Babbi in gara (T02)', () => {
    const s = runUntil(createGame(botConfig(2, 3)), (x) => x.phase === 'racing');
    s.players.forEach((p) => expect(p.hand.length + p.used.length).toBe(8));
    expect(s.race?.racers.length).toBe(4);
  });
  it('3 giocatori, variante doppia: 4 ondate, 8 carte, 6 in gara (T32)', () => {
    const g = createGame(botConfig(3, 5, { doubleRacers: true }));
    expect(g.draft?.totalWaves).toBe(4);
    const s = runUntil(g, (x) => x.phase === 'racing');
    s.players.forEach((p) => expect(p.hand.length + p.used.length).toBe(8));
    expect(s.race?.racers.length).toBe(6);
  });
  it('20 giocatori con distribuzione casuale: carte uniche, copie dei Babbi ammesse', () => {
    const g = createGame(botConfig(20, 9, { distribution: 'random' }));
    const cards = g.players.flatMap((p) => p.hand);
    expect(cards.length).toBe(80);
    expect(new Set(cards.map((c) => c.id)).size).toBe(80);
  });
});

describe('configurazione', () => {
  it('rifiuta meno di 2 o più di 20 giocatori', () => {
    expect(validateConfig(botConfig(1, 1)).length).toBeGreaterThan(0);
    expect(validateConfig({ ...botConfig(20, 1), players: [...botConfig(20, 1).players, botConfig(1, 1).players[0]] }).length).toBeGreaterThan(0);
    expect(validateConfig(botConfig(20, 1))).toEqual([]);
  });
  it('le piste standard sono valide', () => {
    for (const t of TRACKS) expect(validateTrack(t)).toEqual([]);
  });
});

describe('movimento', () => {
  it('da 2 con un 5 arriva a 7 e il turno passa (T03)', () => {
    let s = makeRaceState({ racers: [{ babbo: 'zen', pos: 2 }, { babbo: 'pantofola' }], dice: [5] });
    s = playTurn(s);
    expect(pos(s, 0)).toBe(7);
    expect(s.decision?.racerId).toBe('x1');
  });
  it('freccia: due movimenti distinti (T11)', () => {
    let s = makeRaceState({ racers: [{ babbo: 'zen' }, { babbo: 'pantofola' }], track: 'sagra', dice: [4] });
    s = playTurn(s);
    expect(pos(s, 0)).toBe(6);
    const moves = s.log.filter((l) => l.kind === 'move' && l.racerId === 'x0');
    expect(moves.length).toBe(3); // riepilogo, movimento principale, scorciatoia
  });
  it('casella premio: +1 punto', () => {
    let s = makeRaceState({ racers: [{ babbo: 'golfista', pos: 5 }, { babbo: 'pantofola' }], track: 'sagra', dice: [2] });
    s = playTurn(s);
    expect(points(s, 0)).toBe(1);
  });
  it('inciampo: completa il movimento e salta il prossimo senza tirare (T04)', () => {
    let s = makeRaceState({ racers: [{ babbo: 'golfista', pos: 8 }, { babbo: 'zen' }], track: 'sagra', dice: [2, 1] });
    s = playTurn(s);
    expect(pos(s, 0)).toBe(10);
    expect(racerAt(s, 0).tripped).toBe(true);
    s = playTurn(s); // zen
    expect(s.decision?.racerId).toBe('x1');
    expect(racerAt(s, 0).tripped).toBe(false);
    expect(s.race?.lastRoll?.note).toContain('Inciampato');
  });
  it('sorpasso + scorciatoia: prima la casella, poi il clacson', () => {
    let s = makeRaceState({ racers: [{ babbo: 'zen', pos: 2 }, { babbo: 'automobilista', pos: 3 }], track: 'sagra', dice: [2] });
    s = playTurn(s);
    expect(pos(s, 0)).toBe(5);
  });
  it('un ciclo di frecce viene interrotto dal limite tecnico senza bloccare', () => {
    const base = getTrack('domenica');
    registerTrackUnchecked({
      ...base,
      id: 'ciclo-test',
      cells: base.cells.map((c) =>
        c.index === 4 ? { index: 4, kind: 'arrow', value: 2 } : c.index === 6 ? { index: 6, kind: 'arrow', value: -2 } : c,
      ),
    });
    let s = makeRaceState({ racers: [{ babbo: 'zen' }, { babbo: 'pantofola' }], track: 'ciclo-test', dice: [4, 2] });
    s = playTurn(s);
    expect(s.log.some((l) => l.kind === 'warning')).toBe(true);
    expect(s.decision?.racerId).toBe('x1');
  });
});

describe('fine gara', () => {
  it('due arrivi chiudono la gara e assegnano i punti una sola volta (T23)', () => {
    let s = makeRaceState({ racers: [{ babbo: 'zen', pos: 29 }, { babbo: 'golfista', pos: 29 }, { babbo: 'pantofola' }], dice: [1, 1] });
    s = playTurn(s);
    expect(s.phase).toBe('racing');
    s = playTurn(s);
    expect(s.phase).toBe('raceResults');
    expect(points(s, 0)).toBe(4);
    expect(points(s, 1)).toBe(2);
    expect(s.history.length).toBe(1);
    expect(s.ledger.filter((e) => e.kind === 'place').length).toBe(2);
  });
  it('una reazione può chiudere il podio: il Tassista porta tutti al traguardo', () => {
    let s = makeRaceState({ racers: [{ babbo: 'zen', pos: 26 }, { babbo: 'tassista', pos: 28 }, { babbo: 'pantofola' }], dice: [2] });
    s = playTurn(s);
    expect(s.phase).toBe('raceResults');
    expect(s.race?.podium).toEqual(['x0', 'x1']);
  });
  it('pareggio finale: vincono tutti i primi (T26)', () => {
    const s = makeRaceState({ racers: [{ babbo: 'zen' }, { babbo: 'pantofola' }, { babbo: 'golfista' }] });
    s.ledger.push(
      { id: 1, playerId: 'p1', race: 0, delta: 5, reason: 't', kind: 'place' },
      { id: 2, playerId: 'p2', race: 0, delta: 5, reason: 't', kind: 'place' },
      { id: 3, playerId: 'p3', race: 0, delta: 2, reason: 't', kind: 'place' },
    );
    const w = standings(s).filter((r) => r.winner).map((r) => r.playerId);
    expect(w.sort()).toEqual(['p1', 'p2']);
  });
});

describe('comandi', () => {
  it('un comando illegale non modifica lo stato', () => {
    const s = makeRaceState({ racers: [{ babbo: 'zen' }, { babbo: 'pantofola' }] });
    const res = applyCommand(s, { type: 'ANSWER', playerId: 'p2', decisionId: s.decision?.id ?? 0, optionId: 'roll' });
    expect(res.ok).toBe(false);
    expect(res.state).toBe(s);
    const stale = applyCommand(s, { type: 'ANSWER', playerId: 'p1', decisionId: 999, optionId: 'roll' });
    expect(stale.ok).toBe(false);
  });
  it('lo stato originale non viene mutato', () => {
    const s = makeRaceState({ racers: [{ babbo: 'zen' }, { babbo: 'pantofola' }], dice: [3] });
    const before = JSON.stringify(s);
    answer(s, 'roll');
    expect(JSON.stringify(s)).toBe(before);
  });
});

describe('partite complete con bot', () => {
  for (const n of [2, 3, 4, 5, 6, 7, 10, 13, 16, 20]) {
    it(`campionato completo a ${n} giocatori (T29)`, () => {
      const { state, standings: st } = runGame(botConfig(n, 1000 + n));
      expect(state.phase).toBe('gameResults');
      expect(state.history.length).toBe(4);
      expect(pendingPlayers(state)).toEqual([]);
      // registro punti coerente
      for (const row of st) {
        const sum = state.ledger.filter((e) => e.playerId === row.playerId).reduce((s, e) => s + e.delta, 0);
        expect(row.total).toBe(sum);
        expect(row.total).toBeGreaterThanOrEqual(0);
      }
      for (const h of state.history) {
        expect(new Set(h.podium.map((p) => p.place)).size).toBe(h.podium.length);
        for (const r of h.racers) {
          expect(r.pos).toBeGreaterThanOrEqual(0);
          expect(r.pos).toBeLessThanOrEqual(30);
        }
      }
      const cards = state.players.flatMap((p) => p.used);
      expect(new Set(cards.map((c) => c.id)).size).toBe(cards.length);
      expect(st.some((r) => r.winner)).toBe(true);
    });
  }
  it('variante 3 giocatori doppia e gara rapida', () => {
    expect(runGame(botConfig(3, 77, { doubleRacers: true })).state.history.length).toBe(4);
    expect(runGame(botConfig(8, 78, { racesCount: 1, trackIds: ['sagra'], distribution: 'random' })).state.history.length).toBe(1);
  });
  it('stesso seed, stessi risultati (T25)', () => {
    const a = runGame(botConfig(5, 4242));
    const b = runGame(botConfig(5, 4242));
    expect(JSON.stringify(a.state.ledger)).toBe(JSON.stringify(b.state.ledger));
    expect(JSON.stringify(a.state.log)).toBe(JSON.stringify(b.state.log));
  });
  it('salvataggio e ripresa a metà partita danno lo stesso risultato (T24)', () => {
    const start = runUntil(createGame(botConfig(4, 99)), (x) => x.phase === 'racing' && (x.race?.turnsPlayed ?? 0) > 5);
    const reloaded = JSON.parse(JSON.stringify(start)) as GameState;
    expect(reloaded.decision).toEqual(start.decision);
    const a = runUntil(start, (x) => x.phase === 'gameResults');
    const b = runUntil(reloaded, (x) => x.phase === 'gameResults');
    expect(JSON.stringify(a.ledger)).toBe(JSON.stringify(b.ledger));
  });
});
