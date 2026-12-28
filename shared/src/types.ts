export type RacerId =
  | 'alchemist'
  | 'baba_yaga'
  | 'banana'
  | 'blimp'
  | 'centaur'
  | 'cheerleader'
  | 'coach'
  | 'copycat'
  | 'dicemonger'
  | 'duelist'
  | 'egg'
  | 'flip_flop'
  | 'genius'
  | 'gunk'
  | 'hare'
  | 'heckler'
  | 'huge_baby'
  | 'hypnotist'
  | 'inchworm'
  | 'lackey'
  | 'leaptoad'
  | 'legs'
  | 'lovable_loser'
  | 'magician'
  | 'mastermind'
  | 'mouth'
  | 'party_animal'
  | 'rocket_scientist'
  | 'romantic'
  | 'scoocher'
  | 'sisyphus'
  | 'skipper'
  | 'stickler'
  | 'suckerfish'
  | 'third_wheel'
  | 'twin'
  // 34 New Alolan Pokémon Racers (70 total)
  | 'rowlet'
  | 'litten'
  | 'popplio'
  | 'toucannon'
  | 'gumshoos'
  | 'vikavolt'
  | 'oricorio_baile'
  | 'oricorio_pau'
  | 'oricorio_pom'
  | 'oricorio_sensu'
  | 'lycanroc'
  | 'araquanid'
  | 'salazzle'
  | 'golisopod'
  | 'palossand'
  | 'minior'
  | 'komala'
  | 'turtonator'
  | 'togedemaru'
  | 'bruxish'
  | 'drampa'
  | 'dhelmise'
  | 'tapu_lele'
  | 'tapu_bulu'
  | 'tapu_fini'
  | 'solgaleo'
  | 'nihilego'
  | 'buzzwole'
  | 'pheromosa'
  | 'xurkitree'
  | 'celesteela'
  | 'kartana'
  | 'blacephalon'
  | 'marshadow';

export type TrackSide = 'melemele' | 'akala' | 'ula_ula' | 'poni';

export type TrackSchedulePreset =
  | 'alola_tour'
  | 'melemele_only'
  | 'akala_only'
  | 'ula_ula_only'
  | 'poni_only'
  | 'chaos_islands';

export type SpaceEffectType =
  | 'normal'
  | 'start'
  | 'finish'
  | 'arrow'
  | 'faint'
  | 'z_crystal'
  | 'mountain'
  | 'branch';

export interface TrackBranchOption {
  id: string;
  label: string;
  detail: string;
  nextSpace: number;
}

export interface TrackSpace {
  index: number;
  type: SpaceEffectType;
  color: 'pink' | 'yellow' | 'green' | 'blue' | 'red' | 'start' | 'finish';
  /** Normalized board coordinates in [-1, 1] x [-1, 1] for 3D board rendering & standee placement */
  x: number;
  z: number;
  /** Monotonic progress score (0..30) toward finish across branches */
  progress: number;
  /** Optional explicit next space when merging from a branch */
  nextIndex?: number;
  /** Optional explicit previous space when moving backward */
  prevIndex?: number;
  milestone?: number;
  arrowDelta?: number; // positive = forward, negative = backward
  mountainMinRoll?: number; // e.g. 6 for "6+ TO PASS"
  branchOptions?: TrackBranchOption[];
  label?: string;
}

export interface TrackDefinition {
  id: TrackSide;
  name: string;
  islandName: string;
  subtitle: string;
  badge: string;
  themeColor: string;
  length: number; // finish index (30)
  corner1Index: number;
  corner2Index: number;
  spaces: TrackSpace[];
}

export interface RacerDefinition {
  id: RacerId;
  name: string;
  dexNumber: number; // Official PokéAPI artwork ID
  pokemonTypes: string[];
  powerTitle: string;
  powerText: string;
  bio: string;
  rulesNote?: string;
  accent: string; // hex color matching card pop-art theme
  badge: string; // short icon/emoji motif
  tierScore: number; // heuristic draft strength for bots (1-10)
  tags: Array<'movement' | 'chaos' | 'points' | 'warp' | 'dice' | 'elimination' | 'copy'>;
}

export type GamePhase =
  | 'LOBBY'
  | 'DRAFTING'
  | 'RACE_PICK'
  | 'PRE_RACE'
  | 'RACING'
  | 'RACE_SUMMARY'
  | 'GAME_OVER';

export interface GameSettings {
  trackSchedule: TrackSchedulePreset;
  doubleRacerThreePlayer: boolean;
  turnTimerSeconds: number;
  manualPieceMove?: boolean;
}

export interface PlayerState {
  id: string;
  name: string;
  avatarId: string;
  color: string;
  isBot: boolean;
  connected: boolean;
  points: number;
  goldChips: number[];
  silverChips: number[];
  bronzeChips: number; // Z-Crystal bonus points
  hand: RacerId[];
  usedRacers: RacerId[];
  pickedForRace: RacerId[];
}

export interface ActiveRacer {
  instanceId: string;
  ownerId: string;
  racerId: RacerId;
  effectivePowerId: RacerId;
  copiedRacerId?: RacerId;
  position: number; // 0 = Start, 30 = Finish
  tripped: boolean; // Fainted state (skip next main move to recover)
  finishedPlace: 1 | 2 | null;
  eliminated: boolean;
  eliminatedOrder?: number;
  mastermindPrediction?: string;
  turnStartPos: number;
  movedThisTurn: boolean;
  firstTurnTaken: boolean;
}

export type PendingChoiceType =
  | 'EGG_PICK'
  | 'TWIN_PICK'
  | 'CHOOSE_ACTIVE_RACER'
  | 'MASTERMIND_PREDICT'
  | 'GENIUS_PREDICT'
  | 'BEFORE_MAIN_MOVE'
  | 'ROLL_DECISION'
  | 'CHOOSE_BRANCH'
  | 'DUEL_OFFER'
  | 'SUCKERFISH_OFFER'
  | 'COPYCAT_TIE_PICK'
  | 'MANUAL_MOVE';

export interface PendingChoice {
  id: string;
  type: PendingChoiceType;
  playerId: string;
  racerInstanceId: string;
  prompt: string;
  options?: Array<{
    id: string;
    label: string;
    detail?: string;
    racerId?: RacerId;
    spaceIndex?: number;
    targetInstanceId?: string;
    dieValue?: number;
  }>;
  currentRoll?: number;
  rerollsRemaining?: number;
  dicemongerRerollUsed?: boolean;
  canAlchemist?: boolean;
  canRocketScientist?: boolean;
  canFlipFlop?: boolean;
  canLegs?: boolean;
  canCheerleader?: boolean;
  canHypnotist?: boolean;
  canThirdWheel?: boolean;
  thirdWheelSpaces?: number[];
  duelOpponentIds?: string[];
  suckerfishTargetSpace?: number;
  suckerfishMoverId?: string;
  // Branch choice resumption context
  branchRemainingSteps?: number;
  branchMoveSource?: 'main' | 'power' | 'track';
  branchIsMainMove?: boolean;
  branchStartPos?: number;
  branchRollValue?: number;
  // Tactile manual 3D piece placement context
  manualMoveFromSpace?: number;
  manualMoveTargetSpace?: number;
  manualMoveSteps?: number;
  manualMoveDieRoll?: number | null;
  manualMoveRocketTrip?: boolean;
}

export interface RaceResult {
  raceNumber: number; // 1..4
  track: TrackSide;
  firstPlace: { playerId: string; racerId: RacerId; points: number } | null;
  secondPlace: { playerId: string; racerId: RacerId; points: number } | null;
  eliminatedRacers: Array<{ playerId: string; racerId: RacerId }>;
  mastermindHit?: { playerId: string; predictedRacerId: RacerId };
  reason: string;
}

export interface GameLogEntry {
  id: string;
  timestamp: number;
  raceNumber: number;
  kind: 'system' | 'roll' | 'move' | 'power' | 'track' | 'finish' | 'draft';
  text: string;
  racerId?: RacerId;
  playerId?: string;
}

export interface DraftState {
  round: number;
  totalRounds: number;
  pool: RacerId[];
  pickOrder: string[];
  pickIndex: number;
  firstDrafterIndex: number;
  rollOffRolls: Record<string, number>;
}

export interface GameState {
  roomCode: string;
  hostId: string;
  phase: GamePhase;
  settings: GameSettings;
  players: PlayerState[];
  deck: RacerId[];
  raceNumber: number; // 1..4
  trackOrder: TrackSide[];
  currentTrack: TrackSide;
  goldStack: number[]; // [3, 4, 4, 5]
  silverStack: number[]; // [1, 2, 2, 3]
  previousRaceWinners: RacerId[];
  draft: DraftState | null;
  activeRacers: ActiveRacer[];
  turnOrder: string[];
  currentTurnPlayerIndex: number;
  currentTurnRacerInstanceId: string | null;
  racersActedThisTurn: string[];
  isFirstRoundOfRace: boolean;
  extraTurnsQueue: string[];
  nextTurnOverridePlayerId: string | null;
  pendingChoice: PendingChoice | null;
  lastDieRoll: { playerId: string; racerInstanceId: string; value: number; predicted?: number } | null;
  preRaceQueue: string[];
  raceHistory: RaceResult[];
  eliminationCounter: number;
  loopGuardCounter: number;
  log: GameLogEntry[];
  turnDeadlineAt: number | null;
}

export interface PublicPlayerState extends Omit<PlayerState, 'pickedForRace'> {
  pickedForRace: RacerId[];
  hasPickedForRace: boolean;
}

export interface PublicGameState extends Omit<GameState, 'players' | 'deck'> {
  players: PublicPlayerState[];
  deckCount: number;
  viewerId: string | null;
}

export type GameAction =
  | { type: 'DRAFT_PICK'; racerId: RacerId }
  | { type: 'RACE_PICK_SUBMIT'; racerIds: RacerId[] }
  | {
      type: 'RESOLVE_CHOICE';
      choiceId: string;
      optionId: string;
      targetId?: string;
      dieValue?: number;
      spaceIndex?: number;
    }
  | { type: 'ROLL_DIE' }
  | { type: 'NEXT_RACE' }
  | { type: 'PLAY_AGAIN' };

export interface ChatMessage {
  id: string;
  playerId: string;
  playerName: string;
  color: string;
  text: string;
  timestamp: number;
}
