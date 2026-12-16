import type { HazardKind } from '../types';
import type { EnemyKind } from './models';

export type MovementPattern = 'straight' | 'sine' | 'swoopLeft' | 'swoopRight' | 'hover' | 'lunge';

export interface WaveSpawnEvent {
  time: number;
  type: 'squad' | 'enemy' | 'astronaut' | 'hazard' | 'boss';
  // For enemy / squad
  enemyKind?: EnemyKind;
  count?: number;
  spacing?: number;
  startX?: number;
  spreadX?: number;
  pattern?: MovementPattern;
  speed?: number;
  hpMult?: number;
  // For astronaut
  astronautX?: number;
  // For environmental hazard
  hazardKind?: HazardKind;
  hazardX?: number;
  hazardWidth?: number;
}

export interface StageScript {
  stageId: number;
  events: WaveSpawnEvent[];
  bossSpawnTime: number;
}

export function buildStageScript(stageId: number): StageScript {
  if (stageId === 1) {
    // STAGE 1: ORBITAL SHIPYARD (Laser Gates + Kamikaze Swarmers + Sector Ace + Golden Convoy)
    const events: WaveSpawnEvent[] = [
      { time: 1.4, type: 'squad', enemyKind: 'scout', count: 5, spacing: 0.42, startX: -5.5, pattern: 'swoopRight', speed: 6.2 },
      { time: 5.0, type: 'squad', enemyKind: 'scout', count: 5, spacing: 0.42, startX: 5.5, pattern: 'swoopLeft', speed: 6.2 },
      { time: 7.4, type: 'hazard', hazardKind: 'laserGate', hazardX: -2.0, hazardWidth: 4.8 },
      { time: 8.6, type: 'astronaut', astronautX: -3.5 },
      { time: 9.8, type: 'enemy', enemyKind: 'turret', startX: -6.2, pattern: 'straight', speed: 3.1 },
      { time: 10.8, type: 'enemy', enemyKind: 'turret', startX: 6.2, pattern: 'straight', speed: 3.1 },
      { time: 13.0, type: 'squad', enemyKind: 'interceptor', count: 3, spacing: 0.8, startX: 0, spreadX: 3.8, pattern: 'sine', speed: 5.2 },
      { time: 16.5, type: 'squad', enemyKind: 'kamikaze', count: 3, spacing: 0.55, startX: -4.2, spreadX: 4.2, pattern: 'straight', speed: 5.4 },
      { time: 18.2, type: 'astronaut', astronautX: 4.4 },
      { time: 19.6, type: 'enemy', enemyKind: 'frigate', startX: 0, pattern: 'hover', speed: 3.6 },
      { time: 21.0, type: 'squad', enemyKind: 'scout', count: 4, spacing: 0.4, startX: -6.4, pattern: 'sine', speed: 6.4 },
      { time: 24.8, type: 'enemy', enemyKind: 'cargo', startX: -7.5, pattern: 'straight', speed: 4.0 },
      { time: 26.8, type: 'astronaut', astronautX: 0.5 },
      // Mid-Stage Sector Ace Mini-Boss!
      { time: 28.5, type: 'enemy', enemyKind: 'miniboss', startX: 0, pattern: 'hover', speed: 3.6, hpMult: 1.0 },
      { time: 34.0, type: 'hazard', hazardKind: 'laserGate', hazardX: 2.2, hazardWidth: 5.0 },
      { time: 36.2, type: 'enemy', enemyKind: 'splitter', startX: -3.4, pattern: 'sine', speed: 3.9 },
      { time: 37.2, type: 'enemy', enemyKind: 'splitter', startX: 3.4, pattern: 'sine', speed: 3.9 },
      { time: 38.6, type: 'astronaut', astronautX: -5.2 },
      { time: 41.0, type: 'enemy', enemyKind: 'frigate', startX: -4.2, pattern: 'hover', speed: 3.4 },
      { time: 42.2, type: 'enemy', enemyKind: 'frigate', startX: 4.2, pattern: 'hover', speed: 3.4 },
      { time: 45.8, type: 'squad', enemyKind: 'kamikaze', count: 4, spacing: 0.45, startX: 5.2, spreadX: -3.2, pattern: 'straight', speed: 5.8 },
      { time: 49.5, type: 'astronaut', astronautX: 3.2 },
      { time: 51.0, type: 'squad', enemyKind: 'interceptor', count: 3, spacing: 0.6, startX: 0, spreadX: 4.2, pattern: 'sine', speed: 5.6 },
      { time: 56.5, type: 'boss' },
    ];
    return { stageId: 1, events, bossSpawnTime: 56.5 };
  }

  if (stageId === 2) {
    // STAGE 2: HELIOS ASTEROID BELT (Asteroid Ore Walls + Splitters + Stealth Bombers + Sector Ace)
    const events: WaveSpawnEvent[] = [
      { time: 1.4, type: 'squad', enemyKind: 'scout', count: 6, spacing: 0.36, startX: -6.0, pattern: 'swoopRight', speed: 6.8 },
      { time: 4.2, type: 'hazard', hazardKind: 'asteroidWall', hazardX: -4.2 },
      { time: 4.6, type: 'hazard', hazardKind: 'asteroidWall', hazardX: 0.4 },
      { time: 5.0, type: 'hazard', hazardKind: 'asteroidWall', hazardX: 4.6 },
      { time: 7.5, type: 'astronaut', astronautX: 4.8 },
      { time: 8.8, type: 'squad', enemyKind: 'interceptor', count: 4, spacing: 0.58, startX: 5.5, pattern: 'swoopLeft', speed: 5.8 },
      { time: 12.6, type: 'enemy', enemyKind: 'splitter', startX: -4.4, pattern: 'sine', speed: 4.0, hpMult: 1.1 },
      { time: 13.6, type: 'enemy', enemyKind: 'splitter', startX: 4.4, pattern: 'sine', speed: 4.0, hpMult: 1.1 },
      { time: 15.2, type: 'enemy', enemyKind: 'bomber', startX: 0, pattern: 'sine', speed: 3.8, hpMult: 1.1 },
      { time: 17.5, type: 'astronaut', astronautX: -4.6 },
      { time: 19.0, type: 'enemy', enemyKind: 'frigate', startX: -3.5, pattern: 'hover', speed: 3.8, hpMult: 1.15 },
      { time: 20.4, type: 'squad', enemyKind: 'kamikaze', count: 4, spacing: 0.45, startX: 5.6, spreadX: -3.5, pattern: 'straight', speed: 6.0 },
      { time: 24.4, type: 'hazard', hazardKind: 'asteroidWall', hazardX: -5.0 },
      { time: 25.0, type: 'hazard', hazardKind: 'asteroidWall', hazardX: -1.4 },
      { time: 25.6, type: 'hazard', hazardKind: 'asteroidWall', hazardX: 3.2 },
      { time: 27.6, type: 'enemy', enemyKind: 'cargo', startX: 7.5, pattern: 'straight', speed: 4.1 },
      { time: 29.0, type: 'astronaut', astronautX: 0.2 },
      // Mid-Stage Sector Ace Mini-Boss
      { time: 30.8, type: 'enemy', enemyKind: 'miniboss', startX: 0, pattern: 'hover', speed: 3.7, hpMult: 1.18 },
      { time: 37.2, type: 'enemy', enemyKind: 'beamCruiser', startX: -4.0, pattern: 'hover', speed: 3.5, hpMult: 1.15 },
      { time: 38.4, type: 'enemy', enemyKind: 'turret', startX: 5.8, pattern: 'straight', speed: 3.5 },
      { time: 40.0, type: 'astronaut', astronautX: -5.0 },
      { time: 42.5, type: 'squad', enemyKind: 'scout', count: 6, spacing: 0.34, startX: -6.0, pattern: 'swoopRight', speed: 7.2 },
      { time: 45.2, type: 'enemy', enemyKind: 'bomber', startX: -4.2, pattern: 'sine', speed: 4.0, hpMult: 1.18 },
      { time: 46.0, type: 'enemy', enemyKind: 'bomber', startX: 4.2, pattern: 'sine', speed: 4.0, hpMult: 1.18 },
      { time: 49.5, type: 'enemy', enemyKind: 'frigate', startX: -4.5, pattern: 'hover', speed: 3.6, hpMult: 1.2 },
      { time: 50.4, type: 'enemy', enemyKind: 'splitter', startX: 4.2, pattern: 'sine', speed: 4.1, hpMult: 1.2 },
      { time: 54.0, type: 'astronaut', astronautX: 3.6 },
      { time: 56.0, type: 'squad', enemyKind: 'interceptor', count: 3, spacing: 0.6, startX: 0, spreadX: 4.4, pattern: 'sine', speed: 6.0 },
      { time: 61.5, type: 'boss' },
    ];
    return { stageId: 2, events, bossSpawnTime: 61.5 };
  }

  if (stageId === 3) {
    // STAGE 3: IRON DREADNOUGHT CORE (Laser Gates + Beam Cruisers + Kamikazes + Sector Ace)
    const events: WaveSpawnEvent[] = [
      { time: 1.3, type: 'squad', enemyKind: 'interceptor', count: 4, spacing: 0.5, startX: -5.5, pattern: 'swoopRight', speed: 6.2 },
      { time: 4.5, type: 'squad', enemyKind: 'kamikaze', count: 4, spacing: 0.42, startX: 5.4, spreadX: -3.4, pattern: 'straight', speed: 6.4 },
      { time: 5.4, type: 'enemy', enemyKind: 'turret', startX: -6.5, pattern: 'straight', speed: 3.6, hpMult: 1.25 },
      { time: 5.4, type: 'enemy', enemyKind: 'turret', startX: 6.5, pattern: 'straight', speed: 3.6, hpMult: 1.25 },
      { time: 7.5, type: 'astronaut', astronautX: 0 },
      { time: 8.8, type: 'hazard', hazardKind: 'laserGate', hazardX: -2.4, hazardWidth: 5.0 },
      { time: 10.2, type: 'enemy', enemyKind: 'beamCruiser', startX: 3.6, pattern: 'hover', speed: 3.6, hpMult: 1.25 },
      { time: 12.6, type: 'enemy', enemyKind: 'frigate', startX: -3.4, pattern: 'hover', speed: 3.8, hpMult: 1.35 },
      { time: 14.2, type: 'enemy', enemyKind: 'mine', startX: -5.4, pattern: 'lunge', speed: 5.0 },
      { time: 14.8, type: 'enemy', enemyKind: 'mine', startX: 5.4, pattern: 'lunge', speed: 5.0 },
      { time: 18.5, type: 'astronaut', astronautX: -4.8 },
      { time: 20.0, type: 'squad', enemyKind: 'interceptor', count: 5, spacing: 0.52, startX: 0, spreadX: 3.2, pattern: 'sine', speed: 6.2 },
      { time: 24.4, type: 'enemy', enemyKind: 'bomber', startX: -4.4, pattern: 'sine', speed: 4.1, hpMult: 1.25 },
      { time: 25.2, type: 'enemy', enemyKind: 'splitter', startX: 4.4, pattern: 'sine', speed: 4.2, hpMult: 1.25 },
      { time: 27.2, type: 'enemy', enemyKind: 'cargo', startX: -7.5, pattern: 'straight', speed: 4.2 },
      { time: 29.0, type: 'astronaut', astronautX: 4.8 },
      // Mid-Stage Sector Ace Mini-Boss
      { time: 31.2, type: 'enemy', enemyKind: 'miniboss', startX: 0, pattern: 'hover', speed: 3.8, hpMult: 1.32 },
      { time: 37.5, type: 'hazard', hazardKind: 'laserGate', hazardX: 2.2, hazardWidth: 5.2 },
      { time: 39.2, type: 'squad', enemyKind: 'kamikaze', count: 5, spacing: 0.38, startX: -5.8, spreadX: 3.0, pattern: 'straight', speed: 6.6 },
      { time: 41.4, type: 'astronaut', astronautX: -3.2 },
      { time: 43.0, type: 'enemy', enemyKind: 'beamCruiser', startX: -4.4, pattern: 'hover', speed: 3.5, hpMult: 1.3 },
      { time: 43.8, type: 'enemy', enemyKind: 'beamCruiser', startX: 4.4, pattern: 'hover', speed: 3.5, hpMult: 1.3 },
      { time: 47.2, type: 'squad', enemyKind: 'interceptor', count: 5, spacing: 0.48, startX: 5.5, pattern: 'swoopLeft', speed: 6.4 },
      { time: 51.8, type: 'enemy', enemyKind: 'frigate', startX: 0, pattern: 'hover', speed: 3.4, hpMult: 1.45 },
      { time: 53.0, type: 'enemy', enemyKind: 'splitter', startX: -5.2, pattern: 'sine', speed: 4.2, hpMult: 1.3 },
      { time: 53.0, type: 'enemy', enemyKind: 'splitter', startX: 5.2, pattern: 'sine', speed: 4.2, hpMult: 1.3 },
      { time: 56.5, type: 'astronaut', astronautX: 3.8 },
      { time: 58.2, type: 'squad', enemyKind: 'scout', count: 6, spacing: 0.34, startX: -5.8, pattern: 'sine', speed: 7.4 },
      { time: 64.5, type: 'boss' },
    ];
    return { stageId: 3, events, bossSpawnTime: 64.5 };
  }

  if (stageId === 4) {
    // STAGE 4: SOLAR FLARE REFINERY (Plasma Vents + Beam Cruisers + Rail Snipers + Shielded Cruisers)
    const events: WaveSpawnEvent[] = [
      { time: 1.4, type: 'squad', enemyKind: 'scout', count: 6, spacing: 0.35, startX: -6.0, pattern: 'swoopRight', speed: 7.2 },
      { time: 4.4, type: 'enemy', enemyKind: 'sniper', startX: -4.2, pattern: 'hover', speed: 4.2, hpMult: 1.2 },
      { time: 5.0, type: 'enemy', enemyKind: 'sniper', startX: 4.2, pattern: 'hover', speed: 4.2, hpMult: 1.2 },
      { time: 7.0, type: 'hazard', hazardKind: 'plasmaVent', hazardX: -3.2 },
      { time: 7.6, type: 'hazard', hazardKind: 'plasmaVent', hazardX: 3.2 },
      { time: 8.8, type: 'astronaut', astronautX: 3.6 },
      { time: 10.2, type: 'enemy', enemyKind: 'shielded', startX: 0, pattern: 'hover', speed: 3.3, hpMult: 1.25 },
      { time: 12.2, type: 'squad', enemyKind: 'kamikaze', count: 4, spacing: 0.42, startX: 5.8, spreadX: -3.6, pattern: 'straight', speed: 6.6 },
      { time: 17.5, type: 'enemy', enemyKind: 'beamCruiser', startX: -4.5, pattern: 'hover', speed: 3.5, hpMult: 1.3 },
      { time: 18.2, type: 'enemy', enemyKind: 'bomber', startX: 4.5, pattern: 'sine', speed: 4.2, hpMult: 1.3 },
      { time: 20.5, type: 'astronaut', astronautX: -4.5 },
      { time: 22.0, type: 'squad', enemyKind: 'scout', count: 7, spacing: 0.32, startX: 6.2, pattern: 'sine', speed: 7.6 },
      { time: 26.2, type: 'enemy', enemyKind: 'cargo', startX: 7.5, pattern: 'straight', speed: 4.3 },
      { time: 27.6, type: 'enemy', enemyKind: 'splitter', startX: -4.6, pattern: 'sine', speed: 4.2, hpMult: 1.3 },
      { time: 28.4, type: 'enemy', enemyKind: 'splitter', startX: 4.6, pattern: 'sine', speed: 4.2, hpMult: 1.3 },
      { time: 31.8, type: 'astronaut', astronautX: 0.5 },
      // Mid-Stage Sector Ace Mini-Boss
      { time: 33.4, type: 'enemy', enemyKind: 'miniboss', startX: 0, pattern: 'hover', speed: 3.9, hpMult: 1.42 },
      { time: 40.0, type: 'hazard', hazardKind: 'plasmaVent', hazardX: 0 },
      { time: 41.4, type: 'enemy', enemyKind: 'shielded', startX: -4.2, pattern: 'hover', speed: 3.4, hpMult: 1.35 },
      { time: 42.2, type: 'enemy', enemyKind: 'shielded', startX: 4.2, pattern: 'hover', speed: 3.4, hpMult: 1.35 },
      { time: 45.0, type: 'astronaut', astronautX: -5.0 },
      { time: 46.8, type: 'squad', enemyKind: 'interceptor', count: 5, spacing: 0.5, startX: 0, spreadX: 3.8, pattern: 'sine', speed: 6.6 },
      { time: 52.2, type: 'enemy', enemyKind: 'beamCruiser', startX: -4.2, pattern: 'hover', speed: 3.6, hpMult: 1.38 },
      { time: 53.2, type: 'enemy', enemyKind: 'sniper', startX: 4.8, pattern: 'hover', speed: 4.5, hpMult: 1.3 },
      { time: 58.2, type: 'astronaut', astronautX: 4.2 },
      { time: 60.0, type: 'squad', enemyKind: 'kamikaze', count: 5, spacing: 0.36, startX: -5.8, spreadX: 3.2, pattern: 'straight', speed: 6.8 },
      { time: 66.0, type: 'boss' },
    ];
    return { stageId: 4, events, bossSpawnTime: 66.0 };
  }

  if (stageId === 5) {
    // STAGE 5: CRYO NEBULA GRAVEYARD (Cryo Shards + Stealth Bombers + Splitters + Carriers)
    const events: WaveSpawnEvent[] = [
      { time: 1.4, type: 'squad', enemyKind: 'interceptor', count: 5, spacing: 0.48, startX: -5.8, pattern: 'swoopRight', speed: 6.6 },
      { time: 5.2, type: 'enemy', enemyKind: 'carrier', startX: 0, pattern: 'hover', speed: 3.0, hpMult: 1.35 },
      { time: 7.4, type: 'hazard', hazardKind: 'cryoShard', hazardX: -4.4 },
      { time: 8.0, type: 'hazard', hazardKind: 'cryoShard', hazardX: 4.4 },
      { time: 9.2, type: 'astronaut', astronautX: -4.2 },
      { time: 11.2, type: 'enemy', enemyKind: 'sniper', startX: -5.2, pattern: 'hover', speed: 4.4, hpMult: 1.35 },
      { time: 11.8, type: 'enemy', enemyKind: 'bomber', startX: 5.0, pattern: 'sine', speed: 4.3, hpMult: 1.38 },
      { time: 16.5, type: 'squad', enemyKind: 'kamikaze', count: 5, spacing: 0.38, startX: 6.0, spreadX: -3.2, pattern: 'straight', speed: 6.8 },
      { time: 20.2, type: 'astronaut', astronautX: 4.6 },
      { time: 22.0, type: 'enemy', enemyKind: 'shielded', startX: -4.0, pattern: 'hover', speed: 3.4, hpMult: 1.4 },
      { time: 23.0, type: 'enemy', enemyKind: 'beamCruiser', startX: 4.4, pattern: 'hover', speed: 3.6, hpMult: 1.4 },
      { time: 27.0, type: 'hazard', hazardKind: 'cryoShard', hazardX: -2.4 },
      { time: 27.6, type: 'hazard', hazardKind: 'cryoShard', hazardX: 2.4 },
      { time: 29.4, type: 'enemy', enemyKind: 'cargo', startX: -7.5, pattern: 'straight', speed: 4.4 },
      { time: 31.8, type: 'astronaut', astronautX: 0 },
      // Mid-Stage Sector Ace Mini-Boss
      { time: 33.8, type: 'enemy', enemyKind: 'miniboss', startX: 0, pattern: 'hover', speed: 4.0, hpMult: 1.52 },
      { time: 41.2, type: 'enemy', enemyKind: 'splitter', startX: -4.6, pattern: 'sine', speed: 4.4, hpMult: 1.42 },
      { time: 42.0, type: 'enemy', enemyKind: 'splitter', startX: 4.6, pattern: 'sine', speed: 4.4, hpMult: 1.42 },
      { time: 44.5, type: 'squad', enemyKind: 'interceptor', count: 5, spacing: 0.46, startX: 0, spreadX: 3.8, pattern: 'sine', speed: 6.8 },
      { time: 47.4, type: 'astronaut', astronautX: -5.0 },
      { time: 49.4, type: 'enemy', enemyKind: 'carrier', startX: -4.0, pattern: 'hover', speed: 3.1, hpMult: 1.45 },
      { time: 50.6, type: 'enemy', enemyKind: 'bomber', startX: 4.4, pattern: 'sine', speed: 4.4, hpMult: 1.45 },
      { time: 56.5, type: 'squad', enemyKind: 'scout', count: 8, spacing: 0.28, startX: -6.2, pattern: 'swoopRight', speed: 8.0 },
      { time: 60.5, type: 'astronaut', astronautX: 3.8 },
      { time: 62.5, type: 'enemy', enemyKind: 'beamCruiser', startX: -4.2, pattern: 'hover', speed: 3.6, hpMult: 1.5 },
      { time: 63.3, type: 'enemy', enemyKind: 'frigate', startX: 4.2, pattern: 'hover', speed: 3.6, hpMult: 1.5 },
      { time: 70.0, type: 'boss' },
    ];
    return { stageId: 5, events, bossSpawnTime: 70.0 };
  }

  // STAGE 6: SINGULARITY CITADEL (Void Portals + All Enemy Classes + Elite Sector Ace)
  const events: WaveSpawnEvent[] = [
    { time: 1.3, type: 'squad', enemyKind: 'interceptor', count: 6, spacing: 0.44, startX: -6.0, pattern: 'swoopRight', speed: 6.8 },
    { time: 4.8, type: 'enemy', enemyKind: 'sniper', startX: -5.2, pattern: 'hover', speed: 4.5, hpMult: 1.5 },
    { time: 5.2, type: 'enemy', enemyKind: 'beamCruiser', startX: 4.6, pattern: 'hover', speed: 3.7, hpMult: 1.5 },
    { time: 7.4, type: 'hazard', hazardKind: 'voidPortal', hazardX: -3.4 },
    { time: 8.8, type: 'astronaut', astronautX: 4.4 },
    { time: 10.2, type: 'enemy', enemyKind: 'shielded', startX: -4.2, pattern: 'hover', speed: 3.5, hpMult: 1.55 },
    { time: 11.2, type: 'enemy', enemyKind: 'bomber', startX: 4.2, pattern: 'sine', speed: 4.4, hpMult: 1.55 },
    { time: 17.5, type: 'enemy', enemyKind: 'carrier', startX: 0, pattern: 'hover', speed: 3.1, hpMult: 1.55 },
    { time: 20.5, type: 'astronaut', astronautX: -4.6 },
    { time: 22.8, type: 'enemy', enemyKind: 'splitter', startX: -5.0, pattern: 'sine', speed: 4.4, hpMult: 1.55 },
    { time: 23.6, type: 'enemy', enemyKind: 'splitter', startX: 5.0, pattern: 'sine', speed: 4.4, hpMult: 1.55 },
    { time: 26.8, type: 'squad', enemyKind: 'kamikaze', count: 6, spacing: 0.34, startX: 6.0, spreadX: -2.8, pattern: 'straight', speed: 7.2 },
    { time: 30.2, type: 'enemy', enemyKind: 'cargo', startX: 7.5, pattern: 'straight', speed: 4.5 },
    { time: 32.0, type: 'astronaut', astronautX: 0 },
    // Mid-Stage Sector Ace Mini-Boss
    { time: 34.0, type: 'enemy', enemyKind: 'miniboss', startX: 0, pattern: 'hover', speed: 4.1, hpMult: 1.68 },
    { time: 41.2, type: 'hazard', hazardKind: 'voidPortal', hazardX: 3.4 },
    { time: 42.6, type: 'enemy', enemyKind: 'beamCruiser', startX: -4.8, pattern: 'hover', speed: 3.7, hpMult: 1.58 },
    { time: 43.2, type: 'enemy', enemyKind: 'beamCruiser', startX: 4.8, pattern: 'hover', speed: 3.7, hpMult: 1.58 },
    { time: 46.8, type: 'astronaut', astronautX: -3.8 },
    { time: 49.0, type: 'squad', enemyKind: 'interceptor', count: 6, spacing: 0.45, startX: 0, spreadX: 4.2, pattern: 'sine', speed: 7.0 },
    { time: 55.2, type: 'enemy', enemyKind: 'shielded', startX: -4.5, pattern: 'hover', speed: 3.6, hpMult: 1.65 },
    { time: 56.0, type: 'enemy', enemyKind: 'bomber', startX: 0, pattern: 'sine', speed: 4.5, hpMult: 1.65 },
    { time: 56.8, type: 'enemy', enemyKind: 'shielded', startX: 4.5, pattern: 'hover', speed: 3.6, hpMult: 1.65 },
    { time: 62.5, type: 'astronaut', astronautX: 4.0 },
    { time: 64.5, type: 'enemy', enemyKind: 'carrier', startX: -4.0, pattern: 'hover', speed: 3.2, hpMult: 1.65 },
    { time: 65.5, type: 'enemy', enemyKind: 'carrier', startX: 4.0, pattern: 'hover', speed: 3.2, hpMult: 1.65 },
    { time: 74.0, type: 'boss' },
  ];
  return { stageId: 6, events, bossSpawnTime: 74.0 };
}

/**
 * Generates an escalating wave for Endless Survival / Boss Rush mode.
 * Every 3rd wave culminates in an escalating sector boss encounter,
 * while non-boss waves rotate hazards, supply convoys, and Sector Aces!
 */
export function buildEndlessWave(waveNum: number): { events: WaveSpawnEvent[]; hasBoss: boolean; bossStageId: number } {
  const hpMult = 0.95 + (waveNum - 1) * 0.22;
  const speedBoost = Math.min(2.6, (waveNum - 1) * 0.22);
  const events: WaveSpawnEvent[] = [];
  const hasBoss = waveNum % 3 === 0;
  const bossStageId = ((Math.floor(waveNum / 3) - 1) % 6) + 1;

  // Opening fast squad (rotates scouts, interceptors, and kamikaze swarmers)
  const sideA = waveNum % 2 === 1 ? -5.8 : 5.8;
  const openerKind: EnemyKind = waveNum % 3 === 2 ? 'kamikaze' : waveNum >= 2 ? 'interceptor' : 'scout';
  events.push({
    time: 1.0,
    type: 'squad',
    enemyKind: openerKind,
    count: Math.min(8, 4 + Math.floor(waveNum / 2)),
    spacing: 0.36,
    startX: sideA,
    spreadX: openerKind === 'kamikaze' ? -sideA * 0.55 : undefined,
    pattern: openerKind === 'kamikaze' ? 'straight' : sideA < 0 ? 'swoopRight' : 'swoopLeft',
    speed: 6.4 + speedBoost,
    hpMult,
  });

  // Rotating environmental hazard every wave!
  const hazardPool: HazardKind[] = ['laserGate', 'asteroidWall', 'plasmaVent', 'cryoShard', 'voidPortal'];
  const hazardKind = hazardPool[(waveNum - 1) % hazardPool.length];
  events.push({
    time: 3.4,
    type: 'hazard',
    hazardKind,
    hazardX: waveNum % 2 === 0 ? 2.4 : -2.4,
    hazardWidth: hazardKind === 'laserGate' ? 4.8 : undefined,
  });

  // Mid-wave elites depending on wave tier
  if (waveNum >= 2) {
    const elitePool: EnemyKind[] = ['sniper', 'splitter', 'bomber', 'beamCruiser', 'turret'];
    const eliteKind = elitePool[waveNum % elitePool.length];
    const pat: MovementPattern =
      eliteKind === 'splitter' || eliteKind === 'bomber'
        ? 'sine'
        : eliteKind === 'turret'
          ? 'straight'
          : 'hover';
    events.push({
      time: 4.8,
      type: 'enemy',
      enemyKind: eliteKind,
      startX: -4.6,
      pattern: pat,
      speed: 4.0 + speedBoost * 0.4,
      hpMult,
    });
    events.push({
      time: 5.4,
      type: 'enemy',
      enemyKind: eliteKind,
      startX: 4.6,
      pattern: pat,
      speed: 4.0 + speedBoost * 0.4,
      hpMult,
    });
  }

  // Stranded astronaut every wave for score + Nano Hull Patch synergy
  events.push({
    time: 7.2,
    type: 'astronaut',
    astronautX: ((waveNum * 37) % 9) - 4.5,
  });

  // Golden Supply Convoy every even wave!
  if (waveNum % 2 === 0) {
    events.push({
      time: 8.0,
      type: 'enemy',
      enemyKind: 'cargo',
      startX: waveNum % 4 === 0 ? 7.5 : -7.5,
      pattern: 'straight',
      speed: 4.1 + speedBoost * 0.25,
      hpMult: 1.0 + (waveNum - 1) * 0.14,
    });
  }

  // Heavy centerpiece (Sector Ace Mini-Boss on wave 2, 5, 8...)
  if (waveNum % 3 === 2) {
    events.push({
      time: 9.0,
      type: 'enemy',
      enemyKind: 'miniboss',
      startX: 0,
      pattern: 'hover',
      speed: 3.7 + speedBoost * 0.25,
      hpMult: 0.95 + (waveNum - 1) * 0.18,
    });
  } else {
    const heavyPool: EnemyKind[] =
      waveNum === 1
        ? ['frigate', 'splitter']
        : waveNum === 2
          ? ['frigate', 'shielded', 'beamCruiser']
          : ['frigate', 'shielded', 'carrier', 'beamCruiser'];
    const heavyA = heavyPool[waveNum % heavyPool.length];
    events.push({
      time: 8.6,
      type: 'enemy',
      enemyKind: heavyA,
      startX: waveNum >= 4 ? -3.8 : 0,
      pattern: 'hover',
      speed: 3.4 + speedBoost * 0.3,
      hpMult,
    });
    if (waveNum >= 4) {
      const heavyB = heavyPool[(waveNum + 1) % heavyPool.length];
      events.push({
        time: 9.6,
        type: 'enemy',
        enemyKind: heavyB,
        startX: 3.8,
        pattern: 'hover',
        speed: 3.4 + speedBoost * 0.3,
        hpMult,
      });
    }
  }

  // Closing swarm or mine lunge
  events.push({
    time: 12.8,
    type: 'squad',
    enemyKind: waveNum >= 3 && waveNum % 2 === 1 ? 'kamikaze' : 'scout',
    count: Math.min(9, 5 + Math.floor(waveNum / 2)),
    spacing: 0.32,
    startX: -sideA,
    spreadX: waveNum >= 3 && waveNum % 2 === 1 ? sideA * 0.5 : undefined,
    pattern: waveNum >= 3 && waveNum % 2 === 1 ? 'straight' : 'sine',
    speed: 7.0 + speedBoost,
    hpMult,
  });

  if (waveNum >= 2) {
    events.push({
      time: 14.5,
      type: 'enemy',
      enemyKind: 'mine',
      startX: -4.2,
      pattern: 'lunge',
      speed: 4.8 + speedBoost * 0.5,
      hpMult,
    });
    events.push({
      time: 15.1,
      type: 'enemy',
      enemyKind: 'mine',
      startX: 4.2,
      pattern: 'lunge',
      speed: 4.8 + speedBoost * 0.5,
      hpMult,
    });
  }

  if (hasBoss) {
    events.push({ time: 18.2, type: 'boss' });
  }

  return { events, hasBoss, bossStageId };
}
