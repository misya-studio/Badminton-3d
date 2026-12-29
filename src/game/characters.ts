import {
  CharacterDef,
  CharacterId,
  CharacterPhysicsParams,
  TournamentMatch,
} from './types';

export const CHARACTERS: CharacterDef[] = [
  {
    id: 'raka',
    name: 'Raka Pratama',
    shortName: 'RAKA',
    country: 'Indonesia',
    countryCode: 'IDN',
    role: 'Power Striker',
    hand: 'R',
    jerseyNumber: '01',
    jerseyColor: '#d92638',
    jerseySecondary: '#f4f7f6',
    shortsColor: '#151b24',
    shoeColor: '#f59e0b',
    accentColor: '#f59e0b',
    skinColor: '#d39a6d',
    hairColor: '#18181b',
    hairStyle: 'spiky',
    heightScale: 1.01,
    stats: {
      power: 96,
      speed: 78,
      backhand: 74,
      control: 70,
      stamina: 82,
      jump: 95,
    },
    specialName: 'Meteor Jump Smash',
    specialTag: 'SMASH',
    specialDesc: 'Lompatan maksimal dengan smash tukik super cepat yang membakar udara.',
    specialColor: '#ff521b',
  },
  {
    id: 'sora',
    name: 'Sora Takahashi',
    shortName: 'SORA',
    country: 'Jepang',
    countryCode: 'JPN',
    role: 'Speed Acrobat',
    hand: 'R',
    jerseyNumber: '07',
    jerseyColor: '#142640',
    jerseySecondary: '#38bdf8',
    shortsColor: '#0e1726',
    shoeColor: '#06b6d4',
    accentColor: '#06b6d4',
    skinColor: '#ecc5a8',
    hairColor: '#1d2230',
    hairStyle: 'headband',
    heightScale: 0.96,
    stats: {
      power: 72,
      speed: 97,
      backhand: 86,
      control: 84,
      stamina: 94,
      jump: 85,
    },
    specialName: 'Phantom Drive',
    specialTag: 'DRIVE',
    specialDesc: 'Pukulan datar kilat menyusur net sambil memulihkan stamina instan.',
    specialColor: '#06b6d4',
  },
  {
    id: 'dara',
    name: 'Dara Kusuma',
    shortName: 'DARA',
    country: 'Indonesia',
    countryCode: 'IDN',
    role: 'Net Maestro',
    hand: 'R',
    jerseyNumber: '11',
    jerseyColor: '#0f766e',
    jerseySecondary: '#facc15',
    shortsColor: '#111827',
    shoeColor: '#facc15',
    accentColor: '#2dd4bf',
    skinColor: '#d9a278',
    hairColor: '#1e1918',
    hairStyle: 'ponytail',
    heightScale: 0.93,
    stats: {
      power: 69,
      speed: 86,
      backhand: 91,
      control: 98,
      stamina: 84,
      jump: 76,
    },
    specialName: 'Silk Tumble Net',
    specialTag: 'NET',
    specialDesc: 'Tipuan tipis berputar yang jatuh tepat di bibir net dan sulit dijangkau.',
    specialColor: '#2dd4bf',
  },
  {
    id: 'viktor',
    name: 'Viktor Lindholm',
    shortName: 'VIKTOR',
    country: 'Denmark',
    countryCode: 'DEN',
    role: 'Backhand Ace',
    hand: 'R',
    jerseyNumber: '05',
    jerseyColor: '#f1f5f9',
    jerseySecondary: '#be123c',
    shortsColor: '#1f2937',
    shoeColor: '#e11d48',
    accentColor: '#fb7185',
    skinColor: '#f0cdb5',
    hairColor: '#b58d52',
    hairStyle: 'swept',
    heightScale: 1.07,
    stats: {
      power: 88,
      speed: 75,
      backhand: 97,
      control: 85,
      stamina: 81,
      jump: 90,
    },
    specialName: 'Crossfire Whip',
    specialTag: 'BACKHAND',
    specialDesc: 'Cambukan menyilang ekstrem ke sudut lapangan tanpa penalti backhand.',
    specialColor: '#f43f5e',
  },
  {
    id: 'meiling',
    name: 'Mei-Ling Chen',
    shortName: 'MEI',
    country: 'Taiwan',
    countryCode: 'TPE',
    role: 'All-Rounder',
    hand: 'L',
    jerseyNumber: '08',
    jerseyColor: '#4338ca',
    jerseySecondary: '#e0e7ff',
    shortsColor: '#171530',
    shoeColor: '#a78bfa',
    accentColor: '#818cf8',
    skinColor: '#f1cfb7',
    hairColor: '#1c1821',
    hairStyle: 'bob',
    heightScale: 0.94,
    stats: {
      power: 81,
      speed: 87,
      backhand: 86,
      control: 90,
      stamina: 87,
      jump: 81,
    },
    specialName: 'Mirage Drop',
    specialTag: 'DROP',
    specialDesc: 'Gerak tipu pukulan jauh yang tiba-tiba menukik tajam ke sisi kosong.',
    specialColor: '#a78bfa',
  },
  {
    id: 'arjun',
    name: 'Arjun Nair',
    shortName: 'ARJUN',
    country: 'India',
    countryCode: 'IND',
    role: 'Rally Titan',
    hand: 'R',
    jerseyNumber: '19',
    jerseyColor: '#ea580c',
    jerseySecondary: '#1e3a8a',
    shortsColor: '#0f172a',
    shoeColor: '#fbbf24',
    accentColor: '#fb923c',
    skinColor: '#b97b52',
    hairColor: '#171412',
    hairStyle: 'volume',
    heightScale: 1.03,
    stats: {
      power: 87,
      speed: 83,
      backhand: 81,
      control: 79,
      stamina: 98,
      jump: 87,
    },
    specialName: 'Ironwall Smash',
    specialTag: 'POWER',
    specialDesc: 'Smash berat menusuk garis belakang yang menguras stamina lawan.',
    specialColor: '#fb923c',
  },
];

export const CHARACTER_MAP: Record<CharacterId, CharacterDef> = CHARACTERS.reduce(
  (acc, c) => {
    acc[c.id] = c;
    return acc;
  },
  {} as Record<CharacterId, CharacterDef>,
);

export function getCharacter(id: CharacterId): CharacterDef {
  return CHARACTER_MAP[id] ?? CHARACTERS[0];
}

export function getOverallRating(char: CharacterDef): number {
  const s = char.stats;
  return Math.round(
    (s.power + s.speed + s.backhand + s.control + s.stamina + s.jump) / 6,
  );
}

export interface FatigueFactor {
  level: 'fresh' | 'tired' | 'exhausted';
  label: string;
  speedMult: number;
  powerMult: number;
  accuracyMult: number;
}

export function getFatigueFactor(stamina: number): FatigueFactor {
  const s = Math.max(0, Math.min(100, stamina));
  if (s >= 60) {
    return {
      level: 'fresh',
      label: 'Prima',
      speedMult: 1,
      powerMult: 1,
      accuracyMult: 1,
    };
  }
  if (s >= 30) {
    const t = (s - 30) / 30;
    return {
      level: 'tired',
      label: 'Lelah',
      speedMult: 0.85 + t * 0.15,
      powerMult: 0.84 + t * 0.16,
      accuracyMult: 0.8 + t * 0.2,
    };
  }
  const t = s / 30;
  return {
    level: 'exhausted',
    label: 'Kelelahan',
    speedMult: 0.68 + t * 0.17,
    powerMult: 0.68 + t * 0.16,
    accuracyMult: 0.58 + t * 0.22,
  };
}

export function computePhysicsParams(char: CharacterDef): CharacterPhysicsParams {
  const s = char.stats;
  return {
    moveSpeed: 3.45 + (s.speed / 100) * 1.4,
    jumpVelocity: 4.85 + (s.jump / 100) * 1.55,
    smashSpeed: 21.5 + (s.power / 100) * 8.2,
    clearSpeed: 13.0 + (s.power / 100) * 2.6,
    dropTightness: 0.72 + (s.control / 100) * 0.28,
    backhandFactor: 0.72 + (s.backhand / 100) * 0.28,
    controlScatter: (1 - s.control / 100) * 0.65,
    staminaDrain: 1.38 - (s.stamina / 100) * 0.68,
    staminaRegen: 5.8 + (s.stamina / 100) * 7.2,
    energyGain: 11.5 + s.power * 0.08 + s.control * 0.06,
  };
}

export function getDerivedCharacterMetrics(char: CharacterDef) {
  const p = computePhysicsParams(char);
  return {
    moveSpeed: p.moveSpeed.toFixed(1),
    regenPerSec: p.staminaRegen.toFixed(1),
    fatigueResistPct: Math.round((1 - p.staminaDrain / 1.38) * 100 + 48),
    energyPerHit: Math.round(p.energyGain),
  };
}

export function createTournamentBracket(playerId: CharacterId): TournamentMatch[] {
  const pool = CHARACTERS.filter((c) => c.id !== playerId);
  // Sort ascending by overall rating so tournament escalates naturally
  const sorted = [...pool].sort(
    (a, b) => getOverallRating(a) - getOverallRating(b),
  );
  const picks = [sorted[0], sorted[2], sorted[sorted.length - 1]];
  return [
    { round: 0, roundName: 'Perempat Final', opponentId: picks[0].id, completed: false },
    { round: 1, roundName: 'Semifinal', opponentId: picks[1].id, completed: false },
    { round: 2, roundName: 'Final Juara', opponentId: picks[2].id, completed: false },
  ];
}
