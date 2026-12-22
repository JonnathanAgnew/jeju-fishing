// Glasses of Hallabong Ade: the tumblers on the press counter, one texture per fill level (syrupy
// orange at the bottom, golden fizz on top, ice riding the surface), and the tiny icon the Beach Grill
// uses for its tip pop-up and HUD pill.
import Phaser from 'phaser';
import { bayer, lerpRGB, rgb } from '../art';
import { Px, clamp01, hash, texture } from './px';

export const GLASS_W = 30, GLASS_H = 46;
export const GLASS_LEVELS = 24;
const RIM = 11, BASE = 45, CX = 13;
export const ADE_ICON = 'hb-ade-icon';

const JUICE = [0xd9560c, 0xf07a14, 0xfb9a22, 0xffb93a, 0xffd866];
const halfWidth = (y: number) => 11 - 3 * ((y - RIM) / (BASE - RIM));

/** A round slice of tangerine, rind to core. */
export function wheel(p: Px, cx: number, cy: number, r: number, spin = 0): void {
  for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) {
    const d = Math.hypot(x, y);
    if (d > r + 0.3) continue;
    const a = ((Math.atan2(y, x) + spin) / (Math.PI * 2)) * 8;
    const web = Math.abs(a - Math.round(a)) * d * 0.8 < 0.32 && d > 1;
    p.set(cx + x, cy + y, d > r - 0.9 ? 0xe8700e : d > r - 1.9 ? 0xfff2cc : d < 1 || web ? 0xffe6a4 : x + y < -r * 0.4 ? 0xffc24a : 0xffa42a);
  }
}

function paintGlass(fill: number, garnish: boolean): Px {
  const p = new Px(GLASS_W, GLASS_H);
  const top = BASE - 3 - (BASE - 3 - (RIM + 4)) * fill;
  for (let y = RIM; y <= BASE; y++) {
    const hw = halfWidth(y);
    for (let x = Math.ceil(CX - hw); x <= CX + hw; x++) {
      const e = (x - CX) / hw;
      if (y >= BASE - 2) { p.set(x, y, y === BASE ? 0x7fa6a4 : 0xdff3ee, 0.9); continue; }
      if (fill > 0 && y >= top) {
        const f = clamp01((BASE - 3 - y) / (BASE - 7 - RIM)) * (JUICE.length - 1) + (bayer(x, y) - 0.5) * 0.7;
        const k = Math.max(0, Math.min(JUICE.length - 1, Math.round(f)));
        p.set(x, y, y < top + 1 ? 0xfff4bc : lerpRGB(rgb(JUICE[k]), rgb(0xa83c06), clamp01((e - 0.35) * 0.6)), 0.96);
        if (y > top + 2 && hash(x + Math.round(fill * 40), y) > 0.965) p.set(x, y, 0xfff6cc, 0.85);
      } else p.set(x, y, 0xe6f7f4, 0.3);
    }
  }
  // Ice rests on the bottom until the juice lifts it.
  const cube = (cx: number, rest: number, s: number) => {
    const y0 = Math.round(Math.min(rest, Math.max(top - 2, RIM + 2)));
    for (let j = 0; j < s; j++) for (let i = 0; i < s; i++) {
      const edge = i === 0 || j === 0, dark = i === s - 1 || j === s - 1;
      p.set(cx + i, y0 + j, edge ? 0xffffff : dark ? 0xb8dfe4 : 0xe4f8fa, edge ? 0.92 : 0.6);
    }
  };
  cube(6, BASE - 9, 7); cube(13, BASE - 10, 7); cube(9, BASE - 16, 6);
  for (let y = RIM; y <= BASE; y++) {
    const hw = halfWidth(y);
    p.set(Math.ceil(CX - hw) - 1, y, 0x5b8b92, 0.95); p.set(Math.floor(CX + hw) + 1, y, 0x3f6f78, 0.95);
    if (y > RIM + 2 && y < BASE - 4) { p.set(Math.ceil(CX - hw) + 1, y, 0xffffff, 0.8); if (y < RIM + 16) p.set(Math.ceil(CX - hw) + 2, y, 0xffffff, 0.45); p.set(Math.floor(CX + hw) - 1, y, 0xffffff, 0.3); }
  }
  for (let x = CX - 11; x <= CX + 11; x++) { p.set(x, RIM - 1, 0xf6fffd, 0.95); p.set(x, BASE + 1, 0x3f6f78); }
  if (garnish) {
    wheel(p, CX + 9, RIM - 2, 7, 0.3);
    for (let k = 0; k < 11; k++) { p.set(CX - 5 - k * 0.25, RIM + 1 - k, 0xf3fbf4); p.set(CX - 4 - k * 0.25, RIM + 1 - k, k % 4 < 2 ? 0x4fae7c : 0xf3fbf4); }
  }
  return p;
}

/** Texture for a glass filled 0-1; `done` adds the straw and tangerine wheel. */
export function glassTexture(scene: Phaser.Scene, fill: number, done = false): string {
  if (done) return texture(scene, 'hb-glass-done', () => paintGlass(1, true));
  const k = Math.round(clamp01(fill) * GLASS_LEVELS);
  return texture(scene, `hb-glass-${k}`, () => paintGlass(k / GLASS_LEVELS, false));
}

/** 14x16 golden glass with a slice on the rim. */
export function ensureAdeIcon(scene: Phaser.Scene): string {
  return texture(scene, ADE_ICON, () => {
    const p = new Px(15, 17);
    for (let y = 5; y <= 15; y++) {
      const hw = 4.6 - (y - 5) * 0.12;
      for (let x = Math.ceil(5 - hw); x <= 5 + hw; x++) p.set(x, y, y === 5 ? 0xfff6c8 : y < 8 ? 0xffd866 : y < 11 ? 0xffb52e : y < 14 ? 0xf98f1c : 0xe46a10);
    }
    p.rect(2, 7, 1, 6, 0xfffbe4, 0.85); p.rect(5, 7, 3, 3, 0xfff8dc, 0.75); p.set(7, 9, 0xffd27a);
    p.rect(1, 4, 9, 1, 0xf2fffc);
    wheel(p, 10, 4, 3, 0.2);
    p.outline(0x4a2208);
    return p;
  });
}
