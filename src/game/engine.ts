import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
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
import { SpaceEnvironment } from './environment';
import {
  createAstronautModel,
  createBossModel,
  createDeckCraterMesh,
  createDeckModel,
  createDroneModel,
  createEnemyModel,
  createHazardModel,
  createPickupMesh,
  createPlayerShipModel,
  createStarMesh,
  type AstronautModelHandle,
  type BossModelHandle,
  type DeckModelHandle,
  type DroneModelHandle,
  type EnemyKind,
  type HazardModelHandle,
  type PickupKind,
  type PlayerModelHandle,
} from './models';
import { buildEndlessWave, buildStageScript, type MovementPattern, type WaveSpawnEvent } from './stages';
import { GamepadManager, type GamepadFrameState } from './gamepad';
import {
  buildDroneSquad,
  droneLoadoutKey,
  getFlakDamage,
  salvageStarCheck,
  tickFlakDrone,
  tryAegisBlock,
  updateDroneFormation,
  type DroneUnit,
} from './drones';
import type { EngineCallbacks, GamepadMenuAction, IGameEngine } from './engineInterface';

const ARENA_X = 8.4;
const ARENA_Z_MIN = -10.5;
const ARENA_Z_MAX = 8.8;

interface Projectile {
  mesh: THREE.Mesh;
  x: number;
  z: number;
  vx: number;
  vz: number;
  damage: number;
  radius: number;
  fromPlayer: boolean;
  homing: boolean;
  life: number;
  grazed?: boolean;
  piercing?: boolean;
  hitIds?: Set<number>;
}

interface EnemyEntity {
  id: number;
  kind: EnemyKind;
  mesh: THREE.Group;
  turretHead?: THREE.Object3D;
  spinPart?: THREE.Object3D;
  beamMesh?: THREE.Mesh;
  telegraphMesh?: THREE.Mesh;
  hpBarFill?: THREE.Mesh;
  hpBarGroup?: THREE.Group;
  x: number;
  z: number;
  startX: number;
  hp: number;
  maxHp: number;
  radius: number;
  pattern: MovementPattern;
  speed: number;
  age: number;
  fireCooldown: number;
  scoreValue: number;
  starCount: number;
  squadId: number | null;
  hitFlash: number;
  hoverTargetZ: number;
  divePhase?: 'approach' | 'telegraph' | 'diving';
  diveTimer?: number;
  diveTargetX?: number;
  diveTargetZ?: number;
  diveVx?: number;
  diveVz?: number;
  beamState?: 'idle' | 'telegraph' | 'firing';
  beamCycleTimer?: number;
  beamHitCooldown?: number;
  cargoDir?: number;
  deckId?: number;
  deckOx?: number;
  deckOz?: number;
  onDeck?: boolean;
  smokeTimer?: number;
}

interface HazardEntity {
  id: number;
  kind: HazardKind;
  handle: HazardModelHandle;
  x: number;
  z: number;
  hp: number;
  maxHp: number;
  radius: number;
  width: number;
  age: number;
  speed: number;
  active: boolean;
  telegraph: boolean;
  cycleTimer: number;
  hitCooldown: number;
  hitFlash: number;
  deckId?: number;
  deckOx?: number;
  deckOz?: number;
  detonated?: boolean;
}

interface DeckEntity {
  id: number;
  variant: DeckVariant;
  handle: DeckModelHandle;
  x: number;
  z: number;
  width: number;
  length: number;
  speed: number;
  age: number;
  turretsRemaining: number;
  destroyed: boolean;
  destroyFade: number;
  craters: Array<{ ox: number; oz: number }>;
  smokeTimer: number;
}

interface DelayedExplosion {
  delay: number;
  x: number;
  z: number;
  color: number;
  scale: number;
  playSfx: boolean;
  shake: number;
  blastRadius?: number;
  blastDmg?: number;
  chainDepth?: number;
  targetHazardId?: number;
}

interface LightningArc3D {
  line: THREE.Line;
  life: number;
  maxLife: number;
}

interface BossSubPartRuntime {
  id: string;
  mesh: THREE.Group;
  localOffset: THREE.Vector3;
  hp: number;
  maxHp: number;
  alive: boolean;
  fireTimer: number;
}

interface BossEntity {
  stageId: number;
  name: string;
  subtitle: string;
  handle: BossModelHandle;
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
  subParts: BossSubPartRuntime[];
  volleyTimer: number;
  spiralAngle: number;
  beamCycleTimer: number;
  beamState: 'idle' | 'telegraph' | 'firing';
  beamStateTimer: number;
  beamHitCooldown: number;
  specialState: 'idle' | 'telegraph' | 'active' | 'recover';
  specialTimer: number;
  specialCooldown: number;
  specialTargetX: number;
  specialTargetZ: number;
  beamSweepDir: number;
  orbitAngle: number;
  ramHitCooldown: number;
}

interface StarEntity {
  mesh: THREE.Mesh;
  x: number;
  z: number;
  vx: number;
  vz: number;
  value: number;
  age: number;
  magnetized: boolean;
}

interface AstronautEntity {
  handle: AstronautModelHandle;
  x: number;
  z: number;
  progress: number;
  rescued: boolean;
  age: number;
}

interface PickupEntity {
  kind: PickupKind;
  mesh: THREE.Group;
  x: number;
  z: number;
  age: number;
}

interface Particle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  growSpeed: number;
  isRing: boolean;
  kind: 'fire' | 'ring' | 'spark' | 'debris' | 'smoke';
  rotVx?: number;
  rotVy?: number;
  rotVz?: number;
  drag?: number;
}

interface PendingSpawn {
  time: number;
  event: WaveSpawnEvent;
  squadId: number | null;
  offsetX: number;
}

export type { EngineCallbacks, GamepadMenuAction };

export class SpaceForceEngine implements IGameEngine {
  private readonly canvas: HTMLCanvasElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly composer: EffectComposer;
  private readonly bloomPass: UnrealBloomPass;
  private readonly env: SpaceEnvironment;
  private readonly audio: SoundEngine;
  private readonly callbacks: EngineCallbacks;
  private readonly gamepad: GamepadManager;
  private readonly ownsGamepad: boolean;
  private gamepadState: GamepadFrameState | null = null;

  private readonly worldGroup = new THREE.Group();
  private readonly hangarBayGroup = new THREE.Group();
  private hangarScanRing!: THREE.Mesh;
  private hangarBeacons: THREE.Mesh[] = [];
  private readonly flashLight: THREE.PointLight;
  private readonly laserLight: THREE.PointLight;

  private playerModel: PlayerModelHandle;
  private currentShipId: ShipId = 'vanguard';
  private saveRef: SaveData;

  private mode: 'hangar' | 'playing' | 'paused' | 'debrief' = 'hangar';
  private rafId = 0;
  private lastFrameTime = 0;
  private hudEmitAccum = 0;
  private hangarTime = 0;

  // Player combat state
  private stats!: ComputedPlayerStats;
  private playerX = 0;
  private playerZ = 5.4;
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
  private hitStopTimer = 0;
  private muzzleFlashTimer = 0;

  // Active entities
  private projectiles: Projectile[] = [];
  private enemies: EnemyEntity[] = [];
  private hazards: HazardEntity[] = [];
  private decks: DeckEntity[] = [];
  private delayedExplosions: DelayedExplosion[] = [];
  private lightningArcs: LightningArc3D[] = [];
  private boss: BossEntity | null = null;
  private stars: StarEntity[] = [];
  private astronauts: AstronautEntity[] = [];
  private pickups: PickupEntity[] = [];
  private particles: Particle[] = [];
  private drones: DroneUnit[] = [];
  private droneHandles: DroneModelHandle[] = [];
  private droneKey = '';

  // Shared geometries & materials for projectiles/particles
  private readonly playerBoltGeo = new THREE.CapsuleGeometry(0.09, 0.72, 4, 6);
  private readonly playerBoltMat = new THREE.MeshBasicMaterial({ color: 0x7dd3fc });
  private readonly overdriveBoltMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
  private readonly wingBoltMat = new THREE.MeshBasicMaterial({ color: 0x34d399 });
  private readonly flakBoltMat = new THREE.MeshBasicMaterial({ color: 0xfb923c });
  private readonly rearFlakBoltMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
  private readonly railgunGeo = new THREE.CylinderGeometry(0.14, 0.14, 3.2, 8);
  private readonly railgunMat = new THREE.MeshBasicMaterial({ color: 0xe0f2fe });
  private readonly missileGeo = new THREE.ConeGeometry(0.14, 0.65, 6);
  private readonly missileMat = new THREE.MeshBasicMaterial({ color: 0xfde047 });
  private readonly enemyOrbGeo = new THREE.SphereGeometry(0.24, 8, 8);
  private readonly enemyOrbMat = new THREE.MeshBasicMaterial({ color: 0xf97316 });
  private readonly enemyHeavyOrbMat = new THREE.MeshBasicMaterial({ color: 0xf43f5e });
  private readonly particleGeo = new THREE.SphereGeometry(0.28, 7, 7);
  private readonly debrisGeo = new THREE.BoxGeometry(0.28, 0.12, 0.38);
  private readonly smokeGeo = new THREE.DodecahedronGeometry(0.36, 0);
  private readonly ringGeo = new THREE.RingGeometry(0.4, 0.72, 24);
  private readonly muzzleFlashMesh: THREE.Mesh;
  private readonly MAX_PARTICLES = 260;

  // Input state
  private keys = new Set<string>();
  private pointerActive = false;
  private pointerDown = false;
  private pointerWorldX = 0;
  private pointerWorldZ = 5.4;
  private dragStartWorldX = 0;
  private dragStartWorldZ = 5.4;
  private dragShipStartX = 0;
  private dragShipStartZ = 5.4;
  private usePointerControl = false;
  private controlMode: ControlMode = 'follow';
  private readonly raycaster = new THREE.Raycaster();
  private readonly groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private readonly rayHit = new THREE.Vector3();

  constructor(
    canvas: HTMLCanvasElement,
    save: SaveData,
    audio: SoundEngine,
    callbacks: EngineCallbacks,
    sharedGamepad?: GamepadManager
  ) {
    this.canvas = canvas;
    this.saveRef = save;
    this.audio = audio;
    this.callbacks = callbacks;
    this.controlMode = save.controlMode;
    this.ownsGamepad = !sharedGamepad;
    this.gamepad =
      sharedGamepad ??
      new GamepadManager((connected, name) => {
        this.callbacks.onGamepadChange?.(connected, name);
      });

    // Renderer setup
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.04;

    // Scene & Camera
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x030712);
    this.scene.fog = new THREE.FogExp2(0x040916, 0.011);

    // Studio IBL environment so metallic 3D enemies and ships catch bright specular highlights
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.52;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(44, window.innerWidth / window.innerHeight, 0.5, 160);
    this.camera.position.set(0, 24.5, 11.8);
    this.camera.lookAt(0, 0, -1.8);

    // Lighting rig — crisp metallic definition without washing out bright white hulls
    const hemi = new THREE.HemisphereLight(0xbae6fd, 0x1e293b, 1.15);
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xe0f2fe, 1.55);
    keyLight.position.set(10, 26, 14);
    this.scene.add(keyLight);

    const frontFill = new THREE.DirectionalLight(0xfef3c7, 0.72);
    frontFill.position.set(-10, 18, 16);
    this.scene.add(frontFill);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 1.15);
    rimLight.position.set(-14, 12, -16);
    this.scene.add(rimLight);

    this.flashLight = new THREE.PointLight(0xff7b00, 0, 22, 1.6);
    this.flashLight.position.set(0, 2, 0);
    this.scene.add(this.flashLight);

    this.laserLight = new THREE.PointLight(0x38bdf8, 0, 18, 1.5);
    this.laserLight.position.set(0, 2, 0);
    this.scene.add(this.laserLight);

    // Environment, Drydock Hangar Bay & World
    this.env = new SpaceEnvironment();
    this.scene.add(this.env.group);
    this.buildHangarBay();
    this.scene.add(this.hangarBayGroup);
    this.scene.add(this.worldGroup);

    // Post-processing with tuned UnrealBloomPass (blooms emissive plasma/shields, preserves hull detail)
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(window.innerWidth, window.innerHeight),
      0.28,
      0.32,
      1.05
    );
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());

    // Initial player ship
    this.currentShipId = save.selectedShip;
    this.playerModel = createPlayerShipModel(this.currentShipId);
    this.worldGroup.add(this.playerModel.group);

    this.muzzleFlashMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.42, 8, 8),
      new THREE.MeshBasicMaterial({
        color: 0xe0f2fe,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.muzzleFlashMesh.visible = false;
    this.worldGroup.add(this.muzzleFlashMesh);

    this.bindEvents();
    this.lastFrameTime = performance.now();
    this.loop(this.lastFrameTime);
  }

  private buildHangarBay(): void {
    const steelMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      metalness: 0.78,
      roughness: 0.34,
    });
    const darkDeckMat = new THREE.MeshStandardMaterial({
      color: 0x111827,
      metalness: 0.65,
      roughness: 0.52,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: 0x64748b,
      metalness: 0.82,
      roughness: 0.28,
    });
    const cyanGlowMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    const amberGlowMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });

    // Octagonal drydock launch platform
    const outerPad = new THREE.Mesh(new THREE.CylinderGeometry(2.85, 3.25, 0.34, 8), steelMat);
    outerPad.position.y = -0.17;
    this.hangarBayGroup.add(outerPad);

    const innerDeck = new THREE.Mesh(new THREE.CylinderGeometry(2.05, 2.05, 0.38, 8), darkDeckMat);
    innerDeck.position.y = -0.16;
    this.hangarBayGroup.add(innerDeck);

    // Illuminated cyan holographic launch ring
    const launchRing = new THREE.Mesh(new THREE.TorusGeometry(2.12, 0.045, 8, 32), cyanGlowMat);
    launchRing.rotation.x = Math.PI / 2;
    launchRing.position.y = 0.04;
    this.hangarBayGroup.add(launchRing);

    const innerRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.18, 0.025, 8, 24),
      new THREE.MeshBasicMaterial({ color: 0x0ea5e9, transparent: true, opacity: 0.75 })
    );
    innerRing.rotation.x = Math.PI / 2;
    innerRing.position.y = 0.05;
    this.hangarBayGroup.add(innerRing);

    // 8 amber perimeter hazard strips
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.05, 0.14), amberGlowMat);
      strip.position.set(Math.cos(a) * 2.65, 0.02, Math.sin(a) * 2.65);
      strip.rotation.y = -a + Math.PI / 2;
      this.hangarBayGroup.add(strip);
    }

    // 4 articulated docking clamp pylons + pulsing navigation beacons
    const pylonAngles = [Math.PI * 0.25, Math.PI * 0.75, Math.PI * 1.25, Math.PI * 1.75];
    for (let i = 0; i < pylonAngles.length; i++) {
      const a = pylonAngles[i];
      const pylon = new THREE.Group();
      pylon.position.set(Math.cos(a) * 2.7, 0, Math.sin(a) * 2.7);
      pylon.rotation.y = -a + Math.PI / 2;

      const base = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.95, 0.42), steelMat);
      base.position.set(0, 0.45, 0);
      pylon.add(base);

      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.9, 0.24), trimMat);
      arm.position.set(0, 1.15, -0.22);
      arm.rotation.x = -0.42;
      pylon.add(arm);

      const beacon = new THREE.Mesh(
        new THREE.SphereGeometry(0.085, 8, 8),
        (i % 2 === 0 ? cyanGlowMat : amberGlowMat).clone()
      );
      beacon.position.set(0, 1.56, -0.4);
      pylon.add(beacon);
      this.hangarBeacons.push(beacon);

      this.hangarBayGroup.add(pylon);
    }

    // Rear orbital gantry truss arch (frames the fighter without blocking the camera)
    const archLeft = new THREE.Mesh(new THREE.BoxGeometry(0.32, 3.2, 0.34), steelMat);
    archLeft.position.set(-2.55, 1.55, -2.55);
    this.hangarBayGroup.add(archLeft);

    const archRight = new THREE.Mesh(new THREE.BoxGeometry(0.32, 3.2, 0.34), steelMat);
    archRight.position.set(2.55, 1.55, -2.55);
    this.hangarBayGroup.add(archRight);

    const archBeam = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.28, 0.36), trimMat);
    archBeam.position.set(0, 3.1, -2.55);
    this.hangarBayGroup.add(archBeam);

    const archLightBar = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.07, 0.1), cyanGlowMat);
    archLightBar.position.set(0, 2.93, -2.42);
    this.hangarBayGroup.add(archLightBar);

    // Sweeping vertical holographic scanner ring
    this.hangarScanRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.88, 0.022, 8, 36),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.45 })
    );
    this.hangarScanRing.rotation.x = Math.PI / 2;
    this.hangarScanRing.position.y = 0.7;
    this.hangarBayGroup.add(this.hangarScanRing);

    // Cool sci-fi pad underglow illuminating the fighter's lower hull
    const padLight = new THREE.PointLight(0x38bdf8, 1.1, 9, 2.0);
    padLight.position.set(0, 0.55, 0);
    this.hangarBayGroup.add(padLight);
  }

  public setControlMode(mode: ControlMode): void {
    this.controlMode = mode;
  }

  public setHangarPreview(shipId: ShipId, stageId: number): void {
    if (shipId !== this.currentShipId) {
      this.worldGroup.remove(this.playerModel.group);
      this.currentShipId = shipId;
      this.playerModel = createPlayerShipModel(shipId);
      this.worldGroup.add(this.playerModel.group);
      this.spawnExplosion(0, 0, 0x38bdf8, 0.7, false);
    }
    const stageDef = getStageDef(stageId);
    if (this.env.getTheme() !== stageDef.theme) {
      this.env.setTheme(stageDef.theme);
    }
  }

  public syncDrones(save: SaveData, forceRebuild = false): void {
    this.saveRef = save;
    const key = droneLoadoutKey(save);
    if (!forceRebuild && key === this.droneKey && this.drones.length === this.droneHandles.length) {
      return;
    }
    this.droneKey = key;
    for (const h of this.droneHandles) {
      this.worldGroup.remove(h.group);
    }
    this.droneHandles = [];
    const ox = this.mode === 'hangar' ? 0 : this.playerX;
    const oz = this.mode === 'hangar' ? 0 : this.playerZ;
    this.drones = buildDroneSquad(save, ox, oz);
    for (const d of this.drones) {
      const handle = createDroneModel(d.id);
      handle.group.position.set(d.x, 0.2, d.z);
      this.worldGroup.add(handle.group);
      this.droneHandles.push(handle);
    }
  }

  public enterHangar(shipId: ShipId, stageId: number): void {
    this.clearCombatEntities();
    this.mode = 'hangar';
    this.hangarBayGroup.visible = true;
    this.setHangarPreview(shipId, stageId);
    this.syncDrones(this.saveRef, true);
    this.playerModel.group.visible = true;
    this.playerModel.shieldMesh.visible = false;
    this.playerModel.laserBeamGroup.visible = false;
    this.audio.stopAnnouncer();
    this.audio.setMusicMode('hangar');
  }

  public startMission(stageId: number, difficulty: DifficultyId, save: SaveData): void {
    this.saveRef = save;
    this.stageId = stageId;
    this.difficulty = difficulty;
    this.hangarBayGroup.visible = false;
    this.hitStopTimer = 0;
    this.clearCombatEntities();
    this.setHangarPreview(save.selectedShip, stageId);

    this.stats = computePlayerStats(save);
    this.hp = this.stats.maxHp;
    this.maxHp = this.stats.maxHp;
    this.playerX = 0;
    this.playerZ = 5.6;
    this.syncDrones(save, true);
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
    this.squadRemaining.clear();
    this.pendingSpawns = [];

    if (this.isEndless) {
      this.env.setTheme('shipyard');
      this.bossSpawnTime = 999999;
      this.startEndlessWave(1);
    } else {
      const script = buildStageScript(stageId);
      this.bossSpawnTime = script.bossSpawnTime;
      this.enqueueWaveEvents(script.events, 0);
    }

    this.playerModel.group.visible = true;
    this.playerModel.group.position.set(this.playerX, 0, this.playerZ);
    this.playerModel.group.rotation.set(0, 0, 0);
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
    const targetTheme = themes[Math.floor((waveNum - 1) / 3) % themes.length];
    if (this.env.getTheme() !== targetTheme) {
      this.env.setTheme(targetTheme);
    }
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
    this.screenShake = Math.max(this.screenShake, 0.85);
    this.flashLight.color.setHex(0x38bdf8);
    this.flashLight.intensity = 18;
    this.flashLight.position.set(this.playerX, 4, this.playerZ);

    // Expanding giant blast rings
    this.spawnShockwave(this.playerX, this.playerZ, 0x7dd3fc, 22);
    this.spawnShockwave(this.playerX, this.playerZ, 0xfacc15, 16);

    // Vaporize all enemy projectiles
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      if (!p.fromPlayer) {
        this.spawnSpark(p.x, p.z, 0x7dd3fc, 2);
        this.worldGroup.remove(p.mesh);
        this.projectiles.splice(i, 1);
      }
    }

    // Massive damage to all enemies & hazards
    const bombDmg = this.stats.bombDamage;
    for (const e of [...this.enemies]) {
      if (!this.enemies.includes(e)) continue;
      this.damageEnemy(e, bombDmg);
    }
    for (const h of [...this.hazards]) {
      if (!this.hazards.includes(h)) continue;
      this.damageHazard(h, bombDmg);
    }

    // Heavy damage to boss & sub-parts
    if (this.boss && !this.boss.dying) {
      for (const sp of this.boss.subParts) {
        if (sp.alive) {
          this.damageBossSubPart(this.boss, sp, bombDmg * 0.7);
        }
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
    this.spawnShockwave(this.playerX, this.playerZ, 0x38bdf8, 10.5);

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
    for (const p of this.projectiles) this.worldGroup.remove(p.mesh);
    for (const e of this.enemies) this.worldGroup.remove(e.mesh);
    for (const h of this.hazards) this.worldGroup.remove(h.handle.group);
    for (const d of this.decks) this.worldGroup.remove(d.handle.group);
    for (const a of this.lightningArcs) {
      this.worldGroup.remove(a.line);
      a.line.geometry.dispose();
      (a.line.material as THREE.Material).dispose();
    }
    for (const s of this.stars) this.worldGroup.remove(s.mesh);
    for (const a of this.astronauts) this.worldGroup.remove(a.handle.group);
    for (const pk of this.pickups) this.worldGroup.remove(pk.mesh);
    for (const pt of this.particles) {
      this.worldGroup.remove(pt.mesh);
      (pt.mesh.material as THREE.Material).dispose();
    }
    if (this.boss) {
      this.worldGroup.remove(this.boss.handle.group);
      this.boss = null;
    }
    this.projectiles = [];
    this.enemies = [];
    this.hazards = [];
    this.decks = [];
    this.delayedExplosions = [];
    this.lightningArcs = [];
    this.stars = [];
    this.astronauts = [];
    this.pickups = [];
    this.particles = [];
    this.pendingSpawns = [];
    this.flashLight.intensity = 0;
    this.laserLight.intensity = 0;
    this.muzzleFlashTimer = 0;
    this.muzzleFlashMesh.visible = false;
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
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.composer.setSize(w, h);
    this.bloomPass.setSize(w, h);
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

  private screenToGround(clientX: number, clientY: number): { x: number; z: number } | null {
    const rect = this.canvas.getBoundingClientRect();
    const ndcX = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ndcY = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), this.camera);
    if (this.raycaster.ray.intersectPlane(this.groundPlane, this.rayHit)) {
      return { x: this.rayHit.x, z: this.rayHit.z };
    }
    return null;
  }

  private readonly onPointerDown = (e: PointerEvent): void => {
    this.audio.unlock();
    if (this.mode !== 'playing') return;
    const hit = this.screenToGround(e.clientX, e.clientY);
    if (!hit) return;
    this.pointerDown = true;
    this.pointerActive = true;
    this.usePointerControl = true;
    this.pointerWorldX = hit.x;
    this.pointerWorldZ = hit.z;
    this.dragStartWorldX = hit.x;
    this.dragStartWorldZ = hit.z;
    this.dragShipStartX = this.playerX;
    this.dragShipStartZ = this.playerZ;
  };

  private readonly onPointerMove = (e: PointerEvent): void => {
    if (this.mode !== 'playing') return;
    const isTouch = e.pointerType === 'touch';
    if (!this.pointerDown && (this.controlMode === 'drag' || isTouch)) return;
    const hit = this.screenToGround(e.clientX, e.clientY);
    if (!hit) return;
    this.pointerActive = true;
    this.usePointerControl = true;
    if (this.controlMode === 'drag' || isTouch) {
      this.pointerWorldX = this.dragShipStartX + (hit.x - this.dragStartWorldX) * 1.15;
      this.pointerWorldZ = this.dragShipStartZ + (hit.z - this.dragStartWorldZ) * 1.15;
    } else {
      this.pointerWorldX = hit.x;
      this.pointerWorldZ = hit.z;
    }
  };

  private readonly onPointerUp = (): void => {
    this.pointerDown = false;
  };

  private readonly loop = (now: number): void => {
    this.rafId = requestAnimationFrame(this.loop);
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastFrameTime) / 1000));
    this.lastFrameTime = now;

    this.pollGamepad();

    if (this.mode === 'hangar') {
      this.screenShake = 0;
      this.updateHangar(dt);
    } else if (this.mode === 'playing') {
      if (this.hitStopTimer > 0) {
        this.hitStopTimer = Math.max(0, this.hitStopTimer - dt);
      } else {
        this.updateCombat(dt);
      }
    } else if (this.mode === 'debrief') {
      this.screenShake = Math.max(0, this.screenShake - dt * 2.4);
      this.env.update(dt, 4.5);
      this.updateParticles(dt);
    }

    this.composer.render();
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

  private updateHangar(dt: number): void {
    this.hangarTime += dt;
    this.env.update(dt, 2.8);

    // Position starfighter & 3D Orbital Drydock Hangar Bay prominently in the open left-center viewport
    const desktopOffset = window.innerWidth > 900 ? -1.45 : 0;
    this.hangarBayGroup.position.set(desktopOffset, -1.05, 0);
    if (this.hangarScanRing) {
      const scanT = (Math.sin(this.hangarTime * 1.65) + 1) * 0.5;
      this.hangarScanRing.position.y = 0.25 + scanT * 1.9;
      this.hangarScanRing.rotation.z = this.hangarTime * 0.6;
    }
    for (let i = 0; i < this.hangarBeacons.length; i++) {
      const s = 0.78 + Math.sin(this.hangarTime * 5.2 + i * 1.6) * 0.35;
      this.hangarBeacons[i].scale.setScalar(s);
    }

    this.playerModel.group.position.set(
      desktopOffset,
      0.18 + Math.sin(this.hangarTime * 1.8) * 0.16,
      0
    );
    this.playerModel.group.rotation.y = Math.sin(this.hangarTime * 0.42) * 0.48 + 0.32;
    this.playerModel.group.rotation.z = Math.sin(this.hangarTime * 1.1) * 0.1;
    this.playerModel.group.rotation.x = Math.cos(this.hangarTime * 0.9) * 0.04;

    // Gentle thruster pulse
    for (const t of this.playerModel.thrusters) {
      const pulse = 0.85 + Math.sin(this.hangarTime * 22 + t.position.x) * 0.18;
      t.scale.set(1, pulse, 1);
    }

    // Orbit equipped 3D wingman drones around the parked starfighter in drydock
    const droneCount = this.droneHandles.length;
    for (let i = 0; i < droneCount; i++) {
      const h = this.droneHandles[i];
      const a = this.hangarTime * 1.45 + (droneCount > 1 ? (i / droneCount) * Math.PI * 2 : 0.4);
      const dx = desktopOffset + Math.cos(a) * 2.15;
      const dz = Math.sin(a) * 1.65;
      const dy = 0.32 + Math.sin(this.hangarTime * 3.1 + i * 2) * 0.14;
      h.group.visible = true;
      h.group.position.set(dx, dy, dz);
      h.group.rotation.y = -a + Math.PI / 2;
      h.spinPart.rotation.y += dt * 2.4;
      h.fieldRing.visible = true;
    }

    // Heroic 3/4 drydock orbital camera
    const targetCamPos = new THREE.Vector3(desktopOffset + 3.6, 3.05, 6.2);
    this.camera.position.lerp(targetCamPos, Math.min(1, dt * 4));
    this.camera.lookAt(desktopOffset + 0.35, 0.08, -0.25);
    this.updateParticles(dt);
  }

  private updateCombat(dt: number): void {
    this.missionTime += dt;
    this.env.update(dt, this.boss ? 6.5 : 10.5);

    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) {
        this.comboCount = 0;
      }
    }

    for (let i = this.lightningArcs.length - 1; i >= 0; i--) {
      const arc = this.lightningArcs[i];
      arc.life -= dt;
      const mat = arc.line.material as THREE.LineBasicMaterial;
      mat.opacity = Math.max(0, arc.life / arc.maxLife);
      if (arc.life <= 0) {
        this.worldGroup.remove(arc.line);
        arc.line.geometry.dispose();
        mat.dispose();
        this.lightningArcs.splice(i, 1);
      }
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

    // Dynamic lights decay
    if (this.flashLight.intensity > 0.05) {
      this.flashLight.intensity = Math.max(0, this.flashLight.intensity - dt * 28);
    }
    if (this.laserTimer > 0) {
      this.laserLight.intensity = 6 + Math.sin(this.missionTime * 40) * 1.5;
      this.laserLight.position.set(this.playerX, 1.5, this.playerZ - 6);
    } else {
      this.laserLight.intensity = 0;
    }

    // Angled top-down Sky Force Reloaded camera with subtle follow & screen shake
    this.screenShake = Math.max(0, this.screenShake - dt * 2.4);
    const shakeX = (Math.random() - 0.5) * this.screenShake * 0.9;
    const shakeZ = (Math.random() - 0.5) * this.screenShake * 0.9;

    const targetCamX = this.playerX * 0.16 + shakeX;
    const targetCamY = 23.8;
    const targetCamZ = 11.4 + shakeZ;
    this.camera.position.lerp(new THREE.Vector3(targetCamX, targetCamY, targetCamZ), Math.min(1, dt * 7));
    this.camera.lookAt(this.playerX * 0.08, 0, -1.6);

    // Emit HUD at ~20Hz to keep DOM super light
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
        this.spawnSpark(this.playerX, this.playerZ + 0.5, 0x67e8f9, 2);
      }
    } else {
      // Keyboard input
      let kx = 0;
      let kz = 0;
      if (this.keys.has('a') || this.keys.has('arrowleft')) kx -= 1;
      if (this.keys.has('d') || this.keys.has('arrowright')) kx += 1;
      if (this.keys.has('w') || this.keys.has('arrowup')) kz -= 1;
      if (this.keys.has('s') || this.keys.has('arrowdown')) kz += 1;

      // Gamepad analog / D-Pad input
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

    // Update ship 3D transform with realistic banking & pitch!
    this.playerModel.group.position.set(this.playerX, 0, this.playerZ);
    const targetBank = Math.max(-0.55, Math.min(0.55, -this.playerVx * 0.038));
    const targetPitch = Math.max(-0.2, Math.min(0.2, -this.playerVz * 0.014));
    this.playerModel.group.rotation.z += (targetBank - this.playerModel.group.rotation.z) * Math.min(1, dt * 12);
    this.playerModel.group.rotation.x += (targetPitch - this.playerModel.group.rotation.x) * Math.min(1, dt * 12);
    this.playerModel.group.rotation.y = 0;

    // Blink during invulnerability (stay solid during Shield or Afterburner Dash)
    if (this.invulnTimer > 0 && this.shieldTimer <= 0 && this.dashTimer <= 0) {
      this.playerModel.group.visible = Math.floor(this.invulnTimer * 18) % 2 === 0;
    } else {
      this.playerModel.group.visible = true;
    }

    // Thruster exhaust flicker (surges during Afterburner Dash!)
    const thrustBoost = this.dashTimer > 0 ? 2.4 : this.playerVz < -1 ? 1.3 : 1.0;
    for (const t of this.playerModel.thrusters) {
      t.scale.set(this.dashTimer > 0 ? 1.35 : 1, (0.88 + Math.random() * 0.34) * thrustBoost, this.dashTimer > 0 ? 1.35 : 1);
    }

    if (this.muzzleFlashTimer > 0) {
      this.muzzleFlashTimer = Math.max(0, this.muzzleFlashTimer - dt);
      const mr = this.muzzleFlashTimer / 0.055;
      this.muzzleFlashMesh.visible = true;
      this.muzzleFlashMesh.position.set(this.playerX, 0.14, this.playerZ - 1.32);
      const s = 0.7 + mr * 0.9;
      this.muzzleFlashMesh.scale.set(s * 1.4, s * 0.55, s * 1.15);
      (this.muzzleFlashMesh.material as THREE.MeshBasicMaterial).opacity = mr * 0.85;
      (this.muzzleFlashMesh.material as THREE.MeshBasicMaterial).color.setHex(
        this.overdriveTimer > 0 ? 0xfef08a : 0xe0f2fe
      );
    } else {
      this.muzzleFlashMesh.visible = false;
    }

    // Shield dome animation
    this.playerModel.shieldMesh.visible = this.shieldTimer > 0;
    if (this.shieldTimer > 0) {
      this.playerModel.shieldMesh.rotation.y += dt * 2.2;
      this.playerModel.shieldMesh.rotation.x += dt * 1.1;
      const fadeScale = this.shieldTimer < 0.7 ? 0.85 + Math.sin(this.shieldTimer * 28) * 0.12 : 1;
      this.playerModel.shieldMesh.scale.setScalar(fadeScale);
    }

    // Orbital laser beam
    this.playerModel.laserBeamGroup.visible = this.laserTimer > 0;
    if (this.laserTimer > 0) {
      const pulse = 0.88 + Math.sin(this.missionTime * 48) * 0.16;
      this.playerModel.laserBeamGroup.scale.set(pulse, pulse, 1);
      this.applyLaserDamage(dt);
    }
  }

  private updateDrones(dt: number): void {
    if (this.drones.length === 0) return;
    updateDroneFormation(this.drones, this.playerX, this.playerZ, this.missionTime, dt);
    const flakRange = DRONE_TUNING.flak.range;

    for (let i = 0; i < this.drones.length; i++) {
      const d = this.drones[i];
      const h = this.droneHandles[i];
      if (h) {
        h.group.visible = this.hp > 0;
        h.group.position.set(d.x, 0.18 + Math.sin(this.missionTime * 5 + i * 2) * 0.1, d.z);
        h.spinPart.rotation.y += dt * (d.id === 'salvage' ? 3.2 : 2.2);
        const ready = d.cooldown <= 0;
        h.fieldRing.visible = d.id !== 'aegis' || ready || d.flash > 0.05;
        const ringScale = 1 + d.flash * 0.45 + Math.sin(this.missionTime * 7 + i) * 0.06;
        h.fieldRing.scale.setScalar(ringScale);
        h.coreMat.emissiveIntensity = 1.6 + d.flash * 2.2 + (ready ? 0.3 : -0.9);
      }

      if (this.missionEnding || d.id !== 'flak') continue;
      if (!tickFlakDrone(d, dt)) continue;
      const target = this.findNearestEnemyTarget(d.x, d.z);
      if (!target) continue;
      const dx = target.x - d.x;
      const dz = target.z - d.z;
      const dist = Math.hypot(dx, dz);
      if (dist > flakRange + 3.5) continue;

      const baseAngle = Math.atan2(dx, dz);
      if (h) {
        h.group.rotation.y = baseAngle - Math.PI;
      }
      const dmg = getFlakDamage(d);
      const spd = 28;
      for (const spread of [-0.075, 0.075]) {
        const a = baseAngle + spread;
        this.spawnProjectile({
          x: d.x + Math.sin(a) * 0.35,
          z: d.z + Math.cos(a) * 0.35,
          vx: Math.sin(a) * spd,
          vz: Math.cos(a) * spd,
          damage: dmg,
          radius: 0.22,
          fromPlayer: true,
          homing: false,
          mesh: this.makeBoltMesh(this.flakBoltMat, 0.78, Math.atan2(Math.sin(a), -Math.cos(a))),
        });
      }
      this.spawnSpark(d.x, d.z - 0.3, 0xfb923c, 2);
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
        if (emitSparks) this.spawnSpark(e.x, e.z + 0.4, 0x7dd3fc, 2);
      }
    }

    for (const h of [...this.hazards]) {
      if (!this.hazards.includes(h)) continue;
      const hw = h.kind === 'laserGate' ? h.width * 0.5 : h.radius;
      if (h.z < this.playerZ - 0.2 && Math.abs(h.x - this.playerX) < beamHalfWidth + hw) {
        this.damageHazard(h, dps * dt);
        if (emitSparks) this.spawnSpark(this.playerX, h.z + 0.3, 0x7dd3fc, 2);
      }
    }

    if (this.boss && !this.boss.dying) {
      for (const sp of this.boss.subParts) {
        if (!sp.alive) continue;
        const wx = this.boss.x + sp.localOffset.x;
        const wz = this.boss.z + sp.localOffset.z;
        if (wz < this.playerZ && Math.abs(wx - this.playerX) < beamHalfWidth + 1.1) {
          this.damageBossSubPart(this.boss, sp, dps * dt);
          if (emitSparks) this.spawnSpark(wx, wz + 0.8, 0x7dd3fc, 2);
        }
      }
      if (this.boss.z < this.playerZ && Math.abs(this.boss.x - this.playerX) < beamHalfWidth + 2.2) {
        this.damageBossCore(this.boss, dps * dt);
        if (emitSparks) this.spawnSpark(this.playerX, this.boss.z + 1.4, 0x7dd3fc, 3);
      }
    }
  }

  private updateWeapons(dt: number): void {
    if (this.missionEnding) return;
    const rateBoost = this.overdriveTimer > 0 ? 1.45 : 1.0;

    // Main Cannons
    this.mainFireTimer -= dt * rateBoost;
    if (this.mainFireTimer <= 0) {
      this.mainFireTimer = this.stats.mainFireInterval;
      this.fireMainCannon();
    }

    // Wing Cannons
    if (this.stats.wingLevel > 0) {
      this.wingFireTimer -= dt * rateBoost;
      if (this.wingFireTimer <= 0) {
        this.wingFireTimer = Math.max(0.16, 0.34 - this.stats.wingLevel * 0.032);
        this.fireWingCannons();
      }
    }

    // Homing Missiles
    if (this.stats.missileLevel > 0) {
      this.missileTimer -= dt;
      if (this.missileTimer <= 0) {
        this.missileTimer = this.stats.missileInterval;
        this.fireMissiles();
      }
    }

    // Tesla Arc Coil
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

    // Rear Plasma Flak
    if (this.stats.rearFlakLevel > 0) {
      this.rearFlakTimer -= dt * rateBoost;
      if (this.rearFlakTimer <= 0) {
        this.rearFlakTimer = this.stats.rearFlakInterval;
        this.fireRearFlak();
      }
    }

    // Railgun Piercer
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
    const mat = this.overdriveTimer > 0 || isCrit ? this.overdriveBoltMat : this.playerBoltMat;
    const barrels = this.stats.mainBarrels;
    const offsets =
      barrels === 4
        ? [-0.54, -0.18, 0.18, 0.54]
        : barrels === 3
          ? [-0.42, 0, 0.42]
          : [-0.28, 0.28];

    for (const ox of offsets) {
      this.spawnProjectile({
        x: this.playerX + ox,
        z: this.playerZ - 1.15,
        vx: ox * 0.35,
        vz: -34,
        damage: dmg,
        radius: 0.24,
        fromPlayer: true,
        homing: false,
        mesh: this.makeBoltMesh(mat, 1.0),
      });
    }
    this.muzzleFlashTimer = 0.055;
    this.audio.playPlayerShot(this.overdriveTimer > 0);
  }

  private fireWingCannons(): void {
    const dmg = this.stats.wingDamage;
    for (const side of [-1, 1]) {
      this.spawnProjectile({
        x: this.playerX + side * 1.1,
        z: this.playerZ - 0.3,
        vx: side * 6.5,
        vz: -29,
        damage: dmg,
        radius: 0.22,
        fromPlayer: true,
        homing: false,
        mesh: this.makeBoltMesh(this.wingBoltMat, 0.85, side * -0.22),
      });
    }
  }

  private fireMissiles(): void {
    const count = this.stats.missileCount;
    const sides = count === 2 ? [-1, 1] : [Math.random() < 0.5 ? -1 : 1];
    for (const side of sides) {
      const mesh = new THREE.Mesh(this.missileGeo, this.missileMat);
      mesh.rotation.x = -Math.PI / 2;
      this.spawnProjectile({
        x: this.playerX + side * 1.25,
        z: this.playerZ - 0.1,
        vx: side * 4.5,
        vz: -16,
        damage: this.stats.missileDamage,
        radius: 0.38,
        fromPlayer: true,
        homing: true,
        mesh,
      });
    }
    this.audio.playMissile();
  }

  private spawnLightning3D(x1: number, z1: number, x2: number, z2: number): void {
    const pts: THREE.Vector3[] = [];
    const segs = 6;
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz) || 1;
    const nx = -dz / len;
    const nz = dx / len;
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const jitter = i === 0 || i === segs ? 0 : (Math.random() - 0.5) * 0.72;
      pts.push(new THREE.Vector3(x1 + dx * t + nx * jitter, 0.32, z1 + dz * t + nz * jitter));
    }
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const mat = new THREE.LineBasicMaterial({ color: 0x67e8f9, transparent: true, opacity: 1 });
    const line = new THREE.Line(geo, mat);
    this.worldGroup.add(line);
    this.lightningArcs.push({ line, life: 0.22, maxLife: 0.22 });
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
      this.spawnLightning3D(curX, curZ, best.x, best.z);
      this.spawnSpark(best.x, best.z, 0x67e8f9, 4);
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
      this.spawnProjectile({
        x: this.playerX + Math.sin(ang) * 0.6,
        z: this.playerZ + 0.7,
        vx: Math.sin(ang) * spd,
        vz: Math.cos(ang) * spd,
        damage: dmg,
        radius: 0.28,
        fromPlayer: true,
        homing: false,
        mesh: this.makeBoltMesh(this.rearFlakBoltMat, 0.82, ang),
      });
    }
  }

  private fireRailgun(): void {
    const isCrit = this.stats.critChance > 0 && Math.random() < this.stats.critChance;
    const dmg = this.stats.railgunDamage * (isCrit ? 1.8 : 1.0);
    const mesh = new THREE.Mesh(this.railgunGeo, this.railgunMat);
    mesh.rotation.x = Math.PI / 2;
    this.spawnProjectile({
      x: this.playerX,
      z: this.playerZ - 1.5,
      vx: 0,
      vz: -46,
      damage: dmg,
      radius: 0.52,
      fromPlayer: true,
      homing: false,
      mesh,
      piercing: true,
      hitIds: new Set<number>(),
    });
    this.spawnSpark(this.playerX, this.playerZ - 1.5, 0x67e8f9, 5);
    this.audio.playRailgun();
  }

  private makeBoltMesh(mat: THREE.Material, scale = 1, rotY = 0): THREE.Mesh {
    const m = new THREE.Mesh(this.playerBoltGeo, mat);
    m.rotation.x = Math.PI / 2;
    m.rotation.y = rotY;
    m.scale.setScalar(scale);
    return m;
  }

  private spawnProjectile(opts: {
    x: number;
    z: number;
    vx: number;
    vz: number;
    damage: number;
    radius: number;
    fromPlayer: boolean;
    homing: boolean;
    mesh: THREE.Mesh;
    piercing?: boolean;
    hitIds?: Set<number>;
  }): void {
    opts.mesh.position.set(opts.x, 0.08, opts.z);
    this.worldGroup.add(opts.mesh);
    this.projectiles.push({ ...opts, life: opts.piercing ? 1.6 : 4.5 });
  }

  private spawnEnemyBullet(x: number, z: number, vx: number, vz: number, heavy = false): void {
    const diff = getDifficultyDef(this.difficulty);
    const mesh = new THREE.Mesh(this.enemyOrbGeo, heavy ? this.enemyHeavyOrbMat : this.enemyOrbMat);
    if (heavy) mesh.scale.setScalar(1.3);
    this.spawnProjectile({
      x,
      z,
      vx: vx * diff.enemyBulletSpeedMult,
      vz: vz * diff.enemyBulletSpeedMult,
      damage: heavy ? 22 : 14,
      radius: heavy ? 0.34 : 0.25,
      fromPlayer: false,
      homing: false,
      mesh,
    });
  }

  private processSpawnQueue(): void {
    // Show boss warning 2.4s ahead of boss arrival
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
        this.spawnAstronaut(ev.astronautX ?? 0);
      } else if (ev.type === 'hazard' && ev.hazardKind) {
        this.spawnHazard(ev.hazardKind, ev.hazardX ?? 0, ev.hazardWidth);
      } else if (ev.type === 'deck' && ev.deckVariant) {
        this.spawnDeckSetPiece(ev.deckVariant, ev.deckX ?? 0);
      } else if (ev.type === 'boss') {
        this.spawnBoss();
      } else if (ev.enemyKind) {
        const startX = (ev.startX ?? 0) + next.offsetX;
        this.spawnEnemy(
          ev.enemyKind,
          startX,
          ev.pattern ?? 'straight',
          ev.speed ?? 5,
          ev.hpMult ?? 1,
          next.squadId
        );
      }
    }
  }

  private spawnHazard(kind: HazardKind, x: number, width?: number): HazardEntity {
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
    const w = kind === 'laserGate' ? (width ?? 4.8) : radiusMap[kind] * 2;
    const handle = createHazardModel(kind, w);
    const clampedX = Math.max(-6.2, Math.min(6.2, x));
    handle.group.position.set(clampedX, 0, -15.5);
    this.worldGroup.add(handle.group);

    const maxHp = Math.round(baseHp[kind] * (kind === 'fuelSilo' || kind === 'supplyCrate' ? 1 : diff.enemyHpMult));
    const entity: HazardEntity = {
      id: this.nextHazardId++,
      kind,
      handle,
      x: clampedX,
      z: -15.5,
      hp: maxHp,
      maxHp,
      radius: radiusMap[kind],
      width: w,
      age: 0,
      speed: speedMap[kind],
      active: false,
      telegraph: false,
      cycleTimer: 1.2,
      hitCooldown: 0,
      hitFlash: 0,
    };
    this.hazards.push(entity);
    return entity;
  }

  private spawnDeckSetPiece(variant: DeckVariant, deckX: number): void {
    const width = variant === 'carrier' ? 5.6 : variant === 'barge' ? 5.8 : 6.2;
    const length = variant === 'carrier' ? 11.8 : variant === 'barge' ? 12.2 : 12.8;
    const clampedX = Math.max(-3.6, Math.min(3.6, deckX));
    const startZ = -21.5;
    const handle = createDeckModel(variant, width, length);
    handle.group.position.set(clampedX, -1.25, startZ);
    this.worldGroup.add(handle.group);

    const deck: DeckEntity = {
      id: this.nextDeckId++,
      variant,
      handle,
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
        t.mesh.position.set(t.x, -0.35, t.z);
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
      s.handle.group.position.set(s.x, -0.35, s.z);
    }

    for (const [ox, oz] of layout.crates) {
      const c = this.spawnHazard('supplyCrate', clampedX + ox);
      c.deckId = deck.id;
      c.deckOx = ox;
      c.deckOz = oz;
      c.x = clampedX + ox;
      c.z = startZ + oz;
      c.handle.group.position.set(c.x, -0.35, c.z);
    }

    this.audio.announce('dreadnought');
    this.emitWorldCallout('WARSHIP DETECTED BELOW!', clampedX, -7.5, 'red');
  }

  private addDeckCrater(deck: DeckEntity, ox: number, oz: number): void {
    deck.craters.push({ ox, oz });
    const crater = createDeckCraterMesh();
    crater.position.set(ox, 0.35, oz);
    deck.handle.group.add(crater);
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
          color: k % 2 === 0 ? 0xf97316 : 0xfef08a,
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
      this.gamepad.rumble(360, 0.95, 0.7);
      this.emitWorldCallout('WARSHIP DESTROYED! +20★', deck.x, Math.max(-7, Math.min(4, deck.z)), 'gold');
    }
  }

  private updateDecks(dt: number): void {
    for (let i = this.decks.length - 1; i >= 0; i--) {
      const d = this.decks[i];
      d.age += dt;
      d.z += d.speed * dt;
      const yPos = d.destroyed ? -1.25 - (1 - d.destroyFade) * 0.9 : -1.25;
      d.handle.group.position.set(d.x, yPos, d.z);

      for (const fl of d.handle.thrusters) {
        if (d.destroyed) {
          fl.visible = false;
        } else {
          fl.scale.set(1, 0.85 + Math.random() * 0.35, 1);
        }
      }

      if (d.craters.length > 0 || d.destroyed) {
        d.smokeTimer -= dt;
        if (d.smokeTimer <= 0) {
          d.smokeTimer = d.destroyed ? 0.09 : 0.16;
          if (d.craters.length > 0) {
            const c = d.craters[Math.floor(Math.random() * d.craters.length)];
            this.spawnSmokePuff(d.x + c.ox, d.z + c.oz, d.destroyed ? 0.9 : 0.65, true);
            if (Math.random() < 0.55) {
              this.spawnSpark(d.x + c.ox, d.z + c.oz, 0xf97316, 2);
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
        const prevFade = d.destroyFade;
        d.destroyFade = Math.max(0.55, d.destroyFade - dt * 0.25);
        if (prevFade > 0.55) {
          for (const mat of d.handle.hullMats) {
            mat.color.multiplyScalar(Math.max(0.92, 1 - dt * 0.45));
          }
        }
      }

      if (d.z - d.length * 0.5 > 14.5) {
        this.worldGroup.remove(d.handle.group);
        this.decks.splice(i, 1);
      }
    }
  }

  private triggerChainBlast(x: number, z: number, radius: number, dmg: number, chainDepth: number): void {
    const enemiesSnap = [...this.enemies];
    const hazardsSnap = [...this.hazards];

    const scale = 1.85 + Math.min(0.6, chainDepth * 0.15);
    this.spawnExplosion(x, z, 0xf97316, scale, true);
    this.flashLight.color.setHex(0xf97316);
    this.flashLight.intensity = Math.max(this.flashLight.intensity, 14);
    this.flashLight.position.set(x, 2.8, z);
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
        this.spawnSpark(pr.x, pr.z, 0xfef08a, 2);
        this.worldGroup.remove(pr.mesh);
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
        const wx = this.boss.x + sp.localOffset.x;
        const wz = this.boss.z + sp.localOffset.z;
        if (Math.hypot(wx - x, wz - z) <= radius + 1.2) {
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
            color: 0xf97316,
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
        this.worldGroup.remove(h.handle.group);
        if (h.deckId !== undefined) {
          const deck = this.decks.find((d) => d.id === h.deckId);
          if (deck) this.addDeckCrater(deck, h.deckOx ?? 0, h.deckOz ?? 0);
        }
        this.score += Math.round(240 * getDifficultyDef(this.difficulty).scoreMult * this.getComboMult());
        this.spawnStarBurst(bx, bz, 4);
        this.triggerChainBlast(bx, bz, de.blastRadius ?? 4.6, de.blastDmg ?? 135, de.chainDepth ?? 1);
      } else {
        this.spawnExplosion(de.x, de.z, de.color, de.scale, true);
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
          h.handle.group.position.set(h.x, deck.destroyed ? -0.9 : -0.35, h.z);
        } else {
          h.z += 2.15 * dt;
          h.handle.group.position.set(h.x, -0.35, h.z);
        }
      } else {
        h.z += h.speed * dt;
        h.handle.group.position.set(h.x, 0, h.z);
      }
      if (h.handle.spinPart) {
        const spinRate =
          h.kind === 'voidPortal' ? 2.8 : h.kind === 'fuelSilo' ? 0.45 : h.kind === 'supplyCrate' ? 1.1 : 1.3;
        h.handle.spinPart.rotation.y += dt * spinRate;
        if (h.kind === 'asteroidWall') h.handle.spinPart.rotation.x += dt * 0.9;
      }
      if (h.hitFlash > 0) {
        h.hitFlash = Math.max(0, h.hitFlash - dt);
        h.handle.group.scale.setScalar(1 + h.hitFlash * 0.4);
      } else if (h.detonated) {
        h.handle.group.scale.setScalar(1.12 + Math.sin(h.age * 55) * 0.14);
      } else {
        h.handle.group.scale.setScalar(1);
      }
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
        if (h.handle.telegraphMesh) {
          h.handle.telegraphMesh.visible = h.telegraph;
          h.handle.telegraphMesh.scale.setScalar(0.9 + Math.sin(h.age * 20) * 0.15);
        }
        if (h.handle.beamMesh) {
          h.handle.beamMesh.visible = h.active;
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
        this.worldGroup.remove(h.handle.group);
      }
    }
  }

  private damageHazard(h: HazardEntity, dmg: number): void {
    if (!h || h.detonated || !this.hazards.includes(h)) return;
    if (h.deckId !== undefined && h.z < -12.6) return;
    h.hp -= dmg;
    h.hitFlash = 0.12;
    this.audio.playEnemyHit();
    if (h.hp <= 0) {
      const idx = this.hazards.indexOf(h);
      if (idx !== -1) this.hazards.splice(idx, 1);
      this.worldGroup.remove(h.handle.group);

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
        this.spawnExplosion(h.x, h.z, 0xfacc15, 1.15, true);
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
      this.spawnExplosion(h.x, h.z, h.kind === 'cryoShard' ? 0x38bdf8 : h.kind === 'voidPortal' ? 0xc084fc : 0xf97316, 1.35, true);
      this.audio.playExplosion('medium');
      this.spawnStarBurst(h.x, h.z, starsMap[h.kind]);

      if (h.kind === 'cryoShard') {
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
    const model = createEnemyModel(kind);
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
    const isCargo = kind === 'cargo';
    const cargoDir = startX < 0 ? 1 : -1;
    const spawnX = isCargo ? (cargoDir > 0 ? -9.5 : 9.5) : startX;
    const spawnZ = isCargo ? -5.8 : -15.5;
    model.group.position.set(spawnX, 0, spawnZ);
    if (isCargo) {
      model.group.rotation.y = cargoDir > 0 ? Math.PI / 2 : -Math.PI / 2;
    }

    // Floating 3D HP bar for heavy enemies
    let hpBarGroup: THREE.Group | undefined;
    let hpBarFill: THREE.Mesh | undefined;
    if (
      kind === 'frigate' ||
      kind === 'turret' ||
      kind === 'shielded' ||
      kind === 'carrier' ||
      kind === 'beamCruiser' ||
      kind === 'cargo' ||
      kind === 'miniboss'
    ) {
      hpBarGroup = new THREE.Group();
      const bg = new THREE.Mesh(
        new THREE.PlaneGeometry(1.8, 0.16),
        new THREE.MeshBasicMaterial({ color: 0x0f172a, side: THREE.DoubleSide })
      );
      hpBarFill = new THREE.Mesh(
        new THREE.PlaneGeometry(1.74, 0.11),
        new THREE.MeshBasicMaterial({
          color: kind === 'shielded' ? 0x38bdf8 : kind === 'cargo' ? 0xfacc15 : kind === 'beamCruiser' ? 0xe879f9 : 0xf97316,
          side: THREE.DoubleSide,
        })
      );
      hpBarFill.position.z = 0.01;
      hpBarGroup.add(bg, hpBarFill);
      hpBarGroup.rotation.x = -Math.PI / 3;
      hpBarGroup.position.set(0, 1.35, -0.9);
      hpBarGroup.visible = false;
      model.group.add(hpBarGroup);
    }

    this.worldGroup.add(model.group);
    this.enemiesSpawned++;
    this.enemies.push({
      id: this.nextEnemyId++,
      kind,
      mesh: model.group,
      turretHead: model.turretHead,
      spinPart: model.spinPart,
      beamMesh: model.beamMesh,
      telegraphMesh: model.telegraphMesh,
      hpBarGroup,
      hpBarFill,
      x: spawnX,
      z: spawnZ,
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
      hoverTargetZ: kind === 'miniboss' ? -6.2 : kind === 'sniper' || kind === 'beamCruiser' ? -7.0 - Math.random() * 1.2 : -5.2 - Math.random() * 2.2,
      divePhase: kind === 'kamikaze' ? 'approach' : undefined,
      diveTimer: 0,
      beamState: kind === 'beamCruiser' ? 'idle' : undefined,
      beamCycleTimer: kind === 'beamCruiser' ? 2.1 : undefined,
      beamHitCooldown: 0,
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

  private spawnAstronaut(x: number): void {
    const handle = createAstronautModel();
    handle.group.position.set(x, -0.1, -15.2);
    this.worldGroup.add(handle.group);
    this.astronauts.push({
      handle,
      x,
      z: -15.2,
      progress: 0,
      rescued: false,
      age: 0,
    });
  }

  private spawnBoss(): void {
    const bossStageId = this.isEndless ? this.endlessBossStageId : this.stageId;
    const stageDef = getStageDef(bossStageId);
    const diff = getDifficultyDef(this.difficulty);
    const handle = createBossModel(bossStageId);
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
    const subRatio = bossStageId === 6 ? 0.16 : 0.24;

    handle.group.position.set(0, 0.1, -19.5);
    this.worldGroup.add(handle.group);

    const subParts: BossSubPartRuntime[] = handle.subParts.map((sp) => ({
      id: sp.id,
      mesh: sp.mesh,
      localOffset: sp.localOffset.clone(),
      hp: Math.round(maxHp * subRatio),
      maxHp: Math.round(maxHp * subRatio),
      alive: true,
      fireTimer: 1.4,
    }));

    this.enemiesSpawned++;
    this.boss = {
      stageId: bossStageId,
      name: stageDef.bossName,
      subtitle: this.isEndless ? `WAVE ${this.endlessWave} BOSS RUSH` : stageDef.bossSubtitle,
      handle,
      x: 0,
      z: -19.5,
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

      if (p.homing) {
        const target = this.findNearestEnemyTarget(p.x, p.z);
        if (target) {
          const dx = target.x - p.x;
          const dz = target.z - p.z;
          const dist = Math.hypot(dx, dz) || 1;
          const desiredVx = (dx / dist) * 23;
          const desiredVz = (dz / dist) * 23;
          p.vx += (desiredVx - p.vx) * Math.min(1, dt * 7.5);
          p.vz += (desiredVz - p.vz) * Math.min(1, dt * 7.5);
          p.mesh.rotation.z = -Math.atan2(p.vx, -p.vz);
        }
        // Curling white missile smoke ribbon + bright spark
        if (Math.random() < 0.72) {
          this.spawnSmokePuff(p.x, p.z + 0.3, 0.42, false);
        }
        if (Math.random() < 0.45) {
          this.spawnSpark(p.x, p.z + 0.25, 0xfde047, 1);
        }
      }

      p.x += p.vx * dt;
      p.z += p.vz * dt;
      p.mesh.position.set(p.x, 0.08, p.z);

      let remove = p.life <= 0 || Math.abs(p.x) > 13.5 || p.z < -19 || p.z > 14.5;

      if (!remove && p.fromPlayer) {
        // Check enemies
        for (const e of [...this.enemies]) {
          if (!this.enemies.includes(e)) continue;
          if (p.piercing && p.hitIds?.has(e.id)) continue;
          const hitDist = p.radius + e.radius;
          if (Math.hypot(p.x - e.x, p.z - e.z) <= hitDist) {
            this.damageEnemy(e, p.damage);
            if (p.homing) {
              this.spawnExplosion(p.x, p.z, 0xf97316, 0.72, false);
              const splashTargets = this.enemies.filter(
                (other) => other !== e && Math.hypot(other.x - p.x, other.z - p.z) <= 1.85 + other.radius
              );
              for (const other of splashTargets) {
                if (this.enemies.includes(other)) {
                  this.damageEnemy(other, p.damage * 0.45);
                }
              }
            } else {
              this.spawnSpark(p.x, p.z, p.piercing ? 0x67e8f9 : 0x7dd3fc, p.piercing ? 5 : 2);
            }
            if (p.piercing) {
              p.hitIds?.add(e.id);
            } else {
              remove = true;
              break;
            }
          }
        }
        // Check hazards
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
                this.spawnExplosion(p.x, p.z, 0xf97316, 0.72, false);
                const splashTargets = this.enemies.filter(
                  (other) => Math.hypot(other.x - p.x, other.z - p.z) <= 1.85 + other.radius
                );
                for (const other of splashTargets) {
                  if (this.enemies.includes(other)) {
                    this.damageEnemy(other, p.damage * 0.45);
                  }
                }
              } else {
                this.spawnSpark(p.x, p.z, 0xfacc15, 3);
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
        // Check boss
        if (!remove && this.boss && !this.boss.dying) {
          for (const sp of this.boss.subParts) {
            if (!sp.alive) continue;
            const wx = this.boss.x + sp.localOffset.x;
            const wz = this.boss.z + sp.localOffset.z;
            if (Math.hypot(p.x - wx, p.z - wz) <= p.radius + 1.15) {
              this.damageBossSubPart(this.boss, sp, p.damage);
              this.spawnSpark(p.x, p.z, 0xfbbf24, 2);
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
            this.spawnSpark(p.x, p.z, 0xf97316, 2);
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
          this.spawnSpark(p.x, p.z, 0x38bdf8, 5);
          this.spawnShockwave(blocker.x, blocker.z, 0x38bdf8, 5.5);
          this.audio.playPlayerHit(true);
          remove = true;
        } else {
          const playerHitR = this.shieldTimer > 0 ? 1.55 : 0.62;
          const dist = Math.hypot(p.x - this.playerX, p.z - this.playerZ);
          if (dist <= p.radius + playerHitR) {
            this.damagePlayer(p.damage);
            this.spawnSpark(p.x, p.z, 0xf97316, 4);
            remove = true;
          } else if (!p.grazed && this.invulnTimer <= 0 && dist <= p.radius + playerHitR + 1.45) {
            p.grazed = true;
            this.onBulletGraze(p.x, p.z);
          }
        }
      }

      if (remove) {
        this.worldGroup.remove(p.mesh);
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
    this.spawnSpark(mx, mz, 0xbae6fd, 4);
    this.audio.playGraze();

    if (this.grazeMeter >= GRAZE_OVERDRIVE_THRESHOLD) {
      this.grazeMeter = 0;
      const dur = 4.5 * this.stats.overdriveDurationMult;
      this.overdriveTimer = Math.max(this.overdriveTimer + 2.0, dur);
      this.spawnShockwave(this.playerX, this.playerZ, 0x38bdf8, 9.5);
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
        const wx = this.boss.x + sp.localOffset.x;
        const wz = this.boss.z + sp.localOffset.z;
        const d = Math.hypot(wx - x, wz - z);
        if (d < bestDist) {
          bestDist = d;
          best = { x: wx, z: wz };
        }
      }
      const bd = Math.hypot(this.boss.x - x, this.boss.z - z);
      if (bd < bestDist) {
        best = { x: this.boss.x, z: this.boss.z };
      }
    }
    return best;
  }

  private updateEnemies(dt: number): void {
    const diff = getDifficultyDef(this.difficulty);

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      e.age += dt;

      if (e.kind === 'cargo') {
        const dir = e.cargoDir ?? 1;
        e.x += dir * e.speed * dt;
        e.z = -5.8 + Math.sin(e.age * 2.2) * 0.65;
        e.mesh.position.set(e.x, 0, e.z);
        if (e.hitFlash > 0) {
          e.hitFlash = Math.max(0, e.hitFlash - dt);
          e.mesh.scale.setScalar(1 + e.hitFlash * 0.5);
        } else {
          e.mesh.scale.setScalar(1);
        }
        if ((dir > 0 && e.x > 10.6) || (dir < 0 && e.x < -10.6)) {
          this.worldGroup.remove(e.mesh);
          this.enemies.splice(i, 1);
        }
        continue;
      }

      // Movement choreography
      const prevX = e.x;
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
            e.diveTargetX = this.playerX;
            e.diveTargetZ = this.playerZ;
            if (e.telegraphMesh) e.telegraphMesh.visible = true;
          }
        } else if (e.divePhase === 'telegraph') {
          e.diveTimer = (e.diveTimer ?? 0) - dt;
          e.z += dt * 1.1;
          const aim = Math.atan2((e.diveTargetX ?? this.playerX) - e.x, (e.diveTargetZ ?? this.playerZ) - e.z);
          e.mesh.rotation.y = aim;
          if ((e.diveTimer ?? 0) <= 0) {
            e.divePhase = 'diving';
            if (e.telegraphMesh) e.telegraphMesh.visible = false;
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
        if (e.z < e.hoverTargetZ) {
          e.z += e.speed * 1.4 * dt;
        } else if (e.kind !== 'miniboss' && e.age > 11.5) {
          e.z += e.speed * 1.15 * dt;
        } else if (e.kind === 'beamCruiser' && e.beamState === 'firing') {
          // Hold lane during vertical beam corridor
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
        const cloak = 0.28 + 0.72 * (0.5 + 0.5 * Math.sin(e.age * 2.5));
        e.mesh.traverse((obj) => {
          const m = (obj as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
          if (m && 'opacity' in m && m.transparent) {
            m.opacity = cloak;
          }
        });
      }

      if (e.kind === 'beamCruiser' && e.z >= e.hoverTargetZ - 0.8 && e.z < 5.0) {
        if ((e.beamHitCooldown ?? 0) > 0) e.beamHitCooldown = (e.beamHitCooldown ?? 0) - dt;
        e.beamCycleTimer = (e.beamCycleTimer ?? 2.0) - dt;
        if (e.beamState === 'idle' && (e.beamCycleTimer ?? 0) <= 0) {
          e.beamState = 'telegraph';
          e.beamCycleTimer = 0.95;
          if (e.telegraphMesh) e.telegraphMesh.visible = true;
          if (e.beamMesh) e.beamMesh.visible = false;
        } else if (e.beamState === 'telegraph' && (e.beamCycleTimer ?? 0) <= 0) {
          e.beamState = 'firing';
          e.beamCycleTimer = 1.1;
          if (e.telegraphMesh) e.telegraphMesh.visible = false;
          if (e.beamMesh) e.beamMesh.visible = true;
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
            if (e.beamMesh) e.beamMesh.visible = false;
          }
        }
      }

      e.x = Math.max(-9.2, Math.min(9.2, e.x));
      let ey = 0;
      if (e.deckId !== undefined) {
        const deck = this.decks.find((d) => d.id === e.deckId);
        ey = deck?.destroyed ? -0.9 : -0.35;
      }
      e.mesh.position.set(e.x, ey, e.z);

      // Bank flying enemies
      if (e.kind !== 'turret' && e.kind !== 'mine' && e.kind !== 'kamikaze') {
        const vx = (e.x - prevX) / dt;
        e.mesh.rotation.z = Math.max(-0.5, Math.min(0.5, -vx * 0.05));
      }
      if (e.turretHead) {
        e.turretHead.rotation.y = Math.atan2(this.playerX - e.x, this.playerZ - e.z);
      }
      if (e.spinPart) {
        e.spinPart.rotation.y += dt * 3.2;
        e.spinPart.rotation.x += dt * 1.5;
      }

      // Damaged heavy enemy fire & black smoke trails!
      if (e.maxHp >= 55 && e.hp / e.maxHp < 0.55 && e.z > -13 && e.z < 11) {
        e.smokeTimer = (e.smokeTimer ?? 0) - dt;
        if (e.smokeTimer <= 0) {
          const critical = e.hp / e.maxHp < 0.25;
          e.smokeTimer = critical ? 0.055 : 0.09;
          this.spawnSmokePuff(e.x + (Math.random() - 0.5) * 0.45, e.z - 0.1, critical ? 0.72 : 0.55, true);
          if (Math.random() < (critical ? 0.75 : 0.35)) {
            this.spawnSpark(e.x + (Math.random() - 0.5) * 0.35, e.z, 0xf97316, critical ? 2 : 1);
          }
        }
      }

      // Hit punch recovery
      if (e.hitFlash > 0) {
        e.hitFlash = Math.max(0, e.hitFlash - dt);
        const s = 1 + e.hitFlash * 0.55;
        e.mesh.scale.setScalar(s);
      } else {
        e.mesh.scale.setScalar(1);
      }

      // Enemy firing
      if (e.kind !== 'kamikaze' && e.kind !== 'beamCruiser' && e.z > -12.5 && e.z < 7.0) {
        e.fireCooldown -= dt * diff.enemyFireMult;
        if (e.fireCooldown <= 0) {
          this.fireEnemyWeapon(e);
        }
      }

      // Collision with player ship (player flies safely OVER deck-mounted turrets!)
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

      // Cleanup off-screen
      if (e.z > 13.5) {
        this.worldGroup.remove(e.mesh);
        this.enemies.splice(i, 1);
      }
    }
  }

  private fireEnemyWeapon(e: EnemyEntity): void {
    const dx = this.playerX - e.x;
    const dz = this.playerZ - e.z;
    const dist = Math.hypot(dx, dz) || 1;

    if (e.kind === 'scout') {
      e.fireCooldown = 2.4;
      this.spawnEnemyBullet(e.x, e.z + 0.6, (dx / dist) * 8.2, (dz / dist) * 8.2);
    } else if (e.kind === 'interceptor') {
      e.fireCooldown = 1.65;
      const baseAngle = Math.atan2(dx, dz);
      for (const delta of [-0.14, 0.14]) {
        const a = baseAngle + delta;
        this.spawnEnemyBullet(e.x, e.z + 0.8, Math.sin(a) * 9.5, Math.cos(a) * 9.5);
      }
    } else if (e.kind === 'turret') {
      e.fireCooldown = 1.55;
      this.spawnEnemyBullet(e.x, e.z + 0.4, (dx / dist) * 9.2, (dz / dist) * 9.2, true);
    } else if (e.kind === 'frigate') {
      e.fireCooldown = 1.85;
      const baseAngle = Math.atan2(dx, dz);
      for (const delta of [-0.34, -0.17, 0, 0.17, 0.34]) {
        const a = baseAngle + delta;
        this.spawnEnemyBullet(e.x, e.z + 1.2, Math.sin(a) * 8.8, Math.cos(a) * 8.8, delta === 0);
      }
    } else if (e.kind === 'sniper') {
      e.fireCooldown = 1.95;
      this.spawnEnemyBullet(e.x, e.z + 1.0, (dx / dist) * 14.2, (dz / dist) * 14.2, true);
    } else if (e.kind === 'shielded') {
      e.fireCooldown = 1.7;
      const baseAngle = Math.atan2(dx, dz);
      for (const delta of [-0.26, 0, 0.26]) {
        const a = baseAngle + delta;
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
      const baseAngle = Math.atan2(dx, dz);
      for (const delta of [-0.22, 0.22]) {
        this.spawnEnemyBullet(e.x, e.z + 0.7, Math.sin(baseAngle + delta) * 8.4, Math.cos(baseAngle + delta) * 8.4);
      }
    } else if (e.kind === 'bomber') {
      e.fireCooldown = 2.85;
      if (this.enemies.length < 18) {
        this.spawnEnemy('mine', Math.max(-7.5, Math.min(7.5, e.x)), 'lunge', 4.4, 0.75, null);
        const dropped = this.enemies[this.enemies.length - 1];
        if (dropped) {
          dropped.z = e.z + 0.6;
          dropped.mesh.position.z = dropped.z;
        }
      }
    } else if (e.kind === 'miniboss') {
      e.fireCooldown = 1.35;
      const baseAngle = Math.atan2(dx, dz);
      if (Math.floor(e.age / 1.35) % 2 === 0) {
        for (const delta of [-0.36, -0.18, 0, 0.18, 0.36]) {
          this.spawnEnemyBullet(e.x, e.z + 1.3, Math.sin(baseAngle + delta) * 9.8, Math.cos(baseAngle + delta) * 9.8, delta === 0);
        }
      } else {
        for (let k = 0; k < 8; k++) {
          const a = (k / 8) * Math.PI * 2 + e.age;
          this.spawnEnemyBullet(e.x, e.z + 0.8, Math.sin(a) * 8.0, Math.cos(a) * 8.0, k % 2 === 0);
        }
      }
    } else if (e.kind === 'mine') {
      e.fireCooldown = 2.0;
      const count = 6;
      for (let k = 0; k < count; k++) {
        const a = (k / count) * Math.PI * 2 + e.age;
        this.spawnEnemyBullet(e.x, e.z, Math.sin(a) * 7.2, Math.cos(a) * 7.2);
      }
    }
  }

  private maybeDropCard(x: number, z: number, chance: number): boolean {
    if (this.saveRef.unlockedCards.length >= PILOT_CARDS.length) return false;
    if (Math.random() < chance) {
      const mesh = createPickupMesh('card');
      mesh.position.set(x, 0.22, z);
      this.worldGroup.add(mesh);
      this.pickups.push({ kind: 'card', mesh, x, z, age: 0 });
      return true;
    }
    return false;
  }

  private damageEnemy(e: EnemyEntity, dmg: number): void {
    if (!e || !this.enemies.includes(e)) return;
    if (e.onDeck && e.z < -12.6) return;
    e.hp -= dmg;
    e.hitFlash = 0.1;
    this.audio.playEnemyHit();

    if (e.hpBarGroup && e.hpBarFill) {
      e.hpBarGroup.visible = true;
      const ratio = Math.max(0.01, e.hp / e.maxHp);
      e.hpBarFill.scale.x = ratio;
      e.hpBarFill.position.x = -(1 - ratio) * 0.87;
    }

    if (e.hp <= 0) {
      const idx = this.enemies.indexOf(e);
      if (idx !== -1) {
        this.enemies.splice(idx, 1);
      }
      this.worldGroup.remove(e.mesh);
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
      this.spawnExplosion(e.x, e.z, e.kind === 'cargo' ? 0xfacc15 : big ? 0xf97316 : 0xfbbf24, e.kind === 'miniboss' ? 2.1 : big ? 1.55 : 1.0, true);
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
            color: k % 2 === 0 ? 0xfef08a : 0xf97316,
            scale: e.kind === 'miniboss' ? 1.45 : 1.15,
            playSfx: true,
            shake: 0.25,
          });
        }
      }

      if (e.deckId !== undefined) {
        this.onDeckTurretDestroyed(e.deckId, e.deckOx ?? 0, e.deckOz ?? 0);
      }

      // Burst into spinning 3D golden stars!
      this.spawnStarBurst(e.x, e.z, e.starCount);

      if (e.kind === 'carrier') {
        for (const side of [-1.2, 1.2]) {
          this.spawnEnemy('scout', Math.max(-7.5, Math.min(7.5, e.x + side)), 'sine', 6.4, 0.85, null);
          const spawned = this.enemies[this.enemies.length - 1];
          if (spawned) {
            spawned.z = e.z;
            spawned.mesh.position.z = e.z;
          }
        }
      } else if (e.kind === 'splitter') {
        for (const offset of [-1.2, 0, 1.2]) {
          this.spawnEnemy('scout', Math.max(-7.8, Math.min(7.8, e.x + offset)), 'straight', 7.4, 0.45, null);
          const spawned = this.enemies[this.enemies.length - 1];
          if (spawned) {
            spawned.z = e.z;
            spawned.mesh.position.z = e.z;
          }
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
          if (Math.random() < 0.65) {
            this.spawnRandomPickup(e.x, e.z);
          }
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

    for (const spin of b.handle.spinParts) {
      spin.rotation.y += dt * (b.phase === 2 ? 2.4 : 1.2);
    }

    if (!b.dying) {
      if (b.hp / b.maxHp < 0.55 && Math.random() < dt * 7) {
        this.spawnSmokePuff(b.x + (Math.random() - 0.5) * 3.0, b.z + (Math.random() - 0.5) * 1.4, 0.85, true);
      }
      for (const sp of b.subParts) {
        if (!sp.alive && Math.random() < dt * 3.5) {
          this.spawnSpark(b.x + sp.localOffset.x, b.z + sp.localOffset.z, 0xf97316, 1);
        }
      }
    }

    if (b.dying) {
      b.deathTimer -= dt;
      if (Math.random() < dt * 11) {
        this.spawnExplosion(
          b.x + (Math.random() - 0.5) * 6.5,
          b.z + (Math.random() - 0.5) * 3.5,
          Math.random() < 0.5 ? 0xf97316 : 0xfacc15,
          1.4,
          true
        );
        this.audio.playExplosion('medium');
        this.screenShake = Math.max(this.screenShake, 0.45);
      }
      if (b.deathTimer <= 0) {
        this.spawnExplosion(b.x, b.z, 0xfef08a, 3.2, true);
        this.spawnShockwave(b.x, b.z, 0xf97316, 18);
        this.audio.playExplosion('boss');
        this.spawnStarBurst(b.x, b.z, 28);
        const bx = b.x;
        const bz = b.z;
        const defeatedStageId = b.stageId;
        this.worldGroup.remove(b.handle.group);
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
          if (!this.maybeDropCard(bx, bz, 1.0)) {
            this.spawnRandomPickup(bx, bz);
          }
          this.audio.setMusicMode('combat');
          this.emitHud();
        } else {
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

    // Entrance glide
    if (b.entering) {
      b.z += (b.targetZ - b.z) * Math.min(1, dt * 2.2);
      if (Math.abs(b.z - b.targetZ) < 0.25) {
        b.entering = false;
      }
      b.handle.group.position.set(b.x, 0.1, b.z);
      return;
    }

    const diff = getDifficultyDef(this.difficulty);
    if (b.ramHitCooldown > 0) b.ramHitCooldown -= dt;

    // Boss 6: Actively orbit all 4 destructible 3D quantum pylons around the Event Horizon core
    if (b.stageId === 6) {
      b.orbitAngle += dt * (b.phase === 2 ? 1.15 : 0.68);
      for (let i = 0; i < b.subParts.length; i++) {
        const a = b.orbitAngle + (i / b.subParts.length) * Math.PI * 2;
        const ox = Math.cos(a) * 4.1;
        const oz = Math.sin(a) * 2.15;
        b.subParts[i].localOffset.set(ox, 0.25, oz);
        b.subParts[i].mesh.position.set(ox, 0.25, oz);
      }
    }

    // Customized movement per Boss
    if (b.stageId === 2 && b.specialState !== 'idle') {
      if (b.specialState === 'telegraph') {
        b.x += (b.specialTargetX - b.x) * Math.min(1, dt * 4.5);
        b.specialTimer -= dt;
        if (b.handle.specialLane) {
          b.handle.specialLane.visible = Math.floor(b.age * 18) % 2 === 0;
        }
        if (b.specialTimer <= 0) {
          b.specialState = 'active';
          b.specialTimer = 0.9;
          if (b.handle.specialLane) b.handle.specialLane.visible = true;
          this.audio.playLaserActivate();
          this.screenShake = Math.max(this.screenShake, 0.35);
        }
      } else if (b.specialState === 'active') {
        b.z = Math.min(2.4, b.z + dt * (b.phase === 2 ? 15.5 : 13.0));
        if (!this.missionEnding && b.ramHitCooldown <= 0 && Math.abs(this.playerX - b.x) < 2.6 && Math.abs(this.playerZ - b.z) < 2.3) {
          b.ramHitCooldown = 0.55;
          this.damagePlayer(24);
        }
        b.specialTimer -= dt;
        if (b.z >= 2.35 || b.specialTimer <= 0) {
          if (b.handle.specialLane) b.handle.specialLane.visible = false;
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
    b.handle.group.position.set(b.x, 0.1, b.z + (b.stageId === 2 && b.specialState !== 'idle' ? 0 : Math.sin(b.age * 1.4) * 0.4));

    // Signature Special Attacks per Boss (fair & telegraphed!)
    if (b.specialState === 'idle') {
      b.specialCooldown -= dt * (b.phase === 2 ? 1.25 : 1.0);
      if (b.specialCooldown <= 0 && b.beamState === 'idle') {
        if (b.stageId === 1) {
          if (this.enemies.length < 4) {
            b.specialState = 'active';
            b.specialTimer = 0.85;
            const count = b.phase === 2 ? 3 : 2;
            const offsets = count === 3 ? [-3.4, 0, 3.4] : [-3.2, 3.2];
            for (const ox of offsets) {
              const sx = Math.max(-ARENA_X + 1, Math.min(ARENA_X - 1, b.x + ox));
              this.spawnEnemy('interceptor', sx, 'sine', 4.6, 0.72, null);
              const spawned = this.enemies[this.enemies.length - 1];
              if (spawned) {
                spawned.z = b.z + 1.6;
                spawned.mesh.position.set(spawned.x, 0, spawned.z);
              }
            }
            this.emitWorldCallout('LAUNCHING DRONES!', b.x, b.z + 1.6, 'cyan');
            this.audio.playMissile();
          }
          b.specialCooldown = b.phase === 2 ? 5.8 : 7.6;
        } else if (b.stageId === 2) {
          b.specialState = 'telegraph';
          b.specialTimer = 1.15;
          b.specialTargetX = Math.max(-5.2, Math.min(5.2, this.playerX));
          this.emitWorldCallout('DRILL CHARGE!', b.x, b.z + 1.6, 'gold');
          this.audio.playBossWarning();
        } else if (b.stageId === 4) {
          b.specialState = 'telegraph';
          b.specialTimer = 0.85;
          if (b.handle.specialRing) b.handle.specialRing.visible = true;
          this.emitWorldCallout('SOLAR FLARE!', b.x, b.z + 1.6, 'gold');
          this.audio.playMissile();
        } else if (b.stageId === 5) {
          b.specialState = 'telegraph';
          b.specialTimer = 0.95;
          b.specialTargetX = this.playerX;
          b.specialTargetZ = this.playerZ;
          this.emitWorldCallout('FROST LANCE!', b.x, b.z + 1.6, 'cyan');
          this.audio.playUiClick();
        } else if (b.stageId === 6) {
          b.specialState = 'telegraph';
          b.specialTimer = 0.9;
          if (b.handle.specialRing) b.handle.specialRing.visible = true;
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
      } else if (b.stageId === 4 && b.specialState === 'telegraph') {
        if (b.handle.specialRing) {
          const s = 1 + Math.sin(b.age * 20) * 0.25;
          b.handle.specialRing.scale.set(s, s, 1);
        }
        if (b.specialTimer <= 0) {
          if (b.handle.specialRing) b.handle.specialRing.visible = false;
          const total = b.phase === 2 ? 16 : 14;
          const gapStart = Math.floor(Math.random() * total);
          const spd = b.phase === 2 ? 8.2 : 7.0;
          for (let k = 0; k < total; k++) {
            const distFromGap = (k - gapStart + total) % total;
            if (distFromGap < 3) continue;
            const a = (k / total) * Math.PI * 2;
            this.spawnEnemyBullet(b.x, b.z + 0.6, Math.sin(a) * spd, Math.cos(a) * spd, k % 2 === 0);
          }
          this.spawnShockwave(b.x, b.z, 0xfacc15, 11);
          this.audio.playExplosion('medium');
          b.specialState = 'idle';
          b.specialCooldown = b.phase === 2 ? 4.0 : 5.2;
        }
      } else if (b.stageId === 5 && b.specialState === 'telegraph') {
        const dx = b.specialTargetX - b.x;
        const dz = b.specialTargetZ - (b.z + 1.2);
        const angle = Math.atan2(dx, dz);
        if (b.handle.specialLaser) {
          b.handle.specialLaser.visible = Math.floor(b.age * 22) % 2 === 0;
          b.handle.specialLaser.rotation.set(-Math.PI / 2, 0, -angle);
          b.handle.specialLaser.position.set(Math.sin(angle) * 11, 0.25, 1.2 + Math.cos(angle) * 11);
        }
        if (b.specialTimer <= 0) {
          if (b.handle.specialLaser) b.handle.specialLaser.visible = false;
          const bolts = b.phase === 2 ? 5 : 3;
          for (let k = 0; k < bolts; k++) {
            const spd = 12.2 + k * 1.45;
            const spread = (k - Math.floor(bolts / 2)) * 0.045;
            this.spawnEnemyBullet(b.x, b.z + 1.2, Math.sin(angle + spread) * spd, Math.cos(angle + spread) * spd, true);
          }
          this.spawnShockwave(b.x, b.z + 1.2, 0x38bdf8, 6.5);
          this.audio.playLaserActivate();
          b.specialState = 'idle';
          b.specialCooldown = b.phase === 2 ? 4.2 : 5.6;
        }
      } else if (b.stageId === 6) {
        if (b.handle.specialRing) {
          b.handle.specialRing.visible = true;
          const prog = (b.age * (b.specialState === 'active' ? 1.8 : 1.1)) % 1;
          const sc = 2.6 * (1 - prog) + 0.5;
          b.handle.specialRing.scale.set(sc, sc, 1);
        }
        if (b.specialState === 'telegraph' && b.specialTimer <= 0) {
          b.specialState = 'active';
          b.specialTimer = 2.1;
          this.audio.playShieldActivate();
        } else if (b.specialState === 'active') {
          if (!this.missionEnding) {
            const gx = b.x - this.playerX;
            const gz = b.z + 3.2 - this.playerZ;
            const dist = Math.hypot(gx, gz) || 1;
            const pull = b.phase === 2 ? 3.7 : 3.0;
            this.playerX = Math.max(-ARENA_X, Math.min(ARENA_X, this.playerX + (gx / dist) * pull * dt));
            this.playerZ = Math.max(ARENA_Z_MIN + 2, Math.min(ARENA_Z_MAX, this.playerZ + (gz / dist) * pull * dt));
          }
          if (b.specialTimer <= 0) {
            if (b.handle.specialRing) b.handle.specialRing.visible = false;
            b.specialState = 'idle';
            b.specialCooldown = b.phase === 2 ? 5.6 : 7.5;
          }
        }
      }
    }

    // Destructible sub-part firing
    for (const sp of b.subParts) {
      if (!sp.alive) continue;
      sp.fireTimer -= dt * diff.enemyFireMult * (b.phase === 2 ? 1.3 : 1);
      if (sp.fireTimer <= 0) {
        sp.fireTimer = b.stageId === 6 ? 1.75 : b.stageId >= 3 ? 1.45 : 1.95;
        const wx = b.x + sp.localOffset.x;
        const wz = b.z + sp.localOffset.z + 1.2;
        const dx = this.playerX - wx;
        const dz = this.playerZ - wz;
        const base = Math.atan2(dx, dz);
        const fan = b.stageId === 6 ? [0] : b.phase === 2 ? [-0.22, 0, 0.22] : [-0.12, 0.12];
        for (const off of fan) {
          this.spawnEnemyBullet(wx, wz, Math.sin(base + off) * 9.4, Math.cos(base + off) * 9.4);
        }
      }
    }

    // Central core bullet pattern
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

    // Telegraphed Hyper-Beam Attack Cycle (Boss 6 activates center 3rd beam in Phase 2!)
    if (b.beamHitCooldown > 0) b.beamHitCooldown -= dt;
    const isBeamEnabled = (idx: number) => !(b.stageId === 6 && b.phase === 1 && idx === 1);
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
          b.handle.telegraphLines.forEach((t, idx) => {
            t.visible = isBeamEnabled(idx);
          });
        }
      }
    } else if (b.beamState === 'telegraph') {
      b.beamStateTimer -= dt;
      const blink = Math.floor(b.beamStateTimer * 18) % 2 === 0;
      b.handle.telegraphLines.forEach((t, idx) => {
        t.visible = blink && isBeamEnabled(idx);
      });
      if (b.beamStateTimer <= 0) {
        b.beamState = 'firing';
        b.beamStateTimer = b.stageId === 3 ? 1.95 : 1.35;
        for (const t of b.handle.telegraphLines) t.visible = false;
        b.handle.beamMeshes.forEach((bm, idx) => {
          bm.visible = isBeamEnabled(idx);
        });
        this.audio.playLaserActivate();
        this.screenShake = Math.max(this.screenShake, 0.35);
      }
    } else if (b.beamState === 'firing') {
      b.beamStateTimer -= dt;
      const pulse = 0.88 + Math.sin(this.missionTime * 42) * 0.16;
      b.handle.beamMeshes.forEach((bm, idx) => {
        if (!isBeamEnabled(idx)) return;
        bm.scale.set(pulse, 1, pulse);
        const beamWorldX = b.x + bm.position.x;
        if (
          !this.missionEnding &&
          this.playerZ > b.z + 1.5 &&
          Math.abs(this.playerX - beamWorldX) < 1.05 &&
          b.beamHitCooldown <= 0
        ) {
          b.beamHitCooldown = 0.35;
          this.damagePlayer(20);
        }
      });
      if (b.beamStateTimer <= 0) {
        b.beamState = 'idle';
        b.beamCycleTimer = b.phase === 2 ? 4.2 : 5.6;
        for (const bm of b.handle.beamMeshes) bm.visible = false;
      }
    }
  }

  private damageBossSubPart(b: BossEntity, sp: BossSubPartRuntime, dmg: number): void {
    const scaled = dmg * this.stats.bossDamageMult;
    sp.hp -= scaled;
    b.hp = Math.max(1, b.hp - scaled * 0.45);
    this.audio.playEnemyHit();
    if (sp.hp <= 0 && sp.alive) {
      sp.alive = false;
      sp.mesh.visible = false;
      const wx = b.x + sp.localOffset.x;
      const wz = b.z + sp.localOffset.z;
      this.spawnExplosion(wx, wz, 0xf97316, 1.9, true);
      this.audio.playExplosion('medium');
      this.screenShake = Math.max(this.screenShake, 0.55);
      this.hitStopTimer = Math.max(this.hitStopTimer, 0.048);
      this.spawnStarBurst(wx, wz, 10);
      this.spawnRandomPickup(wx, wz);
      this.emitWorldCallout('TURRET DESTROYED!', wx, wz, 'gold');
    }
  }

  private damageBossCore(b: BossEntity, dmg: number): void {
    b.hp -= dmg * this.stats.bossDamageMult;
    this.audio.playEnemyHit();

    if (b.phase === 1 && b.hp <= b.maxHp * 0.5) {
      b.phase = 2;
      this.spawnShockwave(b.x, b.z, 0xf43f5e, 14);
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
      b.specialState = 'idle';
      for (const t of b.handle.telegraphLines) t.visible = false;
      for (const bm of b.handle.beamMeshes) bm.visible = false;
      if (b.handle.specialLane) b.handle.specialLane.visible = false;
      if (b.handle.specialLaser) b.handle.specialLaser.visible = false;
      if (b.handle.specialRing) b.handle.specialRing.visible = false;
      // Clear enemy bullets on boss kill for fair celebration
      for (let i = this.projectiles.length - 1; i >= 0; i--) {
        if (!this.projectiles[i].fromPlayer) {
          this.worldGroup.remove(this.projectiles[i].mesh);
          this.projectiles.splice(i, 1);
        }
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
    this.spawnSpark(this.playerX, this.playerZ, 0xef4444, 8);

    if (this.hp > 0 && this.hp <= this.maxHp * 0.25 && this.stats.hasAutoShield && !this.autoShieldUsed) {
      this.autoShieldUsed = true;
      this.shieldTimer = 3.5;
      this.audio.playShieldActivate();
      this.spawnShockwave(this.playerX, this.playerZ, 0x38bdf8, 8);
      this.emitWorldCallout('EMERGENCY AEGIS!', this.playerX, this.playerZ - 1.2, 'cyan');
    }

    this.emitHud();

    if (this.hp <= 0) {
      this.spawnExplosion(this.playerX, this.playerZ, 0x38bdf8, 2.2, true);
      this.audio.playExplosion('boss');
      this.gamepad.rumble(420, 1.0, 0.8);
      this.playerModel.group.visible = false;
      this.finishMission(false);
    }
  }

  private spawnStarBurst(x: number, z: number, count: number): void {
    if (count <= 0) return;
    const orbs = this.stars.length >= 36 ? Math.min(count, 3) : Math.min(count, 10);
    const baseVal = Math.floor(count / orbs);
    const rem = count % orbs;
    for (let i = 0; i < orbs; i++) {
      const mesh = createStarMesh();
      const angle = Math.random() * Math.PI * 2;
      const spd = 2.4 + Math.random() * 5.0;
      mesh.position.set(x, 0.15, z);
      this.worldGroup.add(mesh);
      this.stars.push({
        mesh,
        x,
        z,
        vx: Math.cos(angle) * spd,
        vz: Math.sin(angle) * spd - 0.8,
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
      if (!this.missionEnding && (dist < magR || salvageHit === 'pull')) {
        s.magnetized = true;
      }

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
      s.mesh.position.set(s.x, 0.18 + Math.sin(s.age * 7) * 0.12, s.z);
      s.mesh.rotation.z += dt * 3.2;

      if (!this.missionEnding && (dist < 1.05 || salvageHit === 'collect')) {
        if (salvageHit === 'collect') {
          this.spawnSpark(s.x, s.z, 0xfacc15, 3);
        }
        this.starsCollected += s.value;
        this.score += Math.round(25 * s.value * this.getComboMult());
        this.audio.playStarPickup();
        this.worldGroup.remove(s.mesh);
        this.stars.splice(i, 1);
        continue;
      }

      if (s.z > 13.5 || s.age > 16) {
        this.worldGroup.remove(s.mesh);
        this.stars.splice(i, 1);
      }
    }
  }

  private updateAstronauts(dt: number): void {
    for (let i = this.astronauts.length - 1; i >= 0; i--) {
      const a = this.astronauts[i];
      a.age += dt;
      a.z += 2.65 * dt;
      a.handle.group.position.set(a.x, -0.1, a.z);

      // Pulse beacon ring & wave astronaut
      const pulse = 1 + Math.sin(a.age * 5.5) * 0.08;
      a.handle.ringMesh.scale.set(pulse, pulse, 1);
      a.handle.figure.rotation.y = Math.sin(a.age * 4) * 0.45;

      const dist = Math.hypot(this.playerX - a.x, this.playerZ - a.z);
      if (!a.rescued && !this.missionEnding && dist < 2.15) {
        a.progress = Math.min(1, a.progress + dt / 1.15);
        a.handle.beamMesh.visible = true;
        a.handle.progressRing.scale.set(a.progress, a.progress, 1);
        a.handle.figure.position.y = a.progress * 1.1;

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
          this.spawnShockwave(a.x, a.z, 0x4ade80, 5.5);
          this.emitWorldCallout(
            this.stats.hasSalvageRepair ? 'RESCUED! +8★ +HEAL' : 'ASTRONAUT RESCUED! +8★',
            a.x,
            a.z,
            'green'
          );
          this.worldGroup.remove(a.handle.group);
          this.astronauts.splice(i, 1);
          this.emitHud();
          continue;
        }
      } else {
        a.handle.beamMesh.visible = false;
        a.progress = Math.max(0, a.progress - dt * 0.35);
        a.handle.progressRing.scale.set(Math.max(0.01, a.progress), Math.max(0.01, a.progress), 1);
        a.handle.figure.position.y = a.progress * 1.1;
      }

      if (a.z > 13.5) {
        this.worldGroup.remove(a.handle.group);
        this.astronauts.splice(i, 1);
      }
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

    const mesh = createPickupMesh(kind);
    mesh.position.set(x, 0.2, z);
    this.worldGroup.add(mesh);
    this.pickups.push({ kind, mesh, x, z, age: 0 });
  }

  private updatePickups(dt: number): void {
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const pk = this.pickups[i];
      pk.age += dt;
      pk.z += 3.2 * dt;
      pk.mesh.position.set(pk.x, 0.22 + Math.sin(pk.age * 5) * 0.14, pk.z);
      pk.mesh.rotation.y += dt * 2.8;

      if (!this.missionEnding && Math.hypot(this.playerX - pk.x, this.playerZ - pk.z) < 1.45) {
        this.audio.playPowerupPickup();
        if (pk.kind === 'card') {
          const unlocked = unlockRandomCard(this.saveRef);
          if (unlocked) {
            this.missionUnlockedCards.push(unlocked);
            const cardDef = getPilotCardDef(unlocked);
            this.stats = computePlayerStats(this.saveRef);
            this.spawnShockwave(pk.x, pk.z, 0xc084fc, 7);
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
        this.worldGroup.remove(pk.mesh);
        this.pickups.splice(i, 1);
        this.emitHud();
        continue;
      }

      if (pk.z > 13.5) {
        this.worldGroup.remove(pk.mesh);
        this.pickups.splice(i, 1);
      }
    }
  }

  private enforceParticleCap(): void {
    while (this.particles.length >= this.MAX_PARTICLES) {
      let evictIdx = this.particles.findIndex((p) => !p.isRing);
      if (evictIdx === -1) evictIdx = 0;
      const old = this.particles[evictIdx];
      this.worldGroup.remove(old.mesh);
      (old.mesh.material as THREE.Material).dispose();
      this.particles.splice(evictIdx, 1);
    }
  }

  private spawnSmokePuff(x: number, z: number, scale = 0.6, dark = true): void {
    this.enforceParticleCap();
    const color = dark ? (Math.random() < 0.5 ? 0x1e293b : 0x334155) : 0xcbd5e1;
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: dark ? 0.68 : 0.48,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.smokeGeo, mat);
    mesh.position.set(x, dark ? 0.28 : 0.14, z);
    mesh.scale.setScalar(scale * (0.7 + Math.random() * 0.4));
    this.worldGroup.add(mesh);
    this.particles.push({
      mesh,
      vx: (Math.random() - 0.5) * (dark ? 1.4 : 0.7),
      vy: dark ? 0.9 : 0.15,
      vz: dark ? 1.6 + Math.random() * 1.1 : 1.0 + Math.random() * 0.7,
      life: dark ? 0.52 + Math.random() * 0.28 : 0.28 + Math.random() * 0.16,
      maxLife: dark ? 0.8 : 0.44,
      growSpeed: dark ? 1.8 * scale : 1.4 * scale,
      isRing: false,
      kind: 'smoke',
      rotVx: (Math.random() - 0.5) * 2.5,
      rotVy: (Math.random() - 0.5) * 2.5,
      drag: 0.9,
    });
  }

  private spawnExplosion(x: number, z: number, color: number, scale = 1, lightFlash = false): void {
    // Clustered fireball core spheres
    const fireCount = Math.min(11, Math.max(6, Math.round(7 * scale)));
    for (let i = 0; i < fireCount; i++) {
      this.enforceParticleCap();
      const mat = new THREE.MeshBasicMaterial({
        color: i < 2 ? 0xfff7ed : color,
        transparent: true,
        opacity: 0.95,
      });
      const mesh = new THREE.Mesh(this.particleGeo, mat);
      mesh.position.set(x + (Math.random() - 0.5) * 0.35 * scale, 0.2, z + (Math.random() - 0.5) * 0.35 * scale);
      mesh.scale.setScalar(scale * (0.55 + Math.random() * 0.65));
      this.worldGroup.add(mesh);

      const angle = Math.random() * Math.PI * 2;
      const spd = (1.4 + Math.random() * 4.5) * scale;
      this.particles.push({
        mesh,
        vx: Math.cos(angle) * spd,
        vy: (Math.random() - 0.15) * 2.8,
        vz: Math.sin(angle) * spd,
        life: 0.32 + Math.random() * 0.24,
        maxLife: 0.56,
        growSpeed: 2.3 * scale,
        isRing: false,
        kind: 'fire',
        drag: 1.8,
      });
    }

    // Tumbling 3D flaming wreckage chunks
    const debrisCount = Math.min(10, Math.max(4, Math.round(5 * scale)));
    for (let i = 0; i < debrisCount; i++) {
      this.enforceParticleCap();
      const mat = new THREE.MeshBasicMaterial({
        color: i % 3 === 0 ? 0xf97316 : i % 3 === 1 ? 0x94a3b8 : color,
        transparent: true,
        opacity: 0.95,
      });
      const mesh = new THREE.Mesh(this.debrisGeo, mat);
      mesh.position.set(x, 0.24, z);
      mesh.scale.setScalar(scale * (0.55 + Math.random() * 0.65));
      this.worldGroup.add(mesh);

      const angle = Math.random() * Math.PI * 2;
      const spd = (3.4 + Math.random() * 6.8) * Math.min(1.5, scale);
      this.particles.push({
        mesh,
        vx: Math.cos(angle) * spd,
        vy: 1.8 + Math.random() * 3.8,
        vz: Math.sin(angle) * spd,
        life: 0.45 + Math.random() * 0.35,
        maxLife: 0.8,
        growSpeed: -0.35,
        isRing: false,
        kind: 'debris',
        rotVx: (Math.random() - 0.5) * 16,
        rotVy: (Math.random() - 0.5) * 16,
        rotVz: (Math.random() - 0.5) * 16,
        drag: 1.1,
      });
    }

    // Billowing dark smoke plumes
    const smokeCount = Math.min(6, Math.max(2, Math.round(3 * scale)));
    for (let i = 0; i < smokeCount; i++) {
      this.spawnSmokePuff(
        x + (Math.random() - 0.5) * 0.7 * scale,
        z + (Math.random() - 0.5) * 0.7 * scale,
        scale * (0.75 + Math.random() * 0.4),
        true
      );
    }

    // Double shockwave ring on big blasts!
    this.spawnShockwave(x, z, color, 4.8 * scale);
    if (scale >= 1.4) {
      this.spawnShockwave(x, z, 0xfef08a, 3.2 * scale);
    }
    this.spawnSpark(x, z, 0xfef08a, Math.min(16, Math.round(9 * scale)));

    if (lightFlash) {
      this.flashLight.color.setHex(color);
      this.flashLight.intensity = Math.max(this.flashLight.intensity, 8.5 * scale);
      this.flashLight.position.set(x, 2.5, z);
    }
  }

  private spawnShockwave(x: number, z: number, color: number, growSpeed: number): void {
    this.enforceParticleCap();
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.ringGeo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, 0.15, z);
    this.worldGroup.add(mesh);
    this.particles.push({
      mesh,
      vx: 0,
      vy: 0,
      vz: 0,
      life: 0.42,
      maxLife: 0.42,
      growSpeed,
      isRing: true,
      kind: 'ring',
    });
  }

  private spawnSpark(x: number, z: number, color: number, count: number): void {
    for (let i = 0; i < count; i++) {
      this.enforceParticleCap();
      const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 1 });
      const mesh = new THREE.Mesh(this.particleGeo, mat);
      mesh.scale.setScalar(0.24);
      mesh.position.set(x, 0.2, z);
      this.worldGroup.add(mesh);
      const a = Math.random() * Math.PI * 2;
      const spd = 4 + Math.random() * 7;
      this.particles.push({
        mesh,
        vx: Math.cos(a) * spd,
        vy: 1 + Math.random() * 3,
        vz: Math.sin(a) * spd,
        life: 0.22 + Math.random() * 0.16,
        maxLife: 0.38,
        growSpeed: -0.4,
        isRing: false,
        kind: 'spark',
      });
    }
  }

  private updateParticles(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life -= dt;
      if (pt.life <= 0) {
        this.worldGroup.remove(pt.mesh);
        (pt.mesh.material as THREE.Material).dispose();
        this.particles.splice(i, 1);
        continue;
      }

      const ratio = pt.life / pt.maxLife;
      if (pt.drag) {
        const damp = Math.max(0, 1 - pt.drag * dt);
        pt.vx *= damp;
        pt.vz *= damp;
      }
      if (pt.kind === 'debris') {
        pt.vy -= 8.5 * dt;
      }
      pt.mesh.position.x += pt.vx * dt;
      pt.mesh.position.y += pt.vy * dt;
      pt.mesh.position.z += pt.vz * dt;
      if (pt.rotVx) pt.mesh.rotation.x += pt.rotVx * dt;
      if (pt.rotVy) pt.mesh.rotation.y += pt.rotVy * dt;
      if (pt.rotVz) pt.mesh.rotation.z += pt.rotVz * dt;

      if (pt.isRing) {
        const s = pt.mesh.scale.x + pt.growSpeed * dt;
        pt.mesh.scale.set(s, s, 1);
      } else {
        const s = Math.max(0.05, pt.mesh.scale.x + pt.growSpeed * dt * 0.42);
        pt.mesh.scale.setScalar(s);
      }
      (pt.mesh.material as THREE.MeshBasicMaterial).opacity = pt.kind === 'smoke' ? ratio * 0.65 : ratio;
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
    if (newHighScore) {
      this.saveRef.highScore = this.score;
    }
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

    // Short delay for explosion drama before showing debrief modal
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
    const vec = new THREE.Vector3(wx, 0.8, wz);
    vec.project(this.camera);
    const sx = ((vec.x + 1) / 2) * window.innerWidth;
    const sy = ((-vec.y + 1) / 2) * window.innerHeight;
    this.callbacks.onCallout(text, sx, sy, variant);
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

  public dispose(): void {
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    this.canvas.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    if (this.ownsGamepad) this.gamepad.dispose();
    this.renderer.dispose();
  }
}
