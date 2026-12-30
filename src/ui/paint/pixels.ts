// Small painting helpers for full-screen pixel art. World sizes in, a canvas at SPRITE_DENSITY pixels per unit out.
import { SPRITE_DENSITY } from '../hires';

export type Ctx = CanvasRenderingContext2D;
export const D = SPRITE_DENSITY;

/** A painted cutout and where it stands: left edge and foot, in world units. */
export interface Piece { canvas: HTMLCanvasElement; x: number; foot: number }

export function canvasOf(w: number, h: number, draw?: (ctx: Ctx, w: number, h: number) => void): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.round(w * D); c.height = Math.round(h * D);
  draw?.(c.getContext('2d')!, c.width, c.height);
  return c;
}

export const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));
export const lerp = (a: number, b: number, k: number): number => a + (b - a) * k;
export const smooth = (k: number): number => { const v = clamp01(k); return v * v * (3 - 2 * v); };

/** Repeatable noise in 0..1 on whole numbers. */
export function hash(x: number, y: number, seed = 0): number {
  let n = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(seed | 0, 1274126177);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}
/** The same, smoothed between whole numbers. */
export function noise(x: number, y: number, seed = 0): number {
  const x0 = Math.floor(x), y0 = Math.floor(y), u = smooth(x - x0), v = smooth(y - y0);
  return lerp(lerp(hash(x0, y0, seed), hash(x0 + 1, y0, seed), u), lerp(hash(x0, y0 + 1, seed), hash(x0 + 1, y0 + 1, seed), u), v);
}

export type RGB = [number, number, number];
export const rgb = (h: string): RGB => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as RGB;
export const mixRgb = (a: RGB, b: RGB, k: number): RGB => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];

/** 4x4 ordered dither, -0.5..0.5. */
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
export const dither = (x: number, y: number): number => (BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16 - 0.5;
/** The palette step for k in 0..1, dithered over its edges. */
export const step = (n: number, k: number, x: number, y: number): number => Math.max(0, Math.min(n - 1, Math.floor(clamp01(k) * (n - 1) + 0.5 + dither(x, y) * 0.9)));

/** Paint pixel by pixel. `at` returns a color, or null to leave the pixel clear. */
export function perPixel(ctx: Ctx, w: number, h: number, at: (x: number, y: number) => RGB | null): void {
  const img = ctx.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const c = at(x, y);
    if (!c) continue;
    const i = (y * w + x) * 4;
    img.data[i] = c[0]; img.data[i + 1] = c[1]; img.data[i + 2] = c[2]; img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
}

/** A dithered vertical ramp through `colors` between two rows. */
export function ramp(ctx: Ctx, w: number, y0: number, y1: number, colors: string[]): void {
  const cols = colors.map(rgb);
  const c = document.createElement('canvas');
  c.width = w; c.height = y1 - y0;
  perPixel(c.getContext('2d')!, w, y1 - y0, (x, y) => cols[step(cols.length, y / (y1 - y0 - 1), x, y)]);
  ctx.drawImage(c, 0, y0);
}

/** A tapering stroke stamped in whole pixels. */
export function stroke(ctx: Ctx, pts: [number, number][], w0: number, w1: number, color: string): void {
  ctx.fillStyle = color;
  const [a, b, c] = pts.length === 3 ? pts : [pts[0], [(pts[0][0] + pts[1][0]) / 2, (pts[0][1] + pts[1][1]) / 2] as [number, number], pts[1]];
  const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) + Math.hypot(c[0] - b[0], c[1] - b[1]));
  for (let i = 0; i <= n; i++) {
    const t = i / n, u = 1 - t, w = Math.max(1, Math.round(lerp(w0, w1, t)));
    ctx.fillRect(Math.round(u * u * a[0] + 2 * u * t * b[0] + t * t * c[0] - w / 2), Math.round(u * u * a[1] + 2 * u * t * b[1] + t * t * c[1] - w / 2), w, w);
  }
}
