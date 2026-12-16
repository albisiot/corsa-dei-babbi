import { describe, expect, it } from 'vitest';
import { createGame } from '../engine';
import { botConfig } from '../engine/simulation';
import { DEFAULT_SETTINGS, isValidSave, makeSave } from './storage';

describe('salvataggi (T27)', () => {
  it('accetta un salvataggio valido anche dopo JSON', () => {
    const game = createGame(botConfig(4, 7));
    const save = JSON.parse(JSON.stringify(makeSave(game, DEFAULT_SETTINGS))) as unknown;
    expect(isValidSave(save)).toBe(true);
    expect(isValidSave(makeSave(null, DEFAULT_SETTINGS))).toBe(true);
  });

  it('rifiuta dati corrotti, versioni diverse e oggetti incompleti', () => {
    const game = createGame(botConfig(3, 9));
    const bad: unknown[] = [
      null,
      42,
      'testo',
      [],
      {},
      { schemaVersion: 2, settings: DEFAULT_SETTINGS, game: null },
      { schemaVersion: 1, game: null },
      { schemaVersion: 1, settings: DEFAULT_SETTINGS, game: { ...game, rulesetVersion: 'altro-0.1' } },
      { schemaVersion: 1, settings: DEFAULT_SETTINGS, game: { ...game, schemaVersion: 99 } },
      { schemaVersion: 1, settings: DEFAULT_SETTINGS, game: { ...game, players: 'nessuno' } },
    ];
    for (const b of bad) expect(isValidSave(b)).toBe(false);
  });
});
