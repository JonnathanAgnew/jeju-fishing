// People as Phaser textures: a sheet of poses with its breathing, walking and sitting animations, or a single still.
import type Phaser from 'phaser';
import type { Raster } from '../fish/raster';
import { addHiResSheet, addHiResTexture, SPRITE_DENSITY } from '../hires';
import { BODY_FRAME, type FramePose, paintPerson, type Person, type Pose, STAND } from './person';
import type { Frame } from './solids';

export interface PersonKeys { texture: string; idle: string; walk: string; sit: string }
type Box = Omit<Frame, 'density'>;

const pose = (legs: FramePose['legs'], bob: number, blink = false, look = 0, swing = 0): Pose => ({ legs, bob, blink, look, swing });
/** One frame each: up, down (the breath out) and blinking, four steps to the right, then the same three sitting. */
const POSES: Pose[] = [
  pose('stand', 0), pose('stand', 1), pose('stand', 0, true),
  pose('stepL', 1, false, 1, 1), pose('stand', 0, false, 1), pose('stepR', 1, false, 1, -1), pose('stand', 0, false, 1),
  pose('sit', 0), pose('sit', 1), pose('sit', 0, true),
];
const STANDING = 3;
// A slow breath with one quick blink roughly every 3 seconds. [frame offset, ms]
const BREATH: [number, number][] = [[0, 520], [1, 520], [0, 520], [1, 520], [0, 380], [2, 130], [0, 90], [1, 520]];

export function rasterCanvas(r: Raster, into?: HTMLCanvasElement): HTMLCanvasElement {
  const c = into ?? document.createElement('canvas');
  if (c.width !== r.w || c.height !== r.h) { c.width = r.w; c.height = r.h; }
  c.getContext('2d')!.putImageData(new ImageData(r.data, r.w, r.h), 0, 0);
  return c;
}
export const personCanvas = (p: Person, at: Pose = STAND, density = SPRITE_DENSITY, box: Box = BODY_FRAME, into?: HTMLCanvasElement): HTMLCanvasElement => rasterCanvas(paintPerson(p, at, density, box), into);

/** Equal pictures side by side, `cols` to a row. */
export function stripCanvas(cells: Raster[], cols = cells.length): HTMLCanvasElement {
  const { w, h } = cells[0], c = document.createElement('canvas');
  c.width = w * cols; c.height = h * Math.ceil(cells.length / cols);
  const ctx = c.getContext('2d')!;
  cells.forEach((r, i) => ctx.putImageData(new ImageData(r.data, r.w, r.h), (i % cols) * w, Math.floor(i / cols) * h));
  return c;
}

/**
 * Build (once per key) someone's sheet and animations. A density above the usual one is for figures shown large:
 * those only stand and breathe. `oneArm` leaves out the arm that holds a rod.
 */
export function ensurePerson(scene: Phaser.Scene, key: string, p: Person, density = SPRITE_DENSITY, oneArm = false): PersonKeys {
  const large = density > SPRITE_DENSITY, keys = { texture: key, idle: `${key}-idle`, walk: `${key}-${large ? 'idle' : 'walk'}`, sit: `${key}-${large ? 'idle' : 'sit'}` };
  if (!scene.textures.exists(key)) addHiResSheet(scene, key, stripCanvas(POSES.slice(0, large ? STANDING : POSES.length).map((at) => paintPerson(p, { ...at, oneArm }, density))), BODY_FRAME.w, BODY_FRAME.h, density);
  // Animations are global, so they survive scene changes; durations are exact (msPerFrame 0).
  const mk = (name: string, frames: [number, number][]) => { if (!scene.anims.exists(name)) scene.anims.create({ key: name, frames: frames.map(([frame, duration]) => ({ key, frame, duration })), frameRate: 1000, repeat: -1 }); };
  mk(keys.idle, BREATH);
  if (!large) { mk(keys.walk, [[3, 130], [4, 130], [5, 130], [6, 130]]); mk(keys.sit, BREATH.map(([f, d]) => [f + 7, d])); }
  return keys;
}

/** One picture of someone, cropped to `box`. */
export function ensureStill(scene: Phaser.Scene, key: string, p: Person, at: Pose = STAND, box: Box = BODY_FRAME, density = SPRITE_DENSITY): string {
  if (!scene.textures.exists(key)) addHiResTexture(scene, key, personCanvas(p, at, density, box), density);
  return key;
}

/** Someone standing with their feet on (x, y). */
export function addPerson(scene: Phaser.Scene, x: number, y: number, key: string, p: Person, o: { scale?: number; anim?: 'idle' | 'walk' | 'sit'; flipX?: boolean; density?: number; oneArm?: boolean } = {}): Phaser.GameObjects.Sprite {
  const keys = ensurePerson(scene, key, p, o.density, o.oneArm), s = scene.add.sprite(Math.round(x), Math.round(y), keys.texture, 0).setOrigin(0.5, 1).setScale(o.scale ?? 1);
  if (o.flipX) s.setFlipX(true);
  s.play(keys[o.anim ?? 'idle'], true);
  return s;
}
