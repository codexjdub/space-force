export interface GamepadFrameState {
  connected: boolean;
  controllerName: string;
  moveX: number;
  moveZ: number;
  shieldPressed: boolean;
  laserPressed: boolean;
  bombPressed: boolean;
  dashPressed: boolean;
  pausePressed: boolean;
  confirmPressed: boolean;
  backPressed: boolean;
  prevTabPressed: boolean;
  nextTabPressed: boolean;
  navUpPressed: boolean;
  navDownPressed: boolean;
  navLeftPressed: boolean;
  navRightPressed: boolean;
  anyInput: boolean;
}

interface ButtonSnapshot {
  shield: boolean;
  laser: boolean;
  bomb: boolean;
  dash: boolean;
  pause: boolean;
  confirm: boolean;
  back: boolean;
  prevTab: boolean;
  nextTab: boolean;
  navUp: boolean;
  navDown: boolean;
  navLeft: boolean;
  navRight: boolean;
}

const DEADZONE = 0.15;

function applyRadialDeadzone(rawX: number, rawY: number): { x: number; y: number } {
  const mag = Math.hypot(rawX, rawY);
  if (mag < DEADZONE) return { x: 0, y: 0 };
  const clamped = Math.min(1, mag);
  const scaled = (clamped - DEADZONE) / (1 - DEADZONE);
  const curved = Math.pow(scaled, 1.2);
  return {
    x: (rawX / mag) * curved,
    y: (rawY / mag) * curved,
  };
}

function isBtnDown(gp: Gamepad, idx: number, threshold = 0.35): boolean {
  const b = gp.buttons[idx];
  if (!b) return false;
  return b.pressed || b.value >= threshold;
}

/**
 * Decodes standard Linux/Windows D-Input POV Hat axis values (usually axis 9).
 * Centered hat reports > 1.2 (typically 3.2857) or NaN; active directions lie in [-1, 1].
 */
function decodePovHat(val: number | undefined): { x: number; y: number } {
  if (val === undefined || !Number.isFinite(val) || Math.abs(val) > 1.15) {
    return { x: 0, y: 0 };
  }
  // Standard 8-way hat mapping: -1=N, -0.71=NE, -0.43=E, -0.14=SE, 0.14=S, 0.43=SW, 0.71=W, 1.0=NW
  const dir = Math.round(((val + 1) / 2) * 7);
  const table: [number, number][] = [
    [0, -1],   // 0: Up
    [1, -1],   // 1: Up-Right
    [1, 0],    // 2: Right
    [1, 1],    // 3: Down-Right
    [0, 1],    // 4: Down
    [-1, 1],   // 5: Down-Left
    [-1, 0],   // 6: Left
    [-1, -1],  // 7: Up-Left
  ];
  const [x, y] = table[Math.max(0, Math.min(7, dir))];
  return { x, y };
}

function formatControllerName(id: string): string {
  const lower = id.toLowerCase();
  if (lower.includes('8bitdo') || lower.includes('2dc8')) {
    if (lower.includes('ultimate')) return '8BitDo Ultimate';
    return '8BitDo Controller';
  }
  if (lower.includes('xbox') || lower.includes('xinput') || lower.includes('045e')) return 'Xbox Controller';
  if (lower.includes('dualsense') || lower.includes('054c')) return 'PlayStation Pad';
  if (lower.includes('pro controller') || lower.includes('057e')) return 'Switch Pro Pad';
  const cleaned = id.replace(/\s*\([^)]*\)\s*/g, '').trim();
  return cleaned.length > 0 ? cleaned.slice(0, 20) : 'Gamepad';
}

export class GamepadManager {
  private activeIndex: number | null = null;
  private connected = false;
  private controllerName = '';
  private prev: ButtonSnapshot = {
    shield: false,
    laser: false,
    bomb: false,
    dash: false,
    pause: false,
    confirm: false,
    back: false,
    prevTab: false,
    nextTab: false,
    navUp: false,
    navDown: false,
    navLeft: false,
    navRight: false,
  };
  private navNextFire = new Map<'navUp' | 'navDown' | 'navLeft' | 'navRight', number>();
  private axisBaseline = new Map<number, number[]>();
  private onConnectionChange?: (connected: boolean, name: string) => void;

  constructor(onConnectionChange?: (connected: boolean, name: string) => void) {
    this.onConnectionChange = onConnectionChange;
    window.addEventListener('gamepadconnected', this.handleConnect);
    window.addEventListener('gamepaddisconnected', this.handleDisconnect);
  }

  private readonly handleConnect = (e: GamepadEvent): void => {
    this.activeIndex = e.gamepad.index;
    this.recordBaseline(e.gamepad);
    this.setConnectionState(true, formatControllerName(e.gamepad.id));
  };

  private readonly handleDisconnect = (e: GamepadEvent): void => {
    this.axisBaseline.delete(e.gamepad.index);
    if (this.activeIndex === e.gamepad.index) {
      this.activeIndex = null;
    }
    const next = this.pickActiveGamepad();
    if (next) {
      this.activeIndex = next.index;
      this.setConnectionState(true, formatControllerName(next.id));
    } else {
      this.setConnectionState(false, '');
    }
  };

  private setConnectionState(connected: boolean, name: string): void {
    if (this.connected !== connected || this.controllerName !== name) {
      this.connected = connected;
      this.controllerName = name;
      this.onConnectionChange?.(connected, name);
    }
  }

  private recordBaseline(gp: Gamepad): void {
    const existing = this.axisBaseline.get(gp.index);
    if (!existing) {
      this.axisBaseline.set(gp.index, Array.from(gp.axes));
      return;
    }
    // If an axis was held when the controller first woke (e.g., waking on an evdev D-Pad),
    // refine its resting baseline once it returns near center.
    for (let i = 0; i < gp.axes.length; i++) {
      const val = gp.axes[i] ?? 0;
      if (i >= existing.length) {
        existing.push(val);
      } else if (Math.abs(existing[i]) >= 0.25 && Math.abs(val) < 0.2) {
        existing[i] = val;
      }
    }
  }

  private getConnectedGamepads(): Gamepad[] {
    if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') return [];
    const list = navigator.getGamepads();
    const result: Gamepad[] = [];
    for (let i = 0; i < list.length; i++) {
      const gp = list[i];
      if (gp && gp.connected && (gp.axes.length >= 2 || gp.buttons.length >= 4)) {
        result.push(gp);
      }
    }
    return result;
  }

  private hasActivity(gp: Gamepad): boolean {
    if (Math.hypot(gp.axes[0] ?? 0, gp.axes[1] ?? 0) > 0.25) return true;
    const base = this.axisBaseline.get(gp.index);
    if (
      gp.axes.length >= 8 &&
      base &&
      Math.abs(base[6] ?? 0) < 0.25 &&
      Math.abs(base[7] ?? 0) < 0.25 &&
      (Math.abs(gp.axes[6]) > 0.5 || Math.abs(gp.axes[7]) > 0.5)
    ) {
      return true;
    }
    if (gp.axes.length >= 10) {
      const hat = decodePovHat(gp.axes[9]);
      if (hat.x !== 0 || hat.y !== 0) return true;
    }
    for (let i = 0; i < gp.buttons.length; i++) {
      if (gp.buttons[i]?.pressed || (gp.buttons[i]?.value ?? 0) > 0.45) return true;
    }
    return false;
  }

  private pickActiveGamepad(): Gamepad | null {
    const pads = this.getConnectedGamepads();
    if (pads.length === 0) return null;

    for (const gp of pads) {
      if (this.hasActivity(gp)) {
        this.activeIndex = gp.index;
        this.recordBaseline(gp);
        return gp;
      }
    }

    if (this.activeIndex !== null) {
      const existing = pads.find((p) => p.index === this.activeIndex);
      if (existing) {
        this.recordBaseline(existing);
        return existing;
      }
    }

    this.activeIndex = pads[0].index;
    this.recordBaseline(pads[0]);
    return pads[0];
  }

  public isConnected(): boolean {
    return this.connected;
  }

  public getControllerName(): string {
    return this.controllerName;
  }

  public rumble(durationMs: number, strong = 0.5, weak = 0.35): void {
    const gp = this.pickActiveGamepad();
    if (!gp) return;
    try {
      const actuator = gp as Gamepad & {
        vibrationActuator?: {
          playEffect?: (
            type: string,
            params: {
              startDelay?: number;
              duration: number;
              weakMagnitude: number;
              strongMagnitude: number;
            }
          ) => Promise<void>;
        };
        hapticActuators?: Array<{ pulse?: (value: number, duration: number) => Promise<boolean> }>;
      };

      if (actuator.vibrationActuator && typeof actuator.vibrationActuator.playEffect === 'function') {
        void actuator.vibrationActuator.playEffect('dual-rumble', {
          startDelay: 0,
          duration: durationMs,
          weakMagnitude: Math.min(1, Math.max(0, weak)),
          strongMagnitude: Math.min(1, Math.max(0, strong)),
        });
      } else if (actuator.hapticActuators && typeof actuator.hapticActuators[0]?.pulse === 'function') {
        void actuator.hapticActuators[0].pulse(Math.min(1, Math.max(strong, weak)), durationMs);
      }
    } catch {
      // Ignore browsers/controllers that do not support haptics
    }
  }

  private checkNavRepeat(dir: 'navUp' | 'navDown' | 'navLeft' | 'navRight', held: boolean, now: number): boolean {
    if (!held) {
      this.navNextFire.delete(dir);
      return false;
    }
    if (!this.prev[dir]) {
      this.navNextFire.set(dir, now + 310);
      return true;
    }
    const nextAt = this.navNextFire.get(dir) ?? now + 310;
    if (now >= nextAt) {
      this.navNextFire.set(dir, now + 135);
      return true;
    }
    return false;
  }

  public poll(): GamepadFrameState {
    const gp = this.pickActiveGamepad();
    if (!gp) {
      if (this.connected) this.setConnectionState(false, '');
      return {
        connected: false,
        controllerName: '',
        moveX: 0,
        moveZ: 0,
        shieldPressed: false,
        laserPressed: false,
        bombPressed: false,
        dashPressed: false,
        pausePressed: false,
        confirmPressed: false,
        backPressed: false,
        prevTabPressed: false,
        nextTabPressed: false,
        navUpPressed: false,
        navDownPressed: false,
        navLeftPressed: false,
        navRightPressed: false,
        anyInput: false,
      };
    }

    if (!this.connected) {
      this.setConnectionState(true, formatControllerName(gp.id));
    }

    const rawStickX = gp.axes[0] ?? 0;
    const rawStickY = gp.axes[1] ?? 0;
    const stick = applyRadialDeadzone(rawStickX, rawStickY);
    let moveX = stick.x;
    let moveZ = stick.y;

    let dpadX = 0;
    let dpadY = 0;

    // Check buttons 12-15 (standard & most 16+ button controllers)
    if (gp.buttons.length >= 16) {
      if (isBtnDown(gp, 14, 0.5)) dpadX -= 1;
      if (isBtnDown(gp, 15, 0.5)) dpadX += 1;
      if (isBtnDown(gp, 12, 0.5)) dpadY -= 1;
      if (isBtnDown(gp, 13, 0.5)) dpadY += 1;
    }

    // Fallback: Linux evdev D-Pad axes 6/7 (only if baseline rested near 0)
    if (dpadX === 0 && dpadY === 0 && gp.axes.length >= 8) {
      const base = this.axisBaseline.get(gp.index);
      if (base && Math.abs(base[6] ?? 0) < 0.25 && Math.abs(base[7] ?? 0) < 0.25) {
        if (Math.abs(gp.axes[6]) > 0.5) dpadX = Math.sign(gp.axes[6]);
        if (Math.abs(gp.axes[7]) > 0.5) dpadY = Math.sign(gp.axes[7]);
      }
    }

    // Fallback: DirectInput POV Hat axis 9
    if (dpadX === 0 && dpadY === 0 && gp.axes.length >= 10) {
      const hat = decodePovHat(gp.axes[9]);
      dpadX = hat.x;
      dpadY = hat.y;
    }

    if (dpadX !== 0 || dpadY !== 0) {
      const len = Math.hypot(dpadX, dpadY) || 1;
      moveX = dpadX / len;
      moveZ = dpadY / len;
    }

    // Snappy raw-stick menu navigation threshold (0.42) so light tilts respond immediately
    const absX = Math.abs(rawStickX);
    const absY = Math.abs(rawStickY);
    const navUp = dpadY < -0.5 || (absY > absX && rawStickY < -0.42);
    const navDown = dpadY > 0.5 || (absY > absX && rawStickY > 0.42);
    const navLeft = dpadX < -0.5 || (absX >= absY && rawStickX < -0.42);
    const navRight = dpadX > 0.5 || (absX >= absY && rawStickX > 0.42);

    const idLower = gp.id.toLowerCase();
    const isStandard = gp.mapping === 'standard';
    const is8BitDoRaw = !isStandard && (idLower.includes('8bitdo') || idLower.includes('2dc8'));
    const isSwitchLayout = idLower.includes('pro controller') || idLower.includes('057e') || idLower.includes('nintendo');

    let cur: ButtonSnapshot;
    if (isStandard) {
      const south = isBtnDown(gp, 0);
      const east = isBtnDown(gp, 1);
      cur = {
        shield: isBtnDown(gp, 4) || south,
        laser: isBtnDown(gp, 5) || isBtnDown(gp, 2),
        bomb: isBtnDown(gp, 7, 0.35) || east,
        dash: isBtnDown(gp, 6, 0.35) || isBtnDown(gp, 3),
        pause: isBtnDown(gp, 9),
        confirm: isSwitchLayout ? east : south,
        back: isSwitchLayout ? south : east,
        prevTab: isBtnDown(gp, 4),
        nextTab: isBtnDown(gp, 5),
        navUp,
        navDown,
        navLeft,
        navRight,
      };
    } else if (is8BitDoRaw) {
      cur = {
        shield: isBtnDown(gp, 6) || isBtnDown(gp, 0),
        laser: isBtnDown(gp, 7) || isBtnDown(gp, 3),
        bomb: isBtnDown(gp, 9, 0.35) || isBtnDown(gp, 1),
        dash: isBtnDown(gp, 8, 0.35) || isBtnDown(gp, 4),
        pause: isBtnDown(gp, 11) || isBtnDown(gp, 9),
        confirm: isBtnDown(gp, 0),
        back: isBtnDown(gp, 1),
        prevTab: isBtnDown(gp, 6),
        nextTab: isBtnDown(gp, 7),
        navUp,
        navDown,
        navLeft,
        navRight,
      };
    } else {
      cur = {
        shield: isBtnDown(gp, 4) || isBtnDown(gp, 0),
        laser: isBtnDown(gp, 5) || isBtnDown(gp, 2),
        bomb: isBtnDown(gp, 7, 0.35) || isBtnDown(gp, 1),
        dash: isBtnDown(gp, 6, 0.35) || isBtnDown(gp, 3),
        pause: isBtnDown(gp, 9) || isBtnDown(gp, 11),
        confirm: isBtnDown(gp, 0),
        back: isBtnDown(gp, 1),
        prevTab: isBtnDown(gp, 4) || isBtnDown(gp, 6),
        nextTab: isBtnDown(gp, 5) || isBtnDown(gp, 7),
        navUp,
        navDown,
        navLeft,
        navRight,
      };
    }

    const now = performance.now();
    const rising = (k: keyof ButtonSnapshot): boolean => cur[k] && !this.prev[k];
    const state: GamepadFrameState = {
      connected: true,
      controllerName: this.controllerName,
      moveX,
      moveZ,
      shieldPressed: rising('shield'),
      laserPressed: rising('laser'),
      bombPressed: rising('bomb'),
      dashPressed: rising('dash'),
      pausePressed: rising('pause'),
      confirmPressed: rising('confirm'),
      backPressed: rising('back'),
      prevTabPressed: rising('prevTab'),
      nextTabPressed: rising('nextTab'),
      navUpPressed: this.checkNavRepeat('navUp', cur.navUp, now),
      navDownPressed: this.checkNavRepeat('navDown', cur.navDown, now),
      navLeftPressed: this.checkNavRepeat('navLeft', cur.navLeft, now),
      navRightPressed: this.checkNavRepeat('navRight', cur.navRight, now),
      anyInput:
        Math.abs(moveX) > 0.05 ||
        Math.abs(moveZ) > 0.05 ||
        cur.shield ||
        cur.laser ||
        cur.bomb ||
        cur.dash ||
        cur.pause ||
        cur.confirm ||
        cur.back ||
        cur.navUp ||
        cur.navDown ||
        cur.navLeft ||
        cur.navRight,
    };

    this.prev = cur;
    return state;
  }

  public dispose(): void {
    window.removeEventListener('gamepadconnected', this.handleConnect);
    window.removeEventListener('gamepaddisconnected', this.handleDisconnect);
  }
}
