import type { ShipId, StageTheme } from '../types';
import type {
  CanvasAstronautView,
  CanvasBossView,
  CanvasDeckView,
  CanvasDroneView,
  CanvasEnemyView,
  CanvasHazardView,
  CanvasLightningArcView,
  CanvasPickupView,
  CanvasRenderState,
  ICanvasStyleRenderer,
} from './engineInterface';

const WORLD_X_SPAN = 10.6;
const WORLD_Z_MIN = -13.2;
const WORLD_Z_MAX = 11.2;

// 4x4 Bayer ordered dithering threshold matrix (0..15)
const BAYER_4X4 = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

type RGB = [number, number, number];

function hexToRgb(hex: string): RGB {
  const n = parseInt(hex.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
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

/**
 * Applies authentic 32-bit pixel art post-processing onto a baked sprite:
 * 1) Directional top-left metallic bevel highlight + bottom-right shade
 * 2) Subtle Bayer 4x4 metallic texture on midtones
 * 3) Crisp 1px dark outline around the silhouette
 */
function finish32BitSprite(canvas: HTMLCanvasElement, outlineHex = '#08091a', lightBiasX = -1): HTMLCanvasElement {
  const w = canvas.width;
  const h = canvas.height;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.getImageData(0, 0, w, h);
  const src = new Uint8ClampedArray(img.data);
  const [outR, outG, outB] = hexToRgb(outlineHex);

  const aAt = (x: number, y: number): number => {
    if (x < 0 || y < 0 || x >= w || y >= h) return 0;
    return src[(y * w + x) * 4 + 3];
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      const a = src[idx + 3];
      if (a <= 40) {
        // 1px dark outline
        if (aAt(x - 1, y) > 120 || aAt(x + 1, y) > 120 || aAt(x, y - 1) > 120 || aAt(x, y + 1) > 120) {
          img.data[idx] = outR;
          img.data[idx + 1] = outG;
          img.data[idx + 2] = outB;
          img.data[idx + 3] = 255;
        }
        continue;
      }

      // Quantize alpha to crisp pixel edge
      img.data[idx + 3] = 255;

      // Top-left bevel highlight & bottom-right shadow
      const openLight = aAt(x + lightBiasX, y - 1) <= 40 || aAt(x, y - 1) <= 40;
      const openShadow = aAt(x - lightBiasX, y + 1) <= 40 || aAt(x, y + 1) <= 40;
      const bayer = (BAYER_4X4[y & 3][x & 3] - 7.5) * 1.1;

      let delta = bayer;
      if (openLight) delta += 28;
      else if (openShadow) delta -= 26;

      // Preserve pure bright emissive pixels (white/yellow/cyan highlights)
      const lum = src[idx] * 0.299 + src[idx + 1] * 0.587 + src[idx + 2] * 0.114;
      if (lum < 228) {
        img.data[idx] = Math.max(0, Math.min(255, Math.round(src[idx] + delta)));
        img.data[idx + 1] = Math.max(0, Math.min(255, Math.round(src[idx + 1] + delta)));
        img.data[idx + 2] = Math.max(0, Math.min(255, Math.round(src[idx + 2] + delta)));
      }
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

/**
 * Renders a 4x4 Bayer ordered-dithered cosmic space background tile with rich nebula bands
 */
function bakeDitheredBackdrop(w: number, h: number, theme: StageTheme): HTMLCanvasElement {
  const [c, g] = makeCanvas(w, h);
  const img = g.createImageData(w, h);

  const ramp: RGB[] =
    theme === 'shipyard'
      ? [
          hexToRgb('#070418'),
          hexToRgb('#10082c'),
          hexToRgb('#1d104a'),
          hexToRgb('#2a1764'),
          hexToRgb('#1c2a63'),
          hexToRgb('#113b74'),
        ]
      : theme === 'asteroids'
        ? [
            hexToRgb('#0d0503'),
            hexToRgb('#1c0b05'),
            hexToRgb('#301407'),
            hexToRgb('#4a1f0b'),
            hexToRgb('#6b2d0f'),
            hexToRgb('#8a3c12'),
          ]
        : theme === 'solar'
          ? [
              hexToRgb('#140402'),
              hexToRgb('#2a0903'),
              hexToRgb('#4a1306'),
              hexToRgb('#782208'),
              hexToRgb('#a6370a'),
              hexToRgb('#d95b0d'),
            ]
          : theme === 'cryo'
            ? [
                hexToRgb('#040b18'),
                hexToRgb('#08172b'),
                hexToRgb('#0d2642'),
                hexToRgb('#133a5e'),
                hexToRgb('#1a527a'),
                hexToRgb('#267096'),
              ]
            : theme === 'singularity'
              ? [
                  hexToRgb('#080314'),
                  hexToRgb('#14072b'),
                  hexToRgb('#250d4d'),
                  hexToRgb('#3b1573'),
                  hexToRgb('#541f96'),
                  hexToRgb('#6d2cb8'),
                ]
              : [
                  hexToRgb('#0c0308'),
                  hexToRgb('#1b0610'),
                  hexToRgb('#2e0a1a'),
                  hexToRgb('#470f23'),
                  hexToRgb('#5e142a'),
                  hexToRgb('#781b30'),
                ];

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const nx = x / w;
      const ny = y / h;
      // Seamless vertical wave nebula field
      const waveA = Math.sin(nx * 5.2 + Math.sin(ny * Math.PI * 2) * 1.4) * 0.5 + 0.5;
      const waveB = Math.cos(ny * Math.PI * 2 + nx * 3.1) * 0.5 + 0.5;
      const cloud = Math.pow(waveA * 0.62 + waveB * 0.38, 1.35);

      const scaled = cloud * (ramp.length - 1);
      const lo = Math.floor(scaled);
      const hi = Math.min(ramp.length - 1, lo + 1);
      const frac = scaled - lo;
      const threshold = (BAYER_4X4[y & 3][x & 3] + 0.5) / 16;
      const col = frac > threshold ? ramp[hi] : ramp[lo];

      const idx = (y * w + x) * 4;
      img.data[idx] = col[0];
      img.data[idx + 1] = col[1];
      img.data[idx + 2] = col[2];
      img.data[idx + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  return c;
}

function bakeSpiralGalaxy(radius: number, coreHex: string, midHex: string, outerHex: string): HTMLCanvasElement {
  const size = radius * 2 + 12;
  const [c, g] = makeCanvas(size, size);
  const cx = size / 2;
  const cy = size / 2;

  for (let arm = 0; arm < 3; arm++) {
    const base = (arm / 3) * Math.PI * 2;
    for (let i = 0; i < 220; i++) {
      const t = i / 220;
      const r = t * radius;
      const a = base + t * 4.8;
      const jitter = (1 - t * 0.45) * 6.5;
      const px = Math.round(cx + Math.cos(a) * r + Math.sin(i * 17.7) * jitter);
      const py = Math.round(cy + Math.sin(a) * r * 0.54 + Math.cos(i * 11.3) * jitter * 0.5);
      g.fillStyle = t < 0.18 ? coreHex : t < 0.5 ? midHex : outerHex;
      const sz = t < 0.25 && i % 3 === 0 ? 2 : 1;
      g.fillRect(px, py, sz, sz);
    }
  }
  g.fillStyle = '#fef08a';
  g.fillRect(cx - 5, cy - 2, 10, 5);
  g.fillStyle = '#ffffff';
  g.fillRect(cx - 2, cy - 1, 5, 2);
  return c;
}

function bakeShadedAsteroid(radius: number, hasOre: boolean): HTMLCanvasElement {
  const size = radius * 2 + 6;
  const [c, g] = makeCanvas(size, size);
  const cx = size / 2;
  const cy = size / 2;
  const img = g.createImageData(size, size);

  const ramp: RGB[] = [
    hexToRgb('#1c1917'),
    hexToRgb('#292524'),
    hexToRgb('#44403c'),
    hexToRgb('#57534e'),
    hexToRgb('#78716c'),
    hexToRgb('#a8a29e'),
  ];

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x - cx) / radius;
      const dy = (y - cy) / radius;
      const ang = Math.atan2(dy, dx);
      const wobble = 0.88 + Math.sin(ang * 3 + 0.5) * 0.08 + Math.cos(ang * 5 - 1) * 0.06;
      const d = Math.hypot(dx, dy) / wobble;
      if (d > 1) continue;

      const nz = Math.sqrt(Math.max(0, 1 - d * d));
      // Top-left directional sun lighting + crater indentation
      let lit = Math.max(0, dx * -0.52 + dy * -0.58 + nz * 0.72);
      const craterA = Math.hypot(dx - 0.24, dy - 0.18);
      const craterB = Math.hypot(dx + 0.3, dy + 0.28);
      if (craterA < 0.26) lit -= 0.28;
      if (craterB < 0.18) lit -= 0.22;

      const scaled = Math.max(0, Math.min(0.99, lit)) * (ramp.length - 1);
      const lo = Math.floor(scaled);
      const hi = Math.min(ramp.length - 1, lo + 1);
      const col = scaled - lo > (BAYER_4X4[y & 3][x & 3] + 0.5) / 16 ? ramp[hi] : ramp[lo];

      const idx = (y * size + x) * 4;
      img.data[idx] = col[0];
      img.data[idx + 1] = col[1];
      img.data[idx + 2] = col[2];
      img.data[idx + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  if (hasOre) {
    g.fillStyle = '#f59e0b';
    g.fillRect(cx - 4, cy - 1, 5, 2);
    g.fillRect(cx - 2, cy + 1, 4, 2);
    g.fillStyle = '#fef08a';
    g.fillRect(cx - 3, cy - 1, 2, 1);
  }
  return finish32BitSprite(c, '#0c0a09');
}

function bakePlayerShipFrame(shipId: ShipId, bank: -1 | 0 | 1): HTMLCanvasElement {
  const [c, g] = makeCanvas(44, 46);
  const cx = 22;
  const wingL = bank === -1 ? 12 : bank === 1 ? 18 : 17;
  const wingR = bank === 1 ? 12 : bank === -1 ? 18 : 17;

  if (shipId === 'vanguard') {
    // Wingtip laser pods
    g.fillStyle = '#334155';
    g.fillRect(cx - wingL - 1, 16, 3, 17);
    g.fillRect(cx + wingR - 2, 16, 3, 17);
    g.fillStyle = '#38bdf8';
    g.fillRect(cx - wingL - 1, 14, 3, 3);
    g.fillRect(cx + wingR - 2, 14, 3, 3);

    // Swept metallic wings with 4-tone shading
    pxPoly(g, [[cx, 11], [cx + wingR, 27], [cx + wingR - 2, 34], [cx + 6, 32], [cx - 6, 32], [cx - wingL + 2, 34], [cx - wingL, 27]], '#334155');
    pxPoly(g, [[cx, 12], [cx + wingR - 2, 27], [cx + wingR - 4, 32], [cx - wingL + 4, 32], [cx - wingL + 2, 27]], '#94a3b8');
    pxPoly(g, [[cx, 13], [cx + wingR - 5, 25], [cx + wingR - 7, 29], [cx - wingL + 7, 29], [cx - wingL + 5, 25]], '#e2e8f0');

    // Cobalt & cyan intake stripes
    pxPoly(g, [[cx - Math.round(wingL * 0.72), 23], [cx - Math.round(wingL * 0.45), 21], [cx - Math.round(wingL * 0.45), 31], [cx - Math.round(wingL * 0.72), 32]], '#1d4ed8');
    pxPoly(g, [[cx + Math.round(wingR * 0.72), 23], [cx + Math.round(wingR * 0.45), 21], [cx + Math.round(wingR * 0.45), 31], [cx + Math.round(wingR * 0.72), 32]], '#1d4ed8');
    g.fillStyle = '#38bdf8';
    g.fillRect(cx - Math.round(wingL * 0.65), 24, 2, 6);
    g.fillRect(cx + Math.round(wingR * 0.55), 24, 2, 6);

    // Sleek central fuselage + nose needle
    pxPoly(g, [[cx, 3], [cx + 5, 16], [cx + 6, 36], [cx - 6, 36], [cx - 5, 16]], '#cbd5e1');
    pxPoly(g, [[cx, 4], [cx + 2, 16], [cx + 3, 34], [cx - 3, 34], [cx - 2, 16]], '#f8fafc');
    g.fillStyle = '#475569';
    g.fillRect(cx - 5, 22, 10, 1);
    g.fillRect(cx - 5, 30, 10, 1);

    // Glossy cyan glass canopy with bright reflection pixel
    g.fillStyle = '#075985';
    g.fillRect(cx - 3, 12, 6, 11);
    g.fillStyle = '#38bdf8';
    g.fillRect(cx - 2, 13, 4, 9);
    g.fillStyle = '#ffffff';
    g.fillRect(cx - 1, 14, 1, 5);

    // Twin engine pods & vertical stabilizers
    g.fillStyle = '#1e293b';
    g.fillRect(cx - 6, 33, 4, 7);
    g.fillRect(cx + 2, 33, 4, 7);
    g.fillStyle = '#64748b';
    g.fillRect(cx - 5, 34, 2, 5);
    g.fillRect(cx + 3, 34, 2, 5);
    g.fillStyle = '#2563eb';
    g.fillRect(cx - 9, 29, 2, 8);
    g.fillRect(cx + 7, 29, 2, 8);
  } else if (shipId === 'aegis') {
    const bL = Math.round(wingL * 0.92);
    const bR = Math.round(wingR * 0.92);
    g.fillStyle = '#334155';
    g.fillRect(cx - bL, 11, 7, 26);
    g.fillRect(cx + bR - 7, 11, 7, 26);
    g.fillStyle = '#64748b';
    g.fillRect(cx - bL + 1, 12, 5, 23);
    g.fillRect(cx + bR - 6, 12, 5, 23);
    g.fillStyle = '#cbd5e1';
    g.fillRect(cx - bL + 2, 13, 2, 19);
    g.fillRect(cx + bR - 4, 13, 2, 19);

    // Heavy prow cannons
    g.fillStyle = '#1e293b';
    g.fillRect(cx - bL + 2, 5, 3, 7);
    g.fillRect(cx + bR - 5, 5, 3, 7);
    g.fillStyle = '#f59e0b';
    g.fillRect(cx - bL + 2, 4, 3, 2);
    g.fillRect(cx + bR - 5, 4, 3, 2);

    // Central armored hull & gold chevron
    pxPoly(g, [[cx, 7], [cx + 11, 15], [cx + 11, 36], [cx - 11, 36], [cx - 11, 15]], '#475569');
    pxPoly(g, [[cx, 9], [cx + 8, 16], [cx + 8, 34], [cx - 8, 34], [cx - 8, 16]], '#94a3b8');
    pxPoly(g, [[cx, 10], [cx + 8, 17], [cx + 8, 24], [cx, 19], [cx - 8, 24], [cx - 8, 17]], '#d97706');
    pxPoly(g, [[cx, 11], [cx + 5, 16], [cx, 15], [cx - 5, 16]], '#fde047');
    g.fillStyle = '#f59e0b';
    g.fillRect(cx - bL + 3, 19, 2, 10);
    g.fillRect(cx + bR - 5, 19, 2, 10);

    // Cockpit
    g.fillStyle = '#0369a1';
    g.fillRect(cx - 4, 18, 8, 7);
    g.fillStyle = '#7dd3fc';
    g.fillRect(cx - 3, 19, 6, 4);
    g.fillStyle = '#ffffff';
    g.fillRect(cx - 2, 19, 2, 2);

    g.fillStyle = '#1e293b';
    g.fillRect(cx - 9, 35, 5, 5);
    g.fillRect(cx + 4, 35, 5, 5);
  } else if (shipId === 'spectre') {
    // Spectre Phantom
    pxPoly(g, [[cx, 2], [cx + wingR + 1, 30], [cx + wingR - 3, 37], [cx + 6, 31], [cx, 37], [cx - 6, 31], [cx - wingL + 3, 37], [cx - wingL - 1, 30]], '#0f172a');
    pxPoly(g, [[cx, 5], [cx + wingR - 2, 29], [cx + wingR - 5, 33], [cx + 5, 29], [cx, 34], [cx - 5, 29], [cx - wingL + 5, 33], [cx - wingL + 2, 29]], '#334155');
    pxPoly(g, [[cx, 7], [cx + 7, 25], [cx, 31], [cx - 7, 25]], '#475569');
    pxPoly(g, [[cx - 2, 11], [cx - wingL + 2, 29], [cx - wingL + 4, 30], [cx - 1, 14]], '#10b981');
    pxPoly(g, [[cx + 2, 11], [cx + wingR - 2, 29], [cx + wingR - 4, 30], [cx + 1, 14]], '#10b981');
    pxPoly(g, [[cx, 12], [cx + 3, 21], [cx, 24], [cx - 3, 21]], '#059669');
    g.fillStyle = '#a7f3d0';
    g.fillRect(cx - 1, 15, 2, 5);
  } else if (shipId === 'valkyrie') {
    // Valkyrie Striker — pearl-white & magenta quad-wing energy lancer
    // Forward swept canards
    pxPoly(g, [[cx, 10], [cx + Math.round(wingR * 0.88), 16], [cx + Math.round(wingR * 0.7), 22], [cx - Math.round(wingL * 0.7), 22], [cx - Math.round(wingL * 0.88), 16]], '#a21caf');
    // Rear swept pulse wings
    pxPoly(g, [[cx, 18], [cx + wingR + 1, 31], [cx + wingR - 3, 36], [cx + 5, 31], [cx - 5, 31], [cx - wingL + 3, 36], [cx - wingL - 1, 31]], '#4a044e');
    pxPoly(g, [[cx, 19], [cx + wingR - 2, 30], [cx + wingR - 5, 33], [cx - wingL + 5, 33], [cx - wingL + 2, 30]], '#e879f9');
    // Wingtip pulse coils
    g.fillStyle = '#f0abfc';
    g.fillRect(cx - wingL - 1, 25, 3, 9);
    g.fillRect(cx + wingR - 2, 25, 3, 9);
    g.fillStyle = '#ffffff';
    g.fillRect(cx - wingL, 24, 1, 4);
    g.fillRect(cx + wingR - 1, 24, 1, 4);
    // Needle pearl-white fuselage
    pxPoly(g, [[cx, 2], [cx + 5, 16], [cx + 5, 37], [cx - 5, 37], [cx - 5, 16]], '#e2e8f0');
    pxPoly(g, [[cx, 3], [cx + 2, 16], [cx + 2, 35], [cx - 2, 35], [cx - 2, 16]], '#ffffff');
    // Magenta energy core & cyan visor
    g.fillStyle = '#c026d3';
    g.fillRect(cx - 3, 24, 6, 9);
    g.fillStyle = '#f5d0fe';
    g.fillRect(cx - 1, 25, 2, 6);
    g.fillStyle = '#0891b2';
    g.fillRect(cx - 3, 12, 6, 9);
    g.fillStyle = '#67e8f9';
    g.fillRect(cx - 2, 13, 4, 7);
    g.fillStyle = '#ffffff';
    g.fillRect(cx - 1, 14, 1, 4);
  } else {
    // Titan Dreadnought — colossal crimson & gold twin-prow battleship
    const bL = Math.round(wingL * 0.96);
    const bR = Math.round(wingR * 0.96);
    // Massive outer crimson armored sponsons
    pxPoly(g, [[cx - bL - 1, 9], [cx - 6, 6], [cx - 6, 38], [cx - bL, 35]], '#7f1d1d');
    pxPoly(g, [[cx + bR + 1, 9], [cx + 6, 6], [cx + 6, 38], [cx + bR, 35]], '#7f1d1d');
    g.fillStyle = '#dc2626';
    g.fillRect(cx - bL + 1, 11, bL - 8, 22);
    g.fillRect(cx + 7, 11, bR - 8, 22);
    // Gold trim & heavy dual prow rail barrels
    g.fillStyle = '#f59e0b';
    g.fillRect(cx - bL + 3, 5, 4, 8);
    g.fillRect(cx + bR - 7, 5, 4, 8);
    g.fillStyle = '#fef08a';
    g.fillRect(cx - bL + 4, 3, 2, 4);
    g.fillRect(cx + bR - 6, 3, 2, 4);
    g.fillStyle = '#fbbf24';
    g.fillRect(cx - bL + 2, 18, bL - 9, 3);
    g.fillRect(cx + 7, 18, bR - 9, 3);
    // Armored steel central command deck
    pxPoly(g, [[cx - 9, 10], [cx + 9, 10], [cx + 10, 38], [cx - 10, 38]], '#334155');
    pxPoly(g, [[cx - 7, 12], [cx + 7, 12], [cx + 7, 36], [cx - 7, 36]], '#64748b');
    g.fillStyle = '#f59e0b';
    g.fillRect(cx - 5, 14, 10, 4);
    // Command bridge viewport + reactor
    g.fillStyle = '#0ea5e9';
    g.fillRect(cx - 4, 20, 8, 5);
    g.fillStyle = '#bae6fd';
    g.fillRect(cx - 3, 21, 6, 2);
    g.fillStyle = '#f97316';
    g.fillRect(cx - 3, 28, 6, 5);
    g.fillStyle = '#fef08a';
    g.fillRect(cx - 2, 29, 4, 3);
  }

  return finish32BitSprite(c, '#08091a', bank === 0 ? -1 : bank);
}

function bakeScout32(): HTMLCanvasElement {
  const [c, g] = makeCanvas(28, 28);
  const cx = 14;
  pxPoly(g, [[cx, 24], [cx + 12, 9], [cx + 8, 4], [cx, 10], [cx - 8, 4], [cx - 12, 9]], '#7f1d1d');
  pxPoly(g, [[cx, 22], [cx + 9, 10], [cx + 6, 6], [cx, 11], [cx - 6, 6], [cx - 9, 10]], '#dc2626');
  pxPoly(g, [[cx, 19], [cx + 4, 11], [cx - 4, 11]], '#f87171');
  g.fillStyle = '#f59e0b';
  g.fillRect(cx - 2, 12, 4, 4);
  g.fillStyle = '#fef08a';
  g.fillRect(cx - 1, 13, 2, 2);
  g.fillStyle = '#475569';
  g.fillRect(cx - 11, 6, 3, 5);
  g.fillRect(cx + 8, 6, 3, 5);
  return finish32BitSprite(c);
}

function bakeInterceptor32(): HTMLCanvasElement {
  const [c, g] = makeCanvas(34, 34);
  const cx = 17;
  pxPoly(g, [[cx, 29], [cx + 6, 17], [cx + 15, 11], [cx + 13, 4], [cx + 5, 11], [cx - 5, 11], [cx - 13, 4], [cx - 15, 11], [cx - 6, 17]], '#581c87');
  pxPoly(g, [[cx, 27], [cx + 5, 17], [cx + 12, 11], [cx + 11, 6], [cx + 4, 12], [cx - 4, 12], [cx - 11, 6], [cx - 12, 11], [cx - 5, 17]], '#a855f7');
  pxPoly(g, [[cx, 25], [cx + 4, 14], [cx - 4, 14]], '#e11d48');
  g.fillStyle = '#fda4af';
  g.fillRect(cx - 1, 15, 2, 7);
  g.fillStyle = '#cbd5e1';
  g.fillRect(cx - 13, 10, 2, 8);
  g.fillRect(cx + 11, 10, 2, 8);
  g.fillStyle = '#fef08a';
  g.fillRect(cx - 2, 14, 4, 3);
  return finish32BitSprite(c);
}

function bakeFrigate32(): HTMLCanvasElement {
  const [c, g] = makeCanvas(56, 54);
  const cx = 28;
  g.fillStyle = '#334155';
  g.fillRect(cx - 24, 12, 10, 26);
  g.fillRect(cx + 14, 12, 10, 26);
  g.fillStyle = '#64748b';
  g.fillRect(cx - 22, 14, 6, 22);
  g.fillRect(cx + 16, 14, 6, 22);
  g.fillStyle = '#cbd5e1';
  g.fillRect(cx - 20, 37, 3, 9);
  g.fillRect(cx + 17, 37, 3, 9);

  pxPoly(g, [[cx - 15, 6], [cx + 15, 6], [cx + 17, 38], [cx + 9, 46], [cx - 9, 46], [cx - 17, 38]], '#334155');
  pxPoly(g, [[cx - 13, 8], [cx + 13, 8], [cx + 14, 36], [cx + 7, 43], [cx - 7, 43], [cx - 14, 36]], '#64748b');
  pxPoly(g, [[cx - 10, 11], [cx + 10, 11], [cx + 11, 33], [cx - 11, 33]], '#b91c1c');
  pxPoly(g, [[cx - 8, 13], [cx + 8, 13], [cx + 8, 30], [cx - 8, 30]], '#ef4444');
  g.fillStyle = '#1e293b';
  g.fillRect(cx - 13, 21, 26, 1);
  g.fillRect(cx - 13, 30, 26, 1);
  g.fillStyle = '#e2e8f0';
  g.fillRect(cx - 11, 9, 22, 2);

  g.fillStyle = '#334155';
  g.fillRect(cx - 6, 13, 12, 7);
  g.fillStyle = '#38bdf8';
  g.fillRect(cx - 4, 15, 8, 2);
  g.fillStyle = '#f97316';
  g.fillRect(cx - 4, 25, 8, 8);
  g.fillStyle = '#fef08a';
  g.fillRect(cx - 2, 27, 4, 4);
  return finish32BitSprite(c);
}

function bakeBattlecruiser32(): HTMLCanvasElement {
  const [c, g] = makeCanvas(300, 136);

  // Main multi-tier beveled steel battleship chassis
  pxPoly(g, [[56, 22], [216, 20], [286, 48], [286, 88], [216, 116], [56, 114], [44, 92], [44, 44]], '#1e293b');
  pxPoly(g, [[60, 26], [214, 24], [278, 50], [278, 86], [214, 112], [60, 110], [50, 90], [50, 46]], '#334155');
  pxPoly(g, [[66, 30], [210, 29], [268, 53], [268, 83], [210, 107], [66, 106]], '#475569');
  // Upper sunlit armor bevel
  pxPoly(g, [[68, 30], [208, 29], [264, 52], [204, 50], [68, 48]], '#64748b');
  pxPoly(g, [[70, 32], [206, 31], [254, 50], [204, 39], [70, 38]], '#94a3b8');

  // Heavy engine nacelles
  for (const ey of [26, 48, 70, 92]) {
    g.fillStyle = '#1e293b';
    g.fillRect(42, ey, 20, 18);
    g.fillStyle = '#64748b';
    g.fillRect(46, ey + 2, 14, 14);
    g.fillStyle = '#cbd5e1';
    g.fillRect(48, ey + 3, 10, 4);
  }

  // Deep armored panel seams, ribs, piping & rivets
  for (let x = 74; x <= 248; x += 24) {
    g.fillStyle = '#0f172a';
    g.fillRect(x, 30, 2, 76);
    g.fillStyle = '#94a3b8';
    g.fillRect(x + 2, 30, 1, 76);
    g.fillStyle = '#e2e8f0';
    g.fillRect(x + 6, 36, 2, 2);
    g.fillRect(x + 6, 98, 2, 2);
  }

  // Armored pipes along flanks
  g.fillStyle = '#94a3b8';
  g.fillRect(72, 46, 150, 3);
  g.fillRect(72, 87, 150, 3);

  // Raised multi-deck command superstructure
  g.fillStyle = '#1e293b';
  g.fillRect(100, 44, 104, 48);
  g.fillStyle = '#475569';
  g.fillRect(103, 47, 98, 42);
  g.fillStyle = '#64748b';
  g.fillRect(106, 49, 92, 16);
  g.fillStyle = '#cbd5e1';
  g.fillRect(108, 50, 88, 4);

  // Bridge tower with emerald & cyan command viewports
  g.fillStyle = '#1e293b';
  g.fillRect(122, 54, 42, 28);
  g.fillStyle = '#64748b';
  g.fillRect(125, 57, 36, 22);
  g.fillStyle = '#22c55e';
  g.fillRect(129, 61, 10, 5);
  g.fillStyle = '#38bdf8';
  g.fillRect(143, 61, 14, 5);
  g.fillStyle = '#fef08a';
  g.fillRect(129, 71, 28, 3);

  // Heavy twin dorsal deck gun turrets
  for (const tx of [186, 228]) {
    g.fillStyle = '#1e293b';
    g.fillRect(tx - 10, 58, 20, 20);
    g.fillStyle = '#64748b';
    g.fillRect(tx - 8, 60, 16, 16);
    g.fillStyle = '#cbd5e1';
    g.fillRect(tx - 6, 61, 12, 5);
    g.fillStyle = '#94a3b8';
    g.fillRect(tx + 8, 63, 18, 3);
    g.fillRect(tx + 8, 69, 18, 3);
  }

  // Runway beacon lights
  for (let x = 80; x <= 252; x += 28) {
    g.fillStyle = x % 56 === 0 ? '#facc15' : '#38bdf8';
    g.fillRect(x, 40, 5, 2);
    g.fillRect(x, 94, 5, 2);
  }

  return finish32BitSprite(c, '#060814');
}

/**
 * Pre-bakes a 6-frame scalloped 32-bit arcade fireball explosion sprite sheet
 * with dark outlines, Bayer-dithered heat gradients, and billowing smoke clouds.
 */
function bakeExplosionFrames(): HTMLCanvasElement[] {
  const frames: HTMLCanvasElement[] = [];
  const size = 48;
  const cx = size / 2;
  const cy = size / 2;

  const puffOffsets: [number, number, number][] = [
    [0, 0, 1.0],
    [-0.42, -0.3, 0.72],
    [0.44, -0.22, 0.68],
    [-0.32, 0.38, 0.66],
    [0.36, 0.34, 0.7],
    [0.05, -0.48, 0.56],
    [-0.08, 0.48, 0.54],
  ];

  const heatRamp: RGB[] = [
    hexToRgb('#270b0b'),
    hexToRgb('#7f1d1d'),
    hexToRgb('#dc2626'),
    hexToRgb('#f97316'),
    hexToRgb('#facc15'),
    hexToRgb('#fef9c3'),
    hexToRgb('#ffffff'),
  ];

  for (let f = 0; f < 6; f++) {
    const t = f / 5; // 0 = flash birth -> 1 = dissipating crimson smoke
    const [c, g] = makeCanvas(size, size);
    const img = g.createImageData(size, size);
    const maxR = (7 + t * 14);

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        let field = 0;
        for (const [ox, oy, sr] of puffOffsets) {
          const px = cx + ox * maxR * (0.65 + t * 0.65);
          const py = cy + oy * maxR * (0.65 + t * 0.65);
          const rr = maxR * sr * (1 - t * 0.25);
          const d = Math.hypot(x - px, y - py) / Math.max(1, rr);
          if (d < 1) {
            field = Math.max(field, 1 - d * d);
          }
        }
        // Hollow out center in final dissipating frames
        if (t > 0.58) {
          const cd = Math.hypot(x - cx, y - cy) / (maxR * (t - 0.5) * 1.45);
          if (cd < 1) field -= (1 - cd) * 0.9;
        }
        if (field <= 0.08) continue;

        const heat = Math.max(0, Math.min(0.99, field * (1.25 - t * 0.92)));
        const scaled = heat * (heatRamp.length - 1);
        const lo = Math.floor(scaled);
        const hi = Math.min(heatRamp.length - 1, lo + 1);
        const col = scaled - lo > (BAYER_4X4[y & 3][x & 3] + 0.5) / 16 ? heatRamp[hi] : heatRamp[lo];

        const idx = (y * size + x) * 4;
        img.data[idx] = col[0];
        img.data[idx + 1] = col[1];
        img.data[idx + 2] = col[2];
        img.data[idx + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
    frames.push(finish32BitSprite(c, '#160606'));
  }
  return frames;
}

function bakePixelStar32(): HTMLCanvasElement {
  const [c, g] = makeCanvas(16, 16);
  const cx = 8;
  const cy = 8;
  const pts: [number, number][] = [];
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? 6.4 : 2.8;
    const a = (i * Math.PI) / 5 - Math.PI / 2;
    pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
  }
  pxPoly(g, pts, '#d97706');
  const inner: [number, number][] = pts.map(([x, y]) => [cx + (x - cx) * 0.72, cy + (y - cy) * 0.72]);
  pxPoly(g, inner, '#facc15');
  g.fillStyle = '#ffffff';
  g.fillRect(cx - 1, cy - 2, 2, 2);
  return finish32BitSprite(c, '#451a03');
}

function bakeAstronaut32(): HTMLCanvasElement {
  const [c, g] = makeCanvas(18, 20);
  const cx = 9;
  g.fillStyle = '#94a3b8';
  g.fillRect(cx - 4, 7, 8, 6);
  g.fillStyle = '#f8fafc';
  g.fillRect(cx - 3, 2, 6, 5);
  g.fillStyle = '#f59e0b';
  g.fillRect(cx - 2, 3, 4, 3);
  g.fillStyle = '#fef9c3';
  g.fillRect(cx - 2, 3, 1, 1);
  g.fillStyle = '#e2e8f0';
  g.fillRect(cx - 3, 7, 6, 6);
  g.fillStyle = '#38bdf8';
  g.fillRect(cx - 1, 9, 2, 2);
  g.fillStyle = '#cbd5e1';
  g.fillRect(cx - 3, 13, 2, 4);
  g.fillRect(cx + 1, 13, 2, 4);
  g.fillStyle = '#f8fafc';
  g.fillRect(cx - 6, 5, 3, 2);
  g.fillRect(cx + 3, 5, 3, 2);
  return finish32BitSprite(c);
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

  private bgTiles: Record<StageTheme, HTMLCanvasElement>;
  private readonly shipFrames: Record<ShipId, { left: HTMLCanvasElement; center: HTMLCanvasElement; right: HTMLCanvasElement }>;
  private readonly scoutSprite: HTMLCanvasElement;
  private readonly interceptorSprite: HTMLCanvasElement;
  private readonly frigateSprite: HTMLCanvasElement;
  private readonly battlecruiserSprite: HTMLCanvasElement;
  private readonly asteroids: HTMLCanvasElement[];
  private readonly explosionFrames: HTMLCanvasElement[];
  private readonly galaxyBig: HTMLCanvasElement;
  private readonly galaxySmall: HTMLCanvasElement;
  private readonly starSprite: HTMLCanvasElement;
  private readonly astroSprite: HTMLCanvasElement;

  constructor() {
    this.buf = document.createElement('canvas');
    this.bctx = this.buf.getContext('2d')!;

    this.shipFrames = {
      vanguard: {
        left: bakePlayerShipFrame('vanguard', -1),
        center: bakePlayerShipFrame('vanguard', 0),
        right: bakePlayerShipFrame('vanguard', 1),
      },
      aegis: {
        left: bakePlayerShipFrame('aegis', -1),
        center: bakePlayerShipFrame('aegis', 0),
        right: bakePlayerShipFrame('aegis', 1),
      },
      spectre: {
        left: bakePlayerShipFrame('spectre', -1),
        center: bakePlayerShipFrame('spectre', 0),
        right: bakePlayerShipFrame('spectre', 1),
      },
      valkyrie: {
        left: bakePlayerShipFrame('valkyrie', -1),
        center: bakePlayerShipFrame('valkyrie', 0),
        right: bakePlayerShipFrame('valkyrie', 1),
      },
      titan: {
        left: bakePlayerShipFrame('titan', -1),
        center: bakePlayerShipFrame('titan', 0),
        right: bakePlayerShipFrame('titan', 1),
      },
    };
    this.scoutSprite = bakeScout32();
    this.interceptorSprite = bakeInterceptor32();
    this.frigateSprite = bakeFrigate32();
    this.battlecruiserSprite = bakeBattlecruiser32();
    this.asteroids = [
      bakeShadedAsteroid(14, false),
      bakeShadedAsteroid(20, true),
      bakeShadedAsteroid(26, false),
    ];
    this.explosionFrames = bakeExplosionFrames();
    this.galaxyBig = bakeSpiralGalaxy(52, '#fef9c3', '#c084fc', '#4f46e5');
    this.galaxySmall = bakeSpiralGalaxy(30, '#e0f2fe', '#38bdf8', '#312e81');
    this.starSprite = bakePixelStar32();
    this.astroSprite = bakeAstronaut32();

    this.bgTiles = {
      shipyard: bakeDitheredBackdrop(320, 380, 'shipyard'),
      asteroids: bakeDitheredBackdrop(320, 380, 'asteroids'),
      dreadnought: bakeDitheredBackdrop(320, 380, 'dreadnought'),
      solar: bakeDitheredBackdrop(320, 380, 'solar'),
      cryo: bakeDitheredBackdrop(320, 380, 'cryo'),
      singularity: bakeDitheredBackdrop(320, 380, 'singularity'),
    };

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
    const count = Math.round(this.bw * 0.44);
    for (let i = 0; i < count; i++) {
      this.bgStars.push({
        x: Math.random() * this.bw,
        y: Math.random() * this.bh,
        speed: 12 + Math.random() * 72,
        color: colors[i % colors.length],
        size: i % 11 === 0 ? 2 : 1,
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

    const allowShake = state.mode !== 'hangar' && state.screenShake > 0;
    const shakeX = allowShake ? Math.round((Math.random() - 0.5) * state.screenShake * 10) : 0;
    const shakeY = allowShake ? Math.round((Math.random() - 0.5) * state.screenShake * 10) : 0;

    g.save();
    g.translate(shakeX, shakeY);

    if (state.mode === 'hangar') {
      this.drawHangarShowcase(g, state);
    } else {
      this.drawBackground(g, state);
      for (const deck of state.decks) this.drawDeck(g, deck);
      for (const a of state.astronauts) this.drawAstronaut(g, a);
      for (const h of state.hazards) this.drawHazard(g, h);
      for (const e of state.enemies) if (e.onDeck) this.drawEnemy(g, e);

      for (const s of state.stars) {
        const p = this.worldToBuf(s.x, s.z);
        const bob = Math.round(Math.sin(s.age * 8) * 1.8);
        g.drawImage(this.starSprite, p.x - 8, p.y - 8 + bob);
      }

      for (const pk of state.pickups) this.drawPickup(g, pk);
      for (const e of state.enemies) if (!e.onDeck) this.drawEnemy(g, e);
      if (state.boss) this.drawBoss(g, state.boss);

      if (state.playerVisible && state.laserActive) {
        const pp = this.worldToBuf(state.playerX, state.playerZ);
        const pulse = Math.round(Math.sin(state.time * 48) * 3);
        g.fillStyle = 'rgba(14, 165, 233, 0.38)';
        g.fillRect(pp.x - 15 - pulse, 0, 30 + pulse * 2, pp.y - 12);
        g.fillStyle = '#38bdf8';
        g.fillRect(pp.x - 9 - Math.round(pulse / 2), 0, 18 + pulse, pp.y - 12);
        g.fillStyle = '#bae6fd';
        g.fillRect(pp.x - 5, 0, 10, pp.y - 12);
        g.fillStyle = '#ffffff';
        g.fillRect(pp.x - 2, 0, 4, pp.y - 12);
        g.drawImage(this.explosionFrames[0], pp.x - 18, pp.y - 32, 36, 36);
      }

      if (state.playerVisible) this.drawPlayer(g, state);
      for (const d of state.drones) this.drawDrone(g, d, state.time);

      this.drawProjectiles(g, state);
      if (state.lightningArcs.length > 0) this.drawLightningArcs(g, state.lightningArcs);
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

    // Subtle arcade scanlines
    ctx.fillStyle = 'rgba(0, 0, 0, 0.065)';
    for (let y = 0; y < height; y += 3) {
      ctx.fillRect(0, y, width, 1);
    }
    ctx.restore();
  }

  private drawBackground(g: CanvasRenderingContext2D, state: CanvasRenderState): void {
    const theme = state.stageTheme;
    const tile = this.bgTiles[theme];
    const scrollY = Math.round((state.scrollOffset * 10) % this.bh);
    g.drawImage(tile, 0, scrollY - this.bh, this.bw, this.bh);
    g.drawImage(tile, 0, scrollY, this.bw, this.bh);

    if (theme === 'shipyard') {
      const gy1 = Math.round(((state.scrollOffset * 4 + 52) % (this.bh + 180)) - 90);
      const gy2 = Math.round(((state.scrollOffset * 6 + 265) % (this.bh + 160)) - 70);
      g.drawImage(this.galaxyBig, Math.round(this.bw * 0.22) - 56, gy1);
      g.drawImage(this.galaxySmall, Math.round(this.bw * 0.78) - 34, gy2);
    }

    // Parallax twinkling starfield with classic 4-point arcade star glints
    for (const s of this.bgStars) {
      const y = (s.y + state.scrollOffset * s.speed * 0.36) % this.bh;
      const sx = Math.round(s.x);
      const sy = Math.round(y);
      const twinkle = Math.sin(state.time * 5.5 + s.twinkleOffset) > 0.65;
      g.fillStyle = s.color;
      g.fillRect(sx, sy, s.size, s.size);
      if (s.size === 2 && twinkle) {
        g.fillRect(sx - 2, sy, 6, 1);
        g.fillRect(sx, sy - 2, 1, 6);
      }
    }

    if (theme === 'shipyard') {
      const cycle = this.bh + 340;
      const baseY = Math.round(((state.scrollOffset * 20) % cycle) - 170);
      g.save();
      g.translate(Math.round(this.bw * 0.5), baseY);
      g.rotate(-0.44);
      // Animated 3-frame roaring orange/yellow battleship exhaust jets
      const jetPulse = Math.round(Math.sin(state.time * 26) * 7);
      for (const ey of [-36, -14, 8, 30]) {
        const len = 44 + jetPulse + (ey % 3 === 0 ? 6 : 0);
        pxPoly(g, [[-104, ey], [-104 - len, ey + 7], [-104, ey + 14]], '#ea580c');
        pxPoly(g, [[-104, ey + 2], [-104 - Math.round(len * 0.7), ey + 7], [-104, ey + 12]], '#facc15');
        pxPoly(g, [[-104, ey + 4], [-104 - Math.round(len * 0.38), ey + 7], [-104, ey + 10]], '#fef9c3');
      }
      g.drawImage(this.battlecruiserSprite, -150, -68);
      g.restore();
    } else if (theme === 'asteroids') {
      for (let i = 0; i < 11; i++) {
        const sprite = this.asteroids[i % this.asteroids.length];
        const ax = Math.round((i * 113 + 34) % this.bw);
        const ay = Math.round(((i * 78 + scrollY * (1.2 + (i % 3) * 0.5)) % (this.bh + 90)) - 45);
        g.drawImage(sprite, ax - Math.round(sprite.width / 2), ay - Math.round(sprite.height / 2));
      }
    } else if (theme === 'solar') {
      // Glowing solar collector rails & plasma flares flanking the corridor
      const rect = this.getPlayfieldRect(this.bw, this.bh);
      const step = 64;
      const off = Math.round((state.scrollOffset * 28) % step);
      for (let y = -step + off; y < this.bh + step; y += step) {
        g.fillStyle = '#451a03';
        g.fillRect(rect.left - 8, y, 24, step - 4);
        g.fillRect(rect.left + rect.width - 16, y, 24, step - 4);
        g.fillStyle = '#f97316';
        g.fillRect(rect.left + 8, y + 6, 5, step - 16);
        g.fillRect(rect.left + rect.width - 13, y + 6, 5, step - 16);
        g.fillStyle = '#fef08a';
        g.fillRect(rect.left + 10, y + 12, 2, step - 28);
        g.fillRect(rect.left + rect.width - 12, y + 12, 2, step - 28);
      }
    } else if (theme === 'cryo') {
      // Drifting frozen crystals & glacier fragments
      for (let i = 0; i < 10; i++) {
        const cx = Math.round((i * 127 + 28) % this.bw);
        const cy = Math.round(((i * 84 + scrollY * (1.1 + (i % 3) * 0.4)) % (this.bh + 80)) - 40);
        const r = 10 + (i % 3) * 5;
        pxPoly(g, [[cx, cy - r], [cx + r * 0.7, cy], [cx, cy + r], [cx - r * 0.7, cy]], '#0c4a6e');
        pxPoly(g, [[cx, cy - r + 2], [cx + r * 0.45, cy], [cx, cy + r - 3], [cx - r * 0.45, cy]], '#38bdf8');
        g.fillStyle = '#e0f2fe';
        g.fillRect(cx - 2, cy - Math.round(r * 0.5), 3, Math.round(r * 0.7));
      }
    } else if (theme === 'singularity') {
      // Deep quantum rift concentric pixel rings pulsing in background
      const midX = Math.round(this.bw / 2);
      const midY = Math.round(this.bh * 0.36);
      for (let r = 0; r < 4; r++) {
        const rad = ((r * 38 + state.time * 24) % 150) + 18;
        g.strokeStyle = r % 2 === 0 ? 'rgba(192, 132, 252, 0.32)' : 'rgba(250, 204, 21, 0.22)';
        g.lineWidth = 2;
        g.beginPath();
        g.arc(midX, midY, Math.round(rad), 0, Math.PI * 2);
        g.stroke();
      }
      g.drawImage(this.galaxyBig, midX - 58, midY - 58);
    } else {
      this.drawPixelDreadnoughtBg(g, state.scrollOffset);
    }
  }

  private drawPixelDreadnoughtBg(g: CanvasRenderingContext2D, scrollOffset: number): void {
    const rect = this.getPlayfieldRect(this.bw, this.bh);
    const tileH = 54;
    const offset = Math.round((scrollOffset * 32) % tileH);
    for (let y = -tileH + offset; y < this.bh + tileH; y += tileH) {
      g.fillStyle = '#121218';
      g.fillRect(rect.left + 6, y, rect.width - 12, tileH - 1);
      g.fillStyle = '#27272a';
      g.fillRect(rect.left + 8, y + 2, 36, tileH - 5);
      g.fillRect(rect.left + rect.width - 44, y + 2, 36, tileH - 5);
      g.fillStyle = '#52525b';
      g.fillRect(rect.left + 10, y + 4, 28, 5);
      g.fillRect(rect.left + rect.width - 38, y + 4, 28, 5);
      g.fillStyle = '#e11d48';
      g.fillRect(rect.left + 46, y, 3, tileH);
      g.fillRect(rect.left + rect.width - 49, y, 3, tileH);
      const mid = Math.round(this.bw / 2);
      g.fillStyle = '#09090b';
      g.fillRect(mid - 22, y + 17, 44, 18);
      g.fillStyle = '#ea580c';
      g.fillRect(mid - 20, y + 19, 40, 14);
      g.fillStyle = '#fde047';
      for (let gx = -16; gx <= 12; gx += 7) {
        g.fillRect(mid + gx, y + 21, 4, 10);
      }
    }
  }

  private drawHangarShowcase(g: CanvasRenderingContext2D, state: CanvasRenderState): void {
    const w = this.bw;
    const h = this.bh;
    const wide = window.innerWidth > 900;
    const cx = Math.round(wide ? w * 0.31 : w * 0.5);
    const padY = Math.round(h * 0.63);
    const cy = Math.round(padY - 40 + Math.sin(state.time * 2.2) * 4);

    // 1. Deep space backdrop visible through massive armored Hangar viewport
    const tile = this.bgTiles[state.stageTheme];
    g.drawImage(tile, 0, 0, w, h);
    g.drawImage(this.galaxyBig, Math.round(cx + 22), Math.round(h * 0.19));
    g.drawImage(this.galaxySmall, Math.round(cx - 120), Math.round(h * 0.25));

    for (const s of this.bgStars) {
      const sx = Math.round(s.x);
      const sy = Math.round(s.y);
      const twinkle = Math.sin(state.time * 4.2 + s.twinkleOffset) > 0.72;
      g.fillStyle = s.color;
      g.fillRect(sx, sy, s.size, s.size);
      if (s.size === 2 && twinkle) {
        g.fillRect(sx - 2, sy, 5, 1);
        g.fillRect(sx, sy - 2, 1, 5);
      }
    }

    // Slow drifting asteroid outside the bay viewport
    const ast = this.asteroids[0];
    const astX = Math.round(((cx - 110 + state.time * 4) % (w + 60)) - 30);
    g.drawImage(ast, astX, Math.round(h * 0.27));

    // 2. Armored Hangar Bay Architecture (Left/Right Walls, Ceiling, Perspective Floor)
    const wallTop = Math.round(h * 0.14);
    const floorY = Math.round(h * 0.56);
    const winL = Math.max(24, cx - 154);
    const winR = Math.min(w - 24, cx + 168);

    // Perspective Metallic Floor
    g.fillStyle = '#141b24';
    g.fillRect(0, floorY, w, h - floorY);
    // Horizontal floor plating bands with subtle perspective spacing
    const floorRows = [0, 8, 18, 31, 47, 67, 92, 122, 158];
    for (let i = 0; i < floorRows.length; i++) {
      const fy = floorY + floorRows[i];
      if (fy >= h) break;
      g.fillStyle = i % 2 === 0 ? '#1b2430' : '#161e29';
      g.fillRect(0, fy, w, (floorRows[i + 1] ?? h) - floorRows[i]);
      g.fillStyle = '#0c1118';
      g.fillRect(0, fy, w, 1);
      g.fillStyle = '#293545';
      g.fillRect(0, fy + 1, w, 1);
    }
    // Perspective floor radial guide seams
    g.strokeStyle = '#0d131b';
    g.lineWidth = 1;
    for (let s = -4; s <= 4; s++) {
      g.beginPath();
      g.moveTo(cx + s * 36, floorY);
      g.lineTo(cx + s * 115, h);
      g.stroke();
    }

    // Ceiling structure
    g.fillStyle = '#18202b';
    g.fillRect(0, 0, w, wallTop + 14);
    g.fillStyle = '#263241';
    g.fillRect(0, wallTop + 6, w, 8);
    g.fillStyle = '#47596f';
    g.fillRect(0, wallTop + 13, w, 2);
    g.fillStyle = '#0a0f16';
    g.fillRect(0, wallTop + 15, w, 2);

    // Angled bulkhead ceiling arches & glowing bay strip lights
    pxPoly(g, [[0, wallTop + 14], [winL + 36, wallTop + 14], [winL, wallTop + 44], [0, wallTop + 44]], '#202b38');
    pxPoly(g, [[w, wallTop + 14], [winR - 36, wallTop + 14], [winR, wallTop + 44], [w, wallTop + 44]], '#202b38');
    // Recessed ceiling light bars
    for (let lx = 26; lx < w - 30; lx += 56) {
      g.fillStyle = '#0c121a';
      g.fillRect(lx - 1, wallTop + 8, 28, 5);
      g.fillStyle = lx % 112 === 26 ? '#fbbf24' : '#38bdf8';
      g.fillRect(lx, wallTop + 9, 26, 3);
      g.fillStyle = '#ffffff';
      g.fillRect(lx + 3, wallTop + 10, 20, 1);
    }

    // Left & Right Armored Side Bulkheads
    // Left wall
    g.fillStyle = '#1c2532';
    g.fillRect(0, wallTop + 14, winL, floorY - wallTop - 14);
    g.fillStyle = '#2d3a4b';
    g.fillRect(winL - 10, wallTop + 14, 10, floorY - wallTop - 14);
    g.fillStyle = '#53667d';
    g.fillRect(winL - 2, wallTop + 14, 2, floorY - wallTop - 14);
    g.fillStyle = '#090d14';
    g.fillRect(winL, wallTop + 14, 2, floorY - wallTop - 14);

    // Right wall (sits behind right-side command panel on desktop)
    g.fillStyle = '#1c2532';
    g.fillRect(winR, wallTop + 14, w - winR, floorY - wallTop - 14);
    g.fillStyle = '#2d3a4b';
    g.fillRect(winR, wallTop + 14, 10, floorY - wallTop - 14);
    g.fillStyle = '#53667d';
    g.fillRect(winR, wallTop + 14, 2, floorY - wallTop - 14);
    g.fillStyle = '#090d14';
    g.fillRect(winR - 2, wallTop + 14, 2, floorY - wallTop - 14);

    // Armored window divider ribs (vertical mullions + horizontal frame bar)
    const midWindowY = wallTop + Math.round((floorY - wallTop) * 0.42);
    for (const pillarX of [cx - 88, cx + 88]) {
      g.fillStyle = '#1f2a38';
      g.fillRect(pillarX - 7, wallTop + 14, 14, floorY - wallTop - 14);
      g.fillStyle = '#334357';
      g.fillRect(pillarX - 5, wallTop + 14, 3, floorY - wallTop - 14);
      g.fillStyle = '#5b6f87';
      g.fillRect(pillarX - 5, wallTop + 14, 1, floorY - wallTop - 14);
      g.fillStyle = '#0b1017';
      g.fillRect(pillarX + 5, wallTop + 14, 2, floorY - wallTop - 14);
      // Rivets & blinking bay status LEDs on pillars
      for (let ry = wallTop + 26; ry < floorY - 12; ry += 22) {
        g.fillStyle = '#64748b';
        g.fillRect(pillarX - 3, ry, 2, 2);
        g.fillRect(pillarX + 2, ry, 2, 2);
      }
      const ledOn = Math.sin(state.time * 4 + pillarX) > 0;
      g.fillStyle = '#0b1017';
      g.fillRect(pillarX - 3, midWindowY - 4, 6, 8);
      g.fillStyle = ledOn ? '#22c55e' : '#14532d';
      g.fillRect(pillarX - 2, midWindowY - 3, 4, 3);
      g.fillStyle = !ledOn ? '#f59e0b' : '#78350f';
      g.fillRect(pillarX - 2, midWindowY + 1, 4, 2);
    }

    // Lower viewport armored sill & catwalk rail
    g.fillStyle = '#263242';
    g.fillRect(0, floorY - 10, w, 11);
    g.fillStyle = '#4c5f76';
    g.fillRect(0, floorY - 10, w, 2);
    g.fillStyle = '#0a0f16';
    g.fillRect(0, floorY, w, 2);
    // Catwalk guardrail posts
    g.fillStyle = '#38485c';
    g.fillRect(0, floorY - 18, w, 1);
    for (let px = 12; px < w; px += 18) {
      g.fillRect(px, floorY - 18, 2, 8);
    }

    // 3. Overhead Gantry Crane Beam with Yellow/Black Hazard Chevrons & Moving Hoist
    const craneY = wallTop + 28;
    const craneL = Math.max(8, cx - 156);
    const craneR = Math.min(w - 8, cx + 162);
    g.fillStyle = '#1e2733';
    g.fillRect(craneL, craneY, craneR - craneL, 11);
    g.fillStyle = '#3d4d61';
    g.fillRect(craneL, craneY, craneR - craneL, 2);
    g.fillStyle = '#0b0f17';
    g.fillRect(craneL, craneY + 10, craneR - craneL, 2);
    // Hazard stripes along gantry girder
    for (let hx = craneL + 4; hx < craneR - 10; hx += 12) {
      pxPoly(
        g,
        [[hx, craneY + 3], [hx + 6, craneY + 3], [hx + 3, craneY + 9], [hx - 3, craneY + 9]],
        '#d97706'
      );
    }
    // Gliding crane trolley & hoist cable
    const trolleyX = Math.round(cx - 48 + Math.sin(state.time * 0.45) * 32);
    g.fillStyle = '#334155';
    g.fillRect(trolleyX - 10, craneY + 2, 20, 12);
    g.fillStyle = '#64748b';
    g.fillRect(trolleyX - 9, craneY + 3, 18, 2);
    g.fillStyle = '#f59e0b';
    g.fillRect(trolleyX - 3, craneY + 6, 6, 4);
    g.fillStyle = '#94a3b8';
    g.fillRect(trolleyX, craneY + 14, 1, 16);
    g.fillStyle = '#cbd5e1';
    g.fillRect(trolleyX - 3, craneY + 30, 7, 3);
    g.fillRect(trolleyX - 2, craneY + 33, 2, 4);
    g.fillRect(trolleyX + 1, craneY + 33, 2, 4);

    // 4. Raised Armored Launch Pad Platform Beneath the Starfighter
    const padW = 104;
    const padH = 38;
    const padTop = padY - 12;
    const padBot = padY + padH - 12;

    // Pad cast shadow on hangar floor
    pxPoly(
      g,
      [
        [cx - padW - 6, padBot + 6],
        [cx + padW + 6, padBot + 6],
        [cx + padW - 10, padTop + 4],
        [cx - padW + 10, padTop + 4],
      ],
      'rgba(4, 7, 12, 0.72)'
    );

    // Pad outer beveled rim
    pxPoly(
      g,
      [
        [cx - padW + 14, padTop],
        [cx + padW - 14, padTop],
        [cx + padW, padBot],
        [cx - padW, padBot],
      ],
      '#334155'
    );
    // Pad front 3D lip
    g.fillStyle = '#1b2430';
    g.fillRect(cx - padW, padBot, padW * 2, 8);
    g.fillStyle = '#090d14';
    g.fillRect(cx - padW, padBot + 8, padW * 2, 2);
    // Hazard stripes on front lip of launch pad
    for (let sx = cx - padW + 6; sx < cx + padW - 10; sx += 14) {
      pxPoly(
        g,
        [[sx, padBot + 1], [sx + 7, padBot + 1], [sx + 4, padBot + 7], [sx - 3, padBot + 7]],
        '#eab308'
      );
    }

    // Pad inner recessed grated deck
    pxPoly(
      g,
      [
        [cx - padW + 22, padTop + 4],
        [cx + padW - 22, padTop + 4],
        [cx + padW - 10, padBot - 4],
        [cx - padW + 10, padBot - 4],
      ],
      '#151e28'
    );
    // Deck grid grating lines
    g.fillStyle = '#233040';
    for (let gy = padTop + 8; gy < padBot - 5; gy += 5) {
      const t = (gy - padTop) / Math.max(1, padBot - padTop);
      const half = Math.round(padW - 22 + t * 11);
      g.fillRect(cx - half, gy, half * 2, 1);
    }
    // Glowing amber runway corner strips on pad
    const glowPulse = 0.55 + Math.sin(state.time * 4.5) * 0.25;
    g.fillStyle = `rgba(245, 158, 11, ${glowPulse.toFixed(2)})`;
    g.fillRect(cx - padW + 24, padTop + 5, 14, 2);
    g.fillRect(cx + padW - 38, padTop + 5, 14, 2);
    g.fillRect(cx - padW + 14, padBot - 7, 16, 2);
    g.fillRect(cx + padW - 30, padBot - 7, 16, 2);

    // 5. Dual Articulated Robotic Maintenance Arms Flanking the Launch Pad
    const armSway = Math.round(Math.sin(state.time * 1.4) * 3);
    for (const side of [-1, 1] as const) {
      const baseX = cx + side * (padW - 4);
      const baseY = padBot - 2;
      // Pedestal
      g.fillStyle = '#293545';
      g.fillRect(baseX - 8, baseY - 12, 16, 16);
      g.fillStyle = '#52657c';
      g.fillRect(baseX - 7, baseY - 11, 14, 2);
      g.fillStyle = '#0c1118';
      g.fillRect(baseX - 8, baseY + 4, 16, 2);

      // Lower strut -> elbow -> upper strut -> service claw
      const elbowX = baseX + side * 8;
      const elbowY = baseY - 34 + armSway;
      const tipX = baseX - side * 14;
      const tipY = baseY - 50 - armSway;

      g.strokeStyle = '#0b1018';
      g.lineWidth = 6;
      g.beginPath();
      g.moveTo(baseX, baseY - 10);
      g.lineTo(elbowX, elbowY);
      g.lineTo(tipX, tipY);
      g.stroke();

      g.strokeStyle = '#64748b';
      g.lineWidth = 4;
      g.beginPath();
      g.moveTo(baseX, baseY - 10);
      g.lineTo(elbowX, elbowY);
      g.lineTo(tipX, tipY);
      g.stroke();

      // Amber servo joint + green laser scanner tip
      g.fillStyle = '#f59e0b';
      g.fillRect(elbowX - 2, elbowY - 2, 5, 5);
      g.fillStyle = '#22c55e';
      g.fillRect(tipX - 2, tipY - 2, 4, 4);
    }

    // 6. Ship Shadow & Thruster Reflection on Pad
    const colA =
      state.shipId === 'aegis'
        ? '#f59e0b'
        : state.shipId === 'spectre'
          ? '#10b981'
          : state.shipId === 'valkyrie'
            ? '#e879f9'
            : state.shipId === 'titan'
              ? '#ef4444'
              : '#0ea5e9';
    const colB =
      state.shipId === 'aegis'
        ? '#fef08a'
        : state.shipId === 'spectre'
          ? '#a7f3d0'
          : state.shipId === 'valkyrie'
            ? '#fdf4ff'
            : state.shipId === 'titan'
              ? '#fde047'
              : '#bae6fd';
    g.fillStyle = 'rgba(4, 8, 14, 0.65)';
    g.fillRect(cx - 34, padY + 2, 68, 14);
    g.fillStyle =
      state.shipId === 'aegis'
        ? 'rgba(245, 158, 11, 0.28)'
        : state.shipId === 'spectre'
          ? 'rgba(16, 185, 129, 0.28)'
          : state.shipId === 'valkyrie'
            ? 'rgba(232, 121, 249, 0.3)'
            : state.shipId === 'titan'
              ? 'rgba(239, 68, 68, 0.3)'
              : 'rgba(56, 189, 248, 0.28)';
    g.fillRect(cx - 24, padY + 12, 48, 8);

    // 7. Hovering 32-Bit Starfighter Sprite + Twin Animated Thrusters
    const frameKey = Math.sin(state.time * 1.1) > 0.55 ? 'right' : Math.sin(state.time * 1.1) < -0.55 ? 'left' : 'center';
    const sprite = this.shipFrames[state.shipId][frameKey];
    const scale = 3;
    const sw = sprite.width * scale;
    const sh = sprite.height * scale;

    const flameH = 20 + Math.round(Math.sin(state.time * 32) * 7);
    for (const off of [-14, 14]) {
      pxPoly(g, [[cx + off - 6, cy + 44], [cx + off, cy + 44 + flameH], [cx + off + 6, cy + 44]], colA);
      pxPoly(g, [[cx + off - 3, cy + 44], [cx + off, cy + 44 + Math.round(flameH * 0.65)], [cx + off + 3, cy + 44]], colB);
    }

    // 7a. Back-arc equipped Wingman Drones orbiting behind the parked starfighter
    const droneCount = state.drones.length;
    const drawHangarDrones = (frontPass: boolean) => {
      for (let i = 0; i < droneCount; i++) {
        const d = state.drones[i];
        const a = state.time * 1.35 + (droneCount > 1 ? (i / droneCount) * Math.PI * 2 : 0.35);
        const isFront = Math.sin(a) >= 0;
        if (isFront !== frontPass) continue;
        const dx = Math.round(cx + Math.cos(a) * 74);
        const dy = Math.round(cy + Math.sin(a) * 22);
        this.drawDroneAt(g, d.id, dx, dy, true, 0, state.time, 2);
      }
    };
    if (droneCount > 0) drawHangarDrones(false);

    g.drawImage(sprite, Math.round(cx - sw / 2), Math.round(cy - sh / 2), sw, sh);

    // 7b. Front-arc equipped Wingman Drones orbiting in front of the parked starfighter
    if (droneCount > 0) drawHangarDrones(true);

    // 8. Saturn Tactical Amber Corner Targeting Brackets + Crosshair Ticks
    const bx = 76;
    const by = 66;
    g.fillStyle = '#090d14';
    // Dark outline behind brackets for razor-sharp contrast
    g.fillRect(cx - bx - 1, cy - by - 1, 18, 4);
    g.fillRect(cx - bx - 1, cy - by - 1, 4, 18);
    g.fillRect(cx + bx - 17, cy - by - 1, 18, 4);
    g.fillRect(cx + bx - 3, cy - by - 1, 4, 18);
    g.fillRect(cx - bx - 1, cy + by - 3, 18, 4);
    g.fillRect(cx - bx - 1, cy + by - 17, 4, 18);
    g.fillRect(cx + bx - 17, cy + by - 3, 18, 4);
    g.fillRect(cx + bx - 3, cy + by - 17, 4, 18);

    g.fillStyle = '#f59e0b';
    g.fillRect(cx - bx, cy - by, 16, 2);
    g.fillRect(cx - bx, cy - by, 2, 16);
    g.fillRect(cx + bx - 16, cy - by, 16, 2);
    g.fillRect(cx + bx - 2, cy - by, 2, 16);
    g.fillRect(cx - bx, cy + by - 2, 16, 2);
    g.fillRect(cx - bx, cy + by - 16, 2, 16);
    g.fillRect(cx + bx - 16, cy + by - 2, 16, 2);
    g.fillRect(cx + bx - 2, cy + by - 16, 2, 16);

    // Mid-edge tactical crosshair ticks
    g.fillStyle = '#fbbf24';
    g.fillRect(cx - 5, cy - by, 10, 1);
    g.fillRect(cx, cy - by - 4, 1, 9);
    g.fillRect(cx - 5, cy + by - 1, 10, 1);
    g.fillRect(cx, cy + by - 5, 1, 9);
    g.fillRect(cx - bx - 4, cy, 9, 1);
    g.fillRect(cx + bx - 5, cy, 9, 1);
  }

  private drawPlayer(g: CanvasRenderingContext2D, state: CanvasRenderState): void {
    const p = this.worldToBuf(state.playerX, state.playerZ);
    const frames = this.shipFrames[state.shipId];
    const sprite = state.playerVx < -3.5 ? frames.left : state.playerVx > 3.5 ? frames.right : frames.center;

    // Afterburner Dash ghost trail afterimages
    if (state.dashActive && state.playerTrail.length > 0) {
      g.save();
      for (let i = 0; i < state.playerTrail.length; i++) {
        const tp = this.worldToBuf(state.playerTrail[i].x, state.playerTrail[i].z);
        g.globalAlpha = ((i + 1) / (state.playerTrail.length + 1)) * 0.45;
        g.drawImage(sprite, Math.round(tp.x - sprite.width / 2), Math.round(tp.y - sprite.height / 2));
      }
      g.restore();
    }

    // Fiery muzzle blast on main shot
    if (state.muzzleFlash > 0.1) {
      const mh = Math.round(14 * state.muzzleFlash);
      pxPoly(g, [[p.x - 6, p.y - 18], [p.x, p.y - 20 - mh], [p.x + 6, p.y - 18]], '#f97316');
      pxPoly(g, [[p.x - 3, p.y - 18], [p.x, p.y - 19 - Math.round(mh * 0.72)], [p.x + 3, p.y - 18]], '#fef08a');
    }

    // Roaring multi-tone pixel exhaust flames (surging cyan-white during Afterburner Dash!)
    const dashBoost = state.dashActive ? 14 : 0;
    const flameH = 10 + dashBoost + Math.round(Math.random() * 6 + (state.playerVz < -1 ? 6 : 0));
    const colA = state.dashActive
      ? '#38bdf8'
      : state.shipId === 'aegis'
        ? '#f59e0b'
        : state.shipId === 'spectre'
          ? '#10b981'
          : state.shipId === 'valkyrie'
            ? '#e879f9'
            : state.shipId === 'titan'
              ? '#ef4444'
              : '#0284c7';
    const colB = state.dashActive
      ? '#ffffff'
      : state.shipId === 'aegis'
        ? '#fef08a'
        : state.shipId === 'spectre'
          ? '#6ee7b7'
          : state.shipId === 'valkyrie'
            ? '#fdf4ff'
            : state.shipId === 'titan'
              ? '#fde047'
              : '#bae6fd';
    for (const ox of [-5, 5]) {
      pxPoly(g, [[p.x + ox - 3, p.y + 18], [p.x + ox, p.y + 18 + flameH], [p.x + ox + 3, p.y + 18]], colA);
      pxPoly(g, [[p.x + ox - 1, p.y + 18], [p.x + ox, p.y + 18 + Math.round(flameH * 0.62)], [p.x + ox + 1, p.y + 18]], colB);
    }

    g.drawImage(sprite, Math.round(p.x - sprite.width / 2), Math.round(p.y - sprite.height / 2));

    if (state.dashActive) {
      g.strokeStyle = '#67e8f9';
      g.lineWidth = 2;
      g.beginPath();
      g.arc(p.x, p.y, 24, 0, Math.PI * 2);
      g.stroke();
    }

    if (state.shieldRatio > 0) {
      g.strokeStyle = '#38bdf8';
      g.lineWidth = 2;
      g.beginPath();
      g.arc(p.x, p.y, 26, 0, Math.PI * 2);
      g.stroke();
      g.fillStyle = 'rgba(56, 189, 248, 0.16)';
      g.fill();
    }
  }

  private drawDrone(g: CanvasRenderingContext2D, d: CanvasDroneView, time: number): void {
    const p = this.worldToBuf(d.x, d.z);
    this.drawDroneAt(g, d.id, p.x, p.y, d.ready, d.flash, time, 1);
  }

  private drawDroneAt(
    g: CanvasRenderingContext2D,
    id: CanvasDroneView['id'],
    x: number,
    y: number,
    ready: boolean,
    flash: number,
    time: number,
    scale: number
  ): void {
    const s = scale;
    const pulse = Math.sin(time * 9) * 0.5 + 0.5;

    // Subtle field ring under drone
    if (id === 'aegis') {
      const ringR = Math.round((ready ? 11 : 8) * s);
      g.save();
      if (!ready) g.setLineDash([2 * s, 2 * s]);
      g.strokeStyle =
        flash > 0.2
          ? '#ffffff'
          : ready
            ? `rgba(56, 189, 248, ${(0.55 + pulse * 0.35).toFixed(2)})`
            : 'rgba(56, 189, 248, 0.25)';
      g.lineWidth = Math.max(1, Math.round(1.5 * s));
      g.beginPath();
      g.arc(x, y, ringR, 0, Math.PI * 2);
      g.stroke();
      if (ready) {
        g.fillStyle = flash > 0.2 ? 'rgba(186, 230, 253, 0.35)' : 'rgba(56, 189, 248, 0.12)';
        g.fill();
      }
      g.restore();

      // Armored hex-octagonal shield emitter pod
      g.fillStyle = '#090d16';
      g.fillRect(x - 6 * s, y - 5 * s, 12 * s, 10 * s);
      g.fillRect(x - 4 * s, y - 7 * s, 8 * s, 14 * s);
      g.fillStyle = '#cbd5e1';
      g.fillRect(x - 5 * s, y - 4 * s, 10 * s, 8 * s);
      g.fillRect(x - 3 * s, y - 6 * s, 6 * s, 12 * s);
      g.fillStyle = '#0284c7';
      g.fillRect(x - 4 * s, y - 3 * s, 8 * s, 6 * s);
      g.fillStyle = flash > 0.2 ? '#ffffff' : ready ? '#7dd3fc' : '#334155';
      g.fillRect(x - 2 * s, y - 2 * s, 4 * s, 4 * s);
    } else if (id === 'flak') {
      // Swept orange/gunmetal twin-barrel interceptor gunpod
      g.fillStyle = '#090d16';
      g.fillRect(x - 7 * s, y - 2 * s, 14 * s, 7 * s);
      g.fillRect(x - 4 * s, y - 7 * s, 8 * s, 12 * s);
      // Twin forward barrels
      g.fillStyle = '#e2e8f0';
      g.fillRect(x - 3 * s, y - 7 * s, 2 * s, 5 * s);
      g.fillRect(x + 1 * s, y - 7 * s, 2 * s, 5 * s);
      // Swept wings
      g.fillStyle = '#64748b';
      g.fillRect(x - 6 * s, y - 1 * s, 12 * s, 5 * s);
      g.fillStyle = '#ea580c';
      g.fillRect(x - 4 * s, y - 3 * s, 8 * s, 6 * s);
      g.fillStyle = flash > 0.2 ? '#ffffff' : '#fbbf24';
      g.fillRect(x - 2 * s, y - 2 * s, 4 * s, 3 * s);
      // Muzzle flash on shot
      if (flash > 0.35) {
        g.fillStyle = '#fef08a';
        g.fillRect(x - 4 * s, y - 10 * s, 3 * s, 3 * s);
        g.fillRect(x + 1 * s, y - 10 * s, 3 * s, 3 * s);
      }
      // Micro engine glow
      g.fillStyle = '#f97316';
      g.fillRect(x - 1 * s, y + 4 * s, 2 * s, (2 + (Math.floor(time * 24) % 2)) * s);
    } else {
      // Salvage Collector: golden magnet attractor saucer
      const ringR = Math.round((9 + pulse * 2.5) * s);
      g.strokeStyle = flash > 0.2 ? '#ffffff' : 'rgba(250, 204, 21, 0.45)';
      g.lineWidth = Math.max(1, s);
      g.beginPath();
      g.arc(x, y, ringR, 0, Math.PI * 2);
      g.stroke();

      g.fillStyle = '#090d16';
      g.fillRect(x - 6 * s, y - 5 * s, 12 * s, 10 * s);
      g.fillStyle = '#475569';
      g.fillRect(x - 5 * s, y - 4 * s, 10 * s, 8 * s);
      // Golden magnet prongs
      g.fillStyle = '#f59e0b';
      g.fillRect(x - 5 * s, y - 6 * s, 3 * s, 6 * s);
      g.fillRect(x + 2 * s, y - 6 * s, 3 * s, 6 * s);
      g.fillStyle = '#fef08a';
      g.fillRect(x - 5 * s, y - 6 * s, 3 * s, 2 * s);
      g.fillRect(x + 2 * s, y - 6 * s, 3 * s, 2 * s);
      // Core crystal
      g.fillStyle = flash > 0.2 ? '#ffffff' : '#facc15';
      g.fillRect(x - 2 * s, y - 1 * s, 4 * s, 4 * s);
    }
  }

  private drawEnemy(g: CanvasRenderingContext2D, e: CanvasEnemyView): void {
    const p = this.worldToBuf(e.x, e.z);

    if (e.kind === 'turret') {
      g.fillStyle = '#08091a';
      g.fillRect(p.x - 14, p.y - 14, 28, 28);
      g.fillStyle = '#475569';
      g.fillRect(p.x - 12, p.y - 12, 24, 24);
      g.fillStyle = e.hitFlash > 0 ? '#ffffff' : '#94a3b8';
      g.fillRect(p.x - 10, p.y - 10, 20, 20);
      g.fillStyle = '#dc2626';
      g.fillRect(p.x - 6, p.y - 6, 12, 12);
      g.fillStyle = '#fde047';
      g.fillRect(p.x - 2, p.y - 2, 4, 4);

      const dx = Math.sin(e.aimAngle);
      const dy = Math.cos(e.aimAngle);
      const perpX = -dy * 3;
      const perpY = dx * 3;
      g.strokeStyle = '#08091a';
      g.lineWidth = 5;
      g.beginPath();
      g.moveTo(p.x + perpX, p.y + perpY);
      g.lineTo(p.x + perpX + dx * 14, p.y + perpY + dy * 14);
      g.moveTo(p.x - perpX, p.y - perpY);
      g.lineTo(p.x - perpX + dx * 14, p.y - perpY + dy * 14);
      g.stroke();
      g.strokeStyle = '#e2e8f0';
      g.lineWidth = 2;
      g.stroke();
    } else if (e.kind === 'mine') {
      const pulse = Math.round(Math.sin(e.age * 10) * 1.5);
      g.fillStyle = '#cbd5e1';
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + e.age * 1.6;
        g.fillRect(Math.round(p.x + Math.cos(a) * 11) - 1, Math.round(p.y + Math.sin(a) * 11) - 1, 3, 3);
      }
      g.fillStyle = '#08091a';
      this.fillPixelCircle(g, p.x, p.y, 10 + pulse);
      g.fillStyle = '#475569';
      this.fillPixelCircle(g, p.x, p.y, 9 + pulse);
      g.fillStyle = e.hitFlash > 0 ? '#ffffff' : '#ef4444';
      this.fillPixelCircle(g, p.x, p.y, 5);
      g.fillStyle = '#fef08a';
      g.fillRect(p.x - 1, p.y - 1, 3, 3);
    } else if (e.kind === 'sniper') {
      // Sleek violet-crimson Rail Sniper dart with glowing barrel spine
      g.fillStyle = '#08091a';
      pxPoly(g, [[p.x, p.y + 18], [p.x - 13, p.y - 10], [p.x, p.y - 15], [p.x + 13, p.y - 10]], '#08091a');
      pxPoly(g, [[p.x, p.y + 16], [p.x - 11, p.y - 9], [p.x, p.y - 13], [p.x + 11, p.y - 9]], e.hitFlash > 0 ? '#ffffff' : '#6d28d9');
      g.fillStyle = '#cbd5e1';
      g.fillRect(p.x - 3, p.y - 11, 6, 22);
      g.fillStyle = '#f43f5e';
      g.fillRect(p.x - 1, p.y - 8, 2, 22);
      g.fillStyle = '#fef08a';
      g.fillRect(p.x - 2, p.y + 12, 4, 4);
    } else if (e.kind === 'shielded') {
      // Heavy bronze-steel Aegis Cruiser with glowing cyan energy ring
      g.strokeStyle = 'rgba(56, 189, 248, 0.72)';
      g.lineWidth = 2;
      g.beginPath();
      g.arc(p.x, p.y, 20 + Math.round(Math.sin(e.age * 8) * 1.5), 0, Math.PI * 2);
      g.stroke();
      g.fillStyle = '#08091a';
      g.fillRect(p.x - 16, p.y - 14, 32, 28);
      g.fillStyle = e.hitFlash > 0 ? '#ffffff' : '#b45309';
      g.fillRect(p.x - 14, p.y - 12, 28, 24);
      g.fillStyle = '#94a3b8';
      g.fillRect(p.x - 10, p.y - 10, 20, 18);
      g.fillStyle = '#fb923c';
      g.fillRect(p.x - 4, p.y - 4, 8, 8);
      g.fillStyle = '#fef08a';
      g.fillRect(p.x - 2, p.y - 2, 4, 4);
    } else if (e.kind === 'carrier') {
      // Wide twin-bay violet/steel Drone Carrier
      g.fillStyle = '#08091a';
      g.fillRect(p.x - 24, p.y - 16, 48, 32);
      g.fillStyle = e.hitFlash > 0 ? '#ffffff' : '#475569';
      g.fillRect(p.x - 22, p.y - 14, 44, 28);
      g.fillStyle = '#6d28d9';
      g.fillRect(p.x - 21, p.y - 12, 12, 24);
      g.fillRect(p.x + 9, p.y - 12, 12, 24);
      g.fillStyle = '#fde047';
      g.fillRect(p.x - 19, p.y + 8, 8, 4);
      g.fillRect(p.x + 11, p.y + 8, 8, 4);
      g.fillStyle = '#cbd5e1';
      g.fillRect(p.x - 7, p.y - 8, 14, 14);
      g.fillStyle = '#f97316';
      g.fillRect(p.x - 4, p.y - 3, 8, 3);
    } else if (e.kind === 'kamikaze') {
      // Darting crimson-orange Kamikaze Swarmer with red lock-on dive telegraph
      if (e.diveTelegraph && e.diveTargetX !== undefined && e.diveTargetZ !== undefined) {
        const tp = this.worldToBuf(e.diveTargetX, e.diveTargetZ);
        const blink = Math.floor(e.age * 24) % 2 === 0;
        g.strokeStyle = blink ? '#ef4444' : '#facc15';
        g.lineWidth = blink ? 2 : 1;
        g.beginPath();
        g.moveTo(p.x, p.y);
        g.lineTo(tp.x, tp.y);
        g.stroke();
      }
      pxPoly(g, [[p.x, p.y + 15], [p.x - 10, p.y - 8], [p.x, p.y - 4], [p.x + 10, p.y - 8]], '#08091a');
      pxPoly(g, [[p.x, p.y + 13], [p.x - 8, p.y - 6], [p.x, p.y - 3], [p.x + 8, p.y - 6]], e.hitFlash > 0 ? '#ffffff' : '#ef4444');
      pxPoly(g, [[p.x, p.y + 10], [p.x - 4, p.y - 2], [p.x + 4, p.y - 2]], '#f97316');
      g.fillStyle = '#fef08a';
      g.fillRect(p.x - 2, p.y - 1, 4, 5);
    } else if (e.kind === 'beamCruiser') {
      // Violet armored Beam Cruiser with vertical telegraph corridor & firing laser!
      if (e.beamState === 'telegraph') {
        const blink = Math.floor(e.age * 20) % 2 === 0;
        g.fillStyle = blink ? 'rgba(217, 70, 239, 0.28)' : 'rgba(217, 70, 239, 0.12)';
        g.fillRect(p.x - 10, p.y + 14, 20, this.bh - p.y);
        g.fillStyle = blink ? '#f0abfc' : '#a855f7';
        g.fillRect(p.x - 1, p.y + 14, 2, this.bh - p.y);
      } else if (e.beamState === 'firing') {
        g.fillStyle = 'rgba(192, 38, 211, 0.45)';
        g.fillRect(p.x - 12, p.y + 14, 24, this.bh - p.y);
        g.fillStyle = '#e879f9';
        g.fillRect(p.x - 7, p.y + 14, 14, this.bh - p.y);
        g.fillStyle = '#ffffff';
        g.fillRect(p.x - 3, p.y + 14, 6, this.bh - p.y);
      }
      g.fillStyle = '#08091a';
      g.fillRect(p.x - 18, p.y - 14, 36, 28);
      g.fillStyle = e.hitFlash > 0 ? '#ffffff' : '#581c87';
      g.fillRect(p.x - 16, p.y - 12, 32, 24);
      g.fillStyle = '#a855f7';
      g.fillRect(p.x - 13, p.y - 9, 26, 16);
      g.fillStyle = '#cbd5e1';
      g.fillRect(p.x - 16, p.y - 6, 6, 18);
      g.fillRect(p.x + 10, p.y - 6, 6, 18);
      g.fillStyle = e.beamState === 'firing' ? '#ffffff' : '#f0abfc';
      g.fillRect(p.x - 5, p.y + 5, 10, 10);
    } else if (e.kind === 'splitter') {
      // Spinning emerald hex-core Splitter Drone
      g.save();
      g.translate(p.x, p.y);
      g.rotate(e.age * 2.4);
      const pts: [number, number][] = [];
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        pts.push([Math.round(Math.cos(a) * 14), Math.round(Math.sin(a) * 14)]);
      }
      pxPoly(g, pts, '#08091a');
      const inner: [number, number][] = pts.map(([x, y]) => [Math.round(x * 0.8), Math.round(y * 0.8)]);
      pxPoly(g, inner, e.hitFlash > 0 ? '#ffffff' : '#059669');
      g.fillStyle = '#34d399';
      g.fillRect(-5, -5, 10, 10);
      g.fillStyle = '#ecfdf5';
      g.fillRect(-2, -2, 4, 4);
      g.restore();
    } else if (e.kind === 'bomber') {
      // Translucent cloaking Stealth Delta Bomber
      g.save();
      g.globalAlpha = Math.max(0.24, Math.min(1, e.cloakAlpha ?? 1));
      pxPoly(g, [[p.x, p.y + 15], [p.x - 19, p.y - 8], [p.x - 6, p.y - 14], [p.x + 6, p.y - 14], [p.x + 19, p.y - 8]], '#08091a');
      pxPoly(g, [[p.x, p.y + 12], [p.x - 16, p.y - 7], [p.x - 5, p.y - 12], [p.x + 5, p.y - 12], [p.x + 16, p.y - 7]], e.hitFlash > 0 ? '#ffffff' : '#312e81');
      pxPoly(g, [[p.x, p.y + 8], [p.x - 10, p.y - 5], [p.x + 10, p.y - 5]], '#6366f1');
      g.fillStyle = '#38bdf8';
      g.fillRect(p.x - 4, p.y - 3, 8, 4);
      g.fillStyle = '#f43f5e';
      g.fillRect(p.x - 11, p.y - 6, 3, 3);
      g.fillRect(p.x + 8, p.y - 6, 3, 3);
      g.restore();
    } else if (e.kind === 'cargo') {
      // Gleaming Golden Supply Convoy Freighter
      const dir = e.vx >= 0 ? 1 : -1;
      g.fillStyle = '#08091a';
      g.fillRect(p.x - 22, p.y - 12, 44, 24);
      g.fillStyle = e.hitFlash > 0 ? '#ffffff' : '#b45309';
      g.fillRect(p.x - 20, p.y - 10, 40, 20);
      g.fillStyle = '#facc15';
      g.fillRect(p.x - 16, p.y - 8, 32, 16);
      g.fillStyle = '#fef9c3';
      g.fillRect(p.x - 12, p.y - 6, 10, 5);
      g.fillRect(p.x + 2, p.y - 6, 10, 5);
      // Glowing cargo beacon & exhaust
      g.fillStyle = '#38bdf8';
      g.fillRect(dir > 0 ? p.x + 12 : p.x - 17, p.y - 4, 5, 8);
      g.fillStyle = '#f97316';
      g.fillRect(dir > 0 ? p.x - 26 : p.x + 20, p.y - 4, 6, 8);
    } else if (e.kind === 'miniboss') {
      // Crimson & Gold Swept-Wing Sector Ace Mini-Boss with animated halo
      g.strokeStyle = 'rgba(250, 204, 21, 0.55)';
      g.lineWidth = 2;
      g.beginPath();
      g.arc(p.x, p.y, 32 + Math.round(Math.sin(e.age * 8) * 2), 0, Math.PI * 2);
      g.stroke();
      pxPoly(g, [
        [p.x, p.y + 28],
        [p.x - 36, p.y - 4],
        [p.x - 28, p.y - 22],
        [p.x - 10, p.y - 14],
        [p.x + 10, p.y - 14],
        [p.x + 28, p.y - 22],
        [p.x + 36, p.y - 4],
      ], '#08091a');
      pxPoly(g, [
        [p.x, p.y + 25],
        [p.x - 33, p.y - 4],
        [p.x - 25, p.y - 19],
        [p.x - 9, p.y - 12],
        [p.x + 9, p.y - 12],
        [p.x + 25, p.y - 19],
        [p.x + 33, p.y - 4],
      ], e.hitFlash > 0 ? '#ffffff' : '#991b1b');
      pxPoly(g, [[p.x, p.y + 20], [p.x - 16, p.y - 8], [p.x + 16, p.y - 8]], '#ef4444');
      g.fillStyle = '#facc15';
      g.fillRect(p.x - 24, p.y - 12, 8, 6);
      g.fillRect(p.x + 16, p.y - 12, 8, 6);
      g.fillRect(p.x - 6, p.y - 6, 12, 10);
      g.fillStyle = '#fef9c3';
      g.fillRect(p.x - 3, p.y - 3, 6, 5);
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
        g.fillRect(Math.round(p.x - sp.width / 2) + 3, Math.round(p.y - sp.height / 2) + 3, sp.width - 6, sp.height - 6);
      }
    }

    if (
      (e.kind === 'frigate' ||
        e.kind === 'turret' ||
        e.kind === 'shielded' ||
        e.kind === 'carrier' ||
        e.kind === 'beamCruiser' ||
        e.kind === 'cargo' ||
        e.kind === 'miniboss') &&
      e.hp < e.maxHp
    ) {
      const w = e.kind === 'miniboss' ? 54 : e.kind === 'carrier' ? 40 : e.kind === 'cargo' ? 38 : e.kind === 'frigate' || e.kind === 'shielded' || e.kind === 'beamCruiser' ? 34 : 22;
      const ratio = Math.max(0, e.hp / Math.max(1, e.maxHp));
      g.fillStyle = '#08091a';
      g.fillRect(p.x - Math.round(w / 2) - 1, p.y - 26, w + 2, 5);
      g.fillStyle = e.kind === 'shielded' ? '#38bdf8' : e.kind === 'cargo' ? '#facc15' : e.kind === 'beamCruiser' ? '#e879f9' : '#f97316';
      g.fillRect(p.x - Math.round(w / 2), p.y - 25, Math.round(w * ratio), 3);
    }
  }

  private drawDeck(g: CanvasRenderingContext2D, deck: CanvasDeckView): void {
    const pTL = this.worldToBuf(deck.x - deck.width * 0.5, deck.z - deck.length * 0.5);
    const pBR = this.worldToBuf(deck.x + deck.width * 0.5, deck.z + deck.length * 0.5);
    const x = pTL.x;
    const y = pTL.y;
    const w = Math.max(24, pBR.x - pTL.x);
    const h = Math.max(40, pBR.y - pTL.y);
    const cx = Math.round(x + w * 0.5);

    const pal =
      deck.variant === 'carrier'
        ? { outer: '#0f172a', body: '#2a3a54', trim: '#475569', accent: '#facc15', glow: '#38bdf8' }
        : deck.variant === 'barge'
          ? { outer: '#1a1109', body: '#3b2f24', trim: '#57402d', accent: '#f97316', glow: '#fb923c' }
          : { outer: '#0e0a1a', body: '#1f1933', trim: '#3b2d5c', accent: '#38bdf8', glow: '#e879f9' };

    g.save();
    if (deck.destroyed) {
      g.globalAlpha = 0.92;
    }

    // Drop shadow underneath warship deck
    g.fillStyle = 'rgba(0, 0, 0, 0.42)';
    g.fillRect(x - 4, y + 6, w + 8, h + 14);

    // Tapered forward prow
    pxPoly(
      g,
      [
        [x + 4, y + h],
        [x + w - 4, y + h],
        [cx + Math.round(w * 0.24), y + h + 16],
        [cx - Math.round(w * 0.24), y + h + 16],
      ],
      pal.outer
    );
    pxPoly(
      g,
      [
        [x + 6, y + h - 1],
        [x + w - 6, y + h - 1],
        [cx + Math.round(w * 0.2), y + h + 13],
        [cx - Math.round(w * 0.2), y + h + 13],
      ],
      deck.destroyed ? '#273244' : pal.trim
    );

    // Animated stern thrusters (hidden when destroyed)
    if (!deck.destroyed) {
      const txList =
        deck.variant === 'carrier'
          ? [0.22, 0.5, 0.78]
          : deck.variant === 'barge'
            ? [0.28, 0.72]
            : [0.18, 0.39, 0.61, 0.82];
      const flameLen = 14 + Math.round(Math.sin(deck.age * 32) * 4);
      for (const f of txList) {
        const tx = Math.round(x + w * f);
        g.fillStyle = '#1e293b';
        g.fillRect(tx - 6, y - 5, 12, 6);
        pxPoly(g, [[tx - 5, y - 5], [tx + 5, y - 5], [tx, y - 5 - flameLen]], pal.glow);
        pxPoly(g, [[tx - 2, y - 5], [tx + 2, y - 5], [tx, y - 5 - Math.round(flameLen * 0.6)]], '#ffffff');
      }
    }

    // Armored hull body + recessed side armor sponsons
    g.fillStyle = pal.outer;
    g.fillRect(x - 2, y - 2, w + 4, h + 4);
    g.fillStyle = deck.destroyed ? '#161e2e' : pal.body;
    g.fillRect(x, y, w, h);

    // Side rails & gun sponsons
    g.fillStyle = deck.destroyed ? '#273244' : pal.trim;
    g.fillRect(x, y + 2, 6, h - 4);
    g.fillRect(x + w - 6, y + 2, 6, h - 4);
    const bayCount = deck.variant === 'citadel' ? 4 : 3;
    for (let i = 0; i < bayCount; i++) {
      const by = Math.round(y + 10 + (i / Math.max(1, bayCount - 1)) * (h - 32));
      g.fillStyle = pal.outer;
      g.fillRect(x - 8, by, 9, 18);
      g.fillRect(x + w - 1, by, 9, 18);
      g.fillStyle = deck.destroyed ? '#273244' : pal.trim;
      g.fillRect(x - 7, by + 1, 7, 16);
      g.fillRect(x + w, by + 1, 7, 16);
      if (!deck.destroyed) {
        g.fillStyle = pal.accent;
        g.fillRect(x - 4, by + 5, 2, 8);
        g.fillRect(x + w + 2, by + 5, 2, 8);
      }
    }

    // Panel seam lines
    g.fillStyle = 'rgba(0,0,0,0.32)';
    for (let sy = y + 14; sy < y + h - 8; sy += 16) {
      g.fillRect(x + 6, sy, w - 12, 1);
    }

    // Variant deck surface markings
    if (!deck.destroyed) {
      if (deck.variant === 'carrier') {
        g.fillStyle = pal.accent;
        for (let dy = y + 8; dy < y + h - 12; dy += 16) {
          g.fillRect(cx - 2, dy, 4, 9);
        }
        // Starboard bridge island
        g.fillStyle = pal.outer;
        g.fillRect(x + w - 14, y + Math.round(h * 0.25), 11, 28);
        g.fillStyle = '#475569';
        g.fillRect(x + w - 13, y + Math.round(h * 0.25) + 1, 9, 26);
        g.fillStyle = '#38bdf8';
        g.fillRect(x + w - 11, y + Math.round(h * 0.25) + 5, 5, 3);
      } else if (deck.variant === 'barge') {
        g.fillStyle = pal.accent;
        g.fillRect(x + Math.round(w * 0.3), y + 4, 3, h - 8);
        g.fillRect(x + Math.round(w * 0.7) - 3, y + 4, 3, h - 8);
        g.fillStyle = '#1e293b';
        for (let dy = y + 18; dy < y + h - 12; dy += 28) {
          g.fillRect(x + 4, dy, w - 8, 4);
        }
      } else {
        g.fillStyle = pal.accent;
        for (let dy = y + 10; dy < y + h - 10; dy += 20) {
          g.fillRect(x + 7, dy, w - 14, 2);
        }
        g.fillStyle = pal.glow;
        g.fillRect(cx - 3, y + 4, 6, h - 8);
      }
    }

    // Charred scorch craters from destroyed turrets & fuel silos
    for (const c of deck.craters) {
      const cp = this.worldToBuf(deck.x + c.ox, deck.z + c.oz);
      g.fillStyle = '#07090f';
      this.fillPixelCircle(g, cp.x, cp.y, 11);
      g.fillStyle = '#334155';
      this.fillPixelCircle(g, cp.x, cp.y, 7);
      const emberR = 3 + (Math.floor((deck.age + c.age) * 10) % 2);
      g.fillStyle = '#f97316';
      this.fillPixelCircle(g, cp.x, cp.y, emberR);
      g.fillStyle = '#fef08a';
      g.fillRect(cp.x - 1, cp.y - 1, 2, 2);
    }

    g.restore();
  }

  private drawHazard(g: CanvasRenderingContext2D, h: CanvasHazardView): void {
    const p = this.worldToBuf(h.x, h.z);
    if (h.kind === 'asteroidWall') {
      const sp = this.asteroids[h.id % this.asteroids.length];
      const sz = Math.round(sp.width * 1.15);
      g.drawImage(sp, Math.round(p.x - sz / 2), Math.round(p.y - sz / 2), sz, sz);
      if (h.hitFlash > 0) {
        g.fillStyle = 'rgba(255,255,255,0.5)';
        this.fillPixelCircle(g, p.x, p.y, 12);
      }
    } else if (h.kind === 'fuelSilo') {
      // Chunky volatile crimson fuel tank with hazard stripes & blinking beacon
      const blink = Math.floor(h.age * 14) % 2 === 0;
      if (h.hp < h.maxHp || blink) {
        g.strokeStyle = h.hp < h.maxHp ? '#fef08a' : 'rgba(239, 68, 68, 0.55)';
        g.lineWidth = h.hp < h.maxHp ? 2 : 1;
        g.beginPath();
        g.arc(p.x, p.y, 15 + (blink ? 2 : 0), 0, Math.PI * 2);
        g.stroke();
      }
      g.fillStyle = '#08091a';
      this.fillPixelCircle(g, p.x, p.y, 12);
      g.fillStyle = h.hitFlash > 0 ? '#ffffff' : '#dc2626';
      this.fillPixelCircle(g, p.x, p.y, 10);
      // Yellow-black caution band
      g.fillStyle = '#facc15';
      g.fillRect(p.x - 9, p.y - 2, 18, 4);
      g.fillStyle = '#0f172a';
      g.fillRect(p.x - 6, p.y - 2, 3, 4);
      g.fillRect(p.x + 1, p.y - 2, 3, 4);
      // Metallic top rim & blinking blast beacon
      g.fillStyle = '#334155';
      g.fillRect(p.x - 5, p.y - 7, 10, 4);
      g.fillStyle = blink ? '#fef08a' : '#f97316';
      g.fillRect(p.x - 2, p.y - 10, 4, 4);
    } else if (h.kind === 'supplyCrate') {
      // Beveled industrial steel & gold supply container
      g.fillStyle = '#08091a';
      g.fillRect(p.x - 11, p.y - 11, 22, 22);
      g.fillStyle = h.hitFlash > 0 ? '#ffffff' : '#475569';
      g.fillRect(p.x - 9, p.y - 9, 18, 18);
      // Gold corner frame ribs & cross-straps
      g.fillStyle = '#facc15';
      g.fillRect(p.x - 9, p.y - 9, 18, 3);
      g.fillRect(p.x - 9, p.y + 6, 18, 3);
      g.fillRect(p.x - 9, p.y - 9, 3, 18);
      g.fillRect(p.x + 6, p.y - 9, 3, 18);
      g.fillRect(p.x - 2, p.y - 9, 4, 18);
      g.fillRect(p.x - 9, p.y - 2, 18, 4);
      // Center golden star emblem & bright specular highlight
      g.fillStyle = '#fef9c3';
      g.fillRect(p.x - 2, p.y - 2, 4, 4);
      g.fillStyle = '#fde047';
      g.fillRect(p.x - 8, p.y - 8, 2, 2);
    } else if (h.kind === 'laserGate') {
      const pL = this.worldToBuf(h.x - h.width * 0.5, h.z);
      const pR = this.worldToBuf(h.x + h.width * 0.5, h.z);
      const pulse = Math.floor(h.age * 16) % 2;
      // Pulsing horizontal crimson laser beam between twin pylons
      g.fillStyle = 'rgba(239, 68, 68, 0.45)';
      g.fillRect(pL.x, p.y - 5 - pulse, Math.max(4, pR.x - pL.x), 10 + pulse * 2);
      g.fillStyle = '#f43f5e';
      g.fillRect(pL.x, p.y - 2, Math.max(4, pR.x - pL.x), 4);
      g.fillStyle = '#fef08a';
      g.fillRect(pL.x, p.y - 1, Math.max(4, pR.x - pL.x), 2);
      for (const px of [pL.x, pR.x]) {
        g.fillStyle = '#08091a';
        g.fillRect(px - 8, p.y - 9, 16, 18);
        g.fillStyle = h.hitFlash > 0 ? '#ffffff' : '#475569';
        g.fillRect(px - 6, p.y - 7, 12, 14);
        g.fillStyle = '#ef4444';
        g.fillRect(px - 3, p.y - 4, 6, 8);
      }
    } else if (h.kind === 'plasmaVent') {
      // Solar plasma vent: telegraph warning ring -> downward fiery jet!
      if (h.telegraph) {
        const blink = Math.floor(h.age * 20) % 2 === 0;
        g.strokeStyle = blink ? '#facc15' : '#f97316';
        g.lineWidth = 2;
        g.beginPath();
        g.arc(p.x, p.y, 20 + Math.round(Math.sin(h.age * 18) * 3), 0, Math.PI * 2);
        g.stroke();
      } else if (h.active) {
        g.fillStyle = 'rgba(249, 115, 22, 0.42)';
        pxPoly(g, [[p.x - 10, p.y + 8], [p.x + 10, p.y + 8], [p.x + 28, p.y + 115], [p.x - 28, p.y + 115]], 'rgba(249, 115, 22, 0.42)');
        pxPoly(g, [[p.x - 5, p.y + 8], [p.x + 5, p.y + 8], [p.x + 15, p.y + 105], [p.x - 15, p.y + 105]], '#facc15');
        pxPoly(g, [[p.x - 2, p.y + 8], [p.x + 2, p.y + 8], [p.x + 6, p.y + 85], [p.x - 6, p.y + 85]], '#ffffff');
      }
      g.fillStyle = '#08091a';
      this.fillPixelCircle(g, p.x, p.y, 13);
      g.fillStyle = h.hitFlash > 0 ? '#ffffff' : '#7c2d12';
      this.fillPixelCircle(g, p.x, p.y, 11);
      g.fillStyle = h.active ? '#fef08a' : '#f97316';
      this.fillPixelCircle(g, p.x, p.y, 6);
    } else if (h.kind === 'cryoShard') {
      // Giant faceted shattering ice crystal
      pxPoly(g, [[p.x, p.y - 18], [p.x + 13, p.y - 4], [p.x + 9, p.y + 16], [p.x - 9, p.y + 16], [p.x - 13, p.y - 4]], '#08091a');
      pxPoly(g, [[p.x, p.y - 15], [p.x + 10, p.y - 3], [p.x + 7, p.y + 13], [p.x - 7, p.y + 13], [p.x - 10, p.y - 3]], h.hitFlash > 0 ? '#ffffff' : '#0284c7');
      pxPoly(g, [[p.x, p.y - 10], [p.x + 6, p.y], [p.x, p.y + 10], [p.x - 6, p.y]], '#67e8f9');
      g.fillStyle = '#ffffff';
      g.fillRect(p.x - 2, p.y - 5, 3, 7);
    } else {
      // Swirling Void Gravity Portal
      for (let i = 0; i < 3; i++) {
        const r = 10 + i * 7 + Math.round(Math.sin(h.age * 8 + i) * 2);
        g.strokeStyle = i === 0 ? '#facc15' : i === 1 ? '#c084fc' : 'rgba(147, 51, 234, 0.5)';
        g.lineWidth = 2;
        g.beginPath();
        g.arc(p.x, p.y, r, h.age * (2 + i), h.age * (2 + i) + Math.PI * 1.45);
        g.stroke();
      }
      g.fillStyle = h.hitFlash > 0 ? '#ffffff' : '#090218';
      this.fillPixelCircle(g, p.x, p.y, 8);
      g.fillStyle = '#e879f9';
      g.fillRect(p.x - 2, p.y - 2, 4, 4);
    }

    if (h.hp < h.maxHp) {
      const w = 26;
      const ratio = Math.max(0, h.hp / Math.max(1, h.maxHp));
      g.fillStyle = '#08091a';
      g.fillRect(p.x - 14, p.y - 22, w + 2, 4);
      g.fillStyle = '#facc15';
      g.fillRect(p.x - 13, p.y - 21, Math.round(w * ratio), 2);
    }
  }

  private drawBoss(g: CanvasRenderingContext2D, b: CanvasBossView): void {
    const p = this.worldToBuf(b.x, b.z);

    // 1. Fair special-attack ground telegraphs rendered underneath the boss hull
    if (b.stageId === 2 && (b.specialState === 'telegraph' || b.specialState === 'active')) {
      const blink = Math.floor(b.age * 18) % 2 === 0;
      const laneW = 88;
      g.fillStyle = b.specialState === 'active' ? 'rgba(245, 158, 11, 0.24)' : blink ? 'rgba(239, 68, 68, 0.24)' : 'rgba(245, 158, 11, 0.12)';
      g.fillRect(p.x - Math.round(laneW / 2), p.y + 10, laneW, this.bh - p.y);
      g.fillStyle = blink ? '#facc15' : '#ef4444';
      g.fillRect(p.x - Math.round(laneW / 2), p.y + 10, 2, this.bh - p.y);
      g.fillRect(p.x + Math.round(laneW / 2) - 2, p.y + 10, 2, this.bh - p.y);
      // Warning chevrons pointing down the charge lane
      for (let cy = p.y + 34; cy < this.bh - 20; cy += 36) {
        const off = Math.round((b.age * 70) % 36);
        const y = cy + off - 18;
        g.strokeStyle = blink ? '#fef08a' : '#f97316';
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(p.x - 14, y - 6);
        g.lineTo(p.x, y + 6);
        g.lineTo(p.x + 14, y - 6);
        g.stroke();
      }
    } else if (b.stageId === 4 && b.specialState === 'telegraph') {
      const r = 38 + Math.round(Math.sin(b.age * 24) * 8);
      g.strokeStyle = '#fde047';
      g.lineWidth = 2;
      g.beginPath();
      g.arc(p.x, p.y, r, 0, Math.PI * 2);
      g.stroke();
      g.strokeStyle = 'rgba(249, 115, 22, 0.55)';
      g.beginPath();
      g.arc(p.x, p.y, r + 14, 0, Math.PI * 2);
      g.stroke();
    } else if (b.stageId === 5 && b.specialState === 'telegraph') {
      const tp = this.worldToBuf(b.specialTargetX, b.specialTargetZ);
      const dx = tp.x - p.x;
      const dy = tp.y - (p.y + 18);
      const len = Math.hypot(dx, dy) || 1;
      const ex = p.x + (dx / len) * 340;
      const ey = p.y + 18 + (dy / len) * 340;
      const blink = Math.floor(b.age * 22) % 2 === 0;
      g.strokeStyle = blink ? '#e0f2fe' : '#38bdf8';
      g.lineWidth = blink ? 3 : 1;
      g.beginPath();
      g.moveTo(p.x, p.y + 18);
      g.lineTo(ex, ey);
      g.stroke();
      g.strokeStyle = '#67e8f9';
      g.lineWidth = 2;
      g.beginPath();
      g.arc(tp.x, tp.y, 12 + Math.round(Math.sin(b.age * 20) * 3), 0, Math.PI * 2);
      g.stroke();
    } else if (b.stageId === 6 && (b.specialState === 'telegraph' || b.specialState === 'active')) {
      // Contracting gravity-vortex rings pulling toward the Singularity core
      for (let i = 0; i < 3; i++) {
        const prog = (b.age * (b.specialState === 'active' ? 1.8 : 1.1) + i / 3) % 1;
        const r = Math.round(135 * (1 - prog) + 22);
        g.strokeStyle = b.specialState === 'active' ? 'rgba(192, 132, 252, 0.65)' : 'rgba(250, 204, 21, 0.45)';
        g.lineWidth = 2;
        g.beginPath();
        g.arc(p.x, p.y, r, 0, Math.PI * 2);
        g.stroke();
      }
    }

    // 2. Color-matched Boss Hyper-Beams
    const beamColors: Record<number, { glow: string; mid: string; inner: string; warn: string }> = {
      1: { glow: 'rgba(239, 68, 68, 0.45)', mid: '#f97316', inner: '#fde047', warn: '#ef4444' },
      2: { glow: 'rgba(245, 158, 11, 0.45)', mid: '#f59e0b', inner: '#fef08a', warn: '#fbbf24' },
      3: { glow: 'rgba(225, 29, 72, 0.48)', mid: '#f43f5e', inner: '#fda4af', warn: '#fb7185' },
      4: { glow: 'rgba(249, 115, 22, 0.48)', mid: '#fb923c', inner: '#fef08a', warn: '#facc15' },
      5: { glow: 'rgba(14, 165, 233, 0.48)', mid: '#38bdf8', inner: '#bae6fd', warn: '#67e8f9' },
      6: { glow: 'rgba(147, 51, 234, 0.5)', mid: '#c084fc', inner: '#f3e8ff', warn: '#e879f9' },
    };
    const bc = beamColors[b.stageId] ?? beamColors[1];

    for (const bxOff of b.beamOffsetsX) {
      const bp = this.worldToBuf(b.x + bxOff, b.z + 2.1);
      if (b.beamState === 'telegraph') {
        if (Math.floor(b.age * 18) % 2 === 0) {
          g.fillStyle = bc.warn;
          g.fillRect(bp.x - 1, bp.y, 2, this.bh - bp.y);
          g.fillStyle = '#ffffff';
          g.fillRect(bp.x - 5, bp.y - 3, 10, 6);
        }
        // Sweep direction hint arrow for Boss 3 (Omega Dreadnought)
        if (b.stageId === 3) {
          const dir = b.beamSweepDir >= 0 ? 1 : -1;
          g.fillStyle = '#fda4af';
          g.fillRect(bp.x + dir * 10, bp.y + 24, dir * 10, 2);
        }
      } else if (b.beamState === 'firing') {
        g.fillStyle = bc.glow;
        g.fillRect(bp.x - 15, bp.y, 30, this.bh - bp.y);
        g.fillStyle = bc.mid;
        g.fillRect(bp.x - 9, bp.y, 18, this.bh - bp.y);
        g.fillStyle = bc.inner;
        g.fillRect(bp.x - 5, bp.y, 10, this.bh - bp.y);
        g.fillStyle = '#ffffff';
        g.fillRect(bp.x - 2, bp.y, 4, this.bh - bp.y);
      }
    }

    // 3. Six completely unique Pixel 32-Bit Boss Hull Silhouettes
    if (b.stageId === 1) {
      this.drawBoss1Carrier(g, p.x, p.y, b);
    } else if (b.stageId === 2) {
      this.drawBoss2DrillCruiser(g, p.x, p.y, b);
    } else if (b.stageId === 3) {
      this.drawBoss3OmegaDreadnought(g, p.x, p.y, b);
    } else if (b.stageId === 4) {
      this.drawBoss4SolarisForge(g, p.x, p.y, b);
    } else if (b.stageId === 5) {
      this.drawBoss5BorealisLeviathan(g, p.x, p.y, b);
    } else {
      this.drawBoss6HyperionSingularity(g, p.x, p.y, b);
    }

    // 4. Custom-styled Destructible Sub-Parts per Boss
    for (const sp of b.subParts) {
      const wp = this.worldToBuf(sp.x, sp.z);
      if (!sp.alive) {
        g.fillStyle = '#08091a';
        this.fillPixelCircle(g, wp.x, wp.y, 9);
        g.fillStyle = '#1f2937';
        this.fillPixelCircle(g, wp.x, wp.y, 6);
        continue;
      }

      if (b.stageId === 2) {
        // Conical amber/steel mining auger drills
        g.fillStyle = '#08091a';
        g.fillRect(wp.x - 14, wp.y - 14, 28, 22);
        g.fillStyle = '#64748b';
        g.fillRect(wp.x - 12, wp.y - 12, 24, 18);
        const spinOff = Math.floor(b.age * (b.specialState !== 'idle' ? 28 : 12)) % 4;
        pxPoly(g, [[wp.x - 11, wp.y + 6], [wp.x + 11, wp.y + 6], [wp.x, wp.y + 28]], '#08091a');
        pxPoly(g, [[wp.x - 9, wp.y + 6], [wp.x + 9, wp.y + 6], [wp.x, wp.y + 25]], '#f59e0b');
        g.fillStyle = '#fef08a';
        g.fillRect(wp.x - 6, wp.y + 9 + spinOff, 12, 2);
        g.fillRect(wp.x - 3, wp.y + 16 + Math.floor(spinOff / 2), 6, 2);
      } else if (b.stageId === 4) {
        // Golden solar plasma collector sails
        pxPoly(g, [[wp.x - 14, wp.y - 22], [wp.x + 14, wp.y - 22], [wp.x + 18, wp.y + 18], [wp.x - 18, wp.y + 18]], '#08091a');
        pxPoly(g, [[wp.x - 12, wp.y - 20], [wp.x + 12, wp.y - 20], [wp.x + 15, wp.y + 16], [wp.x - 15, wp.y + 16]], '#9a3412');
        g.fillStyle = '#f97316';
        g.fillRect(wp.x - 10, wp.y - 16, 20, 28);
        g.fillStyle = '#fde047';
        g.fillRect(wp.x - 8, wp.y - 12, 16, 4);
        g.fillRect(wp.x - 8, wp.y - 2, 16, 4);
        g.fillRect(wp.x - 8, wp.y + 8, 16, 4);
      } else if (b.stageId === 5) {
        // Hexagonal frost-crystal cryo pods
        pxPoly(g, [[wp.x, wp.y - 18], [wp.x + 16, wp.y - 8], [wp.x + 16, wp.y + 10], [wp.x, wp.y + 22], [wp.x - 16, wp.y + 10], [wp.x - 16, wp.y - 8]], '#08091a');
        pxPoly(g, [[wp.x, wp.y - 15], [wp.x + 13, wp.y - 6], [wp.x + 13, wp.y + 8], [wp.x, wp.y + 19], [wp.x - 13, wp.y + 8], [wp.x - 13, wp.y - 6]], '#0284c7');
        pxPoly(g, [[wp.x, wp.y - 9], [wp.x + 8, wp.y], [wp.x, wp.y + 12], [wp.x - 8, wp.y]], '#67e8f9');
        g.fillStyle = '#ffffff';
        g.fillRect(wp.x - 2, wp.y - 2, 4, 5);
      } else if (b.stageId === 6) {
        // Orbiting diamond quantum pylons with violet energy tether to core
        g.strokeStyle = 'rgba(192, 132, 252, 0.55)';
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(p.x, p.y);
        g.lineTo(wp.x, wp.y);
        g.stroke();
        pxPoly(g, [[wp.x, wp.y - 16], [wp.x + 14, wp.y], [wp.x, wp.y + 16], [wp.x - 14, wp.y]], '#08091a');
        pxPoly(g, [[wp.x, wp.y - 13], [wp.x + 11, wp.y], [wp.x, wp.y + 13], [wp.x - 11, wp.y]], '#7e22ce');
        pxPoly(g, [[wp.x, wp.y - 8], [wp.x + 6, wp.y], [wp.x, wp.y + 8], [wp.x - 6, wp.y]], '#facc15');
        g.fillStyle = '#ffffff';
        g.fillRect(wp.x - 2, wp.y - 2, 4, 4);
      } else if (b.stageId === 3) {
        // Heavy twin-barrel crimson Omega gun bastions
        g.fillStyle = '#08091a';
        g.fillRect(wp.x - 18, wp.y - 20, 36, 40);
        g.fillStyle = '#3f3f46';
        g.fillRect(wp.x - 16, wp.y - 18, 32, 36);
        g.fillStyle = '#be123c';
        g.fillRect(wp.x - 13, wp.y - 14, 26, 26);
        g.fillStyle = '#fda4af';
        g.fillRect(wp.x - 11, wp.y - 13, 22, 3);
        g.fillStyle = '#e4e4e7';
        g.fillRect(wp.x - 9, wp.y + 16, 5, 11);
        g.fillRect(wp.x + 4, wp.y + 16, 5, 11);
        g.fillStyle = '#fef08a';
        g.fillRect(wp.x - 4, wp.y - 3, 8, 6);
      } else {
        // Boss 1: Armored Naval Missile Pods
        g.fillStyle = '#08091a';
        g.fillRect(wp.x - 15, wp.y - 17, 30, 34);
        g.fillStyle = '#64748b';
        g.fillRect(wp.x - 13, wp.y - 15, 26, 30);
        g.fillStyle = '#dc2626';
        g.fillRect(wp.x - 10, wp.y - 12, 20, 22);
        g.fillStyle = '#cbd5e1';
        g.fillRect(wp.x - 7, wp.y + 12, 4, 8);
        g.fillRect(wp.x + 3, wp.y + 12, 4, 8);
        g.fillStyle = '#facc15';
        g.fillRect(wp.x - 6, wp.y - 4, 4, 4);
        g.fillRect(wp.x + 2, wp.y - 4, 4, 4);
      }
    }
  }

  private drawBoss1Carrier(g: CanvasRenderingContext2D, cx: number, cy: number, b: CanvasBossView): void {
    // Wide Twin-Deck Naval Assault Carrier with runway stripes & drone launch bays
    g.fillStyle = '#08091a';
    g.fillRect(cx - 78, cy - 18, 156, 40);
    g.fillStyle = '#334155';
    g.fillRect(cx - 76, cy - 16, 152, 36);
    // Left & right armored flight runways
    for (const side of [-1, 1]) {
      const rx = side < 0 ? cx - 64 : cx + 30;
      g.fillStyle = '#1e293b';
      g.fillRect(rx, cy - 14, 34, 34);
      g.fillStyle = '#94a3b8';
      g.fillRect(rx + 2, cy - 12, 30, 3);
      // Animated amber runway launch chevrons
      const pulse = Math.floor(b.age * 8) % 3;
      for (let i = 0; i < 3; i++) {
        g.fillStyle = i === pulse ? '#fde047' : '#b45309';
        g.fillRect(rx + 12, cy - 5 + i * 8, 10, 3);
      }
      // Open hangar bay glow during drone launch
      g.fillStyle = b.specialState === 'active' ? '#38bdf8' : '#0f172a';
      g.fillRect(rx + 8, cy + 16, 18, 5);
    }
    // Central raised crimson command bridge & prow
    pxPoly(g, [[cx - 28, cy - 28], [cx + 28, cy - 28], [cx + 24, cy + 32], [cx - 24, cy + 32]], '#08091a');
    pxPoly(g, [[cx - 26, cy - 26], [cx + 26, cy - 26], [cx + 22, cy + 30], [cx - 22, cy + 30]], '#64748b');
    g.fillStyle = '#b91c1c';
    g.fillRect(cx - 18, cy - 18, 36, 36);
    g.fillStyle = '#fca5a5';
    g.fillRect(cx - 16, cy - 18, 32, 4);
    g.fillStyle = '#38bdf8';
    g.fillRect(cx - 12, cy - 8, 24, 5);
    const coreIdx = Math.floor(b.age * (b.phase === 2 ? 12 : 6)) % 2;
    g.drawImage(this.explosionFrames[coreIdx], cx - 12, cy + 6, 24, 24);
  }

  private drawBoss2DrillCruiser(g: CanvasRenderingContext2D, cx: number, cy: number, b: CanvasBossView): void {
    // Heavy octagonal industrial mining rig with spinning sawtooth drill ring
    g.fillStyle = '#08091a';
    g.fillRect(cx - 78, cy - 9, 156, 20);
    g.fillStyle = '#475569';
    g.fillRect(cx - 76, cy - 7, 152, 16);

    const spinSpeed = b.specialState === 'telegraph' || b.specialState === 'active' ? 6.5 : b.phase === 2 ? 3.0 : 1.5;
    // Outer spinning sawblade ring
    g.strokeStyle = '#08091a';
    g.lineWidth = 10;
    g.beginPath();
    g.arc(cx, cy, 34, 0, Math.PI * 2);
    g.stroke();
    g.strokeStyle = '#d97706';
    g.lineWidth = 6;
    g.beginPath();
    g.arc(cx, cy, 34, 0, Math.PI * 2);
    g.stroke();
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + b.age * spinSpeed;
      const rx = Math.round(cx + Math.cos(a) * 39);
      const ry = Math.round(cy + Math.sin(a) * 39);
      g.fillStyle = '#08091a';
      g.fillRect(rx - 5, ry - 5, 10, 10);
      g.fillStyle = i % 2 === 0 ? '#fde047' : '#cbd5e1';
      g.fillRect(rx - 3, ry - 3, 6, 6);
    }

    // Armored hexagonal crusher chassis
    pxPoly(g, [[cx - 26, cy - 26], [cx + 26, cy - 26], [cx + 34, cy], [cx + 22, cy + 28], [cx - 22, cy + 28], [cx - 34, cy]], '#08091a');
    pxPoly(g, [[cx - 24, cy - 24], [cx + 24, cy - 24], [cx + 31, cy], [cx + 20, cy + 26], [cx - 20, cy + 26], [cx - 31, cy]], '#57534e');
    pxPoly(g, [[cx - 18, cy - 18], [cx + 18, cy - 18], [cx + 22, cy], [cx + 14, cy + 18], [cx - 14, cy + 18], [cx - 22, cy]], '#b45309');
    // Forward ramming prow bumper
    pxPoly(g, [[cx - 18, cy + 22], [cx + 18, cy + 22], [cx, cy + 40]], '#08091a');
    pxPoly(g, [[cx - 15, cy + 22], [cx + 15, cy + 22], [cx, cy + 37]], '#f59e0b');
    // Glowing molten furnace core
    const pulse = 10 + Math.round(Math.sin(b.age * 14) * 2);
    g.fillStyle = '#f97316';
    this.fillPixelCircle(g, cx, cy, pulse + 3);
    g.fillStyle = '#fef08a';
    this.fillPixelCircle(g, cx, cy, pulse - 2);
  }

  private drawBoss3OmegaDreadnought(g: CanvasRenderingContext2D, cx: number, cy: number, b: CanvasBossView): void {
    // Colossal crimson-black twin-hull battleship with sweeping delta wings & dual pincer prows
    pxPoly(g, [[cx - 88, cy - 12], [cx - 34, cy - 30], [cx + 34, cy - 30], [cx + 88, cy - 12], [cx + 82, cy + 16], [cx + 36, cy + 12], [cx - 36, cy + 12], [cx - 82, cy + 16]], '#08091a');
    pxPoly(g, [[cx - 85, cy - 10], [cx - 33, cy - 28], [cx + 33, cy - 28], [cx + 85, cy - 10], [cx + 79, cy + 14], [cx + 36, cy + 10], [cx - 36, cy + 10], [cx - 79, cy + 14]], '#27272a');
    pxPoly(g, [[cx - 70, cy - 8], [cx - 30, cy - 22], [cx + 30, cy - 22], [cx + 70, cy - 8], [cx + 62, cy + 8], [cx - 62, cy + 8]], '#52525b');

    // Dual forward crimson pincer prows framing the twin beams
    for (const side of [-1, 1]) {
      const px = cx + side * 26;
      pxPoly(g, [[px - 14, cy - 16], [px + 14, cy - 16], [px + 10, cy + 38], [px - 10, cy + 38]], '#08091a');
      pxPoly(g, [[px - 12, cy - 14], [px + 12, cy - 14], [px + 8, cy + 35], [px - 8, cy + 35]], '#9f1239');
      g.fillStyle = '#f43f5e';
      g.fillRect(px - 8, cy - 10, 16, 36);
      g.fillStyle = '#fda4af';
      g.fillRect(px - 6, cy - 10, 12, 4);
    }

    // Central spinning Omega Reactor Ring
    g.fillStyle = '#09090b';
    this.fillPixelCircle(g, cx, cy + 2, 20);
    g.strokeStyle = '#f43f5e';
    g.lineWidth = 4;
    g.beginPath();
    g.arc(cx, cy + 2, 17, b.age * 3, b.age * 3 + Math.PI * 1.6);
    g.stroke();
    g.fillStyle = '#ffe4e6';
    this.fillPixelCircle(g, cx, cy + 2, 8 + Math.round(Math.sin(b.age * 16) * 2));
  }

  private drawBoss4SolarisForge(g: CanvasRenderingContext2D, cx: number, cy: number, b: CanvasBossView): void {
    // Blazing molten-gold solar core inside twin counter-rotating gyroscopic rings + solar wing sails
    // Swept horizontal collector struts
    pxPoly(g, [[cx - 86, cy - 6], [cx + 86, cy - 6], [cx + 78, cy + 10], [cx - 78, cy + 10]], '#08091a');
    pxPoly(g, [[cx - 84, cy - 4], [cx + 84, cy - 4], [cx + 76, cy + 8], [cx - 76, cy + 8]], '#7c2d12');
    g.fillStyle = '#f59e0b';
    g.fillRect(cx - 74, cy - 1, 148, 4);

    // Outer & inner counter-rotating gyroscopic gold rings
    g.strokeStyle = '#08091a';
    g.lineWidth = 9;
    g.beginPath();
    g.arc(cx, cy + 2, 36, 0, Math.PI * 2);
    g.stroke();
    g.strokeStyle = '#f59e0b';
    g.lineWidth = 5;
    g.beginPath();
    g.arc(cx, cy + 2, 36, 0, Math.PI * 2);
    g.stroke();

    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + b.age * 1.8;
      const rx = Math.round(cx + Math.cos(a) * 36);
      const ry = Math.round(cy + 2 + Math.sin(a) * 36);
      g.fillStyle = '#fef08a';
      g.fillRect(rx - 3, ry - 3, 6, 6);
    }

    g.strokeStyle = '#fb923c';
    g.lineWidth = 3;
    g.beginPath();
    g.arc(cx, cy + 2, 25, -b.age * 2.8, -b.age * 2.8 + Math.PI * 1.5);
    g.stroke();

    // Blazing white-gold molten sun core
    const pulse = 15 + Math.round(Math.sin(b.age * 12) * 3);
    g.fillStyle = '#ea580c';
    this.fillPixelCircle(g, cx, cy + 2, pulse + 5);
    g.fillStyle = '#facc15';
    this.fillPixelCircle(g, cx, cy + 2, pulse);
    g.fillStyle = '#fefce8';
    this.fillPixelCircle(g, cx, cy + 2, Math.max(6, pulse - 6));
  }

  private drawBoss5BorealisLeviathan(g: CanvasRenderingContext2D, cx: number, cy: number, b: CanvasBossView): void {
    // Sleek crystalline ice-blue winged leviathan with serrated glacial wings & frost mandibles
    // Swept jagged crystalline wings
    pxPoly(g, [
      [cx, cy - 32],
      [cx + 30, cy - 18],
      [cx + 88, cy - 26],
      [cx + 76, cy + 12],
      [cx + 38, cy + 6],
      [cx + 20, cy + 36],
      [cx, cy + 22],
      [cx - 20, cy + 36],
      [cx - 38, cy + 6],
      [cx - 76, cy + 12],
      [cx - 88, cy - 26],
      [cx - 30, cy - 18],
    ], '#08091a');
    pxPoly(g, [
      [cx, cy - 29],
      [cx + 28, cy - 16],
      [cx + 84, cy - 23],
      [cx + 72, cy + 9],
      [cx + 36, cy + 4],
      [cx + 18, cy + 33],
      [cx, cy + 19],
      [cx - 18, cy + 33],
      [cx - 36, cy + 4],
      [cx - 72, cy + 9],
      [cx - 84, cy - 23],
      [cx - 28, cy - 16],
    ], '#0c4a6e');
    pxPoly(g, [
      [cx, cy - 24],
      [cx + 68, cy - 16],
      [cx + 56, cy + 3],
      [cx + 14, cy + 22],
      [cx, cy + 12],
      [cx - 14, cy + 22],
      [cx - 56, cy + 3],
      [cx - 68, cy - 16],
    ], '#0ea5e9');
    // Razor white-cyan frost crest spine
    pxPoly(g, [[cx, cy - 22], [cx + 16, cy], [cx, cy + 26], [cx - 16, cy]], '#bae6fd');
    const pulse = 7 + Math.round(Math.sin(b.age * 14) * 2);
    pxPoly(g, [[cx, cy - pulse - 3], [cx + pulse, cy], [cx, cy + pulse + 3], [cx - pulse, cy]], '#ffffff');
  }

  private drawBoss6HyperionSingularity(g: CanvasRenderingContext2D, cx: number, cy: number, b: CanvasBossView): void {
    // Eldritch Event Horizon Black Hole with rotating violet-gold accretion rings (no boxy hull!)
    // Outer rotating violet-gold rune ring
    g.strokeStyle = '#4c1d95';
    g.lineWidth = 8;
    g.beginPath();
    g.arc(cx, cy, 42, 0, Math.PI * 2);
    g.stroke();

    g.strokeStyle = '#c084fc';
    g.lineWidth = 3;
    g.beginPath();
    g.arc(cx, cy, 42, b.age * 2.2, b.age * 2.2 + Math.PI * 1.4);
    g.stroke();

    g.strokeStyle = '#facc15';
    g.lineWidth = 3;
    g.beginPath();
    g.arc(cx, cy, 31, -b.age * 3.1, -b.age * 3.1 + Math.PI * 1.5);
    g.stroke();

    // Orbiting void energy sparks
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + b.age * (b.phase === 2 ? 3.5 : 2.0);
      const sx = Math.round(cx + Math.cos(a) * 37);
      const sy = Math.round(cy + Math.sin(a) * 37);
      g.fillStyle = i % 2 === 0 ? '#fde047' : '#e879f9';
      g.fillRect(sx - 2, sy - 2, 5, 5);
    }

    // Glowing accretion halo & pitch-black Event Horizon singularity core
    const haloR = 23 + Math.round(Math.sin(b.age * 10) * 2);
    g.fillStyle = '#9333ea';
    this.fillPixelCircle(g, cx, cy, haloR);
    g.fillStyle = '#e879f9';
    this.fillPixelCircle(g, cx, cy, haloR - 4);
    g.fillStyle = '#05020d';
    this.fillPixelCircle(g, cx, cy, 14);
    // Tiny gleaming starlight pinhole in center
    g.fillStyle = '#fef08a';
    g.fillRect(cx - 1, cy - 1, 3, 3);
  }

  private drawAstronaut(g: CanvasRenderingContext2D, a: CanvasAstronautView): void {
    const p = this.worldToBuf(a.x, a.z);
    pxPoly(g, [[p.x - 13, p.y + 4], [p.x + 13, p.y + 4], [p.x + 10, p.y + 10], [p.x - 10, p.y + 10]], '#08091a');
    g.fillStyle = '#64748b';
    g.fillRect(p.x - 11, p.y + 4, 22, 4);
    g.fillStyle = '#f59e0b';
    g.fillRect(p.x - 9, p.y + 7, 18, 2);

    const r = 18 + Math.round(Math.sin(a.age * 6) * 1.8);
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
      g.fillStyle = 'rgba(187, 247, 208, 0.45)';
      g.fillRect(p.x - 3, p.y - 34, 6, 36);
    }

    const lift = Math.round(a.progress * 12);
    g.drawImage(this.astroSprite, p.x - 9, p.y - 13 - lift);
  }

  private drawPickup(g: CanvasRenderingContext2D, pk: CanvasPickupView): void {
    const p = this.worldToBuf(pk.x, pk.z);
    const bob = Math.round(Math.sin(pk.age * 6) * 2.5);
    if (pk.kind === 'card') {
      // Gleaming holographic Pilot Card with gold bevel border
      g.fillStyle = '#08091a';
      g.fillRect(p.x - 8, p.y - 10 + bob, 16, 20);
      g.fillStyle = '#facc15';
      g.fillRect(p.x - 7, p.y - 9 + bob, 14, 18);
      g.fillStyle = '#6d28d9';
      g.fillRect(p.x - 5, p.y - 7 + bob, 10, 14);
      g.fillStyle = '#c084fc';
      g.fillRect(p.x - 4, p.y - 6 + bob, 8, 5);
      g.fillStyle = '#fef08a';
      g.fillRect(p.x - 2, p.y - 5 + bob, 4, 3);
      g.fillRect(p.x - 3, p.y + 1 + bob, 6, 2);
      g.fillRect(p.x - 2, p.y + 4 + bob, 4, 1);
      return;
    }

    const colors: Record<Exclude<CanvasPickupView['kind'], 'card'>, [string, string]> = {
      overdrive: ['#0284c7', '#7dd3fc'],
      repair: ['#16a34a', '#86efac'],
      shield: ['#0369a1', '#38bdf8'],
      laser: ['#be123c', '#fda4af'],
      bomb: ['#d97706', '#fef08a'],
    };
    const [outer, inner] = colors[pk.kind];
    g.fillStyle = '#08091a';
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
          pxPoly(g, [[p.x - 3, p.y + 4], [p.x, p.y + 14], [p.x + 3, p.y + 4]], '#f97316');
          g.fillStyle = '#fef08a';
          g.fillRect(p.x - 1, p.y + 4, 2, 6);
          g.fillStyle = '#08091a';
          g.fillRect(p.x - 3, p.y - 7, 6, 11);
          g.fillStyle = '#f1f5f9';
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
        } else if (pr.kind === 'flak' || pr.kind === 'rearFlak') {
          g.fillStyle = pr.kind === 'rearFlak' ? 'rgba(245, 158, 11, 0.55)' : 'rgba(249, 115, 22, 0.5)';
          g.fillRect(p.x - 3, p.y - 5, 6, 10);
          g.fillStyle = pr.kind === 'rearFlak' ? '#f59e0b' : '#fb923c';
          g.fillRect(p.x - 2, p.y - 4, 4, 8);
          g.fillStyle = '#fef08a';
          g.fillRect(p.x - 1, p.y - 3, 2, 5);
        } else if (pr.kind === 'railgun') {
          // Blinding high-velocity cyan-white piercing railgun lance!
          g.fillStyle = 'rgba(56, 189, 248, 0.45)';
          g.fillRect(p.x - 6, p.y - 26, 12, 52);
          g.fillStyle = '#38bdf8';
          g.fillRect(p.x - 3, p.y - 24, 6, 48);
          g.fillStyle = '#ffffff';
          g.fillRect(p.x - 1, p.y - 22, 2, 44);
        } else {
          g.fillStyle = pr.kind === 'overdrive' ? 'rgba(56, 189, 248, 0.5)' : 'rgba(14, 165, 233, 0.38)';
          g.fillRect(p.x - 4, p.y - 10, 8, 20);
          g.fillStyle = '#38bdf8';
          g.fillRect(p.x - 2, p.y - 9, 4, 16);
          g.fillStyle = '#ffffff';
          g.fillRect(p.x - 1, p.y - 8, 2, 12);
        }
      } else {
        const pulse = Math.floor(state.time * 16) % 2;
        const r = (pr.kind === 'enemyHeavy' ? 7 : 5) + pulse;
        g.fillStyle = pr.kind === 'enemyHeavy' ? 'rgba(225, 29, 72, 0.55)' : 'rgba(234, 88, 12, 0.5)';
        this.fillPixelCircle(g, p.x, p.y, r + 2);
        g.fillStyle = pr.kind === 'enemyHeavy' ? '#f43f5e' : '#f97316';
        this.fillPixelCircle(g, p.x, p.y, r);
        g.fillStyle = '#fde047';
        this.fillPixelCircle(g, p.x, p.y, Math.max(2, r - 2));
        g.fillStyle = '#ffffff';
        g.fillRect(p.x - 1, p.y - 1, 3, 3);
      }
    }
  }

  private drawLightningArcs(g: CanvasRenderingContext2D, arcs: CanvasLightningArcView[]): void {
    g.save();
    for (const arc of arcs) {
      const a = this.worldToBuf(arc.x1, arc.z1);
      const b = this.worldToBuf(arc.x2, arc.z2);
      const segments = 5;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len;
      const ny = dx / len;
      const pts: Array<[number, number]> = [[a.x, a.y]];
      for (let i = 1; i < segments; i++) {
        const t = i / segments;
        const jitter = (Math.random() - 0.5) * 14;
        pts.push([Math.round(a.x + dx * t + nx * jitter), Math.round(a.y + dy * t + ny * jitter)]);
      }
      pts.push([b.x, b.y]);

      g.globalAlpha = Math.max(0.15, Math.min(1, arc.alpha));
      g.strokeStyle = '#c084fc';
      g.lineWidth = 4;
      g.beginPath();
      pts.forEach(([x, y], idx) => (idx === 0 ? g.moveTo(x, y) : g.lineTo(x, y)));
      g.stroke();

      g.strokeStyle = '#67e8f9';
      g.lineWidth = 2;
      g.stroke();

      g.strokeStyle = '#ffffff';
      g.lineWidth = 1;
      g.stroke();
    }
    g.restore();
  }

  private drawParticles(g: CanvasRenderingContext2D, state: CanvasRenderState): void {
    for (const pt of state.particles) {
      if (pt.kind !== 'smoke') continue;
      const p = this.worldToBuf(pt.x, pt.z);
      const ratio = Math.max(0, pt.life / Math.max(0.01, pt.maxLife));
      const r = Math.max(3, Math.round(pt.size * (0.8 + (1 - ratio) * 0.8) * 9));
      if (pt.color === '#cbd5e1') {
        g.fillStyle = `rgba(226, 232, 240, ${ratio * 0.55})`;
      } else {
        g.fillStyle = `rgba(24, 24, 38, ${ratio * 0.65})`;
      }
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
        // Authentic 6-frame Bayer-dithered scalloped 32-bit arcade fireball sprite!
        const frameIdx = Math.min(5, Math.floor((1 - ratio) * 6));
        const sp = this.explosionFrames[frameIdx];
        const sz = Math.max(16, Math.round(pt.size * 34));
        g.drawImage(sp, Math.round(p.x - sz / 2), Math.round(p.y - sz / 2), sz, sz);
      } else if (pt.kind === 'debris') {
        const sz = Math.max(2, Math.round(pt.size * 5));
        const left = p.x - Math.round(sz / 2);
        const top = p.y - Math.round(sz / 2);
        g.fillStyle = '#08091a';
        g.fillRect(left - 1, top - 1, sz + 2, sz + 2);
        g.fillStyle = pt.color;
        g.fillRect(left, top, sz, sz);
        if (ratio > 0.35) {
          g.fillStyle = '#fef08a';
          g.fillRect(left, top, 1, 1);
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
