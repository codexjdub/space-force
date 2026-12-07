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
}

export class NeonVectorRenderer implements ICanvasStyleRenderer {
  private dust: DustStar[] = [];

  constructor() {
    for (let i = 0; i < 120; i++) {
      this.dust.push({
        nx: Math.random(),
        ny: Math.random(),
        speed: 0.04 + Math.random() * 0.16,
        size: i % 8 === 0 ? 2.2 : 1.2,
        alpha: 0.25 + Math.random() * 0.65,
      });
    }
  }

  public resize(_width: number, _height: number): void {
    // High-DPI vector rendering adapts directly to width/height each frame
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

  public render(ctx: CanvasRenderingContext2D, width: number, height: number, state: CanvasRenderState): void {
    const f = this.getField(width, height);
    const shakeX = state.screenShake > 0 ? (Math.random() - 0.5) * state.screenShake * 18 : 0;
    const shakeY = state.screenShake > 0 ? (Math.random() - 0.5) * state.screenShake * 18 : 0;

    ctx.save();
    ctx.translate(shakeX, shakeY);

    this.drawBackground(ctx, width, height, state);

    if (state.mode === 'hangar') {
      this.drawHangarShowcase(ctx, width, height, state);
    } else {
      // Stranded astronauts
      for (const a of state.astronauts) {
        this.drawAstronaut(ctx, width, height, f.unit, a);
      }

      // Golden vector stars
      for (const s of state.stars) {
        const p = this.worldToScreen(s.x, s.z, width, height);
        this.drawNeonStar(ctx, p.sx, p.sy, f.unit * 0.42, s.age * 2.5);
      }

      // Pickups
      for (const pk of state.pickups) {
        this.drawPickup(ctx, width, height, f.unit, pk);
      }

      // Enemies
      for (const e of state.enemies) {
        this.drawEnemy(ctx, width, height, f.unit, e);
      }

      // Hexagonal Neon Boss
      if (state.boss) {
        this.drawBoss(ctx, width, height, f.unit, state.boss);
      }

      // Orbital Laser Beam
      if (state.playerVisible && state.laserActive) {
        const pp = this.worldToScreen(state.playerX, state.playerZ, width, height);
        const pulse = 1 + Math.sin(state.time * 48) * 0.16;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = 'rgba(56, 189, 248, 0.25)';
        ctx.fillRect(pp.sx - f.unit * 1.05 * pulse, 0, f.unit * 2.1 * pulse, pp.sy - f.unit * 0.8);
        ctx.fillStyle = 'rgba(125, 211, 252, 0.72)';
        ctx.fillRect(pp.sx - f.unit * 0.45 * pulse, 0, f.unit * 0.9 * pulse, pp.sy - f.unit * 0.8);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(pp.sx - f.unit * 0.16, 0, f.unit * 0.32, pp.sy - f.unit * 0.8);
        // Jagged electric plasma filament along the laser core
        ctx.strokeStyle = '#7dd3fc';
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (let y = pp.sy - f.unit; y >= 0; y -= 24) {
          const jitter = (Math.random() - 0.5) * f.unit * 0.7;
          if (y === pp.sy - f.unit) ctx.moveTo(pp.sx, y);
          else ctx.lineTo(pp.sx + jitter, y);
        }
        ctx.stroke();
        ctx.restore();
      }

      // Player Starfighter
      if (state.playerVisible) {
        this.drawPlayer(ctx, width, height, f.unit, state);
      }

      // Projectiles & Electric Wing Arcs
      this.drawProjectiles(ctx, width, height, f.unit, state);

      // Geometric Shockwaves & Shards
      this.drawParticles(ctx, width, height, f.unit, state);
    }

    if (state.flashAlpha > 0.01) {
      ctx.fillStyle = state.flashColor;
      ctx.globalAlpha = Math.min(0.45, state.flashAlpha);
      ctx.fillRect(-20, -20, width + 40, height + 40);
      ctx.globalAlpha = 1;
    }

    ctx.restore();
  }

  private drawBackground(ctx: CanvasRenderingContext2D, width: number, height: number, state: CanvasRenderState): void {
    const theme = state.stageTheme;
    ctx.fillStyle = theme === 'shipyard' ? '#020612' : theme === 'asteroids' ? '#0a0603' : '#09030a';
    ctx.fillRect(0, 0, width, height);

    const gridColor =
      theme === 'shipyard'
        ? 'rgba(56, 189, 248, 0.085)'
        : theme === 'asteroids'
          ? 'rgba(245, 158, 11, 0.085)'
          : 'rgba(244, 63, 94, 0.095)';
    const accentStroke =
      theme === 'shipyard'
        ? 'rgba(56, 189, 248, 0.22)'
        : theme === 'asteroids'
          ? 'rgba(245, 158, 11, 0.22)'
          : 'rgba(244, 63, 94, 0.24)';

    // Subtle tactical radar coordinate grid scrolling cleanly
    const cell = Math.max(44, Math.round(height / 14));
    const offsetY = (state.scrollOffset * 42) % cell;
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

    // Subtle concentric orbital radar rings
    ctx.strokeStyle = accentStroke;
    ctx.lineWidth = 1.2;
    const radarY = ((state.scrollOffset * 28) % (height + 420)) - 210;
    ctx.beginPath();
    ctx.arc(width * 0.5, radarY, height * 0.22, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(width * 0.5, radarY, height * 0.34, 0, Math.PI * 2);
    ctx.stroke();

    // Wireframe orbital ring-station silhouette drifting on flank (homage to Neon Vector mockup!)
    const stX = width * 0.84;
    const stY = ((state.scrollOffset * 22 + height * 0.65) % (height + 360)) - 180;
    ctx.save();
    ctx.translate(stX, stY);
    ctx.rotate(state.time * 0.12);
    ctx.strokeStyle = accentStroke;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(0, 0, 74, 34, -0.25, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(0, 0, 44, 19, -0.25, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, -48);
    ctx.lineTo(0, 48);
    ctx.stroke();
    ctx.restore();

    // Starlight dust
    for (const d of this.dust) {
      const y = ((d.ny + state.scrollOffset * d.speed * 0.08) % 1) * height;
      ctx.fillStyle = `rgba(186, 230, 253, ${d.alpha})`;
      ctx.fillRect(d.nx * width, y, d.size, d.size);
    }
  }

  private drawHangarShowcase(ctx: CanvasRenderingContext2D, width: number, height: number, state: CanvasRenderState): void {
    const cx = width > 900 ? width * 0.3 : width * 0.5;
    const cy = height * 0.5 + Math.sin(state.time * 2) * 10;
    const scale = Math.min(width, height) * 0.13;

    // Holographic rotating wireframe hex halo behind starfighter
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(state.time * 0.35);
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.32)';
    ctx.lineWidth = 1.5;
    this.tracePolygon(ctx, 0, 0, scale * 1.45, 6);
    ctx.stroke();
    ctx.rotate(-state.time * 0.6);
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.18)';
    this.tracePolygon(ctx, 0, 0, scale * 1.85, 6);
    ctx.stroke();
    ctx.restore();

    this.drawVectorShip(ctx, cx, cy, scale * 0.72, state.shipId, Math.sin(state.time * 1.3) * 0.14, state.time);
  }

  private drawPlayer(ctx: CanvasRenderingContext2D, width: number, height: number, unit: number, state: CanvasRenderState): void {
    const p = this.worldToScreen(state.playerX, state.playerZ, width, height);
    const bank = Math.max(-0.3, Math.min(0.3, state.playerVx * 0.02));
    this.drawVectorShip(ctx, p.sx, p.sy, unit * 1.05, state.shipId, bank, state.time);

    // Glowing Hex Energy Shield
    if (state.shieldRatio > 0) {
      ctx.save();
      ctx.translate(p.sx, p.sy);
      ctx.rotate(state.time * 1.8);
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2.5;
      ctx.shadowColor = '#38bdf8';
      ctx.shadowBlur = 14;
      this.tracePolygon(ctx, 0, 0, unit * 1.65, 6);
      ctx.stroke();
      ctx.fillStyle = 'rgba(14, 165, 233, 0.14)';
      ctx.fill();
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
    time: number
  ): void {
    const color = shipId === 'aegis' ? '#fbbf24' : shipId === 'spectre' ? '#34d399' : '#38bdf8';
    const fill =
      shipId === 'aegis'
        ? 'rgba(251, 191, 36, 0.22)'
        : shipId === 'spectre'
          ? 'rgba(52, 211, 153, 0.22)'
          : 'rgba(56, 189, 248, 0.22)';

    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1 - Math.abs(bank) * 0.35, 1);

    // Thruster glow cones
    const flame = size * (0.75 + Math.sin(time * 36) * 0.22);
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(-size * 0.36, size * 0.65);
    ctx.lineTo(-size * 0.22, size * 0.65 + flame);
    ctx.lineTo(-size * 0.08, size * 0.65);
    ctx.moveTo(size * 0.08, size * 0.65);
    ctx.lineTo(size * 0.22, size * 0.65 + flame);
    ctx.lineTo(size * 0.36, size * 0.65);
    ctx.fill();

    // Crisp luminous outer geometry
    ctx.shadowColor = color;
    ctx.shadowBlur = 14;
    ctx.strokeStyle = color;
    ctx.fillStyle = fill;
    ctx.lineWidth = 2.4;

    ctx.beginPath();
    if (shipId === 'vanguard') {
      ctx.moveTo(0, -size * 1.15);
      ctx.lineTo(size * 0.38, -size * 0.15);
      ctx.lineTo(size * 1.18, size * 0.58);
      ctx.lineTo(size * 0.55, size * 0.72);
      ctx.lineTo(size * 0.34, size * 0.92);
      ctx.lineTo(0, size * 0.65);
      ctx.lineTo(-size * 0.34, size * 0.92);
      ctx.lineTo(-size * 0.55, size * 0.72);
      ctx.lineTo(-size * 1.18, size * 0.58);
      ctx.lineTo(-size * 0.38, -size * 0.15);
    } else if (shipId === 'aegis') {
      ctx.moveTo(0, -size * 0.95);
      ctx.lineTo(size * 0.5, -size * 0.6);
      ctx.lineTo(size * 0.72, -size * 0.85);
      ctx.lineTo(size * 1.15, size * 0.3);
      ctx.lineTo(size * 0.92, size * 0.88);
      ctx.lineTo(size * 0.3, size * 0.72);
      ctx.lineTo(-size * 0.3, size * 0.72);
      ctx.lineTo(-size * 0.92, size * 0.88);
      ctx.lineTo(-size * 1.15, size * 0.3);
      ctx.lineTo(-size * 0.72, -size * 0.85);
      ctx.lineTo(-size * 0.5, -size * 0.6);
    } else {
      // Razor stealth delta
      ctx.moveTo(0, -size * 1.3);
      ctx.lineTo(size * 1.25, size * 0.62);
      ctx.lineTo(size * 0.45, size * 0.52);
      ctx.lineTo(0, size * 0.88);
      ctx.lineTo(-size * 0.45, size * 0.52);
      ctx.lineTo(-size * 1.25, size * 0.62);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Inner bright white cockpit spine
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, -size * 0.78);
    ctx.lineTo(size * 0.18, size * 0.05);
    ctx.lineTo(0, size * 0.38);
    ctx.lineTo(-size * 0.18, size * 0.05);
    ctx.closePath();
    ctx.stroke();

    ctx.restore();
  }

  private drawEnemy(ctx: CanvasRenderingContext2D, width: number, height: number, unit: number, e: CanvasEnemyView): void {
    const p = this.worldToScreen(e.x, e.z, width, height);
    const r = e.radius * unit;
    const stroke = e.hitFlash > 0 ? '#ffffff' : e.kind === 'interceptor' ? '#e879f9' : '#f43f5e';
    const fill = e.hitFlash > 0 ? 'rgba(255,255,255,0.45)' : 'rgba(244, 63, 94, 0.2)';

    ctx.save();
    ctx.translate(p.sx, p.sy);
    ctx.shadowColor = stroke;
    ctx.shadowBlur = 10;
    ctx.strokeStyle = stroke;
    ctx.fillStyle = fill;
    ctx.lineWidth = 2;

    if (e.kind === 'scout') {
      ctx.beginPath();
      ctx.moveTo(0, r * 1.1);
      ctx.lineTo(r * 0.95, -r * 0.7);
      ctx.lineTo(0, -r * 0.35);
      ctx.lineTo(-r * 0.95, -r * 0.7);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (e.kind === 'interceptor') {
      ctx.beginPath();
      ctx.moveTo(0, r * 1.15);
      ctx.lineTo(r * 0.45, 0);
      ctx.lineTo(r * 1.1, -r * 0.85);
      ctx.lineTo(0, -r * 0.45);
      ctx.lineTo(-r * 1.1, -r * 0.85);
      ctx.lineTo(-r * 0.45, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (e.kind === 'turret') {
      this.tracePolygon(ctx, 0, 0, r * 0.92, 8);
      ctx.fill();
      ctx.stroke();
      ctx.rotate(-e.aimAngle);
      ctx.strokeStyle = '#fb923c';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-r * 0.22, 0);
      ctx.lineTo(-r * 0.22, r * 1.05);
      ctx.moveTo(r * 0.22, 0);
      ctx.lineTo(r * 0.22, r * 1.05);
      ctx.stroke();
    } else if (e.kind === 'frigate') {
      this.tracePolygon(ctx, 0, 0, r * 1.0, 6);
      ctx.fill();
      ctx.stroke();
      this.tracePolygon(ctx, 0, 0, r * 0.55, 6);
      ctx.stroke();
    } else {
      // Spiked rotating neon mine
      ctx.rotate(e.age * 2.4);
      this.tracePolygon(ctx, 0, 0, r * 0.88, 6);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.35, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
    }
    ctx.restore();

    if ((e.kind === 'frigate' || e.kind === 'turret') && e.hp < e.maxHp) {
      const w = r * 2.1;
      const ratio = Math.max(0, e.hp / Math.max(1, e.maxHp));
      ctx.fillStyle = 'rgba(15, 23, 42, 0.8)';
      ctx.fillRect(p.sx - w / 2, p.sy - r - 10, w, 4);
      ctx.fillStyle = '#f43f5e';
      ctx.fillRect(p.sx - w / 2, p.sy - r - 10, w * ratio, 4);
    }
  }

  private drawBoss(ctx: CanvasRenderingContext2D, width: number, height: number, unit: number, b: CanvasBossView): void {
    const p = this.worldToScreen(b.x, b.z, width, height);
    const primary = b.stageId === 2 ? '#f59e0b' : b.stageId === 3 ? '#f43f5e' : '#e11d48';
    const secondary = b.stageId === 2 ? '#fde047' : '#d946ef';

    // Boss hyper-beam telegraph & fire
    for (const bxOff of b.beamOffsetsX) {
      const bp = this.worldToScreen(b.x + bxOff, b.z + 2.0, width, height);
      if (b.beamState === 'telegraph') {
        if (Math.floor(b.age * 18) % 2 === 0) {
          ctx.save();
          ctx.strokeStyle = '#fb7185';
          ctx.setLineDash([10, 8]);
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
        ctx.fillStyle = 'rgba(244, 63, 94, 0.42)';
        ctx.fillRect(bp.sx - unit * 0.95, bp.sy, unit * 1.9, height - bp.sy);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(bp.sx - unit * 0.28, bp.sy, unit * 0.56, height - bp.sy);
        ctx.restore();
      }
    }

    ctx.save();
    ctx.translate(p.sx, p.sy);
    ctx.shadowColor = primary;
    ctx.shadowBlur = 18;

    // Outer hexagonal tactical ring
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, unit * 3.1, 0, Math.PI * 2);
    ctx.stroke();

    // Central concentric hexagonal boss core (homage to Neon Vector mockup!)
    ctx.save();
    ctx.rotate(b.age * (b.phase === 2 ? 0.9 : 0.35));
    ctx.strokeStyle = primary;
    ctx.fillStyle = 'rgba(225, 29, 72, 0.24)';
    ctx.lineWidth = 3;
    this.tracePolygon(ctx, 0, 0, unit * 2.25, 6);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.rotate(-b.age * (b.phase === 2 ? 1.5 : 0.7));
    ctx.strokeStyle = secondary;
    ctx.lineWidth = 2.2;
    this.tracePolygon(ctx, 0, 0, unit * 1.35, 6);
    ctx.stroke();
    ctx.restore();

    // Glowing inner core
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, 0, unit * (0.42 + Math.sin(b.age * 10) * 0.08), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Destructible flank hexagonal modules
    for (const sp of b.subParts) {
      if (!sp.alive) continue;
      const wp = this.worldToScreen(sp.x, sp.z, width, height);
      ctx.save();
      ctx.strokeStyle = primary;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(p.sx, p.sy);
      ctx.lineTo(wp.sx, wp.sy);
      ctx.stroke();

      ctx.translate(wp.sx, wp.sy);
      ctx.shadowColor = secondary;
      ctx.shadowBlur = 14;
      ctx.fillStyle = 'rgba(217, 70, 239, 0.25)';
      ctx.strokeStyle = secondary;
      ctx.lineWidth = 2.5;
      this.tracePolygon(ctx, 0, 0, unit * 1.1, 6);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawAstronaut(ctx: CanvasRenderingContext2D, width: number, height: number, unit: number, a: CanvasAstronautView): void {
    const p = this.worldToScreen(a.x, a.z, width, height);
    const r = unit * (1.35 + Math.sin(a.age * 5.5) * 0.08);

    ctx.save();
    ctx.shadowColor = '#22c55e';
    ctx.shadowBlur = 14;
    ctx.strokeStyle = '#22c55e';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(p.sx, p.sy, r, 0, Math.PI * 2);
    ctx.stroke();

    if (a.progress > 0.02) {
      ctx.strokeStyle = '#86efac';
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.arc(p.sx, p.sy, r * 0.78, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * a.progress);
      ctx.stroke();
    }

    if (a.beaming) {
      ctx.fillStyle = 'rgba(52, 211, 153, 0.16)';
      ctx.beginPath();
      ctx.arc(p.sx, p.sy, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Minimalist vector astronaut silhouette inside ring
    ctx.fillStyle = '#dcfce7';
    ctx.beginPath();
    ctx.arc(p.sx, p.sy - unit * 0.26, unit * 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(p.sx - unit * 0.16, p.sy - unit * 0.04, unit * 0.32, unit * 0.42);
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
    ctx.rotate(pk.age * 2.5);
    ctx.shadowColor = col;
    ctx.shadowBlur = 12;
    ctx.strokeStyle = col;
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 2.2;
    this.tracePolygon(ctx, 0, 0, unit * 0.56, 4);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  private drawProjectiles(ctx: CanvasRenderingContext2D, width: number, height: number, unit: number, state: CanvasRenderState): void {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const pr of state.projectiles) {
      const p = this.worldToScreen(pr.x, pr.z, width, height);
      if (pr.fromPlayer) {
        if (pr.kind === 'missile') {
          ctx.shadowColor = '#fde047';
          ctx.shadowBlur = 10;
          ctx.strokeStyle = '#fde047';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(p.sx, p.sy - unit * 0.5);
          ctx.lineTo(p.sx, p.sy + unit * 0.4);
          ctx.stroke();
        } else if (pr.kind === 'wing') {
          // Crisp electric cyan-emerald wing bolts
          ctx.shadowColor = '#34d399';
          ctx.shadowBlur = 10;
          ctx.strokeStyle = '#34d399';
          ctx.lineWidth = 2.6;
          ctx.beginPath();
          ctx.moveTo(p.sx, p.sy - unit * 0.5);
          ctx.lineTo(p.sx - pr.vx * 0.45, p.sy + unit * 0.4);
          ctx.stroke();
        } else {
          ctx.shadowColor = '#38bdf8';
          ctx.shadowBlur = 12;
          ctx.strokeStyle = pr.kind === 'overdrive' ? '#7dd3fc' : '#38bdf8';
          ctx.lineWidth = 3.2;
          ctx.beginPath();
          ctx.moveTo(p.sx, p.sy - unit * 0.72);
          ctx.lineTo(p.sx, p.sy + unit * 0.45);
          ctx.stroke();
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(p.sx, p.sy - unit * 0.65);
          ctx.lineTo(p.sx, p.sy + unit * 0.35);
          ctx.stroke();
        }
      } else {
        // Ultra-readable glowing magenta/orange bullet-hell orbs with pure-white cores
        const r = unit * (pr.kind === 'enemyHeavy' ? 0.36 : 0.27);
        const glow = pr.kind === 'enemyHeavy' ? '#f43f5e' : '#e879f9';
        ctx.shadowColor = glow;
        ctx.shadowBlur = 12;
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(p.sx, p.sy, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(p.sx, p.sy, r * 0.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  private drawParticles(ctx: CanvasRenderingContext2D, width: number, height: number, unit: number, state: CanvasRenderState): void {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const pt of state.particles) {
      const p = this.worldToScreen(pt.x, pt.z, width, height);
      const ratio = Math.max(0, pt.life / Math.max(0.01, pt.maxLife));
      ctx.globalAlpha = ratio;
      if (pt.kind === 'ring') {
        const rad = unit * pt.size * (1.25 - ratio) * 2.4;
        ctx.strokeStyle = pt.color;
        ctx.shadowColor = pt.color;
        ctx.shadowBlur = 14;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(p.sx, p.sy, Math.max(3, rad), 0, Math.PI * 2);
        ctx.stroke();
      } else if (pt.kind === 'arc' && pt.endX !== undefined && pt.endZ !== undefined) {
        const ep = this.worldToScreen(pt.endX, pt.endZ, width, height);
        ctx.strokeStyle = '#38bdf8';
        ctx.shadowColor = '#38bdf8';
        ctx.shadowBlur = 12;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(p.sx, p.sy);
        const mx = (p.sx + ep.sx) / 2 + (Math.random() - 0.5) * 18;
        const my = (p.sy + ep.sy) / 2 + (Math.random() - 0.5) * 18;
        ctx.lineTo(mx, my);
        ctx.lineTo(ep.sx, ep.sy);
        ctx.stroke();
      } else {
        const rad = unit * pt.size * (pt.kind === 'explosion' ? 0.55 : 0.22);
        ctx.fillStyle = pt.color;
        ctx.shadowColor = pt.color;
        ctx.shadowBlur = 8;
        ctx.beginPath();
        ctx.arc(p.sx, p.sy, Math.max(1.5, rad), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  private drawNeonStar(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, rot: number): void {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rot);
    ctx.shadowColor = '#facc15';
    ctx.shadowBlur = 12;
    ctx.fillStyle = '#facc15';
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 1.4;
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
    ctx.fill();
    ctx.stroke();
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
