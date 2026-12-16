import {
  DIFFICULTIES,
  DRONES,
  ENDLESS_STAGE_ID,
  MAX_EQUIPPED_DRONES,
  PILOT_CARDS,
  SHIPS,
  STAGES,
  UPGRADES,
  getShipDef,
  getUpgradeCost,
  type DifficultyId,
  type DroneId,
  type EndlessScoreEntry,
  type PilotCardId,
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
    unlockedCards: [],
    endlessBestWave: 0,
    endlessScores: [],
    upgrades: {
      hull: 1,
      mainCannon: 1,
      wingCannons: 0,
      missiles: 0,
      teslaCoil: 0,
      rearFlak: 0,
      railgun: 0,
      afterburner: 0,
      magnet: 1,
      shield: 1,
      laser: 1,
      megaBomb: 1,
    },
    drones: { aegis: 0, flak: 0, salvage: 0 },
    equippedDrones: [],
    stageMedals: createDefaultStageMedals(),
    soundEnabled: true,
    musicEnabled: true,
    voiceEnabled: true,
    showFps: true,
    controlMode: 'follow',
    visualStyle: '3d',
  };
}

export function getMaxDroneSlots(save: SaveData): number {
  return getShipDef(save.selectedShip).maxDrones || MAX_EQUIPPED_DRONES;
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

    const unlockedCards = Array.isArray(parsed.unlockedCards)
      ? Array.from(
          new Set(
            parsed.unlockedCards.filter((id): id is PilotCardId =>
              PILOT_CARDS.some((c) => c.id === id)
            )
          )
        )
      : [];

    const endlessScores: EndlessScoreEntry[] = Array.isArray(parsed.endlessScores)
      ? parsed.endlessScores
          .filter(
            (e): e is EndlessScoreEntry =>
              Boolean(e) &&
              typeof e.score === 'number' &&
              typeof e.wave === 'number' &&
              SHIPS.some((s) => s.id === e.shipId)
          )
          .slice(0, 5)
      : [];

    const selectedShip: ShipId = SHIPS.some((s) => s.id === parsed.selectedShip)
      ? (parsed.selectedShip as ShipId)
      : 'vanguard';
    const maxSlots = getShipDef(selectedShip).maxDrones || MAX_EQUIPPED_DRONES;

    const drones: Record<DroneId, number> = { ...defaults.drones };
    if (parsed.drones && typeof parsed.drones === 'object') {
      for (const d of DRONES) {
        const raw = (parsed.drones as Partial<Record<DroneId, unknown>>)[d.id];
        if (typeof raw === 'number' && Number.isFinite(raw)) {
          drones[d.id] = Math.max(0, Math.min(d.maxLevel, Math.floor(raw)));
        }
      }
    }
    const equippedDrones: DroneId[] = Array.isArray(parsed.equippedDrones)
      ? Array.from(
          new Set(
            parsed.equippedDrones.filter(
              (id): id is DroneId => DRONES.some((d) => d.id === id) && drones[id as DroneId] > 0
            )
          )
        ).slice(0, maxSlots)
      : [];

    return {
      stars: typeof parsed.stars === 'number' && Number.isFinite(parsed.stars) ? Math.max(0, Math.floor(parsed.stars)) : defaults.stars,
      highScore: typeof parsed.highScore === 'number' ? Math.max(0, Math.floor(parsed.highScore)) : 0,
      selectedShip,
      unlockedShips: Array.isArray(parsed.unlockedShips) && parsed.unlockedShips.length > 0
        ? (parsed.unlockedShips.filter((id): id is ShipId => SHIPS.some((s) => s.id === id)))
        : ['vanguard'],
      unlockedCards,
      endlessBestWave:
        typeof parsed.endlessBestWave === 'number' && Number.isFinite(parsed.endlessBestWave)
          ? Math.max(0, Math.floor(parsed.endlessBestWave))
          : 0,
      endlessScores,
      upgrades: {
        ...defaults.upgrades,
        ...(parsed.upgrades ?? {}),
      },
      drones,
      equippedDrones,
      stageMedals: mergedMedals,
      soundEnabled: typeof parsed.soundEnabled === 'boolean' ? parsed.soundEnabled : true,
      musicEnabled: typeof parsed.musicEnabled === 'boolean' ? parsed.musicEnabled : true,
      voiceEnabled: typeof parsed.voiceEnabled === 'boolean' ? parsed.voiceEnabled : true,
      showFps: typeof parsed.showFps === 'boolean' ? parsed.showFps : true,
      controlMode: parsed.controlMode === 'drag' ? 'drag' : 'follow',
      visualStyle: parsed.visualStyle === 'pixel' ? 'pixel' : '3d',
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
  if (stageId === ENDLESS_STAGE_ID) return true;
  const stage = STAGES.find((s) => s.id === stageId);
  if (!stage) return false;
  return getTotalMedals(save) >= stage.requiredMedals;
}

export function isDifficultyUnlocked(
  save: SaveData,
  stageId: number,
  difficulty: DifficultyId
): boolean {
  if (stageId === ENDLESS_STAGE_ID) return difficulty === 'normal';
  if (difficulty === 'normal') return true;
  const record = save.stageMedals[stageId];
  if (!record) return false;
  if (difficulty === 'hard') return countMedals(record.normal) >= 2;
  return countMedals(record.hard) >= 3 || countMedals(record.normal) === 4;
}

export function hasCard(save: SaveData, cardId: PilotCardId): boolean {
  return save.unlockedCards.includes(cardId);
}

export function unlockRandomCard(save: SaveData): PilotCardId | null {
  const locked = PILOT_CARDS.filter((c) => !save.unlockedCards.includes(c.id));
  if (locked.length === 0) return null;
  const pick = locked[Math.floor(Math.random() * locked.length)];
  save.unlockedCards.push(pick.id);
  persistSave(save);
  return pick.id;
}

export function recordEndlessRun(
  save: SaveData,
  score: number,
  wave: number,
  shipId: ShipId
): boolean {
  const prevBest = save.endlessScores[0]?.score ?? 0;
  if (wave > save.endlessBestWave) {
    save.endlessBestWave = wave;
  }
  const entry: EndlessScoreEntry = {
    score: Math.floor(score),
    wave,
    shipId,
    date: new Date().toISOString().slice(0, 10),
  };
  save.endlessScores = [...save.endlessScores, entry]
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);
  persistSave(save);
  return entry.score > prevBest;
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

/** Star cost for the next level of a drone, or null when maxed. */
export function getDroneNextCost(save: SaveData, id: DroneId): number | null {
  const def = DRONES.find((d) => d.id === id);
  if (!def) return null;
  const lvl = save.drones[id] ?? 0;
  if (lvl >= def.maxLevel) return null;
  return def.levelCosts[lvl];
}

/** Buys (Lv.0 -> 1) or upgrades a wingman drone. Newly bought drones auto-equip if a slot is free. */
export function buyDroneLevel(save: SaveData, id: DroneId): boolean {
  const cost = getDroneNextCost(save, id);
  if (cost === null || save.stars < cost) return false;
  const wasOwned = save.drones[id] > 0;
  save.stars -= cost;
  save.drones[id] = save.drones[id] + 1;
  const maxSlots = getMaxDroneSlots(save);
  if (!wasOwned && save.equippedDrones.length < maxSlots && !save.equippedDrones.includes(id)) {
    save.equippedDrones.push(id);
  }
  persistSave(save);
  return true;
}

/**
 * Toggles a drone in the wingman loadout. When all slots are full, equipping a new drone
 * replaces the oldest equipped one so the player never hits a dead end.
 */
export function toggleDroneEquip(save: SaveData, id: DroneId): 'equipped' | 'unequipped' | 'locked' {
  if ((save.drones[id] ?? 0) <= 0) return 'locked';
  const idx = save.equippedDrones.indexOf(id);
  if (idx !== -1) {
    save.equippedDrones.splice(idx, 1);
    persistSave(save);
    return 'unequipped';
  }
  const maxSlots = getMaxDroneSlots(save);
  while (save.equippedDrones.length >= maxSlots) {
    save.equippedDrones.shift();
  }
  save.equippedDrones.push(id);
  persistSave(save);
  return 'equipped';
}

export function unlockOrSelectShip(save: SaveData, shipId: ShipId): 'selected' | 'unlocked' | 'locked' {
  const clampDrones = () => {
    const maxSlots = getMaxDroneSlots(save);
    if (save.equippedDrones.length > maxSlots) {
      save.equippedDrones = save.equippedDrones.slice(0, maxSlots);
    }
  };
  if (save.unlockedShips.includes(shipId)) {
    save.selectedShip = shipId;
    clampDrones();
    persistSave(save);
    return 'selected';
  }
  const ship = getShipDef(shipId);
  const totalMedals = getTotalMedals(save);
  if (totalMedals >= ship.medalUnlock) {
    save.unlockedShips.push(shipId);
    save.selectedShip = shipId;
    clampDrones();
    persistSave(save);
    return 'unlocked';
  }
  if (save.stars >= ship.starCost) {
    save.stars -= ship.starCost;
    save.unlockedShips.push(shipId);
    save.selectedShip = shipId;
    clampDrones();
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
  teslaLevel: number;
  teslaDamage: number;
  teslaJumps: number;
  teslaInterval: number;
  rearFlakLevel: number;
  rearFlakDamage: number;
  rearFlakCount: number;
  rearFlakInterval: number;
  railgunLevel: number;
  railgunDamage: number;
  railgunInterval: number;
  afterburnerLevel: number;
  dashCooldown: number;
  maxDrones: number;
  magnetRadius: number;
  shieldDuration: number;
  shieldCharges: number;
  laserDuration: number;
  laserDps: number;
  laserCharges: number;
  bombDamage: number;
  bombCharges: number;
  // Pilot Card passive multipliers & perks
  starValueMult: number;
  critChance: number;
  bossDamageMult: number;
  overdriveDurationMult: number;
  hasAutoShield: boolean;
  hasSalvageRepair: boolean;
}

export function computePlayerStats(save: SaveData): ComputedPlayerStats {
  const ship = getShipDef(save.selectedShip);
  const u = save.upgrades;
  const maxHp = Math.round((100 + (u.hull - 1) * 35) * ship.hullMult);
  const mainBarrels = u.mainCannon >= 5 ? 4 : u.mainCannon >= 3 ? 3 : 2;
  const mainDamage = (10 + (u.mainCannon - 1) * 4) * ship.damageMult;
  const mainFireInterval = Math.max(0.08, (0.175 - (u.mainCannon - 1) * 0.011) / ship.fireRateMult);
  const valkyrieEnergyMult = ship.id === 'valkyrie' ? 0.78 : 1.0;

  const extra = hasCard(save, 'extraCharge') ? 1 : 0;
  const magnetCardMult = hasCard(save, 'magnetCore') ? 1.35 : 1.0;
  const teslaLvl = u.teslaCoil ?? 0;
  const rearLvl = u.rearFlak ?? 0;
  const railLvl = u.railgun ?? 0;
  const dashLvl = u.afterburner ?? 0;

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
    teslaLevel: teslaLvl,
    teslaDamage: (16 + teslaLvl * 8) * ship.damageMult,
    teslaJumps: 2 + Math.floor(teslaLvl / 2),
    teslaInterval: Math.max(0.65, (1.9 - teslaLvl * 0.22) * valkyrieEnergyMult),
    rearFlakLevel: rearLvl,
    rearFlakDamage: (8 + rearLvl * 4) * ship.damageMult,
    rearFlakCount: rearLvl >= 4 ? 4 : rearLvl >= 2 ? 3 : 2,
    rearFlakInterval: Math.max(0.28, 0.64 - rearLvl * 0.065),
    railgunLevel: railLvl,
    railgunDamage: (38 + railLvl * 18) * ship.damageMult,
    railgunInterval: Math.max(0.95, (2.75 - railLvl * 0.3) * valkyrieEnergyMult),
    afterburnerLevel: dashLvl,
    dashCooldown: Math.max(2.2, 5.4 - Math.max(0, dashLvl - 1) * 0.75),
    maxDrones: ship.maxDrones || MAX_EQUIPPED_DRONES,
    magnetRadius: (3.2 + (u.magnet - 1) * 1.15) * ship.magnetMult * magnetCardMult,
    shieldDuration: 4.5 + (u.shield - 1) * 1.1,
    shieldCharges: 1 + Math.floor(u.shield / 2) + extra,
    laserDuration: 2.8 + (u.laser - 1) * 0.6,
    laserDps: (95 + (u.laser - 1) * 42) * ship.damageMult,
    laserCharges: 1 + Math.floor(u.laser / 2) + extra,
    bombDamage: (140 + (u.megaBomb - 1) * 65) * ship.damageMult,
    bombCharges: 1 + Math.floor(u.megaBomb / 2) + extra,
    starValueMult: hasCard(save, 'starGreed') ? 1.25 : 1.0,
    critChance: hasCard(save, 'critPlasma') ? 0.2 : 0,
    bossDamageMult: hasCard(save, 'bossSlayer') ? 1.2 : 1.0,
    overdriveDurationMult: hasCard(save, 'overdriveExt') ? 1.45 : 1.0,
    hasAutoShield: hasCard(save, 'autoShield'),
    hasSalvageRepair: hasCard(save, 'salvageRepair'),
  };
}
