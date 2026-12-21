export type UpgradeKey =
  | 'hull'
  | 'mainCannon'
  | 'wingCannons'
  | 'missiles'
  | 'teslaCoil'
  | 'rearFlak'
  | 'railgun'
  | 'afterburner'
  | 'magnet'
  | 'shield'
  | 'laser'
  | 'megaBomb';

export type ShipId = 'vanguard' | 'aegis' | 'spectre' | 'valkyrie' | 'titan';

export type HazardKind =
  | 'asteroidWall'
  | 'laserGate'
  | 'plasmaVent'
  | 'cryoShard'
  | 'voidPortal'
  | 'fuelSilo'
  | 'supplyCrate';

export type DeckVariant = 'carrier' | 'barge' | 'citadel';

export type DifficultyId = 'normal' | 'hard' | 'insane';

export type ControlMode = 'follow' | 'drag';

export type VisualStyle = '3d' | 'pixel';

export type StageTheme = 'shipyard' | 'asteroids' | 'dreadnought' | 'solar' | 'cryo' | 'singularity';

export type PilotCardId =
  | 'starGreed'
  | 'critPlasma'
  | 'autoShield'
  | 'overdriveExt'
  | 'magnetCore'
  | 'bossSlayer'
  | 'salvageRepair'
  | 'extraCharge';

export interface PilotCardDef {
  id: PilotCardId;
  name: string;
  rarity: 'COMMON' | 'RARE' | 'EPIC';
  shortBonus: string;
  description: string;
  accent: string;
}

export interface EndlessScoreEntry {
  score: number;
  wave: number;
  shipId: ShipId;
  date: string;
}

export type DroneId = 'aegis' | 'flak' | 'salvage';

export interface DroneDef {
  id: DroneId;
  name: string;
  role: string;
  description: string;
  maxLevel: number;
  /** Star cost to reach each level: index 0 = unlock (Lv.1), index 1 = Lv.2, ... */
  levelCosts: number[];
  accent: string;
  formatStat: (level: number) => string;
}

/** Default max equipped wingman drones (Titan Dreadnought allows 3). */
export const MAX_EQUIPPED_DRONES = 2;

export interface UpgradeDef {
  key: UpgradeKey;
  name: string;
  shortDesc: string;
  maxLevel: number;
  baseCost: number;
  costStep: number;
  icon: string;
  formatStat: (level: number) => string;
}

export interface ShipDef {
  id: ShipId;
  name: string;
  codename: string;
  role: string;
  description: string;
  starCost: number;
  medalUnlock: number;
  hullMult: number;
  speedMult: number;
  fireRateMult: number;
  damageMult: number;
  magnetMult: number;
  maxDrones: number;
  primaryColor: number;
  accentColor: number;
  emissiveColor: number;
}

export interface StageMedals {
  destroy70: boolean;
  destroy100: boolean;
  rescueAll: boolean;
  untouched: boolean;
}

export interface StageDef {
  id: number;
  code: string;
  name: string;
  sector: string;
  description: string;
  bossName: string;
  bossSubtitle: string;
  requiredMedals: number;
  theme: StageTheme;
  durationHint: number;
}

export interface DifficultyDef {
  id: DifficultyId;
  label: string;
  enemyHpMult: number;
  enemyFireMult: number;
  enemyBulletSpeedMult: number;
  starMult: number;
  scoreMult: number;
  requiredPrevMedals: number;
}

export interface SaveData {
  stars: number;
  highScore: number;
  selectedShip: ShipId;
  unlockedShips: ShipId[];
  unlockedCards: PilotCardId[];
  endlessBestWave: number;
  endlessScores: EndlessScoreEntry[];
  upgrades: Record<UpgradeKey, number>;
  /** Wingman drone levels (0 = not owned). */
  drones: Record<DroneId, number>;
  /** Equipped wingman drones (max MAX_EQUIPPED_DRONES). */
  equippedDrones: DroneId[];
  stageMedals: Record<number, Record<DifficultyId, StageMedals>>;
  soundEnabled: boolean;
  musicEnabled: boolean;
  voiceEnabled: boolean;
  showFps: boolean;
  controlMode: ControlMode;
  visualStyle: VisualStyle;
}

export const GRAZE_OVERDRIVE_THRESHOLD = 12;
export const COMBO_WINDOW_SEC = 3.8;

export interface HudSnapshot {
  hp: number;
  maxHp: number;
  score: number;
  starsCollected: number;
  enemiesKilled: number;
  enemiesTotal: number;
  astronautsRescued: number;
  astronautsTotal: number;
  progress: number;
  shieldCharges: number;
  laserCharges: number;
  bombCharges: number;
  shieldActive: number; // 0..1 remaining ratio
  laserActive: number;  // 0..1 remaining ratio
  overdriveTimer: number;
  bossName: string | null;
  bossSubtitle: string | null;
  bossHp: number;
  bossMaxHp: number;
  bossPhase: number;
  stageCode: string;
  stageName: string;
  difficulty: DifficultyId;
  isEndless?: boolean;
  endlessWave?: number;
  comboCount: number;
  comboMult: number;
  comboTimerRatio: number; // 0..1 remaining chain window
  grazeCount: number;
  grazeMeterRatio: number; // 0..1 progress toward free Graze Overdrive
  hasAfterburner: boolean;
  dashCooldownRatio: number; // 0 = ready, 1 = just used
  dashActive: boolean;
  miniBossName: string | null;
  miniBossHp: number;
  miniBossMaxHp: number;
}

export interface MissionResult {
  victory: boolean;
  stageId: number;
  difficulty: DifficultyId;
  score: number;
  baseStars: number;
  bonusStars: number;
  totalStars: number;
  enemiesKilled: number;
  enemiesTotal: number;
  destroyRatio: number;
  astronautsRescued: number;
  astronautsTotal: number;
  untouched: boolean;
  earnedMedals: StageMedals;
  newlyEarned: StageMedals;
  newHighScore: boolean;
  isEndless?: boolean;
  endlessWave?: number;
  unlockedCards?: PilotCardId[];
  grazeCount: number;
  maxCombo: number;
}

export const DIFFICULTIES: DifficultyDef[] = [
  {
    id: 'normal',
    label: 'NORMAL',
    enemyHpMult: 1.0,
    enemyFireMult: 1.0,
    enemyBulletSpeedMult: 1.0,
    starMult: 1.0,
    scoreMult: 1.0,
    requiredPrevMedals: 0,
  },
  {
    id: 'hard',
    label: 'HARD',
    enemyHpMult: 1.55,
    enemyFireMult: 1.25,
    enemyBulletSpeedMult: 1.18,
    starMult: 1.5,
    scoreMult: 1.5,
    requiredPrevMedals: 2,
  },
  {
    id: 'insane',
    label: 'INSANE',
    enemyHpMult: 2.3,
    enemyFireMult: 1.55,
    enemyBulletSpeedMult: 1.35,
    starMult: 2.25,
    scoreMult: 2.5,
    requiredPrevMedals: 4,
  },
];

export const SHIPS: ShipDef[] = [
  {
    id: 'vanguard',
    name: 'VANGUARD MK.I',
    codename: 'INTERCEPTOR',
    role: 'Balanced Strike Fighter',
    description:
      'Versatile twin-thruster orbital fighter with crisp handling and well-rounded combat systems.',
    starCost: 0,
    medalUnlock: 0,
    hullMult: 1.0,
    speedMult: 1.0,
    fireRateMult: 1.0,
    damageMult: 1.0,
    magnetMult: 1.0,
    maxDrones: 2,
    primaryColor: 0xdbe6f3,
    accentColor: 0x2563eb,
    emissiveColor: 0x38bdf8,
  },
  {
    id: 'aegis',
    name: 'AEGIS BASTION',
    codename: 'HEAVY GUNSHIP',
    role: 'Armored Assault Platform',
    description:
      'Reinforced twin-hull spacecraft with +45% hull integrity and heavier ordnance payloads.',
    starCost: 650,
    medalUnlock: 4,
    hullMult: 1.45,
    speedMult: 0.9,
    fireRateMult: 0.95,
    damageMult: 1.18,
    magnetMult: 1.05,
    maxDrones: 2,
    primaryColor: 0x64748b,
    accentColor: 0xd97706,
    emissiveColor: 0xfbbf24,
  },
  {
    id: 'spectre',
    name: 'SPECTRE PHANTOM',
    codename: 'STEALTH DELTA',
    role: 'High-Velocity Raider',
    description:
      'Razor-thin stealth delta frame delivering +22% speed, +24% fire rate, and expanded star magnet.',
    starCost: 1450,
    medalUnlock: 8,
    hullMult: 0.88,
    speedMult: 1.22,
    fireRateMult: 1.24,
    damageMult: 1.08,
    magnetMult: 1.35,
    maxDrones: 2,
    primaryColor: 0x1e293b,
    accentColor: 0x059669,
    emissiveColor: 0x34d399,
  },
  {
    id: 'valkyrie',
    name: 'VALKYRIE STRIKER',
    codename: 'PULSE LANCER',
    role: 'Quad-Wing Energy Specialist',
    description:
      'Experimental quad-wing interceptor with +32% fire rate, +16% speed, and overcharged Tesla/Railgun cycling.',
    starCost: 2200,
    medalUnlock: 14,
    hullMult: 0.96,
    speedMult: 1.16,
    fireRateMult: 1.32,
    damageMult: 1.12,
    magnetMult: 1.15,
    maxDrones: 2,
    primaryColor: 0xf8fafc,
    accentColor: 0xc026d3,
    emissiveColor: 0xe879f9,
  },
  {
    id: 'titan',
    name: 'TITAN DREADNOUGHT',
    codename: 'COMMAND BATTLESHIP',
    role: 'Tri-Drone Heavy Flagship',
    description:
      'Colossal twin-prow gunship boasting +72% hull, +28% weapon damage, and a 3rd Wingman Drone slot (3 drones at once!).',
    starCost: 3400,
    medalUnlock: 22,
    hullMult: 1.72,
    speedMult: 0.84,
    fireRateMult: 1.0,
    damageMult: 1.28,
    magnetMult: 1.2,
    maxDrones: 3,
    primaryColor: 0x334155,
    accentColor: 0xdc2626,
    emissiveColor: 0xfacc15,
  },
];

export const UPGRADES: UpgradeDef[] = [
  {
    key: 'hull',
    name: 'Hull Plating',
    shortDesc: 'Increases maximum spacecraft integrity.',
    maxLevel: 6,
    baseCost: 80,
    costStep: 110,
    icon: 'hull',
    formatStat: (lvl) => `${100 + (lvl - 1) * 35} HP`,
  },
  {
    key: 'mainCannon',
    name: 'Main Cannon',
    shortDesc: 'Boosts plasma damage and adds extra barrels.',
    maxLevel: 6,
    baseCost: 100,
    costStep: 135,
    icon: 'cannon',
    formatStat: (lvl) => {
      const barrels = lvl >= 5 ? 4 : lvl >= 3 ? 3 : 2;
      return `${barrels}x Plasma · ${10 + (lvl - 1) * 4} DMG`;
    },
  },
  {
    key: 'wingCannons',
    name: 'Wing Cannons',
    shortDesc: 'Angled side cannons for wide area coverage.',
    maxLevel: 5,
    baseCost: 110,
    costStep: 140,
    icon: 'wings',
    formatStat: (lvl) => (lvl === 0 ? 'Offline' : `Lv.${lvl} · ${6 + lvl * 3} DMG`),
  },
  {
    key: 'missiles',
    name: 'Homing Missiles',
    shortDesc: 'Launches auto-tracking warheads at hostiles.',
    maxLevel: 5,
    baseCost: 130,
    costStep: 160,
    icon: 'missile',
    formatStat: (lvl) =>
      lvl === 0 ? 'Offline' : `${lvl >= 4 ? 2 : 1}x Pod · ${26 + lvl * 10} DMG`,
  },
  {
    key: 'magnet',
    name: 'Star Magnet',
    shortDesc: 'Pulls golden stars from further across space.',
    maxLevel: 5,
    baseCost: 70,
    costStep: 95,
    icon: 'magnet',
    formatStat: (lvl) => `${(3.2 + (lvl - 1) * 1.15).toFixed(1)}m Pull`,
  },
  {
    key: 'shield',
    name: 'Energy Shield',
    shortDesc: 'Absorbs all incoming fire and rams light craft.',
    maxLevel: 5,
    baseCost: 120,
    costStep: 145,
    icon: 'shield',
    formatStat: (lvl) => `${(4.5 + (lvl - 1) * 1.1).toFixed(1)}s · ${1 + Math.floor(lvl / 2)} Charges`,
  },
  {
    key: 'laser',
    name: 'Orbital Laser',
    shortDesc: 'High-energy beam that melts armor and bosses.',
    maxLevel: 5,
    baseCost: 140,
    costStep: 165,
    icon: 'laser',
    formatStat: (lvl) => `${(2.8 + (lvl - 1) * 0.6).toFixed(1)}s · ${1 + Math.floor(lvl / 2)} Charges`,
  },
  {
    key: 'megaBomb',
    name: 'Mega Bomb',
    shortDesc: 'Clears all enemy fire and blasts the whole screen.',
    maxLevel: 5,
    baseCost: 150,
    costStep: 180,
    icon: 'bomb',
    formatStat: (lvl) => `${140 + (lvl - 1) * 65} AoE · ${1 + Math.floor(lvl / 2)} Charges`,
  },
  {
    key: 'teslaCoil',
    name: 'Tesla Arc Coil',
    shortDesc: 'Auto-zaps nearby hostiles with jumping chain lightning.',
    maxLevel: 5,
    baseCost: 145,
    costStep: 165,
    icon: 'tesla',
    formatStat: (lvl) =>
      lvl === 0 ? 'Offline' : `${2 + Math.floor(lvl / 2)} Jumps · ${16 + lvl * 8} DMG`,
  },
  {
    key: 'rearFlak',
    name: 'Rear Plasma Flak',
    shortDesc: 'Fires rear & flank flak bursts that shred swarmers and mines.',
    maxLevel: 5,
    baseCost: 115,
    costStep: 135,
    icon: 'flak',
    formatStat: (lvl) =>
      lvl === 0 ? 'Offline' : `${lvl >= 4 ? 4 : lvl >= 2 ? 3 : 2}x Rear · ${8 + lvl * 4} DMG`,
  },
  {
    key: 'railgun',
    name: 'Railgun Piercer',
    shortDesc: 'Hyper-velocity slug that punches straight through enemies & shields.',
    maxLevel: 5,
    baseCost: 160,
    costStep: 185,
    icon: 'railgun',
    formatStat: (lvl) =>
      lvl === 0 ? 'Offline' : `${38 + lvl * 18} Pierce · every ${Math.max(1.15, 2.75 - lvl * 0.3).toFixed(2)}s`,
  },
  {
    key: 'afterburner',
    name: 'Afterburner Dash',
    shortDesc: 'Invulnerable boost dash (Shift / Space / LT) with plasma shockwave.',
    maxLevel: 5,
    baseCost: 115,
    costStep: 140,
    icon: 'dash',
    formatStat: (lvl) =>
      lvl === 0 ? 'Offline' : `${Math.max(2.2, 5.4 - (lvl - 1) * 0.75).toFixed(1)}s CD · Invuln Dash`,
  },
];

export const ENDLESS_STAGE_ID = 0;

/** Per-level combat tuning for wingman drones (index = level - 1). */
export const DRONE_TUNING = {
  aegis: { blockRadius: [1.0, 1.15, 1.3], cooldown: [1.1, 0.8, 0.55] },
  flak: { interval: [0.62, 0.48, 0.36], damage: [7, 10, 14], range: 10.5 },
  salvage: { pullRadius: [2.6, 3.3, 4.1], collectRadius: [0.9, 1.05, 1.2] },
} as const;

export const DRONES: DroneDef[] = [
  {
    id: 'aegis',
    name: 'AEGIS SHIELD DRONE',
    role: 'Bullet Interceptor',
    description: 'Orbits your ship and vaporizes incoming enemy bullets that cross its path, then recharges.',
    maxLevel: 3,
    levelCosts: [300, 380, 520],
    accent: '#38bdf8',
    formatStat: (lvl) =>
      lvl === 0
        ? 'Offline'
        : `Blocks 1 shot / ${DRONE_TUNING.aegis.cooldown[lvl - 1].toFixed(2)}s · ${DRONE_TUNING.aegis.blockRadius[lvl - 1].toFixed(2)}m field`,
  },
  {
    id: 'flak',
    name: 'FLAK INTERCEPTOR',
    role: 'Auto-Targeting Gunner',
    description: 'Locks on to the nearest hostile and fires twin flak bolts, shredding light craft and turrets.',
    maxLevel: 3,
    levelCosts: [260, 340, 480],
    accent: '#f97316',
    formatStat: (lvl) =>
      lvl === 0
        ? 'Offline'
        : `${DRONE_TUNING.flak.damage[lvl - 1]} DMG x2 · every ${DRONE_TUNING.flak.interval[lvl - 1].toFixed(2)}s`,
  },
  {
    id: 'salvage',
    name: 'SALVAGE COLLECTOR',
    role: 'Star Harvester',
    description: 'Sweeps the battlefield beside you, magnetizing nearby stars and scooping them up on contact.',
    maxLevel: 3,
    levelCosts: [200, 280, 400],
    accent: '#facc15',
    formatStat: (lvl) =>
      lvl === 0 ? 'Offline' : `${DRONE_TUNING.salvage.pullRadius[lvl - 1].toFixed(1)}m star pull field`,
  },
];

export function getDroneDef(id: DroneId): DroneDef {
  return DRONES.find((d) => d.id === id) ?? DRONES[0];
}

export const PILOT_CARDS: PilotCardDef[] = [
  {
    id: 'starGreed',
    name: 'GOLDEN SALVAGE',
    rarity: 'COMMON',
    shortBonus: '+25% STARS',
    description: 'Boosts all golden stars collected during sorties and mission bonuses by 25%.',
    accent: '#facc15',
  },
  {
    id: 'magnetCore',
    name: 'GRAVITON CORE',
    rarity: 'COMMON',
    shortBonus: '+35% MAGNET',
    description: 'Expands star attraction range by 35% with stronger magnetic pull velocity.',
    accent: '#38bdf8',
  },
  {
    id: 'critPlasma',
    name: 'OVERCHARGED COILS',
    rarity: 'RARE',
    shortBonus: '20% CRIT (2x)',
    description: 'Main cannon plasma bolts gain a 20% chance to deal 2x critical damage.',
    accent: '#f97316',
  },
  {
    id: 'overdriveExt',
    name: 'HYPER CATALYST',
    rarity: 'RARE',
    shortBonus: '+45% OVERDRIVE',
    description: 'Extends Overdrive pickup duration by 45% for sustained rapid-fire bursts.',
    accent: '#a855f7',
  },
  {
    id: 'salvageRepair',
    name: 'NANO HULL PATCH',
    rarity: 'RARE',
    shortBonus: '+18% HEAL ON RESCUE',
    description: 'Rescuing a stranded astronaut or destroying a boss repairs 18% of Max Hull.',
    accent: '#22c55e',
  },
  {
    id: 'bossSlayer',
    name: 'TITAN BREAKER',
    rarity: 'EPIC',
    shortBonus: '+20% BOSS DMG',
    description: 'Amplifies all weapon and beam damage against Bosses and Boss Sub-Parts by 20%.',
    accent: '#ef4444',
  },
  {
    id: 'autoShield',
    name: 'EMERGENCY AEGIS',
    rarity: 'EPIC',
    shortBonus: 'AUTO-SHIELD <25% HP',
    description: 'Automatically engages a free 3.5s Energy Shield once per sortie when Hull falls below 25%.',
    accent: '#06b6d4',
  },
  {
    id: 'extraCharge',
    name: 'ORDNANCE RESERVE',
    rarity: 'EPIC',
    shortBonus: '+1 ALL ABILITIES',
    description: 'Deploys every sortie with +1 extra Energy Shield, Orbital Laser, and Mega Bomb charge.',
    accent: '#fbbf24',
  },
];

export const STAGES: StageDef[] = [
  {
    id: 1,
    code: 'SECTOR 01',
    name: 'Orbital Shipyard',
    sector: 'Low Earth Orbit',
    description:
      'Break through the hijacked orbital drydock, rescue stranded crew pods, and neutralize the Aegis Carrier.',
    bossName: 'AEGIS CARRIER',
    bossSubtitle: 'Heavy Orbital Assault Frigate',
    requiredMedals: 0,
    theme: 'shipyard',
    durationHint: 62,
  },
  {
    id: 2,
    code: 'SECTOR 02',
    name: 'Helios Asteroid Belt',
    sector: 'Inner Rim Mining Zone',
    description:
      'Weave through drifting ore fields and automated flak turrets before confronting the Kronos Drill-Cruiser.',
    bossName: 'KRONOS DRILL-CRUISER',
    bossSubtitle: 'Siege Mining Battleship',
    requiredMedals: 2,
    theme: 'asteroids',
    durationHint: 68,
  },
  {
    id: 3,
    code: 'SECTOR 03',
    name: 'Iron Dreadnought Core',
    sector: 'Deep Space Flagship',
    description:
      'Skim across the colossal hull of the rebel flagship and shatter its twin-beam Omega Reactor Core.',
    bossName: 'OMEGA DREADNOUGHT',
    bossSubtitle: 'Supreme Command Core',
    requiredMedals: 5,
    theme: 'dreadnought',
    durationHint: 74,
  },
  {
    id: 4,
    code: 'SECTOR 04',
    name: 'Solar Flare Refinery',
    sector: 'Helios Corona',
    description:
      'Brave superheated plasma collectors guarded by rail snipers and shielded cruisers to topple the Solaris Forge.',
    bossName: 'SOLARIS FORGE',
    bossSubtitle: 'Orbital Plasma Harvester',
    requiredMedals: 8,
    theme: 'solar',
    durationHint: 76,
  },
  {
    id: 5,
    code: 'SECTOR 05',
    name: 'Cryo Nebula Graveyard',
    sector: 'Outer Drift Wreckage',
    description:
      'Navigate frozen warship hulks and drone carriers before engaging the frost-armored Borealis Leviathan.',
    bossName: 'BOREALIS LEVIATHAN',
    bossSubtitle: 'Cryo-Locked War Carrier',
    requiredMedals: 12,
    theme: 'cryo',
    durationHint: 80,
  },
  {
    id: 6,
    code: 'SECTOR 06',
    name: 'Singularity Citadel',
    sector: 'Event Horizon Gate',
    description:
      'Breach the quantum rift defended by elite fleets and dismantle the four-pylon Hyperion Singularity.',
    bossName: 'HYPERION SINGULARITY',
    bossSubtitle: 'Quantum Void Overlord',
    requiredMedals: 16,
    theme: 'singularity',
    durationHint: 86,
  },
];

export const ENDLESS_STAGE_DEF: StageDef = {
  id: ENDLESS_STAGE_ID,
  code: 'ENDLESS',
  name: 'Endless Survival',
  sector: 'Infinite Boss Rush Gauntlet',
  description:
    'Survive infinite escalating waves with combo multipliers, supply drops, and a Boss Rush every 3rd wave.',
  bossName: 'ALL SECTOR BOSSES',
  bossSubtitle: 'Escalating Boss Rush',
  requiredMedals: 0,
  theme: 'singularity',
  durationHint: 0,
};

export function getUpgradeCost(def: UpgradeDef, currentLevel: number): number {
  return def.baseCost + currentLevel * def.costStep;
}

export function getShipDef(id: ShipId): ShipDef {
  return SHIPS.find((s) => s.id === id) ?? SHIPS[0];
}

export function getStageDef(id: number): StageDef {
  if (id === ENDLESS_STAGE_ID) return ENDLESS_STAGE_DEF;
  return STAGES.find((s) => s.id === id) ?? STAGES[0];
}

export function getDifficultyDef(id: DifficultyId): DifficultyDef {
  return DIFFICULTIES.find((d) => d.id === id) ?? DIFFICULTIES[0];
}

export function getPilotCardDef(id: PilotCardId): PilotCardDef {
  return PILOT_CARDS.find((c) => c.id === id) ?? PILOT_CARDS[0];
}
