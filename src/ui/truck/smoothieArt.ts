// The Food Truck's Smoothie Station: the 2D Lite cart beside the oven (blender, tonight's jug, a crate of fruit), the
// smoothie cup that pops up with a tip, and the big blender drawn in the station's close-up.
import Phaser from 'phaser';
import { BLEND } from '../../config/truckData';
import { fruitById, type FruitId } from '../../config/fruitStandData';
import { css, lerpRGB, rgb } from '../art';
import { jugLevel, type Jug } from '../cooking/juicerStand';
import { fruitIcon } from '../fruit/fruitArt';
import { paintJug } from '../fruit/standArt';
import { Px, hash } from '../hallabong/px';
import { SMOOTHIE_AT } from './layout';

const INK = 0x1c1a24;
const STATION_KEY = 'truck-station';
const mix = (a: number, b: number, t: number): number => { const c = lerpRGB(rgb(a), rgb(b), Math.max(0, Math.min(1, t))); return (c[0] << 16) | (c[1] << 8) | c[2]; };

/** A blended smoothie: the two fruits' colours, a little creamy. */
export const smoothieTint = (fruit: FruitId, second: FruitId | null | undefined): number =>
  mix(second ? mix(fruitById(fruit).tint, fruitById(second).tint, 0.45) : fruitById(fruit).tint, 0xfff4e8, 0.15);

/** Copy a 24 px fruit icon at half size into the station's pixels. */
function smallFruit(p: Px, id: FruitId, x: number, y: number): void {
  const img = fruitIcon(id).getContext('2d')!.getImageData(0, 0, 24, 24).data;
  for (let j = 0; j < 12; j++) for (let i = 0; i < 12; i++) { const o = (j * 2 * 24 + i * 2) * 4; if (img[o + 3] > 128) p.set(x + i, y + j, [img[o], img[o + 1], img[o + 2]]); }
}

function paintStation(jug: Jug): HTMLCanvasElement {
  const { w, h } = SMOOTHIE_AT;
  const p = new Px(w, h);
  const level = jugLevel(jug), full = level > 0 && !!jug.mix;
  // Mint cart with a steel top, set apart from the stainless line.
  for (let y = 44; y < h; y++) for (let x = 1; x < w - 1; x++) p.set(x, y, y % 10 === 9 ? 0x4aa898 : hash(x >> 2, y >> 3) > 0.7 ? 0x86dcc8 : 0x7cd4c0);
  p.rect(1, 44, w - 2, 1, 0xb8f0e0);
  p.rect(0, 40, w, 5, 0xc8d4dc); p.rect(0, 40, w, 1, 0xf4fafc); p.rect(0, 44, w, 1, 0x56606a);
  // A crate of fruit on the cart's front: tonight's pick and the rest of the shelf.
  p.rect(8, 52, w - 16, 18, 0x8a5a34); p.rect(8, 52, w - 16, 1, 0xc98f58); p.rect(8, 60, w - 16, 1, 0x5a3422);
  const shown: FruitId[] = [jug.fruit, jug.mix ?? 'mango', 'lime', 'strawberry'];
  shown.forEach((id, i) => smallFruit(p, id, 10 + i * 14, 47 + (i % 2)));
  // Blender: red base with a dial, glass jar with a little of the last blend in it.
  p.rect(8, 30, 20, 10, 0xd84a38); p.rect(8, 30, 20, 1, 0xff8a70); p.rect(8, 39, 20, 1, 0x8a2a28);
  p.ellipse(18, 35, 2.5, 2.5, 0xf4f0e8); p.rect(18, 33, 1, 2, INK);
  for (let y = 6; y < 30; y++) {
    const inset = y < 10 ? 0 : Math.round((y - 10) / 8);
    for (let x = 9 + inset; x < 27 - inset; x++) {
      const smoothie = full && y > 22;
      p.set(x, y, smoothie ? mix(smoothieTint(jug.fruit, jug.mix), 0xffffff, x < 12 ? 0.3 : 0) : 0xa6e2ec, smoothie ? 1 : x < 12 ? 0.5 : 0.3);
    }
    p.set(8 + inset, y, 0x4f7f8c); p.set(27 - inset, y, 0x3c6672);
  }
  p.rect(8, 4, 20, 3, 0x2a2a34); p.rect(15, 2, 6, 2, 0x2a2a34);
  // Tonight's jug.
  paintJug(p, 36, 8, 24, 30, { tint: level > 0 ? smoothieTint(jug.fruit, jug.mix) : null, fill: level });
  p.outline(INK);
  return p.canvas();
}

/** The station's sprite, repainted whenever the jug changes. Scenery: the 3D set draws its own. */
export class SmoothieStationArt {
  private tex: Phaser.Textures.CanvasTexture;

  constructor(scene: Phaser.Scene, jug: Jug) {
    const { w, h } = SMOOTHIE_AT;
    this.tex = scene.textures.exists(STATION_KEY) ? scene.textures.get(STATION_KEY) as Phaser.Textures.CanvasTexture : scene.textures.createCanvas(STATION_KEY, w, h)!;
    scene.add.image(SMOOTHIE_AT.x, SMOOTHIE_AT.y, STATION_KEY).setOrigin(0).setDepth(5);
    this.show(jug);
  }

  show(jug: Jug): void {
    this.tex.clear();
    this.tex.getContext().drawImage(paintStation(jug), 0, 0);
    this.tex.refresh();
  }
}

/** A tall smoothie cup with a straw, as a Phaser texture (for the tip pop) and a canvas (for the HUD). */
export function smoothieCup(fruit: FruitId, second: FruitId | null | undefined): HTMLCanvasElement {
  const p = new Px(14, 22), c = smoothieTint(fruit, second);
  p.rect(9, 0, 2, 8, 0xff6a8a); p.rect(9, 0, 1, 8, 0xffb0c0);
  for (let y = 5; y < 21; y++) {
    const inset = Math.round((y - 5) / 6);
    for (let x = 1 + inset; x < 13 - inset; x++) p.set(x, y, y < 7 ? mix(c, 0xffffff, 0.55) : y % 5 === 0 ? mix(c, 0xffffff, 0.25) : x < 4 ? mix(c, 0xffffff, 0.3) : c);
  }
  if (second) for (let y = 8; y < 20; y += 3) p.rect(4, y, 6, 1, mix(fruitById(second).tint, 0xffffff, 0.2), 0.8);
  p.rect(0, 4, 14, 1, 0xf4fafc);
  p.outline(INK);
  return p.canvas();
}

export function smoothieCupTexture(scene: Phaser.Scene, fruit: FruitId, second: FruitId | null | undefined): string {
  const key = `truck-cup-${fruit}-${second ?? 'none'}`;
  if (!scene.textures.exists(key)) scene.textures.addCanvas(key, smoothieCup(fruit, second));
  return key;
}

// ---------- the big blender in the close-up ----------
export const BLENDER_W = 48, BLENDER_H = 80;
const JAR = { x: 9, y: 8, w: 30, h: 50 };

/** Draw the close-up blender: the jar fills to `level` (0-1) with the line marked, swirling while it runs. */
export function drawBlender(ctx: CanvasRenderingContext2D, look: { fruits: FruitId[]; level: number; running: boolean; t: number; done: boolean }): void {
  const box = (x: number, y: number, w: number, h: number, c: number, a = 1) => { ctx.fillStyle = css(rgb(c), a); ctx.fillRect(x, y, w, h); };
  ctx.clearRect(0, 0, BLENDER_W, BLENDER_H);
  const shake = look.running ? Math.round(Math.sin(look.t * 60)) : 0;
  const jx = JAR.x + shake, depth = JAR.h - 4, floor = JAR.y + JAR.h - 2;
  // Base and dial.
  box(5, 58, 38, 18, INK); box(6, 59, 36, 16, 0xd84a38); box(6, 59, 36, 2, 0xff8a70); box(6, 73, 36, 2, 0x8a2a28);
  box(21, 63, 6, 6, 0xf4f0e8); box(23, 63, 2, 3, look.running ? 0x2ad07a : INK);
  // Glass jar.
  box(jx - 1, JAR.y - 1, JAR.w + 2, JAR.h + 1, 0x3c6672);
  box(jx, JAR.y, JAR.w, JAR.h, 0xa6e2ec, 0.35);
  const [a, b] = look.fruits;
  const top = Math.round(floor - depth * look.level);
  if (a && look.level > 0) {
    const ca = fruitById(a).tint, cb = b ? fruitById(b).tint : ca, blend = smoothieTint(a, b ?? null);
    for (let y = top; y < floor; y++) {
      const band = Math.sin(y * 0.7 + look.t * (look.running ? 18 : 0)) > 0.2;
      const c = look.done ? blend : mix(band ? ca : cb, blend, Math.min(1, look.level * 1.3));
      box(jx, y, JAR.w, 1, y === top ? mix(c, 0xffffff, 0.5) : c);
    }
    box(jx + 2, top + 1, 2, floor - top - 1, 0xffffff, 0.3);
  }
  // Fruit waiting in the jar before the first pulse.
  if (look.level <= 0) look.fruits.forEach((id, i) => ctx.drawImage(fruitIcon(id), 0, 0, 24, 24, jx + 3 + i * 12, floor - 14 - (i % 2) * 3, 14, 14));
  // The line to stop on, and the band around it that counts as right on it.
  const lineY = Math.round(floor - depth * BLEND.line), win = Math.round(depth * BLEND.window);
  box(jx - 4, lineY - win, 3, win * 2 + 1, 0x2ad07a, 0.55);
  for (let x = jx - 4; x < jx + JAR.w + 4; x += 3) box(x, lineY, 2, 1, 0xffffff);
  box(jx + JAR.w + 1, lineY - win, 3, win * 2 + 1, 0x2ad07a, 0.55);
  // Lid and highlights.
  box(jx - 2, JAR.y - 4, JAR.w + 4, 4, 0x2a2a34); box(jx + 10, JAR.y - 7, 10, 3, 0x2a2a34);
  box(jx + 1, JAR.y + 2, 1, JAR.h - 6, 0xffffff, 0.7);
}
