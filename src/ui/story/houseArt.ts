// The Pier Sunset Restaurant up close on opening day, its lamps lighting one after another. The same house as the evening
// vignette's (ui/vignette/vignetteArt.ts): dark sagging tiles, pale cypress, paper windows, an indigo noren.
import { clamp01, type Ctx, dither, mixRgb, perPixel, rgb } from '../paint/pixels';

const H = 160, MID = 128;
/** Wall edges, eave line and the doorway, in pixels. */
const WALL = { x0: 36, x1: 220, y: 72 }, DOOR = { x0: 97, x1: 159, y: 84 };
const HINOKI = { lit: '#f4d8a4', pale: '#e6c795', mid: '#c99a62', low: '#8a5f38', deep: '#4a3028' };

/** `lamps`: how many of the four lanterns are lit, left to right. The rooms behind them warm up with each one. */
export function paintHouse(ctx: Ctx, lamps: number): void {
  const px = (c: string, x: number, y: number, w = 1, h = 1) => { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
  px(HINOKI.deep, WALL.x0 - 2, WALL.y, WALL.x1 - WALL.x0 + 4, H - WALL.y);
  for (let y = WALL.y; y < H - 9; y++) px(y % 8 === 0 ? '#a87848' : y % 8 === 1 ? HINOKI.pale : y % 8 < 5 ? '#d4a970' : HINOKI.mid, WALL.x0, y, WALL.x1 - WALL.x0);
  for (let i = 0; i < 90; i++) px('#b88850', WALL.x0 + (i * 37) % 170, WALL.y + (i * 23) % 76, 9);
  px('rgba(60,30,40,0.5)', WALL.x0, WALL.y, WALL.x1 - WALL.x0, 9);
  px('#2a2632', WALL.x0 - 2, H - 9, WALL.x1 - WALL.x0 + 4, 9); for (let x = WALL.x0; x < WALL.x1; x += 11) px('#4e4a5c', x, H - 8, 8, 3);
  for (const x of [WALL.x0, 92, 160, WALL.x1 - 5]) { px(HINOKI.deep, x - 1, WALL.y, 7, H - WALL.y); px(HINOKI.pale, x, WALL.y, 5, H - WALL.y - 8); px(HINOKI.lit, x + 3, WALL.y, 2, H - WALL.y - 8); }
  // Paper windows: each warms with the lantern on its side.
  const glow = (n: number) => clamp01(lamps - n), window = (x: number, k: number) => {
    px(HINOKI.deep, x - 3, 91, 40, 46);
    const cold = [rgb('#c8b8b0'), rgb('#a08c98')], warm = [rgb('#fff0c0'), rgb('#ffc068')], sub = document.createElement('canvas'); sub.width = 34; sub.height = 40;
    perPixel(sub.getContext('2d')!, 34, 40, (sx, sy) => { const v = clamp01(sy / 40 + dither(sx, sy) * 0.5); return mixRgb(mixRgb(cold[0], cold[1], v), mixRgb(warm[0], warm[1], v), k); });
    ctx.drawImage(sub, x, 94);
    for (const g of [11, 22]) px(HINOKI.low, x + g, 94, 1, 40); for (const g of [13, 26]) px(HINOKI.low, x, 94 + g, 34, 1);
  };
  window(49, glow(0)); window(173, glow(3));
  // Doorway: the counter and four stools behind the noren.
  const room = mixRgb(rgb('#3a2c40'), rgb('#ffcf80'), Math.max(glow(1), glow(2) * 0.9) * 0.9), low = mixRgb(rgb('#2c2236'), rgb('#e88a3c'), Math.max(glow(1), glow(2)));
  for (let y = DOOR.y; y < H - 6; y++) { const c = mixRgb(room, low, clamp01((y - DOOR.y) / 60)); px(`rgb(${c.map(Math.round).join()})`, DOOR.x0, y, DOOR.x1 - DOOR.x0); }
  px(HINOKI.deep, DOOR.x0, 128, 62, 26); px(lamps > 1 ? HINOKI.pale : HINOKI.low, DOOR.x0, 128, 62, 3); px(lamps > 1 ? HINOKI.mid : '#5a4038', DOOR.x0, 131, 62, 16);
  for (const x of [103, 118, 133, 148]) { px('#241c28', x, 140, 9, 3); px('#241c28', x + 3, 143, 3, 10); }
  px(HINOKI.mid, DOOR.x0, H - 7, 62, 4);
  for (let i = 0; i < 62; i++) {
    const panel = Math.floor(i / 15.5), s = i % 15.5, drop = s < 1 ? 7 : 25 + Math.round(Math.sin(i * 0.4) * 0.8), fold = Math.sin(i * 0.9);
    px(fold > 0.6 ? '#35468a' : fold < -0.6 ? '#1e2a58' : '#27356b', DOOR.x0 + i, DOOR.y, 1, drop); px('#1a244e', DOOR.x0 + i, DOOR.y + drop - 1); px('#f4ecd8', DOOR.x0 + i, DOOR.y + 4 + [2, 1, 0, 0, 1, 2][i % 6], 1, 2);
    if (panel === 1 || panel === 2) { const d = Math.sqrt(Math.max(0, 64 - (i - 31) ** 2)); if (d > 0) px('#f08060', DOOR.x0 + i, DOOR.y + 20 - d * 0.9, 1, d * 0.9); }
  }
  px(HINOKI.deep, DOOR.x0 - 2, DOOR.y - 3, 66, 3);
  // Roof: a short ridge over a wide skirt whose corners lift.
  for (let y = 10; y < 66; y++) {
    const k = (y - 10) / 56, half = 46 + 72 * k ** 1.5;
    px('#241f34', MID - half - 2, y, half * 2 + 4);
    for (let x = Math.round(MID - half); x < MID + half; x++) {
      const rib = (x - MID) % 7, course = y % 9 === 0, sun = x > MID + half * 0.55;
      px(rib === 0 ? '#2e2a44' : course ? '#3a3654' : rib === 3 ? (sun ? '#a07a90' : '#6e6a88') : k > 0.75 ? '#443f5e' : '#544f70', x, y);
    }
  }
  px('#241f34', 78, 3, 100, 9); px('#8a86a2', 80, 5, 96, 3); px('#5e5a78', 80, 8, 96, 3);
  for (const x of [74, 176]) { px('#241f34', x, 0, 7, 12); px('#e8b45a', x + 1, 2, 5, 5); }
  px('#241f34', 6, 65, 244, 9); px(HINOKI.lit, 8, 66, 240, 2); px(HINOKI.mid, 8, 68, 240, 3); px(HINOKI.low, 8, 71, 240, 2);
  for (const [x, d] of [[2, 1], [246, -1]]) { px('#241f34', x, 56, 8, 12); px(HINOKI.pale, x + 2, 58, 4, 8); px('#544f70', x + d * 4, 54, 6, 4); }
  [42, 86, 166, 212].forEach((x, i) => {
    const on = lamps > i; px('#241c22', x, 73, 1, 5); px('#241c22', x - 5, 78, 11, 3);
    for (let y = 0; y < 18; y++) { const half = 8 - Math.round(Math.abs(y - 8.5) ** 2 / 18); px(y % 4 === 3 ? (on ? '#f0a050' : '#6e5c5c') : on ? (y > 4 && y < 13 ? '#fff6cc' : '#ffd27a') : '#a08c84', x - half, 81 + y, half * 2 + 1); if (!on) px('#7c6a6c', x + half - 2, 81 + y, 3); }
    px('#241c22', x - 5, 99, 11, 2); px('#c8463a', x, 101, 1, 4);
  });
}
