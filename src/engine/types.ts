// Tipi di dominio di Corsa dei Babbi. Il motore non importa React, DOM, storage o timer.

export type Phase = 'draft' | 'selection' | 'racing' | 'raceResults' | 'gameResults';
export type Controller = 'human' | 'bot';
export type RacerStatus = 'active' | 'finished';
export type Distribution = 'draft' | 'random';

export interface PlayerConfig {
  name: string;
  color: string;
  controller: Controller;
}

export interface GameConfig {
  players: PlayerConfig[];
  /** Numero di gare: da 1 a 4. */
  racesCount: number;
  distribution: Distribution;
  /** Due Babbi per giocatore in ogni gara (obbligatorio con 2 giocatori, facoltativo con 3). */
  doubleRacers: boolean;
  /** Una pista per gara. */
  trackIds: string[];
  seed: number;
  /** Babbi ammessi nel mazzo (di default tutti). */
  pool?: string[];
}

export interface Card {
  id: string;
  babboId: string;
}

export interface Player {
  id: string;
  seat: number; // 1..20
  name: string;
  color: string;
  controller: Controller;
  hand: Card[];
  used: Card[];
}

export interface DraftState {
  wave: number;
  totalWaves: number;
  market: Card[];
  /** Sequenza di playerId che scelgono in questa ondata. */
  order: string[];
  pickIndex: number;
  /** Mazzo residuo da cui escono i mercati successivi. */
  deck: Card[];
  firstPlayerIndex: number;
}

export interface SelectionState {
  /** playerId -> carte scelte, nell'ordine in cui giocheranno. */
  locked: Record<string, string[]>;
}

export interface RacerMemory {
  /** Poteri "una volta per gara" già usati, per abilityId. */
  once: Record<string, boolean>;
  /** Utilizzi per gara dei poteri con un limite, per abilityId. */
  uses: Record<string, number>;
  /** Ultimo giro in cui un potere "una volta per giro" è scattato. */
  lastRound: Record<string, number>;
  legsLastTurn: boolean;
  rested: boolean;
}

export interface RaceRacer {
  id: string;
  cardId: string;
  babboId: string;
  ownerId: string;
  pos: number;
  status: RacerStatus;
  tripped: boolean;
  /** Potere copiato (solo Babbo Copione). */
  copied: string | null;
  place: number | null;
  mem: RacerMemory;
}

export type DecisionKind = 'pre' | 'action' | 'reroll' | 'post' | 'extra';

export interface DecisionOption {
  id: string;
  label: string;
  detail?: string;
  /** Racer bersaglio, se l'opzione ne indica uno. */
  targetId?: string;
}

export interface Decision {
  id: number;
  kind: DecisionKind;
  racerId: string;
  playerId: string;
  title: string;
  options: DecisionOption[];
}

export type TurnStage = 'start' | 'pre' | 'action' | 'reroll' | 'post' | 'commit' | 'move' | 'end';

export interface TurnState {
  racerId: string;
  stage: TurnStage;
  number: number;
  face: number | null;
  extraRoll: number | null;
  rerollsLeft: number;
  substitute: 'legs' | null;
  parity: 'pari' | 'dispari' | null;
  usedLegs: boolean;
  isExtra: boolean;
  postDone: boolean;
}

export interface RaceState {
  index: number;
  trackId: string;
  places: number;
  racers: RaceRacer[];
  /** Ordine di attivazione (id dei racer). */
  order: string[];
  pointer: number;
  round: number;
  podium: string[];
  turn: TurnState | null;
  extraNext: string | null;
  lastFace: { racerId: string; face: number } | null;
  /** Ultimo movimento principale, per l'interfaccia. */
  lastRoll: { racerId: string; face: number | null; extra: number | null; distance: number; note: string } | null;
  turnsPlayed: number;
  ended: boolean;
  endReason: string | null;
  startPlayerId: string;
}

export type LogKind =
  | 'info'
  | 'turn'
  | 'roll'
  | 'move'
  | 'ability'
  | 'cell'
  | 'trip'
  | 'points'
  | 'finish'
  | 'race'
  | 'warning';

export interface LogEntry {
  id: number;
  race: number;
  turn: number;
  kind: LogKind;
  text: string;
  racerId?: string;
  abilityId?: string;
}

export interface PointEntry {
  id: number;
  playerId: string;
  race: number;
  delta: number;
  reason: string;
  racerId?: string;
  kind: 'place' | 'bonus';
}

export interface RaceSummary {
  index: number;
  trackId: string;
  podium: { racerId: string; babboId: string; playerId: string; place: number; points: number }[];
  bonus: Record<string, number>;
  endReason: string;
  racers: { racerId: string; babboId: string; playerId: string; pos: number; place: number | null }[];
}

export interface GameState {
  schemaVersion: 1;
  rulesetVersion: string;
  config: GameConfig;
  phase: Phase;
  players: Player[];
  rng: number;
  draft: DraftState | null;
  selection: SelectionState | null;
  race: RaceState | null;
  raceIndex: number;
  decision: Decision | null;
  nextDecisionId: number;
  ledger: PointEntry[];
  log: LogEntry[];
  nextLogId: number;
  nextId: number;
  history: RaceSummary[];
  /** Giocatore che inizierà la prossima gara (calcolato a fine gara). */
  nextStartPlayerId: string | null;
  /** Solo test/sandbox: dadi imposti, consumati prima del PRNG. */
  forcedDice?: number[];
}

export type Command =
  | { type: 'DRAFT_PICK'; playerId: string; cardId: string }
  | { type: 'LOCK_SELECTION'; playerId: string; cardIds: string[] }
  | { type: 'ANSWER'; playerId: string; decisionId: number; optionId: string }
  | { type: 'CONTINUE' };

export interface CommandResult {
  state: GameState;
  ok: boolean;
  error?: string;
}

// ---- Contenuti ----

export type Category =
  | 'velocità'
  | 'dadi'
  | 'controllo'
  | 'reazioni'
  | 'punti'
  | 'turno'
  | 'copia';

export interface BabboLook {
  skin: string;
  hair: string;
  shirt: string;
  hat:
    | 'none'
    | 'cap'
    | 'santa'
    | 'chef'
    | 'helmet'
    | 'hardhat'
    | 'beanie'
    | 'conductor'
    | 'headphones'
    | 'visor'
    | 'band'
    | 'hood'
    | 'bucket'
    | 'beret'
    | 'top';
  hatColor?: string;
  beard: 'none' | 'full' | 'mustache' | 'goatee' | 'stubble' | 'walrus';
  glasses: 'none' | 'round' | 'sun' | 'square';
  bald?: boolean;
}

export interface BabboDef {
  id: string;
  name: string;
  power: string;
  text: string;
  category: Category;
  /** Valutazione indicativa per i bot (1-10). */
  rating: number;
  look: BabboLook;
}

export type CellKind = 'normal' | 'arrow' | 'trip' | 'star';

export interface TrackCell {
  index: number;
  kind: CellKind;
  value?: number;
}

export interface Track {
  id: string;
  name: string;
  description: string;
  finishIndex: number;
  secondCornerIndex: number;
  cells: TrackCell[];
}
