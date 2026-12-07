import type { ShipId } from '../types';
import type {
  CanvasAstronautView,
  CanvasBossView,
  CanvasEnemyView,
  CanvasPickupView,
  CanvasRenderState,
  ICanvasStyleRenderer,
} from './engineInterface';

const WORLD_X_SPAN = 10.6;
const WORLD_Z_MIN = -13.2;
const WORLD_Z_MAX = 11.2;

interface DustStar {
  nx: number;
  ny: number;
  speed: number;
  size: number;
  alpha: number;
  hue: string;
}

export class NeonVectorRenderer implements ICanvasStyleRenderer {
  private dust: DustStar[] = [];

  constructor() {
    const hues = ['#bae6fd', '#7dd3fc', '#ffffff', '#f5d0fe', '#a7f3d0'];
    for (let i = 0; i < 160; i++) {
      this.dust.push({
        nx: Math.random(),
        ny: Math.random(),
        speed: 0.04 + Math.random() * 0.2,
        size: i % 10 === 0 ? 2.4 : 1.2,
        alpha: 0.22 + Math.random() * 0.7,
        hue: hues[i % hues.length],
      });
    }
  }

  public resize(_width: number, _height: number): void {
    // Native HiDPI vector rendering adapts directly to width/height
  }

  private getField(width: number, height: number): { left: number; width: number; top: number; height: number; unit: number } {
    const fieldW = Math.min(width, height * 0.94);
    return {
      left: (width - fieldW) / 2,
      width: fieldW,
      top: 0,
      height,
      unit: fieldW / (WORLD_X_SPAN * 2),
    };
  }

  public worldToScreen(wx: number, wz: number, width: number, height: number): { sx: number; sy: number } {
    const f = this.getField(width, height);
    const nx = (wx + WORLD_X_SPAN) / (WORLD_X_SPAN * 2);
    const nz = (wz - WORLD_Z_MIN) / (WORLD_Z_MAX - WORLD_Z_MIN);
    return {
      sx: f.left + nx * f.width,
      sy: f.top + nz * f.height,
    };
  }

  public screenToWorld(sx: number, sy: number, width: number, height: number): { wx: number; wz: number } {
    const f = this.getField(width, height);
    const nx = (sx - f.left) / Math.max(1, f.width);
    const nz = (sy - f.top) / Math.max(1, f.height);
    return {
      wx: nx * (WORLD_X_SPAN * 2) - WORLD_X_SPAN,
      wz: WORLD_Z_MIN + nz * (WORLD_Z_MAX - WORLD_Z_MIN),
    };
  }

  /**
   * Multi-pass volumetric neon stroke: wide ambient glow -> saturated edge -> hot white filament.
   */
  private neonStroke(
    ctx: CanvasRenderingContext2D,
    color: string,
    width: number,
    coreAlpha = 0.9
  ): void {
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.globalCompositeOperation = 'lighter';

    ctx.strokeStyle = color;
    ctx.globalAlpha = 0.22;
    ctx.lineWidth = width * 4.2;
    ctx.stroke();

    ctx.globalAlpha = 0.88;
    ctx.shadowColor = color;
    ctx.shadowBlur = width * 5;
    ctx.lineWidth = width * 1.45;
    ctx.stroke();

    if (coreAlpha > 0) {
      ctx.shadowBlur = 0;
      ctx.strokeStyle = '#ffffff';
      ctx.globalAlpha = coreAlpha;
      ctx.lineWidth = Math.max(0.9, width * 0.58);
      ctx.stroke();
    }
    ctx.restore();
  }

  public render(ctx: CanvasRenderingContext2D, width: number, height: number, state: CanvasRenderState): void {
    const f = this.getField(width, height);
    const shakeX = state.screenShake > 0 ? (Math.random() - 0.5) * state.screenShake * 20 : 0;
    const shakeY = state.screenShake > 0 ? (Math.random() - 0.5) * state.screenShake * 20 : 0;

    ctx.save();
    ctx.translate(shakeX, shakeY);

    this.drawBackground(ctx, width, height, state);

    if (state.mode === 'hangar') {
      this.drawHangarShowcase(ctx, width, height, state);
    } else {
      for (const a of state.astronauts) this.drawAstronaut(ctx, width, height, f.unit, a);

      for (const s of state.stars) {
        const p = this.worldToScreen(s.x, s.z, width, height);
        this.drawNeonStar(ctx, p.sx, p.sy, f.unit * 0.45, s.age * 2.4);
      }

      for (const pk of state.pickups) this.drawPickup(ctx, width, height, f.unit, pk);
      for (const e of state.enemies) this.drawEnemy(ctx, width, height, f.unit, e);
      if (state.boss) this.drawBoss(ctx, width, height, f.unit, state.boss);

      // Orbital Laser Beam with jagged twin plasma lightning coils
      if (state.playerVisible && state.laserActive) {
        this.drawPlayerLaser(ctx, width, height, f.unit, state);
      }

      // Smooth tapering engine ribbon trail behind player ship
      if (state.playerVisible && state.playerTrail.length > 2) {
        this.drawPlayerTrail(ctx, width, height, f.unit, state);
      }

      if (state.playerVisible) {
        this.drawPlayer(ctx, width, height, f.unit, state);
      }

      this.drawProjectiles(ctx, width, height, f.unit, state);
      this.drawParticles(ctx, width, height, f.unit, state);
    }

    if (state.flashAlpha > 0.01) {
      ctx.fillStyle = state.flashColor;
      ctx.globalAlpha = Math.min(0.45, state.flashAlpha);
      ctx.fillRect(-24, -24, width + 48, height + 48);
      ctx.globalAlpha = 1;
    }

    ctx.restore();
  }

  private drawBackground(ctx: CanvasRenderingContext2D, width: number, height: number, state: CanvasRenderState): void {
    const theme = state.stageTheme;
    // Deep midnight obsidian space with subtle atmospheric nebula vignette
    ctx.fillStyle = theme === 'shipyard' ? '#020510' : theme === 'asteroids' ? '#090502' : '#080209';
    ctx.fillRect(0, 0, width, height);

    const glowA =
      theme === 'shipyard'
        ? 'rgba(14, 165, 233, 0.14)'
        : theme === 'asteroids'
          ? 'rgba(245, 158, 11, 0.14)'
          : 'rgba(225, 29, 72, 0.16)';
    const glowB =
      theme === 'shipyard'
        ? 'rgba(37, 99, 235, 0.10)'
        : theme === 'asteroids'
          ? 'rgba(180, 83, 9, 0.11)'
          : 'rgba(192, 38, 211, 0.11)';

    const gradA = ctx.createRadialGradient(width * 0.5, height * 0.28, 20, width * 0.5, height * 0.28, height * 0.65);
    gradA.addColorStop(0, glowA);
    gradA.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = gradA;
    ctx.fillRect(0, 0, width, height);

    const gradB = ctx.createRadialGradient(width * 0.5, height * 0.88, 20, width * 0.5, height * 0.88, height * 0.48);
    gradB.addColorStop(0, glowB);
    gradB.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = gradB;
    ctx.fillRect(0, 0, width, height);

    const gridColor =
      theme === 'shipyard'
        ? 'rgba(56, 189, 248, 0.085)'
        : theme === 'asteroids'
          ? 'rgba(245, 158, 11, 0.085)'
          : 'rgba(244, 63, 94, 0.095)';
    const majorColor =
      theme === 'shipyard'
        ? 'rgba(56, 189, 248, 0.2)'
        : theme === 'asteroids'
          ? 'rgba(251, 191, 36, 0.2)'
          : 'rgba(244, 63, 94, 0.22)';

    // Fine tactical coordinate grid + crosshair intersections
    const cell = Math.max(46, Math.round(height / 14));
    const offsetY = (state.scrollOffset * 46) % cell;
    ctx.strokeStyle = gridColor;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = (width % cell) / 2; x < width; x += cell) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
    }
    for (let y = offsetY; y < height; y += cell) {
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
    }
    ctx.stroke();

    // Crosshair tick markers at every 2nd grid intersection
    ctx.strokeStyle = majorColor;
    ctx.beginPath();
    let xi = 0;
    for (let x = (width % cell) / 2; x < width; x += cell, xi++) {
      if (xi % 2 !== 0) continue;
      let yi = 0;
      for (let y = offsetY; y < height; y += cell, yi++) {
        if (yi % 2 !== 0) continue;
        ctx.moveTo(x - 4, y);
        ctx.lineTo(x + 4, y);
        ctx.moveTo(x, y - 4);
        ctx.lineTo(x, y + 4);
      }
    }
    ctx.stroke();

    // Rotating concentric holographic radar arcs & degree ticks
    const radarY = ((state.scrollOffset * 26) % (height + 520)) - 260;
    ctx.save();
    ctx.translate(width * 0.5, radarY);
    ctx.strokeStyle = majorColor;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(0, 0, height * 0.2, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([12, 10]);
    ctx.rotate(state.time * 0.14);
    ctx.beginPath();
    ctx.arc(0, 0, height * 0.31, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // Detailed wireframe orbital ring station & sensor dish drifting on flanks (Neon Vector mockup homage!)
    this.drawWireframeStation(ctx, width * 0.85, ((state.scrollOffset * 22 + height * 0.72) % (height + 420)) - 210, 86, state.time * 0.15, majorColor);
    this.drawWireframeDish(ctx, width * 0.14, ((state.scrollOffset * 18 + height * 0.22) % (height + 380)) - 190, 56, -state.time * 0.18, majorColor);

    // Crisp luminous starlight dust
    for (const d of this.dust) {
      const y = ((d.ny + state.scrollOffset * d.speed * 0.085) % 1) * height;
      ctx.fillStyle = d.hue;
      ctx.globalAlpha = d.alpha;
      ctx.fillRect(d.nx * width, y, d.size, d.size);
    }
    ctx.globalAlpha = 1;
  }

  private drawWireframeStation(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    r: number,
    rot: number,
    color: string
  ): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-0.28);
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.3;
    // Outer + inner orbital habitat rings
    ctx.beginPath();
    ctx.ellipse(0, 0, r, r * 0.42, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 0.68, r * 0.28, 0, 0, Math.PI * 2);
    ctx.stroke();
    // Central spire mast
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.82);
    ctx.lineTo(0, r * 0.72);
    ctx.moveTo(-r * 0.22, -r * 0.28);
    ctx.lineTo(0, -r * 0.82);
    ctx.lineTo(r * 0.22, -r * 0.28);
    ctx.stroke();
    // Rotating radial spokes
    for (let i = 0; i < 6; i++) {
      const a = rot + (i / 6) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r * 0.24, Math.sin(a) * r * 0.1);
      ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r * 0.42);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawWireframeDish(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    r: number,
    rot: number,
    color: string
  ): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.1;
    this.tracePolygon(ctx, 0, 0, r, 8);
    ctx.stroke();
    this.tracePolygon(ctx, 0, 0, r * 0.56, 8);
    ctx.stroke();
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r * 0.2, Math.sin(a) * r * 0.2);
      ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawHangarShowcase(ctx: CanvasRenderingContext2D, width: number, height: number, state: CanvasRenderState): void {
    const cx = width > 900 ? width * 0.3 : width * 0.5;
    const cy = height * 0.5 + Math.sin(state.time * 2) * 9;
    const scale = Math.min(width, height) * 0.145;
    const accent = state.shipId === 'aegis' ? '#fbbf24' : state.shipId === 'spectre' ? '#34d399' : '#38bdf8';

    // Multi-ring rotating holographic turntable display
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(state.time * 0.25);
    ctx.strokeStyle = accent;
    ctx.globalAlpha = 0.26;
    ctx.lineWidth = 1.5;
    this.tracePolygon(ctx, 0, 0, scale * 1.48, 6);
    ctx.stroke();
    ctx.rotate(-state.time * 0.55);
    ctx.setLineDash([14, 8]);
    ctx.beginPath();
    ctx.arc(0, 0, scale * 1.82, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    this.drawVectorShip(ctx, cx, cy, scale * 0.78, state.shipId, Math.sin(state.time * 1.2) * 0.14, state.time, 0);
  }

  private drawPlayerTrail(ctx: CanvasRenderingContext2D, width: number, height: number, unit: number, state: CanvasRenderState): void {
    const color = state.shipId === 'aegis' ? '#fbbf24' : state.shipId === 'spectre' ? '#34d399' : '#38bdf8';
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const side of [-0.3, 0.3]) {
      for (let i = 0; i < state.playerTrail.length - 1; i++) {
        const a = state.playerTrail[i];
        const b = state.playerTrail[i + 1];
        const p1 = this.worldToScreen(a.x + side, a.z + 0.65, width, height);
        const p2 = this.worldToScreen(b.x + side, b.z + 0.65 + i * 0.08, width, height);
        const t = 1 - i / state.playerTrail.length;
        ctx.strokeStyle = color;
        ctx.globalAlpha = t * 0.45;
        ctx.lineWidth = Math.max(1, unit * 0.24 * t);
        ctx.beginPath();
        ctx.moveTo(p1.sx, p1.sy);
        ctx.lineTo(p2.sx, p2.sy);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  private drawPlayer(ctx: CanvasRenderingContext2D, width: number, height: number, unit: number, state: CanvasRenderState): void {
    const p = this.worldToScreen(state.playerX, state.playerZ, width, height);
    const bank = Math.max(-0.32, Math.min(0.32, state.playerVx * 0.02));
    this.drawVectorShip(ctx, p.sx, p.sy, unit * 1.12, state.shipId, bank, state.time, state.muzzleFlash);

    // Layered Crystalline Hex Shield
    if (state.shieldRatio > 0) {
      ctx.save();
      ctx.translate(p.sx, p.sy);
      ctx.rotate(state.time * 1.5);
      this.tracePolygon(ctx, 0, 0, unit * 1.68, 6);
      ctx.fillStyle = 'rgba(14, 165, 233, 0.14)';
      ctx.fill();
      this.neonStroke(ctx, '#38bdf8', 2.2, 0.85);
      ctx.rotate(-state.time * 2.8);
      this.tracePolygon(ctx, 0, 0, unit * 1.4, 6);
      ctx.strokeStyle = 'rgba(125, 211, 252, 0.42)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawVectorShip(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    size: number,
    shipId: ShipId,
    bank: number,
    time: number,
    muzzleFlash: number
  ): void {
    const color = shipId === 'aegis' ? '#fbbf24' : shipId === 'spectre' ? '#34d399' : '#38bdf8';
    const fillDark =
      shipId === 'aegis'
        ? 'rgba(180, 83, 9, 0.32)'
        : shipId === 'spectre'
          ? 'rgba(5, 150, 105, 0.30)'
          : 'rgba(2, 132, 199, 0.32)';
    const fillBright =
      shipId === 'aegis'
        ? 'rgba(253, 224, 71, 0.32)'
        : shipId === 'spectre'
          ? 'rgba(110, 231, 183, 0.32)'
          : 'rgba(125, 211, 252, 0.32)';

    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1 - Math.abs(bank) * 0.34, 1);

    // Twin luminous plasma thruster plumes
    const flame = size * (0.85 + Math.sin(time * 38) * 0.22);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const sx of [-0.26, 0.26]) {
      const grad = ctx.createLinearGradient(0, size * 0.6, 0, size * 0.6 + flame);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.35, color);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(size * (sx - 0.14), size * 0.62);
      ctx.lineTo(size * sx, size * 0.62 + flame);
      ctx.lineTo(size * (sx + 0.14), size * 0.62);
      ctx.closePath();
      ctx.fill();
    }
    if (muzzleFlash > 0.1) {
      ctx.fillStyle = '#e0f2fe';
      ctx.globalAlpha = muzzleFlash * 0.7;
      ctx.beginPath();
      ctx.arc(0, -size * 1.12, size * 0.28 * muzzleFlash, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Outer primary geometric silhouette
    ctx.beginPath();
    if (shipId === 'vanguard') {
      ctx.moveTo(0, -size * 1.24);
      ctx.lineTo(size * 0.34, -size * 0.22);
      ctx.lineTo(size * 1.26, size * 0.56);
      ctx.lineTo(size * 0.92, size * 0.76);
      ctx.lineTo(size * 0.52, size * 0.64);
      ctx.lineTo(size * 0.38, size * 0.94);
      ctx.lineTo(0, size * 0.68);
      ctx.lineTo(-size * 0.38, size * 0.94);
      ctx.lineTo(-size * 0.52, size * 0.64);
      ctx.lineTo(-size * 0.92, size * 0.76);
      ctx.lineTo(-size * 1.26, size * 0.56);
      ctx.lineTo(-size * 0.34, -size * 0.22);
    } else if (shipId === 'aegis') {
      ctx.moveTo(0, -size * 1.0);
      ctx.lineTo(size * 0.45, -size * 0.58);
      ctx.lineTo(size * 0.74, -size * 0.9);
      ctx.lineTo(size * 1.22, size * 0.32);
      ctx.lineTo(size * 0.95, size * 0.88);
      ctx.lineTo(size * 0.36, size * 0.72);
      ctx.lineTo(-size * 0.36, size * 0.72);
      ctx.lineTo(-size * 0.95, size * 0.88);
      ctx.lineTo(-size * 1.22, size * 0.32);
      ctx.lineTo(-size * 0.74, -size * 0.9);
      ctx.lineTo(-size * 0.45, -size * 0.58);
    } else {
      ctx.moveTo(0, -size * 1.35);
      ctx.lineTo(size * 1.32, size * 0.62);
      ctx.lineTo(size * 0.55, size * 0.46);
      ctx.lineTo(size * 0.28, size * 0.9);
      ctx.lineTo(0, size * 0.62);
      ctx.lineTo(-size * 0.28, size * 0.9);
      ctx.lineTo(-size * 0.55, size * 0.46);
      ctx.lineTo(-size * 1.32, size * 0.62);
    }
    ctx.closePath();
    ctx.fillStyle = fillDark;
    ctx.fill();
    this.neonStroke(ctx, color, 2.0, 0.95);

    // Internal crystalline hull facets & wing ribs
    ctx.beginPath();
    ctx.moveTo(0, -size * 0.82);
    ctx.lineTo(size * 0.24, size * 0.08);
    ctx.lineTo(0, size * 0.52);
    ctx.lineTo(-size * 0.24, size * 0.08);
    ctx.closePath();
    ctx.fillStyle = fillBright;
    ctx.fill();
    this.neonStroke(ctx, '#e0f2fe', 1.2, 0.8);

    // Wing rib circuit lines
    ctx.beginPath();
    ctx.moveTo(-size * 0.3, size * 0.08);
    ctx.lineTo(-size * 0.92, size * 0.52);
    ctx.moveTo(size * 0.3, size * 0.08);
    ctx.lineTo(size * 0.92, size * 0.52);
    this.neonStroke(ctx, color, 1.0, 0.5);

    ctx.restore();
  }

  private drawPlayerLaser(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    unit: number,
    state: CanvasRenderState
  ): void {
    const pp = this.worldToScreen(state.playerX, state.playerZ, width, height);
    const pulse = 1 + Math.sin(state.time * 52) * 0.16;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    // Outer ambient bloom column
    ctx.fillStyle = 'rgba(14, 165, 233, 0.24)';
    ctx.fillRect(pp.sx - unit * 1.35 * pulse, 0, unit * 2.7 * pulse, pp.sy - unit * 0.9);
    // Mid blazing cyan beam
    ctx.fillStyle = 'rgba(125, 211, 252, 0.72)';
    ctx.fillRect(pp.sx - unit * 0.52 * pulse, 0, unit * 1.04 * pulse, pp.sy - unit * 0.9);
    // Pure white core
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(pp.sx - unit * 0.2, 0, unit * 0.4, pp.sy - unit * 0.9);

    // Twin swirling electric plasma helices around the beam
    for (const phase of [0, Math.PI]) {
      ctx.beginPath();
      for (let y = pp.sy - unit; y >= 0; y -= 18) {
        const wave = Math.sin(y * 0.045 + state.time * 28 + phase) * unit * 0.75;
        if (y === pp.sy - unit) ctx.moveTo(pp.sx + wave, y);
        else ctx.lineTo(pp.sx + wave, y);
      }
      this.neonStroke(ctx, '#38bdf8', 1.4, 0.8);
    }
    ctx.restore();
  }

  private drawEnemy(ctx: CanvasRenderingContext2D, width: number, height: number, unit: number, e: CanvasEnemyView): void {
    const p = this.worldToScreen(e.x, e.z, width, height);
    const r = e.radius * unit;
    const stroke = e.hitFlash > 0 ? '#ffffff' : e.kind === 'interceptor' ? '#e879f9' : '#f43f5e';
    const fill = e.hitFlash > 0 ? 'rgba(255,255,255,0.48)' : e.kind === 'interceptor' ? 'rgba(217, 70, 239, 0.22)' : 'rgba(225, 29, 72, 0.22)';

    ctx.save();
    ctx.translate(p.sx, p.sy);

    if (e.kind === 'scout') {
      ctx.beginPath();
      ctx.moveTo(0, r * 1.15);
      ctx.lineTo(r * 1.02, -r * 0.65);
      ctx.lineTo(r * 0.35, -r * 0.32);
      ctx.lineTo(0, -r * 0.72);
      ctx.lineTo(-r * 0.35, -r * 0.32);
      ctx.lineTo(-r * 1.02, -r * 0.65);
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
      this.neonStroke(ctx, stroke, 1.7, 0.85);
      // Inner core diamond
      ctx.beginPath();
      ctx.moveTo(0, r * 0.45);
      ctx.lineTo(r * 0.25, -r * 0.1);
      ctx.lineTo(0, -r * 0.35);
      ctx.lineTo(-r * 0.25, -r * 0.1);
      ctx.closePath();
      this.neonStroke(ctx, '#fb923c', 1.0, 0.9);
    } else if (e.kind === 'interceptor') {
      ctx.beginPath();
      ctx.moveTo(0, r * 1.25);
      ctx.lineTo(r * 0.42, 0);
      ctx.lineTo(r * 1.18, -r * 0.85);
      ctx.lineTo(r * 0.52, -r * 0.52);
      ctx.lineTo(0, -r * 0.85);
      ctx.lineTo(-r * 0.52, -r * 0.52);
      ctx.lineTo(-r * 1.18, -r * 0.85);
      ctx.lineTo(-r * 0.42, 0);
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
      this.neonStroke(ctx, stroke, 1.8, 0.85);
    } else if (e.kind === 'turret') {
      this.tracePolygon(ctx, 0, 0, r * 0.95, 8);
      ctx.fillStyle = fill;
      ctx.fill();
      this.neonStroke(ctx, '#f43f5e', 1.8, 0.7);
      this.tracePolygon(ctx, 0, 0, r * 0.52, 8);
      this.neonStroke(ctx, '#fb923c', 1.1, 0.5);
      ctx.rotate(-e.aimAngle);
      ctx.beginPath();
      ctx.moveTo(-r * 0.22, 0);
      ctx.lineTo(-r * 0.22, r * 1.12);
      ctx.moveTo(r * 0.22, 0);
      ctx.lineTo(r * 0.22, r * 1.12);
      this.neonStroke(ctx, '#fb923c', 2.0, 0.95);
    } else if (e.kind === 'frigate') {
      // Layered armored hex cruiser
      this.tracePolygon(ctx, 0, 0, r * 1.05, 6);
      ctx.fillStyle = fill;
      ctx.fill();
      this.neonStroke(ctx, stroke, 2.1, 0.85);
      this.tracePolygon(ctx, 0, 0, r * 0.62, 6);
      this.neonStroke(ctx, '#e879f9', 1.4, 0.8);
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.26, 0, Math.PI * 2);
      this.neonStroke(ctx, '#fde047', 1.5, 1.0);
    } else {
      ctx.rotate(e.age * 2.5);
      this.tracePolygon(ctx, 0, 0, r * 0.92, 6);
      ctx.fillStyle = fill;
      ctx.fill();
      this.neonStroke(ctx, '#f43f5e', 1.8, 0.8);
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.36, 0, Math.PI * 2);
      this.neonStroke(ctx, '#fde047', 1.6, 1.0);
    }
    ctx.restore();

    if ((e.kind === 'frigate' || e.kind === 'turret') && e.hp < e.maxHp) {
      const w = r * 2.2;
      const ratio = Math.max(0, e.hp / Math.max(1, e.maxHp));
      ctx.fillStyle = 'rgba(2, 6, 23, 0.85)';
      ctx.fillRect(p.sx - w / 2, p.sy - r - 12, w, 4);
      ctx.fillStyle = '#f43f5e';
      ctx.fillRect(p.sx - w / 2, p.sy - r - 12, w * ratio, 4);
    }
  }

  private drawBoss(ctx: CanvasRenderingContext2D, width: number, height: number, unit: number, b: CanvasBossView): void {
    const p = this.worldToScreen(b.x, b.z, width, height);
    const primary = b.stageId === 2 ? '#f59e0b' : b.stageId === 3 ? '#f43f5e' : '#e11d48';
    const secondary = b.stageId === 2 ? '#fde047' : '#e879f9';

    // Boss hyper-beam telegraph & fire
    for (const bxOff of b.beamOffsetsX) {
      const bp = this.worldToScreen(b.x + bxOff, b.z + 2.0, width, height);
      if (b.beamState === 'telegraph') {
        if (Math.floor(b.age * 18) % 2 === 0) {
          ctx.save();
          ctx.strokeStyle = '#fb7185';
          ctx.setLineDash([12, 8]);
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.moveTo(bp.sx, bp.sy);
          ctx.lineTo(bp.sx, height);
          ctx.stroke();
          ctx.restore();
        }
      } else if (b.beamState === 'firing') {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = 'rgba(244, 63, 94, 0.35)';
        ctx.fillRect(bp.sx - unit * 1.25, bp.sy, unit * 2.5, height - bp.sy);
        ctx.fillStyle = 'rgba(232, 121, 249, 0.65)';
        ctx.fillRect(bp.sx - unit * 0.65, bp.sy, unit * 1.3, height - bp.sy);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(bp.sx - unit * 0.25, bp.sy, unit * 0.5, height - bp.sy);
        ctx.restore();
      }
    }

    // Glowing energy conduits linking central core to flank modules
    for (const sp of b.subParts) {
      if (!sp.alive) continue;
      const wp = this.worldToScreen(sp.x, sp.z, width, height);
      ctx.beginPath();
      ctx.moveTo(p.sx, p.sy);
      ctx.lineTo(wp.sx, wp.sy);
      this.neonStroke(ctx, primary, 1.8, 0.7);
    }

    ctx.save();
    ctx.translate(p.sx, p.sy);

    // Outer holographic target ring with radial ticks
    ctx.save();
    ctx.rotate(-b.age * 0.35);
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.36)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(0, 0, unit * 3.25, 0, Math.PI * 2);
    ctx.stroke();
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * unit * 3.05, Math.sin(a) * unit * 3.05);
      ctx.lineTo(Math.cos(a) * unit * 3.45, Math.sin(a) * unit * 3.45);
      ctx.stroke();
    }
    ctx.restore();

    // 6 Armored Glowing Trapezoidal Petal Modules (Direct Neon Vector Mockup Homage!)
    ctx.save();
    ctx.rotate(b.age * (b.phase === 2 ? 0.6 : 0.2));
    for (let i = 0; i < 6; i++) {
      ctx.save();
      ctx.rotate((i / 6) * Math.PI * 2);
      ctx.beginPath();
      ctx.moveTo(-unit * 0.72, -unit * 1.42);
      ctx.lineTo(unit * 0.72, -unit * 1.42);
      ctx.lineTo(unit * 1.05, -unit * 2.55);
      ctx.lineTo(-unit * 1.05, -unit * 2.55);
      ctx.closePath();
      ctx.fillStyle = b.phase === 2 ? 'rgba(244, 63, 94, 0.36)' : 'rgba(190, 18, 60, 0.28)';
      ctx.fill();
      this.neonStroke(ctx, primary, 2.0, 0.8);
      // Inner armored panel slot inside each petal
      ctx.strokeStyle = secondary;
      ctx.lineWidth = 1.2;
      ctx.strokeRect(-unit * 0.55, -unit * 2.25, unit * 1.1, unit * 0.52);
      ctx.restore();
    }
    ctx.restore();

    // Dual counter-rotating central hexagonal reactor core
    ctx.save();
    ctx.rotate(-b.age * (b.phase === 2 ? 1.4 : 0.6));
    this.tracePolygon(ctx, 0, 0, unit * 1.22, 6);
    ctx.fillStyle = 'rgba(217, 70, 239, 0.25)';
    ctx.fill();
    this.neonStroke(ctx, secondary, 2.2, 0.9);
    ctx.restore();

    this.tracePolygon(ctx, 0, 0, unit * (0.62 + Math.sin(b.age * 11) * 0.08), 6);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    this.neonStroke(ctx, primary, 2.0, 1.0);
    ctx.restore();

    // Destructible flank hexagonal weapon bastions
    for (const sp of b.subParts) {
      if (!sp.alive) continue;
      const wp = this.worldToScreen(sp.x, sp.z, width, height);
      ctx.save();
      ctx.translate(wp.sx, wp.sy);
      ctx.rotate(b.age * 0.8);
      this.tracePolygon(ctx, 0, 0, unit * 1.15, 6);
      ctx.fillStyle = 'rgba(217, 70, 239, 0.28)';
      ctx.fill();
      this.neonStroke(ctx, secondary, 2.2, 0.9);
      this.tracePolygon(ctx, 0, 0, unit * 0.58, 6);
      this.neonStroke(ctx, primary, 1.4, 0.85);
      ctx.restore();
    }
  }

  private drawAstronaut(ctx: CanvasRenderingContext2D, width: number, height: number, unit: number, a: CanvasAstronautView): void {
    const p = this.worldToScreen(a.x, a.z, width, height);
    const r = unit * (1.38 + Math.sin(a.age * 5.5) * 0.08);

    ctx.save();
    ctx.beginPath();
    ctx.arc(p.sx, p.sy, r, 0, Math.PI * 2);
    ctx.fillStyle = a.beaming ? 'rgba(34, 197, 94, 0.22)' : 'rgba(34, 197, 94, 0.08)';
    ctx.fill();
    this.neonStroke(ctx, '#22c55e', 2.0, 0.85);

    if (a.progress > 0.02) {
      ctx.beginPath();
      ctx.arc(p.sx, p.sy, r * 0.76, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * a.progress);
      this.neonStroke(ctx, '#86efac', 3.0, 0.95);
    }

    // Crisp minimalist glowing astronaut icon
    ctx.fillStyle = '#ecfdf5';
    ctx.beginPath();
    ctx.arc(p.sx, p.sy - unit * 0.28, unit * 0.22, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(p.sx - unit * 0.16, p.sy - unit * 0.04, unit * 0.32, unit * 0.42);
    ctx.fillRect(p.sx - unit * 0.34, p.sy, unit * 0.68, unit * 0.12);
    ctx.restore();
  }

  private drawPickup(ctx: CanvasRenderingContext2D, width: number, height: number, unit: number, pk: CanvasPickupView): void {
    const p = this.worldToScreen(pk.x, pk.z, width, height);
    const colors: Record<CanvasPickupView['kind'], string> = {
      overdrive: '#38bdf8',
      repair: '#22c55e',
      shield: '#0ea5e9',
      laser: '#f43f5e',
      bomb: '#facc15',
    };
    const col = colors[pk.kind];
    ctx.save();
    ctx.translate(p.sx, p.sy);
    ctx.rotate(pk.age * 2.4);
    this.tracePolygon(ctx, 0, 0, unit * 0.62, 4);
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fill();
    this.neonStroke(ctx, col, 2.0, 0.95);
    ctx.restore();
  }

  private drawProjectiles(ctx: CanvasRenderingContext2D, width: number, height: number, unit: number, state: CanvasRenderState): void {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const pr of state.projectiles) {
      const p = this.worldToScreen(pr.x, pr.z, width, height);
      if (pr.fromPlayer) {
        if (pr.kind === 'missile') {
          const ang = Math.atan2(pr.vx, -pr.vz);
          ctx.save();
          ctx.translate(p.sx, p.sy);
          ctx.rotate(ang);
          ctx.beginPath();
          ctx.moveTo(0, -unit * 0.62);
          ctx.lineTo(unit * 0.22, unit * 0.35);
          ctx.lineTo(0, unit * 0.18);
          ctx.lineTo(-unit * 0.22, unit * 0.35);
          ctx.closePath();
          this.neonStroke(ctx, '#fde047', 1.8, 1.0);
          ctx.restore();
        } else if (pr.kind === 'wing') {
          ctx.beginPath();
          ctx.moveTo(p.sx, p.sy - unit * 0.52);
          ctx.lineTo(p.sx - pr.vx * 0.5, p.sy + unit * 0.48);
          this.neonStroke(ctx, '#34d399', 1.6, 0.95);
        } else {
          // Razor-sharp glowing cyan laser needles with arrowheads
          const col = pr.kind === 'overdrive' ? '#7dd3fc' : '#38bdf8';
          ctx.beginPath();
          ctx.moveTo(p.sx, p.sy - unit * 0.85);
          ctx.lineTo(p.sx, p.sy + unit * 0.55);
          this.neonStroke(ctx, col, 2.0, 1.0);
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.moveTo(p.sx, p.sy - unit * 0.95);
          ctx.lineTo(p.sx + unit * 0.14, p.sy - unit * 0.65);
          ctx.lineTo(p.sx - unit * 0.14, p.sy - unit * 0.65);
          ctx.closePath();
          ctx.fill();
        }
      } else {
        // Velocity-oriented glowing magenta/crimson bullet-hell plasma lances with pure-white cores!
        const ang = Math.atan2(pr.vx, pr.vz);
        const len = unit * (pr.kind === 'enemyHeavy' ? 0.66 : 0.5);
        const wid = unit * (pr.kind === 'enemyHeavy' ? 0.28 : 0.21);
        const glow = pr.kind === 'enemyHeavy' ? '#f43f5e' : '#e879f9';

        ctx.save();
        ctx.translate(p.sx, p.sy);
        ctx.rotate(-ang);
        ctx.beginPath();
        ctx.ellipse(0, 0, wid, len, 0, 0, Math.PI * 2);
        ctx.fillStyle = glow;
        ctx.shadowColor = glow;
        ctx.shadowBlur = 14;
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.beginPath();
        ctx.ellipse(0, 0, wid * 0.48, len * 0.62, 0, 0, Math.PI * 2);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
        ctx.restore();
      }
    }
    ctx.restore();
  }

  private drawParticles(ctx: CanvasRenderingContext2D, width: number, height: number, unit: number, state: CanvasRenderState): void {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const pt of state.particles) {
      if (pt.kind === 'smoke') continue;
      const p = this.worldToScreen(pt.x, pt.z, width, height);
      const ratio = Math.max(0, pt.life / Math.max(0.01, pt.maxLife));
      ctx.globalAlpha = ratio;

      if (pt.kind === 'ring') {
        const rad = unit * pt.size * (1.25 - ratio) * 2.5;
        ctx.beginPath();
        ctx.arc(p.sx, p.sy, Math.max(3, rad), 0, Math.PI * 2);
        this.neonStroke(ctx, pt.color, 2.0, 0.8);
      } else if (pt.kind === 'arc' && pt.endX !== undefined && pt.endZ !== undefined) {
        // Branching jagged multi-segment electric lightning bolt + impact flare!
        const ep = this.worldToScreen(pt.endX, pt.endZ, width, height);
        const segs = 5;
        ctx.beginPath();
        ctx.moveTo(p.sx, p.sy);
        let prevX = p.sx;
        let prevY = p.sy;
        for (let s = 1; s < segs; s++) {
          const t = s / segs;
          const jx = p.sx + (ep.sx - p.sx) * t + (Math.random() - 0.5) * 26;
          const jy = p.sy + (ep.sy - p.sy) * t + (Math.random() - 0.5) * 26;
          ctx.lineTo(jx, jy);
          if (s === 2 || s === 3) {
            // Forked side lightning branch
            ctx.moveTo(jx, jy);
            ctx.lineTo(jx + (Math.random() - 0.5) * 34, jy + (Math.random() - 0.5) * 34);
            ctx.moveTo(jx, jy);
          }
          prevX = jx;
          prevY = jy;
        }
        ctx.lineTo(ep.sx, ep.sy);
        void prevX;
        void prevY;
        this.neonStroke(ctx, '#38bdf8', 1.9, 1.0);
        // Impact electric star flare
        ctx.beginPath();
        ctx.arc(ep.sx, ep.sy, unit * 0.45, 0, Math.PI * 2);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
      } else if (pt.kind === 'debris') {
        // Spinning glowing polygonal neon hull shards
        ctx.save();
        ctx.translate(p.sx, p.sy);
        ctx.rotate(pt.rot ?? 0);
        const sz = unit * pt.size * 0.55;
        ctx.beginPath();
        ctx.moveTo(0, -sz);
        ctx.lineTo(sz * 0.85, sz * 0.55);
        ctx.lineTo(-sz * 0.75, sz * 0.35);
        ctx.closePath();
        this.neonStroke(ctx, pt.color, 1.2, 0.8);
        ctx.restore();
      } else if (pt.kind === 'explosion') {
        // Jagged geometric crimson/gold sunburst blast star
        const rad = unit * pt.size * (0.6 + (1 - ratio) * 0.9);
        ctx.save();
        ctx.translate(p.sx, p.sy);
        ctx.beginPath();
        for (let k = 0; k < 12; k++) {
          const rr = k % 2 === 0 ? rad : rad * 0.45;
          const a = (k / 12) * Math.PI * 2;
          const px = Math.cos(a) * rr;
          const py = Math.sin(a) * rr;
          if (k === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fillStyle = pt.color;
        ctx.shadowColor = pt.color;
        ctx.shadowBlur = 14;
        ctx.fill();
        ctx.restore();
      } else {
        // Crisp radial neon spark streaks
        ctx.beginPath();
        ctx.moveTo(p.sx, p.sy);
        ctx.lineTo(p.sx - pt.vx * 1.2, p.sy - pt.vz * 1.2);
        this.neonStroke(ctx, pt.color, 1.2, 0.9);
      }
    }
    ctx.restore();
  }

  private drawNeonStar(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, rot: number): void {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rot);
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const rad = i % 2 === 0 ? r : r * 0.45;
      const a = (i * Math.PI) / 5 - Math.PI / 2;
      const x = Math.cos(a) * rad;
      const y = Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fillStyle = 'rgba(250, 204, 21, 0.42)';
    ctx.fill();
    this.neonStroke(ctx, '#facc15', 1.6, 0.95);
    ctx.restore();
  }

  private tracePolygon(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, sides: number): void {
    ctx.beginPath();
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * Math.PI * 2 - Math.PI / 2;
      const x = cx + Math.cos(a) * r;
      const y = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
  }
}
