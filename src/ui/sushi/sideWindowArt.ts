// The side window at the sushi counter: a cypress frame between the first two guests, and through it the lane beside the
// restaurant, where the Food Truck and the first grill are parked for good.
import type Phaser from 'phaser';
import type { TruckLook } from '../../systems/TruckLook';
import { addHiResTexture } from '../hires';
import { CAMPING_GRILL, paintCampingGrill } from '../truck/campingGrill';
import { truckTexture } from '../truck/truckPicture';

/** The frame's outside, in world px. The glass starts `frame` px in. */
export const SIDE_WINDOW = { x: 118, y: 62, w: 88, h: 50, frame: 3 };
/** On the lane, in world px: bottom left of the truck, and the foot of the grill. */
export const SIDE_LANE = { truck: { x: 139, y: 105, w: 64 }, grill: { x: 130, y: 107 } };
const D = 2, LANE = 'sushi-side-lane', FRAME = 'sushi-side-frame';

/** The lane at golden hour: a stone wall, oleanders over it, and the last light along the paving. */
export function paintLane(): HTMLCanvasElement {
  const c = document.createElement('canvas'), w = SIDE_WINDOW.w * D, h = SIDE_WINDOW.h * D; c.width = w; c.height = h;
  const ctx = c.getContext('2d')!, px = (color: string, x: number, y: number, pw = 1, ph = 1) => { ctx.fillStyle = color; ctx.fillRect(x, y, pw, ph); };
  ['#6a3a68', '#944868', '#c05c66', '#e47a62', '#f49a68'].forEach((color, i) => px(color, 0, i * 9, w, 10));
  for (let x = 0; x < w; x += 3) { const top = 34 + Math.round(Math.sin(x * 0.11) * 4 + Math.sin(x * 0.31) * 2); px('#4a3050', x, top, 3, 40); px('#6e4058', x, top, 3, 2); if (x % 5 === 0) px('#f08aa0', x, top + 3 + ((x * 3) % 7), 2, 2); }
  px('#3a2a40', 0, 52, w, 20);
  for (let row = 0; row < 3; row++) for (let x = -(row % 2) * 7; x < w; x += 14) { px('#564456', x + 1, 53 + row * 6, 12, 5); px('#80606a', x + 1, 53 + row * 6, 11, 1); }
  px('#a8706a', 0, 72, w, h); px('#d8966e', 0, 72, w, 2);
  for (let y = 78; y < h; y += 7) px('#8a5a62', 0, y, w, 1);
  px('rgba(50,24,48,0.5)', 42, 84, 124, 5); px('rgba(50,24,48,0.5)', 14, 88, 22, 3);
  return c;
}

function paintFrame(): HTMLCanvasElement {
  const c = document.createElement('canvas'), w = SIDE_WINDOW.w * D, h = SIDE_WINDOW.h * D, f = SIDE_WINDOW.frame * D; c.width = w; c.height = h;
  const ctx = c.getContext('2d')!, px = (color: string, x: number, y: number, pw: number, ph: number) => { ctx.fillStyle = color; ctx.fillRect(x, y, pw, ph); };
  const bar = (x: number, y: number, bw: number, bh: number) => { px('#553620', x, y, bw, bh); px('#c99a62', x, y, bw - 1, bh - 1); px('#f0d09a', x, y, bw - 1, 1); };
  bar(0, 0, f, h); bar(w - f, 0, f, h); bar(0, 0, w, f); bar(0, h - f, w, f);
  px('rgba(255,240,210,0.16)', 24, f, 16, h - 2 * f); px('rgba(255,240,210,0.1)', 44, f, 5, h - 2 * f);
  return c;
}

export function sideWindow(scene: Phaser.Scene, look: TruckLook | null): void {
  const { x, y } = SIDE_WINDOW, { truck, grill } = SIDE_LANE;
  for (const [key, paint] of [[LANE, paintLane], [CAMPING_GRILL, paintCampingGrill], [FRAME, paintFrame]] as const) if (!scene.textures.exists(key)) addHiResTexture(scene, key, paint());
  scene.add.image(x, y, LANE).setOrigin(0).setDepth(-9);
  scene.add.image(truck.x, truck.y, truckTexture(scene, look, D)).setOrigin(0, 1).setDepth(-9);
  scene.add.image(grill.x, grill.y, CAMPING_GRILL).setOrigin(0.5, 1).setDepth(-9);
  scene.add.image(x, y, FRAME).setOrigin(0).setDepth(-9);
}
