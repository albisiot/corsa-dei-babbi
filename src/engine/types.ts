// Tipi di dominio di Corsa dei Babbi. Il motore non importa React, DOM, storage o timer.

export type Phase = 'draft' | 'selection' | 'racing' | 'raceResults' | 'gameResults';
export type Controller = 'human' | 'bot';
/** 'out': eliminato dalla gara (poteri personalizzati). */
export type RacerStatus = 'active' | 'finished' | 'out';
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
  /** Babbi ammessi nel mazzo (di default tutti quelli del gioco). */
  pool?: string[];
  /** Babbi creati nell'editor e usati in questa partita (copia fissata alla creazione). */
  customBabbi?: CustomBabboDef[];
  /** Gara di prova costruita a mano: non si salva come partita normale. */
  sandbox?: boolean;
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
  /** Motorini guidati (Babbo Motorino, o chi glieli ha portati via). */
  scooters?: number;
  /** Compagno scelto al via (poteri personalizzati). */
  bond?: string;
  /** Regole già scattate, per le condizioni «se la regola N è già scattata». */
  fired?: Record<string, true>;
}

export interface RaceRacer {
  id: string;
  cardId: string;
  babboId: string;
  ownerId: string;
  pos: number;
  status: RacerStatus;
  tripped: boolean;
  /** Potere copiato (Babbo Copione, o un Babbo personalizzato con l'effetto «copia»). */
  copied: string | null;
  /** Altri poteri accumulati (poteri personalizzati). */
  copiedMore?: string[];
  /** Il suo potere è annullato da un altro Babbo. */
  muted?: boolean;
  place: number | null;
  mem: RacerMemory;
}

export type DecisionKind = 'pre' | 'action' | 'reroll' | 'post' | 'extra' | 'custom' | 'start' | 'offer';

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
  /** Regola del potere personalizzato a cui si riferisce la scelta (solo kind 'custom'). */
  ruleIndex?: number;
  /** Ritiro proposto o imposto da un altro Babbo (solo kind 'offer'). */
  offer?: { racerId: string; rule: number };
}

export type TurnStage = 'start' | 'pre' | 'action' | 'substitute' | 'reroll' | 'post' | 'commit' | 'move' | 'end';

export interface TurnState {
  racerId: string;
  stage: TurnStage;
  number: number;
  face: number | null;
  extraRoll: number | null;
  /** Il dado del movimento vale il doppio (scelta sul dado di un potere personalizzato). */
  dieDoubled?: boolean;
  rerollsLeft: number;
  /** Movimento scelto al posto del dado: 4 passi (Palestrato) o 5 (Fungaiolo). */
  substitute: 'legs' | 'fungo' | 'custom' | null;
  /** Passi del movimento senza dado scelto con un potere personalizzato. */
  subSteps?: number;
  /** Pattinatore: si muove da inciampato. */
  sliding?: boolean;
  /** Fenomeno: ultimo dado aggiunto. */
  lastPush?: number;
  /** Fenomeno: ha esagerato e perde il movimento. */
  bust?: boolean;
  parity: 'pari' | 'dispari' | null;
  usedLegs: boolean;
  isExtra: boolean;
  postDone: boolean;
  /** Poteri personalizzati: prossima regola da valutare nella fase corrente. */
  cIdx?: number;
  /** Poteri personalizzati: regole già usate (o rifiutate) in questo turno. */
  cUsed?: number[];
  /** Poteri personalizzati: regola scelta al posto del tiro. */
  subRule?: number;
  /** Casella d'inizio turno. */
  from?: number;
  /** Prossimo potere del gioco da proporre prima di muoversi, per chi ne ha più d'uno. */
  preAb?: number;
  /** Poteri personalizzati: si muove anche se era inciampato. */
  slid?: boolean;
  /** Poteri personalizzati: ritiri già proposti in questo turno. */
  offers?: string[];
  /** Poteri personalizzati: valori fra cui scegliere il dado. */
  picks?: number[];
  /** Poteri personalizzati: numero scelto in segreto. */
  bluff?: number;
  /** Poteri personalizzati: pronostici sul dado di questo turno. */
  guesses?: { rule: number; value: string }[];
  /** Fine turno: effetti fissi (crampi) già applicati. */
  endBase?: boolean;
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
  /** Babbo da cui riparte l'ordine dei turni (poteri personalizzati). */
  turnTo?: string;
  /** Ultima voce di cronaca già esaminata per «quando scatta il potere di un altro». */
  powerSeen?: number;
  lastFace: { racerId: string; face: number } | null;
  /** Ultimo movimento principale, per l'interfaccia. */
  lastRoll: { racerId: string; face: number | null; extra: number | null; distance: number; note: string } | null;
  turnsPlayed: number;
  ended: boolean;
  endReason: string | null;
  startPlayerId: string;
  /** Poteri personalizzati: scelte da fare prima del primo turno (indice della regola). */
  startChoices?: { racerId: string; rule: number }[];
  /** Poteri personalizzati: pronostici sul vincitore ancora aperti. */
  predictions?: { racerId: string; targetId: string; rule: number }[];
  /** Reazioni personalizzate già scattate nella catena di effetti in corso (anti-ciclo). */
  chain?: Record<string, true>;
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
  /** Babbi che corrono anche nelle gare successive, in più (poteri personalizzati). */
  reruns?: { playerId: string; cardId: string; babboId: string }[];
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

// ---- Poteri personalizzati (editor) ----

/** Quando scatta la regola. */
export type CustomTrigger =
  | 'raceStart'
  | 'turnStart'
  | 'beforeMove'
  | 'insteadOfRoll'
  | 'afterRoll'
  | 'ownMove'
  | 'othersMove'
  | 'ownFace'
  | 'otherFace'
  | 'stops'
  | 'otherStopsHere'
  | 'passes'
  | 'passed'
  | 'otherFinishes'
  | 'turnEnd'
  | 'wouldTrip'
  | 'wouldGoBack'
  /** Il dado del movimento sta per essere tirato (quanti dadi si tirano). */
  | 'rolling'
  /** Un altro Babbo ha appena tirato il dado del movimento. */
  | 'otherRolled'
  /** Un altro Babbo si ferma su una casella qualsiasi. */
  | 'otherStops'
  /** Un altro Babbo supererebbe il traguardo invece di arrivarci esatto. */
  | 'otherOvershoots'
  | 'raceEnd'
  | 'otherTurnEnd'
  | 'otherWouldFinish'
  | 'otherLeaves'
  | 'otherPower'
  /** Il movimento del turno supera almeno un Babbo (una volta per movimento). */
  | 'mainPasses'
  | 'trippedTurn'
  /** Sempre valide: su ogni altro Babbo, oppure su di sé. */
  | 'aura'
  | 'always';

/** Condizione, valutata dal punto di vista del Babbo che ha il potere. */
export type CustomCondition =
  | 'always'
  | 'isLast'
  | 'isLeader'
  | 'someoneAhead'
  | 'firstHalf'
  | 'secondHalf'
  | 'sharesCell'
  | 'alone'
  | 'groupAtLeast'
  | 'faceIs'
  | 'faceAtMost'
  | 'faceAtLeast'
  | 'otherAhead'
  | 'otherBehind'
  | 'otherSameCell'
  | 'cellSpecial'
  | 'cellPlain'
  | 'cellStar'
  | 'cellTrip'
  | 'cellForward'
  | 'cellBack'
  | 'notLast'
  | 'notLeader'
  | 'lastAlone'
  | 'leadAlone'
  | 'leadBy'
  | 'othersFarAhead'
  | 'someoneWithin'
  | 'nobodyWithin'
  | 'someoneExactly'
  | 'groupExactly'
  | 'notPastHalf'
  | 'pointsAtLeast'
  | 'pointsAtMost'
  | 'otherWithin'
  | 'otherPointsAtLeast'
  | 'otherCellExactly'
  | 'onPodium'
  | 'offPodium'
  | 'placeIs'
  | 'otherMovedAtMost'
  | 'noWinnerYet'
  | 'ruleFired'
  | 'wasTripped'
  | 'bondWithin'
  | 'otherIsNext'
  | 'otherWon'
  | 'turnFaceIs';

/** Chi subisce l'effetto. */
export type CustomTarget =
  | 'self'
  | 'trigger'
  | 'chosen'
  | 'allOthers'
  | 'sameCell'
  | 'aheadWithin'
  | 'behindWithin'
  | 'leader'
  | 'last'
  | 'nearestAhead'
  | 'nearestBehind'
  | 'allLast'
  | 'allLeaders'
  /** Uno a scelta fra quelli sulla sua casella. */
  | 'chosenHere'
  /** Solo per la copia: Babbi pescati fuori gara o vincitore della gara precedente. */
  | 'drawnOne'
  | 'drawnThree'
  | 'lastWinner'
  | 'chosenNear'
  | 'pairCell'
  | 'bonded'
  | 'aheadRoll'
  /** Solo per il secondo effetto: gli stessi Babbi del primo. */
  | 'same';

/** "Per ogni…": moltiplica la quantità di una regola. */
export type CustomScale = 'othersOnCell' | 'othersAhead' | 'othersBehind' | 'ownPoints';

/** Che cosa succede. */
export type CustomEffect =
  | 'move'
  | 'trip'
  | 'points'
  | 'warpToMe'
  | 'warpToTarget'
  | 'warpToStart'
  | 'swap'
  | 'extraTurn'
  | 'losePoints'
  | 'steal'
  | 'steps'
  | 'minDie'
  | 'extraDie'
  | 'double'
  | 'cancelMove'
  | 'doubleDie'
  | 'reroll'
  | 'flip'
  | 'setFace'
  | 'triple'
  | 'maxDie'
  | 'reverse'
  | 'rollBest'
  | 'rollWorst'
  | 'rollSum'
  | 'forceReroll'
  | 'walk'
  | 'endRace'
  | 'none'
  | 'eliminate'
  | 'copy'
  /** Sfida ai dadi: il premio è in `stake`. */
  | 'duel'
  /** Pronostici: contano solo con il secondo effetto («se indovina» / «se sbaglia»). */
  | 'guessFace'
  | 'guessParity'
  | 'predictWinner'
  /** Solo come secondo effetto di un pronostico sul vincitore. */
  | 'takePlace'
  | 'offerReroll'
  | 'match'
  | 'moveFace'
  | 'bluff'
  | 'leap'
  | 'moveCloser'
  | 'nextTurn'
  | 'mark'
  | 'copyMore'
  | 'silence'
  | 'slide'
  | 'rerun'
  | 'push'
  | 'bond'
  | 'warpBehind'
  | 'rollPair'
  | 'swapOwner'
  | 'mount'
  | 'follow';

/**
 * Secondo effetto: "e poi" (dopo il primo), "altrimenti" (se il primo non è possibile);
 * per duelli e pronostici "se vince / indovina" e "se perde / sbaglia".
 */
export type CustomLink = 'and' | 'else' | 'win' | 'lose';

/** Posta di un duello. */
export type CustomStake = 'winnerMoves' | 'loserBack' | 'loserTrips' | 'winnerPoints' | 'winnerSteals' | 'loserOut' | 'nothing';

export interface CustomRule {
  when: CustomTrigger;
  cond: CustomCondition;
  condValue?: number;
  /** Seconda condizione, che deve valere insieme alla prima. */
  cond2?: CustomCondition;
  cond2Value?: number;
  who: CustomTarget;
  /** Caselle per "davanti/dietro entro N". */
  range?: number;
  effect: CustomEffect;
  amount?: number;
  /** Solo per i duelli: che cosa si gioca. */
  stake?: CustomStake;
  /** La quantità vale "per ogni…" (se il conto è zero la regola non scatta). */
  per?: CustomScale;
  /** Scelte sul dado: chi la usa poi inciampa. */
  selfTrip?: boolean;
  /** Secondo effetto collegato al primo. */
  link?: CustomLink;
  effect2?: CustomEffect;
  who2?: CustomTarget;
  range2?: number;
  amount2?: number;
  /** Nel proprio turno: il giocatore può scegliere se usarla. */
  optional?: boolean;
  limit: 'always' | 'perRound' | 'perRace';
  limitCount?: number;
}

export interface CustomBabboDef extends BabboDef {
  custom: true;
  /** Da 1 a MAX_RULES regole, valutate nell'ordine. */
  rules: CustomRule[];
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
