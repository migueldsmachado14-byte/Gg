export type TeamSide = 'blue' | 'red';
export type PlayerRole = 'gk' | 'field';
export type MatchSize = 2 | 3 | 4 | 5;
export type MatchType = 'amistoso' | 'torneio';
export type OpponentMode = 'online' | 'bots';
export type CameraMode = '1p' | '2p' | '3p';
export type WeatherId = 'chuvoso' | 'tarde' | 'dia' | 'noite';
export type ArenaId =
  | 'maracana_solar'
  | 'coliseu_metropolitano'
  | 'estadio_nuvens'
  | 'domo_cristal';
export type QualityTier = 'alta' | 'media' | 'baixa';

export interface Loadout {
  weaponId: string;
  skinId: string;
  outfitId: string;
  accessoryId: string;
  bootColor: string;
}

export interface GameSettings {
  fpsTier: QualityTier; // alta=60+, media=30, baixa=20
  resolutionTier: QualityTier; // alta=1.0-2.0, media=0.72, baixa=0.48
  brightness: number; // 0.45 - 1.35 (default balanced 0.88 so never blown out)
  voiceEnabled: boolean;
  sfxEnabled: boolean;
  cameraMode: CameraMode;
}

export interface FriendEntry {
  id: string;
  name: string;
  online: boolean;
}

export interface RoomMember {
  id: string;
  name: string;
  team: TeamSide;
  role: PlayerRole;
  loadout: Loadout;
  online?: boolean;
  isBot?: boolean;
}

export interface RoomState {
  id: string;
  hostId: string;
  matchSize: MatchSize;
  matchType: MatchType;
  opponentMode: OpponentMode;
  arenaId: ArenaId;
  weatherId: WeatherId;
  inMatch: boolean;
  members: RoomMember[];
}

export interface PendingInvite {
  id: string;
  fromId: string;
  fromName: string;
  toId: string;
  roomId: string;
  matchSize: MatchSize;
  matchType: MatchType;
  arenaId: ArenaId;
  weatherId: WeatherId;
  createdAt: number;
}

export interface ChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  team: TeamSide;
  channel: 'team' | 'all';
  text: string;
  timestamp: number;
}

export interface WeaponDef {
  id: string;
  name: string;
  tag: string;
  fireRate: number; // shots per second
  bulletSpeed: number;
  bulletRadius: number; // Large visible bullets!
  impulse: number; // Force applied to the ball
  pellets: number;
  spread: number;
  magSize: number;
  reloadTime: number;
  recoil: number;
  accent: string;
}

export interface WeaponSkinDef {
  id: string;
  name: string;
  primaryColor: string;
  secondaryColor: string;
  emissiveColor: string;
  metalness: number;
  roughness: number;
  pattern: 'solid' | 'camo' | 'carbon' | 'gold' | 'flame' | 'chrome';
}

export interface OutfitDef {
  id: string;
  name: string;
  style: 'titular' | 'listrado' | 'blindado' | 'urbano';
  trimColor: string;
  shoulderArmor: boolean;
  cape: boolean;
}

export interface AccessoryDef {
  id: string;
  name: string;
  slot: 'head' | 'none';
  kind: 'nenhum' | 'bone' | 'capacete' | 'oculos' | 'headset' | 'coroa';
  color: string;
}

export interface ArenaDef {
  id: ArenaId;
  name: string;
  subtitle: string;
  primaryColor: string;
  secondaryColor: string;
  seatBaseA: string;
  seatBaseB: string;
  roofType: 'curved' | 'octagonal' | 'open_terrace' | 'geodesic';
  hasPillarArch: boolean;
  pitchBorderColor: string;
}

export interface WeatherDef {
  id: WeatherId;
  name: string;
  skyTop: string;
  skyHorizon: string;
  fogColor: string;
  fogDensity: number;
  sunColor: string;
  sunIntensity: number;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  exposureMult: number;
  bloomStrength: number;
  rain: boolean;
  gradeTint: [number, number, number];
  gradeSaturation: number;
  gradeContrast: number;
  shaftOpacity: number;
  reflectionOpacity: number;
}

export interface RosterItemHUD {
  id: string;
  name: string; // ONLY name shown in match, never ID!
  team: TeamSide;
  role: PlayerRole;
  isLocal: boolean;
}

export interface MatchHudSnapshot {
  phase: 'lobby' | 'countdown' | 'playing' | 'goal' | 'ended';
  blueScore: number;
  redScore: number;
  timeRemaining: number; // seconds
  isGoldenGoal: boolean;
  bluePowerMult: number; // 1.0, 1.25, 1.50, ...
  redPowerMult: number;
  lastGoalTeam: TeamSide | null;
  lastGoalScorer: string | null;
  localRole: PlayerRole;
  localTeam: TeamSide;
  ammo: number;
  maxAmmo: number;
  reloading: boolean;
  canVolley: boolean; // True when ball is bouncing/airborne!
  isSprinting: boolean;
  bannerText: string | null;
  winner: TeamSide | null;
  roster: RosterItemHUD[];
  currentFps: number;
  renderScale: number;
  countdownValue: number;
}

export type TournamentRoundName =
  | 'Oitavas de Final'
  | 'Quartas de Final'
  | 'Semifinal'
  | 'Final';

export interface TournamentMatch {
  id: string;
  roundIndex: number; // 0=Oitavas, 1=Quartas, 2=Semi, 3=Final
  teamA: string;
  teamB: string;
  scoreA: number | null;
  scoreB: number | null;
  winner: string | null;
  isPlayerMatch: boolean;
}

export interface TournamentState {
  active: boolean;
  playerTeamName: string;
  currentRoundIndex: number; // 0 -> 1 -> 2 -> 3
  champion: string | null;
  eliminated: boolean;
  rounds: TournamentMatch[][];
}
