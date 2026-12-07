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

/**
 * Adds a crisp 1px dark arcade outline around any non-transparent sprite pixels
 * so procedural 32-bit sprites read with sharp Japanese arcade contrast.
 */
function applyPixelOutline(canvas: HTMLCanvasElement, outlineHex = '#090d1a'): HTMLCanvasElement {
  const w = canvas.width;
  const h = canvas.height;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.getImageData(0, 0, w, h);
  const src = new Uint8ClampedArray(img.data);

  const outR = parseInt(outlineHex.slice(1, 3), 16);
  const outG = parseInt(outlineHex.slice(3, 5), 16);
  const outB = parseInt(outlineHex.slice(5, 7), 16);

  const alphaAt = (x: number, y: number): number => {
    if (x < 0 || y < 0 || x >= w || y >= h) return 0;
    return src[(y * w + x) * 4 + 3];
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      if (src[idx + 3] > 20) continue;
      if (
        alphaAt(x - 1, y) > 120 ||
        alphaAt(x + 1, y) > 120 ||
        alphaAt(x, y - 1) > 120 ||
        alphaAt(x, y + 1) > 120
      ) {
        img.data[idx] = outR;
        img.data[idx + 1] = outG;
        img.data[idx + 2] = outB;
        img.data[idx + 3] = 255;
      }
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;
  g.imageSmoothingEnabled = false;
  return [c, g];
}

function pxPoly(g: CanvasRenderingContext2D, pts: [number, number][], fill: string): void {
  g.fillStyle = fill;
  g.beginPath();
  pts.forEach(([x, y], i) => (i === 0 ? g.moveTo(x, y) : g.lineTo(x, y)));
  g.closePath();
  g.fill();
}

function bakePlayerShip32(shipId: ShipId): HTMLCanvasElement {
  const [c, g] = makeCanvas(40, 44);
  const cx = 20;

  if (shipId === 'vanguard') {
    // Twin wingtip rail cannons
    g.fillStyle = '#475569';
    g.fillRect(cx - 17, 15, 2, 17);
    g.fillRect(cx + 15, 15, 2, 17);
    g.fillStyle = '#38bdf8';
    g.fillRect(cx - 17, 14, 2, 3);
    g.fillRect(cx + 15, 14, 2, 3);

    // Swept delta main wings (dark base -> steel mid -> bright top bevel)
    pxPoly(g, [[cx, 12], [cx + 16, 26], [cx + 15, 33], [cx + 5, 31], [cx - 5, 31], [cx - 15, 33], [cx - 16, 26]], '#475569');
    pxPoly(g, [[cx, 13], [cx + 14, 26], [cx + 12, 31], [cx - 12, 31], [cx - 14, 26]], '#94a3b8');
    pxPoly(g, [[cx, 14], [cx + 11, 25], [cx + 9, 28], [cx - 9, 28], [cx - 11, 25]], '#e2e8f0');

    // Wing cobalt tactical stripes & cyan energy strips
    pxPoly(g, [[cx - 12, 24], [cx - 8, 22], [cx - 8, 30], [cx - 12, 31]], '#2563eb');
    pxPoly(g, [[cx + 12, 24], [cx + 8, 22], [cx + 8, 30], [cx + 12, 31]], '#2563eb');
    g.fillStyle = '#38bdf8';
    g.fillRect(cx - 11, 24, 2, 5);
    g.fillRect(cx + 9, 24, 2, 5);

    // Sleek central needle fuselage
    pxPoly(g, [[cx, 3], [cx + 4, 15], [cx + 5, 34], [cx - 5, 34], [cx - 4, 15]], '#cbd5e1');
    pxPoly(g, [[cx, 4], [cx + 2, 16], [cx + 2, 32], [cx - 2, 32], [cx - 2, 16]], '#f8fafc');
    // Fuselage dark panel seams
    g.fillStyle = '#334155';
    g.fillRect(cx - 4, 20, 8, 1);
    g.fillRect(cx - 4, 28, 8, 1);

    // Glossy cyan glass cockpit canopy + white specular streak
    g.fillStyle = '#0369a1';
    g.fillRect(cx - 3, 12, 6, 10);
    g.fillStyle = '#38bdf8';
    g.fillRect(cx - 2, 13, 4, 8);
    g.fillStyle = '#e0f2fe';
    g.fillRect(cx - 1, 14, 1, 5);

    // Twin engine pods & tail fins
    g.fillStyle = '#1e293b';
    g.fillRect(cx - 6, 31, 4, 7);
    g.fillRect(cx + 2, 31, 4, 7);
    g.fillStyle = '#64748b';
    g.fillRect(cx - 5, 32, 2, 5);
    g.fillRect(cx + 3, 32, 2, 5);
    g.fillStyle = '#2563eb';
    g.fillRect(cx - 8, 28, 2, 7);
    g.fillRect(cx + 6, 28, 2, 7);
  } else if (shipId === 'aegis') {
    // Heavy twin-boom armored gunship
    // Outer twin armored booms
    g.fillStyle = '#334155';
    g.fillRect(cx - 16, 10, 7, 25);
    g.fillRect(cx + 9, 10, 7, 25);
    g.fillStyle = '#64748b';
    g.fillRect(cx - 15, 11, 5, 22);
    g.fillRect(cx + 10, 11, 5, 22);
    g.fillStyle = '#cbd5e1';
    g.fillRect(cx - 14, 12, 2, 18);
    g.fillRect(cx + 12, 12, 2, 18);

    // Forward heavy barrels
    g.fillStyle = '#1e293b';
    g.fillRect(cx - 14, 5, 3, 6);
    g.fillRect(cx + 11, 5, 3, 6);
    g.fillStyle = '#f59e0b';
    g.fillRect(cx - 14, 4, 3, 2);
    g.fillRect(cx + 11, 4, 3, 2);

    // Central wide armored hull
    pxPoly(g, [[cx, 7], [cx + 10, 14], [cx + 11, 34], [cx - 11, 34], [cx - 10, 14]], '#475569');
    pxPoly(g, [[cx, 9], [cx + 8, 15], [cx + 8, 32], [cx - 8, 32], [cx - 8, 15]], '#94a3b8');

    // Amber-gold command chevron plating
    pxPoly(g, [[cx, 10], [cx + 7, 16], [cx + 7, 22], [cx, 18], [cx - 7, 22], [cx - 7, 16]], '#d97706');
    pxPoly(g, [[cx, 11], [cx + 5, 16], [cx, 15], [cx - 5, 16]], '#fbbf24');
    g.fillStyle = '#fbbf24';
    g.fillRect(cx - 13, 18, 2, 10);
    g.fillRect(cx + 11, 18, 2, 10);

    // Armored recessed cockpit
    g.fillStyle = '#0369a1';
    g.fillRect(cx - 4, 17, 8, 7);
    g.fillStyle = '#7dd3fc';
    g.fillRect(cx - 3, 18, 6, 4);
    g.fillStyle = '#ffffff';
    g.fillRect(cx - 2, 18, 2, 2);

    // Quad thrusters
    g.fillStyle = '#1e293b';
    g.fillRect(cx - 9, 33, 5, 5);
    g.fillRect(cx + 4, 33, 5, 5);
  } else {
    // Spectre Phantom — obsidian stealth forward-swept delta
    pxPoly(g, [[cx, 2], [cx + 17, 29], [cx + 14, 35], [cx + 5, 29], [cx, 35], [cx - 5, 29], [cx - 14, 35], [cx - 17, 29]], '#0f172a');
    pxPoly(g, [[cx, 5], [cx + 14, 28], [cx + 11, 31], [cx + 4, 27], [cx, 32], [cx - 4, 27], [cx - 11, 31], [cx - 14, 28]], '#1e293b');
    pxPoly(g, [[cx, 7], [cx + 7, 24], [cx, 29], [cx - 7, 24]], '#334155');

    // Glowing emerald stealth trim rails
    pxPoly(g, [[cx - 2, 11], [cx - 14, 28], [cx - 12, 29], [cx - 1, 14]], '#10b981');
    pxPoly(g, [[cx + 2, 11], [cx + 14, 28], [cx + 12, 29], [cx + 1, 14]], '#10b981');
    g.fillStyle = '#6ee7b7';
    g.fillRect(cx - 13, 27, 2, 3);
    g.fillRect(cx + 11, 27, 2, 3);

    // Razor emerald canopy
    pxPoly(g, [[cx, 11], [cx + 3, 20], [cx, 23], [cx - 3, 20]], '#059669');
    g.fillStyle = '#a7f3d0';
    g.fillRect(cx - 1, 14, 2, 5);
  }

  return applyPixelOutline(c);
}

function bakeScout32(): HTMLCanvasElement {
  const [c, g] = makeCanvas(26, 26);
  const cx = 13;
  pxPoly(g, [[cx, 22], [cx + 11, 8], [cx + 7, 4], [cx, 9], [cx - 7, 4], [cx - 11, 8]], '#7f1d1d');
  pxPoly(g, [[cx, 20], [cx + 8, 9], [cx + 5, 6], [cx, 10], [cx - 5, 6], [cx - 8, 9]], '#dc2626');
  pxPoly(g, [[cx, 18], [cx + 4, 10], [cx - 4, 10]], '#f87171');
  // Glowing golden alien sensor core
  g.fillStyle = '#f59e0b';
  g.fillRect(cx - 2, 11, 4, 4);
  g.fillStyle = '#fef08a';
  g.fillRect(cx - 1, 12, 2, 2);
  // Dark armored wingtips
  g.fillStyle = '#334155';
  g.fillRect(cx - 10, 6, 3, 4);
  g.fillRect(cx + 7, 6, 3, 4);
  return applyPixelOutline(c);
}

function bakeInterceptor32(): HTMLCanvasElement {
  const [c, g] = makeCanvas(32, 32);
  const cx = 16;
  // Twin swept alien blades in violet & crimson
  pxPoly(g, [[cx, 27], [cx + 5, 16], [cx + 14, 10], [cx + 12, 4], [cx + 4, 11], [cx - 4, 11], [cx - 12, 4], [cx - 14, 10], [cx - 5, 16]], '#581c87');
  pxPoly(g, [[cx, 25], [cx + 4, 16], [cx + 11, 10], [cx + 10, 6], [cx + 3, 12], [cx - 3, 12], [cx - 10, 6], [cx - 11, 10], [cx - 4, 16]], '#9333ea');
  pxPoly(g, [[cx, 23], [cx + 4, 13], [cx - 4, 13]], '#e11d48');
  g.fillStyle = '#fda4af';
  g.fillRect(cx - 1, 14, 2, 7);
  // Wingtip cannon pods
  g.fillStyle = '#cbd5e1';
  g.fillRect(cx - 12, 9, 2, 8);
  g.fillRect(cx + 10, 9, 2, 8);
  g.fillStyle = '#fde047';
  g.fillRect(cx - 2, 13, 4, 3);
  return applyPixelOutline(c);
}

function bakeFrigate32(): HTMLCanvasElement {
  const [c, g] = makeCanvas(52, 50);
  const cx = 26;
  // Heavy side weapon sponsons
  g.fillStyle = '#334155';
  g.fillRect(cx - 22, 12, 10, 24);
  g.fillRect(cx + 12, 12, 10, 24);
  g.fillStyle = '#64748b';
  g.fillRect(cx - 20, 14, 6, 20);
  g.fillRect(cx + 14, 14, 6, 20);
  // Sponson gun barrels
  g.fillStyle = '#94a3b8';
  g.fillRect(cx - 18, 35, 3, 8);
  g.fillRect(cx + 15, 35, 3, 8);

  // Main multi-deck hull
  pxPoly(g, [[cx - 14, 6], [cx + 14, 6], [cx + 16, 36], [cx + 8, 44], [cx - 8, 44], [cx - 16, 36]], '#1e293b');
  pxPoly(g, [[cx - 12, 8], [cx + 12, 8], [cx + 13, 35], [cx + 6, 41], [cx - 6, 41], [cx - 13, 35]], '#475569');
  // Crimson armored dorsal plating
  pxPoly(g, [[cx - 9, 11], [cx + 9, 11], [cx + 10, 32], [cx - 10, 32]], '#991b1b');
  pxPoly(g, [[cx - 7, 13], [cx + 7, 13], [cx + 7, 29], [cx - 7, 29]], '#dc2626');
  // Panel lines & rivets
  g.fillStyle = '#1e293b';
  g.fillRect(cx - 12, 20, 24, 1);
  g.fillRect(cx - 12, 28, 24, 1);
  g.fillStyle = '#cbd5e1';
  g.fillRect(cx - 10, 9, 20, 2);

  // Bridge & glowing orange reactor core
  g.fillStyle = '#334155';
  g.fillRect(cx - 5, 13, 10, 7);
  g.fillStyle = '#38bdf8';
  g.fillRect(cx - 3, 15, 6, 2);
  g.fillStyle = '#f97316';
  g.fillRect(cx - 4, 24, 8, 8);
  g.fillStyle = '#fef08a';
  g.fillRect(cx - 2, 26, 4, 4);

  return applyPixelOutline(c);
}

function bakeBattlecruiser32(): HTMLCanvasElement {
  // Huge 260x116 detailed 32-bit pixel space battlecruiser hull for Sector 1 backdrop!
  const [c, g] = makeCanvas(260, 116);

  // Rear roaring plasma exhaust plumes (4 big tiered thruster nozzles)
  const drawJet = (x: number, y: number, len: number, h: number) => {
    pxPoly(g, [[x, y], [x - len, y + h * 0.5], [x, y + h]], '#ea580c');
    pxPoly(g, [[x, y + 2], [x - len * 0.72, y + h * 0.5], [x, y + h - 2]], '#facc15');
    pxPoly(g, [[x, y + 4], [x - len * 0.35, y + h * 0.5], [x, y + h - 4]], '#fef9c3');
  };
  drawJet(44, 24, 38, 14);
  drawJet(38, 42, 42, 16);
  drawJet(38, 60, 42, 16);
  drawJet(44, 78, 38, 14);

  // Main angled metallic hull chassis
  pxPoly(g, [[46, 20], [186, 18], [246, 42], [246, 74], [186, 98], [46, 96], [36, 78], [36, 38]], '#1e293b');
  pxPoly(g, [[50, 24], [184, 22], [238, 44], [238, 72], [184, 94], [50, 92], [42, 76], [42, 40]], '#334155');
  pxPoly(g, [[56, 28], [180, 27], [228, 47], [228, 69], [180, 89], [56, 88]], '#475569');

  // Top bevel highlights & lower shadow plane
  pxPoly(g, [[58, 28], [180, 27], [226, 46], [176, 44], [58, 42]], '#64748b');
  pxPoly(g, [[60, 30], [178, 29], [218, 44], [176, 35], [60, 34]], '#94a3b8');

  // Engine cowling pods
  for (const ey of [22, 40, 58, 76]) {
    g.fillStyle = '#0f172a';
    g.fillRect(36, ey, 16, 16);
    g.fillStyle = '#475569';
    g.fillRect(39, ey + 2, 12, 12);
    g.fillStyle = '#94a3b8';
    g.fillRect(41, ey + 3, 8, 3);
  }

  // Armor panel seams, ribs, & steel rivets across the hull
  for (let x = 64; x <= 214; x += 22) {
    g.fillStyle = '#0f172a';
    g.fillRect(x, 26, 2, 64);
    g.fillStyle = '#64748b';
    g.fillRect(x + 2, 26, 1, 64);
    // Tiny rivets
    g.fillStyle = '#cbd5e1';
    g.fillRect(x + 5, 32, 2, 2);
    g.fillRect(x + 5, 80, 2, 2);
  }

  // Raised armored superstructure & bridge tower
  g.fillStyle = '#1e293b';
  g.fillRect(88, 38, 86, 40);
  g.fillStyle = '#475569';
  g.fillRect(91, 41, 80, 34);
  g.fillStyle = '#64748b';
  g.fillRect(94, 43, 74, 12);
  g.fillStyle = '#94a3b8';
  g.fillRect(98, 44, 66, 4);

  // Command bridge tower + glowing emerald & cyan slits
  g.fillStyle = '#1e293b';
  g.fillRect(108, 46, 34, 24);
  g.fillStyle = '#64748b';
  g.fillRect(111, 49, 28, 18);
  g.fillStyle = '#34d399';
  g.fillRect(114, 52, 8, 4);
  g.fillStyle = '#38bdf8';
  g.fillRect(126, 52, 10, 4);
  g.fillRect(114, 60, 22, 2);

  // Deck twin gun turrets along the spine
  for (const tx of [162, 196]) {
    g.fillStyle = '#0f172a';
    g.fillRect(tx - 8, 50, 16, 16);
    g.fillStyle = '#64748b';
    g.fillRect(tx - 6, 52, 12, 12);
    g.fillStyle = '#cbd5e1';
    g.fillRect(tx - 4, 53, 8, 4);
    g.fillStyle = '#94a3b8';
    g.fillRect(tx + 6, 54, 14, 3);
    g.fillRect(tx + 6, 59, 14, 3);
  }

  // Glowing deck runway lights
  for (let x = 70; x <= 216; x += 28) {
    g.fillStyle = x % 56 === 0 ? '#facc15' : '#38bdf8';
    g.fillRect(x, 36, 4, 2);
    g.fillRect(x, 78, 4, 2);
  }

  return applyPixelOutline(c, '#060914');
}

function bakeSpiralGalaxy(radius: number, tintA: string, tintB: string): HTMLCanvasElement {
  const size = radius * 2 + 8;
  const [c, g] = makeCanvas(size, size);
  const cx = size / 2;
  const cy = size / 2;

  // Multi-arm dotted logarithmic pixel spiral
  for (let arm = 0; arm < 2; arm++) {
    const armOffset = arm * Math.PI;
    for (let i = 0; i < 160; i++) {
      const t = i / 160;
      const dist = t * radius;
      const angle = armOffset + t * 4.4;
      const spread = (1 - t * 0.5) * 7;
      const px = Math.round(cx + Math.cos(angle) * dist + (Math.sin(i * 19.3) * spread));
      const py = Math.round(cy + Math.sin(angle) * dist * 0.56 + (Math.cos(i * 13.7) * spread * 0.5));
      g.fillStyle = t < 0.2 ? '#fef9c3' : t < 0.48 ? tintA : tintB;
      g.fillRect(px, py, t < 0.35 ? 2 : 1, t < 0.35 ? 2 : 1);
    }
  }
  // Warm bright pixel core
  g.fillStyle = 'rgba(254, 240, 138, 0.45)';
  g.fillRect(cx - 6, cy - 3, 12, 6);
  g.fillStyle = '#ffffff';
  g.fillRect(cx - 2, cy - 1, 4, 2);
  return c;
}

function bakePixelStar32(): HTMLCanvasElement {
  const [c, g] = makeCanvas(14, 14);
  const cx = 7;
  const cy = 7;
  const pts: [number, number][] = [];
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? 5.8 : 2.6;
    const a = (i * Math.PI) / 5 - Math.PI / 2;
    pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
  }
  pxPoly(g, pts, '#f59e0b');
  const innerPts: [number, number][] = pts.map(([x, y]) => [cx + (x - cx) * 0.72, cy + (y - cy) * 0.72]);
  pxPoly(g, innerPts, '#facc15');
  g.fillStyle = '#fef9c3';
  g.fillRect(cx - 1, cy - 2, 2, 2);
  return applyPixelOutline(c, '#451a03');
}

function bakeAstronaut32(): HTMLCanvasElement {
  const [c, g] = makeCanvas(16, 18);
  const cx = 8;
  // Backpack
  g.fillStyle = '#94a3b8';
  g.fillRect(cx - 4, 6, 8, 6);
  // Helmet
  g.fillStyle = '#f8fafc';
  g.fillRect(cx - 3, 2, 6, 5);
  // Gold visor + highlight
  g.fillStyle = '#f59e0b';
  g.fillRect(cx - 2, 3, 4, 3);
  g.fillStyle = '#fef08a';
  g.fillRect(cx - 2, 3, 1, 1);
  // Torso & legs
  g.fillStyle = '#e2e8f0';
  g.fillRect(cx - 3, 7, 6, 5);
  g.fillStyle = '#38bdf8';
  g.fillRect(cx - 1, 8, 2, 2);
  g.fillStyle = '#cbd5e1';
  g.fillRect(cx - 3, 12, 2, 4);
  g.fillRect(cx + 1, 12, 2, 4);
  // Waving arms
  g.fillStyle = '#f8fafc';
  g.fillRect(cx - 6, 5, 3, 2);
  g.fillRect(cx + 3, 5, 3, 2);
  return applyPixelOutline(c);
}

interface BgStar {
  x: number;
  y: number;
  speed: number;
  color: string;
  size: number;
  twinkleOffset: number;
}

export class PixelArtRenderer implements ICanvasStyleRenderer {
  private readonly buf: HTMLCanvasElement;
  private readonly bctx: CanvasRenderingContext2D;
  private bw = 640;
  private bh = 380;
  private bgStars: BgStar[] = [];

  private readonly shipSprites: Record<ShipId, HTMLCanvasElement>;
  private readonly scoutSprite: HTMLCanvasElement;
  private readonly interceptorSprite: HTMLCanvasElement;
  private readonly frigateSprite: HTMLCanvasElement;
  private readonly battlecruiserSprite: HTMLCanvasElement;
  private readonly galaxyBig: HTMLCanvasElement;
  private readonly galaxySmall: HTMLCanvasElement;
  private readonly starSprite: HTMLCanvasElement;
  private readonly astroSprite: HTMLCanvasElement;

  constructor() {
    this.buf = document.createElement('canvas');
    this.bctx = this.buf.getContext('2d')!;

    this.shipSprites = {
      vanguard: bakePlayerShip32('vanguard'),
      aegis: bakePlayerShip32('aegis'),
      spectre: bakePlayerShip32('spectre'),
    };
    this.scoutSprite = bakeScout32();
    this.interceptorSprite = bakeInterceptor32();
    this.frigateSprite = bakeFrigate32();
    this.battlecruiserSprite = bakeBattlecruiser32();
    this.galaxyBig = bakeSpiralGalaxy(46, '#c084fc', '#4f46e5');
    this.galaxySmall = bakeSpiralGalaxy(26, '#38bdf8', '#312e81');
    this.starSprite = bakePixelStar32();
    this.astroSprite = bakeAstronaut32();

    this.resize(window.innerWidth, window.innerHeight);
  }

  public resize(width: number, height: number): void {
    const safeH = Math.max(1, height);
    const aspect = Math.max(0.45, width / safeH);
    this.bh = 380;
    this.bw = Math.max(220, Math.round(this.bh * aspect));
    this.buf.width = this.bw;
    this.buf.height = this.bh;

    this.bgStars = [];
    const colors = ['#ffffff', '#bae6fd', '#fde68a', '#e9d5ff', '#93c5fd', '#fca5a5'];
    const count = Math.round(this.bw * 0.42);
    for (let i = 0; i < count; i++) {
      this.bgStars.push({
        x: Math.random() * this.bw,
        y: Math.random() * this.bh,
        speed: 12 + Math.random() * 68,
        color: colors[i % colors.length],
        size: i % 13 === 0 ? 2 : 1,
        twinkleOffset: Math.random() * 10,
      });
    }
  }

  private getPlayfieldRect(w: number, h: number): { left: number; width: number; top: number; height: number } {
    const fieldWidth = Math.min(w, Math.round(h * 0.94));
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
    return { sx: (b.x / this.bw) * width, sy: (b.y / this.bh) * height };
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

    const shakeX = state.screenShake > 0 ? Math.round((Math.random() - 0.5) * state.screenShake * 10) : 0;
    const shakeY = state.screenShake > 0 ? Math.round((Math.random() - 0.5) * state.screenShake * 10) : 0;

    g.save();
    g.translate(shakeX, shakeY);

    this.drawBackground(g, state);

    if (state.mode === 'hangar') {
      this.drawHangarShowcase(g, state);
    } else {
      for (const a of state.astronauts) this.drawAstronaut(g, a);

      for (const s of state.stars) {
        const p = this.worldToBuf(s.x, s.z);
        const bob = Math.round(Math.sin(s.age * 8) * 1.8);
        g.drawImage(this.starSprite, p.x - 7, p.y - 7 + bob);
      }

      for (const pk of state.pickups) this.drawPickup(g, pk);
      for (const e of state.enemies) this.drawEnemy(g, e);
      if (state.boss) this.drawBoss(g, state.boss);

      // Orbital Laser Beam
      if (state.playerVisible && state.laserActive) {
        const pp = this.worldToBuf(state.playerX, state.playerZ);
        const pulse = Math.round(Math.sin(state.time * 48) * 3);
        g.fillStyle = 'rgba(14, 165, 233, 0.36)';
        g.fillRect(pp.x - 14 - pulse, 0, 28 + pulse * 2, pp.y - 12);
        g.fillStyle = '#38bdf8';
        g.fillRect(pp.x - 8 - Math.round(pulse / 2), 0, 16 + pulse, pp.y - 12);
        g.fillStyle = '#bae6fd';
        g.fillRect(pp.x - 4, 0, 8, pp.y - 12);
        g.fillStyle = '#ffffff';
        g.fillRect(pp.x - 2, 0, 4, pp.y - 12);
        // Blazing origin flare
        this.drawFireballPuff(g, pp.x, pp.y - 14, 9 + Math.abs(pulse), '#38bdf8', '#bae6fd', '#ffffff');
      }

      if (state.playerVisible) this.drawPlayer(g, state);

      this.drawProjectiles(g, state);
      this.drawParticles(g, state);
    }

    if (state.flashAlpha > 0.01) {
      g.fillStyle = state.flashColor;
      g.globalAlpha = Math.min(0.45, state.flashAlpha);
      g.fillRect(-12, -12, this.bw + 24, this.bh + 24);
      g.globalAlpha = 1;
    }

    g.restore();

    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(this.buf, 0, 0, this.bw, this.bh, 0, 0, width, height);

    // Subtle crisp arcade CRT scanline sheen
    ctx.fillStyle = 'rgba(0, 0, 0, 0.07)';
    for (let y = 0; y < height; y += 3) {
      ctx.fillRect(0, y, width, 1);
    }
    ctx.restore();
  }

  private drawBackground(g: CanvasRenderingContext2D, state: CanvasRenderState): void {
    const theme = state.stageTheme;
    const grad = g.createLinearGradient(0, 0, 0, this.bh);
    if (theme === 'shipyard') {
      grad.addColorStop(0, '#0a0520');
      grad.addColorStop(0.5, '#170b3b');
      grad.addColorStop(1, '#09112b');
    } else if (theme === 'asteroids') {
      grad.addColorStop(0, '#160804');
      grad.addColorStop(0.5, '#2b1106');
      grad.addColorStop(1, '#120703');
    } else {
      grad.addColorStop(0, '#14040a');
      grad.addColorStop(0.5, '#290714');
      grad.addColorStop(1, '#0f0308');
    }
    g.fillStyle = grad;
    g.fillRect(0, 0, this.bw, this.bh);

    // Layered soft pixel nebula wisps
    const nebA = theme === 'shipyard' ? 'rgba(99, 102, 241, 0.16)' : theme === 'asteroids' ? 'rgba(234, 88, 12, 0.16)' : 'rgba(225, 29, 72, 0.16)';
    const nebB = theme === 'shipyard' ? 'rgba(56, 189, 248, 0.10)' : theme === 'asteroids' ? 'rgba(250, 204, 21, 0.10)' : 'rgba(190, 18, 60, 0.12)';
    const drift = (state.scrollOffset * 7) % (this.bh + 180);
    g.fillStyle = nebA;
    this.fillPixelCircle(g, Math.round(this.bw * 0.22), Math.round(drift - 60), 74);
    this.fillPixelCircle(g, Math.round(this.bw * 0.78), Math.round(((drift + 170) % (this.bh + 180)) - 60), 66);
    g.fillStyle = nebB;
    this.fillPixelCircle(g, Math.round(this.bw * 0.45), Math.round(((drift + 95) % (this.bh + 180)) - 50), 58);

    // Lush pixel spiral galaxies
    if (theme === 'shipyard') {
      const gy1 = Math.round(((state.scrollOffset * 4 + 62) % (this.bh + 160)) - 70);
      const gy2 = Math.round(((state.scrollOffset * 6 + 275) % (this.bh + 140)) - 55);
      g.drawImage(this.galaxyBig, Math.round(this.bw * 0.22) - 48, gy1);
      g.drawImage(this.galaxySmall, Math.round(this.bw * 0.76) - 28, gy2);
    }

    // Parallax twinkling starfield + occasional cross-shaped bright arcade stars
    for (const s of this.bgStars) {
      const y = (s.y + state.scrollOffset * s.speed * 0.36) % this.bh;
      const sx = Math.round(s.x);
      const sy = Math.round(y);
      const twinkle = Math.sin(state.time * 5 + s.twinkleOffset) > 0.7;
      g.fillStyle = s.color;
      g.fillRect(sx, sy, s.size, s.size);
      if (s.size === 2 && twinkle) {
        g.fillRect(sx - 1, sy, 4, 1);
        g.fillRect(sx, sy - 1, 1, 4);
      }
    }

    if (theme === 'shipyard') {
      // Giant detailed diagonal 32-bit pixel battlecruiser scrolling beneath!
      const cycle = this.bh + 320;
      const baseY = Math.round(((state.scrollOffset * 20) % cycle) - 160);
      g.save();
      g.translate(Math.round(this.bw * 0.5), baseY);
      g.rotate(-0.44);
      g.drawImage(this.battlecruiserSprite, -130, -58);
      g.restore();
    } else if (theme === 'asteroids') {
      this.drawPixelAsteroidsBg(g, state.scrollOffset);
    } else {
      this.drawPixelDreadnoughtBg(g, state.scrollOffset);
    }
  }

  private drawPixelAsteroidsBg(g: CanvasRenderingContext2D, scrollOffset: number): void {
    for (let i = 0; i < 12; i++) {
      const ax = Math.round((i * 107 + 38) % this.bw);
      const ay = Math.round(((i * 74 + scrollOffset * (16 + (i % 3) * 10)) % (this.bh + 90)) - 45);
      const r = 11 + (i % 4) * 7;
      g.fillStyle = '#1c1917';
      this.fillPixelCircle(g, ax, ay, r + 1);
      g.fillStyle = '#44403c';
      this.fillPixelCircle(g, ax, ay, r);
      g.fillStyle = '#78716c';
      this.fillPixelCircle(g, ax - 3, ay - 3, Math.max(4, r - 4));
      g.fillStyle = '#292524';
      this.fillPixelCircle(g, ax + 3, ay + 2, Math.max(2, Math.round(r * 0.35)));
      if (i % 3 === 0) {
        g.fillStyle = '#f59e0b';
        g.fillRect(ax - 4, ay, 4, 2);
        g.fillStyle = '#fef08a';
        g.fillRect(ax - 3, ay, 2, 1);
      }
    }
  }

  private drawPixelDreadnoughtBg(g: CanvasRenderingContext2D, scrollOffset: number): void {
    const rect = this.getPlayfieldRect(this.bw, this.bh);
    const tileH = 54;
    const offset = Math.round((scrollOffset * 32) % tileH);
    for (let y = -tileH + offset; y < this.bh + tileH; y += tileH) {
      g.fillStyle = '#141418';
      g.fillRect(rect.left + 6, y, rect.width - 12, tileH - 1);
      g.fillStyle = '#27272a';
      g.fillRect(rect.left + 8, y + 2, 34, tileH - 5);
      g.fillRect(rect.left + rect.width - 42, y + 2, 34, tileH - 5);
      g.fillStyle = '#3f3f46';
      g.fillRect(rect.left + 10, y + 4, 26, 6);
      g.fillRect(rect.left + rect.width - 36, y + 4, 26, 6);
      // Glowing red conduits & orange plasma grates
      g.fillStyle = '#e11d48';
      g.fillRect(rect.left + 44, y, 3, tileH);
      g.fillRect(rect.left + rect.width - 47, y, 3, tileH);
      const mid = Math.round(this.bw / 2);
      g.fillStyle = '#09090b';
      g.fillRect(mid - 20, y + 18, 40, 16);
      g.fillStyle = '#ea580c';
      g.fillRect(mid - 18, y + 20, 36, 12);
      g.fillStyle = '#fde047';
      for (let gx = -14; gx <= 12; gx += 7) {
        g.fillRect(mid + gx, y + 22, 4, 8);
      }
    }
  }

  private drawHangarShowcase(g: CanvasRenderingContext2D, state: CanvasRenderState): void {
    const cx = Math.round(window.innerWidth > 900 ? this.bw * 0.3 : this.bw * 0.5);
    const cy = Math.round(this.bh * 0.5 + Math.sin(state.time * 2.2) * 8);
    const sprite = this.shipSprites[state.shipId];
    const scale = 3;
    const sw = sprite.width * scale;
    const sh = sprite.height * scale;

    // Animated twin roaring pixel exhaust flames
    const flameH = 20 + Math.round(Math.sin(state.time * 32) * 7);
    const colA = state.shipId === 'aegis' ? '#f59e0b' : state.shipId === 'spectre' ? '#10b981' : '#0ea5e9';
    const colB = state.shipId === 'aegis' ? '#fef08a' : state.shipId === 'spectre' ? '#a7f3d0' : '#bae6fd';
    for (const off of [-14, 14]) {
      pxPoly(g, [[cx + off - 6, cy + 44], [cx + off, cy + 44 + flameH], [cx + off + 6, cy + 44]], colA);
      pxPoly(g, [[cx + off - 3, cy + 44], [cx + off, cy + 44 + Math.round(flameH * 0.65)], [cx + off + 3, cy + 44]], colB);
    }

    // Crisp retro corner targeting bracket framing the starfighter
    g.fillStyle = 'rgba(250, 204, 21, 0.55)';
    const bx = 66;
    const by = 66;
    g.fillRect(cx - bx, cy - by, 14, 2);
    g.fillRect(cx - bx, cy - by, 2, 14);
    g.fillRect(cx + bx - 14, cy - by, 14, 2);
    g.fillRect(cx + bx - 2, cy - by, 2, 14);
    g.fillRect(cx - bx, cy + by - 2, 14, 2);
    g.fillRect(cx - bx, cy + by - 14, 2, 14);
    g.fillRect(cx + bx - 14, cy + by - 2, 14, 2);
    g.fillRect(cx + bx - 2, cy + by - 14, 2, 14);

    g.drawImage(sprite, Math.round(cx - sw / 2), Math.round(cy - sh / 2), sw, sh);
  }

  private drawPlayer(g: CanvasRenderingContext2D, state: CanvasRenderState): void {
    const p = this.worldToBuf(state.playerX, state.playerZ);
    const sprite = this.shipSprites[state.shipId];
    const bankScale = 1 - Math.min(0.22, Math.abs(state.playerVx) * 0.014);
    const sw = Math.round(sprite.width * bankScale);
    const sh = sprite.height;

    // Fiery muzzle flare on main cannon shot (homage to Pixel Art mockup!)
    if (state.muzzleFlash > 0.1) {
      const mh = Math.round(12 * state.muzzleFlash);
      pxPoly(g, [[p.x - 5, p.y - 16], [p.x, p.y - 18 - mh], [p.x + 5, p.y - 16]], '#f97316');
      pxPoly(g, [[p.x - 3, p.y - 16], [p.x, p.y - 17 - Math.round(mh * 0.7)], [p.x + 3, p.y - 16]], '#fef08a');
    }

    // Twin animated pixel thruster jets
    const flameH = 9 + Math.round(Math.random() * 6 + (state.playerVz < -1 ? 5 : 0));
    const colA = state.shipId === 'aegis' ? '#f59e0b' : state.shipId === 'spectre' ? '#10b981' : '#0284c7';
    const colB = state.shipId === 'aegis' ? '#fef08a' : state.shipId === 'spectre' ? '#6ee7b7' : '#7dd3fc';
    for (const ox of [-5, 5]) {
      pxPoly(g, [[p.x + ox - 3, p.y + 16], [p.x + ox, p.y + 16 + flameH], [p.x + ox + 3, p.y + 16]], colA);
      pxPoly(g, [[p.x + ox - 1, p.y + 16], [p.x + ox, p.y + 16 + Math.round(flameH * 0.6)], [p.x + ox + 1, p.y + 16]], colB);
    }

    g.drawImage(sprite, Math.round(p.x - sw / 2), Math.round(p.y - sh / 2), sw, sh);

    if (state.shieldRatio > 0) {
      g.strokeStyle = '#38bdf8';
      g.lineWidth = 2;
      g.beginPath();
      g.arc(p.x, p.y, 24, 0, Math.PI * 2);
      g.stroke();
      g.fillStyle = 'rgba(56, 189, 248, 0.16)';
      g.fill();
      g.strokeStyle = '#e0f2fe';
      g.lineWidth = 1;
      g.beginPath();
      g.arc(p.x, p.y, 21, -state.time * 4, -state.time * 4 + Math.PI * 1.1);
      g.stroke();
    }
  }

  private drawEnemy(g: CanvasRenderingContext2D, e: CanvasEnemyView): void {
    const p = this.worldToBuf(e.x, e.z);

    if (e.kind === 'turret') {
      // Shaded octagonal pixel bunker + rotating twin barrels
      g.fillStyle = '#090d1a';
      g.fillRect(p.x - 13, p.y - 13, 26, 26);
      g.fillStyle = '#334155';
      g.fillRect(p.x - 11, p.y - 11, 22, 22);
      g.fillStyle = e.hitFlash > 0 ? '#ffffff' : '#64748b';
      g.fillRect(p.x - 9, p.y - 9, 18, 18);
      g.fillStyle = '#991b1b';
      g.fillRect(p.x - 6, p.y - 6, 12, 12);
      g.fillStyle = '#f97316';
      g.fillRect(p.x - 2, p.y - 2, 4, 4);

      const dx = Math.sin(e.aimAngle);
      const dy = Math.cos(e.aimAngle);
      const perpX = -dy * 3;
      const perpY = dx * 3;
      g.strokeStyle = '#0f172a';
      g.lineWidth = 5;
      g.beginPath();
      g.moveTo(p.x + perpX, p.y + perpY);
      g.lineTo(p.x + perpX + dx * 13, p.y + perpY + dy * 13);
      g.moveTo(p.x - perpX, p.y - perpY);
      g.lineTo(p.x - perpX + dx * 13, p.y - perpY + dy * 13);
      g.stroke();
      g.strokeStyle = '#cbd5e1';
      g.lineWidth = 2;
      g.stroke();
    } else if (e.kind === 'mine') {
      const pulse = Math.round(Math.sin(e.age * 10) * 1.5);
      // 8 metallic spikes
      g.fillStyle = '#94a3b8';
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + e.age * 1.6;
        g.fillRect(Math.round(p.x + Math.cos(a) * 10) - 1, Math.round(p.y + Math.sin(a) * 10) - 1, 3, 3);
      }
      g.fillStyle = '#090d1a';
      this.fillPixelCircle(g, p.x, p.y, 9 + pulse);
      g.fillStyle = '#334155';
      this.fillPixelCircle(g, p.x, p.y, 8 + pulse);
      g.fillStyle = e.hitFlash > 0 ? '#ffffff' : '#ef4444';
      this.fillPixelCircle(g, p.x, p.y, 5);
      g.fillStyle = '#fef08a';
      g.fillRect(p.x - 1, p.y - 1, 3, 3);
    } else {
      const sp =
        e.kind === 'frigate'
          ? this.frigateSprite
          : e.kind === 'interceptor'
            ? this.interceptorSprite
            : this.scoutSprite;
      g.drawImage(sp, Math.round(p.x - sp.width / 2), Math.round(p.y - sp.height / 2));
      if (e.hitFlash > 0) {
        g.fillStyle = 'rgba(255, 255, 255, 0.55)';
        g.fillRect(Math.round(p.x - sp.width / 2) + 2, Math.round(p.y - sp.height / 2) + 2, sp.width - 4, sp.height - 4);
      }
    }

    if ((e.kind === 'frigate' || e.kind === 'turret') && e.hp < e.maxHp) {
      const w = e.kind === 'frigate' ? 32 : 20;
      const ratio = Math.max(0, e.hp / Math.max(1, e.maxHp));
      g.fillStyle = '#090d1a';
      g.fillRect(p.x - Math.round(w / 2) - 1, p.y - 24, w + 2, 5);
      g.fillStyle = '#f97316';
      g.fillRect(p.x - Math.round(w / 2), p.y - 23, Math.round(w * ratio), 3);
    }
  }

  private drawBoss(g: CanvasRenderingContext2D, b: CanvasBossView): void {
    const p = this.worldToBuf(b.x, b.z);

    // Telegraphed laser / active hyper-beam
    for (const bxOff of b.beamOffsetsX) {
      const bp = this.worldToBuf(b.x + bxOff, b.z + 2.1);
      if (b.beamState === 'telegraph') {
        if (Math.floor(b.age * 18) % 2 === 0) {
          g.fillStyle = '#ef4444';
          g.fillRect(bp.x - 1, bp.y, 2, this.bh - bp.y);
          g.fillStyle = '#fca5a5';
          g.fillRect(bp.x - 5, bp.y - 3, 10, 6);
        }
      } else if (b.beamState === 'firing') {
        g.fillStyle = 'rgba(239, 68, 68, 0.45)';
        g.fillRect(bp.x - 14, bp.y, 28, this.bh - bp.y);
        g.fillStyle = '#f97316';
        g.fillRect(bp.x - 9, bp.y, 18, this.bh - bp.y);
        g.fillStyle = '#fde047';
        g.fillRect(bp.x - 5, bp.y, 10, this.bh - bp.y);
        g.fillStyle = '#ffffff';
        g.fillRect(bp.x - 2, bp.y, 4, this.bh - bp.y);
      }
    }

    const accentDark = b.stageId === 2 ? '#92400e' : b.stageId === 3 ? '#881337' : '#7f1d1d';
    const accentMid = b.stageId === 2 ? '#d97706' : b.stageId === 3 ? '#e11d48' : '#dc2626';
    const accentHi = b.stageId === 2 ? '#fbbf24' : b.stageId === 3 ? '#fb7185' : '#f87171';

    // Armored wing girder trusses
    g.fillStyle = '#090d1a';
    g.fillRect(p.x - 74, p.y - 10, 148, 22);
    g.fillStyle = '#334155';
    g.fillRect(p.x - 72, p.y - 8, 144, 18);
    g.fillStyle = '#64748b';
    g.fillRect(p.x - 70, p.y - 6, 140, 5);

    // Stage 2 rotating industrial pixel ring
    if (b.stageId === 2) {
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2 + b.age * (b.phase === 2 ? 2.5 : 1.2);
        const rx = Math.round(p.x + Math.cos(a) * 34);
        const ry = Math.round(p.y + Math.sin(a) * 26);
        g.fillStyle = '#090d1a';
        g.fillRect(rx - 5, ry - 5, 10, 10);
        g.fillStyle = '#f59e0b';
        g.fillRect(rx - 4, ry - 4, 8, 8);
        g.fillStyle = '#fef08a';
        g.fillRect(rx - 2, ry - 2, 4, 4);
      }
    }

    // Central multi-deck pixel fortress chassis
    pxPoly(g, [[p.x - 36, p.y - 26], [p.x + 36, p.y - 26], [p.x + 40, p.y + 12], [p.x + 22, p.y + 30], [p.x - 22, p.y + 30], [p.x - 40, p.y + 12]], '#090d1a');
    pxPoly(g, [[p.x - 34, p.y - 24], [p.x + 34, p.y - 24], [p.x + 38, p.y + 11], [p.x + 20, p.y + 28], [p.x - 20, p.y + 28], [p.x - 38, p.y + 11]], '#334155');
    pxPoly(g, [[p.x - 30, p.y - 21], [p.x + 30, p.y - 21], [p.x + 32, p.y + 10], [p.x + 17, p.y + 24], [p.x - 17, p.y + 24], [p.x - 32, p.y + 10]], '#64748b');

    // Armored dorsal plates + bevel highlights
    g.fillStyle = accentDark;
    g.fillRect(p.x - 24, p.y - 16, 48, 32);
    g.fillStyle = accentMid;
    g.fillRect(p.x - 22, p.y - 14, 44, 26);
    g.fillStyle = accentHi;
    g.fillRect(p.x - 20, p.y - 14, 40, 4);
    g.fillStyle = '#0f172a';
    g.fillRect(p.x - 22, p.y - 2, 44, 2);

    // Pulsing glowing reactor core
    const coreR = 9 + Math.round(Math.sin(b.age * (b.phase === 2 ? 16 : 8)) * 2);
    this.drawFireballPuff(g, p.x, p.y + 5, coreR, b.phase === 2 ? '#e11d48' : '#ea580c', '#fde047', '#ffffff');

    // Destructible turreted wing pods (or scorched craters if destroyed!)
    for (const sp of b.subParts) {
      const wp = this.worldToBuf(sp.x, sp.z);
      if (!sp.alive) {
        g.fillStyle = '#090d1a';
        this.fillPixelCircle(g, wp.x, wp.y, 10);
        g.fillStyle = '#27272a';
        this.fillPixelCircle(g, wp.x, wp.y, 7);
        continue;
      }
      g.fillStyle = '#090d1a';
      g.fillRect(wp.x - 16, wp.y - 18, 32, 36);
      g.fillStyle = '#475569';
      g.fillRect(wp.x - 14, wp.y - 16, 28, 32);
      g.fillStyle = accentMid;
      g.fillRect(wp.x - 11, wp.y - 13, 22, 24);
      g.fillStyle = accentHi;
      g.fillRect(wp.x - 9, wp.y - 12, 18, 3);
      // Twin gun muzzles
      g.fillStyle = '#94a3b8';
      g.fillRect(wp.x - 7, wp.y + 14, 4, 9);
      g.fillRect(wp.x + 3, wp.y + 14, 4, 9);
      g.fillStyle = '#fef08a';
      g.fillRect(wp.x - 4, wp.y - 3, 8, 6);
    }
  }

  private drawAstronaut(g: CanvasRenderingContext2D, a: CanvasAstronautView): void {
    const p = this.worldToBuf(a.x, a.z);
    // Shaded hovering hex docking pad
    pxPoly(g, [[p.x - 12, p.y + 4], [p.x + 12, p.y + 4], [p.x + 9, p.y + 9], [p.x - 9, p.y + 9]], '#090d1a');
    g.fillStyle = '#475569';
    g.fillRect(p.x - 10, p.y + 4, 20, 4);
    g.fillStyle = '#f59e0b';
    g.fillRect(p.x - 8, p.y + 7, 16, 1);

    // Pulsing green beacon ring
    const r = 17 + Math.round(Math.sin(a.age * 6) * 1.8);
    g.strokeStyle = '#22c55e';
    g.lineWidth = 2;
    g.beginPath();
    g.arc(p.x, p.y, r, 0, Math.PI * 2);
    g.stroke();

    if (a.progress > 0.02) {
      g.strokeStyle = '#86efac';
      g.lineWidth = 3;
      g.beginPath();
      g.arc(p.x, p.y, r - 4, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * a.progress);
      g.stroke();
    }

    if (a.beaming) {
      g.fillStyle = 'rgba(74, 222, 128, 0.25)';
      g.fillRect(p.x - 9, p.y - 34, 18, 36);
      g.fillStyle = 'rgba(187, 247, 208, 0.4)';
      g.fillRect(p.x - 3, p.y - 34, 6, 36);
    }

    const lift = Math.round(a.progress * 12);
    g.drawImage(this.astroSprite, p.x - 8, p.y - 12 - lift);
  }

  private drawPickup(g: CanvasRenderingContext2D, pk: CanvasPickupView): void {
    const p = this.worldToBuf(pk.x, pk.z);
    const colors: Record<CanvasPickupView['kind'], [string, string]> = {
      overdrive: ['#0284c7', '#7dd3fc'],
      repair: ['#16a34a', '#86efac'],
      shield: ['#0369a1', '#38bdf8'],
      laser: ['#be123c', '#fda4af'],
      bomb: ['#d97706', '#fef08a'],
    };
    const [outer, inner] = colors[pk.kind];
    const bob = Math.round(Math.sin(pk.age * 6) * 2.5);
    g.fillStyle = '#090d1a';
    g.fillRect(p.x - 8, p.y - 8 + bob, 16, 16);
    g.fillStyle = outer;
    g.fillRect(p.x - 7, p.y - 7 + bob, 14, 14);
    g.fillStyle = inner;
    g.fillRect(p.x - 5, p.y - 5 + bob, 10, 10);
    g.fillStyle = '#ffffff';
    g.fillRect(p.x - 2, p.y - 2 + bob, 4, 4);
  }

  private drawProjectiles(g: CanvasRenderingContext2D, state: CanvasRenderState): void {
    for (const pr of state.projectiles) {
      const p = this.worldToBuf(pr.x, pr.z);
      if (pr.fromPlayer) {
        if (pr.kind === 'missile') {
          // Smoky pixel warhead with orange tail flame
          pxPoly(g, [[p.x - 3, p.y + 4], [p.x, p.y + 13], [p.x + 3, p.y + 4]], '#f97316');
          g.fillStyle = '#fef08a';
          g.fillRect(p.x - 1, p.y + 4, 2, 5);
          g.fillStyle = '#090d1a';
          g.fillRect(p.x - 3, p.y - 7, 6, 11);
          g.fillStyle = '#e2e8f0';
          g.fillRect(p.x - 2, p.y - 5, 4, 8);
          g.fillStyle = '#ef4444';
          g.fillRect(p.x - 2, p.y - 6, 4, 3);
        } else if (pr.kind === 'wing') {
          g.fillStyle = 'rgba(52, 211, 153, 0.45)';
          g.fillRect(p.x - 3, p.y - 6, 6, 14);
          g.fillStyle = '#34d399';
          g.fillRect(p.x - 2, p.y - 6, 4, 11);
          g.fillStyle = '#ffffff';
          g.fillRect(p.x - 1, p.y - 5, 2, 7);
        } else {
          // Layered arcade cyan plasma bolts with glowing halo wake
          g.fillStyle = pr.kind === 'overdrive' ? 'rgba(56, 189, 248, 0.45)' : 'rgba(14, 165, 233, 0.35)';
          g.fillRect(p.x - 4, p.y - 9, 8, 19);
          g.fillStyle = '#38bdf8';
          g.fillRect(p.x - 2, p.y - 8, 4, 15);
          g.fillStyle = '#ffffff';
          g.fillRect(p.x - 1, p.y - 7, 2, 11);
        }
      } else {
        // High-craft glowing orange/red arcade energy orbs (DoDonPachi style!)
        const r = pr.kind === 'enemyHeavy' ? 7 : 5;
        g.fillStyle = pr.kind === 'enemyHeavy' ? 'rgba(225, 29, 72, 0.5)' : 'rgba(234, 88, 12, 0.45)';
        this.fillPixelCircle(g, p.x, p.y, r + 2);
        g.fillStyle = pr.kind === 'enemyHeavy' ? '#f43f5e' : '#f97316';
        this.fillPixelCircle(g, p.x, p.y, r);
        g.fillStyle = '#fde047';
        this.fillPixelCircle(g, p.x, p.y, r - 2);
        g.fillStyle = '#ffffff';
        g.fillRect(p.x - 1, p.y - 1, 3, 3);
      }
    }
  }

  private drawParticles(g: CanvasRenderingContext2D, state: CanvasRenderState): void {
    // Smoke behind fireballs
    for (const pt of state.particles) {
      if (pt.kind !== 'smoke') continue;
      const p = this.worldToBuf(pt.x, pt.z);
      const ratio = Math.max(0, pt.life / Math.max(0.01, pt.maxLife));
      const r = Math.max(3, Math.round(pt.size * (0.8 + (1 - ratio) * 0.8) * 10));
      g.fillStyle = `rgba(30, 41, 59, ${ratio * 0.55})`;
      this.fillPixelCircle(g, p.x, p.y, r);
    }

    for (const pt of state.particles) {
      if (pt.kind === 'smoke') continue;
      const p = this.worldToBuf(pt.x, pt.z);
      const ratio = Math.max(0, pt.life / Math.max(0.01, pt.maxLife));

      if (pt.kind === 'ring') {
        const rad = Math.round(pt.size * (1.2 - ratio) * 18);
        g.strokeStyle = pt.color;
        g.globalAlpha = ratio;
        g.lineWidth = 2;
        g.beginPath();
        g.arc(p.x, p.y, Math.max(2, rad), 0, Math.PI * 2);
        g.stroke();
        g.globalAlpha = 1;
      } else if (pt.kind === 'explosion') {
        // Chunky scalloped 32-bit arcade fireball cloud with crisp dark outline!
        const r = Math.max(3, Math.round(pt.size * (0.65 + (1 - ratio) * 0.95) * 11));
        const outer = ratio > 0.55 ? '#f97316' : '#b91c1c';
        const mid = ratio > 0.3 ? '#facc15' : '#ea580c';
        const core = ratio > 0.65 ? '#ffffff' : '#fef08a';
        this.drawFireballPuff(g, p.x, p.y, r, outer, mid, core);
      } else if (pt.kind === 'debris') {
        // Tumbling dark-outlined pixel metal chunks
        const sz = Math.max(2, Math.round(pt.size * 5));
        g.fillStyle = '#090d1a';
        g.fillRect(p.x - Math.round(sz / 2) - 1, p.y - Math.round(sz / 2) - 1, sz + 2, sz + 2);
        g.fillStyle = pt.color;
        g.fillRect(p.x - Math.round(sz / 2), p.y - Math.round(sz / 2), sz, sz);
      } else {
        g.fillStyle = pt.color;
        g.fillRect(p.x - 1, p.y - 1, 2, 2);
      }
    }
  }

  private drawFireballPuff(
    g: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    r: number,
    outer: string,
    mid: string,
    core: string
  ): void {
    g.fillStyle = '#1c0a0a';
    this.fillPixelCircle(g, cx, cy, r + 1);
    g.fillStyle = outer;
    this.fillPixelCircle(g, cx, cy, r);
    this.fillPixelCircle(g, cx - Math.round(r * 0.35), cy - Math.round(r * 0.2), Math.max(2, Math.round(r * 0.65)));
    this.fillPixelCircle(g, cx + Math.round(r * 0.32), cy + Math.round(r * 0.25), Math.max(2, Math.round(r * 0.6)));
    g.fillStyle = mid;
    this.fillPixelCircle(g, cx - 1, cy - 1, Math.max(2, Math.round(r * 0.68)));
    g.fillStyle = core;
    this.fillPixelCircle(g, cx - 1, cy - 1, Math.max(1, Math.round(r * 0.36)));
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
