// The Food Truck's bread and what goes on it: the roll in the oven, the split roll on a prep board, and a Po'Boy as it
// is built (filling, garnish, sauce). Rolls are painted pale and tinted by crust, so one texture covers every bake.
import Phaser from 'phaser';
import { CRUSTS, CRUST_THRESHOLDS, GARNISH_COLORS, SAUCE_COLORS, type Crust, type Garnish, type Sauce } from '../../config/truckData';
import { fishTexture } from '../../config/fishData';
import { lerpRGB, rgb } from '../art';
import { Px, hash } from '../hallabong/px';
import { CRITTER, ensureTrapSprites } from '../traps/critters';
import { BOARD } from './layout';

export const ROLL_KEY = 'truck-roll';
const BACK_KEY = 'truck-poboy-back';
const CRUMB_KEY = 'truck-poboy-crumb';
const FRONT_KEY = 'truck-poboy-front';
export const BOARD_KEY = 'truck-board';
export const ROLL_W = 36;
const INK = 0x3a2418;

const mix = (a: number, b: number, t: number): number => { const c = lerpRGB(rgb(a), rgb(b), Math.max(0, Math.min(1, t))); return (c[0] << 16) | (c[1] << 8) | c[2]; };

/** Crust colour along the bake, from raw dough to charcoal, at the band thresholds. */
const CRUST_STOPS: [number, number][] = [
  [0, 0xf6e8c8], [CRUST_THRESHOLDS.Soft, 0xf0cc8c], [CRUST_THRESHOLDS.Golden, 0xe0a04c], [CRUST_THRESHOLDS.Crunchy, 0xbe6e2e],
  [CRUST_THRESHOLDS.Burnt, 0x6e3a1e], [100, 0x2a1a14],
];
export function crustTint(crust: number): number {
  for (let i = 1; i < CRUST_STOPS.length; i++) {
    const [a, ca] = CRUST_STOPS[i - 1], [b, cb] = CRUST_STOPS[i];
    if (crust <= b) return mix(ca, cb, (crust - a) / (b - a));
  }
  return CRUST_STOPS[CRUST_STOPS.length - 1][1];
}
/** The band colours on the oven's crust bar. */
export const BAND_COLORS: Record<Crust, number> = { Doughy: 0xf2e2c0, Soft: 0xecc47e, Golden: 0xe09c3e, Crunchy: 0xa8602a, Burnt: 0x3a2420 };
/** What a pulled roll of each band looks like on the board: the colour at the middle of its band. */
export function crustOfBand(c: Crust): number {
  const i = CRUSTS.indexOf(c);
  const end = i + 1 < CRUSTS.length ? CRUST_THRESHOLDS[CRUSTS[i + 1]] : 100;
  return crustTint((CRUST_THRESHOLDS[c] + end) / 2);
}

/** A whole hoagie roll, side on: a long dome with three scores across the top. Painted near white for tinting. */
function paintRoll(): Px {
  const p = new Px(ROLL_W, 12);
  for (let y = 0; y < 12; y++) for (let x = 0; x < ROLL_W; x++) {
    const u = (x - (ROLL_W - 1) / 2) / (ROLL_W / 2 - 0.5), v = (y - 7) / 5;
    if (u * u * u * u + v * v > 1 || y > 10) continue;
    const lit = -u * 0.4 - v;
    p.set(x, y, lit > 0.7 ? 0xffffff : lit > 0.1 ? 0xf2f0ec : lit > -0.5 ? 0xd8d2c8 : 0xb0a898);
  }
  for (const sx of [9, 17, 25]) for (let k = 0; k < 4; k++) { p.set(sx + k, 3 + (k >> 1), 0xfffaf0); p.set(sx + k, 4 + (k >> 1), 0x9a9080); }
  p.rect(4, 11, ROLL_W - 8, 1, 0x8a8070);
  p.outline(INK);
  return p;
}

/** The split roll on a board: the far crust behind the filling. */
function paintBack(): Px {
  const p = new Px(ROLL_W, 8);
  for (let y = 0; y < 8; y++) for (let x = 0; x < ROLL_W; x++) {
    const u = (x - (ROLL_W - 1) / 2) / (ROLL_W / 2 - 0.5), v = (y - 6) / 6;
    if (u * u * u * u + v * v > 1) continue;
    p.set(x, y, -v > 0.6 ? 0xffffff : -v > 0.2 ? 0xeeeae2 : 0xd0c8bc);
  }
  p.outline(INK);
  return p;
}

/** The soft inside of the split, never tinted by the crust. */
function paintCrumb(): Px {
  const p = new Px(ROLL_W - 4, 4);
  for (let y = 0; y < 4; y++) for (let x = 0; x < ROLL_W - 4; x++) {
    const edge = x < 2 || x > ROLL_W - 7 ? 1 : 0;
    if (edge && y === 0) continue;
    p.set(x, y, hash(x, y) > 0.8 ? 0xe6d2a8 : y === 3 ? 0xead8b2 : 0xfaf0d8);
  }
  return p;
}

/** The near lip of the roll, in front of everything on it. */
function paintFront(): Px {
  const p = new Px(ROLL_W, 6);
  for (let y = 0; y < 6; y++) for (let x = 0; x < ROLL_W; x++) {
    const u = (x - (ROLL_W - 1) / 2) / (ROLL_W / 2 - 0.5), v = y / 5.5;
    if (u * u * u * u + v * v > 1) continue;
    p.set(x, y, y === 0 ? 0xffffff : y < 3 ? 0xe4ded4 : 0xbab2a4);
  }
  p.outline(INK);
  return p;
}

/** A white poly prep board, worn with knife marks, with a hanging hole at one end. */
function paintBoard(): Px {
  const { w, h } = BOARD;
  const p = new Px(w, h + 2);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const corner = Math.min(x, w - 1 - x, y, h - 1 - y);
    if (corner === 0 && (x < 2 || x > w - 3) && (y < 2 || y > h - 3)) continue;
    const n = hash(x >> 1, y);
    p.set(x, y, y === 0 ? 0xffffff : y > h - 4 ? 0xc8ced4 : n > 0.93 ? 0xd4dadf : 0xeef1f3);
  }
  for (let k = 0; k < 9; k++) { const x = 6 + Math.floor(hash(k, 3) * (w - 16)), y = 4 + Math.floor(hash(3, k) * (h - 10)); for (let j = 0; j < 5; j++) p.set(x + j, y + (j >> 1), 0xc4cad0, 0.8); }
  p.ellipse(w - 6, h / 2 - 1, 2, 2, 0x8a96a2);
  p.rect(2, h, w - 4, 2, 0x10141a, 0.35);
  p.outline(0x5a646e);
  return p;
}

function bake(scene: Phaser.Scene, key: string, paint: () => Px): void {
  if (!scene.textures.exists(key)) scene.textures.addCanvas(key, paint().canvas());
}

/** Rolls, Po'Boy parts, prep boards and the shrimp sprite. */
export function ensureBreadTextures(scene: Phaser.Scene): void {
  bake(scene, ROLL_KEY, paintRoll);
  bake(scene, BACK_KEY, paintBack);
  bake(scene, CRUMB_KEY, paintCrumb);
  bake(scene, FRONT_KEY, paintFront);
  bake(scene, BOARD_KEY, paintBoard);
  ensureTrapSprites(scene);
}

/** Batter on the fillet or the shrimp, so the filling reads as fried. */
const FRIED = 0xf2b868;
export const SHRIMP_TEXTURE = CRITTER.shrimp;

/** What is on one board, as far as the drawing cares. `filling` is a species id or 'shrimp'. */
export interface PoBoyLook {
  crust: Crust | null;
  filling: string | null;
  sauce: Sauce | null;
  garnish: Garnish | null;
}

/** A Po'Boy as it is built on a board, centred on (0, 0). */
export class PoBoyView {
  readonly root: Phaser.GameObjects.Container;
  private back: Phaser.GameObjects.Image;
  private crumb: Phaser.GameObjects.Image;
  private front: Phaser.GameObjects.Image;
  private filling: Phaser.GameObjects.Container;
  private dress: Phaser.GameObjects.Graphics;
  private key = '';

  constructor(private scene: Phaser.Scene, x: number, y: number) {
    this.back = scene.add.image(0, -3, BACK_KEY);
    this.crumb = scene.add.image(0, 1, CRUMB_KEY);
    this.filling = scene.add.container(0, 0);
    this.dress = scene.add.graphics();
    this.front = scene.add.image(0, 5, FRONT_KEY);
    this.root = scene.add.container(x, y, [this.back, this.crumb, this.filling, this.dress, this.front]).setVisible(false);
  }

  set(look: PoBoyLook): void {
    const key = JSON.stringify(look);
    if (key === this.key) return;
    this.key = key;
    this.root.setVisible(!!look.crust);
    if (!look.crust) return;
    const tint = crustOfBand(look.crust);
    this.back.setTint(tint);
    this.front.setTint(tint);
    this.filling.removeAll(true);
    if (look.filling === 'shrimp') {
      for (let k = 0; k < 3; k++) this.filling.add(this.scene.add.image(-10 + k * 10, -2 + (k % 2), SHRIMP_TEXTURE).setScale(0.6).setTint(FRIED).setFlipX(k === 1));
    } else if (look.filling) {
      const img = this.scene.add.image(0, -2, fishTexture(look.filling)).setTint(FRIED);
      img.setScale(Math.min(28 / img.width, 9 / img.height));
      this.filling.add(img);
    }
    const g = this.dress.clear();
    if (look.garnish) paintGarnish(g, look.garnish);
    if (look.sauce) paintSauce(g, look.sauce);
  }

  /** A copy of what is on the board, for the flight to the guest. */
  snapshot(): Phaser.GameObjects.Container {
    const copy = new PoBoyView(this.scene, this.root.x, this.root.y);
    copy.set(JSON.parse(this.key) as PoBoyLook);
    return copy.root.setVisible(true);
  }
}

/** Garnish tucked along the roll, drawn over the filling so it shows. */
function paintGarnish(g: Phaser.GameObjects.Graphics, garnish: Garnish): void {
  const c = GARNISH_COLORS[garnish];
  if (garnish === 'Slaw') {
    for (let k = 0; k < 14; k++) {
      const x = -15 + k * 2.2, y = -4 + (k % 3);
      g.fillStyle(k % 4 === 0 ? 0xf4f0dc : c).fillRect(Math.round(x), y, 2, 1);
      if (k % 3 === 1) g.fillStyle(0xb894c8).fillRect(Math.round(x) + 1, y + 1, 1, 1);
    }
  } else if (garnish === 'Pickles') {
    for (const x of [-11, -1, 9]) {
      g.fillStyle(0x2c4a1c).fillEllipse(x, -3, 6, 4);
      g.fillStyle(c).fillEllipse(x, -3.5, 5, 3);
      g.fillStyle(0xc8e08a).fillRect(x - 1, -4, 2, 1);
    }
  } else if (garnish === 'Perilla') {
    for (const [x, a] of [[-12, -0.4], [-2, 0.2], [8, -0.2]] as const) {
      g.fillStyle(0x1e4a2a);
      g.fillTriangle(x - 4, -3 + a * 4, x + 4, -3 - a * 4, x, -7);
      g.fillTriangle(x - 4, -3 + a * 4, x + 4, -3 - a * 4, x, 0);
      g.fillStyle(c).fillTriangle(x - 3, -3 + a * 3, x + 3, -3 - a * 3, x, -6);
      g.fillStyle(0x9ac88a).fillRect(x - 2, -3, 4, 0.5);
    }
  }
}

/** A zigzag of sauce along the top of the filling. */
function paintSauce(g: Phaser.GameObjects.Graphics, sauce: Sauce): void {
  const c = SAUCE_COLORS[sauce];
  const pts = Array.from({ length: 9 }, (_, k) => ({ x: -14 + k * 3.5, y: -4 + (k % 2 ? 2 : -1) }));
  g.lineStyle(2, mix(c, 0x3a1a10, 0.35), 0.8).beginPath();
  g.moveTo(pts[0].x, pts[0].y + 0.5);
  for (const p of pts.slice(1)) g.lineTo(p.x, p.y + 0.5);
  g.strokePath();
  g.lineStyle(1.2, c, 1).beginPath();
  g.moveTo(pts[0].x, pts[0].y);
  for (const p of pts.slice(1)) g.lineTo(p.x, p.y);
  g.strokePath();
}

/** The filling waiting in the cold rail, or being dragged to a roll. */
export function fillingSprite(scene: Phaser.Scene, filling: string, x: number, y: number): Phaser.GameObjects.Container {
  const c = scene.add.container(x, y);
  if (filling === 'shrimp') {
    for (let k = 0; k < 3; k++) c.add(scene.add.image(-9 + k * 9, (k % 2) * 2 - 1, SHRIMP_TEXTURE).setScale(0.75).setFlipX(k === 1));
  } else {
    const img = scene.add.image(0, 0, fishTexture(filling));
    img.setScale(Math.min(34 / img.width, 16 / img.height));
    c.add(img);
  }
  return c;
}
