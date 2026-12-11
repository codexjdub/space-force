import type { EnemyKind } from './models';

export type MovementPattern = 'straight' | 'sine' | 'swoopLeft' | 'swoopRight' | 'hover' | 'lunge';

export interface WaveSpawnEvent {
  time: number;
  type: 'squad' | 'enemy' | 'astronaut' | 'boss';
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
}

export interface StageScript {
  stageId: number;
  events: WaveSpawnEvent[];
  bossSpawnTime: number;
}

export function buildStageScript(stageId: number): StageScript {
  if (stageId === 1) {
    // STAGE 1: ORBITAL SHIPYARD
    const events: WaveSpawnEvent[] = [
      // Opening scout squadron from left
      { time: 1.5, type: 'squad', enemyKind: 'scout', count: 5, spacing: 0.45, startX: -5.5, pattern: 'swoopRight', speed: 6.2 },
      // Second scout squadron from right
      { time: 5.5, type: 'squad', enemyKind: 'scout', count: 5, spacing: 0.45, startX: 5.5, pattern: 'swoopLeft', speed: 6.2 },
      // First stranded astronaut
      { time: 8.2, type: 'astronaut', astronautX: -3.5 },
      // Orbital deck turrets
      { time: 9.5, type: 'enemy', enemyKind: 'turret', startX: -6.2, pattern: 'straight', speed: 3.1 },
      { time: 10.6, type: 'enemy', enemyKind: 'turret', startX: 6.2, pattern: 'straight', speed: 3.1 },
      // Twin interceptors
      { time: 13.2, type: 'squad', enemyKind: 'interceptor', count: 3, spacing: 0.85, startX: 0, spreadX: 3.8, pattern: 'sine', speed: 5.2 },
      // Second astronaut
      { time: 17.5, type: 'astronaut', astronautX: 4.4 },
      // First Heavy Frigate + escort scouts
      { time: 19.2, type: 'enemy', enemyKind: 'frigate', startX: 0, pattern: 'hover', speed: 3.6 },
      { time: 20.6, type: 'squad', enemyKind: 'scout', count: 4, spacing: 0.42, startX: -6.4, pattern: 'sine', speed: 6.4 },
      // Third astronaut
      { time: 26.2, type: 'astronaut', astronautX: 0.5 },
      // Cross-fire interceptors & deck turrets
      { time: 27.5, type: 'enemy', enemyKind: 'turret', startX: -5.2, pattern: 'straight', speed: 3.1 },
      { time: 27.5, type: 'enemy', enemyKind: 'turret', startX: 5.2, pattern: 'straight', speed: 3.1 },
      { time: 29.8, type: 'squad', enemyKind: 'interceptor', count: 4, spacing: 0.65, startX: -4.2, spreadX: 2.8, pattern: 'swoopRight', speed: 5.4 },
      // Pulse mines + scouts
      { time: 35.0, type: 'enemy', enemyKind: 'mine', startX: -3.8, pattern: 'lunge', speed: 4.2 },
      { time: 36.2, type: 'enemy', enemyKind: 'mine', startX: 3.8, pattern: 'lunge', speed: 4.2 },
      { time: 37.5, type: 'astronaut', astronautX: -5.2 },
      // Twin Heavy Frigates climax wave
      { time: 40.5, type: 'enemy', enemyKind: 'frigate', startX: -4.2, pattern: 'hover', speed: 3.4 },
      { time: 41.8, type: 'enemy', enemyKind: 'frigate', startX: 4.2, pattern: 'hover', speed: 3.4 },
      { time: 46.0, type: 'squad', enemyKind: 'scout', count: 6, spacing: 0.36, startX: 5.8, pattern: 'swoopLeft', speed: 6.8 },
      // Final astronaut before boss
      { time: 49.5, type: 'astronaut', astronautX: 3.2 },
      { time: 51.0, type: 'squad', enemyKind: 'interceptor', count: 3, spacing: 0.6, startX: 0, spreadX: 4.2, pattern: 'sine', speed: 5.6 },
      // Boss arrival
      { time: 56.5, type: 'boss' },
    ];
    return { stageId: 1, events, bossSpawnTime: 56.5 };
  }

  if (stageId === 2) {
    // STAGE 2: HELIOS ASTEROID BELT
    const events: WaveSpawnEvent[] = [
      { time: 1.5, type: 'squad', enemyKind: 'scout', count: 6, spacing: 0.38, startX: -6.0, pattern: 'swoopRight', speed: 6.8 },
      { time: 4.8, type: 'enemy', enemyKind: 'mine', startX: -4.5, pattern: 'lunge', speed: 4.5 },
      { time: 5.4, type: 'enemy', enemyKind: 'mine', startX: 4.5, pattern: 'lunge', speed: 4.5 },
      { time: 7.5, type: 'astronaut', astronautX: 4.8 },
      { time: 8.8, type: 'squad', enemyKind: 'interceptor', count: 4, spacing: 0.6, startX: 5.5, pattern: 'swoopLeft', speed: 5.8 },
      { time: 13.0, type: 'enemy', enemyKind: 'turret', startX: -6.0, pattern: 'straight', speed: 3.4 },
      { time: 13.8, type: 'enemy', enemyKind: 'turret', startX: 0, pattern: 'straight', speed: 3.4 },
      { time: 14.6, type: 'enemy', enemyKind: 'turret', startX: 6.0, pattern: 'straight', speed: 3.4 },
      { time: 17.5, type: 'astronaut', astronautX: -4.6 },
      { time: 19.0, type: 'enemy', enemyKind: 'frigate', startX: -3.5, pattern: 'hover', speed: 3.8, hpMult: 1.15 },
      { time: 20.5, type: 'squad', enemyKind: 'scout', count: 5, spacing: 0.38, startX: 5.8, pattern: 'sine', speed: 7.0 },
      { time: 25.5, type: 'enemy', enemyKind: 'mine', startX: -5.2, pattern: 'lunge', speed: 4.8 },
      { time: 26.2, type: 'enemy', enemyKind: 'mine', startX: 0, pattern: 'lunge', speed: 4.8 },
      { time: 26.9, type: 'enemy', enemyKind: 'mine', startX: 5.2, pattern: 'lunge', speed: 4.8 },
      { time: 29.0, type: 'astronaut', astronautX: 0.2 },
      { time: 31.0, type: 'squad', enemyKind: 'interceptor', count: 4, spacing: 0.65, startX: 0, spreadX: 3.6, pattern: 'sine', speed: 6.0 },
      { time: 36.2, type: 'enemy', enemyKind: 'frigate', startX: 4.0, pattern: 'hover', speed: 3.6, hpMult: 1.2 },
      { time: 37.5, type: 'enemy', enemyKind: 'turret', startX: -6.2, pattern: 'straight', speed: 3.5 },
      { time: 39.5, type: 'astronaut', astronautX: -5.0 },
      { time: 42.5, type: 'squad', enemyKind: 'scout', count: 6, spacing: 0.35, startX: -6.0, pattern: 'swoopRight', speed: 7.2 },
      { time: 45.0, type: 'squad', enemyKind: 'scout', count: 6, spacing: 0.35, startX: 6.0, pattern: 'swoopLeft', speed: 7.2 },
      { time: 49.0, type: 'enemy', enemyKind: 'frigate', startX: -4.5, pattern: 'hover', speed: 3.6, hpMult: 1.2 },
      { time: 49.8, type: 'enemy', enemyKind: 'frigate', startX: 4.5, pattern: 'hover', speed: 3.6, hpMult: 1.2 },
      { time: 54.0, type: 'astronaut', astronautX: 3.6 },
      { time: 56.0, type: 'squad', enemyKind: 'interceptor', count: 3, spacing: 0.6, startX: 0, spreadX: 4.4, pattern: 'sine', speed: 6.0 },
      { time: 61.5, type: 'boss' },
    ];
    return { stageId: 2, events, bossSpawnTime: 61.5 };
  }

  if (stageId === 3) {
    // STAGE 3: IRON DREADNOUGHT CORE
    const events: WaveSpawnEvent[] = [
      { time: 1.4, type: 'squad', enemyKind: 'interceptor', count: 4, spacing: 0.52, startX: -5.5, pattern: 'swoopRight', speed: 6.2 },
      { time: 5.2, type: 'enemy', enemyKind: 'turret', startX: -6.5, pattern: 'straight', speed: 3.6, hpMult: 1.25 },
      { time: 5.2, type: 'enemy', enemyKind: 'turret', startX: 6.5, pattern: 'straight', speed: 3.6, hpMult: 1.25 },
      { time: 7.5, type: 'astronaut', astronautX: 0 },
      { time: 8.8, type: 'squad', enemyKind: 'scout', count: 6, spacing: 0.34, startX: 6.0, pattern: 'swoopLeft', speed: 7.4 },
      { time: 12.6, type: 'enemy', enemyKind: 'frigate', startX: 0, pattern: 'hover', speed: 3.8, hpMult: 1.35 },
      { time: 14.2, type: 'enemy', enemyKind: 'mine', startX: -5.4, pattern: 'lunge', speed: 5.0 },
      { time: 14.8, type: 'enemy', enemyKind: 'mine', startX: 5.4, pattern: 'lunge', speed: 5.0 },
      { time: 18.5, type: 'astronaut', astronautX: -4.8 },
      { time: 20.0, type: 'squad', enemyKind: 'interceptor', count: 5, spacing: 0.55, startX: 0, spreadX: 3.2, pattern: 'sine', speed: 6.2 },
      { time: 25.2, type: 'enemy', enemyKind: 'turret', startX: -5.5, pattern: 'straight', speed: 3.6, hpMult: 1.3 },
      { time: 25.8, type: 'enemy', enemyKind: 'turret', startX: 0, pattern: 'straight', speed: 3.6, hpMult: 1.3 },
      { time: 26.4, type: 'enemy', enemyKind: 'turret', startX: 5.5, pattern: 'straight', speed: 3.6, hpMult: 1.3 },
      { time: 29.0, type: 'astronaut', astronautX: 4.8 },
      { time: 31.2, type: 'enemy', enemyKind: 'frigate', startX: -4.6, pattern: 'hover', speed: 3.6, hpMult: 1.35 },
      { time: 32.0, type: 'enemy', enemyKind: 'frigate', startX: 4.6, pattern: 'hover', speed: 3.6, hpMult: 1.35 },
      { time: 38.0, type: 'squad', enemyKind: 'scout', count: 7, spacing: 0.32, startX: -6.2, pattern: 'swoopRight', speed: 7.6 },
      { time: 41.0, type: 'astronaut', astronautX: -3.2 },
      { time: 42.8, type: 'enemy', enemyKind: 'mine', startX: -4.5, pattern: 'lunge', speed: 5.2 },
      { time: 43.3, type: 'enemy', enemyKind: 'mine', startX: 0, pattern: 'lunge', speed: 5.2 },
      { time: 43.8, type: 'enemy', enemyKind: 'mine', startX: 4.5, pattern: 'lunge', speed: 5.2 },
      { time: 46.5, type: 'squad', enemyKind: 'interceptor', count: 5, spacing: 0.5, startX: 5.5, pattern: 'swoopLeft', speed: 6.4 },
      { time: 51.5, type: 'enemy', enemyKind: 'frigate', startX: 0, pattern: 'hover', speed: 3.4, hpMult: 1.45 },
      { time: 52.8, type: 'enemy', enemyKind: 'turret', startX: -6.4, pattern: 'straight', speed: 3.6, hpMult: 1.35 },
      { time: 52.8, type: 'enemy', enemyKind: 'turret', startX: 6.4, pattern: 'straight', speed: 3.6, hpMult: 1.35 },
      { time: 56.5, type: 'astronaut', astronautX: 3.8 },
      { time: 58.2, type: 'squad', enemyKind: 'scout', count: 6, spacing: 0.34, startX: -5.8, pattern: 'sine', speed: 7.4 },
      { time: 64.5, type: 'boss' },
    ];
    return { stageId: 3, events, bossSpawnTime: 64.5 };
  }

  if (stageId === 4) {
    // STAGE 4: SOLAR FLARE REFINERY (Introduces Rail Snipers & Shielded Cruisers!)
    const events: WaveSpawnEvent[] = [
      { time: 1.4, type: 'squad', enemyKind: 'scout', count: 6, spacing: 0.35, startX: -6.0, pattern: 'swoopRight', speed: 7.2 },
      { time: 4.6, type: 'enemy', enemyKind: 'sniper', startX: -4.2, pattern: 'hover', speed: 4.2, hpMult: 1.2 },
      { time: 5.2, type: 'enemy', enemyKind: 'sniper', startX: 4.2, pattern: 'hover', speed: 4.2, hpMult: 1.2 },
      { time: 8.5, type: 'astronaut', astronautX: 3.6 },
      { time: 10.2, type: 'enemy', enemyKind: 'shielded', startX: 0, pattern: 'hover', speed: 3.3, hpMult: 1.25 },
      { time: 12.2, type: 'squad', enemyKind: 'interceptor', count: 4, spacing: 0.55, startX: 5.8, pattern: 'swoopLeft', speed: 6.4 },
      { time: 17.8, type: 'enemy', enemyKind: 'turret', startX: -6.0, pattern: 'straight', speed: 3.5, hpMult: 1.35 },
      { time: 17.8, type: 'enemy', enemyKind: 'turret', startX: 6.0, pattern: 'straight', speed: 3.5, hpMult: 1.35 },
      { time: 20.5, type: 'astronaut', astronautX: -4.5 },
      { time: 22.0, type: 'squad', enemyKind: 'scout', count: 7, spacing: 0.32, startX: 6.2, pattern: 'sine', speed: 7.6 },
      { time: 26.8, type: 'enemy', enemyKind: 'sniper', startX: -5.4, pattern: 'hover', speed: 4.4, hpMult: 1.25 },
      { time: 27.3, type: 'enemy', enemyKind: 'sniper', startX: 0, pattern: 'hover', speed: 4.4, hpMult: 1.25 },
      { time: 27.8, type: 'enemy', enemyKind: 'sniper', startX: 5.4, pattern: 'hover', speed: 4.4, hpMult: 1.25 },
      { time: 32.0, type: 'astronaut', astronautX: 0.5 },
      { time: 34.0, type: 'enemy', enemyKind: 'shielded', startX: -4.2, pattern: 'hover', speed: 3.4, hpMult: 1.3 },
      { time: 35.0, type: 'enemy', enemyKind: 'shielded', startX: 4.2, pattern: 'hover', speed: 3.4, hpMult: 1.3 },
      { time: 41.2, type: 'enemy', enemyKind: 'mine', startX: -4.8, pattern: 'lunge', speed: 5.4 },
      { time: 41.8, type: 'enemy', enemyKind: 'mine', startX: 4.8, pattern: 'lunge', speed: 5.4 },
      { time: 44.5, type: 'astronaut', astronautX: -5.0 },
      { time: 46.5, type: 'squad', enemyKind: 'interceptor', count: 5, spacing: 0.52, startX: 0, spreadX: 3.8, pattern: 'sine', speed: 6.6 },
      { time: 52.5, type: 'enemy', enemyKind: 'frigate', startX: -4.5, pattern: 'hover', speed: 3.5, hpMult: 1.4 },
      { time: 53.5, type: 'enemy', enemyKind: 'sniper', startX: 4.8, pattern: 'hover', speed: 4.5, hpMult: 1.3 },
      { time: 58.2, type: 'astronaut', astronautX: 4.2 },
      { time: 60.0, type: 'squad', enemyKind: 'scout', count: 7, spacing: 0.3, startX: -6.0, pattern: 'swoopRight', speed: 7.8 },
      { time: 66.0, type: 'boss' },
    ];
    return { stageId: 4, events, bossSpawnTime: 66.0 };
  }

  if (stageId === 5) {
    // STAGE 5: CRYO NEBULA GRAVEYARD (Introduces Drone Carriers!)
    const events: WaveSpawnEvent[] = [
      { time: 1.4, type: 'squad', enemyKind: 'interceptor', count: 5, spacing: 0.48, startX: -5.8, pattern: 'swoopRight', speed: 6.6 },
      { time: 5.4, type: 'enemy', enemyKind: 'carrier', startX: 0, pattern: 'hover', speed: 3.0, hpMult: 1.35 },
      { time: 9.0, type: 'astronaut', astronautX: -4.2 },
      { time: 11.2, type: 'enemy', enemyKind: 'sniper', startX: -5.2, pattern: 'hover', speed: 4.4, hpMult: 1.35 },
      { time: 11.8, type: 'enemy', enemyKind: 'sniper', startX: 5.2, pattern: 'hover', speed: 4.4, hpMult: 1.35 },
      { time: 16.5, type: 'squad', enemyKind: 'scout', count: 7, spacing: 0.3, startX: 6.0, pattern: 'swoopLeft', speed: 7.8 },
      { time: 20.2, type: 'astronaut', astronautX: 4.6 },
      { time: 22.0, type: 'enemy', enemyKind: 'shielded', startX: -4.0, pattern: 'hover', speed: 3.4, hpMult: 1.4 },
      { time: 23.0, type: 'enemy', enemyKind: 'turret', startX: 5.8, pattern: 'straight', speed: 3.6, hpMult: 1.4 },
      { time: 27.5, type: 'enemy', enemyKind: 'mine', startX: -5.0, pattern: 'lunge', speed: 5.4 },
      { time: 28.0, type: 'enemy', enemyKind: 'mine', startX: 0, pattern: 'lunge', speed: 5.4 },
      { time: 28.5, type: 'enemy', enemyKind: 'mine', startX: 5.0, pattern: 'lunge', speed: 5.4 },
      { time: 31.8, type: 'astronaut', astronautX: 0 },
      { time: 34.0, type: 'enemy', enemyKind: 'carrier', startX: -4.2, pattern: 'hover', speed: 3.1, hpMult: 1.4 },
      { time: 35.2, type: 'enemy', enemyKind: 'carrier', startX: 4.2, pattern: 'hover', speed: 3.1, hpMult: 1.4 },
      { time: 43.0, type: 'squad', enemyKind: 'interceptor', count: 6, spacing: 0.48, startX: 0, spreadX: 3.8, pattern: 'sine', speed: 6.8 },
      { time: 47.0, type: 'astronaut', astronautX: -5.0 },
      { time: 49.0, type: 'enemy', enemyKind: 'shielded', startX: 0, pattern: 'hover', speed: 3.5, hpMult: 1.45 },
      { time: 50.5, type: 'enemy', enemyKind: 'sniper', startX: -5.6, pattern: 'hover', speed: 4.5, hpMult: 1.4 },
      { time: 50.5, type: 'enemy', enemyKind: 'sniper', startX: 5.6, pattern: 'hover', speed: 4.5, hpMult: 1.4 },
      { time: 56.5, type: 'squad', enemyKind: 'scout', count: 8, spacing: 0.28, startX: -6.2, pattern: 'swoopRight', speed: 8.0 },
      { time: 60.5, type: 'astronaut', astronautX: 3.8 },
      { time: 62.5, type: 'enemy', enemyKind: 'frigate', startX: -4.2, pattern: 'hover', speed: 3.6, hpMult: 1.5 },
      { time: 63.3, type: 'enemy', enemyKind: 'frigate', startX: 4.2, pattern: 'hover', speed: 3.6, hpMult: 1.5 },
      { time: 70.0, type: 'boss' },
    ];
    return { stageId: 5, events, bossSpawnTime: 70.0 };
  }

  // STAGE 6: SINGULARITY CITADEL (All enemy classes + elite gauntlets)
  const events: WaveSpawnEvent[] = [
    { time: 1.3, type: 'squad', enemyKind: 'interceptor', count: 6, spacing: 0.44, startX: -6.0, pattern: 'swoopRight', speed: 6.8 },
    { time: 4.8, type: 'enemy', enemyKind: 'sniper', startX: -5.2, pattern: 'hover', speed: 4.5, hpMult: 1.5 },
    { time: 5.2, type: 'enemy', enemyKind: 'sniper', startX: 5.2, pattern: 'hover', speed: 4.5, hpMult: 1.5 },
    { time: 8.8, type: 'astronaut', astronautX: 4.4 },
    { time: 10.2, type: 'enemy', enemyKind: 'shielded', startX: -4.2, pattern: 'hover', speed: 3.5, hpMult: 1.55 },
    { time: 11.2, type: 'enemy', enemyKind: 'shielded', startX: 4.2, pattern: 'hover', speed: 3.5, hpMult: 1.55 },
    { time: 17.5, type: 'enemy', enemyKind: 'carrier', startX: 0, pattern: 'hover', speed: 3.1, hpMult: 1.55 },
    { time: 20.5, type: 'astronaut', astronautX: -4.6 },
    { time: 22.8, type: 'enemy', enemyKind: 'turret', startX: -6.2, pattern: 'straight', speed: 3.8, hpMult: 1.55 },
    { time: 23.4, type: 'enemy', enemyKind: 'turret', startX: 0, pattern: 'straight', speed: 3.8, hpMult: 1.55 },
    { time: 24.0, type: 'enemy', enemyKind: 'turret', startX: 6.2, pattern: 'straight', speed: 3.8, hpMult: 1.55 },
    { time: 27.5, type: 'squad', enemyKind: 'scout', count: 8, spacing: 0.28, startX: 6.2, pattern: 'swoopLeft', speed: 8.2 },
    { time: 32.0, type: 'astronaut', astronautX: 0 },
    { time: 34.0, type: 'enemy', enemyKind: 'sniper', startX: -5.6, pattern: 'hover', speed: 4.6, hpMult: 1.55 },
    { time: 34.5, type: 'enemy', enemyKind: 'carrier', startX: 0, pattern: 'hover', speed: 3.2, hpMult: 1.6 },
    { time: 35.0, type: 'enemy', enemyKind: 'sniper', startX: 5.6, pattern: 'hover', speed: 4.6, hpMult: 1.55 },
    { time: 42.5, type: 'enemy', enemyKind: 'mine', startX: -5.2, pattern: 'lunge', speed: 5.6 },
    { time: 43.0, type: 'enemy', enemyKind: 'mine', startX: -1.8, pattern: 'lunge', speed: 5.6 },
    { time: 43.5, type: 'enemy', enemyKind: 'mine', startX: 1.8, pattern: 'lunge', speed: 5.6 },
    { time: 44.0, type: 'enemy', enemyKind: 'mine', startX: 5.2, pattern: 'lunge', speed: 5.6 },
    { time: 46.8, type: 'astronaut', astronautX: -3.8 },
    { time: 49.0, type: 'squad', enemyKind: 'interceptor', count: 6, spacing: 0.45, startX: 0, spreadX: 4.2, pattern: 'sine', speed: 7.0 },
    { time: 55.2, type: 'enemy', enemyKind: 'shielded', startX: -4.5, pattern: 'hover', speed: 3.6, hpMult: 1.65 },
    { time: 56.0, type: 'enemy', enemyKind: 'frigate', startX: 0, pattern: 'hover', speed: 3.5, hpMult: 1.65 },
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
 * Every 3rd wave culminates in an escalating sector boss encounter!
 */
export function buildEndlessWave(waveNum: number): { events: WaveSpawnEvent[]; hasBoss: boolean; bossStageId: number } {
  const hpMult = 0.95 + (waveNum - 1) * 0.22;
  const speedBoost = Math.min(2.6, (waveNum - 1) * 0.22);
  const events: WaveSpawnEvent[] = [];
  const hasBoss = waveNum % 3 === 0;
  const bossStageId = ((Math.floor(waveNum / 3) - 1) % 6) + 1;

  // Opening fast squad
  const sideA = waveNum % 2 === 1 ? -5.8 : 5.8;
  events.push({
    time: 1.0,
    type: 'squad',
    enemyKind: waveNum >= 2 ? 'interceptor' : 'scout',
    count: Math.min(8, 4 + Math.floor(waveNum / 2)),
    spacing: 0.36,
    startX: sideA,
    pattern: sideA < 0 ? 'swoopRight' : 'swoopLeft',
    speed: 6.4 + speedBoost,
    hpMult,
  });

  // Mid-wave elites depending on wave tier
  if (waveNum >= 2) {
    events.push({
      time: 4.6,
      type: 'enemy',
      enemyKind: waveNum % 2 === 0 ? 'sniper' : 'turret',
      startX: -4.8,
      pattern: waveNum % 2 === 0 ? 'hover' : 'straight',
      speed: 4.0 + speedBoost * 0.4,
      hpMult,
    });
    events.push({
      time: 5.1,
      type: 'enemy',
      enemyKind: waveNum % 2 === 0 ? 'sniper' : 'turret',
      startX: 4.8,
      pattern: waveNum % 2 === 0 ? 'hover' : 'straight',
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

  // Heavy centerpiece
  const heavyPool: EnemyKind[] =
    waveNum === 1
      ? ['frigate']
      : waveNum === 2
        ? ['frigate', 'shielded']
        : ['frigate', 'shielded', 'carrier'];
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

  // Closing swarm or mine lunge
  events.push({
    time: 12.8,
    type: 'squad',
    enemyKind: 'scout',
    count: Math.min(9, 5 + Math.floor(waveNum / 2)),
    spacing: 0.32,
    startX: -sideA,
    pattern: 'sine',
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
