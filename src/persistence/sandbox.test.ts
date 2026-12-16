import { describe, expect, it } from 'vitest';
import { defaultSandboxSetup, validateSandbox } from '../engine';
import { cleanSandboxSetup } from './sandbox';

const KNOWN = new Set(['natale', 'zen', 'pescatore']);

describe('impostazioni salvate della sandbox', () => {
  it('dati mancanti o rotti tornano alle impostazioni di partenza', () => {
    expect(cleanSandboxSetup(null, KNOWN)).toEqual(defaultSandboxSetup());
    expect(cleanSandboxSetup('ciao', KNOWN)).toEqual(defaultSandboxSetup());
    expect(cleanSandboxSetup({ players: [] }, KNOWN)).toEqual(defaultSandboxSetup());
  });

  it('corregge valori fuori misura e sostituisce i Babbi che non esistono più', () => {
    const s = cleanSandboxSetup(
      {
        trackId: 'sagra',
        players: [{ name: 'Ada', controller: 'human' }, { name: '', controller: 'robot' }],
        racers: [
          { babboId: 'cancellato', owner: 9, pos: 99, tripped: true },
          { babboId: 'zen', owner: -1, pos: 3.5 },
        ],
        dice: [6, 0, 7, 2, '3'],
        seed: 12,
        raceStart: false,
      },
      KNOWN,
    );
    expect(s.trackId).toBe('sagra');
    expect(s.players).toEqual([
      { name: 'Ada', controller: 'human', color: undefined },
      { name: 'Giocatore 2', controller: 'human', color: undefined },
    ]);
    expect(s.racers).toEqual([
      { babboId: 'natale', owner: 1, pos: 29, tripped: true },
      { babboId: 'zen', owner: 0, pos: 0, tripped: false },
    ]);
    expect(s.dice).toEqual([6, 2]);
    expect([s.seed, s.raceStart]).toEqual([12, false]);
    expect(validateSandbox(s)).toEqual([]);
  });
});
