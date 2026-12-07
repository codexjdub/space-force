import {
  DIFFICULTIES,
  SHIPS,
  STAGES,
  UPGRADES,
  getShipDef,
  getStageDef,
  getUpgradeCost,
  type DifficultyId,
  type HudSnapshot,
  type MissionResult,
  type SaveData,
  type ShipId,
  type UpgradeKey,
} from '../types';
import {
  buyUpgrade,
  checkMedalShipUnlocks,
  computePlayerStats,
  countMedals,
  getTotalMedals,
  isDifficultyUnlocked,
  isStageUnlocked,
  persistSave,
  unlockOrSelectShip,
} from '../save';
import { SoundEngine } from '../audio';
import { SpaceForceEngine, type GamepadMenuAction } from '../game/engine';
import { CanvasArcadeEngine } from '../game/canvasEngine';
import type { EngineCallbacks, IGameEngine } from '../game/engineInterface';
import type { VisualStyle } from '../types';

type HangarTab = 'missions' | 'hangar' | 'shipyard';
type ScreenState = 'hangar' | 'hud' | 'paused' | 'debrief';

export class SpaceForceUI {
  private readonly uiRoot: HTMLElement;
  private readonly fxLayer: HTMLElement;
  private readonly save: SaveData;
  private readonly audio: SoundEngine;
  private canvas: HTMLCanvasElement;
  private engine!: IGameEngine;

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

    this.audio.setSettings(save.soundEnabled, save.musicEnabled);

    this.mountEngine(this.save.visualStyle, false);

    this.uiRoot.addEventListener('pointerdown', () => {
      if (this.padNavActive) {
        this.padNavActive = false;
        this.uiRoot.querySelectorAll('.pad-focus').forEach((n) => n.classList.remove('pad-focus'));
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
      onGamepadChange: (connected, name) => {
        this.gamepadConnected = connected;
        this.gamepadName = name;
        this.render();
      },
      onGamepadMenuAction: (action) => {
        this.handleGamepadMenuAction(action);
      },
    };
  }

  private mountEngine(style: VisualStyle, replaceCanvas = true): void {
    if (this.engine) {
      this.engine.dispose();
    }

    if (replaceCanvas && this.canvas.parentElement) {
      const fresh = document.createElement('canvas');
      fresh.id = 'game-canvas';
      this.canvas.parentElement.replaceChild(fresh, this.canvas);
      this.canvas = fresh;
    }

    document.body.dataset.theme = style;
    const callbacks = this.buildEngineCallbacks();

    if (style === '3d') {
      this.engine = new SpaceForceEngine(this.canvas, this.save, this.audio, callbacks);
    } else {
      this.engine = new CanvasArcadeEngine(this.canvas, style, this.save, this.audio, callbacks);
    }

    this.engine.enterHangar(this.save.selectedShip, this.selectedStageId);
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

  private padFocusKey: string | null = null;
  private padNavActive = false;

  private getElementFocusKey(el: HTMLElement): string {
    if (el.id) return `#${el.id}`;
    if (el.dataset.style) return `style:${el.dataset.style}`;
    if (el.dataset.tab) return `tab:${el.dataset.tab}`;
    if (el.dataset.stage) return `stage:${el.dataset.stage}`;
    if (el.dataset.diff) return `diff:${el.dataset.diff}`;
    if (el.dataset.upgrade) return `upgrade:${el.dataset.upgrade}`;
    if (el.dataset.previewShip) return `ship:${el.dataset.previewShip}`;
    return el.textContent?.trim().slice(0, 24) ?? 'item';
  }

  private getFocusableElements(): HTMLElement[] {
    if (this.screen === 'hud') return [];
    const scope: ParentNode = this.uiRoot.querySelector('.modal-backdrop') ?? this.uiRoot;
    const raw = Array.from(
      scope.querySelectorAll<HTMLElement>(
        'button, [data-preview-ship]'
      )
    );
    const items: HTMLElement[] = [];
    for (const el of raw) {
      // Skip inner ship button because the parent .ship-card handles both preview and equip/unlock
      if (el.hasAttribute('data-select-ship')) continue;
      // Skip completely invisible elements
      const rect = el.getBoundingClientRect();
      if (rect.width < 2 || rect.height < 2) continue;
      // Keep disabled upgrade/difficulty buttons reachable? Better: keep upgrade buttons reachable so user can scroll all 8 upgrades, skip disabled only on click
      items.push(el);
    }
    return items;
  }

  private applyPadFocus(scroll = true): void {
    this.uiRoot.querySelectorAll('.pad-focus').forEach((n) => n.classList.remove('pad-focus'));
    if (!this.padNavActive || this.screen === 'hud') return;

    const items = this.getFocusableElements();
    if (items.length === 0) return;

    let target = this.padFocusKey
      ? items.find((el) => this.getElementFocusKey(el) === this.padFocusKey) ?? null
      : null;

    if (!target) {
      target =
        items.find((el) => el.id === 'btn-launch') ??
        items.find((el) => el.id === 'pause-resume') ??
        items.find((el) => el.id === 'debrief-next' || el.id === 'debrief-retry') ??
        items[0];
    }

    if (!target) return;
    this.padFocusKey = this.getElementFocusKey(target);
    target.classList.add('pad-focus');
    if (scroll) {
      target.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
    }

    // Live-preview ship when highlighting a ship card with the controller
    if (target.dataset.previewShip) {
      this.engine.setHangarPreview(target.dataset.previewShip as ShipId, this.selectedStageId);
    }
  }

  private movePadFocus(dir: 'up' | 'down' | 'left' | 'right'): void {
    const items = this.getFocusableElements();
    if (items.length === 0) return;

    this.padNavActive = true;
    const current = this.padFocusKey
      ? items.find((el) => this.getElementFocusKey(el) === this.padFocusKey) ?? null
      : null;

    if (!current) {
      this.padFocusKey = this.getElementFocusKey(items[0]);
      this.applyPadFocus(true);
      this.audio.playUiClick();
      return;
    }

    const curRect = current.getBoundingClientRect();
    const curX = curRect.left + curRect.width / 2;
    const curY = curRect.top + curRect.height / 2;

    let best: HTMLElement | null = null;
    let bestScore = Infinity;

    for (const el of items) {
      if (el === current) continue;
      const r = el.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      const dx = cx - curX;
      const dy = cy - curY;

      let primary = 0;
      let perp = 0;
      if (dir === 'right') {
        if (dx <= 10) continue;
        primary = dx;
        perp = Math.abs(dy);
      } else if (dir === 'left') {
        if (dx >= -10) continue;
        primary = -dx;
        perp = Math.abs(dy);
      } else if (dir === 'down') {
        if (dy <= 10) continue;
        primary = dy;
        perp = Math.abs(dx);
      } else {
        if (dy >= -10) continue;
        primary = -dy;
        perp = Math.abs(dx);
      }

      const score = primary + perp * 2.2;
      if (score < bestScore) {
        bestScore = score;
        best = el;
      }
    }

    // Linear wrap fallback so every button on screen (including top bar <-> panel) is 100% reachable
    if (!best) {
      const idx = items.indexOf(current);
      const step = dir === 'down' || dir === 'right' ? 1 : -1;
      best = items[(idx + step + items.length) % items.length];
    }

    this.padFocusKey = this.getElementFocusKey(best);
    this.applyPadFocus(true);
    this.audio.playUiClick();
  }

  private activatePadFocus(): void {
    const items = this.getFocusableElements();
    if (items.length === 0) return;

    this.padNavActive = true;
    const target = this.padFocusKey
      ? items.find((el) => this.getElementFocusKey(el) === this.padFocusKey) ?? null
      : null;

    if (!target) {
      this.applyPadFocus(true);
      return;
    }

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
      if (action === 'pause') this.togglePause(false);
      else if (action === 'back') this.togglePause(false);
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
    const tabs: HangarTab[] = ['missions', 'hangar', 'shipyard'];
    if (action === 'prevTab' || action === 'nextTab') {
      this.padNavActive = true;
      this.audio.playUiClick();
      const idx = tabs.indexOf(this.activeTab);
      const next = (idx + (action === 'nextTab' ? 1 : tabs.length - 1)) % tabs.length;
      this.activeTab = tabs[next];
      this.padFocusKey = `tab:${this.activeTab}`;
      this.engine.setHangarPreview(this.save.selectedShip, this.selectedStageId);
      this.render();
    } else if (action === 'confirm') {
      this.activatePadFocus();
    } else if (action === 'pause') {
      this.launchMission();
    } else if (action === 'back') {
      // Jump straight to Launch CTA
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
    if (!isDifficultyUnlocked(this.save, this.selectedStageId, this.selectedDifficulty)) {
      this.selectedDifficulty = 'normal';
    }
    this.screen = 'hud';
    this.render();
    this.engine.startMission(this.selectedStageId, this.selectedDifficulty, this.save);
  }

  private togglePause(pause: boolean): void {
    this.audio.playUiClick();
    this.engine.setPaused(pause);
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
    this.engine.enterHangar(this.save.selectedShip, this.selectedStageId);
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
    if (this.gamepadConnected && this.padNavActive) {
      this.applyPadFocus(false);
    }
  }

  private renderHangar(): void {
    const totalMedals = getTotalMedals(this.save);
    const activeShip = getShipDef(this.save.selectedShip);
    const stats = computePlayerStats(this.save);
    const stageDef = getStageDef(this.selectedStageId);
    const style = this.save.visualStyle;
    const editionLabel =
      style === 'pixel'
        ? 'Retro 32-Bit Pixel Art'
        : style === 'neon'
          ? 'Sleek Neon Vector'
          : '3D Orbital Arcade Strike';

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
            <button class="style-pill ${style === 'neon' ? 'active' : ''}" data-style="neon" id="btn-style-neon">NEON VECTOR</button>
          </div>

          <div class="topbar-stats">
            ${
              this.gamepadConnected
                ? `<div class="stat-chip gamepad-chip" title="Controller Connected"><span class="pad-dot"></span><span>${this.gamepadName || 'GAMEPAD'}</span></div>`
                : ''
            }
            <div class="stat-chip" title="Collected Stars">
              <span>★</span>
              <span class="star-val">${this.save.stars.toLocaleString()}</span>
            </div>
            <div class="stat-chip" title="Total Stage Medals">
              <span>◆</span>
              <span class="medal-val">${totalMedals} / 36</span>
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
            <div class="viewport-caption-tag">${activeShip.codename} · READY</div>
            <div class="viewport-caption-name">${activeShip.name}</div>
            <div class="viewport-caption-meta">
              Hull ${stats.maxHp} · ${stats.mainBarrels}x Plasma · Shield ${stats.shieldCharges} · Laser ${stats.laserCharges} · Bomb ${stats.bombCharges}
            </div>
            <div class="controls-hint-row">
              ${
                this.gamepadConnected
                  ? `
                    <span><span class="keycap">L-STICK</span> Fly</span>
                    <span><span class="keycap">LB/A</span> Shield</span>
                    <span><span class="keycap">RB/X</span> Laser</span>
                    <span><span class="keycap">RT/B</span> Bomb</span>
                    <span><span class="keycap">START</span> Pause</span>
                  `
                  : `
                    <span><span class="keycap">MOUSE</span> / <span class="keycap">WASD</span> / <span class="keycap">PAD</span> Fly</span>
                    <span><span class="keycap">1</span> Shield</span>
                    <span><span class="keycap">2</span> Laser</span>
                    <span><span class="keycap">3</span> Bomb</span>
                    <span><span class="keycap">P</span> Pause</span>
                  `
              }
            </div>
          </section>

          <aside class="command-panel">
            <nav class="panel-tabs">
              <button class="tab-btn ${this.activeTab === 'missions' ? 'active' : ''}" data-tab="missions">MISSIONS</button>
              <button class="tab-btn ${this.activeTab === 'hangar' ? 'active' : ''}" data-tab="hangar">HANGAR</button>
              <button class="tab-btn ${this.activeTab === 'shipyard' ? 'active' : ''}" data-tab="shipyard">SHIPYARD</button>
            </nav>

            <div class="panel-body" id="panel-body">
              ${
                this.activeTab === 'missions'
                  ? this.buildMissionsHtml()
                  : this.activeTab === 'hangar'
                    ? this.buildHangarHtml()
                    : this.buildShipyardHtml()
              }
            </div>

            <div class="panel-footer">
              <button id="btn-launch" class="launch-btn" ${isStageUnlocked(this.save, this.selectedStageId) ? '' : 'disabled'}>
                LAUNCH · ${stageDef.code} (${this.selectedDifficulty.toUpperCase()})
              </button>
            </div>
          </aside>
        </main>
      </div>
    `;

    this.bindHangarEvents();
  }

  private buildMissionsHtml(): string {
    const totalMedals = getTotalMedals(this.save);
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
      <div class="diff-row">${diffButtons}</div>
      <div class="medal-legend">
        <div class="medal-legend-item ${curMedals.destroy70 ? 'earned' : ''}">${curMedals.destroy70 ? '★' : '○'} 70% Enemies Destroyed</div>
        <div class="medal-legend-item ${curMedals.destroy100 ? 'earned' : ''}">${curMedals.destroy100 ? '★' : '○'} 100% Enemies Destroyed</div>
        <div class="medal-legend-item ${curMedals.rescueAll ? 'earned' : ''}">${curMedals.rescueAll ? '★' : '○'} All Astronauts Rescued</div>
        <div class="medal-legend-item ${curMedals.untouched ? 'earned' : ''}">${curMedals.untouched ? '★' : '○'} Stay Untouched</div>
      </div>
    `;
  }

  private buildHangarHtml(): string {
    return UPGRADES.map((u) => {
      const lvl = this.save.upgrades[u.key];
      const maxed = lvl >= u.maxLevel;
      const cost = getUpgradeCost(u, lvl);
      const affordable = this.save.stars >= cost;
      const segs = Array.from({ length: u.maxLevel }, (_, idx) =>
        `<span class="level-seg ${idx < lvl ? 'filled' : ''}"></span>`
      ).join('');

      return `
        <div class="upgrade-item">
          <div class="upgrade-top">
            <div>
              <div class="upgrade-name">${u.name}</div>
              <div class="upgrade-stat">${u.formatStat(lvl)}</div>
              <div class="upgrade-desc">${u.shortDesc}</div>
            </div>
            <button
              class="upgrade-buy-btn ${maxed ? 'maxed' : ''}"
              data-upgrade="${u.key}"
              ${maxed || !affordable ? 'disabled' : ''}
            >
              ${maxed ? 'MAXED' : `★ ${cost}`}
            </button>
          </div>
          <div class="level-bars">${segs}</div>
        </div>
      `;
    }).join('');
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
              <div class="ship-role">${ship.role}</div>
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
      this.engine.setControlMode(this.save.controlMode);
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
        this.engine.setHangarPreview(this.save.selectedShip, this.selectedStageId);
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
        this.engine.setHangarPreview(this.save.selectedShip, this.selectedStageId);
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

    this.uiRoot.querySelectorAll<HTMLElement>('[data-preview-ship]').forEach((card) => {
      card.addEventListener('click', () => {
        this.audio.unlock();
        const sid = card.dataset.previewShip as ShipId;
        this.engine.setHangarPreview(sid, this.selectedStageId);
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
        this.engine.setHangarPreview(this.save.selectedShip, this.selectedStageId);
        this.renderHangar();
      });
    });

    if (this.gamepadConnected && this.padNavActive) {
      this.applyPadFocus(false);
    }
  }

  private renderHudShell(): void {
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
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#38bdf8" stroke-width="2">
                <path d="M12 2L4 5v6c0 5.5 3.4 10.6 8 12 4.6-1.4 8-6.5 8-12V5l-8-3z"/>
              </svg>
              <span class="powerup-label">Shield</span>
              <div class="powerup-active-bar" id="bar-shield" style="width: 0%"></div>
            </button>

            <button class="powerup-btn" id="btn-ability-laser" title="Orbital Laser (2 / E / RB / X)">
              <span class="powerup-key">${this.gamepadConnected ? 'RB' : '2'}</span>
              <span class="powerup-count" id="count-laser">1</span>
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#f43f5e" stroke-width="2">
                <path d="M13 2L3 14h7l-1 8 10-12h-7l1-8z"/>
              </svg>
              <span class="powerup-label">Laser</span>
              <div class="powerup-active-bar" id="bar-laser" style="width: 0%"></div>
            </button>

            <button class="powerup-btn" id="btn-ability-bomb" title="Mega Bomb (3 / R / RT / B)">
              <span class="powerup-key">${this.gamepadConnected ? 'RT' : '3'}</span>
              <span class="powerup-count" id="count-bomb">1</span>
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#facc15" stroke-width="2">
                <circle cx="12" cy="13" r="7"/>
                <path d="M12 6V2M17 7l2-2M7 7L5 5"/>
              </svg>
              <span class="powerup-label">Bomb</span>
            </button>
          </div>
        </div>
      </div>
    `;

    this.uiRoot.querySelector('#hud-pause-btn')?.addEventListener('click', () => this.togglePause(true));
    this.uiRoot.querySelector('#btn-ability-shield')?.addEventListener('click', () => this.engine.activateShield());
    this.uiRoot.querySelector('#btn-ability-laser')?.addEventListener('click', () => this.engine.activateLaser());
    this.uiRoot.querySelector('#btn-ability-bomb')?.addEventListener('click', () => this.engine.activateMegaBomb());
  }

  private updateHudDom(s: HudSnapshot): void {
    const q = (id: string) => this.uiRoot.querySelector<HTMLElement>(id);
    const stageEl = q('#hud-stage');
    if (stageEl) stageEl.textContent = `${s.stageCode} · ${s.difficulty.toUpperCase()}`;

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
    if (odEl) odEl.textContent = s.overdriveTimer > 0 ? `OVERDRIVE ${s.overdriveTimer.toFixed(1)}s` : '';

    const progFill = q('#hud-progress-fill');
    if (progFill) progFill.style.width = `${Math.round(s.progress * 100)}%`;

    const starsEl = q('#hud-stars');
    if (starsEl) starsEl.textContent = `★ ${s.starsCollected}`;

    const rescueEl = q('#hud-rescue');
    if (rescueEl) rescueEl.textContent = `RESCUED ${s.astronautsRescued} / ${s.astronautsTotal}`;

    const killsEl = q('#hud-kills');
    if (killsEl) {
      const pct = Math.round((s.enemiesKilled / Math.max(1, s.enemiesTotal)) * 100);
      killsEl.textContent = `DESTROYED ${pct}%`;
    }

    const bossBox = q('#hud-boss');
    if (bossBox) {
      if (s.bossName) {
        bossBox.style.display = 'block';
        const bName = q('#hud-boss-name');
        if (bName) bName.textContent = `${s.bossName} · PHASE ${s.bossPhase}`;
        const bFill = q('#hud-boss-fill');
        if (bFill) bFill.style.width = `${Math.max(0, (s.bossHp / Math.max(1, s.bossMaxHp)) * 100)}%`;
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

        <div class="modal-actions">
          <button class="btn-secondary" id="pause-abort">ABORT TO HANGAR</button>
          <button class="btn-primary" id="pause-resume">RESUME SORTIE</button>
        </div>
      </div>
    `;
    this.uiRoot.appendChild(modal);

    modal.querySelector('#pause-resume')?.addEventListener('click', () => this.togglePause(false));
    modal.querySelector('#pause-abort')?.addEventListener('click', () => this.returnToHangar('missions'));
    modal.querySelector('#pause-control-toggle')?.addEventListener('click', () => {
      this.save.controlMode = this.save.controlMode === 'follow' ? 'drag' : 'follow';
      this.engine.setControlMode(this.save.controlMode);
      persistSave(this.save);
      this.render();
    });
    modal.querySelector('#pause-sfx-toggle')?.addEventListener('click', () => {
      this.save.soundEnabled = !this.save.soundEnabled;
      this.audio.setSettings(this.save.soundEnabled, this.save.musicEnabled);
      persistSave(this.save);
      this.render();
    });
    modal.querySelector('#pause-music-toggle')?.addEventListener('click', () => {
      this.save.musicEnabled = !this.save.musicEnabled;
      this.audio.setSettings(this.save.soundEnabled, this.save.musicEnabled);
      persistSave(this.save);
      this.render();
    });
  }

  private renderDebrief(): void {
    const r = this.lastResult;
    if (!r) return;
    const stageDef = getStageDef(r.stageId);
    const nextStageId = r.stageId + 1;
    const canAdvance = r.victory && nextStageId <= STAGES.length && isStageUnlocked(this.save, nextStageId);
    const pct = Math.round(r.destroyRatio * 100);

    const medalItems = [
      { label: '70% Destroyed', earned: r.earnedMedals.destroy70, fresh: r.newlyEarned.destroy70 },
      { label: '100% Destroyed', earned: r.earnedMedals.destroy100, fresh: r.newlyEarned.destroy100 },
      { label: 'All Rescued', earned: r.earnedMedals.rescueAll, fresh: r.newlyEarned.rescueAll },
      { label: 'Untouched', earned: r.earnedMedals.untouched, fresh: r.newlyEarned.untouched },
    ];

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
            <div class="modal-kicker ${r.victory ? '' : 'fail'}">
              ${stageDef.code} · ${stageDef.name.toUpperCase()} (${r.difficulty.toUpperCase()})
            </div>
            <h2 class="modal-title">${r.victory ? 'SECTOR CLEARED' : 'SHIP DESTROYED'}</h2>
          </div>

          <div class="debrief-grid">
            <div class="debrief-stat">
              <div class="debrief-stat-lbl">Mission Score${r.newHighScore ? ' · NEW BEST' : ''}</div>
              <div class="debrief-stat-val">${r.score.toLocaleString()}</div>
            </div>
            <div class="debrief-stat">
              <div class="debrief-stat-lbl">Stars Banked</div>
              <div class="debrief-stat-val gold">+★ ${r.totalStars}</div>
            </div>
            <div class="debrief-stat">
              <div class="debrief-stat-lbl">Hostiles Destroyed</div>
              <div class="debrief-stat-val">${pct}% (${r.enemiesKilled}/${r.enemiesTotal})</div>
            </div>
            <div class="debrief-stat">
              <div class="debrief-stat-lbl">Astronauts Rescued</div>
              <div class="debrief-stat-val green">${r.astronautsRescued} / ${r.astronautsTotal}</div>
            </div>
          </div>

          <div class="debrief-medals">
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
          </div>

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
