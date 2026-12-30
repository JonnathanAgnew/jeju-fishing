// From inside the truck you never see its paint, so a round-cornered road mirror stands across the promenade, as on
// every blind bend in Jeju: orange rim, orange post, and the truck looking back with its window lit.
import type { TruckLook } from '../../systems/TruckLook';
import { truckCanvas } from './truckPicture';

/** In world px. It hangs between the second and third guests; `x` is its middle, `y` its top edge. */
export const MIRROR = { x: 318, y: 49, w: 74, h: 42, corner: 9, rim: 2 };
export const MIRROR_DENSITY = 2;
const { w: W, h: H, corner: R, rim: RIM } = MIRROR, D = MIRROR_DENSITY;

/** Distance inside the rounded outline, in canvas pixels. Negative is outside. */
function inside(x: number, y: number): number {
  const w = (W * D) / 2, h = (H * D) / 2, r = R * D, dx = Math.abs(x + 0.5 - w) - (w - r), dy = Math.abs(y + 0.5 - h) - (h - r);
  return r - Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) - Math.min(Math.max(dx, dy), 0);
}

export function paintMirror(look: TruckLook | null): HTMLCanvasElement {
  const w = W * D, h = H * D, c = document.createElement('canvas'), glass = document.createElement('canvas');
  c.width = glass.width = w; c.height = glass.height = h;
  const g = glass.getContext('2d')!, px = (color: string, x: number, y: number, pw = 1, ph = 1) => { g.fillStyle = color; g.fillRect(x, y, pw, ph); };
  // What is behind you: a violet night, the town's lights, and the lit promenade under the truck.
  ['#1a1a48', '#22205a', '#2e2666', '#40306e', '#553a72'].forEach((color, i) => px(color, 0, i * 11, w, 12));
  for (let x = 0; x < w; x += 9) { const tall = 6 + ((x * 7) % 11); px('#231c44', x, 54 - tall, 9, tall); if (x % 2) px('#ffce7a', x + 3, 57 - tall, 2, 2); }
  px('#6a5672', 0, 54, w, h); px('#7e6680', 0, 54, w, 1); px('#5a4866', 0, 68, w, 1);
  px('rgba(20,14,40,0.45)', 12, 70, 124, 4); px('rgba(255,200,120,0.28)', 62, 72, 64, 6);
  // A mirror turns the truck round.
  const truck = truckCanvas(look, { lit: 1 }), flipped = document.createElement('canvas');
  flipped.width = truck.width; flipped.height = truck.height;
  const f = flipped.getContext('2d')!;
  for (let x = 0; x < truck.width; x++) f.drawImage(truck, x, 0, 1, truck.height, truck.width - 1 - x, 0, 1, truck.height);
  g.drawImage(flipped, 10, 8);
  // Glare on the glass.
  for (let y = 0; y < h; y++) { px('rgba(210,226,255,0.13)', 34 - (y >> 1), y, 12, 1); px('rgba(210,226,255,0.09)', 50 - (y >> 1), y, 4, 1); }

  const ctx = c.getContext('2d')!, rim = RIM * D;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const d = inside(x, y);
      if (d <= 0) continue;
      if (d > rim) {
        // One row of glass at a time: it is a single run between the rims.
        const run = w - 2 * x; ctx.drawImage(glass, x, y, run, 1, x, y, run, 1); x += run - 1;
        continue;
      }
      ctx.fillStyle = d < 1 ? '#7a3414' : d > rim - 1 ? '#a84c1c' : y < h * 0.3 ? '#ffa04a' : '#ee7a28';
      ctx.fillRect(x, y, 1, 1);
    }
  }
  return c;
}
