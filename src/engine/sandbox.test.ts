import { describe, expect, it } from 'vitest';
import { applyCommand } from './game';
import {
  autoPlay,
  createSandboxRace,
  defaultSandboxSetup,
  exportSandbox,
  parseDice,
  SANDBOX_FORMAT,
  validateSandbox,
  withForcedDice,
} from './sandbox';
import type { SandboxSetup } from './sandbox';
import { makeRaceState } from './testkit';
import type { CustomBabboDef, GameState } from './types';

function setup(patch: Partial<SandboxSetup> = {}): SandboxSetup {
  return {
    trackId: 'domenica',
    players: [
      { name: 'Ada', controller: 'human' },
      { name: 'Bot', controller: 'bot' },
    ],
    racers: [
      { babboId: 'pescatore', owner: 1, pos: 5 },
      { babboId: 'natale', owner: 0, pos: 2, tripped: true },
    ],
    dice: [],
    seed: 7,
    raceStart: true,
    ...patch,
  };
}

function answer(s: GameState, optionId: string): GameState {
  const d = s.decision;
  if (!d) throw new Error('nessuna decisione');
  const res = applyCommand(s, { type: 'ANSWER', playerId: d.playerId, decisionId: d.id, optionId });
  if (!res.ok) throw new Error(res.error);
  return res.state;
}

describe('sandbox', () => {
  it('le impostazioni di partenza sono valide e la gara è pronta', () => {
    const s = createSandboxRace(defaultSandboxSetup());
    expect(validateSandbox(defaultSandboxSetup())).toEqual([]);
    expect(s.phase).toBe('racing');
    expect(s.config.sandbox).toBe(true);
    expect(s.decision?.playerId).toBe('p1');
  });

  it('rispetta caselle, inciampi, ordine di turno e proprietari', () => {
    const s = createSandboxRace(setup());
    const [a, b] = s.race?.racers ?? [];
    expect([a.babboId, a.pos, a.ownerId, a.tripped]).toEqual(['pescatore', 5, 'p2', false]);
    expect([b.babboId, b.pos, b.ownerId, b.tripped]).toEqual(['natale', 2, 'p1', true]);
    // Gioca per primo il primo dell'elenco, anche se è di una CPU.
    expect(s.decision?.racerId).toBe(a.id);
    expect(s.players.map((p) => [p.name, p.controller])).toEqual([
      ['Ada', 'human'],
      ['Bot', 'bot'],
    ]);
  });

  it('usa i dadi imposti in ordine, poi tira a caso', () => {
    let s = createSandboxRace(setup({ racers: [{ babboId: 'pescatore', owner: 0, pos: 0 }, { babboId: 'pescatore', owner: 1, pos: 0 }], dice: [4, 2] }));
    s = answer(s, 'roll');
    expect(s.race?.racers[0].pos).toBe(4);
    expect(s.forcedDice).toEqual([2]);
  });

  it('i poteri d’inizio gara si possono applicare o no', () => {
    // Lo Smartphone gioca per secondo, così si vede che resta inciampato.
    const racers = [
      { babboId: 'pescatore', owner: 1, pos: 0 },
      { babboId: 'smartphone', owner: 0, pos: 1 },
    ];
    const on = createSandboxRace(setup({ racers, raceStart: true }));
    expect([on.race?.racers[1].pos, on.race?.racers[1].tripped]).toEqual([5, true]);
    const off = createSandboxRace(setup({ racers, raceStart: false }));
    expect([off.race?.racers[1].pos, off.race?.racers[1].tripped]).toEqual([1, false]);
  });

  it('rifiuta impostazioni non valide', () => {
    expect(validateSandbox(setup({ racers: [{ babboId: 'natale', owner: 0, pos: 0 }] }))[0]).toMatch(/da 2 a 6 Babbi/);
    expect(validateSandbox(setup({ racers: [{ babboId: 'natale', owner: 0, pos: 30 }, { babboId: 'zen', owner: 0, pos: 0 }] }))[0]).toMatch(
      /casella va da 0 a 29/,
    );
    expect(validateSandbox(setup({ racers: [{ babboId: 'boh', owner: 0, pos: 0 }, { babboId: 'zen', owner: 5, pos: 0 }] }))).toEqual([
      'Babbo 1: personaggio sconosciuto.',
      'Babbo 2: giocatore non valido.',
    ]);
    expect(validateSandbox(setup({ dice: [7] }))).toEqual(['I dadi imposti vanno da 1 a 6.']);
    expect(validateSandbox(setup({ players: [{ name: ' ', controller: 'human' }, { name: 'B', controller: 'bot' }] }))).toEqual([
      'Il giocatore 1 non ha un nome.',
    ]);
    const seven = Array.from({ length: 7 }, () => ({ babboId: 'zen', owner: 0, pos: 0 }));
    expect(validateSandbox(setup({ racers: seven }))[0]).toMatch(/da 2 a 6 Babbi/);
    expect(() => createSandboxRace(setup({ dice: [0] }))).toThrow(/da 1 a 6/);
  });

  it('gioca un turno al posto di chiunque, o tutta la gara, sempre uguale con lo stesso seme', () => {
    const humans = setup({
      players: [
        { name: 'Ada', controller: 'human' },
        { name: 'Bea', controller: 'human' },
      ],
      racers: [
        { babboId: 'pescatore', owner: 0, pos: 0 },
        { babboId: 'natale', owner: 1, pos: 0 },
      ],
    });
    const s = createSandboxRace(humans);
    const one = autoPlay(s, 'turn');
    expect(one.race?.turnsPlayed).toBe(1);
    expect(one.phase).toBe('racing');
    const end = autoPlay(s, 'race');
    expect(end.phase).not.toBe('racing');
    expect(end.history[0].podium.length).toBeGreaterThan(0);
    const again = autoPlay(createSandboxRace(humans), 'race');
    expect(again.log.map((l) => l.text)).toEqual(end.log.map((l) => l.text));
  });

  it('dadi imposti durante la gara: in coda, sostituiti, mai fuori dalla sandbox', () => {
    const s = createSandboxRace(setup({ dice: [3] }));
    expect(withForcedDice(s, [6, 9, 1]).forcedDice).toEqual([3, 6, 1]);
    expect(withForcedDice(s, [2], true).forcedDice).toEqual([2]);
    expect(withForcedDice(s, [], true).forcedDice).toEqual([]);
    const normal = makeRaceState({ racers: [{ babbo: 'zen' }, { babbo: 'natale' }] });
    expect(() => withForcedDice(normal, [6])).toThrow(/solo nella sandbox/);
  });

  it('legge i dadi scritti a mano', () => {
    expect(parseDice('6 1 3')).toEqual([6, 1, 3]);
    expect(parseDice('6, 1, 9, 3')).toEqual([6, 1, 3]);
    expect(parseDice('613')).toEqual([6, 1, 3]);
    expect(parseDice('')).toEqual([]);
  });

  it('esporta impostazioni, seme e registro', () => {
    const cfg = setup();
    const end = autoPlay(createSandboxRace(cfg), 'race');
    const data = JSON.parse(exportSandbox(cfg, end));
    expect(data.format).toBe(SANDBOX_FORMAT);
    expect(data.seed).toBe(7);
    expect(data.finished).toBe(true);
    expect(data.setup.racers).toHaveLength(2);
    expect(data.podium[0].place).toBe(1);
    expect(data.events.length).toBe(end.log.length);
  });

  it('funziona con i Babbi creati nell’editor', () => {
    const mine: CustomBabboDef = {
      id: 'mio-prova',
      custom: true,
      name: 'Zio Prova',
      power: 'Spintarella',
      text: '',
      category: 'velocità',
      rating: 5,
      look: { skin: '#f3cfb1', hair: '#6b4a2b', shirt: '#2f6fb3', hat: 'none', beard: 'none', glasses: 'none' },
      rules: [{ when: 'ownMove', cond: 'always', who: 'self', effect: 'steps', amount: 2, limit: 'always' }],
    };
    const cfg = setup({
      racers: [
        { babboId: mine.id, owner: 0, pos: 0 },
        { babboId: 'pescatore', owner: 1, pos: 0 },
      ],
      dice: [3],
      customBabbi: [mine],
    });
    expect(validateSandbox({ ...cfg, customBabbi: [] })).toEqual(['Babbo 1: personaggio sconosciuto.']);
    let s = createSandboxRace(cfg);
    s = answer(s, 'roll');
    expect(s.race?.racers[0].pos).toBe(5);
    expect(s.log.some((l) => l.text.startsWith('Zio Prova (Ada)'))).toBe(true);
  });
});
