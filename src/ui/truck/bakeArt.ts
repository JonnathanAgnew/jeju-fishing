// Pixel art for the Batch Bake: the dough as it's kneaded, the long loaves, the tray and the tools. Dough and loaves are
// gameplay sprites, drawn over the bench and the oven in 3D and 2D Lite alike. Loaves are painted pale and
// dyed by crust.
import Phaser from 'phaser';
import type { BatchId } from '../../config/truckData';
import { bayer, lerpRGB, rgb } from '../art';
import { dyed } from '../dye';
import { Px, clamp01, hash, texture } from '../hallabong/px';

const INK = 0x3a2418;

const mix = (a: number, b: number, t: number): number => { const c = lerpRGB(rgb(a), rgb(b), clamp01(t)); return (Math.round(c[0]) << 16) | (Math.round(c[1]) << 8) | Math.round(c[2]); };

/** Crust between two shades, 0-100: small enough to look smooth, big enough to keep the dyed textures few. */
const CRUST_STEP = 2;
/** Loaf colour along the bake, from raw dough (0) to dark (100). Golden brown sits in BAKE.golden. */
const CRUST_STOPS: [number, number][] = [[0, 0xf8ecd2], [35, 0xf0d39c], [55, 0xe8b25c], [67, 0xdc9036], [82, 0xad6028], [100, 0x6e3e20]];
export function crustTint(at: number): number {
  const crust = Math.round(at / CRUST_STEP) * CRUST_STEP;
  for (let i = 1; i < CRUST_STOPS.length; i++) {
    const [a, ca] = CRUST_STOPS[i - 1], [b, cb] = CRUST_STOPS[i];
    if (crust <= b) return mix(ca, cb, (crust - a) / (b - a));
  }
  return CRUST_STOPS[CRUST_STOPS.length - 1][1];
}

/** How tonight's rolls look in service. */
export interface BreadLook { tint: number; golden: boolean; }
/** How far each batch's crust fades to a plain, floury brown. */
const PLAIN: Record<BatchId, number> = { golden: 0, warm: 0.3, homemade: 0.5 };
/** The rolls of a batch pulled at `crust`. Even the palest and darkest trays end up fit to eat. */
export const breadLook = (batch: BatchId, crust: number): BreadLook =>
  ({ tint: mix(crustTint(Phaser.Math.Clamp(crust, 42, 90)), 0xcdb08a, PLAIN[batch]), golden: batch === 'golden' });

// ---------- dough ----------
export const DOUGH_STAGES = 4;
const DOUGH_W = 176, DOUGH_H = 54;
/** The dough after `stage` folds: shaggy at first, smoother and plumper each time, with the last fold's seam on it. */
export function doughTexture(scene: Phaser.Scene, stage: number): string {
  return texture(scene, `truck-dough-${stage}`, () => {
    const p = new Px(DOUGH_W, DOUGH_H), cx = DOUGH_W / 2, cy = DOUGH_H / 2, rough = 1 - stage / (DOUGH_STAGES - 1);
    const rx = 76 + stage * 3, ry = 18 + stage * 2;
    for (let y = 1; y < DOUGH_H - 1; y++) for (let x = 1; x < DOUGH_W - 1; x++) {
      const u = (x - cx) / rx, v = (y - cy) / ry, a = Math.atan2(v, u);
      const edge = 1 + rough * (0.07 * Math.sin(a * 7 + 1) + 0.05 * Math.sin(a * 13 + 4));
      const d = (Math.abs(u) ** 2.8 + Math.abs(v) ** 2.4) / edge;
      if (d > 1) continue;
      const lump = rough * 0.35 * (Math.sin(x * 0.23 + y * 0.31) * Math.sin(y * 0.42 - x * 0.09));
      const lit = 0.62 - v * 0.55 - u * 0.16 - d ** 3 * 0.45 + lump + (bayer(x, y) - 0.5) * 0.16;
      p.set(x, y, lit > 0.95 ? 0xfffaec : lit > 0.62 ? 0xfaefd4 : lit > 0.3 ? 0xf0dfb8 : lit > 0.02 ? 0xdec594 : 0xc4a470);
    }
    for (let k = 0; k < stage; k++) for (let i = 0; i < 90; i++) {
      const t = i / 89, x = cx - 52 + k * 9 + t * (96 - k * 6), y = cy - 7 + k * 6 + Math.sin(t * Math.PI) * (5 - k * 2);
      const fade = Math.sin(t * Math.PI);
      p.set(x, y, 0xb8945e, fade * 0.8); p.set(x, y + 1, 0xfffaec, fade * 0.9);
    }
    for (let k = 0; k < 40 * rough; k++) p.set(30 + hash(k, 1) * 116, 12 + hash(1, k) * 28, 0xffffff, 0.8);
    p.outline(INK);
    return p;
  });
}

// ---------- loaves ----------
export interface LoafSize { w: number; h: number; }
/** Lying in front of you on the bench, and behind each other in the oven. */
export const BENCH_LOAF: LoafSize = { w: 180, h: 18 };
export const OVEN_LOAF: LoafSize = { w: 146, h: 14 };

const inLoaf = (x: number, y: number, { w, h }: LoafSize): number | null => {
  const u = (x - (w - 1) / 2) / (w / 2 - 1), half = (h / 2 - 1) * Math.sqrt(Math.max(0, 1 - Math.abs(u) ** 6));
  const v = (y - (h - 1) / 2) / Math.max(0.01, half);
  return Math.abs(v) <= 1 && half > 1 ? v : null;
};
const sizeKey = (part: string, s: LoafSize) => `truck-loaf-${part}-${s.w}`;

function paintLoaf(s: LoafSize): Px {
  const p = new Px(s.w, s.h);
  for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) {
    const v = inLoaf(x, y, s);
    if (v === null) continue;
    const lit = -v + (bayer(x, y) - 0.5) * 0.35 + (hash(x >> 2, y) - 0.5) * 0.12;
    p.set(x, y, lit > 0.6 ? 0xffffff : lit > 0.05 ? 0xf4f0ea : lit > -0.45 ? 0xdcd4c8 : lit > -0.8 ? 0xb8ac9c : 0x988a7a);
  }
  p.outline(INK);
  return p;
}
/** Butter: a long wet highlight with breaks in it. */
function paintGloss(s: LoafSize): Px {
  const p = new Px(s.w, s.h), y0 = Math.round(s.h * 0.28);
  for (let x = 5; x < s.w - 6; x++) {
    if (hash(x >> 3, 7) > 0.16) p.set(x, y0, 0xfffbe4, 0.95);
    if (hash(x >> 3, 9) > 0.5) p.set(x, y0 + 1, 0xfff0b8, 0.75);
    if (hash(x >> 2, 11) > 0.72) p.set(x, y0 - 1, 0xffffff, 0.7);
    for (let y = 2; y < s.h - 2; y++) if (inLoaf(x, y, s) !== null) p.set(x, y, 0xffc040, 0.12);
  }
  return p;
}
/** One slanting slash: an ear of crust over the pale crumb it opened. */
function paintSlash(s: LoafSize): Px {
  const w = Math.round(s.w * 0.14), h = s.h - 5, p = new Px(w, h);
  for (let x = 0; x < w; x++) {
    const t = x / (w - 1), y = Math.round((1 - t) * (h - 5)) + 1, open = Math.sin(t * Math.PI) > 0.5 ? 2 : 1;
    p.set(x, y - 1, 0x7a4a24, 0.75);
    p.rect(x, y, 1, open, 0xfff2d2);
    p.set(x, y + open, 0xc89a5c, 0.8);
  }
  return p;
}

/** Where a loaf's three slashes sit either side of the one you pressed, along its length. */
const SLASH_GAP = 0.2;

/** One loaf: crust, slashes and butter, each set on its own as the bake goes. */
export class LoafSprite {
  readonly root: Phaser.GameObjects.Container;
  private crust: Phaser.GameObjects.Image;
  private gloss: Phaser.GameObjects.Image;
  private slashes: Phaser.GameObjects.Image[];

  constructor(scene: Phaser.Scene, x: number, y: number, private size: LoafSize) {
    this.crust = scene.add.image(0, 0, texture(scene, sizeKey('crust', size), () => paintLoaf(size)));
    this.gloss = scene.add.image(0, 0, texture(scene, sizeKey('gloss', size), () => paintGloss(size))).setVisible(false);
    this.slashes = [0, -1, 1].map(() => scene.add.image(0, 0, texture(scene, sizeKey('slash', size), () => paintSlash(size))).setVisible(false));
    const shadow = scene.add.ellipse(0, size.h / 2 - 1, size.w - 6, 6, 0x2a1408, 0.35);
    this.root = scene.add.container(x, y, [shadow, this.crust, ...this.slashes, this.gloss]);
  }

  tint(color: number): this { this.crust.setTexture(dyed(this.root.scene, sizeKey('crust', this.size), color)); return this; }
  /** Slashed at `u` along the loaf, 0-1: that slash first, then its two neighbours. */
  cut(u: number, count = 3): this {
    [0, -1, 1].forEach((side, i) => {
      const at = u + side * SLASH_GAP;
      this.slashes[i].setVisible(i < count && at > 0.08 && at < 0.92).setX(Math.round((at - 0.5) * this.size.w));
    });
    return this;
  }
  /** Buttered `k` of the way along, 0-1, from the left or the right. */
  butter(k: number, fromRight = false): this {
    const { w, h } = this.size, n = Math.round(w * clamp01(k));
    this.gloss.setVisible(n > 0).setCrop(fromRight ? w - n : 0, 0, n, h);
    return this;
  }
}

// ---------- tray and tools ----------
export const trayTexture = (scene: Phaser.Scene): string => texture(scene, 'truck-tray', () => {
  const w = 200, h = 68, p = new Px(w, h);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const rim = Math.min(x - 1, w - 2 - x, y - 1, h - 2 - y);
    p.set(x, y, rim < 1 ? 0xc2ccd4 : rim < 3 ? 0x76828e : mix(0x4a545e, 0x5c6873, y / h + (hash(x >> 3, y) - 0.5) * 0.4));
  }
  p.rect(4, h - 4, w - 8, 1, 0xa2aeb8);
  p.outline(0x1c1a24);
  return p;
});

/** Floured maple rolling pin, end on to the way it rolls. */
export const pinTexture = (scene: Phaser.Scene): string => texture(scene, 'truck-pin', () => {
  const p = new Px(14, 74);
  p.rect(5, 1, 4, 72, 0x9a5a2c); p.rect(5, 1, 1, 72, 0xd08a4c); p.rect(4, 1, 6, 4, 0xb87038); p.rect(4, 69, 6, 4, 0xb87038);
  for (let y = 11; y < 63; y++) for (let x = 1; x < 13; x++) p.set(x, y, x < 3 ? 0xf6d8a4 : x < 6 ? 0xe8bc7c : x < 10 ? 0xd09a58 : 0xa87038);
  for (let k = 0; k < 60; k++) p.set(2 + hash(k, 2) * 9, 12 + hash(2, k) * 49, 0xfffaf0, 0.8);
  p.outline(INK);
  return p;
});

/** The baker's blade: a curved razor on a wooden handle, its tip at the bottom left. */
export const bladeTexture = (scene: Phaser.Scene): string => texture(scene, 'truck-blade', () => {
  const p = new Px(30, 30);
  for (let k = 0; k < 15; k++) { p.rect(13 + k, 14 - k, 3, 3, 0xa8602c); p.set(13 + k, 14 - k, 0xe0a060); }
  for (let k = 0; k < 13; k++) { const y = 27 - k, x = 2 + k + Math.round(Math.sin((k / 12) * Math.PI) * -2); p.rect(x, y, 4, 1, 0xdfe9ee); p.set(x, y, 0xffffff); p.set(x + 3, y, 0x8a96a2); }
  p.outline(0x1c1a24);
  return p;
});

/** The pastry brush, bristles down and yellow with butter. */
export const brushTexture = (scene: Phaser.Scene): string => texture(scene, 'truck-brush', () => {
  const p = new Px(18, 42);
  p.rect(7, 1, 4, 24, 0xb06a32); p.rect(7, 1, 1, 24, 0xe0a060); p.rect(4, 23, 10, 5, 0xc8d4dc); p.rect(4, 23, 10, 1, 0xffffff); p.rect(4, 27, 10, 1, 0x7a8692);
  for (let x = 3; x < 15; x++) for (let y = 28; y < 38 + ((x * 5) % 3); y++) p.set(x, y, y > 34 ? 0xffcf4a : x % 3 ? 0xf2dcae : 0xd0ac70);
  p.outline(INK);
  return p;
});

// ---------- steam and flour ----------
interface Puff { s: Phaser.GameObjects.Image; vx: number; vy: number; life: number; max: number; alpha: number; }
export class Puffs {
  private list: Puff[] = [];
  constructor(private scene: Phaser.Scene) {}

  /** One wisp of steam. */
  steam(x: number, y: number, depth: number): void { this.add(x, y, depth, 0xf8f2ea, 0.5, 6, [-20, -10], 1.3); }
  /** A burst of flour, `n` puffs over `spread` px. */
  flour(x: number, y: number, n: number, spread: number, depth: number): void {
    for (let k = 0; k < n; k++) this.add(x + Phaser.Math.FloatBetween(-spread, spread), y + Phaser.Math.FloatBetween(-6, 6), depth, 0xfff8ea, 0.75, 34, [-34, -4], 0.6);
  }

  private add(x: number, y: number, depth: number, tint: number, alpha: number, drift: number, rise: [number, number], max: number): void {
    const s = this.scene.add.image(x, y, dyed(this.scene, 'smoke', tint)).setAlpha(alpha).setDepth(depth).setScale(0.7);
    this.list.push({ s, vx: Phaser.Math.FloatBetween(-drift, drift), vy: Phaser.Math.FloatBetween(...rise), life: 0, max: max * Phaser.Math.FloatBetween(0.7, 1.1), alpha });
  }

  update(dt: number): void {
    this.list = this.list.filter((p) => {
      p.life += dt;
      const k = p.life / p.max;
      if (k >= 1) { p.s.destroy(); return false; }
      p.s.setPosition(p.s.x + p.vx * dt, p.s.y + p.vy * dt).setAlpha(p.alpha * (1 - k)).setScale(0.7 + k);
      return true;
    });
  }
}
