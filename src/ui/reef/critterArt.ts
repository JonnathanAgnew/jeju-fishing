// What the diver is after, and what to keep clear of: abalone, sea urchins, the pearl oyster and the
// glowing jellyfish. 1 buffer px = 1 world unit.
import type Phaser from 'phaser';
import type { ReefKind } from '../../config/reefData';
import { clamp01, hash, Px, texture } from '../hallabong/px';

const INK = 0x141a2c;

/** Long-spined urchin; the spines wave a little. */
function uni(f: number): Px {
  const p = new Px(23, 19), cx = 11, cy = 11;
  for (let i = 0; i < 17; i++) {
    const a = -Math.PI * (i / 16) * 1.24 + 0.38 + (f ? (i % 2 ? 0.07 : -0.07) : 0), len = 8.6 + (i % 2) * 1.8;
    for (let r = 4; r < len; r += 0.5) p.set(cx + Math.cos(a) * r, cy + Math.sin(a) * r, r > len - 1.4 ? 0xd9b4ff : i % 3 ? 0x33204f : 0x5a3a86);
  }
  for (let y = -5; y <= 5; y++) for (let x = -6; x <= 6; x++) {
    const d = (x / 6) ** 2 + (y / 5) ** 2;
    if (d > 1) continue;
    const l = -x / 6 - y / 5;
    p.set(cx + x, cy + y, d > 0.8 ? INK : (x + y * 2 + 30) % 3 === 0 && l > -0.2 ? 0x9a6cd0 : l > 0.5 ? 0x6d48a4 : 0x3d2760);
  }
  p.set(cx - 2, cy - 3, 0xf0dcff); p.set(cx - 1, cy - 3, 0xc8a0f0);
  return p;
}

/** Abalone seen from above: a ridged, ear-shaped shell, its row of breathing holes, nacre along the lip. */
function abalone(f: number): Px {
  const p = new Px(26, 18), cx = 13, cy = 9;
  for (let y = 0; y < 18; y++) for (let x = 0; x < 26; x++) {
    const u = (x - cx) / 12.2, k = 7.9 - Math.max(0, u - 0.1) * 3.4, v = (y - cy) / k, d = u * u + v * v;
    if (d > 1) continue;
    const l = -u * 0.55 - v, ridge = (Math.hypot((x - 19) / 1.55, y - 8) + Math.atan2(y - 8, x - 19) * 0.5) % 3.4, lip = d > 0.62 && v > 0.12 && d < 0.88;
    let c = l > 0.7 ? 0xf2b98c : l > 0.2 ? 0xcf8262 : l > -0.35 ? 0xa35c4c : 0x74403f;
    if (ridge < 1) c = l > 0.2 ? 0xa5604e : 0x5f3338;
    if (lip) c = [0x8ff0d4, 0xffc4ea, 0xb4e4ff, 0xf4ffe0][(Math.floor((x + y) / 2) + f) % 4];
    if (d > 0.88) c = INK;
    p.set(x, y, c);
  }
  for (let i = 0; i < 5; i++) { const x = 4 + i * 3, y = [7, 5, 4, 3, 3][i]; p.rect(x, y, 2, 2, INK); p.rect(x, y - 1, 2, 1, 0xffdcb8); }
  p.rect(18, 7, 3, 2, 0xffe6c4); p.set(20, 9, 0xcf8262);
  return p;
}

/** A big old oyster. f = how far it gapes; the pearl shows inside. */
function oyster(f: number): Px {
  const p = new Px(29, 23), cx = 14, open = 1 + f * 2.4;
  const shell = (cy: number, up: boolean) => {
    for (let x = -13; x <= 13; x++) {
      const h = 6.4 * Math.sqrt(1 - (x / 13.4) ** 2) + Math.sin(x * 1.4) * 0.9;
      for (let k = 0; k <= h; k++) {
        const y = up ? cy - k : cy + k * 0.8, e = k / Math.max(1, h);
        const c = k < 1 ? 0xf6e6f0 : (x * 2 + k * 3 + 90) % 7 < 2 ? 0x5d6678 : up ? (e > 0.75 ? 0xd8dccc : e > 0.4 ? 0xa3aaa8 : 0x7f8a92) : 0x6a7484;
        p.set(cx + x, y, c);
      }
    }
  };
  const my = 13;
  p.ellipse(cx, my, 12, open + 1.4, 0xe9b8d4); p.ellipse(cx, my + 0.5, 9.5, open, 0x9a5a86);
  shell(my + open, false); shell(my - open, true);
  pearlDot(p, cx + 1, my + 0.5 + open * 0.3, 3);
  p.outline(INK);
  return p;
}
function pearlDot(p: Px, cx: number, cy: number, r: number): void {
  for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) {
    const d = Math.hypot(x, y) / (r + 0.35);
    if (d > 1) continue;
    const l = -x - y;
    p.set(cx + x, cy + y, l > r * 0.9 ? 0xffffff : l > -r * 0.2 ? 0xfdeef2 : l > -r ? 0xe0cdea : 0xa99ccb);
  }
}
function pearl(): Px { const p = new Px(15, 15); pearlDot(p, 7, 7, 5); p.rect(4, 4, 2, 2, 0xffffff); p.outline(0x3a3f66); return p; }

const JELLY_FRAMES = 8;
/** Moon jelly in lantern pink: the bell squeezes, the arms trail after it. */
function jelly(f: number): Px {
  const p = new Px(34, 46), ph = (f / JELLY_FRAMES) * Math.PI * 2, sq = Math.sin(ph), cx = 17, rx = 11.5 - sq * 2, ry = 9.5 + sq * 1.4, cy = 13 - sq;
  for (let i = 0; i < 9; i++) { // tentacles
    const x0 = cx - rx * 0.82 + (i / 8) * rx * 1.64, len = 17 + hash(i, 4) * 10;
    for (let k = 0; k < len; k++) { const x = x0 + Math.sin(ph - k * 0.3 + i) * (0.6 + k * 0.085) * (1 + sq * 0.2); p.set(x, cy + 2 + k, k % 5 === 4 ? 0xffffff : 0xff9ad6, 0.95 - (k / len) * 0.62); }
  }
  for (let i = 0; i < 3; i++) for (let k = 0; k < 13; k++) { const x = cx - 3.5 + i * 3.5 + Math.sin(ph - k * 0.36 + i * 2) * (0.5 + k * 0.12); p.rect(Math.round(x), cy + 1 + k, 2, 1, k % 3 ? 0xffd2f0 : 0xff74c4, 0.95 - k * 0.04); }
  for (let y = -11; y <= 4; y++) for (let x = -14; x <= 14; x++) {
    const d = (x / rx) ** 2 + (y / (y < 0 ? ry : 3.4)) ** 2;
    if (d > 1) continue;
    const l = -x / rx * 0.6 - y / ry, rib = Math.abs((x / Math.max(1, rx * Math.sqrt(Math.max(0.05, 1 - (y / ry) ** 2)))) * 3.5) % 1 < 0.24 && y > -6;
    const c = d > 0.8 ? (l > 0 ? 0xffffff : 0xff9ad8) : rib ? 0xffc4ea : l > 0.75 ? 0xffe8f8 : l > 0.1 ? 0xff9cd8 : 0xe860b8;
    p.set(cx + x, cy + y, c, d > 0.8 ? 1 : 0.86);
  }
  for (let y = -3; y <= 1; y++) for (let x = -5; x <= 5; x++) { const o = (x / 5) ** 2 + ((y + 1) / 2.4) ** 2; if (o < 1 && o > 0.42) p.set(cx + x, cy + y - 3, 0xfff4a8); } // the lamp inside
  for (let x = -Math.floor(rx); x <= rx; x += 3) p.set(cx + x, cy + 4, 0xfff0ff); // frilled hem
  return p;
}
function glow(): Px {
  const p = new Px(76, 76);
  for (let y = 0; y < 76; y++) for (let x = 0; x < 76; x++) { const k = 1 - Math.hypot(x - 38, y - 38) / 38; if (k > 0) p.set(x, y, 0xff8ad8, Math.floor(clamp01(k * k * 1.1) * 9) / 9 * 0.62); }
  return p;
}

export function ensureCritters(scene: Phaser.Scene): void {
  for (const f of [0, 1]) { texture(scene, `reef-uni-${f}`, () => uni(f)); texture(scene, `reef-abalone-${f}`, () => abalone(f)); }
  for (let f = 0; f < 3; f++) texture(scene, `reef-pearl-${f}`, () => oyster(f / 2));
  texture(scene, 'reef-pearl-loose', pearl);
  for (let f = 0; f < JELLY_FRAMES; f++) texture(scene, `reef-jelly-${f}`, () => jelly(f));
  texture(scene, 'reef-jelly-glow', glow);
}
/** Texture for an item on the rock. */
export const itemFrame = (kind: ReefKind, t: number): string => (kind === 'pearl' ? `reef-pearl-${[0, 1, 2, 2, 2, 1][Math.floor(t * 2.2) % 6]}` : `reef-${kind}-${Math.floor(t * 2) % 2}`);
/** Texture once it is in the net. */
export const netKey = (kind: ReefKind): string => (kind === 'pearl' ? 'reef-pearl-loose' : `reef-${kind}-0`);
export const jellyFrame = (t: number, ph: number): string => `reef-jelly-${Math.floor(((t * 0.75 + ph) % 1) * JELLY_FRAMES)}`;

const cache = new Map<ReefKind, { src: string; w: number; h: number }>();
/** The same sprite for the HTML HUD and card. */
export function critterImage(scene: Phaser.Scene, kind: ReefKind): { src: string; w: number; h: number } {
  let c = cache.get(kind);
  if (!c) {
    ensureCritters(scene);
    const cv = scene.textures.get(netKey(kind)).getSourceImage() as HTMLCanvasElement;
    c = { src: cv.toDataURL(), w: cv.width, h: cv.height };
    cache.set(kind, c);
  }
  return c;
}
