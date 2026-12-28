import {
  AccessoryDef,
  ArenaDef,
  Loadout,
  OutfitDef,
  TournamentMatch,
  TournamentRoundName,
  TournamentState,
  WeaponDef,
  WeaponSkinDef,
  WeatherDef,
} from './types';

export const DEFAULT_LOADOUT: Loadout = {
  weaponId: 'carabina',
  skinId: 'classica',
  outfitId: 'titular',
  accessoryId: 'nenhum',
  bootColor: '#f59e0b',
};

export const WEAPONS: WeaponDef[] = [
  {
    id: 'carabina',
    name: 'Carabina de Impacto',
    tag: 'Equilibrada',
    fireRate: 3.1,
    bulletSpeed: 56,
    bulletRadius: 0.34,
    impulse: 15.5,
    pellets: 1,
    spread: 0.015,
    magSize: 14,
    reloadTime: 1.2,
    recoil: 0.03,
    accent: '#38bdf8',
  },
  {
    id: 'escopeta',
    name: 'Escopeta Canhão',
    tag: 'Curta distância',
    fireRate: 1.35,
    bulletSpeed: 48,
    bulletRadius: 0.31,
    impulse: 8.6,
    pellets: 4,
    spread: 0.095,
    magSize: 6,
    reloadTime: 1.5,
    recoil: 0.08,
    accent: '#f97316',
  },
  {
    id: 'smg',
    name: 'Submetralhadora Turbo',
    tag: 'Cadência alta',
    fireRate: 7.2,
    bulletSpeed: 54,
    bulletRadius: 0.25,
    impulse: 8.4,
    pellets: 1,
    spread: 0.045,
    magSize: 28,
    reloadTime: 1.35,
    recoil: 0.018,
    accent: '#22c55e',
  },
  {
    id: 'sniper',
    name: 'Sniper Balístico',
    tag: 'Tiro pesado',
    fireRate: 0.9,
    bulletSpeed: 76,
    bulletRadius: 0.42,
    impulse: 28.5,
    pellets: 1,
    spread: 0.004,
    magSize: 5,
    reloadTime: 1.65,
    recoil: 0.11,
    accent: '#eab308',
  },
  {
    id: 'bazuca',
    name: 'Bazuca de Pulso',
    tag: 'Bala gigante',
    fireRate: 0.72,
    bulletSpeed: 42,
    bulletRadius: 0.62,
    impulse: 35.0,
    pellets: 1,
    spread: 0.01,
    magSize: 3,
    reloadTime: 2.0,
    recoil: 0.14,
    accent: '#ef4444',
  },
];

export const WEAPON_SKINS: WeaponSkinDef[] = [
  {
    id: 'classica',
    name: 'Aço Tático',
    primaryColor: '#334155',
    secondaryColor: '#94a3b8',
    emissiveColor: '#0ea5e9',
    metalness: 0.8,
    roughness: 0.34,
    pattern: 'solid',
  },
  {
    id: 'ouro',
    name: 'Ouro Imperial',
    primaryColor: '#d4a024',
    secondaryColor: '#1f2937',
    emissiveColor: '#f59e0b',
    metalness: 0.94,
    roughness: 0.18,
    pattern: 'gold',
  },
  {
    id: 'carbono',
    name: 'Fibra de Carbono',
    primaryColor: '#18181b',
    secondaryColor: '#52525b',
    emissiveColor: '#22d3ee',
    metalness: 0.55,
    roughness: 0.42,
    pattern: 'carbon',
  },
  {
    id: 'camuflagem',
    name: 'Camuflagem Selva',
    primaryColor: '#3f5a36',
    secondaryColor: '#6b7042',
    emissiveColor: '#84cc16',
    metalness: 0.25,
    roughness: 0.72,
    pattern: 'camo',
  },
  {
    id: 'cromo',
    name: 'Cromo Glacial',
    primaryColor: '#cbd5e1',
    secondaryColor: '#0284c7',
    emissiveColor: '#38bdf8',
    metalness: 0.95,
    roughness: 0.14,
    pattern: 'chrome',
  },
  {
    id: 'chama',
    name: 'Chama Solar',
    primaryColor: '#b91c1c',
    secondaryColor: '#f59e0b',
    emissiveColor: '#fb923c',
    metalness: 0.65,
    roughness: 0.32,
    pattern: 'flame',
  },
];

export const OUTFITS: OutfitDef[] = [
  {
    id: 'titular',
    name: 'Uniforme Titular',
    style: 'titular',
    trimColor: '#ffffff',
    shoulderArmor: false,
    cape: false,
  },
  {
    id: 'listrado',
    name: 'Camisa Listrada Pro',
    style: 'listrado',
    trimColor: '#e2e8f0',
    shoulderArmor: false,
    cape: false,
  },
  {
    id: 'blindado',
    name: 'Armadura de Campo',
    style: 'blindado',
    trimColor: '#cbd5e1',
    shoulderArmor: true,
    cape: false,
  },
  {
    id: 'urbano',
    name: 'Jaqueta Capitão',
    style: 'urbano',
    trimColor: '#fbbf24',
    shoulderArmor: true,
    cape: true,
  },
];

export const ACCESSORIES: AccessoryDef[] = [
  { id: 'nenhum', name: 'Nenhum', slot: 'none', kind: 'nenhum', color: '#94a3b8' },
  { id: 'bone', name: 'Boné Esportivo', slot: 'head', kind: 'bone', color: '#1e293b' },
  { id: 'capacete', name: 'Capacete Tático', slot: 'head', kind: 'capacete', color: '#334155' },
  { id: 'oculos', name: 'Óculos Visor', slot: 'head', kind: 'oculos', color: '#0ea5e9' },
  { id: 'headset', name: 'Headset Pro', slot: 'head', kind: 'headset', color: '#f97316' },
  { id: 'coroa', name: 'Coroa Campeão', slot: 'head', kind: 'coroa', color: '#eab308' },
];

export const BOOT_COLORS = [
  { id: '#f59e0b', name: 'Âmbar' },
  { id: '#ffffff', name: 'Branco' },
  { id: '#10b981', name: 'Esmeralda' },
  { id: '#ec4899', name: 'Magenta' },
  { id: '#0ea5e9', name: 'Azul' },
  { id: '#ef4444', name: 'Vermelho' },
];

export const ARENAS: ArenaDef[] = [
  {
    id: 'maracana_solar',
    name: 'Arena Maracanã Solar',
    subtitle: 'Tigela oval clássica com cobertura branca',
    primaryColor: '#d9d5c8',
    secondaryColor: '#3f5161',
    seatBaseA: '#1d4ed8',
    seatBaseB: '#b91c1c',
    roofType: 'curved',
    hasPillarArch: false,
    pitchBorderColor: '#1f4f32',
  },
  {
    id: 'coliseu_metropolitano',
    name: 'Coliseu Metropolitano',
    subtitle: 'Arquibancada octogonal de aço com arcos iluminados',
    primaryColor: '#334155',
    secondaryColor: '#64748b',
    seatBaseA: '#2563eb',
    seatBaseB: '#dc2626',
    roofType: 'octagonal',
    hasPillarArch: true,
    pitchBorderColor: '#1a2e3f',
  },
  {
    id: 'estadio_nuvens',
    name: 'Estádio das Nuvens',
    subtitle: 'Arena aberta na serra com montanhas ao redor',
    primaryColor: '#9ca3af',
    secondaryColor: '#4b5563',
    seatBaseA: '#0284c7',
    seatBaseB: '#e11d48',
    roofType: 'open_terrace',
    hasPillarArch: false,
    pitchBorderColor: '#264635',
  },
  {
    id: 'domo_cristal',
    name: 'Domo de Cristal',
    subtitle: 'Cúpula geodésica moderna e anel reflexivo',
    primaryColor: '#475569',
    secondaryColor: '#94a3b8',
    seatBaseA: '#1e40af',
    seatBaseB: '#991b1b',
    roofType: 'geodesic',
    hasPillarArch: true,
    pitchBorderColor: '#0f172a',
  },
];

export const WEATHERS: WeatherDef[] = [
  {
    id: 'dia',
    name: 'Dia',
    skyTop: '#3e78b2',
    skyHorizon: '#b9d4ec',
    fogColor: '#a8c6df',
    fogDensity: 0.0042,
    sunColor: '#fff5e0',
    sunIntensity: 1.45,
    hemiSky: '#a8cef0',
    hemiGround: '#3d5e39',
    hemiIntensity: 0.72,
    exposureMult: 0.88,
    bloomStrength: 0.16,
    rain: false,
    gradeTint: [1.0, 1.0, 1.0],
    gradeSaturation: 1.06,
    gradeContrast: 1.05,
    shaftOpacity: 0.06,
    reflectionOpacity: 0.14,
  },
  {
    id: 'tarde',
    name: 'Tarde',
    skyTop: '#3d4c73',
    skyHorizon: '#df9b68',
    fogColor: '#c98f65',
    fogDensity: 0.0055,
    sunColor: '#ffbf7a',
    sunIntensity: 1.55,
    hemiSky: '#d9a47f',
    hemiGround: '#3b3326',
    hemiIntensity: 0.56,
    exposureMult: 0.85,
    bloomStrength: 0.22,
    rain: false,
    gradeTint: [1.08, 0.96, 0.88],
    gradeSaturation: 1.1,
    gradeContrast: 1.08,
    shaftOpacity: 0.14,
    reflectionOpacity: 0.18,
  },
  {
    id: 'noite',
    name: 'Noite',
    skyTop: '#081021',
    skyHorizon: '#182848',
    fogColor: '#121e38',
    fogDensity: 0.0068,
    sunColor: '#c7dcff',
    sunIntensity: 0.95,
    hemiSky: '#2f4b7c',
    hemiGround: '#1a241b',
    hemiIntensity: 0.42,
    exposureMult: 0.92,
    bloomStrength: 0.28,
    rain: false,
    gradeTint: [0.92, 0.97, 1.08],
    gradeSaturation: 1.04,
    gradeContrast: 1.12,
    shaftOpacity: 0.22,
    reflectionOpacity: 0.22,
  },
  {
    id: 'chuvoso',
    name: 'Chuvoso',
    skyTop: '#263442',
    skyHorizon: '#596b7b',
    fogColor: '#4e5f6e',
    fogDensity: 0.009,
    sunColor: '#c5d7e8',
    sunIntensity: 0.85,
    hemiSky: '#7d92a6',
    hemiGround: '#24332a',
    hemiIntensity: 0.62,
    exposureMult: 0.82,
    bloomStrength: 0.18,
    rain: true,
    gradeTint: [0.89, 0.96, 1.06],
    gradeSaturation: 0.88,
    gradeContrast: 1.1,
    shaftOpacity: 0.12,
    reflectionOpacity: 0.36, // Strong wet planar reflection puddles!
  },
];

export const BOT_NAMES = [
  'Lucas',
  'Rafael',
  'Thiago',
  'Bruno',
  'Camila',
  'Bianca',
  'Mateus',
  'Diego',
  'Larissa',
  'Gabriel',
  'André',
  'Fernanda',
  'Vinícius',
  'Gustavo',
  'Juliana',
  'Pedro',
];

export const TOURNAMENT_ROUNDS: TournamentRoundName[] = [
  'Oitavas de Final',
  'Quartas de Final',
  'Semifinal',
  'Final',
];

const TOURNAMENT_OPPONENTS = [
  'União Celeste',
  'Fúria Vermelha',
  'Trovão FC',
  'Atlético Norte',
  'Estrela Sul',
  'Vanguardistas',
  'Alvorada FC',
  'Titãs da Serra',
  'Real Horizonte',
  'Cometa Dourado',
  'Leões de Ferro',
  'Impacto Total',
  'Guardiões FC',
  'Relâmpago Azul',
  'Rubro Capital',
];

export function createTournamentBracket(playerTeamName = 'Seu Time'): TournamentState {
  const teams = [playerTeamName, ...TOURNAMENT_OPPONENTS.slice(0, 15)];
  // Round 0: Oitavas de Final (8 matches, 16 teams)
  const r0: TournamentMatch[] = [];
  for (let i = 0; i < 8; i++) {
    r0.push({
      id: `r0-m${i}`,
      roundIndex: 0,
      teamA: teams[i * 2],
      teamB: teams[i * 2 + 1],
      scoreA: null,
      scoreB: null,
      winner: null,
      isPlayerMatch: i === 0,
    });
  }
  // Empty placeholders for Quartas (4), Semi (2), Final (1)
  const r1: TournamentMatch[] = Array.from({ length: 4 }, (_, i) => ({
    id: `r1-m${i}`,
    roundIndex: 1,
    teamA: 'A definir',
    teamB: 'A definir',
    scoreA: null,
    scoreB: null,
    winner: null,
    isPlayerMatch: false,
  }));
  const r2: TournamentMatch[] = Array.from({ length: 2 }, (_, i) => ({
    id: `r2-m${i}`,
    roundIndex: 2,
    teamA: 'A definir',
    teamB: 'A definir',
    scoreA: null,
    scoreB: null,
    winner: null,
    isPlayerMatch: false,
  }));
  const r3: TournamentMatch[] = [
    {
      id: 'r3-m0',
      roundIndex: 3,
      teamA: 'A definir',
      teamB: 'A definir',
      scoreA: null,
      scoreB: null,
      winner: null,
      isPlayerMatch: false,
    },
  ];

  return {
    active: true,
    playerTeamName,
    currentRoundIndex: 0,
    champion: null,
    eliminated: false,
    rounds: [r0, r1, r2, r3],
  };
}

/**
 * Advances the tournament strictly by ONE round only (fixes the bug where
 * winning Oitavas auto-won the entire championship!).
 */
export function advanceTournamentRound(
  state: TournamentState,
  playerScore: number,
  opponentScore: number,
): TournamentState {
  const roundIdx = state.currentRoundIndex;
  const next: TournamentState = {
    ...state,
    rounds: state.rounds.map((r) => r.map((m) => ({ ...m }))),
  };
  const currentMatches = next.rounds[roundIdx];
  const playerWon = playerScore > opponentScore;

  // Resolve every match in the CURRENT round strictly
  for (let i = 0; i < currentMatches.length; i++) {
    const m = currentMatches[i];
    if (m.isPlayerMatch) {
      m.scoreA = playerScore;
      m.scoreB = opponentScore;
      m.winner = playerWon ? m.teamA : m.teamB;
    } else if (m.winner === null) {
      const sA = 1 + Math.floor(Math.random() * 4);
      let sB = 1 + Math.floor(Math.random() * 4);
      if (sA === sB) sB = sA + (Math.random() > 0.5 ? 1 : -1);
      if (sB < 0) sB = 0;
      m.scoreA = sA;
      m.scoreB = sB;
      m.winner = sA > sB ? m.teamA : m.teamB;
    }
  }

  if (!playerWon) {
    next.eliminated = true;
    return next;
  }

  // If this was the Final (roundIdx === 3), crown champion!
  if (roundIdx >= 3) {
    next.champion = next.playerTeamName;
    return next;
  }

  // Otherwise populate the NEXT round strictly (Oitavas -> Quartas -> Semi -> Final)
  const nextRoundIdx = roundIdx + 1;
  const nextMatches = next.rounds[nextRoundIdx];
  for (let i = 0; i < nextMatches.length; i++) {
    const mA = currentMatches[i * 2];
    const mB = currentMatches[i * 2 + 1];
    nextMatches[i].teamA = mA.winner || 'A definir';
    nextMatches[i].teamB = mB.winner || 'A definir';
    nextMatches[i].isPlayerMatch =
      nextMatches[i].teamA === next.playerTeamName ||
      nextMatches[i].teamB === next.playerTeamName;
  }
  next.currentRoundIndex = nextRoundIdx;
  return next;
}

export function getWeapon(id: string): WeaponDef {
  return WEAPONS.find((w) => w.id === id) || WEAPONS[0];
}
export function getSkin(id: string): WeaponSkinDef {
  return WEAPON_SKINS.find((s) => s.id === id) || WEAPON_SKINS[0];
}
export function getOutfit(id: string): OutfitDef {
  return OUTFITS.find((o) => o.id === id) || OUTFITS[0];
}
export function getAccessory(id: string): AccessoryDef {
  return ACCESSORIES.find((a) => a.id === id) || ACCESSORIES[0];
}
export function getArena(id: string): ArenaDef {
  return ARENAS.find((a) => a.id === id) || ARENAS[0];
}
export function getWeather(id: string): WeatherDef {
  return WEATHERS.find((w) => w.id === id) || WEATHERS[0];
}
