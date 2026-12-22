// The star of the stall: a Hallabong, the Jeju tangerine with a knob on top like Hallasan's crater.
// Shaded from a height field (two soft-merged ellipsoids), so the same painter does the giant one on
// the board, the ones in the crate and the ones in the trees. Also its cut halves and squeezed domes.
import Phaser from 'phaser';
import { bayer, lerpRGB, rgb } from '../art';
import { Px, clamp01, hash, texture } from './px';

export const FRUIT_R = 38;
export const FRUIT_TEX = 116; // square texture; the fruit's centre sits at (58, 64)
const FX = 58, FY = 64;
export const DOME_W = 52, DOME_H = 30;

const PEEL = [0x9a3d08, 0xc4540a, 0xe26c0e, 0xf48418, 0xfc9c2a, 0xffb748, 0xffd67c];

/** How tall the fruit stands at (x, y) in radii from its centre; <= 0 is outside. */
function mass(x: number, y: number): number {
  const wide = y > 0 ? 1 : 1 - 0.07 * y * y;
  const body = 1 - (x / wide) ** 2 - (y / 0.9) ** 2;
  const knob = 0.62 * (1 - (x / 0.44) ** 2 - ((y + 0.92) / 0.36) ** 2);
  const k = 0.3, h = clamp01(0.5 + (0.5 * (body - knob)) / k); // smooth union gives the pinched neck
  return knob * (1 - h) + body * h + k * h * (1 - h);
}

export function paintFruit(p: Px, cx: number, cy: number, r: number, detail = true): void {
  const e = 1 / r;
  const hgt = (x: number, y: number) => Math.sqrt(Math.max(0, mass(x, y)));
  for (let j = Math.floor(-r * 1.45); j <= r; j++) for (let i = -r - 1; i <= r + 1; i++) {
    const x = i / r, y = j / r;
    if (mass(x, y) <= 0) continue;
    const nx = -(hgt(x + e, y) - hgt(x - e, y)) / (2 * e), ny = -(hgt(x, y + e) - hgt(x, y - e)) / (2 * e);
    const len = Math.hypot(nx, ny, 1);
    let l = (nx * -0.5 + ny * -0.62 + 0.6) / len;
    // Puckered ridges run down the neck from the stem.
    if (detail && y < -0.55) l += 0.11 * Math.sin(Math.atan2(x, y + 1.45) * 15) * clamp01((-0.5 - y) * 2.5);
    // Light bouncing back up off the board.
    if (y > 0.35 && x > 0) l += 0.16 * clamp01((x * x + y * y - 0.55) * 2);
    let f = clamp01(l * 0.86 + 0.14) * (PEEL.length - 1);
    if (detail) { const pore = hash(i * 1.3 + 7, j * 1.7); if (pore > 0.93) f -= 0.9; else if (pore < 0.05) f += 0.7; }
    p.set(cx + i, cy + j, PEEL[Math.max(0, Math.min(PEEL.length - 1, Math.floor(f + bayer(cx + i, cy + j))))]);
  }
}

/** Stem button and a pair of glossy leaves on the knob. */
function paintLeaf(p: Px, x0: number, y0: number, len: number, wid: number, ang: number): void {
  const c = Math.cos(ang), s = Math.sin(ang);
  for (let j = -len; j <= len; j++) for (let i = -len; i <= len; i++) {
    const u = (i * c + j * s) / len, v = (-i * s + j * c) / wid;
    if (u < 0 || u > 1) continue;
    const w = Math.sin(Math.PI * Math.pow(u, 0.75));
    if (Math.abs(v) > w) continue;
    p.set(x0 + i, y0 + j, Math.abs(v) < 0.14 ? 0xb9dd84 : v < 0 ? (bayer(i, j) < 0.35 + u * 0.3 ? 0x5fae4c : 0x7cc45a) : v > w - 0.35 ? 0x1f5e38 : 0x34803f);
  }
}

function fruitPx(): Px {
  const p = new Px(FRUIT_TEX, FRUIT_TEX);
  paintFruit(p, FX, FY, FRUIT_R);
  // Window-bright shine on the shoulder, and a small one on the knob.
  for (let j = -7; j <= 7; j++) for (let i = -9; i <= 9; i++) {
    const d = ((i + j * 0.7) / 8) ** 2 + (j / 5) ** 2;
    if (d < 1 && bayer(i + 20, j + 20) > d * 0.9 - 0.1) p.set(FX - 17 + i, FY - 14 + j, 0xfff3c8, d < 0.4 ? 1 : 0.8);
  }
  p.rect(FX - 8, FY - 43, 3, 2, 0xfff0c0, 0.9);
  p.outline(0x6e2a05);
  const top = FY - FRUIT_R * 1.27;
  paintLeaf(p, FX + 1, top, 30, 8, -0.28);
  paintLeaf(p, FX - 1, top + 1, 17, 6, Math.PI + 0.35);
  for (const [i, j] of [[-3, 1], [3, 1], [-2, 0], [2, 0], [0, 2], [-1, 1], [1, 1]]) p.set(FX + i, top + j, 0x2c6b38);
  p.rect(FX - 1, Math.round(top) - 4, 3, 5, 0x6d5a32); p.rect(FX - 1, Math.round(top) - 4, 1, 5, 0xa58f58);
  return p;
}

/** Citrus flesh inside an ellipse, by polar position (rad 0-1). */
function flesh(rad: number, ang: number, seed: number): number {
  if (rad > 0.94) return 0xe8740f;
  if (rad > 0.84) return rad > 0.9 ? 0xffe0a0 : 0xfff3d2;
  if (rad < 0.09) return 0xfff0c8;
  const n = 10, a = ((ang + 0.2) / (Math.PI * 2)) * n, w = Math.abs(a - Math.round(a));
  if (w * rad < 0.045) return 0xffe3a0;
  const v = hash(Math.floor(rad * 9), Math.round(a * 7) + seed);
  return v > 0.86 ? 0xffd97a : v > 0.5 ? 0xffab2e : rad > 0.62 ? 0xf98f1c : 0xff9c24;
}

export const fruitTexture = (scene: Phaser.Scene) => texture(scene, 'hb-fruit', fruitPx);

let whole: Px | null = null;
/** The two halves of a fruit cut along a line `deg` from vertical, faces glistening toward us. */
export function halfTextures(scene: Phaser.Scene, deg: number): [string, string] {
  const a = (deg * Math.PI) / 180, dx = Math.sin(a), dy = -Math.cos(a), nx = Math.cos(a), ny = Math.sin(a);
  const paint = (side: 1 | -1) => () => {
    const src = (whole ??= fruitPx()), p = new Px(FRUIT_TEX, FRUIT_TEX);
    for (let y = 0; y < FRUIT_TEX; y++) for (let x = 0; x < FRUIT_TEX; x++) {
      const u = (x - FX) * dx + (y - FY) * dy, v = ((x - FX) * nx + (y - FY) * ny) * side;
      const along = u / (FRUIT_R * 0.95), across = v / (FRUIT_R * 0.4);
      const rad = Math.hypot(along, across);
      if (rad <= 1) { p.set(x, y, flesh(rad, Math.atan2(across, along), side)); continue; }
      if (v < 0 || src.alpha(x, y) < 128) continue;
      const i = (y * FRUIT_TEX + x) * 4;
      p.set(x, y, lerpRGB([src.data[i], src.data[i + 1], src.data[i + 2]], rgb(0x9a3d08), clamp01((v / FRUIT_R - 0.55) * 0.5)));
    }
    p.outline(0x6e2a05);
    return p;
  };
  return [texture(scene, `hb-half-a-${deg}`, paint(-1)), texture(scene, `hb-half-b-${deg}`, paint(1))];
}

/** A half sitting cut-side down on the juicer cone. */
export const domeTexture = (scene: Phaser.Scene) => texture(scene, 'hb-dome', () => {
  const p = new Px(DOME_W, DOME_H), cx = 25.5, by = 22, rx = 24, ry = 20;
  for (let y = 0; y < DOME_H; y++) for (let x = 0; x < DOME_W; x++) {
    const i = (x - cx) / rx, j = (y - by) / ry, rim = (x - cx) / rx, rj = (y - by) / 6;
    if (rim * rim + rj * rj <= 1 && y >= by) { const d = Math.hypot(rim, rj); p.set(x, y, d > 0.93 ? 0xe8740f : d > 0.78 ? 0xfff0cc : 0xffa62c); continue; }
    if (y > by || i * i + j * j > 1) continue;
    const z = Math.sqrt(1 - i * i - j * j);
    const l = clamp01(i * -0.5 + j * -0.62 + z * 0.6 + 0.08) * (PEEL.length - 1);
    const pore = hash(x * 1.3, y * 1.9);
    p.set(x, y, PEEL[Math.max(0, Math.min(6, Math.floor(l + bayer(x, y) - (pore > 0.93 ? 0.9 : 0))))]);
  }
  p.ellipse(16, 10, 5, 2.5, 0xfff0c4, 0.85);
  p.outline(0x6e2a05);
  return p;
});
