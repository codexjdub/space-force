import { DRONE_TUNING, type DroneId, type SaveData } from '../types';

/**
 * Engine-agnostic wingman drone runtime shared by the 3D Sci-Fi and Pixel 32-Bit engines.
 * Deliberately free of Three.js so the Pixel engine bundle stays lightweight.
 */
export interface DroneUnit {
  id: DroneId;
  level: number;
  slot: number;
  x: number;
  z: number;
  /** Aegis: remaining recharge time before the next bullet can be blocked. */
  cooldown: number;
  /** Flak: time until next volley. */
  fireTimer: number;
  /** 0..1 visual pulse when the drone blocks, fires, or collects. */
  flash: number;
}

export const DRONE_ORBIT_RADIUS = 1.85;
const ORBIT_SPEED = 1.9;
const ORBIT_Z_SQUASH = 0.72;

export function droneLoadoutKey(save: SaveData): string {
  return save.equippedDrones.map((id) => `${id}:${save.drones[id] ?? 0}`).join('|');
}

export function buildDroneSquad(save: SaveData, originX: number, originZ: number): DroneUnit[] {
  return save.equippedDrones
    .filter((id) => (save.drones[id] ?? 0) > 0)
    .map((id, slot) => ({
      id,
      level: save.drones[id],
      slot,
      x: originX + (slot === 0 ? -DRONE_ORBIT_RADIUS : DRONE_ORBIT_RADIUS),
      z: originZ,
      cooldown: 0,
      fireTimer: 0.6 + slot * 0.25,
      flash: 0,
    }));
}

/** Orbits drones around the ship (opposite each other when two are equipped) with a slight follow lag. */
export function updateDroneFormation(
  drones: DroneUnit[],
  shipX: number,
  shipZ: number,
  time: number,
  dt: number
): void {
  const count = drones.length;
  const follow = Math.min(1, dt * 12);
  for (const d of drones) {
    const a = time * ORBIT_SPEED + (count > 1 ? (d.slot / count) * Math.PI * 2 : 0);
    const tx = shipX + Math.cos(a) * DRONE_ORBIT_RADIUS;
    const tz = shipZ + Math.sin(a) * DRONE_ORBIT_RADIUS * ORBIT_Z_SQUASH;
    d.x += (tx - d.x) * follow;
    d.z += (tz - d.z) * follow;
    if (d.cooldown > 0) d.cooldown = Math.max(0, d.cooldown - dt);
    if (d.flash > 0) d.flash = Math.max(0, d.flash - dt * 3.2);
  }
}

/** Returns true (and starts recharge) if an Aegis drone intercepts an enemy bullet at (bx, bz). */
export function tryAegisBlock(drones: DroneUnit[], bx: number, bz: number, bulletRadius: number): DroneUnit | null {
  for (const d of drones) {
    if (d.id !== 'aegis' || d.cooldown > 0) continue;
    const r = DRONE_TUNING.aegis.blockRadius[d.level - 1] + bulletRadius;
    if (Math.hypot(bx - d.x, bz - d.z) <= r) {
      d.cooldown = DRONE_TUNING.aegis.cooldown[d.level - 1];
      d.flash = 1;
      return d;
    }
  }
  return null;
}

/** Ticks a Flak drone's gun; returns true when it should fire a volley this frame. */
export function tickFlakDrone(d: DroneUnit, dt: number): boolean {
  if (d.id !== 'flak') return false;
  d.fireTimer -= dt;
  if (d.fireTimer <= 0) {
    d.fireTimer = DRONE_TUNING.flak.interval[d.level - 1];
    d.flash = 1;
    return true;
  }
  return false;
}

export function getFlakDamage(d: DroneUnit): number {
  return DRONE_TUNING.flak.damage[d.level - 1];
}

/**
 * Salvage drone interaction for a star at (sx, sz).
 * 'collect' = scooped up on contact, 'pull' = magnetize toward the ship, null = untouched.
 */
export function salvageStarCheck(drones: DroneUnit[], sx: number, sz: number): 'collect' | 'pull' | null {
  let result: 'collect' | 'pull' | null = null;
  for (const d of drones) {
    if (d.id !== 'salvage') continue;
    const dist = Math.hypot(sx - d.x, sz - d.z);
    if (dist <= DRONE_TUNING.salvage.collectRadius[d.level - 1]) {
      d.flash = 1;
      return 'collect';
    }
    if (dist <= DRONE_TUNING.salvage.pullRadius[d.level - 1]) result = 'pull';
  }
  return result;
}
