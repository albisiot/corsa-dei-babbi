// Simulazione senza interfaccia: tutti i giocatori sono guidati dalla politica dei bot.
import { botCommand } from './bots';
import { applyCommand, createGame, pendingPlayers } from './game';
import { standings } from './race';
import { defaultTrackSequence } from './tracks';
import { DEFAULT_NAMES, PLAYER_COLORS } from './rules';
import type { Command, GameConfig, GameState } from './types';

export function botConfig(players: number, seed: number, overrides: Partial<GameConfig> = {}): GameConfig {
  const racesCount = overrides.racesCount ?? 4;
  return {
    players: Array.from({ length: players }, (_, i) => ({
      name: DEFAULT_NAMES[i % DEFAULT_NAMES.length],
      color: PLAYER_COLORS[i % PLAYER_COLORS.length],
      controller: 'bot' as const,
    })),
    racesCount,
    distribution: 'draft',
    doubleRacers: false,
    trackIds: defaultTrackSequence(racesCount),
    seed,
    ...overrides,
  };
}

/** Prossimo comando automatico (usato da simulazioni e test). Tratta anche gli umani come bot. */
export function autoCommand(state: GameState): Command | null {
  if (state.phase === 'raceResults') return { type: 'CONTINUE' };
  for (const pid of pendingPlayers(state)) {
    const asBot: GameState = {
      ...state,
      players: state.players.map((p) => (p.id === pid ? { ...p, controller: 'bot' } : p)),
    };
    const cmd = botCommand(asBot, pid);
    if (cmd) return cmd;
  }
  return null;
}

export interface SimulationResult {
  state: GameState;
  commands: number;
  standings: ReturnType<typeof standings>;
}

export function runGame(config: GameConfig, maxCommands = 200000): SimulationResult {
  let state = createGame(config);
  let commands = 0;
  while (state.phase !== 'gameResults') {
    const cmd = autoCommand(state);
    if (!cmd) throw new Error(`Nessun comando disponibile in fase ${state.phase}`);
    const res = applyCommand(state, cmd);
    if (!res.ok) throw new Error(`Comando rifiutato: ${res.error}`);
    state = res.state;
    commands += 1;
    if (commands > maxCommands) throw new Error('Simulazione troppo lunga');
  }
  return { state, commands, standings: standings(state) };
}
