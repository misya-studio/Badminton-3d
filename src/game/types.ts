export type CharacterId =
  | 'lindan'
  | 'leechongwei'
  | 'taufik'
  | 'momota'
  | 'ahsan'
  | 'hendra'
  | 'kevin'
  | 'marcus'
  | 'axelsen'
  | 'ginting'
  | 'jonatan'
  | 'fuhaifeng'
  | 'leeyongdae'
  | 'marin'
  | 'taitzuying';

export type HairStyle =
  | 'spiky'
  | 'ponytail'
  | 'headband'
  | 'swept'
  | 'bob'
  | 'volume';

export interface CharacterStats {
  power: number;
  speed: number;
  backhand: number;
  control: number;
  stamina: number;
  jump: number;
}

export interface CharacterDef {
  id: CharacterId;
  name: string;
  shortName: string;
  country: string;
  countryCode: string;
  role: string;
  hand: 'R' | 'L';
  jerseyNumber: string;
  jerseyColor: string;
  jerseySecondary: string;
  shortsColor: string;
  shoeColor: string;
  accentColor: string;
  skinColor: string;
  hairColor: string;
  hairStyle: HairStyle;
  heightScale: number;
  stats: CharacterStats;
  specialName: string;
  specialTag: string;
  specialDesc: string;
  specialColor: string;
}

export type GameMode = 'quick' | 'tournament' | 'practice';
export type MatchFormat = 'singles' | 'doubles';
export type MovementMode = 'manual' | 'auto';
export type Difficulty = 'easy' | 'medium' | 'hard';
export type ShotType =
  | 'smash'
  | 'clear'
  | 'drop'
  | 'net'
  | 'lift'
  | 'drive'
  | 'special'
  | 'serve';
export type CameraPreset = 'broadcast' | 'behind' | 'dynamic';
export type GamePhase =
  | 'menu'
  | 'select'
  | 'playing'
  | 'paused'
  | 'pointEnd'
  | 'matchEnd';

export interface TournamentMatch {
  round: number; // 0 = Quarterfinal, 1 = Semifinal, 2 = Final
  roundName: string;
  opponentId: CharacterId;
  completed: boolean;
  won?: boolean;
  scoreText?: string;
}

export interface MatchStats {
  playerScore: number;
  aiScore: number;
  playerSets: number;
  aiSets: number;
  fastestSmashKmh: number;
  playerSmashes: number;
  playerSpecials: number;
  longestRally: number;
  perfectHits: number;
  backhandHits: number;
  playerWon: boolean;
}

export interface SavedProgress {
  bestSmashKmh: number;
  totalWins: number;
  totalMatches: number;
  tournamentTitles: number;
  muted: boolean;
  selectedPlayerId: CharacterId;
  preferredHand: 'R' | 'L';
  preferredCamera: CameraPreset;
  preferredPoints: 11 | 21;
}

export interface CalloutEvent {
  id: number;
  label: string;
  sublabel?: string;
  tone: 'amber' | 'emerald' | 'crimson' | 'cyan' | 'white';
}

export interface HudSnapshot {
  phase: GamePhase;
  mode: GameMode;
  matchFormat: MatchFormat;
  movementMode: MovementMode;
  difficulty: Difficulty;
  targetPoints: 11 | 21;
  cameraPreset: CameraPreset;
  muted: boolean;
  playerId: CharacterId;
  partnerId: CharacterId;
  playerHand: 'R' | 'L';
  aiId: CharacterId;
  aiPartnerId: CharacterId;
  playerScore: number;
  aiScore: number;
  playerSets: number;
  aiSets: number;
  server: 'player' | 'ai';
  rallyState: 'serving' | 'rally' | 'dead';
  rallyCount: number;
  playerStamina: number;
  partnerStamina: number;
  partnerEnergy: number;
  aiStamina: number;
  aiPartnerStamina: number;
  playerEnergy: number;
  aiEnergy: number;
  aiPartnerEnergy: number;
  playerCanHit: boolean;
  playerNextIsBackhand: boolean;
  playerInServe: boolean;
  partnerServeActive: boolean;
  lastShotSpeedKmh: number;
  lastShotLabel: string;
  gamePointLabel: string;
  callout: CalloutEvent | null;
  banner: { id: number; text: string; tone: 'emerald' | 'crimson' | 'amber' | 'cyan' } | null;
  matchStats: MatchStats | null;
  tournamentBracket: TournamentMatch[];
  tournamentRound: number;
  bestSmashKmh: number;
  webglError: string | null;
}

export interface CharacterPhysicsParams {
  moveSpeed: number;
  jumpVelocity: number;
  smashSpeed: number;
  clearSpeed: number;
  dropTightness: number;
  backhandFactor: number;
  controlScatter: number;
  staminaDrain: number;
  staminaRegen: number;
  energyGain: number;
}
