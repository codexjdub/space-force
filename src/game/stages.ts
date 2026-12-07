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
