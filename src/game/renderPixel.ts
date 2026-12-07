import type { ShipId } from '../types';
import type {
  CanvasAstronautView,
  CanvasBossView,
  CanvasEnemyView,
  CanvasPickupView,
  CanvasRenderState,
  ICanvasStyleRenderer,
} from './engineInterface';

// World playfield bounds mapped onto the crisp pixel buffer
const WORLD_X_SPAN = 10.6;
const WORLD_Z_MIN = -13.2;
const WORLD_Z_MAX = 11.2;

type Palette = Record<string, string>;

function bakeSprite(rows: string[], palette: Palette): HTMLCanvasElement {
  const h = rows.length;
  const w = rows[0].length;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;
  for (let y = 0; y < h; y++) {
    const row = rows[y];
    for (let x = 0; x < w; x++) {
      const ch = row[x];
      const col = palette[ch];
      if (col) {
        g.fillStyle = col;
        g.fillRect(x, y, 1, 1);
      }
    }
  }
  return c;
}

const VANGUARD_SPRITE = [
  '........O........',
  '.......OWO.......',
  '.......OWO.......',
  '......OWCWO......',
  '......OWCWO......',
  '.....OOWCWOO.....',
  '.....OBWWBO......',
  '....OOBWWBOO.....',
  '...OOBWWWWBOO....',
  '..OOBBWWWWBBOO...',
  '.OOBBWWWWWWBBOO..',
  'OOBBWWBWWBWWBBOO.',
  'OOBWWWBWWBWWWBBOO',
  'OOBBWWBWWBWWBBOO.',
  '.OOOBWWWWWWBOOO..',
  '..OO.OOWWOO.OO...',
  '.....OODDOO......',
  '.....OO..OO......',
];

const AEGIS_SPRITE = [
  '.......OOO.......',
  '......OAAAO......',
  '.....OAWWWAO.....',
  '..OO.OAWCWAO.OO..',
  '.OSSOOWWCWWO.SSO.',
  '.OSSOOWWWWWO.SSO.',
  'OASSOWWWWWWOSSAO.',
  'OASSOWWWWWWOSSAO.',
  'OASSOWWAAWWOSSAO.',
  'OASSOWWAAWWOSSAO.',
  'OASSOWWWWWWOSSAO.',
  'OASSOWWWWWWOSSAO.',
  'OASSOOWWWWO.SSAO.',
  '.OSSO.OOOO..SSO..',
  '..OO..ODDO...OO..',
  '......O..O.......',
];

const SPECTRE_SPRITE = [
  '........O........',
  '.......ODO.......',
  '.......OEO.......',
  '......ODEDO......',
  '......ODCDO......',
  '.....ODDCDO......',
  '....ODDDCDDO.....',
  '...ODEDDDDEDO....',
  '..ODEDDDDDDEDO...',
  '.ODEDDDDDDDDEDO..',
  'ODEDDDDDDDDDDEDO.',
  'OEDDDDDDDDDDDDEO.',
  'OODDDDDDDDDDDDOO.',
  '..OOODDDDDDOOO...',
  '....OODDDDOO.....',
  '.....OO..OO......',
];

const SCOUT_SPRITE = [
  '..OO.......OO..',
  '.ORRO.....ORRO.',
  'ORRRRO...ORRRRO',
  'ORRDROOOORDRRO.',
  '.ORDRRRRRRDRO..',
  '..ORRRYYRRRO...',
  '...ORRRRRRO....',
  '....ORRRRO.....',
  '.....ORRO......',
  '......OO.......',
];

const INTERCEPTOR_SPRITE = [
  '.OO...........OO.',
  'OPO...........OPO',
  'OPRO..OOOOO..ORPO',
  'OPRROOPPPPOORRRPO',
  'OPRROPRRRRRORRRPO',
  '.OPRRPRRYRRPRRPO.',
  '..OPRPRRRRRPRPO..',
  '...OPPRRRRPPPO...',
  '....OOPRRRPOO....',
  '......OPRPO......',
  '.......OOO.......',
];

const FRIGATE_SPRITE = [
  '.....OOOOOOO.....',
  '...OODDDDDDDOO...',
  '..ODDRRRRRRRDDO..',
  '.ODDRRDDDDDRRDDO.',
  'OODDRRDYYYDRRDDOO',
  'OODDRRDYYYDRRDDOO',
  'OODDRRDDDDDRRDDOO',
  'OODDRRRRRRRRRDDOO',
  'OODDDDRRRRRDDDDDO',
  '.OODDDRRRRRDDDOO.',
  '..OODDRRRRRDDOO..',
  '...OOORRRRROOO...',
  '....OO.OOO.OO....',
];

const STAR_SPRITE = [
  '....O....',
  '...OYO...',
  '...OYO...',
  'OOOYWYOOO',
  'OYYYYYYYO',
  '.OYYYYYO.',
  '..OYYYO..',
  '.OYYOYYO.',
  '.OO...OO.',
];

const ASTRONAUT_SPRITE = [
  '...OOOO...',
  '..OWWWWO..',
  '..OWGGWO..',
  '.OOWWWWO..',
  'OWOOWWOOOW',
  'O..OWWO..O',
  '...OWWO...',
  '...O..O...',
  '..OO..OO..',
];

interface BgStar {
  x: number;
  y: number;
  speed: number;
  color: string;
  size: number;
}

export class PixelArtRenderer implements ICanvasStyleRenderer {
  private readonly buf: HTMLCanvasElement;
  private readonly bctx: CanvasRenderingContext2D;
  private bw = 480;
  private bh = 320;
  private bgStars: BgStar[] = [];

  private readonly shipSprites: Record<ShipId, HTMLCanvasElement>;
  private readonly scoutSprite: HTMLCanvasElement;
  private readonly interceptorSprite: HTMLCanvasElement;
  private readonly frigateSprite: HTMLCanvasElement;
  private readonly starSprite: HTMLCanvasElement;
  private readonly astroSprite: HTMLCanvasElement;

  constructor() {
    this.buf = document.createElement('canvas');
    this.bctx = this.buf.getContext('2d')!;

    this.shipSprites = {
      vanguard: bakeSprite(VANGUARD_SPRITE, {
        O: '#0f172a',
        W: '#e2e8f0',
        B: '#38bdf8',
        C: '#7dd3fc',
        D: '#475569',
      }),
      aegis: bakeSprite(AEGIS_SPRITE, {
        O: '#0f172a',
        S: '#64748b',
        W: '#cbd5e1',
        A: '#f59e0b',
        C: '#fde047',
        D: '#334155',
      }),
      spectre: bakeSprite(SPECTRE_SPRITE, {
        O: '#020617',
        D: '#334155',
        E: '#34d399',
        C: '#a7f3d0',
      }),
    };

    this.scoutSprite = bakeSprite(SCOUT_SPRITE, {
      O: '#1e1b4b',
      R: '#ef4444',
      D: '#991b1b',
      Y: '#facc15',
    });

    this.interceptorSprite = bakeSprite(INTERCEPTOR_SPRITE, {
      O: '#1e1b4b',
      P: '#9333ea',
      R: '#f43f5e',
      Y: '#fde047',
    });

    this.frigateSprite = bakeSprite(FRIGATE_SPRITE, {
      O: '#0f172a',
      D: '#475569',
      R: '#dc2626',
      Y: '#fb923c',
    });

    this.starSprite = bakeSprite(STAR_SPRITE, {
      O: '#78350f',
      Y: '#facc15',
      W: '#fef9c3',
    });

    this.astroSprite = bakeSprite(ASTRONAUT_SPRITE, {
      O: '#0f172a',
      W: '#f8fafc',
      G: '#f59e0b',
    });

    this.resize(window.innerWidth, window.innerHeight);
  }

  public resize(width: number, height: number): void {
    const safeH = Math.max(1, height);
    const aspect = Math.max(0.45, width / safeH);
    this.bh = 300;
    this.bw = Math.max(180, Math.round(this.bh * aspect));
    this.buf.width = this.bw;
    this.buf.height = this.bh;

    // Seed deterministic crisp pixel stars
    this.bgStars = [];
    const colors = ['#ffffff', '#bae6fd', '#fde68a', '#c4b5fd', '#93c5fd'];
    const count = Math.round(this.bw * 0.28);
    for (let i = 0; i < count; i++) {
      this.bgStars.push({
        x: Math.random() * this.bw,
        y: Math.random() * this.bh,
        speed: 14 + Math.random() * 52,
        color: colors[i % colors.length],
        size: i % 9 === 0 ? 2 : 1,
      });
    }
  }

  private getPlayfieldRect(w: number, h: number): { left: number; width: number; top: number; height: number } {
    // Keep a crisp arcade vertical proportion centered on widescreen displays
    const fieldWidth = Math.min(w, Math.round(h * 0.92));
    return {
      left: Math.round((w - fieldWidth) / 2),
      width: fieldWidth,
      top: 0,
      height: h,
    };
  }

  private worldToBuf(wx: number, wz: number): { x: number; y: number } {
    const rect = this.getPlayfieldRect(this.bw, this.bh);
    const nx = (wx + WORLD_X_SPAN) / (WORLD_X_SPAN * 2);
    const nz = (wz - WORLD_Z_MIN) / (WORLD_Z_MAX - WORLD_Z_MIN);
    return {
      x: Math.round(rect.left + nx * rect.width),
      y: Math.round(rect.top + nz * rect.height),
    };
  }

  public worldToScreen(wx: number, wz: number, width: number, height: number): { sx: number; sy: number } {
    const b = this.worldToBuf(wx, wz);
    return {
      sx: (b.x / this.bw) * width,
      sy: (b.y / this.bh) * height,
    };
  }

  public screenToWorld(sx: number, sy: number, width: number, height: number): { wx: number; wz: number } {
    const bx = (sx / Math.max(1, width)) * this.bw;
    const by = (sy / Math.max(1, height)) * this.bh;
    const rect = this.getPlayfieldRect(this.bw, this.bh);
    const nx = (bx - rect.left) / Math.max(1, rect.width);
    const nz = (by - rect.top) / Math.max(1, rect.height);
    return {
      wx: nx * (WORLD_X_SPAN * 2) - WORLD_X_SPAN,
      wz: WORLD_Z_MIN + nz * (WORLD_Z_MAX - WORLD_Z_MIN),
    };
  }

  public render(ctx: CanvasRenderingContext2D, width: number, height: number, state: CanvasRenderState): void {
    const g = this.bctx;
    g.imageSmoothingEnabled = false;

    const shakeX = state.screenShake > 0 ? Math.round((Math.random() - 0.5) * state.screenShake * 8) : 0;
    const shakeY = state.screenShake > 0 ? Math.round((Math.random() - 0.5) * state.screenShake * 8) : 0;

    g.save();
    g.translate(shakeX, shakeY);

    this.drawBackground(g, state);

    if (state.mode === 'hangar') {
      this.drawHangarShowcase(g, state);
    } else {
      // Stranded astronauts
      for (const a of state.astronauts) {
        this.drawAstronaut(g, a);
      }

      // Golden pixel stars
      for (const s of state.stars) {
        const p = this.worldToBuf(s.x, s.z);
        const bob = Math.round(Math.sin(s.age * 8) * 1.5);
        g.drawImage(this.starSprite, p.x - 4, p.y - 4 + bob);
      }

      // Pickups
      for (const pk of state.pickups) {
        this.drawPickup(g, pk);
      }

      // Enemies
      for (const e of state.enemies) {
        this.drawEnemy(g, e);
      }

      // Boss
      if (state.boss) {
        this.drawBoss(g, state.boss);
      }

      // Player laser beam (behind ship)
      if (state.playerVisible && state.laserActive) {
        const pp = this.worldToBuf(state.playerX, state.playerZ);
        const pulse = Math.round(Math.sin(state.time * 44) * 2);
        g.fillStyle = 'rgba(56, 189, 248, 0.45)';
        g.fillRect(pp.x - 9 - pulse, 0, 18 + pulse * 2, pp.y - 8);
        g.fillStyle = '#7dd3fc';
        g.fillRect(pp.x - 5, 0, 10, pp.y - 8);
        g.fillStyle = '#ffffff';
        g.fillRect(pp.x - 2, 0, 4, pp.y - 8);
      }

      // Player ship
      if (state.playerVisible) {
        this.drawPlayer(g, state);
      }

      // Projectiles
      this.drawProjectiles(g, state);

      // Explosions & particles
      this.drawParticles(g, state);
    }

    // Mega bomb / explosion screen flash
    if (state.flashAlpha > 0.01) {
      g.fillStyle = state.flashColor;
      g.globalAlpha = Math.min(0.5, state.flashAlpha);
      g.fillRect(-10, -10, this.bw + 20, this.bh + 20);
      g.globalAlpha = 1;
    }

    g.restore();

    // Blit crisp integer-pixel buffer onto main HiDPI screen canvas
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(this.buf, 0, 0, this.bw, this.bh, 0, 0, width, height);

    // Subtle arcade scanline texture
    ctx.fillStyle = 'rgba(0, 0, 0, 0.08)';
    for (let y = 0; y < height; y += 3) {
      ctx.fillRect(0, y, width, 1);
    }
    ctx.restore();
  }

  private drawBackground(g: CanvasRenderingContext2D, state: CanvasRenderState): void {
    const theme = state.stageTheme;
    // Deep arcade cosmic gradient bands
    const grad = g.createLinearGradient(0, 0, 0, this.bh);
    if (theme === 'shipyard') {
      grad.addColorStop(0, '#090722');
      grad.addColorStop(0.55, '#130b36');
      grad.addColorStop(1, '#08142c');
    } else if (theme === 'asteroids') {
      grad.addColorStop(0, '#140905');
      grad.addColorStop(0.55, '#251008');
      grad.addColorStop(1, '#120804');
    } else {
      grad.addColorStop(0, '#12050c');
      grad.addColorStop(0.55, '#220814');
      grad.addColorStop(1, '#0d0409');
    }
    g.fillStyle = grad;
    g.fillRect(0, 0, this.bw, this.bh);

    // Pixel nebula clouds
    const nebColor =
      theme === 'shipyard'
        ? 'rgba(79, 70, 229, 0.16)'
        : theme === 'asteroids'
          ? 'rgba(217, 119, 6, 0.16)'
          : 'rgba(225, 29, 72, 0.15)';
    g.fillStyle = nebColor;
    const nebY = (state.scrollOffset * 6) % (this.bh + 140);
    this.fillPixelCircle(g, Math.round(this.bw * 0.22), Math.round(nebY - 40), 54);
    this.fillPixelCircle(g, Math.round(this.bw * 0.78), Math.round(((nebY + 150) % (this.bh + 140)) - 40), 48);

    // Distant pixel spiral galaxy in Sector 1
    if (theme === 'shipyard') {
      const gx = Math.round(this.bw * 0.24);
      const gy = Math.round(((state.scrollOffset * 3 + 55) % (this.bh + 100)) - 30);
      g.fillStyle = 'rgba(167, 139, 250, 0.24)';
      g.fillRect(gx - 22, gy - 8, 44, 16);
      g.fillStyle = 'rgba(224, 231, 255, 0.36)';
      g.fillRect(gx - 12, gy - 4, 24, 8);
      g.fillStyle = '#fef08a';
      g.fillRect(gx - 3, gy - 2, 6, 4);
    }

    // Parallax twinkling pixel stars
    for (const s of this.bgStars) {
      const y = (s.y + state.scrollOffset * s.speed * 0.35) % this.bh;
      g.fillStyle = s.color;
      g.fillRect(Math.round(s.x), Math.round(y), s.size, s.size);
    }

    // Iconic scrolling pixel-art megastructures below combat plane!
    if (theme === 'shipyard') {
      this.drawPixelBattlecruiserBg(g, state.scrollOffset);
    } else if (theme === 'asteroids') {
      this.drawPixelAsteroidsBg(g, state.scrollOffset);
    } else {
      this.drawPixelDreadnoughtBg(g, state.scrollOffset);
    }
  }

  private drawPixelBattlecruiserBg(g: CanvasRenderingContext2D, scrollOffset: number): void {
    // Diagonal colossal pixel-art space carrier hull scrolling beneath (homage to Pixel Art mockup!)
    const cycle = this.bh + 240;
    const baseY = Math.round(((scrollOffset * 18) % cycle) - 120);
    const cx = Math.round(this.bw * 0.52);

    g.save();
    g.translate(cx, baseY);
    g.rotate(-0.42);

    // Main battleship steel hull
    g.fillStyle = '#1e293b';
    g.fillRect(-130, -26, 260, 52);
    g.fillStyle = '#334155';
    g.fillRect(-118, -20, 236, 40);
    g.fillStyle = '#475569';
    g.fillRect(-95, -14, 190, 12);

    // Armored bridge modules & pixel panel lines
    g.fillStyle = '#64748b';
    for (let x = -90; x <= 80; x += 28) {
      g.fillRect(x, -18, 18, 8);
      g.fillRect(x + 4, 6, 14, 10);
      g.fillStyle = '#0f172a';
      g.fillRect(x - 2, -26, 2, 52);
      g.fillStyle = '#64748b';
    }

    // Glowing deck lights & rear plasma engines
    g.fillStyle = '#38bdf8';
    for (let x = -70; x <= 90; x += 40) {
      g.fillRect(x, -2, 6, 3);
    }
    g.fillStyle = '#f97316';
    g.fillRect(-146, -16, 16, 8);
    g.fillRect(-146, 8, 16, 8);
    g.fillStyle = '#fde047';
    g.fillRect(-138, -14, 8, 4);
    g.fillRect(-138, 10, 8, 4);

    g.restore();
  }

  private drawPixelAsteroidsBg(g: CanvasRenderingContext2D, scrollOffset: number): void {
    const count = 9;
    for (let i = 0; i < count; i++) {
      const ax = Math.round(((i * 97 + 42) % this.bw));
      const ay = Math.round(((i * 68 + scrollOffset * (16 + (i % 3) * 8)) % (this.bh + 70)) - 35);
      const r = 10 + (i % 4) * 6;
      g.fillStyle = '#44403c';
      this.fillPixelCircle(g, ax, ay, r);
      g.fillStyle = '#57534e';
      this.fillPixelCircle(g, ax - 2, ay - 2, Math.max(4, r - 3));
      g.fillStyle = '#292524';
      g.fillRect(ax + 1, ay + 1, Math.round(r * 0.45), Math.round(r * 0.4));
      if (i % 3 === 0) {
        g.fillStyle = '#f59e0b';
        g.fillRect(ax - 3, ay, 3, 2);
      }
    }
  }

  private drawPixelDreadnoughtBg(g: CanvasRenderingContext2D, scrollOffset: number): void {
    const rect = this.getPlayfieldRect(this.bw, this.bh);
    const tileH = 44;
    const offset = Math.round((scrollOffset * 26) % tileH);
    for (let y = -tileH + offset; y < this.bh + tileH; y += tileH) {
      // Trench hull plating
      g.fillStyle = '#18181b';
      g.fillRect(rect.left + 8, y, rect.width - 16, tileH - 2);
      g.fillStyle = '#27272a';
      g.fillRect(rect.left + 10, y + 2, 24, tileH - 6);
      g.fillRect(rect.left + rect.width - 34, y + 2, 24, tileH - 6);
      // Glowing red conduits & orange reactor grate
      g.fillStyle = '#e11d48';
      g.fillRect(rect.left + 35, y, 2, tileH);
      g.fillRect(rect.left + rect.width - 37, y, 2, tileH);
      g.fillStyle = '#ea580c';
      g.fillRect(Math.round(this.bw / 2) - 14, y + 16, 28, 10);
      g.fillStyle = '#facc15';
      g.fillRect(Math.round(this.bw / 2) - 10, y + 19, 20, 4);
    }
  }

  private drawHangarShowcase(g: CanvasRenderingContext2D, state: CanvasRenderState): void {
    const cx = Math.round(window.innerWidth > 900 ? this.bw * 0.3 : this.bw * 0.5);
    const cy = Math.round(this.bh * 0.5 + Math.sin(state.time * 2.4) * 7);
    const sprite = this.shipSprites[state.shipId];
    const scale = 4;
    const sw = sprite.width * scale;
    const sh = sprite.height * scale;

    // Animated chunky pixel engine flames
    const flameH = 12 + Math.round(Math.sin(state.time * 28) * 5);
    g.fillStyle = state.shipId === 'aegis' ? '#f59e0b' : state.shipId === 'spectre' ? '#34d399' : '#38bdf8';
    g.fillRect(cx - 12, cy + Math.round(sh / 2) - 6, 8, flameH);
    g.fillRect(cx + 4, cy + Math.round(sh / 2) - 6, 8, flameH);
    g.fillStyle = '#ffffff';
    g.fillRect(cx - 10, cy + Math.round(sh / 2) - 6, 4, Math.round(flameH * 0.6));
    g.fillRect(cx + 6, cy + Math.round(sh / 2) - 6, 4, Math.round(flameH * 0.6));

    // Pixel pedestal glow ring beneath starfighter
    g.strokeStyle = 'rgba(56, 189, 248, 0.35)';
    g.lineWidth = 2;
    g.strokeRect(cx - 46, cy - 46, 92, 92);

    g.drawImage(sprite, Math.round(cx - sw / 2), Math.round(cy - sh / 2), sw, sh);
  }

  private drawPlayer(g: CanvasRenderingContext2D, state: CanvasRenderState): void {
    const p = this.worldToBuf(state.playerX, state.playerZ);
    const sprite = this.shipSprites[state.shipId];
    const bankScale = 1 - Math.min(0.22, Math.abs(state.playerVx) * 0.015);
    const sw = Math.round(sprite.width * 1.45 * bankScale);
    const sh = Math.round(sprite.height * 1.45);

    // Pixel engine flames
    const flameH = 5 + Math.round((Math.random() * 4) + (state.playerVz < -1 ? 4 : 0));
    g.fillStyle = state.shipId === 'aegis' ? '#f59e0b' : state.shipId === 'spectre' ? '#34d399' : '#38bdf8';
    g.fillRect(p.x - 5, p.y + Math.round(sh / 2) - 2, 3, flameH);
    g.fillRect(p.x + 2, p.y + Math.round(sh / 2) - 2, 3, flameH);
    g.fillStyle = '#ffffff';
    g.fillRect(p.x - 4, p.y + Math.round(sh / 2) - 2, 1, Math.max(2, flameH - 3));
    g.fillRect(p.x + 3, p.y + Math.round(sh / 2) - 2, 1, Math.max(2, flameH - 3));

    g.drawImage(sprite, Math.round(p.x - sw / 2), Math.round(p.y - sh / 2), sw, sh);

    // Energy Shield pixel dome
    if (state.shieldRatio > 0) {
      g.strokeStyle = '#38bdf8';
      g.lineWidth = 2;
      g.beginPath();
      g.arc(p.x, p.y, 17, 0, Math.PI * 2);
      g.stroke();
      g.fillStyle = 'rgba(56, 189, 248, 0.16)';
      g.fill();
    }
  }

  private drawEnemy(g: CanvasRenderingContext2D, e: CanvasEnemyView): void {
    const p = this.worldToBuf(e.x, e.z);

    if (e.kind === 'turret') {
      // Rotating pixel turret base + barrel
      g.fillStyle = '#1e293b';
      g.fillRect(p.x - 9, p.y - 9, 18, 18);
      g.fillStyle = e.hitFlash > 0 ? '#ffffff' : '#64748b';
      g.fillRect(p.x - 7, p.y - 7, 14, 14);
      g.fillStyle = '#b91c1c';
      g.fillRect(p.x - 4, p.y - 4, 8, 8);
      const bx = Math.round(Math.sin(e.aimAngle) * 10);
      const by = Math.round(Math.cos(e.aimAngle) * 10);
      g.strokeStyle = '#f97316';
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(p.x, p.y);
      g.lineTo(p.x + bx, p.y + by);
      g.stroke();
    } else if (e.kind === 'mine') {
      const pulse = Math.round(Math.sin(e.age * 10) * 1.5);
      g.fillStyle = '#334155';
      this.fillPixelCircle(g, p.x, p.y, 7 + pulse);
      g.fillStyle = e.hitFlash > 0 ? '#ffffff' : '#ef4444';
      this.fillPixelCircle(g, p.x, p.y, 4);
      g.fillStyle = '#fde047';
      g.fillRect(p.x - 1, p.y - 1, 2, 2);
    } else {
      const sp =
        e.kind === 'frigate'
          ? this.frigateSprite
          : e.kind === 'interceptor'
            ? this.interceptorSprite
            : this.scoutSprite;
      const scale = e.kind === 'frigate' ? 1.85 : 1.25;
      const sw = Math.round(sp.width * scale);
      const sh = Math.round(sp.height * scale);
      g.drawImage(sp, Math.round(p.x - sw / 2), Math.round(p.y - sh / 2), sw, sh);
      if (e.hitFlash > 0) {
        g.fillStyle = 'rgba(255, 255, 255, 0.55)';
        g.fillRect(Math.round(p.x - sw / 2), Math.round(p.y - sh / 2), sw, sh);
      }
    }

    // Crisp mini pixel HP bar for damaged frigates & turrets
    if ((e.kind === 'frigate' || e.kind === 'turret') && e.hp < e.maxHp) {
      const w = e.kind === 'frigate' ? 24 : 16;
      const ratio = Math.max(0, e.hp / Math.max(1, e.maxHp));
      g.fillStyle = '#0f172a';
      g.fillRect(p.x - Math.round(w / 2), p.y - 16, w, 3);
      g.fillStyle = '#f97316';
      g.fillRect(p.x - Math.round(w / 2), p.y - 16, Math.round(w * ratio), 3);
    }
  }

  private drawBoss(g: CanvasRenderingContext2D, b: CanvasBossView): void {
    const p = this.worldToBuf(b.x, b.z);

    // Telegraphed beam or active boss hyper-beam
    for (const bxOff of b.beamOffsetsX) {
      const bp = this.worldToBuf(b.x + bxOff, b.z + 2.0);
      if (b.beamState === 'telegraph') {
        if (Math.floor(b.age * 16) % 2 === 0) {
          g.fillStyle = '#ef4444';
          g.fillRect(bp.x - 1, bp.y, 2, this.bh - bp.y);
        }
      } else if (b.beamState === 'firing') {
        g.fillStyle = 'rgba(249, 115, 22, 0.55)';
        g.fillRect(bp.x - 9, bp.y, 18, this.bh - bp.y);
        g.fillStyle = '#fde047';
        g.fillRect(bp.x - 5, bp.y, 10, this.bh - bp.y);
        g.fillStyle = '#ffffff';
        g.fillRect(bp.x - 2, bp.y, 4, this.bh - bp.y);
      }
    }

    // Wing bridge connector
    g.fillStyle = '#1e293b';
    g.fillRect(p.x - 52, p.y - 6, 104, 14);
    g.fillStyle = '#334155';
    g.fillRect(p.x - 48, p.y - 4, 96, 8);

    // Central armored pixel fortress hull
    const accent = b.stageId === 2 ? '#d97706' : b.stageId === 3 ? '#e11d48' : '#b91c1c';
    g.fillStyle = '#0f172a';
    g.fillRect(p.x - 28, p.y - 22, 56, 44);
    g.fillStyle = '#475569';
    g.fillRect(p.x - 25, p.y - 19, 50, 38);
    g.fillStyle = accent;
    g.fillRect(p.x - 18, p.y - 14, 36, 28);
    g.fillStyle = '#1e293b';
    g.fillRect(p.x - 12, p.y - 8, 24, 16);

    // Pulsing pixel reactor core
    const coreR = 6 + Math.round(Math.sin(b.age * (b.phase === 2 ? 14 : 7)) * 1.5);
    g.fillStyle = b.phase === 2 ? '#f43f5e' : '#f97316';
    this.fillPixelCircle(g, p.x, p.y + 2, coreR);
    g.fillStyle = '#fef08a';
    this.fillPixelCircle(g, p.x, p.y + 2, Math.max(2, coreR - 3));

    // Destructible wing sub-turrets
    for (const sp of b.subParts) {
      if (!sp.alive) continue;
      const wp = this.worldToBuf(sp.x, sp.z);
      g.fillStyle = '#0f172a';
      g.fillRect(wp.x - 12, wp.y - 14, 24, 28);
      g.fillStyle = accent;
      g.fillRect(wp.x - 10, wp.y - 12, 20, 24);
      g.fillStyle = '#facc15';
      g.fillRect(wp.x - 4, wp.y - 4, 8, 8);
      g.fillStyle = '#94a3b8';
      g.fillRect(wp.x - 3, wp.y + 10, 6, 8);
    }
  }

  private drawAstronaut(g: CanvasRenderingContext2D, a: CanvasAstronautView): void {
    const p = this.worldToBuf(a.x, a.z);
    // Floating docking pad
    g.fillStyle = '#334155';
    g.fillRect(p.x - 8, p.y + 3, 16, 4);
    g.fillStyle = '#64748b';
    g.fillRect(p.x - 6, p.y + 2, 12, 2);

    // Pulsing emerald rescue beacon ring
    const r = 13 + Math.round(Math.sin(a.age * 6) * 1.5);
    g.strokeStyle = '#22c55e';
    g.lineWidth = 2;
    g.beginPath();
    g.arc(p.x, p.y, r, 0, Math.PI * 2);
    g.stroke();

    if (a.progress > 0.02) {
      g.strokeStyle = '#86efac';
      g.lineWidth = 3;
      g.beginPath();
      g.arc(p.x, p.y, r - 3, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * a.progress);
      g.stroke();
    }

    if (a.beaming) {
      g.fillStyle = 'rgba(74, 222, 128, 0.25)';
      g.fillRect(p.x - 7, p.y - 26, 14, 28);
    }

    const lift = Math.round(a.progress * 10);
    g.drawImage(this.astroSprite, p.x - 5, p.y - 7 - lift);
  }

  private drawPickup(g: CanvasRenderingContext2D, pk: CanvasPickupView): void {
    const p = this.worldToBuf(pk.x, pk.z);
    const colors: Record<CanvasPickupView['kind'], string> = {
      overdrive: '#38bdf8',
      repair: '#22c55e',
      shield: '#0ea5e9',
      laser: '#f43f5e',
      bomb: '#facc15',
    };
    const col = colors[pk.kind];
    const bob = Math.round(Math.sin(pk.age * 6) * 2);
    g.fillStyle = '#0f172a';
    g.fillRect(p.x - 6, p.y - 6 + bob, 12, 12);
    g.fillStyle = col;
    g.fillRect(p.x - 5, p.y - 5 + bob, 10, 10);
    g.fillStyle = '#ffffff';
    g.fillRect(p.x - 2, p.y - 2 + bob, 4, 4);
  }

  private drawProjectiles(g: CanvasRenderingContext2D, state: CanvasRenderState): void {
    for (const pr of state.projectiles) {
      const p = this.worldToBuf(pr.x, pr.z);
      if (pr.fromPlayer) {
        if (pr.kind === 'missile') {
          g.fillStyle = '#f97316';
          g.fillRect(p.x - 2, p.y + 3, 4, 5);
          g.fillStyle = '#fde047';
          g.fillRect(p.x - 2, p.y - 4, 4, 7);
          g.fillStyle = '#ffffff';
          g.fillRect(p.x - 1, p.y - 5, 2, 3);
        } else if (pr.kind === 'wing') {
          g.fillStyle = '#34d399';
          g.fillRect(p.x - 2, p.y - 5, 4, 9);
          g.fillStyle = '#ffffff';
          g.fillRect(p.x - 1, p.y - 4, 2, 6);
        } else {
          g.fillStyle = pr.kind === 'overdrive' ? '#38bdf8' : '#0ea5e9';
          g.fillRect(p.x - 2, p.y - 7, 4, 13);
          g.fillStyle = '#ffffff';
          g.fillRect(p.x - 1, p.y - 6, 2, 10);
        }
      } else {
        // High-contrast bright arcade enemy energy orbs (white core + orange/red halo)
        const r = pr.kind === 'enemyHeavy' ? 5 : 4;
        g.fillStyle = pr.kind === 'enemyHeavy' ? '#f43f5e' : '#f97316';
        this.fillPixelCircle(g, p.x, p.y, r);
        g.fillStyle = '#fef08a';
        this.fillPixelCircle(g, p.x, p.y, r - 1);
        g.fillStyle = '#ffffff';
        g.fillRect(p.x - 1, p.y - 1, 2, 2);
      }
    }
  }

  private drawParticles(g: CanvasRenderingContext2D, state: CanvasRenderState): void {
    for (const pt of state.particles) {
      const p = this.worldToBuf(pt.x, pt.z);
      const ratio = Math.max(0, pt.life / Math.max(0.01, pt.maxLife));
      if (pt.kind === 'ring') {
        const rad = Math.round(pt.size * (1.2 - ratio) * 14);
        g.strokeStyle = pt.color;
        g.globalAlpha = ratio;
        g.lineWidth = 2;
        g.beginPath();
        g.arc(p.x, p.y, Math.max(2, rad), 0, Math.PI * 2);
        g.stroke();
        g.globalAlpha = 1;
      } else if (pt.kind === 'explosion') {
        // Chunky multi-layer pixel fireballs (white -> yellow -> orange -> red)
        const r = Math.max(2, Math.round(pt.size * (0.65 + (1 - ratio) * 0.9) * 9));
        g.fillStyle = ratio > 0.7 ? '#ffffff' : ratio > 0.45 ? '#fde047' : ratio > 0.22 ? '#f97316' : '#b91c1c';
        this.fillPixelCircle(g, p.x, p.y, r);
        if (ratio > 0.35) {
          g.fillStyle = '#fef9c3';
          this.fillPixelCircle(g, p.x - 1, p.y - 1, Math.max(1, Math.round(r * 0.5)));
        }
      } else {
        g.fillStyle = pt.color;
        g.fillRect(p.x - 1, p.y - 1, 2, 2);
      }
    }
  }

  private fillPixelCircle(g: CanvasRenderingContext2D, cx: number, cy: number, r: number): void {
    const ri = Math.round(r);
    if (ri <= 1) {
      g.fillRect(cx, cy, 2, 2);
      return;
    }
    for (let dy = -ri; dy <= ri; dy++) {
      const span = Math.floor(Math.sqrt(ri * ri - dy * dy));
      g.fillRect(cx - span, cy + dy, span * 2 + 1, 1);
    }
  }
}
