// The Food Truck's rolls and what goes on them: tonight's rolls on their cooling rack, the split roll on a prep board, and
// a Po'Boy as it is built (filling, garnish, sauce). Rolls are painted pale and dyed for each batch.
import Phaser from 'phaser';
import { GARNISH_COLORS, SAUCE_COLORS, type Garnish, type Sauce } from '../../config/truckData';
import { fishTexture } from '../../config/fishData';
import { lerpRGB, rgb } from '../art';
import { dyed } from '../dye';
import { Px, hash } from '../hallabong/px';
import { CRITTER, ensureTrapSprites } from '../traps/critters';
import type { BreadLook } from './bakeArt';
import { BOARD, BREAD_RACK } from './layout';

export const ROLL_KEY = 'truck-roll';
const ROLL_GLOSS_KEY = 'truck-roll-gloss';
const ROLL_FLOUR_KEY = 'truck-roll-flour';
const BACK_GLOSS_KEY = 'truck-poboy-back-gloss';
const FRONT_GLOSS_KEY = 'truck-poboy-front-gloss';
const RACK_KEY = 'truck-bread-rack';
const BACK_KEY = 'truck-poboy-back';
const CRUMB_KEY = 'truck-poboy-crumb';
const FRONT_KEY = 'truck-poboy-front';
export const BOARD_KEY = 'truck-board';
const ROLL_W = 36;
const INK = 0x3a2418;

const mix = (a: number, b: number, t: number): number => { const c = lerpRGB(rgb(a), rgb(b), Math.max(0, Math.min(1, t))); return (c[0] << 16) | (c[1] << 8) | c[2]; };

/** A whole hoagie roll, side on: a long dome with three scores across the top. Painted near white for dyeing. */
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

/** White highlights for a glossy golden roll: `rows` are [x, y, length]. */
function paintGloss(w: number, h: number, rows: [number, number, number][]): Px {
  const p = new Px(w, h);
  for (const [x, y, n] of rows) p.rect(x, y, n, 1, 0xfff8dc, 0.9);
  return p;
}

/** Loose flour on a plain roll. */
function paintFlour(): Px {
  const p = new Px(ROLL_W, 12);
  for (let k = 0; k < 26; k++) p.set(5 + Math.floor(hash(k, 5) * 26), 3 + Math.floor(hash(5, k) * 5), 0xfffaf0, 0.75);
  return p;
}

/** The wire cooling rack the rolls stand on: a back rail, the wires and two feet. */
function paintRack(): Px {
  const { w, h } = BREAD_RACK, p = new Px(w, h);
  p.rect(1, h - 2, w - 2, 2, 0x10141a, 0.35);
  p.rect(0, h - 6, w, 1, 0xf0f6f8); p.rect(0, h - 5, w, 1, 0x7a8692);
  for (let x = 2; x < w - 1; x += 4) p.rect(x, h - 5, 1, 2, 0xc8d4dc);
  for (const x of [3, w - 5]) { p.rect(x, h - 4, 2, 3, 0xaab6be); p.set(x + 1, h - 2, 0x56606a); }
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

/** Rolls, their rack, Po'Boy parts, prep boards and the shrimp sprite. */
export function ensureBreadTextures(scene: Phaser.Scene): void {
  bake(scene, ROLL_KEY, paintRoll);
  bake(scene, BACK_KEY, paintBack);
  bake(scene, CRUMB_KEY, paintCrumb);
  bake(scene, FRONT_KEY, paintFront);
  bake(scene, ROLL_GLOSS_KEY, () => paintGloss(ROLL_W, 12, [[7, 3, 7], [6, 4, 3], [16, 2, 6], [23, 3, 5]]));
  bake(scene, ROLL_FLOUR_KEY, paintFlour);
  bake(scene, BACK_GLOSS_KEY, () => paintGloss(ROLL_W, 8, [[7, 2, 8], [6, 3, 3], [18, 1, 6], [26, 2, 3]]));
  bake(scene, FRONT_GLOSS_KEY, () => paintGloss(ROLL_W, 6, [[5, 1, 10], [17, 1, 3], [5, 2, 3]]));
  bake(scene, RACK_KEY, paintRack);
  bake(scene, BOARD_KEY, paintBoard);
  ensureTrapSprites(scene);
}

/** Batter on the fillet or the shrimp, so the filling reads as fried. */
const FRIED = 0xf2b868;
export const SHRIMP_TEXTURE = CRITTER.shrimp;

/** A whole roll: dyed crust, glossy from a Golden Batch and floury from the others. */
function rollSprite(scene: Phaser.Scene, x: number, y: number, bread: BreadLook): Phaser.GameObjects.Container {
  return scene.add.container(x, y, [
    scene.add.image(0, 0, dyed(scene, ROLL_KEY, bread.tint)),
    scene.add.image(0, 0, bread.golden ? ROLL_GLOSS_KEY : ROLL_FLOUR_KEY).setAlpha(bread.golden ? 1 : 0.8),
  ]);
}

/** Tonight's batch cooling on the counter: a rack with three rolls stacked on it, its top left corner at (0, 0). */
export function breadRack(scene: Phaser.Scene, bread: BreadLook): Phaser.GameObjects.Container {
  const { x, y, w, h } = BREAD_RACK, mid = w / 2;
  return scene.add.container(x, y, [
    scene.add.image(0, 0, RACK_KEY).setOrigin(0),
    rollSprite(scene, mid, h - 11, bread), rollSprite(scene, mid - 1, h - 19, bread), rollSprite(scene, mid + 1, h - 27, bread),
  ]);
}

/** What is on one board, as far as the drawing cares. `filling` is a species id or 'shrimp'. */
export interface PoBoyLook {
  /** The guest's roll, or null on an empty board. */
  bread: BreadLook | null;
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
  private gloss: Phaser.GameObjects.Image[];
  private filling: Phaser.GameObjects.Container;
  private dress: Phaser.GameObjects.Graphics;
  private key = '';

  constructor(private scene: Phaser.Scene, x: number, y: number) {
    this.back = scene.add.image(0, -3, BACK_KEY);
    this.crumb = scene.add.image(0, 1, CRUMB_KEY);
    this.filling = scene.add.container(0, 0);
    this.dress = scene.add.graphics();
    this.front = scene.add.image(0, 5, FRONT_KEY);
    const shine = [scene.add.image(0, -3, BACK_GLOSS_KEY), scene.add.image(0, 5, FRONT_GLOSS_KEY)];
    this.gloss = shine;
    this.root = scene.add.container(x, y, [this.back, shine[0], this.crumb, this.filling, this.dress, this.front, shine[1]]).setVisible(false);
  }

  set(look: PoBoyLook): void {
    const key = JSON.stringify(look);
    if (key === this.key) return;
    this.key = key;
    const { bread } = look;
    this.root.setVisible(!!bread);
    if (!bread) return;
    this.back.setTexture(dyed(this.scene, BACK_KEY, bread.tint));
    this.front.setTexture(dyed(this.scene, FRONT_KEY, bread.tint));
    for (const g of this.gloss) g.setVisible(bread.golden);
    this.filling.removeAll(true);
    if (look.filling === 'shrimp') {
      for (let k = 0; k < 3; k++) this.filling.add(this.scene.add.image(-10 + k * 10, -2 + (k % 2), dyed(this.scene, SHRIMP_TEXTURE, FRIED)).setScale(0.6).setFlipX(k === 1));
    } else if (look.filling) {
      const img = this.scene.add.image(0, -2, dyed(this.scene, fishTexture(look.filling), FRIED));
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
