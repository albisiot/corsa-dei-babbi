// PRNG deterministico e serializzabile (mulberry32). Lo stato è un intero a 32 bit.

export interface RngHolder {
  rng: number;
}

export function nextFloat(h: RngHolder): number {
  let t = (h.rng = (h.rng + 0x6d2b79f5) | 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function nextInt(h: RngHolder, maxExclusive: number): number {
  return Math.floor(nextFloat(h) * maxExclusive);
}

/** Dado uniforme 1–6. */
export function rollDie(h: RngHolder): number {
  return nextInt(h, 6) + 1;
}

/** Fisher–Yates, restituisce una nuova lista. */
export function shuffle<T>(h: RngHolder, list: readonly T[]): T[] {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = nextInt(h, i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Hash intero stabile, usato per derivare semi separati (es. per i bot). */
export function hashInts(...values: number[]): number {
  let h = 0x811c9dc5;
  for (const v of values) {
    h ^= v | 0;
    h = Math.imul(h, 0x01000193);
    h ^= h >>> 13;
  }
  return h | 0;
}

export function seedFromString(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h | 0;
}
