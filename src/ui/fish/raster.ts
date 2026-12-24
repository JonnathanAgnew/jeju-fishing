// A tiny pixel surface and color maths for the painted HD-2D sprites. No DOM, so it runs anywhere.
export interface Raster { w: number; h: number; data: Uint8ClampedArray<ArrayBuffer>; }

export const raster = (w: number, h: number): Raster => ({ w, h, data: new Uint8ClampedArray(w * h * 4) });
export const alphaAt = (r: Raster, x: number, y: number): number => (x < 0 || y < 0 || x >= r.w || y >= r.h ? 0 : r.data[(y * r.w + x) * 4 + 3]);

/** Draw one pixel over what is there. */
export function dot(r: Raster, x: number, y: number, c: number, a = 1): void {
  x = Math.floor(x); y = Math.floor(y);
  if (x < 0 || y < 0 || x >= r.w || y >= r.h || a <= 0) return;
  const d = r.data, i = (y * r.w + x) * 4, ba = d[i + 3] / 255, out = a + ba * (1 - a);
  for (let k = 0; k < 3; k++) d[i + k] = (((c >> (16 - k * 8)) & 255) * a + d[i + k] * ba * (1 - a)) / out;
  d[i + 3] = out * 255;
}

export const clamp = (v: number, lo = 0, hi = 1): number => (v < lo ? lo : v > hi ? hi : v);
export const smooth = (a: number, b: number, v: number): number => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export const mix = (a: number, b: number, t: number): number => {
  const ch = (s: number) => Math.round(((a >> s) & 255) * (1 - t) + ((b >> s) & 255) * t);
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
};
export const luma = (c: number): number => (((c >> 16) & 255) * 0.3 + ((c >> 8) & 255) * 0.59 + (c & 255) * 0.11) / 255;

/** Deterministic 0..1 noise at integer points, and the same smoothed between them. */
export const hash = (x: number, y: number, s = 0): number => { const v = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453; return v - Math.floor(v); };
export function noise(x: number, y: number, s = 0): number {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const a = hash(xi, yi, s), b = hash(xi + 1, yi, s), c = hash(xi, yi + 1, s), d = hash(xi + 1, yi + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
export const bayer = (x: number, y: number): number => (BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16;

/** The same hue at full brightness. */
const vivid = (c: number): number => { const r = c >> 16, g = (c >> 8) & 255, b = c & 255, k = 255 / Math.max(70, r, g, b); return (Math.min(255, Math.round(r * k)) << 16) | (Math.min(255, Math.round(g * k)) << 8) | Math.min(255, Math.round(b * k)); };
/** A tone of a material: 0 is the plain color, up to +3 toward warm light, down to -3 toward cool shade. */
export function tone(c: number, step: number): number {
  if (step >= 0) { const k = Math.min(3, Math.round(step)); return mix(mix(c, vivid(c), [0, 0.24, 0.42, 0.5][k]), 0xfff8e6, [0, 0.08, 0.26, 0.7][k]); }
  // Shade keeps most of the color's own hue, with a little of the cool ambient light.
  return mix(c, mix(mix(c, 0, 0.74), 0x1c1048, 0.4), [0, 0.24, 0.48, 0.7][Math.min(3, Math.round(-step))]);
}
/** Dark outline that keeps the hue of the color it surrounds. */
export const ink = (c: number): number => mix(mix(c, 0x1c1034, 0.62), 0x100a1c, 0.32);

/** Smooth curve through points [x, v...]: value of column `k` at x. */
export function curve(pts: readonly number[][], x: number, k: number): number {
  const n = pts.length;
  if (x <= pts[0][0]) return pts[0][k];
  if (x >= pts[n - 1][0]) return pts[n - 1][k];
  let i = 0;
  while (pts[i + 1][0] < x) i++;
  const p1 = pts[i], p2 = pts[i + 1], p0 = pts[i - 1] ?? p1, p3 = pts[i + 2] ?? p2, d = p2[0] - p1[0], t = (x - p1[0]) / d;
  const m1 = p2[0] === p0[0] ? 0 : ((p2[k] - p0[k]) / (p2[0] - p0[0])) * d, m2 = p3[0] === p1[0] ? 0 : ((p3[k] - p1[k]) / (p3[0] - p1[0])) * d;
  const t2 = t * t, t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * p1[k] + (t3 - 2 * t2 + t) * m1 + (-2 * t3 + 3 * t2) * p2[k] + (t3 - t2) * m2;
}
