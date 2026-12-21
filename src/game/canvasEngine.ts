import {
  COMBO_WINDOW_SEC,
  DRONE_TUNING,
  ENDLESS_STAGE_ID,
  GRAZE_OVERDRIVE_THRESHOLD,
  PILOT_CARDS,
  getDifficultyDef,
  getPilotCardDef,
  getStageDef,
  type ControlMode,
  type DeckVariant,
  type DifficultyId,
  type HazardKind,
  type MissionResult,
  type PilotCardId,
  type SaveData,
  type ShipId,
  type StageDef,
  type StageMedals,
  type StageTheme,
} from '../types';
import {
  computePlayerStats,
  countMedals,
  persistSave,
  recordEndlessRun,
  unlockRandomCard,
  type ComputedPlayerStats,
} from '../save';
import { SoundEngine } from '../audio';
import { GamepadManager, type GamepadFrameState } from './gamepad';
import { buildEndlessWave, buildStageScript, type MovementPattern, type WaveSpawnEvent } from './stages';
import type { EnemyKind, PickupKind } from './models';
import {
  buildDroneSquad,
  getFlakDamage,
  salvageStarCheck,
  tickFlakDrone,
  tryAegisBlock,
  updateDroneFormation,
  type DroneUnit,
} from './drones';
import type {
  CanvasAstronautView,
  CanvasBossSubPartView,
  CanvasBossView,
  CanvasDeckView,
  CanvasEnemyView,
  CanvasHazardView,
  CanvasLightningArcView,
  CanvasParticleView,
  CanvasPickupView,
  CanvasProjectileView,
  CanvasRenderState,
  CanvasStarView,
  EngineCallbacks,
  ICanvasStyleRenderer,
  IGameEngine,
} from './engineInterface';
import { PixelArtRenderer } from './renderPixel';

const ARENA_X = 8.4;
const ARENA_Z_MIN = -10.5;
const ARENA_Z_MAX = 8.8;

interface Projectile2D extends CanvasProjectileView {
  damage: number;
  radius: number;
  homing: boolean;
  life: number;
  grazed?: boolean;
  piercing?: boolean;
  hitIds?: Set<number>;
}

interface Enemy2D extends CanvasEnemyView {
  startX: number;
  pattern: MovementPattern;
  speed: number;
  fireCooldown: number;
  scoreValue: number;
  starCount: number;
  squadId: number | null;
  hoverTargetZ: number;
  divePhase?: 'approach' | 'telegraph' | 'diving';
  diveTimer?: number;
  diveVx?: number;
  diveVz?: number;
  beamCycleTimer?: number;
  beamHitCooldown?: number;
  cargoDir?: number;
  deckId?: number;
  deckOx?: number;
  deckOz?: number;
  smokeTimer?: number;
}

interface Hazard2D extends CanvasHazardView {
  speed: number;
  cycleTimer: number;
  hitCooldown: number;
  deckId?: number;
  deckOx?: number;
  deckOz?: number;
  detonated?: boolean;
}

interface Deck2D extends CanvasDeckView {
  speed: number;
  turretsRemaining: number;
  smokeTimer: number;
}

interface DelayedExplosion2D {
  delay: number;
  x: number;
  z: number;
  color: string;
  scale: number;
  playSfx: boolean;
  shake: number;
  blastRadius?: number;
  blastDmg?: number;
  chainDepth?: number;
  targetHazardId?: number;
}

interface LightningArc2D extends CanvasLightningArcView {
  life: number;
  maxLife: number;
}

interface BossSubPart2D extends CanvasBossSubPartView {
  offsetX: number;
  offsetZ: number;
  fireTimer: number;
}

interface Boss2D {
  stageId: number;
  name: string;
  subtitle: string;
  x: number;
  z: number;
  targetZ: number;
  hp: number;
  maxHp: number;
  phase: 1 | 2;
  age: number;
  entering: boolean;
  dying: boolean;
  deathTimer: number;
  subParts: BossSubPart2D[];
  volleyTimer: number;
  spiralAngle: number;
  beamCycleTimer: number;
  beamState: 'idle' | 'telegraph' | 'firing';
  beamStateTimer: number;
  beamHitCooldown: number;
  beamOffsetsX: number[];
  specialState: 'idle' | 'telegraph' | 'active' | 'recover';
  specialTimer: number;
  specialCooldown: number;
  specialTargetX: number;
  specialTargetZ: number;
  beamSweepDir: number;
  orbitAngle: number;
  ramHitCooldown: number;
}

interface Star2D extends CanvasStarView {
  vx: number;
  vz: number;
  value: number;
}

interface Astronaut2D extends CanvasAstronautView {
  rescued: boolean;
}

interface PendingSpawn {
  time: number;
  event: WaveSpawnEvent;
  squadId: number | null;
  offsetX: number;
}

export class CanvasArcadeEngine implements IGameEngine {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly renderer: ICanvasStyleRenderer;
  private readonly audio: SoundEngine;
  private readonly callbacks: EngineCallbacks;
  private readonly gamepad: GamepadManager;
  private readonly ownsGamepad: boolean;
  private gamepadState: GamepadFrameState | null = null;

  private saveRef: SaveData;
  private currentShipId: ShipId = 'vanguard';
  private stageTheme: StageDef['theme'] = 'shipyard';
  private mode: 'hangar' | 'playing' | 'paused' | 'debrief' = 'hangar';

  private viewW = window.innerWidth;
  private viewH = window.innerHeight;
  private dpr = 1;
  private rafId = 0;
  private lastFrameTime = 0;
  private hudEmitAccum = 0;
  private totalTime = 0;
  private scrollOffset = 0;

  // Player state
  private stats!: ComputedPlayerStats;
  private playerX = 0;
  private playerZ = 5.6;
  private playerVx = 0;
  private playerVz = 0;
  private hp = 100;
  private maxHp = 100;
  private invulnTimer = 0;
  private untouched = true;
  private mainFireTimer = 0;
  private wingFireTimer = 0;
  private missileTimer = 0;
  private teslaTimer = 0;
  private rearFlakTimer = 0;
  private railgunTimer = 0;
  private overdriveTimer = 0;
  private dashTimer = 0;
  private dashCooldownTimer = 0;
  private dashDirX = 0;
  private dashDirZ = -1;
  private muzzleFlash = 0;
  private playerTrail: Array<{ x: number; z: number }> = [];

  // Active abilities
  private shieldCharges = 1;
  private laserCharges = 1;
  private bombCharges = 1;
  private shieldTimer = 0;
  private laserTimer = 0;
  private laserDamageTick = 0;

  // Mission state
  private stageId = 1;
  private difficulty: DifficultyId = 'normal';
  private missionTime = 0;
  private bossSpawnTime = 60;
  private score = 0;
  private starsCollected = 0;
  private enemiesSpawned = 0;
  private enemiesKilled = 0;
  private astronautsTotal = 0;
  private astronautsRescued = 0;
  private nextEnemyId = 1;
  private nextHazardId = 100000;
  private nextDeckId = 1;
  private nextSquadId = 1;
  private squadRemaining = new Map<number, number>();
  private pendingSpawns: PendingSpawn[] = [];
  private bossWarningShown = false;
  private missionEnding = false;
  private isEndless = false;
  private endlessWave = 1;
  private endlessBossStageId = 1;
  private endlessWaveTimer = 0;
  private comboCount = 0;
  private comboTimer = 0;
  private maxCombo = 0;
  private grazeCount = 0;
  private grazeMeter = 0;
  private lastGrazeCalloutTime = -10;
  private allRescuedAnnounced = false;
  private autoShieldUsed = false;
  private missionUnlockedCards: PilotCardId[] = [];
  private screenShake = 0;
  private flashAlpha = 0;
  private flashColor = '#38bdf8';
  private readonly MAX_PARTICLES = 320;

  // Active entities
  private projectiles: Projectile2D[] = [];
  private enemies: Enemy2D[] = [];
  private hazards: Hazard2D[] = [];
  private decks: Deck2D[] = [];
  private delayedExplosions: DelayedExplosion2D[] = [];
  private lightningArcs: LightningArc2D[] = [];
  private boss: Boss2D | null = null;
  private stars: Star2D[] = [];
  private astronauts: Astronaut2D[] = [];
  private pickups: CanvasPickupView[] = [];
  private particles: CanvasParticleView[] = [];
  private drones: DroneUnit[] = [];

  // Input state
  private keys = new Set<string>();
  private pointerActive = false;
  private pointerDown = false;
  private pointerWorldX = 0;
  private pointerWorldZ = 5.6;
  private dragStartWorldX = 0;
  private dragStartWorldZ = 5.6;
  private dragShipStartX = 0;
  private dragShipStartZ = 5.6;
  private usePointerControl = false;
  private controlMode: ControlMode = 'follow';
  private hitStopTimer = 0;

  constructor(
    canvas: HTMLCanvasElement,
    save: SaveData,
    audio: SoundEngine,
    callbacks: EngineCallbacks,
    sharedGamepad?: GamepadManager
  ) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Unable to acquire 2D canvas context');
    this.ctx = ctx;
    this.renderer = new PixelArtRenderer();
    this.saveRef = save;
    this.audio = audio;
    this.callbacks = callbacks;
    this.controlMode = save.controlMode;
    this.currentShipId = save.selectedShip;
    this.ownsGamepad = !sharedGamepad;
    this.gamepad =
      sharedGamepad ??
      new GamepadManager((connected, name) => {
        this.callbacks.onGamepadChange?.(connected, name);
      });

    this.onResize();
    this.bindEvents();
    this.lastFrameTime = performance.now();
    this.loop(this.lastFrameTime);
  }

  public setControlMode(mode: ControlMode): void {
    this.controlMode = mode;
  }

  public setHangarPreview(shipId: ShipId, stageId: number): void {
    if (shipId !== this.currentShipId) {
      this.currentShipId = shipId;
      this.flashColor = '#38bdf8';
      this.flashAlpha = 0.2;
    }
    this.stageTheme = getStageDef(stageId).theme;
  }

  public syncDrones(save: SaveData): void {
    this.saveRef = save;
    this.drones = buildDroneSquad(save, this.playerX, this.playerZ);
  }

  public enterHangar(shipId: ShipId, stageId: number): void {
    this.clearCombatEntities();
    this.mode = 'hangar';
    this.setHangarPreview(shipId, stageId);
    this.syncDrones(this.saveRef);
    this.audio.stopAnnouncer();
    this.audio.setMusicMode('hangar');
  }

  public startMission(stageId: number, difficulty: DifficultyId, save: SaveData): void {
    this.saveRef = save;
    this.stageId = stageId;
    this.difficulty = difficulty;
    this.hitStopTimer = 0;
    this.clearCombatEntities();
    this.setHangarPreview(save.selectedShip, stageId);

    this.stats = computePlayerStats(save);
    this.hp = this.stats.maxHp;
    this.maxHp = this.stats.maxHp;
    this.playerX = 0;
    this.playerZ = 5.6;
    this.drones = buildDroneSquad(save, this.playerX, this.playerZ);
    this.playerVx = 0;
    this.playerVz = 0;
    this.invulnTimer = 1.2;
    this.untouched = true;
    this.mainFireTimer = 0.2;
    this.wingFireTimer = 0.35;
    this.missileTimer = 1.0;
    this.teslaTimer = 0.65;
    this.rearFlakTimer = 0.45;
    this.railgunTimer = 1.1;
    this.overdriveTimer = 0;
    this.dashTimer = 0;
    this.dashCooldownTimer = 0;
    this.dashDirX = 0;
    this.dashDirZ = -1;

    this.shieldCharges = this.stats.shieldCharges;
    this.laserCharges = this.stats.laserCharges;
    this.bombCharges = this.stats.bombCharges;
    this.shieldTimer = 0;
    this.laserTimer = 0;

    this.missionTime = 0;
    this.score = 0;
    this.starsCollected = 0;
    this.enemiesSpawned = 0;
    this.enemiesKilled = 0;
    this.astronautsTotal = 0;
    this.astronautsRescued = 0;
    this.bossWarningShown = false;
    this.missionEnding = false;
    this.isEndless = stageId === ENDLESS_STAGE_ID;
    this.endlessWave = 1;
    this.endlessBossStageId = 1;
    this.endlessWaveTimer = 0;
    this.comboCount = 0;
    this.comboTimer = 0;
    this.maxCombo = 0;
    this.grazeCount = 0;
    this.grazeMeter = 0;
    this.lastGrazeCalloutTime = -10;
    this.allRescuedAnnounced = false;
    this.autoShieldUsed = false;
    this.missionUnlockedCards = [];
    this.screenShake = 0;
    this.flashAlpha = 0;
    this.squadRemaining.clear();
    this.pendingSpawns = [];

    if (this.isEndless) {
      this.stageTheme = 'shipyard';
      this.bossSpawnTime = 999999;
      this.startEndlessWave(1);
    } else {
      const script = buildStageScript(stageId);
      this.bossSpawnTime = script.bossSpawnTime;
      this.enqueueWaveEvents(script.events, 0);
    }

    this.usePointerControl = false;
    this.mode = 'playing';
    this.audio.unlock();
    this.audio.setMusicMode('combat');
    this.audio.announce('launch');
    this.emitHud();
  }

  private getComboMult(): number {
    return Math.min(5.0, 1 + Math.floor(this.comboCount / 4) * 0.5);
  }

  private startEndlessWave(waveNum: number): void {
    this.endlessWave = waveNum;
    const themes: StageTheme[] = ['shipyard', 'asteroids', 'dreadnought', 'solar', 'cryo', 'singularity'];
    this.stageTheme = themes[Math.floor((waveNum - 1) / 3) % themes.length];
    const wave = buildEndlessWave(waveNum);
    this.endlessBossStageId = wave.bossStageId;
    this.bossWarningShown = !wave.hasBoss;
    this.bossSpawnTime = wave.hasBoss ? this.missionTime + 18.2 : 999999;
    this.enqueueWaveEvents(wave.events, this.missionTime);
    this.emitWorldCallout(
      wave.hasBoss ? `WAVE ${waveNum} · BOSS RUSH!` : `WAVE ${waveNum}`,
      0,
      -2.2,
      wave.hasBoss ? 'red' : 'cyan'
    );
  }

  private enqueueWaveEvents(events: WaveSpawnEvent[], timeOffset: number): void {
    for (const ev of events) {
      if (ev.type === 'squad') {
        const count = ev.count ?? 4;
        const spacing = ev.spacing ?? 0.45;
        const squadId = this.nextSquadId++;
        this.squadRemaining.set(squadId, count);
        for (let i = 0; i < count; i++) {
          const spread = ev.spreadX ?? 0;
          const offsetX = count > 1 && spread > 0 ? (i - (count - 1) / 2) * spread : 0;
          this.pendingSpawns.push({
            time: timeOffset + ev.time + i * spacing,
            event: ev,
            squadId,
            offsetX,
          });
        }
      } else {
        if (ev.type === 'astronaut') {
          this.astronautsTotal++;
        }
        this.pendingSpawns.push({
          time: timeOffset + ev.time,
          event: ev,
          squadId: null,
          offsetX: 0,
        });
      }
    }
    this.pendingSpawns.sort((a, b) => a.time - b.time);
  }

  public setPaused(paused: boolean): void {
    if (this.mode !== 'playing' && this.mode !== 'paused') return;
    this.mode = paused ? 'paused' : 'playing';
    if (paused) this.audio.stopAnnouncer();
  }

  public isPaused(): boolean {
    return this.mode === 'paused';
  }

  public activateShield(): boolean {
    if (this.mode !== 'playing' || this.shieldCharges <= 0 || this.shieldTimer > 0.2) return false;
    this.shieldCharges--;
    this.shieldTimer = this.stats.shieldDuration;
    this.audio.playShieldActivate();
    this.audio.announce('shield');
    this.emitWorldCallout('SHIELD ONLINE', this.playerX, this.playerZ - 1.2, 'cyan');
    this.emitHud();
    return true;
  }

  public activateLaser(): boolean {
    if (this.mode !== 'playing' || this.laserCharges <= 0 || this.laserTimer > 0.2) return false;
    this.laserCharges--;
    this.laserTimer = this.stats.laserDuration;
    this.laserDamageTick = 0;
    this.audio.playLaserActivate();
    this.audio.announce('laser');
    this.emitWorldCallout('ORBITAL LASER', this.playerX, this.playerZ - 1.2, 'cyan');
    this.emitHud();
    return true;
  }

  public activateMegaBomb(): boolean {
    if (this.mode !== 'playing' || this.bombCharges <= 0) return false;
    this.bombCharges--;
    this.audio.playMegaBomb();
    this.audio.announce('bomb');
    this.gamepad.rumble(320, 0.9, 0.65);
    this.screenShake = Math.max(this.screenShake, 0.9);
    this.flashColor = '#7dd3fc';
    this.flashAlpha = 0.5;

    this.spawnRing(this.playerX, this.playerZ, '#7dd3fc', 4.6);
    this.spawnRing(this.playerX, this.playerZ, '#facc15', 3.4);

    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      if (!p.fromPlayer) {
        this.spawnSparks(p.x, p.z, '#7dd3fc', 2);
        this.projectiles.splice(i, 1);
      }
    }

    const bombDmg = this.stats.bombDamage;
    for (const e of [...this.enemies]) {
      if (!this.enemies.includes(e)) continue;
      this.damageEnemy(e, bombDmg);
    }
    for (const h of [...this.hazards]) {
      if (!this.hazards.includes(h)) continue;
      this.damageHazard(h, bombDmg);
    }

    if (this.boss && !this.boss.dying) {
      for (const sp of this.boss.subParts) {
        if (sp.alive) this.damageBossSubPart(this.boss, sp, bombDmg * 0.7);
      }
      this.damageBossCore(this.boss, bombDmg * 0.85);
    }

    this.emitWorldCallout('MEGA BOMB!', this.playerX, this.playerZ - 1.6, 'gold');
    this.emitHud();
    return true;
  }

  public activateDash(): boolean {
    if (
      this.mode !== 'playing' ||
      this.missionEnding ||
      this.stats.afterburnerLevel <= 0 ||
      this.dashCooldownTimer > 0 ||
      this.dashTimer > 0
    ) {
      return false;
    }

    let dx = 0;
    let dz = 0;
    if (this.keys.has('a') || this.keys.has('arrowleft')) dx -= 1;
    if (this.keys.has('d') || this.keys.has('arrowright')) dx += 1;
    if (this.keys.has('w') || this.keys.has('arrowup')) dz -= 1;
    if (this.keys.has('s') || this.keys.has('arrowdown')) dz += 1;
    if (dx === 0 && dz === 0 && this.gamepadState) {
      if (Math.hypot(this.gamepadState.moveX, this.gamepadState.moveZ) > 0.12) {
        dx = this.gamepadState.moveX;
        dz = this.gamepadState.moveZ;
      }
    }
    if (dx === 0 && dz === 0 && Math.hypot(this.playerVx, this.playerVz) > 1.2) {
      dx = this.playerVx;
      dz = this.playerVz;
    }
    const len = Math.hypot(dx, dz);
    if (len > 0.01) {
      this.dashDirX = dx / len;
      this.dashDirZ = dz / len;
    } else {
      this.dashDirX = 0;
      this.dashDirZ = -1;
    }

    this.dashTimer = 0.28;
    this.dashCooldownTimer = this.stats.dashCooldown;
    this.invulnTimer = Math.max(this.invulnTimer, 0.36);
    this.screenShake = Math.max(this.screenShake, 0.22);
    this.audio.playDash();
    this.gamepad.rumble(110, 0.45, 0.35);
    this.spawnRing(this.playerX, this.playerZ, '#38bdf8', 2.8);

    // Plasma shockwave damages nearby enemies and hazards!
    const blastDmg = 35 + this.stats.afterburnerLevel * 15;
    for (const e of [...this.enemies]) {
      if (!this.enemies.includes(e)) continue;
      if (Math.hypot(e.x - this.playerX, e.z - this.playerZ) <= 3.8 + e.radius) {
        this.damageEnemy(e, blastDmg);
      }
    }
    for (const h of [...this.hazards]) {
      if (!this.hazards.includes(h)) continue;
      if (Math.hypot(h.x - this.playerX, h.z - this.playerZ) <= 3.8 + h.radius) {
        this.damageHazard(h, blastDmg);
      }
    }

    this.emitWorldCallout('AFTERBURNER!', this.playerX, this.playerZ - 1.2, 'cyan');
    this.emitHud();
    return true;
  }

  private clearCombatEntities(): void {
    this.projectiles = [];
    this.enemies = [];
    this.hazards = [];
    this.decks = [];
    this.delayedExplosions = [];
    this.lightningArcs = [];
    this.boss = null;
    this.stars = [];
    this.astronauts = [];
    this.pickups = [];
    this.particles = [];
    this.pendingSpawns = [];
    this.playerTrail = [];
    this.muzzleFlash = 0;
    this.flashAlpha = 0;
    this.screenShake = 0;
    this.hitStopTimer = 0;
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.onResize);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    this.canvas.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
  }

  private readonly onResize = (): void => {
    this.viewW = window.innerWidth;
    this.viewH = window.innerHeight;
    this.dpr = 1;
    this.canvas.width = Math.max(1, Math.round(this.viewW * this.dpr));
    this.canvas.height = Math.max(1, Math.round(this.viewH * this.dpr));
    this.canvas.style.width = `${this.viewW}px`;
    this.canvas.style.height = `${this.viewH}px`;
    this.renderer.resize(this.viewW, this.viewH);
  };

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    const k = e.key.toLowerCase();
    this.keys.add(k);
    if (this.mode === 'playing') {
      if (k === '1' || k === 'q') this.activateShield();
      else if (k === '2' || k === 'e') this.activateLaser();
      else if (k === '3' || k === 'r') this.activateMegaBomb();
      else if (k === 'shift' || k === ' ') this.activateDash();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) {
        e.preventDefault();
      }
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
        this.usePointerControl = false;
      }
    }
  };

  private readonly onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.key.toLowerCase());
  };

  private readonly onPointerDown = (e: PointerEvent): void => {
    this.audio.unlock();
    if (this.mode !== 'playing') return;
    const rect = this.canvas.getBoundingClientRect();
    const hit = this.renderer.screenToWorld(e.clientX - rect.left, e.clientY - rect.top, this.viewW, this.viewH);
    this.pointerDown = true;
    this.pointerActive = true;
    this.usePointerControl = true;
    this.pointerWorldX = hit.wx;
    this.pointerWorldZ = hit.wz;
    this.dragStartWorldX = hit.wx;
    this.dragStartWorldZ = hit.wz;
    this.dragShipStartX = this.playerX;
    this.dragShipStartZ = this.playerZ;
  };

  private readonly onPointerMove = (e: PointerEvent): void => {
    if (this.mode !== 'playing') return;
    const isTouch = e.pointerType === 'touch';
    if (!this.pointerDown && (this.controlMode === 'drag' || isTouch)) return;
    const rect = this.canvas.getBoundingClientRect();
    const hit = this.renderer.screenToWorld(e.clientX - rect.left, e.clientY - rect.top, this.viewW, this.viewH);
    this.pointerActive = true;
    this.usePointerControl = true;
    if (this.controlMode === 'drag' || isTouch) {
      this.pointerWorldX = this.dragShipStartX + (hit.wx - this.dragStartWorldX) * 1.15;
      this.pointerWorldZ = this.dragShipStartZ + (hit.wz - this.dragStartWorldZ) * 1.15;
    } else {
      this.pointerWorldX = hit.wx;
      this.pointerWorldZ = hit.wz;
    }
  };

  private readonly onPointerUp = (): void => {
    this.pointerDown = false;
  };

  private readonly loop = (now: number): void => {
    this.rafId = requestAnimationFrame(this.loop);
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastFrameTime) / 1000));
    this.lastFrameTime = now;
    this.totalTime += dt;

    this.pollGamepad();

    if (this.mode === 'hangar') {
      this.scrollOffset += dt * 1.25;
      this.flashAlpha = Math.max(0, this.flashAlpha - dt * 1.4);
      this.screenShake = 0;
    } else if (this.mode === 'playing') {
      if (this.hitStopTimer > 0) {
        this.hitStopTimer = Math.max(0, this.hitStopTimer - dt);
      } else {
        this.updateCombat(dt);
      }
    } else if (this.mode === 'debrief') {
      this.scrollOffset += dt * 1.2;
      this.updateParticles(dt);
      this.flashAlpha = Math.max(0, this.flashAlpha - dt * 1.4);
      this.screenShake = Math.max(0, this.screenShake - dt * 2.4);
    }

    this.renderFrame();
  };

  private pollGamepad(): void {
    const gp = this.gamepad.poll();
    this.gamepadState = gp;
    if (!gp.connected) return;
    if (gp.anyInput) {
      this.audio.unlock();
    }

    if (this.mode === 'playing') {
      if (Math.abs(gp.moveX) > 0.01 || Math.abs(gp.moveZ) > 0.01) {
        this.usePointerControl = false;
      }
      if (gp.shieldPressed) this.activateShield();
      if (gp.laserPressed) this.activateLaser();
      if (gp.bombPressed) this.activateMegaBomb();
      if (gp.dashPressed) this.activateDash();
      if (gp.pausePressed) this.callbacks.onGamepadMenuAction?.('pause');
    } else {
      if (gp.pausePressed) this.callbacks.onGamepadMenuAction?.('pause');
      else if (gp.confirmPressed) this.callbacks.onGamepadMenuAction?.('confirm');
      else if (gp.backPressed) this.callbacks.onGamepadMenuAction?.('back');
      else if (gp.prevTabPressed) this.callbacks.onGamepadMenuAction?.('prevTab');
      else if (gp.nextTabPressed) this.callbacks.onGamepadMenuAction?.('nextTab');
      else if (gp.navUpPressed) this.callbacks.onGamepadMenuAction?.('navUp');
      else if (gp.navDownPressed) this.callbacks.onGamepadMenuAction?.('navDown');
      else if (gp.navLeftPressed) this.callbacks.onGamepadMenuAction?.('navLeft');
      else if (gp.navRightPressed) this.callbacks.onGamepadMenuAction?.('navRight');
    }
  }

  private updateCombat(dt: number): void {
    this.missionTime += dt;
    this.scrollOffset += dt * (this.boss ? 2.1 : 3.2);
    this.screenShake = Math.max(0, this.screenShake - dt * 2.4);
    this.flashAlpha = Math.max(0, this.flashAlpha - dt * 1.8);

    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) {
        this.comboCount = 0;
      }
    }

    for (let i = this.lightningArcs.length - 1; i >= 0; i--) {
      const arc = this.lightningArcs[i];
      arc.life -= dt;
      arc.alpha = Math.max(0, arc.life / arc.maxLife);
      if (arc.life <= 0) this.lightningArcs.splice(i, 1);
    }

    this.updatePlayer(dt);
    this.updateDrones(dt);
    this.processSpawnQueue();
    this.updateWeapons(dt);
    this.updateProjectiles(dt);
    this.updateDecks(dt);
    this.updateHazards(dt);
    this.updateEnemies(dt);
    this.updateBoss(dt);
    this.updateDelayedExplosions(dt);
    this.updateStars(dt);
    this.updateAstronauts(dt);
    this.updatePickups(dt);
    this.updateParticles(dt);

    // Endless Survival wave advancement when all threats cleared
    if (
      this.isEndless &&
      !this.missionEnding &&
      this.pendingSpawns.length === 0 &&
      this.enemies.length === 0 &&
      this.delayedExplosions.length === 0 &&
      !this.boss
    ) {
      this.endlessWaveTimer += dt;
      if (this.endlessWaveTimer >= 1.45) {
        this.endlessWaveTimer = 0;
        const waveBonus = Math.round((10 + this.endlessWave * 4) * this.stats.starValueMult);
        this.starsCollected += waveBonus;
        this.score += Math.round(600 * this.endlessWave * this.getComboMult());
        this.hp = Math.min(this.maxHp, this.hp + Math.round(this.maxHp * 0.1));
        this.emitWorldCallout(`WAVE ${this.endlessWave} CLEAR! +${waveBonus}★`, 0, 1.5, 'gold');
        if (this.endlessWave % 2 === 0) {
          this.spawnRandomPickup(0, -6.0);
        }
        this.audio.setMusicMode('combat');
        this.startEndlessWave(this.endlessWave + 1);
      }
    } else {
      this.endlessWaveTimer = 0;
    }

    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= 0.05) {
      this.hudEmitAccum = 0;
      this.emitHud();
    }
  }

  private updatePlayer(dt: number): void {
    if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    if (this.overdriveTimer > 0) this.overdriveTimer = Math.max(0, this.overdriveTimer - dt);
    if (this.shieldTimer > 0) this.shieldTimer = Math.max(0, this.shieldTimer - dt);
    if (this.laserTimer > 0) this.laserTimer = Math.max(0, this.laserTimer - dt);
    if (this.dashCooldownTimer > 0) this.dashCooldownTimer = Math.max(0, this.dashCooldownTimer - dt);

    const prevX = this.playerX;
    const prevZ = this.playerZ;

    if (this.dashTimer > 0) {
      this.dashTimer = Math.max(0, this.dashTimer - dt);
      const dashSpd = this.stats.speed * 2.6;
      this.playerX += this.dashDirX * dashSpd * dt;
      this.playerZ += this.dashDirZ * dashSpd * dt;
      if (Math.random() < 0.7) {
        this.spawnSparks(this.playerX, this.playerZ + 0.5, '#67e8f9', 2);
      }
    } else {
      let kx = 0;
      let kz = 0;
      if (this.keys.has('a') || this.keys.has('arrowleft')) kx -= 1;
      if (this.keys.has('d') || this.keys.has('arrowright')) kx += 1;
      if (this.keys.has('w') || this.keys.has('arrowup')) kz -= 1;
      if (this.keys.has('s') || this.keys.has('arrowdown')) kz += 1;

      const gx = this.gamepadState?.moveX ?? 0;
      const gz = this.gamepadState?.moveZ ?? 0;

      if (kx !== 0 || kz !== 0) {
        const len = Math.hypot(kx, kz);
        this.playerX += (kx / len) * this.stats.speed * dt;
        this.playerZ += (kz / len) * this.stats.speed * dt;
      } else if (gx !== 0 || gz !== 0) {
        this.playerX += gx * this.stats.speed * dt;
        this.playerZ += gz * this.stats.speed * dt;
      } else if (this.usePointerControl && this.pointerActive) {
        const followRate = Math.min(1, dt * 15);
        this.playerX += (this.pointerWorldX - this.playerX) * followRate;
        this.playerZ += (this.pointerWorldZ - this.playerZ) * followRate;
      }
    }

    this.playerX = Math.max(-ARENA_X, Math.min(ARENA_X, this.playerX));
    this.playerZ = Math.max(ARENA_Z_MIN, Math.min(ARENA_Z_MAX, this.playerZ));
    this.playerVx = (this.playerX - prevX) / dt;
    this.playerVz = (this.playerZ - prevZ) / dt;
    if (this.muzzleFlash > 0) this.muzzleFlash = Math.max(0, this.muzzleFlash - dt * 9);

    this.playerTrail.unshift({ x: this.playerX, z: this.playerZ });
    if (this.playerTrail.length > 14) this.playerTrail.pop();

    if (this.laserTimer > 0) {
      this.applyLaserDamage(dt);
    }
  }

  private updateDrones(dt: number): void {
    if (this.drones.length === 0) return;
    updateDroneFormation(this.drones, this.playerX, this.playerZ, this.missionTime, dt);
    if (this.missionEnding) return;

    const flakRange = DRONE_TUNING.flak.range;
    for (const d of this.drones) {
      if (d.id !== 'flak') continue;
      if (!tickFlakDrone(d, dt)) continue;
      const target = this.findNearestEnemyTarget(d.x, d.z);
      if (!target) continue;
      const dx = target.x - d.x;
      const dz = target.z - d.z;
      const dist = Math.hypot(dx, dz);
      if (dist > flakRange + 3.5) continue;

      const baseAngle = Math.atan2(dx, dz);
      const dmg = getFlakDamage(d);
      const spd = 28;
      for (const spread of [-0.075, 0.075]) {
        const a = baseAngle + spread;
        this.projectiles.push({
          x: d.x + Math.sin(a) * 0.35,
          z: d.z + Math.cos(a) * 0.35,
          vx: Math.sin(a) * spd,
          vz: Math.cos(a) * spd,
          damage: dmg,
          radius: 0.22,
          fromPlayer: true,
          homing: false,
          kind: 'flak',
          age: 0,
          life: 1.8,
        });
      }
      this.spawnSparks(d.x, d.z - 0.3, '#fb923c', 2);
    }
  }

  private applyLaserDamage(dt: number): void {
    const dps = this.stats.laserDps;
    const beamHalfWidth = 1.15;
    this.laserDamageTick += dt;
    const emitSparks = this.laserDamageTick >= 0.06;
    if (emitSparks) this.laserDamageTick = 0;

    for (const e of [...this.enemies]) {
      if (!this.enemies.includes(e)) continue;
      if (e.z < this.playerZ - 0.3 && Math.abs(e.x - this.playerX) < beamHalfWidth + e.radius) {
        this.damageEnemy(e, dps * dt);
        if (emitSparks) this.spawnSparks(e.x, e.z + 0.4, '#7dd3fc', 2);
      }
    }

    for (const h of [...this.hazards]) {
      if (!this.hazards.includes(h)) continue;
      const hw = h.kind === 'laserGate' ? h.width * 0.5 : h.radius;
      if (h.z < this.playerZ - 0.2 && Math.abs(h.x - this.playerX) < beamHalfWidth + hw) {
        this.damageHazard(h, dps * dt);
        if (emitSparks) this.spawnSparks(this.playerX, h.z + 0.3, '#7dd3fc', 2);
      }
    }

    if (this.boss && !this.boss.dying) {
      for (const sp of this.boss.subParts) {
        if (!sp.alive) continue;
        if (sp.z < this.playerZ && Math.abs(sp.x - this.playerX) < beamHalfWidth + 1.1) {
          this.damageBossSubPart(this.boss, sp, dps * dt);
          if (emitSparks) this.spawnSparks(sp.x, sp.z + 0.8, '#7dd3fc', 2);
        }
      }
      if (this.boss.z < this.playerZ && Math.abs(this.boss.x - this.playerX) < beamHalfWidth + 2.2) {
        this.damageBossCore(this.boss, dps * dt);
        if (emitSparks) this.spawnSparks(this.playerX, this.boss.z + 1.4, '#7dd3fc', 3);
      }
    }
  }

  private updateWeapons(dt: number): void {
    if (this.missionEnding) return;
    const rateBoost = this.overdriveTimer > 0 ? 1.45 : 1.0;

    this.mainFireTimer -= dt * rateBoost;
    if (this.mainFireTimer <= 0) {
      this.mainFireTimer = this.stats.mainFireInterval;
      this.fireMainCannon();
    }

    if (this.stats.wingLevel > 0) {
      this.wingFireTimer -= dt * rateBoost;
      if (this.wingFireTimer <= 0) {
        this.wingFireTimer = Math.max(0.16, 0.34 - this.stats.wingLevel * 0.032);
        this.fireWingCannons();
      }
    }

    if (this.stats.missileLevel > 0) {
      this.missileTimer -= dt;
      if (this.missileTimer <= 0) {
        this.missileTimer = this.stats.missileInterval;
        this.fireMissiles();
      }
    }

    if (this.stats.teslaLevel > 0) {
      this.teslaTimer -= dt * rateBoost;
      if (this.teslaTimer <= 0) {
        if (this.fireTeslaCoil()) {
          this.teslaTimer = this.stats.teslaInterval;
        } else {
          this.teslaTimer = 0.25;
        }
      }
    }

    if (this.stats.rearFlakLevel > 0) {
      this.rearFlakTimer -= dt * rateBoost;
      if (this.rearFlakTimer <= 0) {
        this.rearFlakTimer = this.stats.rearFlakInterval;
        this.fireRearFlak();
      }
    }

    if (this.stats.railgunLevel > 0) {
      this.railgunTimer -= dt * rateBoost;
      if (this.railgunTimer <= 0) {
        this.railgunTimer = this.stats.railgunInterval;
        this.fireRailgun();
      }
    }
  }

  private fireMainCannon(): void {
    const isCrit = this.stats.critChance > 0 && Math.random() < this.stats.critChance;
    const dmg = this.stats.mainDamage * (this.overdriveTimer > 0 ? 1.2 : 1.0) * (isCrit ? 2.0 : 1.0);
    const kind = this.overdriveTimer > 0 || isCrit ? 'overdrive' : 'main';
    const barrels = this.stats.mainBarrels;
    const offsets =
      barrels === 4
        ? [-0.54, -0.18, 0.18, 0.54]
        : barrels === 3
          ? [-0.42, 0, 0.42]
          : [-0.28, 0.28];

    for (const ox of offsets) {
      this.projectiles.push({
        x: this.playerX + ox,
        z: this.playerZ - 1.1,
        vx: ox * 0.35,
        vz: -34,
        damage: dmg,
        radius: 0.26,
        fromPlayer: true,
        homing: false,
        kind,
        age: 0,
        life: 3.5,
      });
    }
    this.muzzleFlash = 1.0;
    this.audio.playPlayerShot(this.overdriveTimer > 0);
  }

  private fireWingCannons(): void {
    const dmg = this.stats.wingDamage;
    for (const side of [-1, 1]) {
      this.projectiles.push({
        x: this.playerX + side * 1.1,
        z: this.playerZ - 0.3,
        vx: side * 6.5,
        vz: -29,
        damage: dmg,
        radius: 0.24,
        fromPlayer: true,
        homing: false,
        kind: 'wing',
        age: 0,
        life: 3.5,
      });
    }
  }

  private fireMissiles(): void {
    const count = this.stats.missileCount;
    const sides = count === 2 ? [-1, 1] : [Math.random() < 0.5 ? -1 : 1];
    for (const side of sides) {
      this.projectiles.push({
        x: this.playerX + side * 1.25,
        z: this.playerZ - 0.1,
        vx: side * 4.5,
        vz: -16,
        damage: this.stats.missileDamage,
        radius: 0.38,
        fromPlayer: true,
        homing: true,
        kind: 'missile',
        age: 0,
        life: 4.2,
      });
    }
    this.audio.playMissile();
  }

  private fireTeslaCoil(): boolean {
    const maxRange = 7.8;
    const maxJumps = this.stats.teslaJumps;
    const dmg = this.stats.teslaDamage;
    const visited = new Set<number>();

    type ZapTarget = { id: number; x: number; z: number; apply: () => void };
    const candidates: ZapTarget[] = [];
    for (const e of this.enemies) {
      if (e.z < -13.2 || e.z > 10.5) continue;
      candidates.push({ id: e.id, x: e.x, z: e.z, apply: () => this.damageEnemy(e, dmg) });
    }
    for (const h of this.hazards) {
      if (h.z < -13.2 || h.z > 10.5) continue;
      candidates.push({ id: h.id, x: h.x, z: h.z, apply: () => this.damageHazard(h, dmg) });
    }
    if (this.boss && !this.boss.dying) {
      const b = this.boss;
      candidates.push({ id: -1, x: b.x, z: b.z, apply: () => this.damageBossCore(b, dmg) });
    }

    let curX = this.playerX;
    let curZ = this.playerZ - 0.5;
    let hitCount = 0;

    for (let jump = 0; jump < maxJumps; jump++) {
      let best: ZapTarget | null = null;
      let bestDist = maxRange;
      for (const c of candidates) {
        if (visited.has(c.id)) continue;
        const d = Math.hypot(c.x - curX, c.z - curZ);
        if (d <= bestDist) {
          bestDist = d;
          best = c;
        }
      }
      if (!best) break;
      visited.add(best.id);
      this.lightningArcs.push({
        x1: curX,
        z1: curZ,
        x2: best.x,
        z2: best.z,
        alpha: 1,
        life: 0.22,
        maxLife: 0.22,
      });
      this.spawnSparks(best.x, best.z, '#67e8f9', 4);
      best.apply();
      curX = best.x;
      curZ = best.z;
      hitCount++;
    }

    if (hitCount > 0) {
      this.audio.playTeslaZap();
      return true;
    }
    return false;
  }

  private fireRearFlak(): void {
    const count = this.stats.rearFlakCount;
    const dmg = this.stats.rearFlakDamage;
    const spd = 22;
    const spreadAngles =
      count === 4
        ? [-0.95, -0.35, 0.35, 0.95]
        : count === 3
          ? [-0.75, 0, 0.75]
          : [-0.55, 0.55];
    for (const ang of spreadAngles) {
      this.projectiles.push({
        x: this.playerX + Math.sin(ang) * 0.6,
        z: this.playerZ + 0.7,
        vx: Math.sin(ang) * spd,
        vz: Math.cos(ang) * spd,
        damage: dmg,
        radius: 0.28,
        fromPlayer: true,
        homing: false,
        kind: 'rearFlak',
        age: 0,
        life: 1.5,
      });
    }
  }

  private fireRailgun(): void {
    const isCrit = this.stats.critChance > 0 && Math.random() < this.stats.critChance;
    const dmg = this.stats.railgunDamage * (isCrit ? 1.8 : 1.0);
    this.projectiles.push({
      x: this.playerX,
      z: this.playerZ - 1.4,
      vx: 0,
      vz: -46,
      damage: dmg,
      radius: 0.52,
      fromPlayer: true,
      homing: false,
      kind: 'railgun',
      age: 0,
      life: 1.6,
      piercing: true,
      hitIds: new Set<number>(),
    });
    this.spawnSparks(this.playerX, this.playerZ - 1.4, '#67e8f9', 5);
    this.audio.playRailgun();
  }

  private spawnEnemyBullet(x: number, z: number, vx: number, vz: number, heavy = false): void {
    const diff = getDifficultyDef(this.difficulty);
    this.projectiles.push({
      x,
      z,
      vx: vx * diff.enemyBulletSpeedMult,
      vz: vz * diff.enemyBulletSpeedMult,
      damage: heavy ? 22 : 14,
      radius: heavy ? 0.34 : 0.25,
      fromPlayer: false,
      homing: false,
      kind: heavy ? 'enemyHeavy' : 'enemy',
      age: 0,
      life: 4.5,
    });
  }

  private processSpawnQueue(): void {
    if (!this.bossWarningShown && this.missionTime >= this.bossSpawnTime - 2.4) {
      this.bossWarningShown = true;
      const bossStageId = this.isEndless ? this.endlessBossStageId : this.stageId;
      const stageDef = getStageDef(bossStageId);
      this.audio.playBossWarning();
      this.audio.announce('bossWarning');
      this.callbacks.onBossWarning(
        stageDef.bossName,
        this.isEndless ? `WAVE ${this.endlessWave} BOSS RUSH` : stageDef.bossSubtitle
      );
    }

    while (this.pendingSpawns.length > 0 && this.pendingSpawns[0].time <= this.missionTime) {
      const next = this.pendingSpawns.shift()!;
      const ev = next.event;
      if (ev.type === 'astronaut') {
        this.astronauts.push({
          x: ev.astronautX ?? 0,
          z: -14.2,
          progress: 0,
          age: 0,
          beaming: false,
          rescued: false,
        });
      } else if (ev.type === 'hazard' && ev.hazardKind) {
        this.spawnHazard(ev.hazardKind, ev.hazardX ?? 0, ev.hazardWidth);
      } else if (ev.type === 'deck' && ev.deckVariant) {
        this.spawnDeckSetPiece(ev.deckVariant, ev.deckX ?? 0);
      } else if (ev.type === 'boss') {
        this.spawnBoss();
      } else if (ev.enemyKind) {
        this.spawnEnemy(
          ev.enemyKind,
          (ev.startX ?? 0) + next.offsetX,
          ev.pattern ?? 'straight',
          ev.speed ?? 5,
          ev.hpMult ?? 1,
          next.squadId
        );
      }
    }
  }

  private spawnHazard(kind: HazardKind, x: number, width?: number): Hazard2D {
    const diff = getDifficultyDef(this.difficulty);
    const baseHp: Record<HazardKind, number> = {
      asteroidWall: 95,
      laserGate: 110,
      plasmaVent: 120,
      cryoShard: 85,
      voidPortal: 145,
      fuelSilo: 32,
      supplyCrate: 28,
    };
    const radiusMap: Record<HazardKind, number> = {
      asteroidWall: 1.35,
      laserGate: 1.0,
      plasmaVent: 1.15,
      cryoShard: 1.25,
      voidPortal: 1.35,
      fuelSilo: 1.0,
      supplyCrate: 0.95,
    };
    const speedMap: Record<HazardKind, number> = {
      asteroidWall: 3.4,
      laserGate: 2.8,
      plasmaVent: 2.1,
      cryoShard: 3.0,
      voidPortal: 1.9,
      fuelSilo: 2.8,
      supplyCrate: 2.8,
    };
    const maxHp = Math.round(baseHp[kind] * (kind === 'fuelSilo' || kind === 'supplyCrate' ? 1 : diff.enemyHpMult));
    const h: Hazard2D = {
      id: this.nextHazardId++,
      kind,
      x: Math.max(-6.2, Math.min(6.2, x)),
      z: -14.8,
      hp: maxHp,
      maxHp,
      radius: radiusMap[kind],
      width: kind === 'laserGate' ? (width ?? 4.8) : radiusMap[kind] * 2,
      age: 0,
      active: false,
      telegraph: false,
      hitFlash: 0,
      speed: speedMap[kind],
      cycleTimer: 1.2,
      hitCooldown: 0,
    };
    this.hazards.push(h);
    return h;
  }

  private spawnDeckSetPiece(variant: DeckVariant, deckX: number): void {
    const width = variant === 'carrier' ? 5.6 : variant === 'barge' ? 5.8 : 6.2;
    const length = variant === 'carrier' ? 11.8 : variant === 'barge' ? 12.2 : 12.8;
    const clampedX = Math.max(-3.6, Math.min(3.6, deckX));
    const startZ = -21.5;

    const deck: Deck2D = {
      id: this.nextDeckId++,
      variant,
      x: clampedX,
      z: startZ,
      width,
      length,
      speed: 2.15,
      age: 0,
      turretsRemaining: 0,
      destroyed: false,
      destroyFade: 1,
      craters: [],
      smokeTimer: 0.25,
    };

    const layout: {
      turrets: Array<[number, number]>;
      silos: Array<[number, number]>;
      crates: Array<[number, number]>;
    } =
      variant === 'carrier'
        ? {
            turrets: [[-1.6, -3.5], [1.6, -3.5], [-1.6, 2.5], [1.6, 2.5]],
            silos: [[0, -0.8], [0, 3.8]],
            crates: [[0, -4.4]],
          }
        : variant === 'barge'
          ? {
              turrets: [[-1.7, -3.8], [1.7, -3.8], [0, 0.0], [-1.7, 3.5], [1.7, 3.5]],
              silos: [[-1.4, -1.0], [1.4, -1.0], [0, 2.2]],
              crates: [[0, -4.8]],
            }
          : {
              turrets: [[-1.8, -4.0], [1.8, -4.0], [-1.8, 0.0], [1.8, 0.0], [-1.8, 3.8], [1.8, 3.8]],
              silos: [[0, -2.0], [0, 2.0]],
              crates: [[-1.5, -4.9], [1.5, 4.9]],
            };

    this.decks.push(deck);
    const turretHpMult = variant === 'citadel' ? 2.8 : variant === 'barge' ? 2.5 : 2.2;
    for (const [ox, oz] of layout.turrets) {
      this.spawnEnemy('turret', clampedX + ox, 'straight', deck.speed, turretHpMult, null);
      const t = this.enemies[this.enemies.length - 1];
      if (t) {
        t.deckId = deck.id;
        t.deckOx = ox;
        t.deckOz = oz;
        t.onDeck = true;
        t.x = clampedX + ox;
        t.z = startZ + oz;
        deck.turretsRemaining++;
      }
    }

    for (const [ox, oz] of layout.silos) {
      const s = this.spawnHazard('fuelSilo', clampedX + ox);
      s.deckId = deck.id;
      s.deckOx = ox;
      s.deckOz = oz;
      s.x = clampedX + ox;
      s.z = startZ + oz;
    }

    for (const [ox, oz] of layout.crates) {
      const c = this.spawnHazard('supplyCrate', clampedX + ox);
      c.deckId = deck.id;
      c.deckOx = ox;
      c.deckOz = oz;
      c.x = clampedX + ox;
      c.z = startZ + oz;
    }

    this.audio.announce('dreadnought');
    this.emitWorldCallout('WARSHIP DETECTED BELOW!', clampedX, -7.5, 'red');
  }

  private addDeckCrater(deck: Deck2D, ox: number, oz: number): void {
    deck.craters.push({ ox, oz, age: 0 });
  }

  private onDeckTurretDestroyed(deckId: number, ox: number, oz: number): void {
    const deck = this.decks.find((d) => d.id === deckId);
    if (!deck) return;
    this.addDeckCrater(deck, ox, oz);
    deck.turretsRemaining = Math.max(0, deck.turretsRemaining - 1);

    if (deck.turretsRemaining <= 0 && !deck.destroyed) {
      deck.destroyed = true;
      deck.destroyFade = 1;
      for (let k = 0; k < 7; k++) {
        const ozBlast = -deck.length * 0.4 + k * (deck.length * 0.13);
        const oxBlast = k % 2 === 0 ? -0.9 : 0.9;
        this.delayedExplosions.push({
          delay: k * 0.1,
          x: deck.x + oxBlast,
          z: deck.z + ozBlast,
          color: k % 2 === 0 ? '#f97316' : '#fef08a',
          scale: 1.65,
          playSfx: true,
          shake: 0.48,
        });
      }
      const diff = getDifficultyDef(this.difficulty);
      this.score += Math.round(1500 * diff.scoreMult * this.getComboMult());
      this.spawnStarBurst(deck.x, deck.z, 20);
      this.spawnRandomPickup(deck.x, deck.z);
      this.hitStopTimer = Math.max(this.hitStopTimer, 0.06);
      this.screenShake = Math.max(this.screenShake, 0.78);
      this.flashAlpha = Math.max(this.flashAlpha, 0.22);
      this.flashColor = '#f97316';
      this.gamepad.rumble(360, 0.95, 0.7);
      this.emitWorldCallout('WARSHIP DESTROYED! +20★', deck.x, Math.max(-7, Math.min(4, deck.z)), 'gold');
    }
  }

  private updateDecks(dt: number): void {
    for (let i = this.decks.length - 1; i >= 0; i--) {
      const d = this.decks[i];
      d.age += dt;
      d.z += d.speed * dt;
      for (const c of d.craters) c.age += dt;

      if (d.craters.length > 0 || d.destroyed) {
        d.smokeTimer -= dt;
        if (d.smokeTimer <= 0) {
          d.smokeTimer = d.destroyed ? 0.09 : 0.16;
          if (d.craters.length > 0) {
            const c = d.craters[Math.floor(Math.random() * d.craters.length)];
            this.spawnSmokePuff(d.x + c.ox, d.z + c.oz, d.destroyed ? 0.9 : 0.65, true);
            if (Math.random() < 0.55) {
              this.spawnSparks(d.x + c.ox, d.z + c.oz, '#f97316', 2);
            }
          } else {
            this.spawnSmokePuff(
              d.x + (Math.random() - 0.5) * d.width * 0.6,
              d.z + (Math.random() - 0.5) * d.length * 0.6,
              0.9,
              true
            );
          }
        }
      }

      if (d.destroyed) {
        d.destroyFade = Math.max(0.55, d.destroyFade - dt * 0.25);
      }

      if (d.z - d.length * 0.5 > 14.5) {
        this.decks.splice(i, 1);
      }
    }
  }

  private triggerChainBlast(x: number, z: number, radius: number, dmg: number, chainDepth: number): void {
    const enemiesSnap = [...this.enemies];
    const hazardsSnap = [...this.hazards];

    const scale = 1.85 + Math.min(0.6, chainDepth * 0.15);
    this.spawnExplosion(x, z, '#f97316', scale);
    this.flashAlpha = Math.max(this.flashAlpha, 0.22);
    this.flashColor = '#f97316';
    this.screenShake = Math.max(this.screenShake, 0.52);
    this.hitStopTimer = Math.max(this.hitStopTimer, 0.032);
    this.gamepad.rumble(140, 0.7, 0.45);
    this.audio.playChainBlast(chainDepth);

    // Clear enemy bullets caught inside the explosion
    const clearR = radius * 0.85;
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      if (pr.fromPlayer) continue;
      if (Math.hypot(pr.x - x, pr.z - z) <= clearR) {
        this.spawnSparks(pr.x, pr.z, '#fef08a', 2);
        this.projectiles.splice(i, 1);
      }
    }

    // Blast nearby enemies
    for (const e of enemiesSnap) {
      if (!this.enemies.includes(e)) continue;
      if (Math.hypot(e.x - x, e.z - z) <= radius + e.radius) {
        const effDmg = e.onDeck ? dmg * 0.55 : dmg;
        this.damageEnemy(e, effDmg);
      }
    }

    // Blast boss / sub-parts if inside blast radius
    if (this.boss && !this.boss.dying) {
      for (const sp of this.boss.subParts) {
        if (!sp.alive) continue;
        if (Math.hypot(sp.x - x, sp.z - z) <= radius + 1.2) {
          this.damageBossSubPart(this.boss, sp, dmg * 0.75);
        }
      }
      if (Math.hypot(this.boss.x - x, this.boss.z - z) <= radius + 2.4) {
        this.damageBossCore(this.boss, dmg * 0.55);
      }
    }

    // Chain-detonate nearby fuel silos with a crisp 0.1s domino delay & damage other hazards
    for (const nh of hazardsSnap) {
      if (!this.hazards.includes(nh)) continue;
      if (Math.hypot(nh.x - x, nh.z - z) > radius + nh.radius) continue;
      if (nh.kind === 'fuelSilo') {
        if (!nh.detonated && chainDepth < 6) {
          nh.detonated = true;
          nh.hitFlash = 0.25;
          this.delayedExplosions.push({
            delay: 0.1,
            x: nh.x,
            z: nh.z,
            color: '#f97316',
            scale: 1.9,
            playSfx: false,
            shake: 0.52,
            blastRadius: radius,
            blastDmg: dmg,
            chainDepth: chainDepth + 1,
            targetHazardId: nh.id,
          });
        }
      } else {
        this.damageHazard(nh, dmg);
      }
    }

    this.emitWorldCallout(chainDepth > 0 ? `${chainDepth + 1}x CHAIN BLAST!` : 'CHAIN BLAST!', x, z - 0.6, 'gold');
  }

  private updateDelayedExplosions(dt: number): void {
    for (let i = this.delayedExplosions.length - 1; i >= 0; i--) {
      const de = this.delayedExplosions[i];
      de.delay -= dt;
      if (de.delay > 0) continue;
      this.delayedExplosions.splice(i, 1);

      if (de.targetHazardId !== undefined) {
        const idx = this.hazards.findIndex((h) => h.id === de.targetHazardId);
        if (idx === -1) continue;
        const h = this.hazards[idx];
        const bx = h.x;
        const bz = h.z;
        this.hazards.splice(idx, 1);
        if (h.deckId !== undefined) {
          const deck = this.decks.find((d) => d.id === h.deckId);
          if (deck) this.addDeckCrater(deck, h.deckOx ?? 0, h.deckOz ?? 0);
        }
        this.score += Math.round(240 * getDifficultyDef(this.difficulty).scoreMult * this.getComboMult());
        this.spawnStarBurst(bx, bz, 4);
        this.triggerChainBlast(bx, bz, de.blastRadius ?? 4.6, de.blastDmg ?? 135, de.chainDepth ?? 1);
      } else {
        this.spawnExplosion(de.x, de.z, de.color, de.scale);
        if (de.playSfx) {
          this.audio.playExplosion(de.scale >= 1.6 ? 'boss' : 'medium');
        }
        if (de.shake > 0) {
          this.screenShake = Math.max(this.screenShake, de.shake);
        }
      }
    }
  }

  private updateHazards(dt: number): void {
    for (const h of [...this.hazards]) {
      if (!this.hazards.includes(h)) continue;
      h.age += dt;
      if (h.deckId !== undefined) {
        const deck = this.decks.find((d) => d.id === h.deckId);
        if (deck) {
          h.x = deck.x + (h.deckOx ?? 0);
          h.z = deck.z + (h.deckOz ?? 0);
        } else {
          h.z += 2.15 * dt;
        }
      } else {
        h.z += h.speed * dt;
      }
      if (h.hitFlash > 0) h.hitFlash = Math.max(0, h.hitFlash - dt);
      if (h.hitCooldown > 0) h.hitCooldown = Math.max(0, h.hitCooldown - dt);

      if (h.kind === 'plasmaVent') {
        h.cycleTimer -= dt;
        if (!h.telegraph && !h.active && h.cycleTimer <= 0) {
          h.telegraph = true;
          h.cycleTimer = 1.0;
        } else if (h.telegraph && h.cycleTimer <= 0) {
          h.telegraph = false;
          h.active = true;
          h.cycleTimer = 1.2;
        } else if (h.active && h.cycleTimer <= 0) {
          h.active = false;
          h.cycleTimer = 1.4;
        }
        if (
          !this.missionEnding &&
          h.active &&
          h.hitCooldown <= 0 &&
          this.playerZ > h.z &&
          this.playerZ < h.z + 7.2 &&
          Math.abs(this.playerX - h.x) < 1.35
        ) {
          h.hitCooldown = 0.45;
          this.damagePlayer(18);
        }
      } else if (h.kind === 'voidPortal') {
        // Gently pull player toward rift + emit slow void orbs
        const dx = h.x - this.playerX;
        const dz = h.z - this.playerZ;
        const dist = Math.hypot(dx, dz);
        if (!this.missionEnding && dist > 0.8 && dist < 5.5 && this.dashTimer <= 0) {
          const pull = (1 - dist / 5.5) * 3.4 * dt;
          this.playerX = Math.max(-ARENA_X, Math.min(ARENA_X, this.playerX + (dx / dist) * pull));
          this.playerZ = Math.max(ARENA_Z_MIN, Math.min(ARENA_Z_MAX, this.playerZ + (dz / dist) * pull));
        }
        h.cycleTimer -= dt;
        if (h.cycleTimer <= 0 && h.z > -11.5 && h.z < 6.0) {
          h.cycleTimer = 2.2;
          const a = Math.atan2(this.playerX - h.x, this.playerZ - h.z);
          this.spawnEnemyBullet(h.x, h.z, Math.sin(a) * 6.5, Math.cos(a) * 6.5, true);
        }
      }

      if (!this.missionEnding && h.hitCooldown <= 0 && h.kind !== 'supplyCrate') {
        if (h.kind === 'laserGate') {
          if (Math.abs(this.playerZ - h.z) < 0.72 && Math.abs(this.playerX - h.x) < h.width * 0.5 + 0.4) {
            h.hitCooldown = 0.5;
            if (this.shieldTimer > 0) {
              this.damageHazard(h, 999);
              continue;
            }
            this.damagePlayer(24);
          }
        } else {
          const colR = h.radius + (this.shieldTimer > 0 ? 1.45 : 0.6);
          if (Math.hypot(h.x - this.playerX, h.z - this.playerZ) <= colR) {
            h.hitCooldown = 0.5;
            if (this.shieldTimer > 0) {
              this.damageHazard(h, 999);
              continue;
            }
            this.damagePlayer(h.kind === 'fuelSilo' ? 14 : 24);
            this.damageHazard(h, h.kind === 'fuelSilo' ? 999 : 45);
            if (!this.hazards.includes(h)) continue;
          }
        }
      }

      if (h.z > 13.8) {
        const idx = this.hazards.indexOf(h);
        if (idx !== -1) this.hazards.splice(idx, 1);
      }
    }
  }

  private damageHazard(h: Hazard2D, dmg: number): void {
    if (!h || h.detonated || !this.hazards.includes(h)) return;
    if (h.deckId !== undefined && h.z < -12.6) return;
    h.hp -= dmg;
    h.hitFlash = 0.12;
    this.audio.playEnemyHit();
    if (h.hp <= 0) {
      const idx = this.hazards.indexOf(h);
      if (idx !== -1) this.hazards.splice(idx, 1);

      if (h.deckId !== undefined) {
        const deck = this.decks.find((d) => d.id === h.deckId);
        if (deck) this.addDeckCrater(deck, h.deckOx ?? 0, h.deckOz ?? 0);
      }

      if (h.kind === 'fuelSilo') {
        h.detonated = true;
        this.score += Math.round(240 * getDifficultyDef(this.difficulty).scoreMult * this.getComboMult());
        this.spawnStarBurst(h.x, h.z, 4);
        this.triggerChainBlast(h.x, h.z, 4.6, 135, 0);
        return;
      }

      if (h.kind === 'supplyCrate') {
        this.score += Math.round(260 * getDifficultyDef(this.difficulty).scoreMult * this.getComboMult());
        this.audio.playCrateBreak();
        this.spawnExplosion(h.x, h.z, '#facc15', 1.15);
        this.spawnStarBurst(h.x, h.z, 8);
        if (Math.random() < 0.32) {
          this.spawnRandomPickup(h.x, h.z);
        }
        this.emitWorldCallout('CRATE LOOT! +8★', h.x, h.z, 'gold');
        return;
      }

      const starsMap: Record<HazardKind, number> = {
        asteroidWall: 3,
        laserGate: 4,
        plasmaVent: 3,
        cryoShard: 4,
        voidPortal: 5,
        fuelSilo: 4,
        supplyCrate: 8,
      };
      this.score += Math.round(220 * getDifficultyDef(this.difficulty).scoreMult * this.getComboMult());
      this.spawnExplosion(h.x, h.z, h.kind === 'cryoShard' ? '#38bdf8' : h.kind === 'voidPortal' ? '#c084fc' : '#f97316', 1.35);
      this.audio.playExplosion('medium');
      this.spawnStarBurst(h.x, h.z, starsMap[h.kind]);

      if (h.kind === 'cryoShard') {
        // Giant ice crystal shatters into 6 dodgeable frost bolts!
        for (let k = 0; k < 6; k++) {
          const a = (k / 6) * Math.PI * 2 + 0.3;
          this.spawnEnemyBullet(h.x, h.z, Math.sin(a) * 6.8, Math.cos(a) * 6.8);
        }
      }
    }
  }

  private spawnEnemy(
    kind: EnemyKind,
    startX: number,
    pattern: MovementPattern,
    speed: number,
    hpMult: number,
    squadId: number | null
  ): void {
    const diff = getDifficultyDef(this.difficulty);
    const baseHp: Record<EnemyKind, number> = {
      scout: 22,
      interceptor: 46,
      turret: 70,
      frigate: 185,
      mine: 38,
      sniper: 76,
      shielded: 235,
      carrier: 290,
      kamikaze: 30,
      beamCruiser: 175,
      splitter: 82,
      bomber: 110,
      cargo: 155,
      miniboss: 640,
    };
    const radiusMap: Record<EnemyKind, number> = {
      scout: 0.78,
      interceptor: 0.95,
      turret: 1.05,
      frigate: 1.55,
      mine: 0.82,
      sniper: 0.95,
      shielded: 1.65,
      carrier: 1.85,
      kamikaze: 0.76,
      beamCruiser: 1.55,
      splitter: 1.05,
      bomber: 1.25,
      cargo: 1.5,
      miniboss: 2.05,
    };
    const scoreMap: Record<EnemyKind, number> = {
      scout: 120,
      interceptor: 240,
      turret: 320,
      frigate: 750,
      mine: 200,
      sniper: 420,
      shielded: 920,
      carrier: 1150,
      kamikaze: 190,
      beamCruiser: 840,
      splitter: 380,
      bomber: 520,
      cargo: 1200,
      miniboss: 2200,
    };
    const starsMap: Record<EnemyKind, number> = {
      scout: 2,
      interceptor: 4,
      turret: 5,
      frigate: 11,
      mine: 3,
      sniper: 6,
      shielded: 14,
      carrier: 16,
      kamikaze: 3,
      beamCruiser: 12,
      splitter: 5,
      bomber: 8,
      cargo: 18,
      miniboss: 14,
    };
    const maxHp = Math.round(baseHp[kind] * hpMult * diff.enemyHpMult);
    this.enemiesSpawned++;
    const isCargo = kind === 'cargo';
    const cargoDir = startX < 0 ? 1 : -1;
    this.enemies.push({
      id: this.nextEnemyId++,
      kind,
      x: isCargo ? (cargoDir > 0 ? -9.5 : 9.5) : startX,
      z: isCargo ? -5.8 : -14.5,
      vx: isCargo ? cargoDir * speed : 0,
      startX,
      hp: maxHp,
      maxHp,
      radius: radiusMap[kind],
      pattern,
      speed,
      age: 0,
      fireCooldown: kind === 'scout' ? 1.3 + Math.random() * 0.7 : kind === 'bomber' ? 1.6 : kind === 'miniboss' ? 1.1 : 0.9 + Math.random() * 0.5,
      scoreValue: scoreMap[kind],
      starCount: starsMap[kind],
      squadId,
      hitFlash: 0,
      aimAngle: 0,
      hoverTargetZ: kind === 'miniboss' ? -6.2 : kind === 'sniper' || kind === 'beamCruiser' ? -7.0 - Math.random() * 1.2 : -5.2 - Math.random() * 2.2,
      divePhase: kind === 'kamikaze' ? 'approach' : undefined,
      diveTimer: 0,
      beamState: kind === 'beamCruiser' ? 'idle' : undefined,
      beamCycleTimer: kind === 'beamCruiser' ? 2.1 : undefined,
      beamHitCooldown: 0,
      cloakAlpha: kind === 'bomber' ? 1 : undefined,
      cargoDir: isCargo ? cargoDir : undefined,
    });

    if (kind === 'cargo') {
      this.audio.announce('convoy');
      this.emitWorldCallout('GOLDEN CONVOY!', 0, -5.8, 'gold');
    } else if (kind === 'miniboss') {
      this.audio.announce('miniBoss');
      this.emitWorldCallout('SECTOR ACE INBOUND!', 0, -6.5, 'red');
    }
  }

  private spawnBoss(): void {
    const bossStageId = this.isEndless ? this.endlessBossStageId : this.stageId;
    const stageDef = getStageDef(bossStageId);
    const diff = getDifficultyDef(this.difficulty);
    const hpTable: Record<number, number> = {
      1: 1200,
      2: 1850,
      3: 2650,
      4: 3200,
      5: 3850,
      6: 4600,
    };
    const endlessScale = this.isEndless ? 0.85 + Math.floor((this.endlessWave - 1) / 3) * 0.42 : 1.0;
    const baseHp = hpTable[bossStageId] ?? 2650;
    const maxHp = Math.round(baseHp * diff.enemyHpMult * endlessScale);
    const subHp = Math.round(maxHp * (bossStageId === 6 ? 0.16 : 0.24));
    const wingX = bossStageId >= 3 ? 4.05 : 3.65;

    const subParts: BossSubPart2D[] =
      bossStageId === 6
        ? [
            { id: 'pylon-0', offsetX: 4.1, offsetZ: 0, x: 4.1, z: -16.5, hp: subHp, maxHp: subHp, alive: true, fireTimer: 1.1 },
            { id: 'pylon-1', offsetX: 0, offsetZ: 2.2, x: 0, z: -14.3, hp: subHp, maxHp: subHp, alive: true, fireTimer: 1.5 },
            { id: 'pylon-2', offsetX: -4.1, offsetZ: 0, x: -4.1, z: -16.5, hp: subHp, maxHp: subHp, alive: true, fireTimer: 1.9 },
            { id: 'pylon-3', offsetX: 0, offsetZ: -2.2, x: 0, z: -18.7, hp: subHp, maxHp: subHp, alive: true, fireTimer: 2.3 },
          ]
        : [
            { id: 'left', offsetX: -wingX, offsetZ: 0.4, x: -wingX, z: -16.1, hp: subHp, maxHp: subHp, alive: true, fireTimer: 1.4 },
            { id: 'right', offsetX: wingX, offsetZ: 0.4, x: wingX, z: -16.1, hp: subHp, maxHp: subHp, alive: true, fireTimer: 1.4 },
          ];

    const beamOffsetsX =
      bossStageId === 3
        ? [-1.6, 1.6]
        : bossStageId === 4
          ? [-1.9, 1.9]
          : bossStageId === 6
            ? [-2.45, 2.45]
            : [0];

    this.enemiesSpawned++;
    this.boss = {
      stageId: bossStageId,
      name: stageDef.bossName,
      subtitle: this.isEndless ? `WAVE ${this.endlessWave} BOSS RUSH` : stageDef.bossSubtitle,
      x: 0,
      z: -16.5,
      targetZ: -6.8,
      hp: maxHp,
      maxHp,
      phase: 1,
      age: 0,
      entering: true,
      dying: false,
      deathTimer: 0,
      subParts,
      volleyTimer: 1.8,
      spiralAngle: 0,
      beamCycleTimer: 4.5,
      beamState: 'idle',
      beamStateTimer: 0,
      beamHitCooldown: 0,
      beamOffsetsX,
      specialState: 'idle',
      specialTimer: 0,
      specialCooldown: 3.6,
      specialTargetX: 0,
      specialTargetZ: 5.0,
      beamSweepDir: 1,
      orbitAngle: 0,
      ramHitCooldown: 0,
    };

    this.audio.setMusicMode('boss');
    this.emitHud();
  }

  private updateProjectiles(dt: number): void {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;
      p.age += dt;

      if (p.homing) {
        const target = this.findNearestEnemyTarget(p.x, p.z);
        if (target) {
          const dx = target.x - p.x;
          const dz = target.z - p.z;
          const dist = Math.hypot(dx, dz) || 1;
          p.vx += ((dx / dist) * 23 - p.vx) * Math.min(1, dt * 7.5);
          p.vz += ((dz / dist) * 23 - p.vz) * Math.min(1, dt * 7.5);
        }
        if (Math.random() < 0.72) {
          this.spawnSmokePuff(p.x, p.z + 0.3, 0.42, false);
        }
        if (Math.random() < 0.45) {
          this.spawnSparks(p.x, p.z + 0.25, '#fde047', 1);
        }
      }

      p.x += p.vx * dt;
      p.z += p.vz * dt;

      let remove = p.life <= 0 || Math.abs(p.x) > 13 || p.z < -17 || p.z > 13.5;

      if (!remove && p.fromPlayer) {
        for (const e of [...this.enemies]) {
          if (!this.enemies.includes(e)) continue;
          if (p.piercing && p.hitIds?.has(e.id)) continue;
          if (Math.hypot(p.x - e.x, p.z - e.z) <= p.radius + e.radius) {
            this.damageEnemy(e, p.damage);
            if (p.homing) {
              this.spawnExplosion(p.x, p.z, '#f97316', 0.72);
              const splashTargets = this.enemies.filter(
                (other) => other !== e && Math.hypot(other.x - p.x, other.z - p.z) <= 1.85 + other.radius
              );
              for (const other of splashTargets) {
                if (this.enemies.includes(other)) {
                  this.damageEnemy(other, p.damage * 0.45);
                }
              }
            } else {
              this.spawnSparks(p.x, p.z, p.piercing ? '#67e8f9' : '#7dd3fc', p.piercing ? 5 : 2);
            }
            if (p.piercing) {
              p.hitIds?.add(e.id);
            } else {
              remove = true;
              break;
            }
          }
        }
        if (!remove) {
          for (const h of [...this.hazards]) {
            if (!this.hazards.includes(h)) continue;
            if (p.piercing && p.hitIds?.has(h.id)) continue;
            const hitHazard =
              h.kind === 'laserGate'
                ? Math.abs(p.z - h.z) <= p.radius + 0.9 && Math.abs(p.x - h.x) <= h.width * 0.5 + 0.75
                : Math.hypot(p.x - h.x, p.z - h.z) <= p.radius + h.radius;
            if (hitHazard) {
              this.damageHazard(h, p.damage);
              if (p.homing) {
                this.spawnExplosion(p.x, p.z, '#f97316', 0.72);
                const splashTargets = this.enemies.filter(
                  (other) => Math.hypot(other.x - p.x, other.z - p.z) <= 1.85 + other.radius
                );
                for (const other of splashTargets) {
                  if (this.enemies.includes(other)) {
                    this.damageEnemy(other, p.damage * 0.45);
                  }
                }
              } else {
                this.spawnSparks(p.x, p.z, '#facc15', 3);
              }
              if (p.piercing) {
                p.hitIds?.add(h.id);
              } else {
                remove = true;
                break;
              }
            }
          }
        }
        if (!remove && this.boss && !this.boss.dying) {
          for (const sp of this.boss.subParts) {
            if (!sp.alive) continue;
            if (Math.hypot(p.x - sp.x, p.z - sp.z) <= p.radius + 1.15) {
              this.damageBossSubPart(this.boss, sp, p.damage);
              this.spawnSparks(p.x, p.z, '#fbbf24', 2);
              if (p.piercing) {
                p.hitIds?.add(-100);
              } else {
                remove = true;
                break;
              }
            }
          }
          if (!remove && !(p.piercing && p.hitIds?.has(-1)) && Math.hypot(p.x - this.boss.x, p.z - this.boss.z) <= p.radius + 2.35) {
            this.damageBossCore(this.boss, p.damage);
            this.spawnSparks(p.x, p.z, '#f97316', 2);
            if (p.piercing) {
              p.hitIds?.add(-1);
            } else {
              remove = true;
            }
          }
        }
      } else if (!remove && !p.fromPlayer && !this.missionEnding) {
        const blocker = tryAegisBlock(this.drones, p.x, p.z, p.radius);
        if (blocker) {
          this.spawnSparks(p.x, p.z, '#38bdf8', 5);
          this.spawnRing(blocker.x, blocker.z, '#38bdf8', 1.4);
          this.audio.playPlayerHit(true);
          remove = true;
        } else {
          const playerHitR = this.shieldTimer > 0 ? 1.55 : 0.62;
          const dist = Math.hypot(p.x - this.playerX, p.z - this.playerZ);
          if (dist <= p.radius + playerHitR) {
            this.damagePlayer(p.damage);
            this.spawnSparks(p.x, p.z, '#f97316', 4);
            remove = true;
          } else if (!p.grazed && this.invulnTimer <= 0 && dist <= p.radius + playerHitR + 1.45) {
            p.grazed = true;
            this.onBulletGraze(p.x, p.z);
          }
        }
      }

      if (remove) {
        this.projectiles.splice(i, 1);
      }
    }
  }

  private onBulletGraze(bx: number, bz: number): void {
    this.grazeCount++;
    this.grazeMeter++;
    const bonus = Math.round(40 * this.getComboMult());
    this.score += bonus;
    if (this.comboCount > 0) {
      this.comboTimer = Math.max(this.comboTimer, 2.8);
    }
    const mx = (this.playerX + bx) * 0.5;
    const mz = (this.playerZ + bz) * 0.5;
    this.spawnSparks(mx, mz, '#bae6fd', 4);
    this.audio.playGraze();

    if (this.grazeMeter >= GRAZE_OVERDRIVE_THRESHOLD) {
      this.grazeMeter = 0;
      const dur = 4.5 * this.stats.overdriveDurationMult;
      this.overdriveTimer = Math.max(this.overdriveTimer + 2.0, dur);
      this.spawnRing(this.playerX, this.playerZ, '#38bdf8', 2.6);
      this.audio.playPowerupPickup();
      this.audio.announce('overdrive');
      this.emitWorldCallout('GRAZE OVERDRIVE!', this.playerX, this.playerZ - 1.3, 'gold');
    } else if (this.missionTime - this.lastGrazeCalloutTime > 0.55) {
      this.lastGrazeCalloutTime = this.missionTime;
      this.emitWorldCallout(`GRAZE +${bonus}`, mx, mz - 0.5, 'cyan');
    }
  }

  private findNearestEnemyTarget(x: number, z: number): { x: number; z: number } | null {
    let best: { x: number; z: number } | null = null;
    let bestDist = Infinity;
    for (const e of this.enemies) {
      if (e.z < -13.5 || e.z > 10) continue;
      const d = Math.hypot(e.x - x, e.z - z);
      if (d < bestDist) {
        bestDist = d;
        best = { x: e.x, z: e.z };
      }
    }
    for (const h of this.hazards) {
      if (h.kind !== 'fuelSilo' || h.detonated || h.z < -12.5 || h.z > 9.5) continue;
      const d = Math.hypot(h.x - x, h.z - z) * 1.15;
      if (d < bestDist) {
        bestDist = d;
        best = { x: h.x, z: h.z };
      }
    }
    if (this.boss && !this.boss.dying) {
      for (const sp of this.boss.subParts) {
        if (!sp.alive) continue;
        const d = Math.hypot(sp.x - x, sp.z - z);
        if (d < bestDist) {
          bestDist = d;
          best = { x: sp.x, z: sp.z };
        }
      }
      const bd = Math.hypot(this.boss.x - x, this.boss.z - z);
      if (bd < bestDist) best = { x: this.boss.x, z: this.boss.z };
    }
    return best;
  }

  private updateEnemies(dt: number): void {
    const diff = getDifficultyDef(this.difficulty);
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      e.age += dt;
      const prevX = e.x;

      if (e.kind === 'cargo') {
        const dir = e.cargoDir ?? 1;
        e.x += dir * e.speed * dt;
        e.z = -5.8 + Math.sin(e.age * 2.2) * 0.65;
        e.vx = dir * e.speed;
        if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);
        if ((dir > 0 && e.x > 10.6) || (dir < 0 && e.x < -10.6)) {
          this.enemies.splice(i, 1);
        }
        continue;
      }

      if (e.deckId !== undefined) {
        const deck = this.decks.find((d) => d.id === e.deckId);
        if (deck) {
          e.x = deck.x + (e.deckOx ?? 0);
          e.z = deck.z + (e.deckOz ?? 0);
        } else {
          e.z += 2.15 * dt;
        }
      } else if (e.kind === 'kamikaze') {
        if (e.divePhase === 'approach') {
          e.z += e.speed * dt;
          if (e.z >= -8.8) {
            e.divePhase = 'telegraph';
            e.diveTimer = 0.65;
            e.diveTelegraph = true;
            e.diveTargetX = this.playerX;
            e.diveTargetZ = this.playerZ;
          }
        } else if (e.divePhase === 'telegraph') {
          e.diveTimer = (e.diveTimer ?? 0) - dt;
          e.z += dt * 1.1;
          if ((e.diveTimer ?? 0) <= 0) {
            e.divePhase = 'diving';
            e.diveTelegraph = false;
            const dx = (e.diveTargetX ?? this.playerX) - e.x;
            const dz = (e.diveTargetZ ?? this.playerZ) - e.z;
            const d = Math.hypot(dx, dz) || 1;
            e.diveVx = (dx / d) * 15.5;
            e.diveVz = Math.max(8.5, (dz / d) * 15.5);
          }
        } else {
          e.x += (e.diveVx ?? 0) * dt;
          e.z += (e.diveVz ?? 14) * dt;
        }
      } else if (e.pattern === 'straight') {
        e.z += e.speed * dt;
      } else if (e.pattern === 'sine') {
        e.z += e.speed * dt;
        e.x = e.startX + Math.sin(e.age * 2.4) * 3.0;
      } else if (e.pattern === 'swoopRight') {
        e.z += e.speed * dt;
        e.x = e.startX + Math.sin(Math.min(Math.PI, e.age * 0.95)) * 8.5;
      } else if (e.pattern === 'swoopLeft') {
        e.z += e.speed * dt;
        e.x = e.startX - Math.sin(Math.min(Math.PI, e.age * 0.95)) * 8.5;
      } else if (e.pattern === 'hover') {
        if (e.z < e.hoverTargetZ) e.z += e.speed * 1.4 * dt;
        else if (e.kind !== 'miniboss' && e.age > 11.5) e.z += e.speed * 1.15 * dt;
        else if (e.kind === 'beamCruiser' && e.beamState === 'firing') {
          // Hold steady while firing vertical beam corridor
        } else {
          const span = e.kind === 'miniboss' ? 4.4 : 2.4;
          const freq = e.kind === 'miniboss' ? 1.35 : 1.1;
          e.x = e.startX + Math.sin(e.age * freq) * span;
        }
      } else if (e.pattern === 'lunge') {
        e.z += e.speed * dt;
        const dx = this.playerX - e.x;
        e.x += Math.sign(dx) * Math.min(Math.abs(dx), dt * 3.1);
      }

      if (e.kind === 'bomber') {
        e.cloakAlpha = 0.28 + 0.72 * (0.5 + 0.5 * Math.sin(e.age * 2.5));
      }

      if (e.kind === 'beamCruiser' && e.z >= e.hoverTargetZ - 0.8 && e.z < 5.0) {
        if ((e.beamHitCooldown ?? 0) > 0) e.beamHitCooldown = (e.beamHitCooldown ?? 0) - dt;
        e.beamCycleTimer = (e.beamCycleTimer ?? 2.0) - dt;
        if (e.beamState === 'idle' && (e.beamCycleTimer ?? 0) <= 0) {
          e.beamState = 'telegraph';
          e.beamCycleTimer = 0.95;
        } else if (e.beamState === 'telegraph' && (e.beamCycleTimer ?? 0) <= 0) {
          e.beamState = 'firing';
          e.beamCycleTimer = 1.1;
          this.audio.playLaserActivate();
        } else if (e.beamState === 'firing') {
          if (
            !this.missionEnding &&
            (e.beamHitCooldown ?? 0) <= 0 &&
            this.playerZ > e.z &&
            Math.abs(this.playerX - e.x) < 0.95
          ) {
            e.beamHitCooldown = 0.4;
            this.damagePlayer(20);
          }
          if ((e.beamCycleTimer ?? 0) <= 0) {
            e.beamState = 'idle';
            e.beamCycleTimer = 2.2;
          }
        }
      }

      e.x = Math.max(-9.2, Math.min(9.2, e.x));
      e.vx = (e.x - prevX) / dt;
      e.aimAngle = Math.atan2(this.playerX - e.x, this.playerZ - e.z);
      if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);

      if (e.maxHp >= 55 && e.hp / e.maxHp < 0.55 && e.z > -13 && e.z < 11) {
        e.smokeTimer = (e.smokeTimer ?? 0) - dt;
        if (e.smokeTimer <= 0) {
          const critical = e.hp / e.maxHp < 0.25;
          e.smokeTimer = critical ? 0.055 : 0.09;
          this.spawnSmokePuff(e.x + (Math.random() - 0.5) * 0.45, e.z - 0.1, critical ? 0.72 : 0.55, true);
          if (Math.random() < (critical ? 0.75 : 0.35)) {
            this.spawnSparks(e.x + (Math.random() - 0.5) * 0.35, e.z, '#f97316', critical ? 2 : 1);
          }
        }
      }

      if (e.kind !== 'kamikaze' && e.kind !== 'beamCruiser' && e.z > -12.5 && e.z < 7.0) {
        e.fireCooldown -= dt * diff.enemyFireMult;
        if (e.fireCooldown <= 0) this.fireEnemyWeapon(e);
      }

      if (!this.missionEnding && !e.onDeck) {
        const colR = e.radius + (this.shieldTimer > 0 ? 1.5 : 0.65);
        if (Math.hypot(e.x - this.playerX, e.z - this.playerZ) <= colR) {
          if (this.shieldTimer > 0) {
            this.damageEnemy(e, 999);
            continue;
          } else {
            this.damagePlayer(e.kind === 'kamikaze' ? 32 : 28);
            this.damageEnemy(e, 60);
            if (!this.enemies.includes(e)) continue;
          }
        }
      }

      if (e.z > 13.5) {
        this.enemies.splice(i, 1);
      }
    }
  }

  private fireEnemyWeapon(e: Enemy2D): void {
    const dx = this.playerX - e.x;
    const dz = this.playerZ - e.z;
    const dist = Math.hypot(dx, dz) || 1;

    if (e.kind === 'scout') {
      e.fireCooldown = 2.4;
      this.spawnEnemyBullet(e.x, e.z + 0.6, (dx / dist) * 8.2, (dz / dist) * 8.2);
    } else if (e.kind === 'interceptor') {
      e.fireCooldown = 1.65;
      const base = Math.atan2(dx, dz);
      for (const delta of [-0.14, 0.14]) {
        const a = base + delta;
        this.spawnEnemyBullet(e.x, e.z + 0.8, Math.sin(a) * 9.5, Math.cos(a) * 9.5);
      }
    } else if (e.kind === 'turret') {
      e.fireCooldown = 1.55;
      this.spawnEnemyBullet(e.x, e.z + 0.4, (dx / dist) * 9.2, (dz / dist) * 9.2, true);
    } else if (e.kind === 'frigate') {
      e.fireCooldown = 1.85;
      const base = Math.atan2(dx, dz);
      for (const delta of [-0.34, -0.17, 0, 0.17, 0.34]) {
        const a = base + delta;
        this.spawnEnemyBullet(e.x, e.z + 1.2, Math.sin(a) * 8.8, Math.cos(a) * 8.8, delta === 0);
      }
    } else if (e.kind === 'sniper') {
      e.fireCooldown = 1.95;
      this.spawnEnemyBullet(e.x, e.z + 1.0, (dx / dist) * 14.2, (dz / dist) * 14.2, true);
    } else if (e.kind === 'shielded') {
      e.fireCooldown = 1.7;
      const base = Math.atan2(dx, dz);
      for (const delta of [-0.26, 0, 0.26]) {
        const a = base + delta;
        this.spawnEnemyBullet(e.x, e.z + 1.0, Math.sin(a) * 9.2, Math.cos(a) * 9.2, true);
      }
    } else if (e.kind === 'carrier') {
      e.fireCooldown = 2.05;
      for (const side of [-1.05, 1.05]) {
        this.spawnEnemyBullet(e.x + side, e.z + 1.1, side * 1.4, 8.8, false);
        this.spawnEnemyBullet(e.x + side, e.z + 1.1, 0, 9.8, true);
      }
    } else if (e.kind === 'splitter') {
      e.fireCooldown = 1.85;
      const base = Math.atan2(dx, dz);
      for (const delta of [-0.22, 0.22]) {
        this.spawnEnemyBullet(e.x, e.z + 0.7, Math.sin(base + delta) * 8.4, Math.cos(base + delta) * 8.4);
      }
    } else if (e.kind === 'bomber') {
      // Stealth Bomber drops cluster pulse mines while shimmering!
      e.fireCooldown = 2.85;
      if (this.enemies.length < 18) {
        this.spawnEnemy('mine', Math.max(-7.5, Math.min(7.5, e.x)), 'lunge', 4.4, 0.75, null);
        const dropped = this.enemies[this.enemies.length - 1];
        if (dropped) dropped.z = e.z + 0.6;
      }
    } else if (e.kind === 'miniboss') {
      // Sector Ace alternates aimed 5-way spreads & 8-way radial rings
      e.fireCooldown = 1.35;
      const base = Math.atan2(dx, dz);
      if (Math.floor(e.age / 1.35) % 2 === 0) {
        for (const delta of [-0.36, -0.18, 0, 0.18, 0.36]) {
          this.spawnEnemyBullet(e.x, e.z + 1.3, Math.sin(base + delta) * 9.8, Math.cos(base + delta) * 9.8, delta === 0);
        }
      } else {
        for (let k = 0; k < 8; k++) {
          const a = (k / 8) * Math.PI * 2 + e.age;
          this.spawnEnemyBullet(e.x, e.z + 0.8, Math.sin(a) * 8.0, Math.cos(a) * 8.0, k % 2 === 0);
        }
      }
    } else if (e.kind === 'mine') {
      e.fireCooldown = 2.0;
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2 + e.age;
        this.spawnEnemyBullet(e.x, e.z, Math.sin(a) * 7.2, Math.cos(a) * 7.2);
      }
    }
  }

  private maybeDropCard(x: number, z: number, chance: number): boolean {
    if (this.saveRef.unlockedCards.length >= PILOT_CARDS.length) return false;
    if (Math.random() < chance) {
      this.pickups.push({ kind: 'card', x, z, age: 0 });
      return true;
    }
    return false;
  }

  private damageEnemy(e: Enemy2D, dmg: number): void {
    if (!e || !this.enemies.includes(e)) return;
    if (e.onDeck && e.z < -12.6) return;
    e.hp -= dmg;
    e.hitFlash = 0.1;
    this.audio.playEnemyHit();

    if (e.hp <= 0) {
      const idx = this.enemies.indexOf(e);
      if (idx !== -1) this.enemies.splice(idx, 1);
      this.enemiesKilled++;
      this.comboCount++;
      this.maxCombo = Math.max(this.maxCombo, this.comboCount);
      this.comboTimer = COMBO_WINDOW_SEC;

      const diff = getDifficultyDef(this.difficulty);
      const comboMult = this.getComboMult();
      this.score += Math.round(e.scoreValue * diff.scoreMult * comboMult);

      const big =
        e.kind === 'frigate' ||
        e.kind === 'turret' ||
        e.kind === 'shielded' ||
        e.kind === 'carrier' ||
        e.kind === 'beamCruiser' ||
        e.kind === 'cargo' ||
        e.kind === 'miniboss';
      const heavyRoll =
        e.kind === 'frigate' ||
        e.kind === 'shielded' ||
        e.kind === 'carrier' ||
        e.kind === 'beamCruiser' ||
        e.kind === 'cargo' ||
        e.kind === 'miniboss';
      this.spawnExplosion(e.x, e.z, e.kind === 'cargo' ? '#facc15' : big ? '#f97316' : '#fbbf24', e.kind === 'miniboss' ? 2.1 : big ? 1.55 : 1.0);
      this.audio.playExplosion(e.kind === 'miniboss' ? 'boss' : big ? 'medium' : 'small');
      this.screenShake = Math.max(
        this.screenShake,
        big ? (e.kind === 'miniboss' ? 0.58 : 0.36) : Math.min(0.16, 0.09 + this.comboCount * 0.008)
      );

      if (heavyRoll) {
        const extra = e.kind === 'miniboss' ? 4 : 2;
        this.hitStopTimer = Math.max(this.hitStopTimer, e.kind === 'miniboss' ? 0.055 : 0.028);
        for (let k = 1; k <= extra; k++) {
          this.delayedExplosions.push({
            delay: 0.09 * k,
            x: e.x + (Math.random() - 0.5) * 1.8,
            z: e.z + (Math.random() - 0.5) * 1.8,
            color: k % 2 === 0 ? '#fef08a' : '#f97316',
            scale: e.kind === 'miniboss' ? 1.45 : 1.15,
            playSfx: true,
            shake: 0.25,
          });
        }
      }

      if (e.deckId !== undefined) {
        this.onDeckTurretDestroyed(e.deckId, e.deckOx ?? 0, e.deckOz ?? 0);
      }

      this.spawnStarBurst(e.x, e.z, e.starCount);

      if (e.kind === 'carrier') {
        for (const side of [-1.2, 1.2]) {
          this.spawnEnemy('scout', Math.max(-7.5, Math.min(7.5, e.x + side)), 'sine', 6.4, 0.85, null);
          const spawned = this.enemies[this.enemies.length - 1];
          if (spawned) spawned.z = e.z;
        }
      } else if (e.kind === 'splitter') {
        // Splitter splits into 3 fast micro-drones on death!
        for (const offset of [-1.2, 0, 1.2]) {
          this.spawnEnemy('scout', Math.max(-7.8, Math.min(7.8, e.x + offset)), 'straight', 7.4, 0.45, null);
          const spawned = this.enemies[this.enemies.length - 1];
          if (spawned) spawned.z = e.z;
        }
      }

      if (e.kind === 'cargo') {
        this.emitWorldCallout('CONVOY LOOT! +18★', e.x, e.z, 'gold');
        this.spawnRandomPickup(e.x, e.z);
      } else if (e.kind === 'miniboss') {
        this.emitWorldCallout('SECTOR ACE DOWN!', e.x, e.z, 'gold');
        if (!this.maybeDropCard(e.x, e.z, 0.5)) {
          this.spawnRandomPickup(e.x, e.z);
        }
      } else if (e.squadId !== null) {
        const rem = (this.squadRemaining.get(e.squadId) ?? 1) - 1;
        this.squadRemaining.set(e.squadId, rem);
        if (rem === 0) {
          this.score += Math.round(500 * diff.scoreMult * comboMult);
          this.spawnStarBurst(e.x, e.z, 6);
          this.emitWorldCallout('SQUAD WIPED! +500', e.x, e.z, 'gold');
          if (Math.random() < 0.65) this.spawnRandomPickup(e.x, e.z);
        }
      } else if (e.kind === 'shielded' || e.kind === 'carrier' || e.kind === 'beamCruiser') {
        if (!this.maybeDropCard(e.x, e.z, 0.2)) {
          this.spawnRandomPickup(e.x, e.z);
        }
      } else if (e.kind === 'frigate' || e.kind === 'bomber') {
        if (!this.maybeDropCard(e.x, e.z, 0.1)) {
          this.spawnRandomPickup(e.x, e.z);
        }
      }
    }
  }

  private updateBoss(dt: number): void {
    const b = this.boss;
    if (!b) return;
    b.age += dt;

    if (!b.dying) {
      if (b.hp / b.maxHp < 0.55 && Math.random() < dt * 7) {
        this.spawnSmokePuff(b.x + (Math.random() - 0.5) * 3.0, b.z + (Math.random() - 0.5) * 1.4, 0.85, true);
      }
      for (const sp of b.subParts) {
        if (!sp.alive && Math.random() < dt * 3.5) {
          this.spawnSparks(sp.x, sp.z, '#f97316', 1);
        }
      }
    }

    if (b.dying) {
      b.deathTimer -= dt;
      if (Math.random() < dt * 11) {
        this.spawnExplosion(
          b.x + (Math.random() - 0.5) * 6.5,
          b.z + (Math.random() - 0.5) * 3.5,
          Math.random() < 0.5 ? '#f97316' : '#facc15',
          1.45
        );
        this.audio.playExplosion('medium');
        this.screenShake = Math.max(this.screenShake, 0.45);
      }
      if (b.deathTimer <= 0) {
        this.spawnExplosion(b.x, b.z, '#fef08a', 3.0);
        this.spawnRing(b.x, b.z, '#f97316', 4.5);
        this.audio.playExplosion('boss');
        this.gamepad.rumble(420, 0.95, 0.7);
        this.spawnStarBurst(b.x, b.z, 28);
        const bx = b.x;
        const bz = b.z;
        const defeatedStageId = b.stageId;
        this.boss = null;
        this.enemiesKilled++;
        this.comboCount++;
        this.maxCombo = Math.max(this.maxCombo, this.comboCount);
        this.comboTimer = COMBO_WINDOW_SEC;
        this.score += Math.round(
          3500 * defeatedStageId * getDifficultyDef(this.difficulty).scoreMult * this.getComboMult()
        );

        if (this.stats.hasSalvageRepair) {
          this.hp = Math.min(this.maxHp, this.hp + Math.round(this.maxHp * 0.18));
        }

        if (this.isEndless) {
          // Endless Boss Rush: drop guaranteed Pilot Card if locked cards remain, else supply pickup, and continue!
          if (!this.maybeDropCard(bx, bz, 1.0)) {
            this.spawnRandomPickup(bx, bz);
          }
          this.audio.setMusicMode('combat');
          this.emitHud();
        } else {
          // Campaign boss victory: award a Pilot Card directly if locked cards remain!
          const unlocked = unlockRandomCard(this.saveRef);
          if (unlocked) {
            this.missionUnlockedCards.push(unlocked);
            const cardDef = getPilotCardDef(unlocked);
            this.emitWorldCallout(`CARD FOUND: ${cardDef.name}!`, bx, bz, 'gold');
          }
          this.finishMission(true);
        }
      }
      return;
    }

    if (b.entering) {
      b.z += (b.targetZ - b.z) * Math.min(1, dt * 2.2);
      if (Math.abs(b.z - b.targetZ) < 0.25) b.entering = false;
      this.syncBossSubParts(b);
      return;
    }

    const diff = getDifficultyDef(this.difficulty);
    if (b.ramHitCooldown > 0) b.ramHitCooldown -= dt;

    // Boss 6: Actively orbit all 4 destructible quantum pylons around the Singularity core
    if (b.stageId === 6) {
      b.orbitAngle += dt * (b.phase === 2 ? 1.15 : 0.68);
      for (let i = 0; i < b.subParts.length; i++) {
        const a = b.orbitAngle + (i / b.subParts.length) * Math.PI * 2;
        b.subParts[i].offsetX = Math.cos(a) * 4.1;
        b.subParts[i].offsetZ = Math.sin(a) * 2.15;
      }
    }

    // Horizontal & vertical movement (customized per boss!)
    if (b.stageId === 2 && b.specialState !== 'idle') {
      if (b.specialState === 'telegraph') {
        // Track player X gently during early lock-on, then hold lane steady
        b.x += (b.specialTargetX - b.x) * Math.min(1, dt * 4.5);
        b.specialTimer -= dt;
        if (b.specialTimer <= 0) {
          b.specialState = 'active';
          b.specialTimer = 0.9;
          this.audio.playLaserActivate();
          this.screenShake = Math.max(this.screenShake, 0.35);
        }
      } else if (b.specialState === 'active') {
        // Fast forward ramming lunge down the telegraphed lane!
        b.z = Math.min(2.4, b.z + dt * (b.phase === 2 ? 15.5 : 13.0));
        if (!this.missionEnding && b.ramHitCooldown <= 0 && Math.abs(this.playerX - b.x) < 2.6 && Math.abs(this.playerZ - b.z) < 2.3) {
          b.ramHitCooldown = 0.55;
          this.damagePlayer(24);
        }
        b.specialTimer -= dt;
        if (b.z >= 2.35 || b.specialTimer <= 0) {
          // Burst of radial mining shrapnel at apex of charge
          const shards = b.phase === 2 ? 10 : 8;
          for (let k = 0; k < shards; k++) {
            const a = (k / shards) * Math.PI * 2;
            this.spawnEnemyBullet(b.x, b.z + 1.2, Math.sin(a) * 8.2, Math.cos(a) * 8.2, k % 2 === 0);
          }
          b.specialState = 'recover';
          b.specialTimer = 1.1;
        }
      } else if (b.specialState === 'recover') {
        b.z += (b.targetZ - b.z) * Math.min(1, dt * 4.2);
        b.specialTimer -= dt;
        if (Math.abs(b.z - b.targetZ) < 0.15 || b.specialTimer <= 0) {
          b.z = b.targetZ;
          b.specialState = 'idle';
          b.specialCooldown = b.phase === 2 ? 5.6 : 7.4;
        }
      }
    } else if (b.stageId === 3 && b.beamState === 'firing') {
      // Boss 3 (Omega Dreadnought): Twin parallel beams SWEEP across the arena!
      const sweepSpd = b.phase === 2 ? 2.8 : 2.05;
      b.x += b.beamSweepDir * sweepSpd * dt;
      if (b.x > 4.8) {
        b.x = 4.8;
        b.beamSweepDir = -1;
      } else if (b.x < -4.8) {
        b.x = -4.8;
        b.beamSweepDir = 1;
      }
    } else if (b.beamState !== 'firing') {
      const swaySpeed = b.stageId === 5 ? (b.phase === 2 ? 1.45 : 1.0) : b.phase === 2 ? 1.05 : 0.65;
      const swaySpan = b.stageId === 5 ? 5.2 : b.stageId === 6 ? 3.4 : 4.4;
      b.x = Math.sin(b.age * swaySpeed) * swaySpan;
    }
    this.syncBossSubParts(b);

    // Signature Special Attacks per Boss (fair & clearly telegraphed!)
    if (b.specialState === 'idle') {
      b.specialCooldown -= dt * (b.phase === 2 ? 1.25 : 1.0);
      if (b.specialCooldown <= 0 && b.beamState === 'idle') {
        if (b.stageId === 1) {
          // Boss 1 (Aegis Carrier): Deploy escort Interceptor drones from hangar bays
          if (this.enemies.length < 4) {
            b.specialState = 'active';
            b.specialTimer = 0.85;
            const count = b.phase === 2 ? 3 : 2;
            const offsets = count === 3 ? [-3.4, 0, 3.4] : [-3.2, 3.2];
            for (const ox of offsets) {
              const sx = Math.max(-ARENA_X + 1, Math.min(ARENA_X - 1, b.x + ox));
              this.spawnEnemy('interceptor', sx, 'sine', 4.6, 0.72, null);
              const spawned = this.enemies[this.enemies.length - 1];
              if (spawned) spawned.z = b.z + 1.6;
            }
            this.emitWorldCallout('LAUNCHING DRONES!', b.x, b.z + 1.6, 'cyan');
            this.audio.playMissile();
          }
          b.specialCooldown = b.phase === 2 ? 5.8 : 7.6;
        } else if (b.stageId === 2) {
          // Boss 2 (Kronos Drill-Cruiser): Lock-on Ramming Charge
          b.specialState = 'telegraph';
          b.specialTimer = 1.15;
          b.specialTargetX = Math.max(-5.2, Math.min(5.2, this.playerX));
          this.emitWorldCallout('DRILL CHARGE!', b.x, b.z + 1.6, 'gold');
          this.audio.playBossWarning();
        } else if (b.stageId === 4) {
          // Boss 4 (Solaris Forge): Expanding Solar Flare Ring with safe gap
          b.specialState = 'telegraph';
          b.specialTimer = 0.85;
          this.emitWorldCallout('SOLAR FLARE!', b.x, b.z + 1.6, 'gold');
          this.audio.playMissile();
        } else if (b.stageId === 5) {
          // Boss 5 (Borealis Leviathan): Aimed Cryo Frost-Lance sniper lock
          b.specialState = 'telegraph';
          b.specialTimer = 0.95;
          b.specialTargetX = this.playerX;
          b.specialTargetZ = this.playerZ;
          this.emitWorldCallout('FROST LANCE!', b.x, b.z + 1.6, 'cyan');
          this.audio.playUiClick();
        } else if (b.stageId === 6) {
          // Boss 6 (Hyperion Singularity): Gravity Vortex Pull + Double-Helix Void Spiral
          b.specialState = 'telegraph';
          b.specialTimer = 0.9;
          this.emitWorldCallout('GRAVITY WELL!', b.x, b.z + 1.6, 'red');
          this.audio.playBossWarning();
        } else {
          b.specialCooldown = 5.0;
        }
      }
    } else if (b.stageId !== 2) {
      b.specialTimer -= dt;
      if (b.stageId === 1 && b.specialState === 'active' && b.specialTimer <= 0) {
        b.specialState = 'idle';
      } else if (b.stageId === 4 && b.specialState === 'telegraph' && b.specialTimer <= 0) {
        // Fire expanding 14-orb (16 in P2) solar flare ring with a clear 3-orb dodge gap!
        const total = b.phase === 2 ? 16 : 14;
        const gapStart = Math.floor(Math.random() * total);
        const spd = b.phase === 2 ? 8.2 : 7.0;
        for (let k = 0; k < total; k++) {
          const distFromGap = (k - gapStart + total) % total;
          if (distFromGap < 3) continue; // Guaranteed fair dodge gap!
          const a = (k / total) * Math.PI * 2;
          this.spawnEnemyBullet(b.x, b.z + 0.6, Math.sin(a) * spd, Math.cos(a) * spd, k % 2 === 0);
        }
        this.spawnRing(b.x, b.z, '#facc15', 3.4);
        this.audio.playExplosion('medium');
        b.specialState = 'idle';
        b.specialCooldown = b.phase === 2 ? 4.0 : 5.2;
      } else if (b.stageId === 5 && b.specialState === 'telegraph' && b.specialTimer <= 0) {
        // Unleash high-velocity 3-bolt (5-bolt P2) Frost Lance down the locked vector!
        const dx = b.specialTargetX - b.x;
        const dz = b.specialTargetZ - (b.z + 1.2);
        const base = Math.atan2(dx, dz);
        const bolts = b.phase === 2 ? 5 : 3;
        for (let k = 0; k < bolts; k++) {
          const spd = 12.2 + k * 1.45;
          const spread = (k - Math.floor(bolts / 2)) * 0.045;
          this.spawnEnemyBullet(b.x, b.z + 1.2, Math.sin(base + spread) * spd, Math.cos(base + spread) * spd, true);
        }
        this.spawnRing(b.x, b.z + 1.2, '#38bdf8', 2.0);
        this.audio.playLaserActivate();
        b.specialState = 'idle';
        b.specialCooldown = b.phase === 2 ? 4.2 : 5.6;
      } else if (b.stageId === 6) {
        if (b.specialState === 'telegraph' && b.specialTimer <= 0) {
          b.specialState = 'active';
          b.specialTimer = 2.1;
          this.audio.playShieldActivate();
        } else if (b.specialState === 'active') {
          // Gentle, fair Gravity Well tug toward upper-center while firing void spirals
          if (!this.missionEnding) {
            const gx = b.x - this.playerX;
            const gz = b.z + 3.2 - this.playerZ;
            const dist = Math.hypot(gx, gz) || 1;
            const pull = b.phase === 2 ? 3.7 : 3.0;
            this.playerX = Math.max(-ARENA_X, Math.min(ARENA_X, this.playerX + (gx / dist) * pull * dt));
            this.playerZ = Math.max(ARENA_Z_MIN + 2, Math.min(ARENA_Z_MAX, this.playerZ + (gz / dist) * pull * dt));
          }
          if (b.specialTimer <= 0) {
            b.specialState = 'idle';
            b.specialCooldown = b.phase === 2 ? 5.6 : 7.5;
          }
        }
      }
    }

    // Destructible Sub-Part Weapons
    for (const sp of b.subParts) {
      if (!sp.alive) continue;
      sp.fireTimer -= dt * diff.enemyFireMult * (b.phase === 2 ? 1.3 : 1);
      if (sp.fireTimer <= 0) {
        sp.fireTimer = b.stageId === 6 ? 1.75 : b.stageId >= 3 ? 1.45 : 1.95;
        const dx = this.playerX - sp.x;
        const dz = this.playerZ - (sp.z + 1.1);
        const base = Math.atan2(dx, dz);
        const fan = b.stageId === 6 ? [0] : b.phase === 2 ? [-0.22, 0, 0.22] : [-0.12, 0.12];
        for (const off of fan) {
          this.spawnEnemyBullet(sp.x, sp.z + 1.1, Math.sin(base + off) * 9.4, Math.cos(base + off) * 9.4);
        }
      }
    }

    // Central Core Bullet Patterns
    b.volleyTimer -= dt * diff.enemyFireMult * (b.phase === 2 ? 1.35 : 1);
    if (b.volleyTimer <= 0 && !(b.stageId === 2 && b.specialState === 'active')) {
      b.volleyTimer = b.stageId === 2 || b.stageId === 6 ? 0.52 : b.stageId === 4 ? 1.1 : 1.3;
      if (b.stageId === 2 || b.stageId === 6) {
        b.spiralAngle += b.stageId === 6 ? 0.52 : 0.42;
        const arms = b.phase === 2 ? (b.stageId === 6 ? 8 : 6) : b.stageId === 6 ? 6 : 4;
        for (let k = 0; k < arms; k++) {
          const a = b.spiralAngle + (k / arms) * Math.PI * 2;
          this.spawnEnemyBullet(b.x, b.z + 1.2, Math.sin(a) * 8.4, Math.cos(a) * 8.4, k % 2 === 0);
        }
      } else if (b.stageId === 5) {
        // Borealis Leviathan alternating criss-cross ice curtain
        const count = b.phase === 2 ? 9 : 7;
        const skew = Math.sin(b.age * 2.4) * 0.22;
        for (let k = 0; k < count; k++) {
          const a = (k / (count - 1) - 0.5) * 1.75 + skew;
          this.spawnEnemyBullet(b.x, b.z + 1.8, Math.sin(a) * 9.0, Math.cos(a) * 9.0, k % 2 === 0);
        }
      } else {
        const count = b.phase === 2 ? 7 : 5;
        for (let k = 0; k < count; k++) {
          const a = ((k / (count - 1)) - 0.5) * 1.35;
          this.spawnEnemyBullet(b.x, b.z + 1.8, Math.sin(a) * 9.2, Math.cos(a) * 9.2, k === Math.floor(count / 2));
        }
      }
    }

    // Hyper-Beam Cycle (paused while Boss 2 is mid-ramming charge!)
    if (b.beamHitCooldown > 0) b.beamHitCooldown -= dt;
    const canCycleBeam = !(b.stageId === 2 && b.specialState !== 'idle');
    if (b.beamState === 'idle') {
      if (canCycleBeam) {
        b.beamCycleTimer -= dt * (b.phase === 2 ? 1.45 : 1.0);
        if (b.beamCycleTimer <= 0) {
          b.beamState = 'telegraph';
          b.beamStateTimer = 1.05;
          if (b.stageId === 3) {
            b.beamSweepDir = b.x >= 0 ? -1 : 1;
          }
        }
      }
    } else if (b.beamState === 'telegraph') {
      b.beamStateTimer -= dt;
      if (b.beamStateTimer <= 0) {
        b.beamState = 'firing';
        b.beamStateTimer = b.stageId === 3 ? 1.95 : 1.35;
        this.audio.playLaserActivate();
        this.screenShake = Math.max(this.screenShake, 0.35);
      }
    } else if (b.beamState === 'firing') {
      b.beamStateTimer -= dt;
      for (const off of b.beamOffsetsX) {
        const beamWorldX = b.x + off;
        if (
          !this.missionEnding &&
          this.playerZ > b.z + 1.5 &&
          Math.abs(this.playerX - beamWorldX) < 1.05 &&
          b.beamHitCooldown <= 0
        ) {
          b.beamHitCooldown = 0.35;
          this.damagePlayer(20);
        }
      }
      if (b.beamStateTimer <= 0) {
        b.beamState = 'idle';
        b.beamCycleTimer = b.phase === 2 ? 4.2 : 5.6;
      }
    }
  }

  private syncBossSubParts(b: Boss2D): void {
    for (const sp of b.subParts) {
      sp.x = b.x + sp.offsetX;
      sp.z = b.z + sp.offsetZ;
    }
  }

  private damageBossSubPart(b: Boss2D, sp: BossSubPart2D, dmg: number): void {
    const scaled = dmg * this.stats.bossDamageMult;
    sp.hp -= scaled;
    b.hp = Math.max(1, b.hp - scaled * 0.45);
    this.audio.playEnemyHit();
    if (sp.hp <= 0 && sp.alive) {
      sp.alive = false;
      this.spawnExplosion(sp.x, sp.z, '#f97316', 1.9);
      this.audio.playExplosion('medium');
      this.screenShake = Math.max(this.screenShake, 0.55);
      this.hitStopTimer = Math.max(this.hitStopTimer, 0.048);
      this.spawnStarBurst(sp.x, sp.z, 10);
      this.spawnRandomPickup(sp.x, sp.z);
      this.emitWorldCallout('TURRET DESTROYED!', sp.x, sp.z, 'gold');
    }
  }

  private damageBossCore(b: Boss2D, dmg: number): void {
    b.hp -= dmg * this.stats.bossDamageMult;
    this.audio.playEnemyHit();

    if (b.phase === 1 && b.hp <= b.maxHp * 0.5) {
      b.phase = 2;
      if (b.stageId === 6) {
        // Hyperion Singularity unlocks 3rd center beam in Phase 2!
        b.beamOffsetsX = [-2.45, 0, 2.45];
      }
      this.spawnRing(b.x, b.z, '#f43f5e', 3.5);
      this.audio.playBossWarning();
      this.audio.announce('bossPhase2');
      this.hitStopTimer = Math.max(this.hitStopTimer, 0.06);
      this.emitWorldCallout('BOSS PHASE 2!', b.x, b.z + 1.5, 'red');
    }

    if (b.hp <= 0 && !b.dying) {
      b.hp = 0;
      b.dying = true;
      b.deathTimer = 1.45;
      this.hitStopTimer = Math.max(this.hitStopTimer, 0.075);
      b.beamState = 'idle';
      b.specialState = 'idle';
      for (let i = this.projectiles.length - 1; i >= 0; i--) {
        if (!this.projectiles[i].fromPlayer) this.projectiles.splice(i, 1);
      }
      this.emitWorldCallout('BOSS DESTROYED!', b.x, b.z, 'gold');
    }
  }

  private damagePlayer(amount: number): void {
    if (this.missionEnding || this.invulnTimer > 0) return;
    if (this.shieldTimer > 0) {
      this.audio.playPlayerHit(true);
      this.gamepad.rumble(75, 0.2, 0.35);
      this.screenShake = Math.max(this.screenShake, 0.16);
      return;
    }

    this.hp = Math.max(0, this.hp - amount);
    this.untouched = false;
    this.comboCount = 0;
    this.comboTimer = 0;
    this.invulnTimer = 0.65;
    this.screenShake = Math.max(this.screenShake, 0.55);
    this.audio.playPlayerHit(false);
    this.gamepad.rumble(180, 0.7, 0.45);
    this.spawnSparks(this.playerX, this.playerZ, '#ef4444', 8);

    // Emergency Aegis Pilot Card perk: auto-triggers a free 3.5s Energy Shield once when HP < 25%
    if (this.hp > 0 && this.hp <= this.maxHp * 0.25 && this.stats.hasAutoShield && !this.autoShieldUsed) {
      this.autoShieldUsed = true;
      this.shieldTimer = 3.5;
      this.audio.playShieldActivate();
      this.spawnRing(this.playerX, this.playerZ, '#38bdf8', 2.4);
      this.emitWorldCallout('EMERGENCY AEGIS!', this.playerX, this.playerZ - 1.2, 'cyan');
    }

    this.emitHud();

    if (this.hp <= 0) {
      this.spawnExplosion(this.playerX, this.playerZ, '#38bdf8', 2.2);
      this.audio.playExplosion('boss');
      this.gamepad.rumble(420, 1.0, 0.8);
      this.finishMission(false);
    }
  }

  private spawnStarBurst(x: number, z: number, count: number): void {
    if (count <= 0) return;
    const orbs = this.stars.length >= 36 ? Math.min(count, 3) : Math.min(count, 10);
    const baseVal = Math.floor(count / orbs);
    const rem = count % orbs;
    for (let i = 0; i < orbs; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 2.4 + Math.random() * 5.0;
      this.stars.push({
        x,
        z,
        vx: Math.cos(a) * spd,
        vz: Math.sin(a) * spd - 0.8,
        value: baseVal + (i < rem ? 1 : 0),
        age: 0,
        magnetized: false,
      });
    }
  }

  private updateStars(dt: number): void {
    const magR = this.stats.magnetRadius;
    for (let i = this.stars.length - 1; i >= 0; i--) {
      const s = this.stars[i];
      s.age += dt;
      const dx = this.playerX - s.x;
      const dz = this.playerZ - s.z;
      const dist = Math.hypot(dx, dz);

      const salvageHit = !this.missionEnding ? salvageStarCheck(this.drones, s.x, s.z) : null;
      if (!this.missionEnding && (dist < magR || salvageHit === 'pull')) s.magnetized = true;

      if (s.magnetized && !this.missionEnding) {
        const pull = 18 + s.age * 8;
        s.vx = (dx / (dist || 1)) * pull;
        s.vz = (dz / (dist || 1)) * pull;
      } else {
        s.vx *= Math.max(0, 1 - dt * 2.4);
        s.vz += (3.8 - s.vz) * Math.min(1, dt * 2.2);
      }

      s.x += s.vx * dt;
      s.z += s.vz * dt;

      if (!this.missionEnding && (dist < 1.05 || salvageHit === 'collect')) {
        if (salvageHit === 'collect') {
          this.spawnSparks(s.x, s.z, '#facc15', 3);
        }
        this.starsCollected += s.value;
        this.score += Math.round(25 * s.value * this.getComboMult());
        this.audio.playStarPickup();
        this.stars.splice(i, 1);
        continue;
      }
      if (s.z > 13.5 || s.age > 16) this.stars.splice(i, 1);
    }
  }

  private updateAstronauts(dt: number): void {
    for (let i = this.astronauts.length - 1; i >= 0; i--) {
      const a = this.astronauts[i];
      a.age += dt;
      a.z += 2.65 * dt;

      const dist = Math.hypot(this.playerX - a.x, this.playerZ - a.z);
      if (!a.rescued && !this.missionEnding && dist < 2.15) {
        a.beaming = true;
        a.progress = Math.min(1, a.progress + dt / 1.15);
        if (a.progress >= 1) {
          a.rescued = true;
          this.astronautsRescued++;
          this.score += Math.round(600 * getDifficultyDef(this.difficulty).scoreMult * this.getComboMult());
          this.starsCollected += 8;
          if (this.stats.hasSalvageRepair) {
            this.hp = Math.min(this.maxHp, this.hp + Math.round(this.maxHp * 0.18));
          }
          this.audio.playRescueComplete();
          if (
            !this.isEndless &&
            !this.allRescuedAnnounced &&
            this.astronautsTotal > 0 &&
            this.astronautsRescued >= this.astronautsTotal
          ) {
            this.allRescuedAnnounced = true;
            this.audio.announce('allRescued');
          }
          this.spawnRing(a.x, a.z, '#4ade80', 1.8);
          this.emitWorldCallout(
            this.stats.hasSalvageRepair ? 'RESCUED! +8★ +HEAL' : 'ASTRONAUT RESCUED! +8★',
            a.x,
            a.z,
            'green'
          );
          this.astronauts.splice(i, 1);
          this.emitHud();
          continue;
        }
      } else {
        a.beaming = false;
        a.progress = Math.max(0, a.progress - dt * 0.35);
      }

      if (a.z > 13.5) this.astronauts.splice(i, 1);
    }
  }

  private spawnRandomPickup(x: number, z: number): void {
    const roll = Math.random();
    let kind: PickupKind = 'overdrive';
    if (this.hp < this.maxHp * 0.65 && roll < 0.42) kind = 'repair';
    else if (roll < 0.52) kind = 'overdrive';
    else if (roll < 0.68) kind = 'shield';
    else if (roll < 0.84) kind = 'laser';
    else kind = 'bomb';
    this.pickups.push({ kind, x, z, age: 0 });
  }

  private updatePickups(dt: number): void {
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const pk = this.pickups[i];
      pk.age += dt;
      pk.z += 3.2 * dt;

      if (!this.missionEnding && Math.hypot(this.playerX - pk.x, this.playerZ - pk.z) < 1.45) {
        this.audio.playPowerupPickup();
        if (pk.kind === 'card') {
          const unlocked = unlockRandomCard(this.saveRef);
          if (unlocked) {
            this.missionUnlockedCards.push(unlocked);
            const cardDef = getPilotCardDef(unlocked);
            this.stats = computePlayerStats(this.saveRef);
            this.spawnRing(pk.x, pk.z, '#c084fc', 2.4);
            this.emitWorldCallout(`CARD: ${cardDef.name}!`, pk.x, pk.z, 'gold');
          } else {
            this.starsCollected += 25;
            this.emitWorldCallout('MAX CARDS · +25★', pk.x, pk.z, 'gold');
          }
        } else if (pk.kind === 'overdrive') {
          this.overdriveTimer = 7.5 * this.stats.overdriveDurationMult;
          this.audio.announce('overdrive');
          this.emitWorldCallout('FIRE OVERDRIVE!', pk.x, pk.z, 'cyan');
        } else if (pk.kind === 'repair') {
          this.hp = Math.min(this.maxHp, this.hp + Math.round(this.maxHp * 0.35));
          this.emitWorldCallout('HULL REPAIRED!', pk.x, pk.z, 'green');
        } else if (pk.kind === 'shield') {
          this.shieldCharges++;
          this.emitWorldCallout('+1 SHIELD', pk.x, pk.z, 'cyan');
        } else if (pk.kind === 'laser') {
          this.laserCharges++;
          this.emitWorldCallout('+1 LASER', pk.x, pk.z, 'cyan');
        } else {
          this.bombCharges++;
          this.emitWorldCallout('+1 MEGA BOMB', pk.x, pk.z, 'gold');
        }
        this.pickups.splice(i, 1);
        this.emitHud();
        continue;
      }

      if (pk.z > 13.5) this.pickups.splice(i, 1);
    }
  }

  private enforceParticleCap(): void {
    while (this.particles.length >= this.MAX_PARTICLES) {
      let evictIdx = this.particles.findIndex((p) => p.kind !== 'ring');
      if (evictIdx === -1) evictIdx = 0;
      this.particles.splice(evictIdx, 1);
    }
  }

  private spawnSmokePuff(x: number, z: number, size: number, dark = true): void {
    this.enforceParticleCap();
    this.particles.push({
      x,
      z,
      vx: (Math.random() - 0.5) * (dark ? 1.4 : 0.7),
      vz: dark ? 1.6 + Math.random() * 1.1 : 1.0 + Math.random() * 0.7,
      life: dark ? 0.55 + Math.random() * 0.28 : 0.28 + Math.random() * 0.16,
      maxLife: dark ? 0.83 : 0.44,
      size: size * (dark ? 0.85 + Math.random() * 0.4 : 0.55 + Math.random() * 0.3),
      color: dark ? '#334155' : '#cbd5e1',
      kind: 'smoke',
    });
  }

  private spawnExplosion(x: number, z: number, color: string, scale: number): void {
    // Rich clustered fireball puffs
    const puffs = Math.min(13, Math.max(7, Math.round(7 * scale)));
    for (let i = 0; i < puffs; i++) {
      this.enforceParticleCap();
      const a = (i / puffs) * Math.PI * 2 + (Math.random() - 0.5) * 0.6;
      const spd = (0.9 + Math.random() * 4.4) * scale;
      this.particles.push({
        x: x + (Math.random() - 0.5) * 0.5 * scale,
        z: z + (Math.random() - 0.5) * 0.5 * scale,
        vx: Math.cos(a) * spd,
        vz: Math.sin(a) * spd,
        life: 0.34 + Math.random() * 0.26,
        maxLife: 0.6,
        size: scale * (0.7 + Math.random() * 0.55),
        color: i < 2 ? '#fef08a' : color,
        kind: 'explosion',
      });
    }
    // Tumbling metallic / fiery hull shards
    const shards = Math.min(12, Math.max(5, Math.round(6 * scale)));
    for (let i = 0; i < shards; i++) {
      this.enforceParticleCap();
      const a = Math.random() * Math.PI * 2;
      const spd = (3.2 + Math.random() * 6.8) * scale;
      this.particles.push({
        x,
        z,
        vx: Math.cos(a) * spd,
        vz: Math.sin(a) * spd,
        life: 0.42 + Math.random() * 0.32,
        maxLife: 0.74,
        size: 0.4 + Math.random() * 0.45 * scale,
        color: i % 2 === 0 ? color : '#cbd5e1',
        kind: 'debris',
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 14,
      });
    }
    // Lingering smoke puffs
    const smokeCount = Math.min(6, Math.max(2, Math.round(3 * scale)));
    for (let i = 0; i < smokeCount; i++) {
      this.spawnSmokePuff(
        x + (Math.random() - 0.5) * 0.7 * scale,
        z + (Math.random() - 0.5) * 0.7 * scale,
        scale,
        true
      );
    }
    this.spawnRing(x, z, color, scale * 1.25);
    if (scale >= 1.4) {
      this.spawnRing(x, z, '#fef08a', scale * 0.9);
    }
    if (scale >= 1.6) {
      this.flashAlpha = Math.max(this.flashAlpha, Math.min(0.24, 0.1 + scale * 0.04));
      this.flashColor = color;
    }
    this.spawnSparks(x, z, '#fef08a', Math.min(16, Math.round(9 * scale)));
  }

  private spawnRing(x: number, z: number, color: string, size: number): void {
    this.enforceParticleCap();
    this.particles.push({
      x,
      z,
      vx: 0,
      vz: 0,
      life: 0.4,
      maxLife: 0.4,
      size,
      color,
      kind: 'ring',
    });
  }

  private spawnSparks(x: number, z: number, color: string, count: number): void {
    for (let i = 0; i < count; i++) {
      this.enforceParticleCap();
      const a = Math.random() * Math.PI * 2;
      const spd = 4 + Math.random() * 7;
      this.particles.push({
        x,
        z,
        vx: Math.cos(a) * spd,
        vz: Math.sin(a) * spd,
        life: 0.2 + Math.random() * 0.16,
        maxLife: 0.36,
        size: 0.45,
        color,
        kind: 'spark',
      });
    }
  }

  private updateParticles(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life -= dt;
      if (pt.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      pt.x += pt.vx * dt;
      pt.z += pt.vz * dt;
      if (pt.rot !== undefined && pt.vrot !== undefined) {
        pt.rot += pt.vrot * dt;
      }
    }
  }

  private finishMission(victory: boolean): void {
    if (this.missionEnding) return;
    this.missionEnding = true;
    this.mode = 'debrief';
    this.audio.setMusicMode('hangar');
    if (victory) {
      this.audio.playVictory();
      this.audio.announce('victory');
    }

    const diff = getDifficultyDef(this.difficulty);
    const totalEnemies = Math.max(1, this.enemiesSpawned);
    const destroyRatio = Math.min(1, this.enemiesKilled / totalEnemies);

    let earnedMedals: StageMedals = { destroy70: false, destroy100: false, rescueAll: false, untouched: false };
    let newlyEarned: StageMedals = { destroy70: false, destroy100: false, rescueAll: false, untouched: false };

    if (!this.isEndless) {
      earnedMedals = victory
        ? {
            destroy70: destroyRatio >= 0.7,
            destroy100: destroyRatio >= 0.99,
            rescueAll: this.astronautsTotal > 0 && this.astronautsRescued >= this.astronautsTotal,
            untouched: this.untouched,
          }
        : { destroy70: false, destroy100: false, rescueAll: false, untouched: false };

      const existing = this.saveRef.stageMedals[this.stageId][this.difficulty];
      newlyEarned = {
        destroy70: earnedMedals.destroy70 && !existing.destroy70,
        destroy100: earnedMedals.destroy100 && !existing.destroy100,
        rescueAll: earnedMedals.rescueAll && !existing.rescueAll,
        untouched: earnedMedals.untouched && !existing.untouched,
      };

      existing.destroy70 = existing.destroy70 || earnedMedals.destroy70;
      existing.destroy100 = existing.destroy100 || earnedMedals.destroy100;
      existing.rescueAll = existing.rescueAll || earnedMedals.rescueAll;
      existing.untouched = existing.untouched || earnedMedals.untouched;
    }

    const baseStars = this.starsCollected;
    const medalBonus = this.isEndless
      ? this.endlessWave * 12
      : countMedals(newlyEarned) * 45 + (victory ? 35 : 0);
    const totalStars = Math.round((baseStars * diff.starMult + medalBonus) * this.stats.starValueMult);

    this.saveRef.stars += totalStars;
    let newHighScore = this.score > this.saveRef.highScore;
    if (newHighScore) this.saveRef.highScore = this.score;
    if (this.isEndless) {
      const endlessBest = recordEndlessRun(this.saveRef, this.score, this.endlessWave, this.saveRef.selectedShip);
      newHighScore = newHighScore || endlessBest;
    }
    persistSave(this.saveRef);

    const result: MissionResult = {
      victory,
      stageId: this.stageId,
      difficulty: this.difficulty,
      score: this.score,
      baseStars,
      bonusStars: totalStars - baseStars,
      totalStars,
      enemiesKilled: this.enemiesKilled,
      enemiesTotal: totalEnemies,
      destroyRatio,
      astronautsRescued: this.astronautsRescued,
      astronautsTotal: this.astronautsTotal,
      untouched: this.untouched,
      earnedMedals,
      newlyEarned,
      newHighScore,
      isEndless: this.isEndless,
      endlessWave: this.isEndless ? this.endlessWave : undefined,
      unlockedCards: [...this.missionUnlockedCards],
      grazeCount: this.grazeCount,
      maxCombo: this.maxCombo,
    };

    window.setTimeout(() => {
      this.callbacks.onMissionEnd(result);
    }, victory ? 750 : 950);
  }

  private emitWorldCallout(
    text: string,
    wx: number,
    wz: number,
    variant: 'gold' | 'cyan' | 'green' | 'red'
  ): void {
    const p = this.renderer.worldToScreen(wx, wz, this.viewW, this.viewH);
    this.callbacks.onCallout(text, p.sx, p.sy, variant);
  }

  private emitHud(): void {
    const stageDef = getStageDef(this.stageId);
    const progress = this.isEndless
      ? ((this.endlessWave - 1) % 3 + 1) / 3
      : this.boss
        ? 1
        : Math.min(0.99, this.missionTime / Math.max(1, this.bossSpawnTime));
    const miniBoss = this.enemies.find((e) => e.kind === 'miniboss') ?? null;
    this.callbacks.onHudUpdate({
      hp: Math.ceil(this.hp),
      maxHp: this.maxHp,
      score: this.score,
      starsCollected: this.starsCollected,
      enemiesKilled: this.enemiesKilled,
      enemiesTotal: Math.max(1, this.enemiesSpawned),
      astronautsRescued: this.astronautsRescued,
      astronautsTotal: this.astronautsTotal,
      progress,
      shieldCharges: this.shieldCharges,
      laserCharges: this.laserCharges,
      bombCharges: this.bombCharges,
      shieldActive: this.shieldTimer > 0 ? this.shieldTimer / this.stats.shieldDuration : 0,
      laserActive: this.laserTimer > 0 ? this.laserTimer / this.stats.laserDuration : 0,
      overdriveTimer: this.overdriveTimer,
      bossName: this.boss ? this.boss.name : null,
      bossSubtitle: this.boss ? this.boss.subtitle : null,
      bossHp: this.boss ? Math.ceil(this.boss.hp) : 0,
      bossMaxHp: this.boss ? this.boss.maxHp : 1,
      bossPhase: this.boss ? this.boss.phase : 1,
      stageCode: this.isEndless ? `WAVE ${this.endlessWave}` : stageDef.code,
      stageName: stageDef.name,
      difficulty: this.difficulty,
      isEndless: this.isEndless,
      endlessWave: this.isEndless ? this.endlessWave : undefined,
      comboCount: this.comboCount,
      comboMult: this.getComboMult(),
      comboTimerRatio: this.comboCount > 0 ? Math.max(0, Math.min(1, this.comboTimer / COMBO_WINDOW_SEC)) : 0,
      grazeCount: this.grazeCount,
      grazeMeterRatio: Math.max(0, Math.min(1, this.grazeMeter / GRAZE_OVERDRIVE_THRESHOLD)),
      hasAfterburner: this.stats.afterburnerLevel > 0,
      dashCooldownRatio:
        this.stats.afterburnerLevel > 0
          ? Math.max(0, Math.min(1, this.dashCooldownTimer / Math.max(0.1, this.stats.dashCooldown)))
          : 0,
      dashActive: this.dashTimer > 0,
      miniBossName: miniBoss ? `${stageDef.code} SECTOR ACE` : null,
      miniBossHp: miniBoss ? Math.ceil(miniBoss.hp) : 0,
      miniBossMaxHp: miniBoss ? miniBoss.maxHp : 1,
    });
  }

  private renderFrame(): void {
    const bossView: CanvasBossView | null = this.boss
      ? {
          stageId: this.boss.stageId,
          x: this.boss.x,
          z: this.boss.z,
          hp: this.boss.hp,
          maxHp: this.boss.maxHp,
          phase: this.boss.phase,
          age: this.boss.age,
          dying: this.boss.dying,
          subParts: this.boss.subParts,
          beamState: this.boss.beamState,
          beamOffsetsX: this.boss.beamOffsetsX,
          specialState: this.boss.specialState,
          specialTimer: this.boss.specialTimer,
          specialTargetX: this.boss.specialTargetX,
          specialTargetZ: this.boss.specialTargetZ,
          beamSweepDir: this.boss.beamSweepDir,
          orbitAngle: this.boss.orbitAngle,
        }
      : null;

    const playerVisible =
      this.hp > 0 && (this.invulnTimer <= 0 || this.shieldTimer > 0 || this.dashTimer > 0 || Math.floor(this.invulnTimer * 18) % 2 === 0);

    const state: CanvasRenderState = {
      mode: this.mode,
      time: this.totalTime,
      scrollOffset: this.scrollOffset,
      stageTheme: this.stageTheme,
      shipId: this.currentShipId,
      playerX: this.playerX,
      playerZ: this.playerZ,
      playerVx: this.playerVx,
      playerVz: this.playerVz,
      playerVisible,
      playerTrail: this.playerTrail,
      muzzleFlash: this.muzzleFlash,
      shieldRatio: this.shieldTimer > 0 ? this.shieldTimer / Math.max(0.1, this.stats.shieldDuration) : 0,
      laserActive: this.laserTimer > 0,
      overdriveActive: this.overdriveTimer > 0,
      dashActive: this.dashTimer > 0,
      screenShake: this.screenShake,
      flashAlpha: this.flashAlpha,
      flashColor: this.flashColor,
      decks: this.decks,
      projectiles: this.projectiles,
      enemies: this.enemies,
      hazards: this.hazards,
      boss: bossView,
      stars: this.stars,
      astronauts: this.astronauts,
      pickups: this.pickups,
      particles: this.particles,
      lightningArcs: this.lightningArcs,
      drones: this.drones.map((d) => ({
        id: d.id,
        x: d.x,
        z: d.z,
        ready: d.cooldown <= 0,
        flash: d.flash,
      })),
    };

    this.ctx.save();
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.renderer.render(this.ctx, this.viewW, this.viewH, state);
    this.ctx.restore();
  }

  public dispose(): void {
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    this.canvas.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    if (this.ownsGamepad) this.gamepad.dispose();
  }
}
