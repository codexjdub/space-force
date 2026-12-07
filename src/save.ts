import {
  DIFFICULTIES,
  SHIPS,
  STAGES,
  UPGRADES,
  getShipDef,
  getUpgradeCost,
  type DifficultyId,
  type SaveData,
  type ShipId,
  type StageMedals,
  type UpgradeKey,
} from './types';

const STORAGE_KEY = 'space_force_save_v1';

function emptyMedals(): StageMedals {
  return {
    destroy70: false,
    destroy100: false,
    rescueAll: false,
    untouched: false,
  };
}

function createDefaultStageMedals(): Record<number, Record<DifficultyId, StageMedals>> {
  const map: Record<number, Record<DifficultyId, StageMedals>> = {};
  for (const stage of STAGES) {
    map[stage.id] = {
      normal: emptyMedals(),
      hard: emptyMedals(),
      insane: emptyMedals(),
    };
  }
  return map;
}

export function createDefaultSave(): SaveData {
  return {
    stars: 120, // small starter grant so players can try an upgrade right away or save up
    highScore: 0,
    selectedShip: 'vanguard',
    unlockedShips: ['vanguard'],
    upgrades: {
      hull: 1,
      mainCannon: 1,
      wingCannons: 0,
      missiles: 0,
      magnet: 1,
      shield: 1,
      laser: 1,
      megaBomb: 1,
    },
    stageMedals: createDefaultStageMedals(),
    soundEnabled: true,
    musicEnabled: true,
    controlMode: 'follow',
    visualStyle: '3d',
  };
}

export function loadSave(): SaveData {
  const defaults = createDefaultSave();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    const mergedMedals = createDefaultStageMedals();
    if (parsed.stageMedals) {
      for (const stage of STAGES) {
        const sData = parsed.stageMedals[stage.id];
        if (!sData) continue;
        for (const diff of DIFFICULTIES) {
          if (sData[diff.id]) {
            mergedMedals[stage.id][diff.id] = {
              destroy70: Boolean(sData[diff.id].destroy70),
              destroy100: Boolean(sData[diff.id].destroy100),
              rescueAll: Boolean(sData[diff.id].rescueAll),
              untouched: Boolean(sData[diff.id].untouched),
            };
          }
        }
      }
    }

    return {
      stars: typeof parsed.stars === 'number' && Number.isFinite(parsed.stars) ? Math.max(0, Math.floor(parsed.stars)) : defaults.stars,
      highScore: typeof parsed.highScore === 'number' ? Math.max(0, Math.floor(parsed.highScore)) : 0,
      selectedShip: SHIPS.some((s) => s.id === parsed.selectedShip) ? (parsed.selectedShip as ShipId) : 'vanguard',
      unlockedShips: Array.isArray(parsed.unlockedShips) && parsed.unlockedShips.length > 0
        ? (parsed.unlockedShips.filter((id): id is ShipId => SHIPS.some((s) => s.id === id)))
        : ['vanguard'],
      upgrades: {
        ...defaults.upgrades,
        ...(parsed.upgrades ?? {}),
      },
      stageMedals: mergedMedals,
      soundEnabled: typeof parsed.soundEnabled === 'boolean' ? parsed.soundEnabled : true,
      musicEnabled: typeof parsed.musicEnabled === 'boolean' ? parsed.musicEnabled : true,
      controlMode: parsed.controlMode === 'drag' ? 'drag' : 'follow',
      visualStyle:
        parsed.visualStyle === 'pixel' || parsed.visualStyle === 'neon'
          ? parsed.visualStyle
          : '3d',
    };
  } catch {
    return defaults;
  }
}

export function persistSave(data: SaveData): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // ignore quota errors
  }
}

export function countMedals(medals: StageMedals): number {
  return (
    (medals.destroy70 ? 1 : 0) +
    (medals.destroy100 ? 1 : 0) +
    (medals.rescueAll ? 1 : 0) +
    (medals.untouched ? 1 : 0)
  );
}

export function getTotalMedals(save: SaveData): number {
  let total = 0;
  for (const stage of STAGES) {
    const record = save.stageMedals[stage.id];
    if (!record) continue;
    for (const diff of DIFFICULTIES) {
      total += countMedals(record[diff.id]);
    }
  }
  return total;
}

export function getStageTotalMedals(save: SaveData, stageId: number): number {
  const record = save.stageMedals[stageId];
  if (!record) return 0;
  return (
    countMedals(record.normal) +
    countMedals(record.hard) +
    countMedals(record.insane)
  );
}

export function isStageUnlocked(save: SaveData, stageId: number): boolean {
  const stage = STAGES.find((s) => s.id === stageId);
  if (!stage) return false;
  return getTotalMedals(save) >= stage.requiredMedals;
}

export function isDifficultyUnlocked(
  save: SaveData,
  stageId: number,
  difficulty: DifficultyId
): boolean {
  if (difficulty === 'normal') return true;
  const record = save.stageMedals[stageId];
  if (!record) return false;
  if (difficulty === 'hard') return countMedals(record.normal) >= 2;
  return countMedals(record.hard) >= 3 || countMedals(record.normal) === 4;
}

export function buyUpgrade(save: SaveData, key: UpgradeKey): boolean {
  const def = UPGRADES.find((u) => u.key === key);
  if (!def) return false;
  const current = save.upgrades[key];
  if (current >= def.maxLevel) return false;
  const cost = getUpgradeCost(def, current);
  if (save.stars < cost) return false;
  save.stars -= cost;
  save.upgrades[key] = current + 1;
  persistSave(save);
  return true;
}

export function unlockOrSelectShip(save: SaveData, shipId: ShipId): 'selected' | 'unlocked' | 'locked' {
  if (save.unlockedShips.includes(shipId)) {
    save.selectedShip = shipId;
    persistSave(save);
    return 'selected';
  }
  const ship = getShipDef(shipId);
  const totalMedals = getTotalMedals(save);
  if (totalMedals >= ship.medalUnlock) {
    save.unlockedShips.push(shipId);
    save.selectedShip = shipId;
    persistSave(save);
    return 'unlocked';
  }
  if (save.stars >= ship.starCost) {
    save.stars -= ship.starCost;
    save.unlockedShips.push(shipId);
    save.selectedShip = shipId;
    persistSave(save);
    return 'unlocked';
  }
  return 'locked';
}

export function checkMedalShipUnlocks(save: SaveData): ShipId[] {
  const totalMedals = getTotalMedals(save);
  const unlockedNow: ShipId[] = [];
  for (const ship of SHIPS) {
    if (!save.unlockedShips.includes(ship.id) && ship.medalUnlock > 0 && totalMedals >= ship.medalUnlock) {
      save.unlockedShips.push(ship.id);
      unlockedNow.push(ship.id);
    }
  }
  if (unlockedNow.length > 0) {
    persistSave(save);
  }
  return unlockedNow;
}

export interface ComputedPlayerStats {
  maxHp: number;
  speed: number;
  mainDamage: number;
  mainFireInterval: number;
  mainBarrels: number;
  wingLevel: number;
  wingDamage: number;
  missileLevel: number;
  missileDamage: number;
  missileInterval: number;
  missileCount: number;
  magnetRadius: number;
  shieldDuration: number;
  shieldCharges: number;
  laserDuration: number;
  laserDps: number;
  laserCharges: number;
  bombDamage: number;
  bombCharges: number;
}

export function computePlayerStats(save: SaveData): ComputedPlayerStats {
  const ship = getShipDef(save.selectedShip);
  const u = save.upgrades;
  const maxHp = Math.round((100 + (u.hull - 1) * 35) * ship.hullMult);
  const mainBarrels = u.mainCannon >= 5 ? 4 : u.mainCannon >= 3 ? 3 : 2;
  const mainDamage = (10 + (u.mainCannon - 1) * 4) * ship.damageMult;
  const mainFireInterval = Math.max(0.085, (0.175 - (u.mainCannon - 1) * 0.011) / ship.fireRateMult);

  return {
    maxHp,
    speed: 14.8 * ship.speedMult,
    mainDamage,
    mainFireInterval,
    mainBarrels,
    wingLevel: u.wingCannons,
    wingDamage: (6 + u.wingCannons * 3) * ship.damageMult,
    missileLevel: u.missiles,
    missileDamage: (26 + u.missiles * 10) * ship.damageMult,
    missileInterval: Math.max(0.75, 1.85 - u.missiles * 0.2),
    missileCount: u.missiles >= 4 ? 2 : 1,
    magnetRadius: (3.2 + (u.magnet - 1) * 1.15) * ship.magnetMult,
    shieldDuration: 4.5 + (u.shield - 1) * 1.1,
    shieldCharges: 1 + Math.floor(u.shield / 2),
    laserDuration: 2.8 + (u.laser - 1) * 0.6,
    laserDps: (95 + (u.laser - 1) * 42) * ship.damageMult,
    laserCharges: 1 + Math.floor(u.laser / 2),
    bombDamage: (140 + (u.megaBomb - 1) * 65) * ship.damageMult,
    bombCharges: 1 + Math.floor(u.megaBomb / 2),
  };
}
