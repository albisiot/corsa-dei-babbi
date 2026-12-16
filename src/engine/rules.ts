// Parametri di regolamento che dipendono dal numero di giocatori e di gare.

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 20;
export const MAX_RACES = 4;

export function racersPerRace(playersCount: number, doubleRacers: boolean): number {
  if (playersCount === 2) return 2;
  if (playersCount === 3 && doubleRacers) return 2;
  return 1;
}

export function handSize(playersCount: number, racesCount: number, doubleRacers: boolean): number {
  return racesCount * racersPerRace(playersCount, doubleRacers);
}

/** Posti a premio in base ai Babbi in gara: più concorrenti, più podio. */
export function placesFor(racersInRace: number): number {
  if (racersInRace <= 5) return 2;
  if (racersInRace <= 8) return 3;
  if (racersInRace <= 12) return 4;
  if (racersInRace <= 16) return 5;
  return 6;
}

const LAST_PLACE_BASE: Record<number, number[]> = {
  1: [2],
  2: [1, 3],
  3: [1, 2, 3],
  4: [1, 2, 2, 3],
};

/**
 * Punti per piazzamento. Con 2 posti e 4 gare riproduce la tabella di riferimento
 * (3/1, 4/2, 4/2, 5/3); ogni posto in più vale 2 punti in più del successivo.
 */
export function placePoints(raceIndex: number, racesCount: number, places: number): number[] {
  const bases = LAST_PLACE_BASE[racesCount] ?? LAST_PLACE_BASE[4];
  const last = bases[Math.min(raceIndex, bases.length - 1)];
  return Array.from({ length: places }, (_, i) => last + 2 * (places - 1 - i));
}

/** Ordine di scelta del draft per un'ondata: serpentina, ripetuta per ogni scelta a testa. */
export function draftWaveOrder(playerIds: string[], firstIndex: number, picksEach: number): string[] {
  const n = playerIds.length;
  const forward = Array.from({ length: n }, (_, i) => playerIds[(firstIndex + i) % n]);
  const backward = forward.slice().reverse();
  const order: string[] = [];
  for (let k = 0; k < picksEach; k++) order.push(...(k % 2 === 0 ? forward : backward));
  return order;
}

export function picksPerWave(playersCount: number): number {
  return playersCount === 2 ? 4 : 2;
}

export const PLAYER_COLORS = [
  '#e53935', // rosso
  '#1e88e5', // blu
  '#fdd835', // giallo
  '#43a047', // verde
  '#8e24aa', // viola
  '#fb8c00', // arancio
  '#00acc1', // ciano
  '#d81b60', // fucsia
  '#6d4c41', // marrone
  '#3949ab', // indaco
  '#7cb342', // lime
  '#f4511e', // corallo
  '#546e7a', // ardesia
  '#c0ca33', // oliva chiaro
  '#5e35b1', // ametista
  '#00897b', // petrolio
  '#ffb300', // ambra
  '#ec407a', // rosa
  '#212121', // nero
  '#eeeeee', // bianco
];

export const DEFAULT_NAMES = [
  'Giulia', 'Marco', 'Sara', 'Luca', 'Anna', 'Paolo', 'Elena', 'Matteo', 'Chiara', 'Davide',
  'Francesca', 'Andrea', 'Marta', 'Simone', 'Laura', 'Pietro', 'Alice', 'Stefano', 'Irene', 'Fabio',
];
