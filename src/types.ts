export type UpgradeKey =
  | 'hull'
  | 'mainCannon'
  | 'wingCannons'
  | 'missiles'
  | 'magnet'
  | 'shield'
  | 'laser'
  | 'megaBomb';

export type ShipId = 'vanguard' | 'aegis' | 'spectre';

export type DifficultyId = 'normal' | 'hard' | 'insane';

export type ControlMode = 'follow' | 'drag';

export type VisualStyle = '3d' | 'pixel' | 'neon';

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
  theme: 'shipyard' | 'asteroids' | 'dreadnought';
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
  upgrades: Record<UpgradeKey, number>;
  stageMedals: Record<number, Record<DifficultyId, StageMedals>>;
  soundEnabled: boolean;
  musicEnabled: boolean;
  controlMode: ControlMode;
  visualStyle: VisualStyle;
}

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
    primaryColor: 0x1e293b,
    accentColor: 0x059669,
    emissiveColor: 0x34d399,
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
];

export function getUpgradeCost(def: UpgradeDef, currentLevel: number): number {
  return def.baseCost + currentLevel * def.costStep;
}

export function getShipDef(id: ShipId): ShipDef {
  return SHIPS.find((s) => s.id === id) ?? SHIPS[0];
}

export function getStageDef(id: number): StageDef {
  return STAGES.find((s) => s.id === id) ?? STAGES[0];
}

export function getDifficultyDef(id: DifficultyId): DifficultyDef {
  return DIFFICULTIES.find((d) => d.id === id) ?? DIFFICULTIES[0];
}
