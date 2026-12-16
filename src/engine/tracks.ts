// Piste originali configurabili. Il motore legge solo questi dati, nessun indice è cablato.
import type { Track, TrackCell } from './types';

function cells(finish: number, specials: Record<number, Omit<TrackCell, 'index'>>): TrackCell[] {
  const list: TrackCell[] = [];
  for (let i = 0; i <= finish; i++) {
    list.push({ index: i, ...(specials[i] ?? { kind: 'normal' }) });
  }
  return list;
}

export const TRACKS: Track[] = [
  {
    id: 'domenica',
    name: 'Viale della Domenica',
    description: 'Un rettilineo tranquillo: contano solo dadi e poteri.',
    finishIndex: 30,
    secondCornerIndex: 15,
    cells: cells(30, {}),
  },
  {
    id: 'sagra',
    name: 'Sagra del Caos',
    description: 'Bancarelle, pozzanghere e scorciatoie: caselle speciali ovunque.',
    finishIndex: 30,
    secondCornerIndex: 15,
    cells: cells(30, {
      4: { kind: 'arrow', value: 2 },
      7: { kind: 'star' },
      10: { kind: 'trip' },
      13: { kind: 'arrow', value: -2 },
      17: { kind: 'arrow', value: 3 },
      21: { kind: 'star' },
      24: { kind: 'trip' },
      27: { kind: 'arrow', value: -3 },
    }),
  },
];

const BY_ID = new Map(TRACKS.map((t) => [t.id, t]));

/** Registra una pista aggiuntiva (editor, sandbox, test). */
export function registerTrack(track: Track): void {
  const errors = validateTrack(track);
  if (errors.length) throw new Error(errors.join('; '));
  BY_ID.set(track.id, track);
}

/** Come registerTrack, ma senza validazione: solo per testare i limiti di sicurezza. */
export function registerTrackUnchecked(track: Track): void {
  BY_ID.set(track.id, track);
}

export function getTrack(id: string): Track {
  const t = BY_ID.get(id);
  if (!t) throw new Error(`Pista sconosciuta: ${id}`);
  return t;
}

export function cellAt(track: Track, index: number): TrackCell {
  return track.cells[index] ?? { index, kind: 'normal' };
}

/** Sequenza standard: semplice, speciale, semplice, speciale. */
export function defaultTrackSequence(racesCount: number): string[] {
  return Array.from({ length: racesCount }, (_, i) => (i % 2 === 0 ? 'domenica' : 'sagra'));
}

/** Validazione di base di una pista (usata anche dai test). */
export function validateTrack(track: Track): string[] {
  const errors: string[] = [];
  if (track.finishIndex < 5) errors.push('Pista troppo corta');
  if (track.cells.length !== track.finishIndex + 1) errors.push('Numero di caselle incoerente');
  track.cells.forEach((c, i) => {
    if (c.index !== i) errors.push(`Indice duplicato o fuori ordine: ${c.index}`);
  });
  if (track.cells[0]?.kind !== 'normal') errors.push('La partenza non deve avere effetti');
  if (track.cells[track.finishIndex]?.kind !== 'normal') errors.push('Il traguardo non deve avere effetti');
  for (const c of track.cells) {
    if (c.kind === 'arrow') {
      const to = c.index + (c.value ?? 0);
      if (!c.value) errors.push(`Freccia senza valore alla casella ${c.index}`);
      if (to < 0) errors.push(`Freccia fuori pista alla casella ${c.index}`);
      const dest = track.cells[Math.min(to, track.finishIndex)];
      if (dest?.kind === 'arrow' && dest.index + (dest.value ?? 0) === c.index) {
        errors.push(`Ciclo di frecce fra ${c.index} e ${dest.index}`);
      }
    }
  }
  return errors;
}
