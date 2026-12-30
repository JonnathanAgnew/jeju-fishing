// What is behind the props in each shot, for 2D Lite. The 3D set builds the same places from the same horizons.
import type { StoryShot } from '../../config/storyData';
import { canvasOf, clamp01, type Ctx, D, dither, hash, mixRgb, noise, perPixel, rgb, type RGB, step, stroke } from '../paint/pixels';

/** The row the sea meets the sky on, in stage units, and where the sun sits. Shared with the 3D set. */
export const HORIZON: Record<StoryShot, number> = { beach: 62, letter: 62, wind: 70, sand: 12, tide: 62, room: 62, pier: 60, house: 56 };
export const SUN: Partial<Record<StoryShot, { x: number; y: number; r: number }>> = { beach: { x: 134, y: 51, r: 13 }, letter: { x: 150, y: 40, r: 30 }, wind: { x: 142, y: 50, r: 24 }, tide: { x: 146, y: 55, r: 15 }, house: { x: 226, y: 46, r: 11 } };
/** The house shot is wider than the stage, for the drift to the truck. */
export const shotWidth = (shot: StoryShot): number => (shot === 'house' ? 300 : 240);

/** Miami: violet over hot pink over peach. Jeju keeps the golds and plums of the rest of the game. */
export const MIAMI = { sky: ['#3a2a78', '#7a3a98', '#d0508e', '#ff7a78', '#ffae78', '#ffdc9a'], sea: ['#ffb088', '#c8648e', '#6c4590', '#3c3a80'], sand: ['#c87c80', '#e09a88', '#f2b898', '#d89088'] };
export const JEJU = { sky: ['#3c3c7c', '#7c5694', '#cc7c84', '#f6aa74', '#ffd48a'], sea: ['#f8b880', '#b8788c', '#5e5a92', '#33467c'] };
const DUSK = { sky: ['#1c2050', '#38306c', '#744a80', '#bc6a7c', '#ee9c74'], sea: ['#c88078', '#6a4e84', '#36386e', '#1e2850'] };

const pick = (cols: RGB[], k: number, x: number, y: number) => cols[step(cols.length, k, x, y)];

/** Sky with long flat clouds, the sun, the sea and its broken path of light. */
function skyAndSea(ctx: Ctx, w: number, foot: number, horizon: number, pal: { sky: string[]; sea: string[] }, sun?: { x: number; y: number; r: number }): void {
  const sky = pal.sky.map(rgb), sea = pal.sea.map(rgb), H = horizon * D, white = rgb('#fff6d0'), gold = rgb('#ffd27a'), low = rgb('#ff9a6a');
  perPixel(ctx, w * D, foot * D, (x, y) => {
    const dx = sun ? x - sun.x * D : 1e3;
    if (y < H) {
      const r = sun ? Math.hypot(dx, y - sun.y * D) / (sun.r * D) : 9;
      if (r < 1) return y > (sun!.y + sun!.r * 0.1) * D && (y >> 1) % 6 < 1 + (y / D - sun!.y) / 6 ? low : mixRgb(white, gold, clamp01((y / D - sun!.y + sun!.r) / (sun!.r * 2)));
      const k = y / H, band = noise(x / 70, y / 7, 4) + noise(x / 26, y / 4, 9) * 0.35, c = pick(sky, k + (r < 3 ? (3 - r) * 0.07 : 0), x, y);
      return band > 0.86 + dither(x, y) * 0.08 && k > 0.12 && k < 0.92 ? mixRgb(c, k > 0.55 ? rgb('#fff0c0') : rgb('#ff9a9a'), band > 0.93 ? 0.42 : 0.24) : c;
    }
    const d = (y - H) / (foot * D - H), row = Math.floor((y - H) / (1 + d * 3)), c = pick(sea, 0.05 + d ** 0.7, x, y);
    if (sun) {
      const wide = sun.r * D * (0.7 + d * 0.9), spark = hash(Math.floor((x + row * 7) / (4 + d * 10)), row, 3);
      if (Math.abs(dx) < wide * (0.5 + spark * 0.8) && spark > 0.3 + d * 0.25) return spark > 0.72 ? white : gold;
    }
    const swell = hash(Math.floor((x + row * 13) / (8 + d * 16)), row, 8);
    return swell > 0.88 ? mixRgb(c, sea[0], 0.45) : swell < 0.1 ? mixRgb(c, sea[sea.length - 1], 0.5) : c;
  });
}

/** The beach below a wavering waterline: foam, a dark wet band that holds the sky, then dry sand with footprints of wind. */
function sand(ctx: Ctx, w: number, y0: number, edge: (x: number) => number): void {
  const cols = MIAMI.sand.map(rgb), wet = rgb('#a8607e'), shine = rgb('#ffb48c'), foam = rgb('#fff0e0');
  const c = document.createElement('canvas'), h = 135 * D - y0 * D; c.width = w * D; c.height = h;
  perPixel(c.getContext('2d')!, w * D, h, (x, yy) => {
    const y = yy + y0 * D, d = y - edge(x / D) * D;
    if (d < 0) return null;
    if (d < 4) return hash(x >> 1, y) > 0.2 ? foam : shine;
    if (d < 18) return dither(x, y) + 0.5 < 0.35 * (1 - d / 18) ? shine : mixRgb(wet, cols[0], d / 24);
    const k = (y - y0 * D) / h, ripple = Math.sin((y + noise(x / 30, y / 9, 2) * 26) * 0.55) * 0.09, grit = hash(x, y, 6);
    return grit > 0.985 ? foam : grit < 0.02 ? cols[0] : pick([cols[1], cols[2], cols[2], cols[3]], clamp01(k + ripple + 0.05), x, y);
  });
  ctx.drawImage(c, 0, y0 * D);
}
const tideline = (base: number, slope: number) => (x: number) => base + x * slope + Math.sin(x * 0.07) * 1.6 + Math.sin(x * 0.19) * 0.7;

const beach = (ctx: Ctx) => { skyAndSea(ctx, 240, 100, HORIZON.beach, MIAMI, SUN.beach); sand(ctx, 240, 80, tideline(88, 0.02)); };
const tide = (ctx: Ctx) => { skyAndSea(ctx, 240, 112, HORIZON.tide, MIAMI, SUN.tide); sand(ctx, 240, 92, tideline(100, -0.012)); };
const wind = (ctx: Ctx) => { skyAndSea(ctx, 240, 135, HORIZON.wind, MIAMI, SUN.wind); sand(ctx, 240, 112, tideline(120, 0.05)); };
/** Out of focus: the same evening in blocks. */
function blurred(ctx: Ctx): void {
  const small = document.createElement('canvas'); small.width = 480; small.height = 270; beach(small.getContext('2d')!);
  const tiny = document.createElement('canvas'); tiny.width = 30; tiny.height = 17; const t = tiny.getContext('2d')!; t.imageSmoothingEnabled = true; t.drawImage(small, 0, 0, 30, 17);
  ctx.imageSmoothingEnabled = true; ctx.drawImage(tiny, 0, 0, 480, 270); ctx.imageSmoothingEnabled = false;
}
/** Looking down at the sand, the last of a wave along the top. */
function ground(ctx: Ctx): void {
  const cols = ['#d88c88', '#eaa892', '#f6c09c', '#fbd0a8'].map(rgb), foam = rgb('#fff2e4'), sea = ['#6c4590', '#b85e90', '#f09088'].map(rgb), wet = rgb('#b06a86');
  perPixel(ctx, 480, 270, (x, y) => {
    const edge = 46 + Math.sin(x * 0.021) * 9 + Math.sin(x * 0.07) * 3, d = y - edge;
    if (d < 0) return hash((x + y * 3) >> 3, y >> 1, 2) > 0.9 ? foam : pick(sea, y / 50, x, y);
    if (d < 7) return noise(x / 5, y / 3, 5) > 0.35 ? foam : sea[2];
    if (d < 34) return mixRgb(wet, cols[0], d / 40 + dither(x, y) * 0.2);
    const wave = Math.sin((y * 0.9 + noise(x / 60, y / 26, 3) * 60 + x * 0.05) * 0.3), g = hash(x, y, 6);
    return g > 0.988 ? foam : g < 0.015 ? wet : pick(cols, clamp01(0.52 + wave * 0.26 + (noise(x / 40, y / 30, 8) - 0.5) * 0.3), x, y);
  });
}

/** The boathouse at night: plank walls, a window on the harbor, a warm lantern. */
function room(ctx: Ctx): void {
  const px = (c: string, x: number, y: number, w = 1, h = 1) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); };
  const lamp = { x: 184, y: 78 }, cols = ['#2a1c30', '#46293a', '#6e4040', '#9a5c44', '#c4804e'].map(rgb), floor = ['#241828', '#40262e', '#6a4034', '#965e40'].map(rgb);
  perPixel(ctx, 480, 270, (x, y) => {
    const d = Math.hypot(x - lamp.x, (y - lamp.y) * 1.15), warm = clamp01(1 - d / 330) ** 1.3;
    if (y < 226) {
      const seam = x % 34, grain = noise(x / 3, y / 40, Math.floor(x / 34)) * 0.16;
      return seam < 2 ? cols[0] : pick(cols, warm * 0.95 + grain - 0.05 + (seam < 4 ? 0.08 : 0), x, y);
    }
    const k = (y - 226) / 44, line = (y - 226) % 11 === 0;
    return line ? floor[0] : pick(floor, warm * 1.15 - k * 0.1 + noise(x / 26, y / 3, 7) * 0.2, x, y);
  });
  px('#1c1222', 0, 222, 480, 5); px('#8a5442', 0, 222, 480, 1); px('#1c1222', 0, 0, 480, 9); px('#5a3438', 0, 9, 480, 2);
  // Window: the harbor at dusk, and a boat's lamp.
  const wx = 18, wy = 40, ww = 80, wh = 72; px('#1c1222', wx - 7, wy - 7, ww + 14, wh + 14); px('#a8694a', wx - 5, wy - 5, ww + 10, wh + 10);
  const view = document.createElement('canvas'); view.width = 240 * D; view.height = 135 * D; skyAndSea(view.getContext('2d')!, 240, 135, 74, DUSK); ctx.drawImage(view, 60, 104, ww, wh, wx, wy, ww, wh);
  stroke(ctx, [[wx, wy + 46], [wx + 34, wy + 26], [wx + 62, wy + 46]], 5, 4, '#2c2650'); px('#2c2650', wx + 14, wy + 38, 36, 8); px('#1a1838', wx + 54, wy + 48, 14, 3); px('#ffd890', wx + 62, wy + 43, 2, 3); px('#ffd890', wx + 62, wy + 53, 2, 1);
  px('#a8694a', wx + 38, wy, 4, wh); px('#a8694a', wx, wy + 34, ww, 4); px('#5e3a3a', wx - 9, wy + wh + 5, ww + 18, 6); px('#c88858', wx - 9, wy + wh + 5, ww + 18, 1);
  // A shelf of tins.
  px('#1c1222', 14, 148, 76, 6); px('#a8694a', 15, 148, 74, 3);
  for (const [x, h, c] of [[20, 16, '#4a7a80'], [36, 22, '#a8483c'], [54, 14, '#c8a050'], [70, 19, '#5a6a4a']] as const) { px('#1c1222', x - 1, 147 - h, 14, h + 1); px(c, x, 148 - h, 12, h); px('rgba(255,230,190,0.35)', x + 9, 148 - h, 2, h); px('rgba(250,240,220,0.75)', x + 2, 148 - h + 5, 8, 4); }
  // The rod leaning in the corner, past its best and never thrown out.
  stroke(ctx, [[122, 222], [132, 150], [128, 82]], 3, 2, '#8a6a3a');
}

/** Planks running away from the viewer, darker between, with the light along their edges. */
function boards(ctx: Ctx, w: number, y0: number, light: string[], from: number): void {
  const cols = light.map(rgb), h = 135 * D - y0 * D, c = document.createElement('canvas'); c.width = w * D; c.height = h;
  perPixel(c.getContext('2d')!, w * D, h, (x, y) => {
    if (y < 2) return cols[cols.length - 1];
    if (y < 5) return cols[0];
    const spread = 1 + (y / h) * 0.9, u = (x - from * D) / spread, seam = ((u % 34) + 34) % 34, n = Math.floor(u / 34);
    return seam < 1.4 ? cols[0] : pick(cols.slice(1), clamp01(0.3 + hash(n, 1, 5) * 0.35 + noise(u / 3, y / 24, n) * 0.35 - (y / h) * 0.15), x, y);
  });
  ctx.drawImage(c, 0, y0 * D);
}
function hills(ctx: Ctx, horizon: number, w: number, color: string, f: (x: number) => number): void { ctx.fillStyle = color; for (let x = 0; x < w * D; x++) { const h = Math.round(f(x / D) * D); if (h > 0) ctx.fillRect(x, horizon * D - h, 1, h); } }
const hump = (x: number, at: number, half: number, tall: number) => { const u = Math.abs(x - at) / half; return u < 1 ? tall * Math.cos((u * Math.PI) / 2) ** 1.5 : 0; };
const crater = (x: number, at: number, half: number, tall: number) => { const u = Math.abs(x - at) / half; return u > 1 ? 0 : u < 0.45 ? tall - Math.sin((1 - u / 0.45) * 1.5) * 1.6 : tall * (1 - (u - 0.45) / 0.55) ** 0.8; };

function pier(ctx: Ctx): void {
  skyAndSea(ctx, 240, 110, HORIZON.pier, DUSK);
  hills(ctx, HORIZON.pier, 240, '#5a3c70', (x) => hump(x, 60, 90, 19)); hills(ctx, HORIZON.pier, 240, '#43305e', (x) => crater(x, 188, 26, 12));
  for (const x of [22, 88, 154, 220]) { ctx.fillStyle = '#1e1630'; ctx.fillRect(x * D - 4, 86 * D, 8, 24 * D); ctx.fillStyle = '#8a5a54'; ctx.fillRect(x * D + 2, 87 * D, 2, 22 * D); ctx.fillStyle = '#f0c890'; ctx.fillRect(x * D - 5, 90 * D, 10, 4); }
  for (let x = 0; x < 480; x++) { const u = (((x / D - 22) % 66) + 66) % 66 / 66, y = Math.round((91 + Math.sin(u * Math.PI) * 5) * D); ctx.fillStyle = '#c89a78'; ctx.fillRect(x, y, 1, 2); }
  boards(ctx, 240, 105, ['#22182e', '#4e3444', '#6c4850', '#8c6058', '#c08a68'], 120);
}
function house(ctx: Ctx): void {
  skyAndSea(ctx, 300, 110, HORIZON.house, JEJU, SUN.house);
  hills(ctx, HORIZON.house, 300, '#a86a88', (x) => hump(x, 40, 100, 15)); hills(ctx, HORIZON.house, 300, '#8c5678', (x) => crater(x, 168, 24, 13));
  boards(ctx, 300, 106, ['#5a3640', '#a86c50', '#c88c60', '#dca874', '#ffe0a4'], 110);
}

const PAINT: Record<StoryShot, (ctx: Ctx) => void> = { beach, letter: blurred, wind, sand: ground, tide, room, pier, house };
export const paintShot = (shot: StoryShot): HTMLCanvasElement => canvasOf(shotWidth(shot), 135, (ctx) => PAINT[shot](ctx));
