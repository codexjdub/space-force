import {
  getDifficultyDef,
  getStageDef,
  type ControlMode,
  type DifficultyId,
  type MissionResult,
  type SaveData,
  type ShipId,
  type StageDef,
  type StageMedals,
} from '../types';
import { computePlayerStats, countMedals, persistSave, type ComputedPlayerStats } from '../save';
import { SoundEngine } from '../audio';
import { GamepadManager, type GamepadFrameState } from './gamepad';
import { buildStageScript, type MovementPattern, type WaveSpawnEvent } from './stages';
import type { EnemyKind, PickupKind } from './models';
import type {
  CanvasAstronautView,
  CanvasBossSubPartView,
  CanvasBossView,
  CanvasEnemyView,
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
import { NeonVectorRenderer } from './renderNeon';

const ARENA_X = 8.4;
const ARENA_Z_MIN = -10.5;
const ARENA_Z_MAX = 8.8;

interface Projectile2D extends CanvasProjectileView {
  damage: number;
  radius: number;
  homing: boolean;
  life: number;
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
  private readonly styleKind: 'pixel' | 'neon';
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
  private overdriveTimer = 0;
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
  private nextSquadId = 1;
  private squadRemaining = new Map<number, number>();
  private pendingSpawns: PendingSpawn[] = [];
  private bossWarningShown = false;
  private missionEnding = false;
  private screenShake = 0;
  private flashAlpha = 0;
  private flashColor = '#38bdf8';

  // Active entities
  private projectiles: Projectile2D[] = [];
  private enemies: Enemy2D[] = [];
  private boss: Boss2D | null = null;
  private stars: Star2D[] = [];
  private astronauts: Astronaut2D[] = [];
  private pickups: CanvasPickupView[] = [];
  private particles: CanvasParticleView[] = [];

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

  constructor(
    canvas: HTMLCanvasElement,
    styleKind: 'pixel' | 'neon',
    save: SaveData,
    audio: SoundEngine,
    callbacks: EngineCallbacks,
    sharedGamepad?: GamepadManager
  ) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Unable to acquire 2D canvas context');
    this.ctx = ctx;
    this.styleKind = styleKind;
    this.renderer = styleKind === 'pixel' ? new PixelArtRenderer() : new NeonVectorRenderer();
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

  public enterHangar(shipId: ShipId, stageId: number): void {
    this.clearCombatEntities();
    this.mode = 'hangar';
    this.setHangarPreview(shipId, stageId);
    this.audio.setMusicMode('hangar');
  }

  public startMission(stageId: number, difficulty: DifficultyId, save: SaveData): void {
    this.saveRef = save;
    this.stageId = stageId;
    this.difficulty = difficulty;
    this.clearCombatEntities();
    this.setHangarPreview(save.selectedShip, stageId);

    this.stats = computePlayerStats(save);
    this.hp = this.stats.maxHp;
    this.maxHp = this.stats.maxHp;
    this.playerX = 0;
    this.playerZ = 5.6;
    this.playerVx = 0;
    this.playerVz = 0;
    this.invulnTimer = 1.2;
    this.untouched = true;
    this.mainFireTimer = 0.2;
    this.wingFireTimer = 0.35;
    this.missileTimer = 1.0;
    this.overdriveTimer = 0;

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
    this.screenShake = 0;
    this.flashAlpha = 0;
    this.squadRemaining.clear();

    const script = buildStageScript(stageId);
    this.bossSpawnTime = script.bossSpawnTime;
    this.pendingSpawns = [];

    for (const ev of script.events) {
      if (ev.type === 'squad') {
        const count = ev.count ?? 4;
        const spacing = ev.spacing ?? 0.45;
        const squadId = this.nextSquadId++;
        this.squadRemaining.set(squadId, count);
        for (let i = 0; i < count; i++) {
          const spread = ev.spreadX ?? 0;
          const offsetX = count > 1 && spread > 0 ? (i - (count - 1) / 2) * spread : 0;
          this.pendingSpawns.push({
            time: ev.time + i * spacing,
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
          time: ev.time,
          event: ev,
          squadId: null,
          offsetX: 0,
        });
      }
    }
    this.pendingSpawns.sort((a, b) => a.time - b.time);

    this.usePointerControl = false;
    this.mode = 'playing';
    this.audio.unlock();
    this.audio.setMusicMode('combat');
    this.emitHud();
  }

  public setPaused(paused: boolean): void {
    if (this.mode !== 'playing' && this.mode !== 'paused') return;
    this.mode = paused ? 'paused' : 'playing';
  }

  public isPaused(): boolean {
    return this.mode === 'paused';
  }

  public activateShield(): boolean {
    if (this.mode !== 'playing' || this.shieldCharges <= 0 || this.shieldTimer > 0.2) return false;
    this.shieldCharges--;
    this.shieldTimer = this.stats.shieldDuration;
    this.audio.playShieldActivate();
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
    this.emitWorldCallout('ORBITAL LASER', this.playerX, this.playerZ - 1.2, 'cyan');
    this.emitHud();
    return true;
  }

  public activateMegaBomb(): boolean {
    if (this.mode !== 'playing' || this.bombCharges <= 0) return false;
    this.bombCharges--;
    this.audio.playMegaBomb();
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
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      this.damageEnemy(this.enemies[i], bombDmg);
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

  private clearCombatEntities(): void {
    this.projectiles = [];
    this.enemies = [];
    this.boss = null;
    this.stars = [];
    this.astronauts = [];
    this.pickups = [];
    this.particles = [];
    this.pendingSpawns = [];
    this.playerTrail = [];
    this.muzzleFlash = 0;
    this.flashAlpha = 0;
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
    this.dpr = this.styleKind === 'pixel' ? 1 : Math.min(window.devicePixelRatio || 1, 2);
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
    } else if (this.mode === 'playing') {
      this.updateCombat(dt);
    } else if (this.mode === 'debrief') {
      this.scrollOffset += dt * 1.2;
      this.updateParticles(dt);
      this.flashAlpha = Math.max(0, this.flashAlpha - dt * 1.4);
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

    this.updatePlayer(dt);
    this.processSpawnQueue();
    this.updateWeapons(dt);
    this.updateProjectiles(dt);
    this.updateEnemies(dt);
    this.updateBoss(dt);
    this.updateStars(dt);
    this.updateAstronauts(dt);
    this.updatePickups(dt);
    this.updateParticles(dt);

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

    let kx = 0;
    let kz = 0;
    if (this.keys.has('a') || this.keys.has('arrowleft')) kx -= 1;
    if (this.keys.has('d') || this.keys.has('arrowright')) kx += 1;
    if (this.keys.has('w') || this.keys.has('arrowup')) kz -= 1;
    if (this.keys.has('s') || this.keys.has('arrowdown')) kz += 1;

    const gx = this.gamepadState?.moveX ?? 0;
    const gz = this.gamepadState?.moveZ ?? 0;

    const prevX = this.playerX;
    const prevZ = this.playerZ;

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

  private applyLaserDamage(dt: number): void {
    const dps = this.stats.laserDps;
    const beamHalfWidth = 1.15;
    this.laserDamageTick += dt;
    const emitSparks = this.laserDamageTick >= 0.06;
    if (emitSparks) this.laserDamageTick = 0;

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (e.z < this.playerZ - 0.3 && Math.abs(e.x - this.playerX) < beamHalfWidth + e.radius) {
        this.damageEnemy(e, dps * dt);
        if (emitSparks) this.spawnSparks(e.x, e.z + 0.4, '#7dd3fc', 2);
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
  }

  private fireMainCannon(): void {
    const dmg = this.stats.mainDamage * (this.overdriveTimer > 0 ? 1.2 : 1.0);
    const kind = this.overdriveTimer > 0 ? 'overdrive' : 'main';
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
    // Signature Neon Vector lightning arc pulse toward nearest flanking target!
    if (this.styleKind === 'neon') {
      const target = this.findNearestEnemyTarget(this.playerX, this.playerZ);
      if (target && Math.hypot(target.x - this.playerX, target.z - this.playerZ) < 12) {
        this.particles.push({
          x: this.playerX + (target.x >= this.playerX ? 1.0 : -1.0),
          z: this.playerZ - 0.2,
          endX: target.x,
          endZ: target.z,
          vx: 0,
          vz: 0,
          life: 0.11,
          maxLife: 0.11,
          size: 1,
          color: '#38bdf8',
          kind: 'arc',
        });
      }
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
      const stageDef = getStageDef(this.stageId);
      this.audio.playBossWarning();
      this.callbacks.onBossWarning(stageDef.bossName, stageDef.bossSubtitle);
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
    };
    const radiusMap: Record<EnemyKind, number> = {
      scout: 0.78,
      interceptor: 0.95,
      turret: 1.05,
      frigate: 1.55,
      mine: 0.82,
    };
    const scoreMap: Record<EnemyKind, number> = {
      scout: 120,
      interceptor: 240,
      turret: 320,
      frigate: 750,
      mine: 200,
    };
    const starsMap: Record<EnemyKind, number> = {
      scout: 2,
      interceptor: 4,
      turret: 5,
      frigate: 11,
      mine: 3,
    };
    const maxHp = Math.round(baseHp[kind] * hpMult * diff.enemyHpMult);
    this.enemiesSpawned++;
    this.enemies.push({
      id: this.nextEnemyId++,
      kind,
      x: startX,
      z: -14.5,
      vx: 0,
      startX,
      hp: maxHp,
      maxHp,
      radius: radiusMap[kind],
      pattern,
      speed,
      age: 0,
      fireCooldown: kind === 'scout' ? 1.3 + Math.random() * 0.7 : 0.9 + Math.random() * 0.5,
      scoreValue: scoreMap[kind],
      starCount: starsMap[kind],
      squadId,
      hitFlash: 0,
      aimAngle: 0,
      hoverTargetZ: -5.2 - Math.random() * 2.2,
    });
  }

  private spawnBoss(): void {
    const stageDef = getStageDef(this.stageId);
    const diff = getDifficultyDef(this.difficulty);
    const baseHp = this.stageId === 1 ? 1200 : this.stageId === 2 ? 1850 : 2650;
    const maxHp = Math.round(baseHp * diff.enemyHpMult);
    const subHp = Math.round(maxHp * 0.24);
    const wingX = this.stageId === 3 ? 4.1 : 3.65;

    this.enemiesSpawned++;
    this.boss = {
      stageId: this.stageId,
      name: stageDef.bossName,
      subtitle: stageDef.bossSubtitle,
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
      subParts: [
        { id: 'left', offsetX: -wingX, offsetZ: 0.4, x: -wingX, z: -16.1, hp: subHp, maxHp: subHp, alive: true, fireTimer: 1.4 },
        { id: 'right', offsetX: wingX, offsetZ: 0.4, x: wingX, z: -16.1, hp: subHp, maxHp: subHp, alive: true, fireTimer: 1.4 },
      ],
      volleyTimer: 1.8,
      spiralAngle: 0,
      beamCycleTimer: 4.5,
      beamState: 'idle',
      beamStateTimer: 0,
      beamHitCooldown: 0,
      beamOffsetsX: this.stageId === 3 ? [-1.6, 1.6] : [0],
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
        if (Math.random() < 0.4) {
          this.spawnSparks(p.x, p.z + 0.25, '#fde047', 1);
        }
      }

      p.x += p.vx * dt;
      p.z += p.vz * dt;

      let remove = p.life <= 0 || Math.abs(p.x) > 13 || p.z < -17 || p.z > 13.5;

      if (!remove && p.fromPlayer) {
        for (let j = this.enemies.length - 1; j >= 0; j--) {
          const e = this.enemies[j];
          if (Math.hypot(p.x - e.x, p.z - e.z) <= p.radius + e.radius) {
            this.damageEnemy(e, p.damage);
            this.spawnSparks(p.x, p.z, '#7dd3fc', 2);
            remove = true;
            break;
          }
        }
        if (!remove && this.boss && !this.boss.dying) {
          for (const sp of this.boss.subParts) {
            if (!sp.alive) continue;
            if (Math.hypot(p.x - sp.x, p.z - sp.z) <= p.radius + 1.15) {
              this.damageBossSubPart(this.boss, sp, p.damage);
              this.spawnSparks(p.x, p.z, '#fbbf24', 2);
              remove = true;
              break;
            }
          }
          if (!remove && Math.hypot(p.x - this.boss.x, p.z - this.boss.z) <= p.radius + 2.35) {
            this.damageBossCore(this.boss, p.damage);
            this.spawnSparks(p.x, p.z, '#f97316', 2);
            remove = true;
          }
        }
      } else if (!remove && !p.fromPlayer && !this.missionEnding) {
        const playerHitR = this.shieldTimer > 0 ? 1.55 : 0.62;
        if (Math.hypot(p.x - this.playerX, p.z - this.playerZ) <= p.radius + playerHitR) {
          this.damagePlayer(p.damage);
          this.spawnSparks(p.x, p.z, '#f97316', 4);
          remove = true;
        }
      }

      if (remove) {
        this.projectiles.splice(i, 1);
      }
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

      if (e.pattern === 'straight') {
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
        else if (e.age > 11.5) e.z += e.speed * 1.15 * dt;
        else e.x = e.startX + Math.sin(e.age * 1.1) * 2.4;
      } else if (e.pattern === 'lunge') {
        e.z += e.speed * dt;
        const dx = this.playerX - e.x;
        e.x += Math.sign(dx) * Math.min(Math.abs(dx), dt * 3.1);
      }

      e.x = Math.max(-9.2, Math.min(9.2, e.x));
      e.vx = (e.x - prevX) / dt;
      e.aimAngle = Math.atan2(this.playerX - e.x, this.playerZ - e.z);
      if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);

      if (e.z > -12.5 && e.z < 7.0) {
        e.fireCooldown -= dt * diff.enemyFireMult;
        if (e.fireCooldown <= 0) this.fireEnemyWeapon(e);
      }

      if (!this.missionEnding) {
        const colR = e.radius + (this.shieldTimer > 0 ? 1.5 : 0.65);
        if (Math.hypot(e.x - this.playerX, e.z - this.playerZ) <= colR) {
          if (this.shieldTimer > 0) {
            this.damageEnemy(e, 999);
            continue;
          } else {
            this.damagePlayer(28);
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
    } else if (e.kind === 'mine') {
      e.fireCooldown = 2.0;
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2 + e.age;
        this.spawnEnemyBullet(e.x, e.z, Math.sin(a) * 7.2, Math.cos(a) * 7.2);
      }
    }
  }

  private damageEnemy(e: Enemy2D, dmg: number): void {
    e.hp -= dmg;
    e.hitFlash = 0.1;
    this.audio.playEnemyHit();

    if (e.hp <= 0) {
      const idx = this.enemies.indexOf(e);
      if (idx !== -1) this.enemies.splice(idx, 1);
      this.enemiesKilled++;
      const diff = getDifficultyDef(this.difficulty);
      this.score += Math.round(e.scoreValue * diff.scoreMult);

      const big = e.kind === 'frigate' || e.kind === 'turret';
      this.spawnExplosion(e.x, e.z, big ? '#f97316' : '#fbbf24', big ? 1.55 : 1.0);
      this.audio.playExplosion(big ? 'medium' : 'small');
      if (big) this.screenShake = Math.max(this.screenShake, 0.32);

      this.spawnStarBurst(e.x, e.z, e.starCount);

      if (e.squadId !== null) {
        const rem = (this.squadRemaining.get(e.squadId) ?? 1) - 1;
        this.squadRemaining.set(e.squadId, rem);
        if (rem === 0) {
          this.score += Math.round(500 * diff.scoreMult);
          this.spawnStarBurst(e.x, e.z, 6);
          this.emitWorldCallout('SQUAD WIPED! +500', e.x, e.z, 'gold');
          if (Math.random() < 0.65) this.spawnRandomPickup(e.x, e.z);
        }
      } else if (e.kind === 'frigate') {
        this.spawnRandomPickup(e.x, e.z);
      }
    }
  }

  private updateBoss(dt: number): void {
    const b = this.boss;
    if (!b) return;
    b.age += dt;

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
        this.boss = null;
        this.enemiesKilled++;
        this.score += Math.round(3500 * this.stageId * getDifficultyDef(this.difficulty).scoreMult);
        this.finishMission(true);
      }
      return;
    }

    if (b.entering) {
      b.z += (b.targetZ - b.z) * Math.min(1, dt * 2.2);
      if (Math.abs(b.z - b.targetZ) < 0.25) b.entering = false;
      this.syncBossSubParts(b);
      return;
    }

    const swaySpeed = b.phase === 2 ? 1.05 : 0.65;
    if (b.beamState !== 'firing') {
      b.x = Math.sin(b.age * swaySpeed) * 4.4;
    }
    this.syncBossSubParts(b);

    const diff = getDifficultyDef(this.difficulty);

    for (const sp of b.subParts) {
      if (!sp.alive) continue;
      sp.fireTimer -= dt * diff.enemyFireMult * (b.phase === 2 ? 1.3 : 1);
      if (sp.fireTimer <= 0) {
        sp.fireTimer = b.stageId === 3 ? 1.5 : 1.95;
        const dx = this.playerX - sp.x;
        const dz = this.playerZ - (sp.z + 1.1);
        const base = Math.atan2(dx, dz);
        const fan = b.phase === 2 ? [-0.22, 0, 0.22] : [-0.12, 0.12];
        for (const off of fan) {
          this.spawnEnemyBullet(sp.x, sp.z + 1.1, Math.sin(base + off) * 9.4, Math.cos(base + off) * 9.4);
        }
      }
    }

    b.volleyTimer -= dt * diff.enemyFireMult * (b.phase === 2 ? 1.35 : 1);
    if (b.volleyTimer <= 0) {
      b.volleyTimer = b.stageId === 2 ? 0.55 : 1.35;
      if (b.stageId === 2) {
        b.spiralAngle += 0.42;
        const arms = b.phase === 2 ? 6 : 4;
        for (let k = 0; k < arms; k++) {
          const a = b.spiralAngle + (k / arms) * Math.PI * 2;
          this.spawnEnemyBullet(b.x, b.z + 1.2, Math.sin(a) * 8.2, Math.cos(a) * 8.2, k % 2 === 0);
        }
      } else {
        const count = b.phase === 2 ? 7 : 5;
        for (let k = 0; k < count; k++) {
          const a = ((k / (count - 1)) - 0.5) * 1.35;
          this.spawnEnemyBullet(b.x, b.z + 1.8, Math.sin(a) * 9.2, Math.cos(a) * 9.2, k === Math.floor(count / 2));
        }
      }
    }

    if (b.beamHitCooldown > 0) b.beamHitCooldown -= dt;
    if (b.beamState === 'idle') {
      b.beamCycleTimer -= dt * (b.phase === 2 ? 1.45 : 1.0);
      if (b.beamCycleTimer <= 0) {
        b.beamState = 'telegraph';
        b.beamStateTimer = 1.05;
      }
    } else if (b.beamState === 'telegraph') {
      b.beamStateTimer -= dt;
      if (b.beamStateTimer <= 0) {
        b.beamState = 'firing';
        b.beamStateTimer = 1.35;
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
    sp.hp -= dmg;
    b.hp = Math.max(1, b.hp - dmg * 0.45);
    this.audio.playEnemyHit();
    if (sp.hp <= 0 && sp.alive) {
      sp.alive = false;
      this.spawnExplosion(sp.x, sp.z, '#f97316', 1.9);
      this.audio.playExplosion('medium');
      this.screenShake = Math.max(this.screenShake, 0.55);
      this.spawnStarBurst(sp.x, sp.z, 10);
      this.spawnRandomPickup(sp.x, sp.z);
      this.emitWorldCallout('TURRET DESTROYED!', sp.x, sp.z, 'gold');
    }
  }

  private damageBossCore(b: Boss2D, dmg: number): void {
    b.hp -= dmg;
    this.audio.playEnemyHit();

    if (b.phase === 1 && b.hp <= b.maxHp * 0.5) {
      b.phase = 2;
      this.spawnRing(b.x, b.z, '#f43f5e', 3.5);
      this.audio.playBossWarning();
      this.emitWorldCallout('BOSS PHASE 2!', b.x, b.z + 1.5, 'red');
    }

    if (b.hp <= 0 && !b.dying) {
      b.hp = 0;
      b.dying = true;
      b.deathTimer = 1.45;
      b.beamState = 'idle';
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
    this.invulnTimer = 0.65;
    this.screenShake = Math.max(this.screenShake, 0.55);
    this.audio.playPlayerHit(false);
    this.gamepad.rumble(180, 0.7, 0.45);
    this.spawnSparks(this.playerX, this.playerZ, '#ef4444', 8);
    this.emitHud();

    if (this.hp <= 0) {
      this.spawnExplosion(this.playerX, this.playerZ, '#38bdf8', 2.2);
      this.audio.playExplosion('boss');
      this.gamepad.rumble(420, 1.0, 0.8);
      this.finishMission(false);
    }
  }

  private spawnStarBurst(x: number, z: number, count: number): void {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 1.6 + Math.random() * 3.8;
      this.stars.push({
        x,
        z,
        vx: Math.cos(a) * spd,
        vz: Math.sin(a) * spd - 0.8,
        value: 1,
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

      if (!this.missionEnding && dist < magR) s.magnetized = true;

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

      if (!this.missionEnding && dist < 1.05) {
        this.starsCollected += s.value;
        this.score += 25;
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
          this.score += Math.round(600 * getDifficultyDef(this.difficulty).scoreMult);
          this.starsCollected += 8;
          this.audio.playRescueComplete();
          this.spawnRing(a.x, a.z, '#4ade80', 1.8);
          this.emitWorldCallout('ASTRONAUT RESCUED! +8★', a.x, a.z, 'green');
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
        if (pk.kind === 'overdrive') {
          this.overdriveTimer = 7.5;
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

  private spawnExplosion(x: number, z: number, color: string, scale: number): void {
    // Rich clustered fireball puffs
    const puffs = Math.max(7, Math.round(7 * scale));
    for (let i = 0; i < puffs; i++) {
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
    // Tumbling metallic / neon hull shards
    const shards = Math.max(5, Math.round(6 * scale));
    for (let i = 0; i < shards; i++) {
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
    for (let i = 0; i < 3; i++) {
      this.particles.push({
        x: x + (Math.random() - 0.5) * 0.7 * scale,
        z: z + (Math.random() - 0.5) * 0.7 * scale,
        vx: (Math.random() - 0.5) * 1.4,
        vz: 1.6 + Math.random() * 1.2,
        life: 0.55 + Math.random() * 0.3,
        maxLife: 0.85,
        size: scale * (0.85 + Math.random() * 0.45),
        color: '#334155',
        kind: 'smoke',
      });
    }
    this.spawnRing(x, z, color, scale * 1.25);
    this.spawnSparks(x, z, '#fef08a', Math.round(9 * scale));
  }

  private spawnRing(x: number, z: number, color: string, size: number): void {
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
    if (victory) this.audio.playVictory();

    const diff = getDifficultyDef(this.difficulty);
    const totalEnemies = Math.max(1, this.enemiesSpawned);
    const destroyRatio = Math.min(1, this.enemiesKilled / totalEnemies);

    const earnedMedals: StageMedals = victory
      ? {
          destroy70: destroyRatio >= 0.7,
          destroy100: destroyRatio >= 0.99,
          rescueAll: this.astronautsTotal > 0 && this.astronautsRescued >= this.astronautsTotal,
          untouched: this.untouched,
        }
      : { destroy70: false, destroy100: false, rescueAll: false, untouched: false };

    const existing = this.saveRef.stageMedals[this.stageId][this.difficulty];
    const newlyEarned: StageMedals = {
      destroy70: earnedMedals.destroy70 && !existing.destroy70,
      destroy100: earnedMedals.destroy100 && !existing.destroy100,
      rescueAll: earnedMedals.rescueAll && !existing.rescueAll,
      untouched: earnedMedals.untouched && !existing.untouched,
    };

    existing.destroy70 = existing.destroy70 || earnedMedals.destroy70;
    existing.destroy100 = existing.destroy100 || earnedMedals.destroy100;
    existing.rescueAll = existing.rescueAll || earnedMedals.rescueAll;
    existing.untouched = existing.untouched || earnedMedals.untouched;

    const baseStars = this.starsCollected;
    const medalBonus = countMedals(newlyEarned) * 45 + (victory ? 35 : 0);
    const totalStars = Math.round(baseStars * diff.starMult) + medalBonus;

    this.saveRef.stars += totalStars;
    const newHighScore = this.score > this.saveRef.highScore;
    if (newHighScore) this.saveRef.highScore = this.score;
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
    const progress = this.boss ? 1 : Math.min(0.99, this.missionTime / Math.max(1, this.bossSpawnTime));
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
      stageCode: stageDef.code,
      stageName: stageDef.name,
      difficulty: this.difficulty,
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
        }
      : null;

    const playerVisible =
      this.hp > 0 && (this.invulnTimer <= 0 || this.shieldTimer > 0 || Math.floor(this.invulnTimer * 18) % 2 === 0);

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
      screenShake: this.screenShake,
      flashAlpha: this.flashAlpha,
      flashColor: this.flashColor,
      projectiles: this.projectiles,
      enemies: this.enemies,
      boss: bossView,
      stars: this.stars,
      astronauts: this.astronauts,
      pickups: this.pickups,
      particles: this.particles,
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
