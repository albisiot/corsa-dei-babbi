// Catalogo originale dei Babbi. Ogni abilityId coincide con l'id del Babbo
// ed è gestito in abilities.ts; nessun Babbo è elencato senza handler e test.
import type { BabboDef, CustomBabboDef } from './types';

const S = {
  light: '#f3cfb1',
  pale: '#f7dcc6',
  tan: '#e0aa83',
  olive: '#c99468',
  brown: '#9a6442',
  dark: '#6e4529',
};
const H = {
  black: '#2a2522',
  brown: '#6b4a2b',
  grey: '#a9a9a9',
  white: '#ececec',
  red: '#a3472a',
  blond: '#d8b25c',
};

export const BABBI: BabboDef[] = [
  {
    id: 'navigatore',
    name: 'Babbo Navigatore',
    power: 'Ricalcolo il percorso',
    text: 'Fino a 3 volte per gara, dopo il tiro può ritirare il dado. Tiene il nuovo risultato.',
    category: 'dadi',
    rating: 6,
    look: { skin: S.light, hair: H.brown, shirt: '#2f6fb3', hat: 'cap', hatColor: '#2f6fb3', beard: 'mustache', glasses: 'square' },
  },
  {
    id: 'pantofola',
    name: 'Babbo Pantofola',
    power: 'Passo costante',
    text: 'Il suo dado vale sempre almeno 3 passi: 1 e 2 contano come 3. La faccia del dado non cambia.',
    category: 'velocità',
    rating: 6,
    look: { skin: S.pale, hair: H.grey, shirt: '#8a6fb5', hat: 'none', beard: 'stubble', glasses: 'none', bald: true },
  },
  {
    id: 'barbecue',
    name: 'Babbo Barbecue',
    power: 'Chiosco della grigliata',
    text: 'Ogni volta che un altro Babbo si ferma sulla sua casella (escluso il via), guadagna 1 punto. Massimo 2 punti per gara.',
    category: 'punti',
    rating: 6,
    look: { skin: S.tan, hair: H.black, shirt: '#c0392b', hat: 'chef', beard: 'walrus', glasses: 'none' },
  },
  {
    id: 'telecomando',
    name: 'Babbo Telecomando',
    power: 'Pausa pubblicità',
    text: 'Una volta per gara, prima di muoversi, può far inciampare un altro Babbo in gara: salterà il suo prossimo movimento.',
    category: 'controllo',
    rating: 7,
    look: { skin: S.light, hair: H.brown, shirt: '#5a6b7a', hat: 'none', beard: 'stubble', glasses: 'square' },
  },
  {
    id: 'faidate',
    name: 'Babbo Fai-da-te',
    power: 'Lo giro io',
    text: 'Una volta per gara, dopo il tiro può capovolgere il dado: il risultato diventa la faccia opposta (7 meno il tiro).',
    category: 'dadi',
    rating: 7,
    look: { skin: S.olive, hair: H.brown, shirt: '#d9822b', hat: 'hardhat', hatColor: '#f2c230', beard: 'full', glasses: 'none' },
  },
  {
    id: 'natale',
    name: 'Babbo Natale',
    power: 'Slitta trainata',
    text: 'Se all\'inizio del movimento è ultimo (anche a pari merito), +2 passi.',
    category: 'velocità',
    rating: 7,
    look: { skin: S.pale, hair: H.white, shirt: '#c62828', hat: 'santa', beard: 'full', glasses: 'round' },
  },
  {
    id: 'tassista',
    name: 'Babbo Tassista',
    power: 'Salga, la porto io',
    text: 'Quando un altro Babbo si ferma sulla sua casella (escluso il via e chi arriva già in taxi), partono insieme: avanzano entrambi di 2.',
    category: 'reazioni',
    rating: 6,
    look: { skin: S.brown, hair: H.black, shirt: '#f4c20d', hat: 'cap', hatColor: '#222222', beard: 'mustache', glasses: 'sun' },
  },
  {
    id: 'brontolone',
    name: 'Babbo Brontolone',
    power: 'Ai miei tempi…',
    text: 'Gli altri Babbi che iniziano il movimento principale dalla sua casella (escluso il via) hanno −2 passi.',
    category: 'controllo',
    rating: 5,
    look: { skin: S.light, hair: H.white, shirt: '#6d7f5a', hat: 'none', beard: 'walrus', glasses: 'round' },
  },
  {
    id: 'palestrato',
    name: 'Babbo Palestrato',
    power: 'Giorno di gambe',
    text: 'Invece di tirare può muoversi di 4 passi. Se lo fa due turni di fila, a fine movimento inciampa per i crampi.',
    category: 'velocità',
    rating: 6,
    look: { skin: S.tan, hair: H.black, shirt: '#e0457b', hat: 'band', hatColor: '#ffffff', beard: 'stubble', glasses: 'none' },
  },
  {
    id: 'cuoco',
    name: 'Babbo Cuoco',
    power: 'A tavola!',
    text: 'Una volta per gara, prima di muoversi, richiama sulla sua casella tutti i Babbi fino a 3 caselle davanti a lui (teletrasporto).',
    category: 'controllo',
    rating: 7,
    look: { skin: S.olive, hair: H.black, shirt: '#f5f5f5', hat: 'none', beard: 'goatee', glasses: 'none' },
  },
  {
    id: 'divano',
    name: 'Babbo Divano',
    power: 'Pisolino',
    text: 'Invece di tirare può fare un pisolino e restare fermo: al turno dopo il suo movimento principale vale il doppio +1.',
    category: 'velocità',
    rating: 5,
    look: { skin: S.pale, hair: H.brown, shirt: '#4f7cac', hat: 'beanie', hatColor: '#4f7cac', beard: 'stubble', glasses: 'none' },
  },
  {
    id: 'pescatore',
    name: 'Babbo Pescatore',
    power: 'Abbocca!',
    text: 'Quando il suo dado finale è 1, guadagna 1 punto (e si muove comunque di 1).',
    category: 'punti',
    rating: 5,
    look: { skin: S.brown, hair: H.grey, shirt: '#3d7a5a', hat: 'bucket', hatColor: '#8a9a5b', beard: 'full', glasses: 'none' },
  },
  {
    id: 'golfista',
    name: 'Babbo Golfista',
    power: 'Drive potente',
    text: 'Se il suo dado è 6, tira ancora una volta e aggiunge il risultato ai passi.',
    category: 'dadi',
    rating: 6,
    look: { skin: S.light, hair: H.blond, shirt: '#9ccc65', hat: 'visor', hatColor: '#ffffff', beard: 'none', glasses: 'none' },
  },
  {
    id: 'fotografo',
    name: 'Babbo Fotografo',
    power: 'Foto di gruppo',
    text: 'Quando si ferma su una casella con almeno altri 2 Babbi, guadagna 1 punto. Massimo 2 punti per gara.',
    category: 'punti',
    rating: 5,
    look: { skin: S.tan, hair: H.brown, shirt: '#37474f', hat: 'beret', hatColor: '#263238', beard: 'goatee', glasses: 'round' },
  },
  {
    id: 'automobilista',
    name: 'Babbo Automobilista',
    power: 'Clacson',
    text: 'Chi lo sorpassa arretra di 1 casella alla fine del proprio movimento.',
    category: 'controllo',
    rating: 6,
    look: { skin: S.pale, hair: H.black, shirt: '#1565c0', hat: 'none', beard: 'stubble', glasses: 'sun' },
  },
  {
    id: 'maratoneta',
    name: 'Babbo Maratoneta',
    power: 'Fiato lungo',
    text: 'Dalla seconda curva in poi (metà pista) ha +2 passi al movimento principale.',
    category: 'velocità',
    rating: 6,
    look: { skin: S.dark, hair: H.black, shirt: '#00897b', hat: 'band', hatColor: '#ff7043', beard: 'none', glasses: 'none' },
  },
  {
    id: 'ragioniere',
    name: 'Babbo Ragioniere',
    power: 'Pari o dispari',
    text: 'Prima di tirare può dichiarare pari o dispari: se indovina +2 passi, se sbaglia −1.',
    category: 'dadi',
    rating: 6,
    look: { skin: S.light, hair: H.grey, shirt: '#ffffff', hat: 'none', beard: 'mustache', glasses: 'square', bald: true },
  },
  {
    id: 'burlone',
    name: 'Babbo Burlone',
    power: 'Ride delle disgrazie',
    text: 'Quando un Babbo che gli sta davanti ottiene 1 come dado finale, lui avanza subito di 2. Al massimo una volta per giro.',
    category: 'reazioni',
    rating: 5,
    look: { skin: S.olive, hair: H.red, shirt: '#fbc02d', hat: 'none', beard: 'goatee', glasses: 'none' },
  },
  {
    id: 'briscola',
    name: 'Babbo Briscola',
    power: 'Carta su carta',
    text: "Fino a 2 volte per gara, dopo il tiro può sostituire il suo risultato con l'ultimo dado finale ottenuto da un altro Babbo.",
    category: 'dadi',
    rating: 6,
    look: { skin: S.tan, hair: H.white, shirt: '#7b1fa2', hat: 'top', hatColor: '#212121', beard: 'walrus', glasses: 'none' },
  },
  {
    id: 'ciclista',
    name: 'Babbo Ciclista',
    power: 'In scia',
    text: '+2 passi se inizia il movimento principale su una casella con altri Babbi (escluso il via).',
    category: 'velocità',
    rating: 6,
    look: { skin: S.pale, hair: H.blond, shirt: '#ffeb3b', hat: 'helmet', hatColor: '#e53935', beard: 'none', glasses: 'sun' },
  },
  {
    id: 'valigione',
    name: 'Babbo Valigione',
    power: 'Bagaglio pesante',
    text: 'Nessun altro Babbo e nessuna casella possono farlo arretrare o teletrasportarlo indietro.',
    category: 'velocità',
    rating: 5,
    look: { skin: S.light, hair: H.brown, shirt: '#ff8a65', hat: 'bucket', hatColor: '#f0e0b0', beard: 'none', glasses: 'sun' },
  },
  {
    id: 'zen',
    name: 'Babbo Zen',
    power: 'Respira',
    text: 'Non inciampa mai: ogni volta che dovrebbe inciampare guadagna invece 1 punto.',
    category: 'punti',
    rating: 5,
    look: { skin: S.brown, hair: H.grey, shirt: '#ffb74d', hat: 'none', beard: 'goatee', glasses: 'none', bald: true },
  },
  {
    id: 'capostazione',
    name: 'Babbo Capostazione',
    power: 'Fischio di partenza',
    text: 'Una volta per gara, dopo il suo movimento, può giocare subito un turno extra.',
    category: 'turno',
    rating: 7,
    look: { skin: S.pale, hair: H.grey, shirt: '#283593', hat: 'conductor', hatColor: '#1a237e', beard: 'walrus', glasses: 'none' },
  },
  {
    id: 'copione',
    name: 'Babbo Copione',
    power: 'Faccio come te',
    text: "All'inizio di ogni suo turno copia il potere del Babbo in testa (escluso sé stesso). Lo tiene finché non ne copia un altro.",
    category: 'copia',
    rating: 6,
    look: { skin: S.tan, hair: H.brown, shirt: '#90a4ae', hat: 'none', beard: 'stubble', glasses: 'round' },
  },
  {
    id: 'smartphone',
    name: 'Babbo Smartphone',
    power: 'Aggiornamento in corso',
    text: 'Parte dalla casella 5, ma salta il primo movimento perché il telefono si sta aggiornando.',
    category: 'turno',
    rating: 5,
    look: { skin: S.light, hair: H.black, shirt: '#26c6da', hat: 'headphones', hatColor: '#212121', beard: 'none', glasses: 'none' },
  },
  {
    id: 'tifoso',
    name: 'Babbo Tifoso',
    power: 'Coro da stadio',
    text: 'Quando un altro Babbo lo sorpassa, si esalta e avanza di 1. Al massimo una volta per giro.',
    category: 'reazioni',
    rating: 5,
    look: { skin: S.olive, hair: H.black, shirt: '#43a047', hat: 'beanie', hatColor: '#e53935', beard: 'full', glasses: 'none' },
  },
  {
    id: 'cane',
    name: 'Babbo col Cane',
    power: 'Il cane tira',
    text: "All'inizio di ogni suo turno, se c'è qualcuno davanti, il cane lo trascina avanti di 1, anche se è inciampato.",
    category: 'velocità',
    rating: 6,
    look: { skin: S.dark, hair: H.grey, shirt: '#8d6e63', hat: 'hood', hatColor: '#5d4037', beard: 'full', glasses: 'none' },
  },
  {
    id: 'karaoke',
    name: 'Babbo Karaoke',
    power: 'Stonato',
    text: 'Quando un altro Babbo si ferma sulla sua casella (escluso il via), scappa indietro di 1.',
    category: 'controllo',
    rating: 5,
    look: { skin: S.pale, hair: H.black, shirt: '#ec407a', hat: 'none', beard: 'none', glasses: 'sun' },
  },
];

const BY_ID = new Map(BABBI.map((b) => [b.id, b]));

/**
 * Babbi personalizzati della partita in corso. Il motore li riceve dallo stato
 * (config.customBabbi) a ogni comando, tramite syncGameBabbi in custom.ts.
 */
const GAME_CUSTOM = new Map<string, CustomBabboDef>();

export function setGameBabbi(defs: readonly CustomBabboDef[]): void {
  GAME_CUSTOM.clear();
  for (const d of defs) if (!BY_ID.has(d.id)) GAME_CUSTOM.set(d.id, d);
}

export function customDefOf(id: string): CustomBabboDef | null {
  return GAME_CUSTOM.get(id) ?? null;
}

export function isBuiltInBabbo(id: string): boolean {
  return BY_ID.has(id);
}

export function getBabbo(id: string): BabboDef {
  const b = BY_ID.get(id) ?? GAME_CUSTOM.get(id);
  if (!b) throw new Error(`Babbo sconosciuto: ${id}`);
  return b;
}

export function hasBabbo(id: string): boolean {
  return BY_ID.has(id) || GAME_CUSTOM.has(id);
}
