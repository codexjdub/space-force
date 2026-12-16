import {
  DIFFICULTIES,
  DRONES,
  ENDLESS_STAGE_DEF,
  ENDLESS_STAGE_ID,
  PILOT_CARDS,
  SHIPS,
  STAGES,
  UPGRADES,
  getDroneDef,
  getPilotCardDef,
  getShipDef,
  getStageDef,
  getUpgradeCost,
  type DifficultyId,
  type DroneId,
  type HudSnapshot,
  type MissionResult,
  type SaveData,
  type ShipId,
  type UpgradeKey,
  type VisualStyle,
} from '../types';
import {
  buyDroneLevel,
  buyUpgrade,
  checkMedalShipUnlocks,
  computePlayerStats,
  countMedals,
  getDroneNextCost,
  getMaxDroneSlots,
  getTotalMedals,
  isDifficultyUnlocked,
  isStageUnlocked,
  persistSave,
  toggleDroneEquip,
  unlockOrSelectShip,
} from '../save';
import { SoundEngine } from '../audio';
import { CanvasArcadeEngine } from '../game/canvasEngine';
import { GamepadManager } from '../game/gamepad';
import type { EngineCallbacks, GamepadMenuAction, IGameEngine } from '../game/engineInterface';

type HangarTab = 'missions' | 'hangar' | 'cards' | 'shipyard';
type ScreenState = 'hangar' | 'hud' | 'paused' | 'debrief';

const UPGRADE_TONE: Record<UpgradeKey, 'emerald' | 'amber'> = {
  hull: 'emerald',
  mainCannon: 'amber',
  wingCannons: 'emerald',
  missiles: 'amber',
  teslaCoil: 'emerald',
  rearFlak: 'amber',
  railgun: 'emerald',
  afterburner: 'emerald',
  magnet: 'amber',
  shield: 'emerald',
  laser: 'amber',
  megaBomb: 'amber',
};

const PIXEL_UPGRADE_ICONS: Record<UpgradeKey, string> = {
  hull: `<svg viewBox="0 0 16 16" shape-rendering="crispEdges"><rect x="4" y="1" width="8" height="2" fill="#e2e8f0"/><rect x="2" y="3" width="12" height="5" fill="#94a3b8"/><rect x="3" y="8" width="10" height="3" fill="#64748b"/><rect x="5" y="11" width="6" height="2" fill="#475569"/><rect x="7" y="13" width="2" height="2" fill="#334155"/><rect x="4" y="3" width="4" height="5" fill="#cbd5e1"/><rect x="5" y="4" width="2" height="3" fill="#4ade80"/></svg>`,
  mainCannon: `<svg viewBox="0 0 16 16" shape-rendering="crispEdges"><rect x="1" y="5" width="7" height="6" fill="#94a3b8"/><rect x="2" y="6" width="5" height="2" fill="#e2e8f0"/><rect x="8" y="6" width="5" height="4" fill="#64748b"/><rect x="8" y="6" width="5" height="1" fill="#cbd5e1"/><rect x="13" y="7" width="2" height="2" fill="#fbbf24"/><rect x="3" y="11" width="4" height="3" fill="#475569"/></svg>`,
  wingCannons: `<svg viewBox="0 0 16 16" shape-rendering="crispEdges"><rect x="2" y="3" width="8" height="3" fill="#94a3b8"/><rect x="2" y="3" width="8" height="1" fill="#e2e8f0"/><rect x="10" y="4" width="4" height="1" fill="#38bdf8"/><rect x="2" y="10" width="8" height="3" fill="#94a3b8"/><rect x="2" y="10" width="8" height="1" fill="#e2e8f0"/><rect x="10" y="11" width="4" height="1" fill="#38bdf8"/><rect x="3" y="6" width="4" height="4" fill="#475569"/><rect x="4" y="7" width="2" height="2" fill="#4ade80"/></svg>`,
  missiles: `<svg viewBox="0 0 16 16" shape-rendering="crispEdges"><rect x="6" y="1" width="4" height="2" fill="#ef4444"/><rect x="5" y="3" width="6" height="7" fill="#e2e8f0"/><rect x="5" y="3" width="2" height="7" fill="#ffffff"/><rect x="3" y="8" width="2" height="4" fill="#dc2626"/><rect x="11" y="8" width="2" height="4" fill="#dc2626"/><rect x="6" y="10" width="4" height="2" fill="#64748b"/><rect x="6" y="12" width="4" height="2" fill="#f59e0b"/><rect x="7" y="14" width="2" height="1" fill="#fef08a"/></svg>`,
  teslaCoil: `<svg viewBox="0 0 16 16" shape-rendering="crispEdges"><rect x="8" y="1" width="4" height="2" fill="#67e8f9"/><rect x="6" y="3" width="4" height="3" fill="#c084fc"/><rect x="4" y="6" width="8" height="2" fill="#67e8f9"/><rect x="7" y="8" width="4" height="3" fill="#c084fc"/><rect x="5" y="11" width="4" height="4" fill="#ffffff"/><rect x="6" y="6" width="4" height="2" fill="#ffffff"/></svg>`,
  rearFlak: `<svg viewBox="0 0 16 16" shape-rendering="crispEdges"><rect x="5" y="2" width="6" height="4" fill="#64748b"/><rect x="6" y="3" width="4" height="2" fill="#e2e8f0"/><rect x="3" y="7" width="3" height="4" fill="#f59e0b"/><rect x="10" y="7" width="3" height="4" fill="#f59e0b"/><rect x="6" y="8" width="4" height="5" fill="#fb923c"/><rect x="7" y="9" width="2" height="3" fill="#fef08a"/><rect x="2" y="11" width="2" height="3" fill="#fef08a"/><rect x="12" y="11" width="2" height="3" fill="#fef08a"/></svg>`,
  railgun: `<svg viewBox="0 0 16 16" shape-rendering="crispEdges"><rect x="5" y="1" width="6" height="14" fill="#0284c7"/><rect x="6" y="1" width="4" height="14" fill="#38bdf8"/><rect x="7" y="1" width="2" height="14" fill="#ffffff"/><rect x="2" y="10" width="3" height="5" fill="#64748b"/><rect x="11" y="10" width="3" height="5" fill="#64748b"/><rect x="3" y="6" width="2" height="3" fill="#bae6fd"/><rect x="11" y="6" width="2" height="3" fill="#bae6fd"/></svg>`,
  afterburner: `<svg viewBox="0 0 16 16" shape-rendering="crispEdges"><rect x="6" y="1" width="4" height="4" fill="#e2e8f0"/><rect x="4" y="4" width="8" height="4" fill="#38bdf8"/><rect x="5" y="8" width="6" height="3" fill="#0ea5e9"/><rect x="6" y="11" width="4" height="3" fill="#67e8f9"/><rect x="7" y="14" width="2" height="2" fill="#ffffff"/><rect x="7" y="5" width="2" height="6" fill="#ffffff"/></svg>`,
  magnet: `<svg viewBox="0 0 16 16" shape-rendering="crispEdges"><rect x="2" y="2" width="3" height="9" fill="#ef4444"/><rect x="11" y="2" width="3" height="9" fill="#38bdf8"/><rect x="2" y="2" width="3" height="3" fill="#e2e8f0"/><rect x="11" y="2" width="3" height="3" fill="#e2e8f0"/><rect x="3" y="11" width="10" height="3" fill="#94a3b8"/><rect x="5" y="10" width="6" height="2" fill="#0c1518"/><rect x="7" y="4" width="2" height="2" fill="#facc15"/></svg>`,
  shield: `<svg viewBox="0 0 16 16" shape-rendering="crispEdges"><rect x="5" y="1" width="6" height="2" fill="#38bdf8"/><rect x="3" y="3" width="10" height="2" fill="#0ea5e9"/><rect x="2" y="5" width="12" height="6" fill="#0284c7"/><rect x="3" y="11" width="10" height="2" fill="#0ea5e9"/><rect x="5" y="13" width="6" height="2" fill="#38bdf8"/><rect x="5" y="5" width="6" height="6" fill="#bae6fd"/><rect x="7" y="6" width="2" height="4" fill="#ffffff"/></svg>`,
  laser: `<svg viewBox="0 0 16 16" shape-rendering="crispEdges"><rect x="6" y="1" width="4" height="14" fill="#f43f5e"/><rect x="7" y="1" width="2" height="14" fill="#fecdd3"/><rect x="3" y="5" width="10" height="2" fill="#fbbf24"/><rect x="4" y="11" width="8" height="2" fill="#fbbf24"/><rect x="7" y="5" width="2" height="2" fill="#ffffff"/></svg>`,
  megaBomb: `<svg viewBox="0 0 16 16" shape-rendering="crispEdges"><rect x="9" y="1" width="2" height="2" fill="#facc15"/><rect x="11" y="2" width="2" height="2" fill="#f97316"/><rect x="6" y="3" width="4" height="2" fill="#64748b"/><rect x="4" y="5" width="8" height="8" fill="#334155"/><rect x="3" y="6" width="10" height="6" fill="#1e293b"/><rect x="5" y="6" width="3" height="2" fill="#94a3b8"/><rect x="6" y="8" width="4" height="3" fill="#f59e0b"/><rect x="7" y="9" width="2" height="1" fill="#fef08a"/></svg>`,
};

const PIXEL_DRONE_ICONS: Record<DroneId, string> = {
  aegis: `<svg viewBox="0 0 16 16" shape-rendering="crispEdges"><rect x="4" y="1" width="8" height="2" fill="#38bdf8"/><rect x="2" y="3" width="12" height="10" fill="#0284c7"/><rect x="4" y="4" width="8" height="8" fill="#cbd5e1"/><rect x="5" y="5" width="6" height="6" fill="#0ea5e9"/><rect x="7" y="6" width="2" height="4" fill="#ffffff"/><rect x="4" y="13" width="8" height="2" fill="#38bdf8"/></svg>`,
  flak: `<svg viewBox="0 0 16 16" shape-rendering="crispEdges"><rect x="4" y="1" width="2" height="5" fill="#e2e8f0"/><rect x="10" y="1" width="2" height="5" fill="#e2e8f0"/><rect x="2" y="6" width="12" height="5" fill="#64748b"/><rect x="4" y="5" width="8" height="6" fill="#ea580c"/><rect x="6" y="6" width="4" height="3" fill="#fbbf24"/><rect x="7" y="11" width="2" height="3" fill="#f97316"/><rect x="7" y="13" width="2" height="2" fill="#fef08a"/></svg>`,
  salvage: `<svg viewBox="0 0 16 16" shape-rendering="crispEdges"><rect x="2" y="2" width="3" height="6" fill="#f59e0b"/><rect x="11" y="2" width="3" height="6" fill="#f59e0b"/><rect x="2" y="2" width="3" height="2" fill="#fef08a"/><rect x="11" y="2" width="3" height="2" fill="#fef08a"/><rect x="3" y="6" width="10" height="6" fill="#475569"/><rect x="4" y="7" width="8" height="4" fill="#eab308"/><rect x="6" y="8" width="4" height="2" fill="#fef9c3"/><rect x="5" y="12" width="6" height="2" fill="#facc15"/></svg>`,
};

export class SpaceForceUI {
  private readonly uiRoot: HTMLElement;
  private readonly fxLayer: HTMLElement;
  private readonly save: SaveData;
  private readonly audio: SoundEngine;
  private readonly gamepad: GamepadManager;
  private canvas: HTMLCanvasElement;
  private engine: IGameEngine | null = null;
  private mountToken = 0;
  private pendingEngineLoad: Promise<void> | null = null;
  private preMountGamepadRaf = 0;

  private screen: ScreenState = 'hangar';
  private activeTab: HangarTab = 'missions';
  private selectedStageId = 1;
  private selectedDifficulty: DifficultyId = 'normal';
  private lastHud: HudSnapshot | null = null;
  private lastResult: MissionResult | null = null;
  private newlyUnlockedShips: ShipId[] = [];
  private warningTimer: number | null = null;
  private gamepadConnected = false;
  private gamepadName = '';
  private padFocusKey: string | null = null;
  private padNavActive = false;
  private windowFocused = typeof document !== 'undefined' ? document.hasFocus() : true;
  private readonly fpsBadge: HTMLDivElement;
  private readonly focusBanner: HTMLButtonElement;

  constructor(
    uiRoot: HTMLElement,
    fxLayer: HTMLElement,
    save: SaveData,
    audio: SoundEngine,
    canvas: HTMLCanvasElement
  ) {
    this.uiRoot = uiRoot;
    this.fxLayer = fxLayer;
    this.save = save;
    this.audio = audio;
    this.canvas = canvas;

    const hostRoot = this.uiRoot.parentElement ?? this.fxLayer;
    this.fpsBadge = document.createElement('div');
    this.fpsBadge.id = 'fps-badge';
    this.fpsBadge.className = 'fps-badge fps-good';
    this.fpsBadge.innerHTML = `<span class="fps-dot"></span><span class="fps-val">-- FPS</span>`;
    hostRoot.appendChild(this.fpsBadge);
    this.startFpsLoop();

    this.focusBanner = document.createElement('button');
    this.focusBanner.id = 'focus-banner';
    this.focusBanner.type = 'button';
    this.focusBanner.className = 'focus-banner';
    this.focusBanner.style.display = 'none';
    this.focusBanner.innerHTML = `<span class="pad-dot"></span><span class="focus-banner-text">CLICK GAME TO ACTIVATE CONTROLLER</span>`;
    this.focusBanner.addEventListener('click', () => {
      window.focus();
      this.audio.unlock();
      this.syncWindowFocus(true);
    });
    hostRoot.appendChild(this.focusBanner);

    this.audio.setSettings(save.soundEnabled, save.musicEnabled, save.voiceEnabled);

    // Single persistent GamepadManager shared across 3D Sci-Fi and Pixel 32-Bit engines
    this.gamepad = new GamepadManager((connected, name) => {
      this.gamepadConnected = connected;
      this.gamepadName = name;
      if (connected) {
        this.padNavActive = true;
      }
      this.windowFocused = typeof document !== 'undefined' ? document.hasFocus() : true;
      this.render();
    });

    this.mountEngine(this.save.visualStyle, false);

    window.addEventListener('focus', () => this.syncWindowFocus(true));
    window.addEventListener('blur', () => this.syncWindowFocus(false));
    document.addEventListener('visibilitychange', () => {
      this.syncWindowFocus(!document.hidden && document.hasFocus());
    });

    window.addEventListener('pointerdown', (e) => {
      const wasFocused = this.windowFocused;
      if (e.isTrusted) {
        this.audio.unlock();
        if (!wasFocused) {
          this.syncWindowFocus(true);
          // Clicking anywhere to focus the browser window should keep controller highlight ready
          return;
        }
      }
      if (e.isTrusted && this.padNavActive) {
        const target = e.target instanceof HTMLElement ? e.target : null;
        const clickedControl = target?.closest('button, [data-stage], [data-preview-ship], [data-card]');
        if (clickedControl && clickedControl !== this.focusBanner) {
          this.padNavActive = false;
          this.uiRoot.querySelectorAll('.pad-focus').forEach((n) => n.classList.remove('pad-focus'));
        }
      }
    });

    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' || e.key.toLowerCase() === 'p') {
        if (this.screen === 'hud') {
          this.togglePause(true);
        } else if (this.screen === 'paused') {
          this.togglePause(false);
        }
      }
    });

    this.render();
  }

  private syncWindowFocus(focused: boolean): void {
    const changed = this.windowFocused !== focused;
    this.windowFocused = focused;
    if (focused && this.gamepadConnected && this.screen !== 'hud') {
      this.padNavActive = true;
      this.applyPadFocus(false);
    }
    if (changed || this.gamepadConnected) {
      this.syncGamepadFocusUi();
    }
  }

  private syncGamepadFocusUi(): void {
    const needsFocus = this.gamepadConnected && !this.windowFocused;
    this.focusBanner.style.display = needsFocus ? 'inline-flex' : 'none';
    if (needsFocus) {
      const textEl = this.focusBanner.querySelector<HTMLElement>('.focus-banner-text');
      if (textEl) {
        textEl.textContent = `${this.gamepadName || 'CONTROLLER'} READY · CLICK GAME TO FOCUS`;
      }
    }

    const chip = this.uiRoot.querySelector<HTMLElement>('#gamepad-chip');
    if (chip) {
      chip.classList.toggle('needs-focus', needsFocus);
      const labelEl = chip.querySelector<HTMLElement>('.gamepad-chip-label');
      if (labelEl) {
        labelEl.textContent = needsFocus ? 'CLICK TO FOCUS' : (this.gamepadName || 'GAMEPAD');
      }
      chip.title = needsFocus
        ? `${this.gamepadName || 'Controller'} detected — click inside the game window so your browser sends controller input`
        : 'Controller Connected';
    }
  }

  private startFpsLoop(): void {
    let frames = 0;
    let lastSample = performance.now();
    const valEl = this.fpsBadge.querySelector<HTMLElement>('.fps-val');

    const tick = (now: number) => {
      frames++;
      const elapsed = now - lastSample;
      if (elapsed >= 350) {
        if (this.save.showFps) {
          const fps = Math.max(1, Math.round((frames * 1000) / elapsed));
          if (valEl) valEl.textContent = `${fps} FPS`;
          this.fpsBadge.classList.toggle('fps-good', fps >= 55);
          this.fpsBadge.classList.toggle('fps-warn', fps >= 30 && fps < 55);
          this.fpsBadge.classList.toggle('fps-low', fps < 30);
        }
        frames = 0;
        lastSample = now;
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  private syncFpsBadge(): void {
    this.fpsBadge.style.display = this.save.showFps ? '' : 'none';
    this.fpsBadge.classList.toggle('hangar-offset', this.screen === 'hangar');
  }

  private buildEngineCallbacks(): EngineCallbacks {
    return {
      onHudUpdate: (snap) => {
        this.lastHud = snap;
        if (this.screen === 'hud') {
          this.updateHudDom(snap);
        }
      },
      onMissionEnd: (result) => {
        this.lastResult = result;
        this.newlyUnlockedShips = checkMedalShipUnlocks(this.save);
        this.screen = 'debrief';
        if (this.gamepadConnected) {
          this.padNavActive = true;
          this.padFocusKey = null;
        }
        this.render();
      },
      onBossWarning: (bossName, bossSubtitle) => {
        this.showBossWarning(bossName, bossSubtitle);
      },
      onCallout: (text, sx, sy, variant = 'gold') => {
        this.spawnCallout(text, sx, sy, variant);
      },
      onGamepadMenuAction: (action) => {
        this.handleGamepadMenuAction(action);
      },
    };
  }

  private stopPreMountGamepadPoll(): void {
    if (this.preMountGamepadRaf) {
      cancelAnimationFrame(this.preMountGamepadRaf);
      this.preMountGamepadRaf = 0;
    }
  }

  private startPreMountGamepadPoll(): void {
    if (this.preMountGamepadRaf || this.engine) return;
    const step = () => {
      if (this.engine) {
        this.preMountGamepadRaf = 0;
        return;
      }
      const gp = this.gamepad.poll();
      if (gp.connected) {
        if (gp.anyInput) this.audio.unlock();
        if (gp.pausePressed) this.handleGamepadMenuAction('pause');
        else if (gp.confirmPressed) this.handleGamepadMenuAction('confirm');
        else if (gp.backPressed) this.handleGamepadMenuAction('back');
        else if (gp.prevTabPressed) this.handleGamepadMenuAction('prevTab');
        else if (gp.nextTabPressed) this.handleGamepadMenuAction('nextTab');
        else if (gp.navUpPressed) this.handleGamepadMenuAction('navUp');
        else if (gp.navDownPressed) this.handleGamepadMenuAction('navDown');
        else if (gp.navLeftPressed) this.handleGamepadMenuAction('navLeft');
        else if (gp.navRightPressed) this.handleGamepadMenuAction('navRight');
      }
      this.preMountGamepadRaf = requestAnimationFrame(step);
    };
    this.preMountGamepadRaf = requestAnimationFrame(step);
  }

  private replaceCanvasElement(): void {
    if (this.canvas.parentElement) {
      const fresh = document.createElement('canvas');
      fresh.id = 'game-canvas';
      this.canvas.parentElement.replaceChild(fresh, this.canvas);
      this.canvas = fresh;
    }
  }

  private mountEngine(style: VisualStyle, replaceCanvas = true): void {
    const token = ++this.mountToken;
    document.body.dataset.theme = style;
    this.audio.setVisualStyle(style);
    const callbacks = this.buildEngineCallbacks();

    if (style === 'pixel') {
      this.stopPreMountGamepadPoll();
      this.pendingEngineLoad = null;
      if (this.engine) {
        this.engine.dispose();
        this.engine = null;
      }
      if (replaceCanvas) this.replaceCanvasElement();
      this.engine = new CanvasArcadeEngine(this.canvas, this.save, this.audio, callbacks, this.gamepad);
      this.engine.enterHangar(this.save.selectedShip, this.selectedStageId);
      return;
    }

    // Dynamically import Three.js + 3D engine only when 3D SCI-FI is requested
    if (!this.engine) {
      this.startPreMountGamepadPoll();
    }
    const loadPromise = import('../game/engine').then(({ SpaceForceEngine }) => {
      if (token !== this.mountToken) return;
      this.stopPreMountGamepadPoll();
      if (this.engine) {
        this.engine.dispose();
        this.engine = null;
      }
      if (replaceCanvas) this.replaceCanvasElement();
      this.engine = new SpaceForceEngine(this.canvas, this.save, this.audio, callbacks, this.gamepad);
      if (this.screen === 'hangar') {
        this.engine.enterHangar(this.save.selectedShip, this.selectedStageId);
      }
    });
    this.pendingEngineLoad = loadPromise.finally(() => {
      if (this.pendingEngineLoad === loadPromise) {
        this.pendingEngineLoad = null;
      }
    });
  }

  private switchVisualStyle(style: VisualStyle): void {
    if (this.save.visualStyle === style) return;
    this.audio.unlock();
    this.audio.playUiClick();
    this.save.visualStyle = style;
    persistSave(this.save);
    this.screen = 'hangar';
    this.mountEngine(style, true);
    this.render();
  }

  private getElementFocusKey(el: HTMLElement): string {
    if (el.id) return `#${el.id}`;
    if (el.dataset.style) return `style:${el.dataset.style}`;
    if (el.dataset.tab) return `tab:${el.dataset.tab}`;
    if (el.dataset.stage) return `stage:${el.dataset.stage}`;
    if (el.dataset.diff) return `diff:${el.dataset.diff}`;
    if (el.dataset.upgrade) return `upgrade:${el.dataset.upgrade}`;
    if (el.dataset.droneEquip) return `droneEquip:${el.dataset.droneEquip}`;
    if (el.dataset.droneBuy) return `droneBuy:${el.dataset.droneBuy}`;
    if (el.dataset.card) return `card:${el.dataset.card}`;
    if (el.dataset.previewShip) return `ship:${el.dataset.previewShip}`;
    return el.textContent?.trim().slice(0, 24) ?? 'item';
  }

  /**
   * Builds deterministic 2D navigation rows for the active screen so every single
   * interactive button across Top Bar, Hangar, Pause, and Debrief is 100% reachable.
   */
  private getNavRows(): HTMLElement[][] {
    if (this.screen === 'hud') return [];
    const rows: HTMLElement[][] = [];
    const pushRow = (els: Array<HTMLElement | null | undefined>) => {
      const valid = els.filter((el): el is HTMLElement => Boolean(el));
      if (valid.length > 0) rows.push(valid);
    };

    if (this.screen === 'paused') {
      pushRow([this.uiRoot.querySelector<HTMLElement>('#pause-control-toggle')]);
      pushRow([this.uiRoot.querySelector<HTMLElement>('#pause-sfx-toggle')]);
      pushRow([this.uiRoot.querySelector<HTMLElement>('#pause-music-toggle')]);
      pushRow([this.uiRoot.querySelector<HTMLElement>('#pause-voice-toggle')]);
      pushRow([this.uiRoot.querySelector<HTMLElement>('#pause-fps-toggle')]);
      pushRow([
        this.uiRoot.querySelector<HTMLElement>('#pause-abort'),
        this.uiRoot.querySelector<HTMLElement>('#pause-resume'),
      ]);
      return rows;
    }

    if (this.screen === 'debrief') {
      pushRow([
        this.uiRoot.querySelector<HTMLElement>('#debrief-hangar'),
        this.uiRoot.querySelector<HTMLElement>('#debrief-retry'),
        this.uiRoot.querySelector<HTMLElement>('#debrief-next'),
      ]);
      return rows;
    }

    // Hangar Row 0: Complete Top Bar (Style Switcher + Mouse Mode + SFX + Music)
    pushRow([
      this.uiRoot.querySelector<HTMLElement>('#btn-style-3d'),
      this.uiRoot.querySelector<HTMLElement>('#btn-style-pixel'),
      this.uiRoot.querySelector<HTMLElement>('#btn-control-mode'),
      this.uiRoot.querySelector<HTMLElement>('#btn-toggle-sfx'),
      this.uiRoot.querySelector<HTMLElement>('#btn-toggle-music'),
    ]);

    // Hangar Row 1: Command Deck Tabs
    pushRow(Array.from(this.uiRoot.querySelectorAll<HTMLElement>('[data-tab]')));

    // Hangar Body Rows
    if (this.activeTab === 'missions') {
      this.uiRoot.querySelectorAll<HTMLElement>('[data-stage]').forEach((el) => pushRow([el]));
      pushRow(Array.from(this.uiRoot.querySelectorAll<HTMLElement>('[data-diff]')));
    } else if (this.activeTab === 'hangar') {
      this.uiRoot.querySelectorAll<HTMLElement>('[data-upgrade]').forEach((el) => pushRow([el]));
      this.uiRoot.querySelectorAll<HTMLElement>('.drone-item').forEach((item) => {
        pushRow([
          item.querySelector<HTMLElement>('[data-drone-equip]'),
          item.querySelector<HTMLElement>('[data-drone-buy]'),
        ]);
      });
    } else if (this.activeTab === 'cards') {
      this.uiRoot.querySelectorAll<HTMLElement>('[data-card]').forEach((el) => pushRow([el]));
    } else if (this.activeTab === 'shipyard') {
      this.uiRoot.querySelectorAll<HTMLElement>('[data-preview-ship]').forEach((el) => pushRow([el]));
    }

    // Hangar Footer: Primary Launch CTA
    pushRow([this.uiRoot.querySelector<HTMLElement>('#btn-launch')]);
    return rows;
  }

  private findFocusPos(rows: HTMLElement[][]): { r: number; c: number; el: HTMLElement } | null {
    if (!this.padFocusKey) return null;
    for (let r = 0; r < rows.length; r++) {
      for (let c = 0; c < rows[r].length; c++) {
        if (this.getElementFocusKey(rows[r][c]) === this.padFocusKey) {
          return { r, c, el: rows[r][c] };
        }
      }
    }
    return null;
  }

  private getDefaultFocusElement(rows: HTMLElement[][]): HTMLElement | null {
    const flat = rows.flat();
    if (flat.length === 0) return null;
    if (this.screen === 'paused') {
      return flat.find((el) => el.id === 'pause-resume') ?? flat[0];
    }
    if (this.screen === 'debrief') {
      return flat.find((el) => el.id === 'debrief-next') ?? flat.find((el) => el.id === 'debrief-retry') ?? flat[0];
    }
    return flat.find((el) => el.id === 'btn-launch') ?? flat[0];
  }

  private applyPadFocus(scroll = true): void {
    this.uiRoot.querySelectorAll('.pad-focus').forEach((n) => n.classList.remove('pad-focus'));
    if (!this.padNavActive || this.screen === 'hud') return;

    const rows = this.getNavRows();
    const found = this.findFocusPos(rows);
    const target = found?.el ?? this.getDefaultFocusElement(rows);
    if (!target) return;

    this.padFocusKey = this.getElementFocusKey(target);
    target.classList.add('pad-focus');
    if (scroll) {
      target.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
    }

    if (target.dataset.previewShip) {
      this.engine?.setHangarPreview(target.dataset.previewShip as ShipId, this.selectedStageId);
    }
  }

  private movePadFocus(dir: 'up' | 'down' | 'left' | 'right'): void {
    const rows = this.getNavRows();
    if (rows.length === 0) return;

    this.padNavActive = true;
    const pos = this.findFocusPos(rows);
    if (!pos) {
      const def = this.getDefaultFocusElement(rows);
      if (def) this.padFocusKey = this.getElementFocusKey(def);
      this.applyPadFocus(true);
      this.audio.playUiClick();
      return;
    }

    let nextR = pos.r;
    let nextC = pos.c;

    if (dir === 'left' || dir === 'right') {
      const row = rows[pos.r];
      if (row.length > 1) {
        const step = dir === 'right' ? 1 : -1;
        nextC = (pos.c + step + row.length) % row.length;
      } else if (rows.length > 1) {
        // Single-item row: Left/Right steps cleanly to previous/next row
        const step = dir === 'right' ? 1 : -1;
        nextR = (pos.r + step + rows.length) % rows.length;
        nextC = 0;
      }
    } else {
      if (rows.length === 1) {
        // Single-row modal (e.g. Debrief): Up/Down also cycles cleanly across buttons
        const row = rows[0];
        const step = dir === 'down' ? 1 : -1;
        nextC = (pos.c + step + row.length) % row.length;
      } else {
        const step = dir === 'down' ? 1 : -1;
        nextR = (pos.r + step + rows.length) % rows.length;
        const prevRowLen = rows[pos.r].length;
        const nextRowLen = rows[nextR].length;
        // Preserve relative horizontal column when transitioning between multi-button rows
        nextC =
          prevRowLen > 1 && nextRowLen > 1
            ? Math.min(nextRowLen - 1, Math.round((pos.c / (prevRowLen - 1)) * (nextRowLen - 1)))
            : Math.min(nextRowLen - 1, pos.c);
      }
    }

    const nextEl = rows[nextR][nextC];
    this.padFocusKey = this.getElementFocusKey(nextEl);
    this.applyPadFocus(true);
    this.audio.playUiClick();
  }

  private activatePadFocus(): void {
    const rows = this.getNavRows();
    if (rows.length === 0) return;

    this.padNavActive = true;
    const found = this.findFocusPos(rows);
    const target = found?.el ?? this.getDefaultFocusElement(rows);
    if (!target) return;

    this.padFocusKey = this.getElementFocusKey(target);

    if (target.dataset.previewShip) {
      const innerBtn = target.querySelector<HTMLButtonElement>('[data-select-ship]');
      if (innerBtn && !innerBtn.disabled) {
        innerBtn.click();
      } else {
        target.click();
      }
      return;
    }

    if (target instanceof HTMLButtonElement && target.disabled) {
      return;
    }
    target.click();
  }

  private handleGamepadMenuAction(action: GamepadMenuAction): void {
    if (this.screen === 'hud') {
      if (action === 'pause') this.togglePause(true);
      return;
    }

    if (action === 'navUp') {
      this.movePadFocus('up');
      return;
    }
    if (action === 'navDown') {
      this.movePadFocus('down');
      return;
    }
    if (action === 'navLeft') {
      this.movePadFocus('left');
      return;
    }
    if (action === 'navRight') {
      this.movePadFocus('right');
      return;
    }

    if (this.screen === 'paused') {
      if (action === 'pause' || action === 'back') this.togglePause(false);
      else if (action === 'confirm') this.activatePadFocus();
      return;
    }

    if (this.screen === 'debrief') {
      if (action === 'confirm') this.activatePadFocus();
      else if (action === 'pause') this.launchMission();
      else if (action === 'back') this.returnToHangar('hangar');
      return;
    }

    // Hangar shortcuts + universal activation
    const tabs: HangarTab[] = ['missions', 'hangar', 'cards', 'shipyard'];
    if (action === 'prevTab' || action === 'nextTab') {
      this.padNavActive = true;
      this.audio.playUiClick();
      const idx = tabs.indexOf(this.activeTab);
      const next = (idx + (action === 'nextTab' ? 1 : tabs.length - 1)) % tabs.length;
      this.activeTab = tabs[next];
      this.padFocusKey = `tab:${this.activeTab}`;
      this.engine?.setHangarPreview(this.save.selectedShip, this.selectedStageId);
      this.render();
    } else if (action === 'confirm') {
      this.activatePadFocus();
    } else if (action === 'pause') {
      this.launchMission();
    } else if (action === 'back') {
      this.padNavActive = true;
      this.padFocusKey = '#btn-launch';
      this.applyPadFocus(true);
      this.audio.playUiClick();
    }
  }

  private spawnCallout(text: string, x: number, y: number, variant: string): void {
    const el = document.createElement('div');
    el.className = `world-callout ${variant}`;
    el.textContent = text;
    el.style.left = `${Math.max(80, Math.min(window.innerWidth - 80, x))}px`;
    el.style.top = `${Math.max(70, Math.min(window.innerHeight - 90, y))}px`;
    this.fxLayer.appendChild(el);
    window.setTimeout(() => el.remove(), 1160);
  }

  private showBossWarning(name: string, subtitle: string): void {
    if (this.warningTimer !== null) clearTimeout(this.warningTimer);
    const existing = this.fxLayer.querySelector('.boss-warning-banner');
    if (existing) existing.remove();

    const banner = document.createElement('div');
    banner.className = 'boss-warning-banner';
    banner.innerHTML = `
      <div class="boss-warning-kicker">WARNING · CAPITAL HOSTILE DETECTED</div>
      <div class="boss-warning-title">${name}</div>
      <div class="boss-warning-sub">${subtitle}</div>
    `;
    this.fxLayer.appendChild(banner);
    this.warningTimer = window.setTimeout(() => {
      banner.remove();
      this.warningTimer = null;
    }, 2400);
  }

  private launchMission(): void {
    this.audio.unlock();
    this.audio.playUiClick();
    if (!isStageUnlocked(this.save, this.selectedStageId)) return;
    const isEndless = this.selectedStageId === ENDLESS_STAGE_ID;
    if (isEndless || !isDifficultyUnlocked(this.save, this.selectedStageId, this.selectedDifficulty)) {
      this.selectedDifficulty = 'normal';
    }
    this.screen = 'hud';
    this.render();
    const startNow = () => {
      if (this.screen === 'hud') {
        this.engine?.startMission(this.selectedStageId, this.selectedDifficulty, this.save);
      }
    };
    if (this.pendingEngineLoad) {
      void this.pendingEngineLoad.then(startNow);
    } else {
      startNow();
    }
  }

  private togglePause(pause: boolean): void {
    this.audio.playUiClick();
    this.engine?.setPaused(pause);
    this.screen = pause ? 'paused' : 'hud';
    if (pause && this.gamepadConnected) {
      this.padNavActive = true;
      this.padFocusKey = '#pause-resume';
    }
    this.render();
    if (!pause && this.lastHud) {
      this.updateHudDom(this.lastHud);
    }
  }

  private returnToHangar(tab: HangarTab = 'missions'): void {
    this.audio.playUiClick();
    this.activeTab = tab;
    this.screen = 'hangar';
    if (this.gamepadConnected) {
      this.padNavActive = true;
      this.padFocusKey = `tab:${tab}`;
    }
    this.engine?.enterHangar(this.save.selectedShip, this.selectedStageId);
    this.render();
  }

  private render(): void {
    if (this.screen === 'hangar') {
      this.renderHangar();
    } else if (this.screen === 'hud') {
      this.renderHudShell();
      if (this.lastHud) this.updateHudDom(this.lastHud);
    } else if (this.screen === 'paused') {
      this.renderHudShell();
      if (this.lastHud) this.updateHudDom(this.lastHud);
      this.appendPauseModal();
    } else if (this.screen === 'debrief') {
      this.renderDebrief();
    }
    this.syncFpsBadge();
    this.syncGamepadFocusUi();
    if (this.gamepadConnected && this.padNavActive) {
      this.applyPadFocus(false);
    }
  }

  private renderHangar(): void {
    const totalMedals = getTotalMedals(this.save);
    const maxMedals = STAGES.length * 12;
    const activeShip = getShipDef(this.save.selectedShip);
    const stats = computePlayerStats(this.save);
    const stageDef = getStageDef(this.selectedStageId);
    const isEndlessSelected = this.selectedStageId === ENDLESS_STAGE_ID;
    const style = this.save.visualStyle;
    const editionLabel =
      style === 'pixel' ? 'Retro 32-Bit Pixel Art' : '3D Orbital Arcade Strike';

    const deckTitle =
      this.activeTab === 'missions'
        ? 'MISSION SELECT'
        : this.activeTab === 'hangar'
          ? 'HANGAR DECK'
          : this.activeTab === 'cards'
            ? 'PILOT CARDS'
            : 'SHIPYARD BAY';

    const armorBars = Math.min(6, Math.max(1, Math.round(activeShip.hullMult * 4)));
    const speedBars = Math.min(6, Math.max(1, Math.round(activeShip.speedMult * 4)));
    const fireBars = Math.min(6, Math.max(1, Math.round(activeShip.damageMult * activeShip.fireRateMult * 4)));
    const makeSpecSegs = (filled: number) =>
      Array.from({ length: 6 }, (_, i) => `<span class="spec-seg ${i < filled ? 'filled' : ''}"></span>`).join('');

    this.uiRoot.innerHTML = `
      <div class="hangar-shell">
        <header class="topbar">
          <div class="brand-lockup">
            <div class="brand-emblem" aria-hidden="true">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M12 2L15 9L22 12L15 15L12 22L9 15L2 12L9 9L12 2Z" />
              </svg>
            </div>
            <div>
              <h1 class="brand-title">SPACE FORCE</h1>
              <div class="brand-sub">${editionLabel}</div>
            </div>
          </div>

          <div class="style-switcher" role="group" aria-label="Visual Engine Style">
            <button class="style-pill ${style === '3d' ? 'active' : ''}" data-style="3d" id="btn-style-3d">3D SCI-FI</button>
            <button class="style-pill ${style === 'pixel' ? 'active' : ''}" data-style="pixel" id="btn-style-pixel">PIXEL 32-BIT</button>
          </div>

          <div class="topbar-stats">
            ${
              this.gamepadConnected
                ? `<div id="gamepad-chip" class="stat-chip gamepad-chip ${this.windowFocused ? '' : 'needs-focus'}" title="${this.windowFocused ? 'Controller Connected' : `${this.gamepadName || 'Controller'} detected — click inside the game window so your browser sends controller input`}"><span class="pad-dot"></span><span class="gamepad-chip-label">${this.windowFocused ? (this.gamepadName || 'GAMEPAD') : 'CLICK TO FOCUS'}</span></div>`
                : ''
            }
            <div class="stat-chip" title="Collected Stars">
              <span>★</span>
              <span class="star-val">${this.save.stars.toLocaleString()}</span>
            </div>
            <div class="stat-chip" title="Total Stage Medals">
              <span>◆</span>
              <span class="medal-val">${totalMedals} / ${maxMedals}</span>
            </div>
            <button id="btn-control-mode" class="icon-btn" title="Switch mouse steering mode">
              ${this.save.controlMode === 'follow' ? 'MOUSE: FOLLOW' : 'MOUSE: DRAG'}
            </button>
            <button id="btn-toggle-sfx" class="icon-btn ${this.save.soundEnabled ? 'active' : ''}">
              SFX ${this.save.soundEnabled ? 'ON' : 'OFF'}
            </button>
            <button id="btn-toggle-music" class="icon-btn ${this.save.musicEnabled ? 'active' : ''}">
              MUSIC ${this.save.musicEnabled ? 'ON' : 'OFF'}
            </button>
          </div>
        </header>

        <main class="hangar-main">
          <section class="viewport-caption">
            <div class="spec-header">
              <span>SHIP SPECIFICATION</span>
              <span class="deck-leds" aria-hidden="true"><i class="led green"></i><i class="led amber"></i></span>
            </div>
            <div class="viewport-caption-tag">${activeShip.codename} · READY</div>
            <div class="viewport-caption-name">${activeShip.name}</div>
            <div class="spec-bars">
              <div class="spec-bar-row"><span class="spec-lbl">ARMOR</span><span class="spec-segs">${makeSpecSegs(armorBars)}</span></div>
              <div class="spec-bar-row"><span class="spec-lbl">SPEED</span><span class="spec-segs">${makeSpecSegs(speedBars)}</span></div>
              <div class="spec-bar-row"><span class="spec-lbl">FIREPWR</span><span class="spec-segs">${makeSpecSegs(fireBars)}</span></div>
            </div>
            <div class="viewport-caption-meta">
              Hull ${stats.maxHp} · ${stats.mainBarrels}x Plasma · Shield ${stats.shieldCharges} · Laser ${stats.laserCharges} · Bomb ${stats.bombCharges}
              ${
                this.save.equippedDrones.length > 0
                  ? ` · Wingmen: ${this.save.equippedDrones.map((id) => getDroneDef(id).name.split(' ')[0]).join(' + ')}`
                  : ''
              }
            </div>
            <div class="controls-hint-row">
              ${
                this.gamepadConnected
                  ? `
                    <span><span class="keycap">L-STICK</span> / <span class="keycap">D-PAD</span> Fly</span>
                    <span><span class="keycap">AUTO</span> Fire</span>
                    <span><span class="keycap">LB/A</span> Shield</span>
                    <span><span class="keycap">RB/X</span> Laser</span>
                    <span><span class="keycap">RT/B</span> Bomb</span>
                    ${stats.afterburnerLevel > 0 ? `<span><span class="keycap">LT/Y</span> Dash</span>` : ''}
                    <span><span class="keycap">START</span> Pause</span>
                  `
                  : `
                    <span><span class="keycap">MOUSE</span> / <span class="keycap">WASD</span> / <span class="keycap">PAD</span> Fly</span>
                    <span><span class="keycap">AUTO</span> Fire</span>
                    <span><span class="keycap">1</span> Shield</span>
                    <span><span class="keycap">2</span> Laser</span>
                    <span><span class="keycap">3</span> Bomb</span>
                    ${stats.afterburnerLevel > 0 ? `<span><span class="keycap">SHIFT</span> Dash</span>` : ''}
                    <span><span class="keycap">P</span> Pause</span>
                  `
              }
            </div>
          </section>

          <aside class="command-panel">
            <nav class="panel-tabs">
              <button class="tab-btn ${this.activeTab === 'missions' ? 'active' : ''}" data-tab="missions">MISSIONS</button>
              <button class="tab-btn ${this.activeTab === 'hangar' ? 'active' : ''}" data-tab="hangar">HANGAR</button>
              <button class="tab-btn ${this.activeTab === 'cards' ? 'active' : ''}" data-tab="cards">CARDS</button>
              <button class="tab-btn ${this.activeTab === 'shipyard' ? 'active' : ''}" data-tab="shipyard">SHIPYARD</button>
            </nav>

            <div class="deck-header-bar">
              <span class="deck-leds" aria-hidden="true"><i class="led green"></i></span>
              <span class="deck-title-pill">${deckTitle}</span>
              <span class="deck-leds" aria-hidden="true"><i class="led amber"></i><i class="led red"></i></span>
            </div>

            <div class="panel-body" id="panel-body">
              ${
                this.activeTab === 'missions'
                  ? this.buildMissionsHtml()
                  : this.activeTab === 'hangar'
                    ? this.buildHangarHtml()
                    : this.activeTab === 'cards'
                      ? this.buildCardsHtml()
                      : this.buildShipyardHtml()
              }
            </div>

            <div class="panel-footer">
              <button id="btn-launch" class="launch-btn" ${isStageUnlocked(this.save, this.selectedStageId) ? '' : 'disabled'}>
                <span class="launch-main">${
                  isEndlessSelected
                    ? 'LAUNCH · ENDLESS SURVIVAL'
                    : `LAUNCH · ${stageDef.code} (${this.selectedDifficulty.toUpperCase()})`
                }</span>
                <span class="launch-sub">${isEndlessSelected ? 'INFINITE BOSS RUSH' : 'READY TO SORTIE'}</span>
              </button>
              <div class="panel-pad-hint">
                ${
                  this.gamepadConnected
                    ? `<span><b>D-PAD / STICK</b> Move</span><span><b>LB/RB</b> Tabs</span><span><b>A</b> Select</span><span><b>B</b> Launch</span><span><b>START</b> Fly</span>`
                    : `<span><b>AUTO-FIRE</b> On</span><span><b>CONTROLLER</b> Plug in &amp; press any button</span>`
                }
              </div>
            </div>
          </aside>
        </main>
      </div>
    `;

    this.bindHangarEvents();
  }

  private buildEndlessLeaderboardHtml(): string {
    const scores = this.save.endlessScores;
    if (scores.length === 0) {
      return `
        <div class="endless-board">
          <div class="endless-board-head">
            <span>ENDLESS LEADERBOARD · TOP 5</span>
            <span>BEST WAVE: ${this.save.endlessBestWave}</span>
          </div>
          <div class="endless-empty">No survival runs recorded yet. Launch Endless Survival to set your first record!</div>
        </div>
      `;
    }

    return `
      <div class="endless-board">
        <div class="endless-board-head">
          <span>ENDLESS LEADERBOARD · TOP 5</span>
          <span>BEST WAVE: ${this.save.endlessBestWave}</span>
        </div>
        ${scores
          .map(
            (entry, idx) => `
          <div class="endless-row">
            <span class="endless-rank">#${idx + 1}</span>
            <span class="endless-score">${entry.score.toLocaleString()}</span>
            <span class="endless-wave">W${entry.wave}</span>
            <span class="endless-ship">${getShipDef(entry.shipId).codename}</span>
          </div>
        `
          )
          .join('')}
      </div>
    `;
  }

  private buildMissionsHtml(): string {
    const totalMedals = getTotalMedals(this.save);
    const topEndlessScore = this.save.endlessScores[0]?.score ?? 0;
    const endlessSelected = this.selectedStageId === ENDLESS_STAGE_ID;

    const stageCards = STAGES.map((stage) => {
      const unlocked = isStageUnlocked(this.save, stage.id);
      const selected = stage.id === this.selectedStageId;
      const diffMedals = this.save.stageMedals[stage.id][this.selectedDifficulty];
      const dots = [
        { k: '70%', ok: diffMedals.destroy70 },
        { k: '100', ok: diffMedals.destroy100 },
        { k: 'RES', ok: diffMedals.rescueAll },
        { k: '0HP', ok: diffMedals.untouched },
      ];
      return `
        <button class="stage-card ${selected ? 'selected' : ''} ${unlocked ? '' : 'locked'}" data-stage="${stage.id}">
          <div class="stage-card-head">
            <span class="stage-code">${stage.code} · ${stage.sector}</span>
            <span class="boss-tag">${unlocked ? `BOSS: ${stage.bossName}` : `NEED ${stage.requiredMedals} MEDALS (${totalMedals}/${stage.requiredMedals})`}</span>
          </div>
          <div class="stage-name">${stage.name}</div>
          <div class="stage-desc">${stage.description}</div>
          <div class="stage-medal-strip">
            <div class="medal-dots">
              ${dots
                .map(
                  (d) =>
                    `<span class="medal-dot ${d.ok ? 'earned' : ''}" title="${d.k}">${d.ok ? '★' : '·'}</span>`
                )
                .join('')}
            </div>
            <span class="boss-tag">${countMedals(diffMedals)} / 4 MEDALS (${this.selectedDifficulty.toUpperCase()})</span>
          </div>
        </button>
      `;
    }).join('');

    const endlessCard = `
      <button class="stage-card endless-card ${endlessSelected ? 'selected' : ''}" data-stage="${ENDLESS_STAGE_ID}">
        <div class="stage-card-head">
          <span class="stage-code">∞ ${ENDLESS_STAGE_DEF.code} · ${ENDLESS_STAGE_DEF.sector}</span>
          <span class="boss-tag">BOSS RUSH EVERY 3RD WAVE</span>
        </div>
        <div class="stage-name">${ENDLESS_STAGE_DEF.name}</div>
        <div class="stage-desc">${ENDLESS_STAGE_DEF.description}</div>
        <div class="stage-medal-strip">
          <span class="boss-tag endless-stat-tag">BEST WAVE: ${this.save.endlessBestWave}</span>
          <span class="boss-tag endless-stat-tag">TOP SCORE: ${topEndlessScore.toLocaleString()}</span>
        </div>
      </button>
    `;

    if (endlessSelected) {
      return `
        ${endlessCard}
        ${this.buildEndlessLeaderboardHtml()}
        ${stageCards}
      `;
    }

    const diffButtons = DIFFICULTIES.map((d) => {
      const unlocked = isDifficultyUnlocked(this.save, this.selectedStageId, d.id);
      const selected = this.selectedDifficulty === d.id;
      return `
        <button class="diff-btn ${selected ? 'selected' : ''}" data-diff="${d.id}" ${unlocked ? '' : 'disabled'}>
          <span>${d.label}</span>
          <span class="diff-mult">${unlocked ? `${d.starMult}x ★` : 'LOCKED'}</span>
        </button>
      `;
    }).join('');

    const curMedals = this.save.stageMedals[this.selectedStageId][this.selectedDifficulty];
    return `
      ${stageCards}
      ${endlessCard}
      <div class="diff-row">${diffButtons}</div>
      <div class="medal-legend">
        <div class="medal-legend-item ${curMedals.destroy70 ? 'earned' : ''}">${curMedals.destroy70 ? '★' : '○'} 70% Enemies Destroyed</div>
        <div class="medal-legend-item ${curMedals.destroy100 ? 'earned' : ''}">${curMedals.destroy100 ? '★' : '○'} 100% Enemies Destroyed</div>
        <div class="medal-legend-item ${curMedals.rescueAll ? 'earned' : ''}">${curMedals.rescueAll ? '★' : '○'} All Astronauts Rescued</div>
        <div class="medal-legend-item ${curMedals.untouched ? 'earned' : ''}">${curMedals.untouched ? '★' : '○'} Stay Untouched</div>
      </div>
    `;
  }

  private buildCardsHtml(): string {
    const unlockedCount = this.save.unlockedCards.length;
    const summary = `
      <div class="cards-summary">
        <div class="cards-summary-title">${unlockedCount} / ${PILOT_CARDS.length} PILOT CARDS COLLECTED</div>
        <div class="cards-summary-sub">Always active on every ship once unlocked (no equipping needed) · Awarded by Sector Bosses &amp; rare Elite/Boss Rush drops.</div>
      </div>
    `;

    const list = PILOT_CARDS.map((c) => {
      const unlocked = this.save.unlockedCards.includes(c.id);
      const rarityClass = `rarity-${c.rarity.toLowerCase()}`;
      return `
        <button
          type="button"
          class="card-item ${unlocked ? 'unlocked' : 'locked'}"
          data-card="${c.id}"
          style="--card-accent: ${c.accent}"
        >
          <div class="card-item-head">
            <div class="card-title-group">
              <span class="card-rarity ${rarityClass}">${c.rarity}</span>
              <span class="card-name">${unlocked ? c.name : 'CLASSIFIED CARD'}</span>
            </div>
            <span class="card-bonus-pill">${unlocked ? `ACTIVE · ${c.shortBonus}` : 'LOCKED'}</span>
          </div>
          <div class="card-desc">
            ${
              unlocked
                ? c.description
                : 'Defeat Sector Bosses or collect glowing gold Card drops from Elites & Boss Rush to unlock permanently.'
            }
          </div>
        </button>
      `;
    }).join('');

    return `${summary}${list}`;
  }

  private buildHangarHtml(): string {
    const upgradesHtml = UPGRADES.map((u) => {
      const lvl = this.save.upgrades[u.key];
      const maxed = lvl >= u.maxLevel;
      const cost = getUpgradeCost(u, lvl);
      const affordable = this.save.stars >= cost;
      const tone = UPGRADE_TONE[u.key];
      const segs = Array.from({ length: u.maxLevel }, (_, idx) =>
        `<span class="level-seg ${idx < lvl ? 'filled' : ''}"></span>`
      ).join('');

      return `
        <div class="upgrade-item" data-tone="${tone}">
          <div class="upgrade-top">
            <div class="upgrade-head-left">
              <div class="upgrade-icon-box" aria-hidden="true">${PIXEL_UPGRADE_ICONS[u.key]}</div>
              <div>
                <div class="upgrade-name">${u.name}</div>
                <div class="upgrade-stat">${u.formatStat(lvl)}</div>
                <div class="upgrade-desc">${u.shortDesc}</div>
              </div>
            </div>
            <button
              class="upgrade-buy-btn ${maxed ? 'maxed' : ''}"
              data-upgrade="${u.key}"
              data-tone="${tone}"
              ${maxed || !affordable ? 'disabled' : ''}
            >
              ${maxed ? 'MAXED' : `★ ${cost}`}
            </button>
          </div>
          <div class="level-bars">${segs}</div>
        </div>
      `;
    }).join('');

    const dronesHtml = DRONES.map((d) => {
      const lvl = this.save.drones[d.id] ?? 0;
      const owned = lvl > 0;
      const equipped = this.save.equippedDrones.includes(d.id);
      const nextCost = getDroneNextCost(this.save, d.id);
      const maxed = nextCost === null;
      const affordable = nextCost !== null && this.save.stars >= nextCost;
      const tone = d.id === 'aegis' ? 'emerald' : 'amber';
      const segs = Array.from({ length: d.maxLevel }, (_, idx) =>
        `<span class="level-seg ${idx < lvl ? 'filled' : ''}"></span>`
      ).join('');

      return `
        <div class="upgrade-item drone-item ${equipped ? 'drone-equipped' : ''}" data-tone="${tone}" style="--drone-accent: ${d.accent}">
          <div class="upgrade-top">
            <div class="upgrade-head-left">
              <div class="upgrade-icon-box drone-icon-box" aria-hidden="true">${PIXEL_DRONE_ICONS[d.id]}</div>
              <div>
                <div class="upgrade-name">${d.name}</div>
                <div class="upgrade-stat">${d.role} · ${d.formatStat(lvl)}</div>
                <div class="upgrade-desc">${d.description}</div>
              </div>
            </div>
            <div class="drone-actions">
              ${
                owned
                  ? `<button class="drone-equip-btn ${equipped ? 'equipped' : ''}" data-drone-equip="${d.id}">${equipped ? 'EQUIPPED' : 'EQUIP'}</button>`
                  : ''
              }
              <button
                class="upgrade-buy-btn ${maxed ? 'maxed' : ''}"
                data-drone-buy="${d.id}"
                data-tone="${tone}"
                ${maxed || !affordable ? 'disabled' : ''}
              >
                ${maxed ? 'MAXED' : owned ? `LV.${lvl + 1} ★ ${nextCost}` : `★ ${nextCost}`}
              </button>
            </div>
          </div>
          <div class="level-bars">${segs}</div>
        </div>
      `;
    }).join('');

    const maxDroneSlots = getMaxDroneSlots(this.save);
    return `
      ${upgradesHtml}
      <div class="hangar-section-head">
        <span>WINGMAN DRONES</span>
        <span class="drone-slot-pill">${this.save.equippedDrones.length} / ${maxDroneSlots} EQUIPPED</span>
      </div>
      ${dronesHtml}
    `;
  }

  private buildShipyardHtml(): string {
    const totalMedals = getTotalMedals(this.save);
    return SHIPS.map((ship) => {
      const unlocked = this.save.unlockedShips.includes(ship.id);
      const equipped = this.save.selectedShip === ship.id;
      const canUnlockMedal = totalMedals >= ship.medalUnlock;
      const canBuyStars = this.save.stars >= ship.starCost;

      let actionText = 'EQUIP';
      let actionClass = '';
      let actionDisabled = false;
      if (equipped) {
        actionText = 'EQUIPPED';
        actionClass = 'equipped';
      } else if (!unlocked) {
        if (canUnlockMedal) {
          actionText = 'CLAIM (MEDALS)';
          actionClass = 'buy';
        } else {
          actionText = `UNLOCK ★ ${ship.starCost} · OR ${ship.medalUnlock} MEDALS`;
          actionClass = 'buy';
          actionDisabled = !canBuyStars;
        }
      }

      return `
        <div class="ship-card ${equipped ? 'selected' : ''}" data-preview-ship="${ship.id}">
          <div class="ship-card-head">
            <div>
              <div class="ship-name">${ship.name}</div>
              <div class="ship-role">${ship.role}${ship.maxDrones > 2 ? ` · ${ship.maxDrones} DRONE SLOTS` : ''}</div>
            </div>
            <button class="ship-action-btn ${actionClass}" data-select-ship="${ship.id}" ${actionDisabled ? 'disabled' : ''}>
              ${actionText}
            </button>
          </div>
          <div class="upgrade-desc">${ship.description}</div>
          <div class="ship-stats-grid">
            <div class="ship-stat-box">
              <div class="ship-stat-lbl">Hull</div>
              <div class="ship-stat-val">${Math.round(ship.hullMult * 100)}%</div>
            </div>
            <div class="ship-stat-box">
              <div class="ship-stat-lbl">Speed</div>
              <div class="ship-stat-val">${Math.round(ship.speedMult * 100)}%</div>
            </div>
            <div class="ship-stat-box">
              <div class="ship-stat-lbl">Firepower</div>
              <div class="ship-stat-val">${Math.round(ship.damageMult * ship.fireRateMult * 100)}%</div>
            </div>
          </div>
        </div>
      `;
    }).join('');
  }

  private bindHangarEvents(): void {
    this.uiRoot.querySelector('#btn-launch')?.addEventListener('click', () => this.launchMission());

    this.uiRoot.querySelectorAll<HTMLButtonElement>('[data-style]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.switchVisualStyle(btn.dataset.style as VisualStyle);
      });
    });

    this.uiRoot.querySelector('#btn-control-mode')?.addEventListener('click', () => {
      this.audio.unlock();
      this.audio.playUiClick();
      this.save.controlMode = this.save.controlMode === 'follow' ? 'drag' : 'follow';
      this.engine?.setControlMode(this.save.controlMode);
      persistSave(this.save);
      this.renderHangar();
    });

    this.uiRoot.querySelector('#btn-toggle-sfx')?.addEventListener('click', () => {
      this.audio.unlock();
      this.save.soundEnabled = !this.save.soundEnabled;
      this.audio.setSettings(this.save.soundEnabled, this.save.musicEnabled);
      persistSave(this.save);
      if (this.save.soundEnabled) this.audio.playUiClick();
      this.renderHangar();
    });

    this.uiRoot.querySelector('#btn-toggle-music')?.addEventListener('click', () => {
      this.audio.unlock();
      this.save.musicEnabled = !this.save.musicEnabled;
      this.audio.setSettings(this.save.soundEnabled, this.save.musicEnabled);
      persistSave(this.save);
      this.audio.playUiClick();
      this.renderHangar();
    });

    this.uiRoot.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.audio.unlock();
        this.audio.playUiClick();
        this.activeTab = btn.dataset.tab as HangarTab;
        this.engine?.setHangarPreview(this.save.selectedShip, this.selectedStageId);
        this.renderHangar();
      });
    });

    this.uiRoot.querySelectorAll<HTMLButtonElement>('[data-stage]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.audio.unlock();
        this.audio.playUiClick();
        const sid = Number(btn.dataset.stage);
        this.selectedStageId = sid;
        if (!isDifficultyUnlocked(this.save, sid, this.selectedDifficulty)) {
          this.selectedDifficulty = 'normal';
        }
        this.engine?.setHangarPreview(this.save.selectedShip, this.selectedStageId);
        this.renderHangar();
      });
    });

    this.uiRoot.querySelectorAll<HTMLButtonElement>('[data-diff]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.audio.unlock();
        this.audio.playUiClick();
        this.selectedDifficulty = btn.dataset.diff as DifficultyId;
        this.renderHangar();
      });
    });

    this.uiRoot.querySelectorAll<HTMLButtonElement>('[data-upgrade]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.audio.unlock();
        const key = btn.dataset.upgrade as UpgradeKey;
        if (buyUpgrade(this.save, key)) {
          this.audio.playUpgradeBuy();
          this.renderHangar();
        }
      });
    });

    this.uiRoot.querySelectorAll<HTMLButtonElement>('[data-drone-buy]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.audio.unlock();
        const id = btn.dataset.droneBuy as DroneId;
        if (buyDroneLevel(this.save, id)) {
          this.audio.playUpgradeBuy();
          this.engine?.syncDrones(this.save);
          this.renderHangar();
        }
      });
    });

    this.uiRoot.querySelectorAll<HTMLButtonElement>('[data-drone-equip]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.audio.unlock();
        const id = btn.dataset.droneEquip as DroneId;
        const res = toggleDroneEquip(this.save, id);
        if (res !== 'locked') {
          this.audio.playUiClick();
          this.engine?.syncDrones(this.save);
          this.renderHangar();
        }
      });
    });

    this.uiRoot.querySelectorAll<HTMLElement>('[data-preview-ship]').forEach((card) => {
      card.addEventListener('click', () => {
        this.audio.unlock();
        const sid = card.dataset.previewShip as ShipId;
        this.engine?.setHangarPreview(sid, this.selectedStageId);
      });
    });

    this.uiRoot.querySelectorAll<HTMLButtonElement>('[data-select-ship]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.audio.unlock();
        const sid = btn.dataset.selectShip as ShipId;
        const res = unlockOrSelectShip(this.save, sid);
        if (res === 'unlocked') this.audio.playUpgradeBuy();
        else if (res === 'selected') this.audio.playUiClick();
        this.engine?.setHangarPreview(this.save.selectedShip, this.selectedStageId);
        this.engine?.syncDrones(this.save);
        this.renderHangar();
      });
    });

    if (this.gamepadConnected && this.padNavActive) {
      this.applyPadFocus(false);
    }
  }

  private renderHudShell(): void {
    const isPixel = this.save.visualStyle === 'pixel';
    const hasDash = (this.save.upgrades.afterburner ?? 0) > 0;
    const shieldSvg = isPixel
      ? PIXEL_UPGRADE_ICONS.shield
      : `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#38bdf8" stroke-width="2"><path d="M12 2L4 5v6c0 5.5 3.4 10.6 8 12 4.6-1.4 8-6.5 8-12V5l-8-3z"/></svg>`;
    const laserSvg = isPixel
      ? PIXEL_UPGRADE_ICONS.laser
      : `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#f43f5e" stroke-width="2"><path d="M13 2L3 14h7l-1 8 10-12h-7l1-8z"/></svg>`;
    const bombSvg = isPixel
      ? PIXEL_UPGRADE_ICONS.megaBomb
      : `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#facc15" stroke-width="2"><circle cx="12" cy="13" r="7"/><path d="M12 6V2M17 7l2-2M7 7L5 5"/></svg>`;
    const dashSvg = isPixel
      ? PIXEL_UPGRADE_ICONS.afterburner
      : `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#67e8f9" stroke-width="2"><path d="M12 2l5 10h-3l2 10-7-11h3L12 2z"/></svg>`;

    this.uiRoot.innerHTML = `
      <div class="hud-shell">
        <div class="hud-top">
          <div class="hud-panel hud-left">
            <div class="hud-score-row">
              <span class="hud-label" id="hud-stage">SECTOR 01</span>
              <span class="hud-score" id="hud-score">0</span>
            </div>
            <div class="hull-bar-track">
              <div class="hull-bar-fill" id="hud-hull-fill" style="width: 100%"></div>
            </div>
            <div class="hud-score-row">
              <span class="hud-label" id="hud-hull-text">HULL 100 / 100</span>
              <span class="overdrive-tag" id="hud-overdrive"></span>
            </div>
            <div class="stage-progress-track">
              <div class="stage-progress-fill" id="hud-progress-fill" style="width: 0%"></div>
            </div>
            <div class="hud-chain-graze" id="hud-chain-graze">
              <div class="hud-mini-meter" id="hud-chain-box">
                <span class="hud-mini-lbl" id="hud-chain-text">CHAIN 0 · 1.0x</span>
                <div class="hud-mini-track">
                  <div class="hud-mini-fill chain-fill" id="hud-chain-fill" style="width: 0%"></div>
                </div>
              </div>
              <div class="hud-mini-meter" id="hud-graze-box">
                <span class="hud-mini-lbl" id="hud-graze-text">GRAZE 0</span>
                <div class="hud-mini-track">
                  <div class="hud-mini-fill graze-fill" id="hud-graze-fill" style="width: 0%"></div>
                </div>
              </div>
            </div>
          </div>

          <div class="boss-hud" id="hud-boss" style="display: none">
            <div class="boss-hud-name" id="hud-boss-name">BOSS</div>
            <div class="boss-hp-track">
              <div class="boss-hp-fill" id="hud-boss-fill" style="width: 100%"></div>
            </div>
          </div>

          <div class="hud-right">
            <div class="hud-panel hud-metrics">
              <div class="hud-metric-line stars" id="hud-stars">★ 0</div>
              <div class="hud-metric-line rescue" id="hud-rescue">RESCUED 0 / 0</div>
              <div class="hud-metric-line kills" id="hud-kills">DESTROYED 0%</div>
            </div>
            <button class="icon-btn" id="hud-pause-btn" title="Pause (P / Esc)">PAUSE</button>
          </div>
        </div>

        <div class="hud-bottom">
          <div class="powerup-bar">
            <button class="powerup-btn" id="btn-ability-shield" title="Energy Shield (1 / Q / LB / A)">
              <span class="powerup-key">${this.gamepadConnected ? 'LB' : '1'}</span>
              <span class="powerup-count" id="count-shield">1</span>
              ${shieldSvg}
              <span class="powerup-label">Shield</span>
              <div class="powerup-active-bar" id="bar-shield" style="width: 0%"></div>
            </button>

            <button class="powerup-btn" id="btn-ability-laser" title="Orbital Laser (2 / E / RB / X)">
              <span class="powerup-key">${this.gamepadConnected ? 'RB' : '2'}</span>
              <span class="powerup-count" id="count-laser">1</span>
              ${laserSvg}
              <span class="powerup-label">Laser</span>
              <div class="powerup-active-bar" id="bar-laser" style="width: 0%"></div>
            </button>

            <button class="powerup-btn" id="btn-ability-bomb" title="Mega Bomb (3 / R / RT / B)">
              <span class="powerup-key">${this.gamepadConnected ? 'RT' : '3'}</span>
              <span class="powerup-count" id="count-bomb">1</span>
              ${bombSvg}
              <span class="powerup-label">Bomb</span>
            </button>

            <button class="powerup-btn" id="btn-ability-dash" style="display: ${hasDash ? '' : 'none'}" title="Afterburner Dash (Shift / Space / LT / Y)">
              <span class="powerup-key">${this.gamepadConnected ? 'LT' : 'SHF'}</span>
              <span class="powerup-count" id="count-dash">RDY</span>
              ${dashSvg}
              <span class="powerup-label">Dash</span>
              <div class="powerup-active-bar" id="bar-dash" style="width: 100%"></div>
            </button>
          </div>
        </div>
      </div>
    `;

    this.uiRoot.querySelector('#hud-pause-btn')?.addEventListener('click', () => this.togglePause(true));
    this.uiRoot.querySelector('#btn-ability-shield')?.addEventListener('click', () => this.engine?.activateShield());
    this.uiRoot.querySelector('#btn-ability-laser')?.addEventListener('click', () => this.engine?.activateLaser());
    this.uiRoot.querySelector('#btn-ability-bomb')?.addEventListener('click', () => this.engine?.activateMegaBomb());
    this.uiRoot.querySelector('#btn-ability-dash')?.addEventListener('click', () => this.engine?.activateDash());
  }

  private updateHudDom(s: HudSnapshot): void {
    const q = (id: string) => this.uiRoot.querySelector<HTMLElement>(id);
    const stageEl = q('#hud-stage');
    if (stageEl) {
      stageEl.textContent = s.isEndless
        ? `ENDLESS · WAVE ${s.endlessWave ?? 1}`
        : `${s.stageCode} · ${s.difficulty.toUpperCase()}`;
    }

    const scoreEl = q('#hud-score');
    if (scoreEl) scoreEl.textContent = s.score.toLocaleString();

    const hpRatio = Math.max(0, Math.min(1, s.hp / Math.max(1, s.maxHp)));
    const hullFill = q('#hud-hull-fill');
    if (hullFill) {
      hullFill.style.width = `${hpRatio * 100}%`;
      hullFill.className = `hull-bar-fill ${hpRatio < 0.3 ? 'danger' : hpRatio < 0.6 ? 'warn' : ''}`;
    }

    const hullText = q('#hud-hull-text');
    if (hullText) hullText.textContent = `HULL ${s.hp} / ${s.maxHp}`;

    const odEl = q('#hud-overdrive');
    if (odEl) {
      const tags: string[] = [];
      if (s.overdriveTimer > 0) {
        tags.push(`OVERDRIVE ${s.overdriveTimer.toFixed(1)}s`);
      }
      odEl.textContent = tags.join(' · ');
    }

    const chainText = q('#hud-chain-text');
    if (chainText) {
      chainText.textContent = `CHAIN ${s.comboCount} · ${s.comboMult.toFixed(1)}x`;
    }
    const chainBox = q('#hud-chain-box');
    if (chainBox) {
      chainBox.classList.toggle('hot', s.comboMult >= 2.0);
    }
    const chainFill = q('#hud-chain-fill');
    if (chainFill) {
      chainFill.style.width = `${Math.round(s.comboTimerRatio * 100)}%`;
    }

    const grazeText = q('#hud-graze-text');
    if (grazeText) {
      grazeText.textContent = `GRAZE ${s.grazeCount}`;
    }
    const grazeBox = q('#hud-graze-box');
    if (grazeBox) {
      grazeBox.classList.toggle('hot', s.grazeMeterRatio >= 0.65);
    }
    const grazeFill = q('#hud-graze-fill');
    if (grazeFill) {
      grazeFill.style.width = `${Math.round(s.grazeMeterRatio * 100)}%`;
    }

    const progFill = q('#hud-progress-fill');
    if (progFill) progFill.style.width = `${Math.round(s.progress * 100)}%`;

    const starsEl = q('#hud-stars');
    if (starsEl) starsEl.textContent = `★ ${s.starsCollected}`;

    const rescueEl = q('#hud-rescue');
    if (rescueEl) rescueEl.textContent = `RESCUED ${s.astronautsRescued} / ${s.astronautsTotal}`;

    const killsEl = q('#hud-kills');
    if (killsEl) {
      if (s.isEndless) {
        killsEl.textContent = `KILLS ${s.enemiesKilled}`;
      } else {
        const pct = Math.round((s.enemiesKilled / Math.max(1, s.enemiesTotal)) * 100);
        killsEl.textContent = `DESTROYED ${pct}%`;
      }
    }

    const bossBox = q('#hud-boss');
    if (bossBox) {
      if (s.bossName) {
        bossBox.style.display = 'block';
        bossBox.classList.remove('mini-boss');
        const bName = q('#hud-boss-name');
        if (bName) bName.textContent = `${s.bossName} · PHASE ${s.bossPhase}`;
        const bFill = q('#hud-boss-fill');
        if (bFill) bFill.style.width = `${Math.max(0, (s.bossHp / Math.max(1, s.bossMaxHp)) * 100)}%`;
      } else if (s.miniBossName) {
        bossBox.style.display = 'block';
        bossBox.classList.add('mini-boss');
        const bName = q('#hud-boss-name');
        if (bName) bName.textContent = `${s.miniBossName} · ELITE ACE`;
        const bFill = q('#hud-boss-fill');
        if (bFill) bFill.style.width = `${Math.max(0, (s.miniBossHp / Math.max(1, s.miniBossMaxHp)) * 100)}%`;
      } else {
        bossBox.style.display = 'none';
      }
    }

    const cShield = q('#count-shield');
    if (cShield) cShield.textContent = String(s.shieldCharges);
    const cLaser = q('#count-laser');
    if (cLaser) cLaser.textContent = String(s.laserCharges);
    const cBomb = q('#count-bomb');
    if (cBomb) cBomb.textContent = String(s.bombCharges);

    const btnShield = this.uiRoot.querySelector<HTMLButtonElement>('#btn-ability-shield');
    if (btnShield) {
      btnShield.disabled = s.shieldCharges <= 0 && s.shieldActive <= 0;
      btnShield.classList.toggle('active-ability', s.shieldActive > 0);
    }
    const barShield = q('#bar-shield');
    if (barShield) barShield.style.width = `${s.shieldActive * 100}%`;

    const btnLaser = this.uiRoot.querySelector<HTMLButtonElement>('#btn-ability-laser');
    if (btnLaser) {
      btnLaser.disabled = s.laserCharges <= 0 && s.laserActive <= 0;
      btnLaser.classList.toggle('active-ability', s.laserActive > 0);
    }
    const barLaser = q('#bar-laser');
    if (barLaser) barLaser.style.width = `${s.laserActive * 100}%`;

    const btnBomb = this.uiRoot.querySelector<HTMLButtonElement>('#btn-ability-bomb');
    if (btnBomb) btnBomb.disabled = s.bombCharges <= 0;

    const btnDash = this.uiRoot.querySelector<HTMLButtonElement>('#btn-ability-dash');
    if (btnDash) {
      btnDash.style.display = s.hasAfterburner ? '' : 'none';
      btnDash.disabled = s.dashCooldownRatio > 0 && !s.dashActive;
      btnDash.classList.toggle('active-ability', s.dashActive);
      const cDash = q('#count-dash');
      if (cDash) cDash.textContent = s.dashActive ? 'GO!' : s.dashCooldownRatio > 0 ? `${Math.ceil(s.dashCooldownRatio * 100)}%` : 'RDY';
      const barDash = q('#bar-dash');
      if (barDash) barDash.style.width = `${Math.round((1 - s.dashCooldownRatio) * 100)}%`;
    }
  }

  private appendPauseModal(): void {
    const modal = document.createElement('div');
    modal.className = 'modal-backdrop';
    modal.innerHTML = `
      <div class="modal-card">
        <div class="modal-header">
          <div class="modal-kicker">FLIGHT SYSTEMS SUSPENDED</div>
          <h2 class="modal-title">MISSION PAUSED</h2>
        </div>

        <div class="pause-row">
          <span>Mouse Control Mode</span>
          <button class="icon-btn active" id="pause-control-toggle">
            ${this.save.controlMode === 'follow' ? 'FOLLOW CURSOR' : 'CLICK & DRAG'}
          </button>
        </div>

        <div class="pause-row">
          <span>Sound Effects</span>
          <button class="icon-btn ${this.save.soundEnabled ? 'active' : ''}" id="pause-sfx-toggle">
            ${this.save.soundEnabled ? 'ENABLED' : 'MUTED'}
          </button>
        </div>

        <div class="pause-row">
          <span>Background Synth</span>
          <button class="icon-btn ${this.save.musicEnabled ? 'active' : ''}" id="pause-music-toggle">
            ${this.save.musicEnabled ? 'ENABLED' : 'MUTED'}
          </button>
        </div>

        <div class="pause-row">
          <span>Radio Announcer</span>
          <button class="icon-btn ${this.save.voiceEnabled ? 'active' : ''}" id="pause-voice-toggle">
            ${this.save.voiceEnabled ? 'ENABLED' : 'MUTED'}
          </button>
        </div>

        <div class="pause-row">
          <span>FPS Counter</span>
          <button class="icon-btn ${this.save.showFps ? 'active' : ''}" id="pause-fps-toggle">
            ${this.save.showFps ? 'VISIBLE' : 'HIDDEN'}
          </button>
        </div>

        <div class="pause-controls-guide">
          <div class="pause-guide-title">${this.gamepadConnected ? 'CONTROLLER FLIGHT CONTROLS (AUTO-FIRE)' : 'FLIGHT CONTROLS (AUTO-FIRE)'}</div>
          <div class="pause-guide-keys">
            ${
              this.gamepadConnected
                ? `<span><b>L-STICK / D-PAD</b> Fly</span><span><b>LB/A</b> Shield</span><span><b>RB/X</b> Laser</span><span><b>RT/B</b> Bomb</span><span><b>LT/Y</b> Dash</span>`
                : `<span><b>MOUSE / WASD</b> Fly</span><span><b>1</b> Shield</span><span><b>2</b> Laser</span><span><b>3</b> Bomb</span><span><b>SHIFT</b> Dash</span>`
            }
          </div>
        </div>

        <div class="modal-actions">
          <button class="btn-secondary" id="pause-abort">ABORT TO HANGAR</button>
          <button class="btn-primary" id="pause-resume">RESUME SORTIE</button>
        </div>
        ${
          this.gamepadConnected
            ? `<div class="modal-pad-hint">D-PAD / STICK: Navigate · A: Select · B / START: Resume</div>`
            : ''
        }
      </div>
    `;
    this.uiRoot.appendChild(modal);

    modal.querySelector('#pause-resume')?.addEventListener('click', () => this.togglePause(false));
    modal.querySelector('#pause-abort')?.addEventListener('click', () => this.returnToHangar('missions'));
    modal.querySelector('#pause-control-toggle')?.addEventListener('click', () => {
      this.save.controlMode = this.save.controlMode === 'follow' ? 'drag' : 'follow';
      this.engine?.setControlMode(this.save.controlMode);
      persistSave(this.save);
      this.render();
    });
    modal.querySelector('#pause-sfx-toggle')?.addEventListener('click', () => {
      this.save.soundEnabled = !this.save.soundEnabled;
      this.audio.setSettings(this.save.soundEnabled, this.save.musicEnabled, this.save.voiceEnabled);
      persistSave(this.save);
      this.render();
    });
    modal.querySelector('#pause-music-toggle')?.addEventListener('click', () => {
      this.save.musicEnabled = !this.save.musicEnabled;
      this.audio.setSettings(this.save.soundEnabled, this.save.musicEnabled, this.save.voiceEnabled);
      persistSave(this.save);
      this.render();
    });
    modal.querySelector('#pause-voice-toggle')?.addEventListener('click', () => {
      this.save.voiceEnabled = !this.save.voiceEnabled;
      this.audio.setSettings(this.save.soundEnabled, this.save.musicEnabled, this.save.voiceEnabled);
      persistSave(this.save);
      this.render();
    });
    modal.querySelector('#pause-fps-toggle')?.addEventListener('click', () => {
      this.save.showFps = !this.save.showFps;
      persistSave(this.save);
      this.syncFpsBadge();
      this.render();
    });
  }

  private renderDebrief(): void {
    const r = this.lastResult;
    if (!r) return;
    const isEndless = Boolean(r.isEndless || r.stageId === ENDLESS_STAGE_ID);
    const stageDef = getStageDef(r.stageId);
    const nextStageId = r.stageId + 1;
    const canAdvance =
      !isEndless && r.victory && nextStageId <= STAGES.length && isStageUnlocked(this.save, nextStageId);
    const pct = Math.round(r.destroyRatio * 100);

    const medalItems = [
      { label: '70% Destroyed', earned: r.earnedMedals.destroy70, fresh: r.newlyEarned.destroy70 },
      { label: '100% Destroyed', earned: r.earnedMedals.destroy100, fresh: r.newlyEarned.destroy100 },
      { label: 'All Rescued', earned: r.earnedMedals.rescueAll, fresh: r.newlyEarned.rescueAll },
      { label: 'Untouched', earned: r.earnedMedals.untouched, fresh: r.newlyEarned.untouched },
    ];

    const cardBanner =
      r.unlockedCards && r.unlockedCards.length > 0
        ? `<div class="debrief-card-note">★ NEW PILOT CARD UNLOCKED: ${r.unlockedCards
            .map((id) => `${getPilotCardDef(id).name} (${getPilotCardDef(id).shortBonus})`)
            .join(', ')}</div>`
        : '';

    const unlockBanner =
      this.newlyUnlockedShips.length > 0
        ? `<div class="debrief-unlock-note">NEW STARFIGHTER UNLOCKED: ${this.newlyUnlockedShips
            .map((id) => getShipDef(id).name)
            .join(', ')}</div>`
        : '';

    this.uiRoot.innerHTML = `
      <div class="modal-backdrop">
        <div class="modal-card">
          <div class="modal-header">
            <div class="modal-kicker ${r.victory || isEndless ? '' : 'fail'}">
              ${
                isEndless
                  ? `ENDLESS SURVIVAL · REACHED WAVE ${r.endlessWave ?? 1}`
                  : `${stageDef.code} · ${stageDef.name.toUpperCase()} (${r.difficulty.toUpperCase()})`
              }
            </div>
            <h2 class="modal-title">${
              isEndless
                ? `SURVIVAL ENDED · WAVE ${r.endlessWave ?? 1}`
                : r.victory
                  ? 'SECTOR CLEARED'
                  : 'SHIP DESTROYED'
            }</h2>
          </div>

          <div class="debrief-grid">
            <div class="debrief-stat">
              <div class="debrief-stat-lbl">${isEndless ? 'Endless Score' : 'Mission Score'}${r.newHighScore ? ' · NEW BEST' : ''}</div>
              <div class="debrief-stat-val">${r.score.toLocaleString()}</div>
            </div>
            <div class="debrief-stat">
              <div class="debrief-stat-lbl">Stars Banked</div>
              <div class="debrief-stat-val gold">+★ ${r.totalStars}</div>
            </div>
            <div class="debrief-stat">
              <div class="debrief-stat-lbl">${isEndless ? 'Waves & Kills' : 'Hostiles Destroyed'}</div>
              <div class="debrief-stat-val">${
                isEndless
                  ? `WAVE ${r.endlessWave ?? 1} · ${r.enemiesKilled} KILLS`
                  : `${pct}% (${r.enemiesKilled}/${r.enemiesTotal})`
              }</div>
            </div>
            <div class="debrief-stat">
              <div class="debrief-stat-lbl">Astronauts Rescued</div>
              <div class="debrief-stat-val green">${r.astronautsRescued} / ${r.astronautsTotal}</div>
            </div>
          </div>

          <div class="debrief-style-strip">
            <span>BULLET GRAZES: <strong>${r.grazeCount}</strong></span>
            <span>PEAK KILL CHAIN: <strong>${r.maxCombo} KILLS</strong></span>
          </div>

          ${
            isEndless
              ? this.buildEndlessLeaderboardHtml()
              : `<div class="debrief-medals">
            ${medalItems
              .map(
                (m) => `
              <div class="debrief-medal ${m.earned ? 'earned' : ''}">
                <span>${m.earned ? '★' : '○'}</span>
                <span>${m.label}${m.fresh ? ' · NEW!' : ''}</span>
              </div>
            `
              )
              .join('')}
          </div>`
          }

          ${cardBanner}
          ${unlockBanner}

          <div class="modal-actions">
            <button class="btn-secondary" id="debrief-hangar">UPGRADE HANGAR</button>
            <button class="btn-secondary" id="debrief-retry">FLY AGAIN</button>
            ${
              canAdvance
                ? `<button class="btn-primary" id="debrief-next">NEXT SECTOR</button>`
                : ''
            }
          </div>
          ${
            this.gamepadConnected
              ? `<div class="modal-pad-hint">D-PAD / STICK: Navigate · A: Select · B: Hangar · START: Fly Again</div>`
              : ''
          }
        </div>
      </div>
    `;

    this.uiRoot.querySelector('#debrief-hangar')?.addEventListener('click', () => {
      this.returnToHangar('hangar');
    });
    this.uiRoot.querySelector('#debrief-retry')?.addEventListener('click', () => {
      this.launchMission();
    });
    this.uiRoot.querySelector('#debrief-next')?.addEventListener('click', () => {
      this.selectedStageId = nextStageId;
      this.selectedDifficulty = 'normal';
      this.launchMission();
    });
  }
}
