import type { ControlMode, DeckVariant, DifficultyId, DroneId, HazardKind, HudSnapshot, MissionResult, SaveData, ShipId, StageDef } from '../types';
import type { EnemyKind, PickupKind } from './models';

export type GamepadMenuAction =
  | 'pause'
  | 'confirm'
  | 'back'
  | 'prevTab'
  | 'nextTab'
  | 'navUp'
  | 'navDown'
  | 'navLeft'
  | 'navRight';

export interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onMissionEnd: (result: MissionResult) => void;
  onBossWarning: (bossName: string, bossSubtitle: string) => void;
  onCallout: (text: string, screenX: number, screenY: number, variant?: 'gold' | 'cyan' | 'green' | 'red') => void;
  onGamepadChange?: (connected: boolean, name: string) => void;
  onGamepadMenuAction?: (action: GamepadMenuAction) => void;
}

export interface IGameEngine {
  setControlMode(mode: ControlMode): void;
  setHangarPreview(shipId: ShipId, stageId: number): void;
  syncDrones(save: SaveData): void;
  enterHangar(shipId: ShipId, stageId: number): void;
  startMission(stageId: number, difficulty: DifficultyId, save: SaveData): void;
  setPaused(paused: boolean): void;
  isPaused(): boolean;
  activateShield(): boolean;
  activateLaser(): boolean;
  activateMegaBomb(): boolean;
  activateDash(): boolean;
  dispose(): void;
}

export interface CanvasDroneView {
  id: DroneId;
  x: number;
  z: number;
  /** True when ready to intercept / fire / pull; false while Aegis is recharging. */
  ready: boolean;
  /** 0..1 visual pulse when the drone triggers. */
  flash: number;
}

export interface CanvasProjectileView {
  x: number;
  z: number;
  vx: number;
  vz: number;
  fromPlayer: boolean;
  kind: 'main' | 'overdrive' | 'wing' | 'flak' | 'rearFlak' | 'railgun' | 'missile' | 'enemy' | 'enemyHeavy';
  age: number;
}

export interface CanvasEnemyView {
  id: number;
  kind: EnemyKind;
  x: number;
  z: number;
  vx: number;
  hp: number;
  maxHp: number;
  radius: number;
  age: number;
  hitFlash: number;
  aimAngle: number;
  beamState?: 'idle' | 'telegraph' | 'firing';
  cloakAlpha?: number;
  diveTelegraph?: boolean;
  diveTargetX?: number;
  diveTargetZ?: number;
  onDeck?: boolean;
}

export interface CanvasDeckCraterView {
  ox: number;
  oz: number;
  age: number;
}

export interface CanvasDeckView {
  id: number;
  variant: DeckVariant;
  x: number;
  z: number;
  width: number;
  length: number;
  age: number;
  destroyed: boolean;
  destroyFade: number;
  craters: CanvasDeckCraterView[];
}

export interface CanvasHazardView {
  id: number;
  kind: HazardKind;
  x: number;
  z: number;
  hp: number;
  maxHp: number;
  radius: number;
  width: number;
  age: number;
  active: boolean;
  telegraph: boolean;
  hitFlash: number;
}

export interface CanvasBossSubPartView {
  id: string;
  x: number;
  z: number;
  hp: number;
  maxHp: number;
  alive: boolean;
}

export interface CanvasBossView {
  stageId: number;
  x: number;
  z: number;
  hp: number;
  maxHp: number;
  phase: 1 | 2;
  age: number;
  dying: boolean;
  subParts: CanvasBossSubPartView[];
  beamState: 'idle' | 'telegraph' | 'firing';
  beamOffsetsX: number[];
  specialState: 'idle' | 'telegraph' | 'active' | 'recover';
  specialTimer: number;
  specialTargetX: number;
  specialTargetZ: number;
  beamSweepDir: number;
  orbitAngle: number;
}

export interface CanvasStarView {
  x: number;
  z: number;
  age: number;
  magnetized: boolean;
}

export interface CanvasAstronautView {
  x: number;
  z: number;
  progress: number;
  age: number;
  beaming: boolean;
}

export interface CanvasPickupView {
  kind: PickupKind;
  x: number;
  z: number;
  age: number;
}

export interface CanvasParticleView {
  x: number;
  z: number;
  vx: number;
  vz: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  kind: 'explosion' | 'spark' | 'ring' | 'arc' | 'debris' | 'smoke';
  endX?: number;
  endZ?: number;
  rot?: number;
  vrot?: number;
}

export interface CanvasLightningArcView {
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  alpha: number;
}

export interface CanvasRenderState {
  mode: 'hangar' | 'playing' | 'paused' | 'debrief';
  time: number;
  scrollOffset: number;
  stageTheme: StageDef['theme'];
  shipId: ShipId;
  playerX: number;
  playerZ: number;
  playerVx: number;
  playerVz: number;
  playerVisible: boolean;
  playerTrail: Array<{ x: number; z: number }>;
  muzzleFlash: number;
  shieldRatio: number;
  laserActive: boolean;
  overdriveActive: boolean;
  dashActive: boolean;
  screenShake: number;
  flashAlpha: number;
  flashColor: string;
  decks: CanvasDeckView[];
  projectiles: CanvasProjectileView[];
  enemies: CanvasEnemyView[];
  hazards: CanvasHazardView[];
  boss: CanvasBossView | null;
  stars: CanvasStarView[];
  astronauts: CanvasAstronautView[];
  pickups: CanvasPickupView[];
  particles: CanvasParticleView[];
  lightningArcs: CanvasLightningArcView[];
  drones: CanvasDroneView[];
}

export interface ICanvasStyleRenderer {
  resize(width: number, height: number): void;
  render(ctx: CanvasRenderingContext2D, width: number, height: number, state: CanvasRenderState): void;
  worldToScreen(wx: number, wz: number, width: number, height: number): { sx: number; sy: number };
  screenToWorld(sx: number, sy: number, width: number, height: number): { wx: number; wz: number };
}
