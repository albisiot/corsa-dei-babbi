import { describe, expect, it } from 'vitest';
import { BABBI } from './babbi';
import { botConfig, runGame } from './simulation';

interface Stat {
  races: number;
  first: number;
  podium: number;
  bonus: number;
}

describe('simulazione di bilanciamento', () => {
  it('nessun Babbo domina e tutti compaiono', () => {
    const stats = new Map<string, Stat>(BABBI.map((b) => [b.id, { races: 0, first: 0, podium: 0, bonus: 0 }]));
    let races = 0;
    let interrupted = 0;
    for (let g = 0; g < 90; g++) {
      const players = 3 + (g % 6);
      const { state } = runGame(botConfig(players, 5000 + g, { distribution: 'random' }));
      for (const h of state.history) {
        races += 1;
        if (h.endReason.startsWith('Stallo')) interrupted += 1;
        for (const r of h.racers) {
          const st = stats.get(r.babboId) as Stat;
          st.races += 1;
          if (r.place === 1) st.first += 1;
          if (r.place !== null && h.podium.some((p) => p.racerId === r.racerId)) st.podium += 1;
        }
        for (const e of state.ledger.filter((x) => x.race === h.index && x.kind === 'bonus' && x.racerId)) {
          const racer = h.racers.find((r) => r.racerId === e.racerId);
          if (racer) (stats.get(racer.babboId) as Stat).bonus += e.delta;
        }
      }
    }
    const rows = [...stats.entries()]
      .map(([id, s]) => ({
        id,
        gare: s.races,
        vittorie: `${((100 * s.first) / Math.max(1, s.races)).toFixed(1)}%`,
        podio: `${((100 * s.podium) / Math.max(1, s.races)).toFixed(1)}%`,
        bonusMedio: (s.bonus / Math.max(1, s.races)).toFixed(2),
      }))
      .sort((a, b) => parseFloat(b.vittorie) - parseFloat(a.vittorie));
    console.table(rows);
    console.log(`Gare simulate: ${races}, interrotte per limite tecnico: ${interrupted}`);
    expect(interrupted).toBe(0);
    for (const [id, s] of stats) {
      expect(s.races, id).toBeGreaterThan(0);
      expect(s.first / s.races, id).toBeLessThan(0.6);
    }
  }, 120000);
});
