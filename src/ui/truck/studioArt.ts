// The boathouse after hours, where the truck gets its paint: a plank wall, a window on the dusk, tins on the shelves,
// and a splattered drop cloth under the truck. The same picture serves both graphics modes.
import { PAINTS } from '../../config/surfboardData';
import { bayer, css, ditherGradient, lerpRGB, rgb } from '../art';

const W = 480, H = 270;
/** Where the truck stands: the middle of its picture, and its ground line. */
export const STUDIO_TRUCK = { x: 240, y: 100 };
export const STUDIO_FLOOR = 196;
const WALL_FOOT = 178, WINDOW = { x: 352, y: 12, w: 72, h: 50 };

const hash = (x: number, y: number) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
const mix = (a: number, b: number, t: number) => { const c = lerpRGB(rgb(a), rgb(b), Math.max(0, Math.min(1, t))); return (c[0] << 16) | (c[1] << 8) | c[2]; };

export function paintStudio(): HTMLCanvasElement {
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const c = cv.getContext('2d')!, rect = (x: number, y: number, w: number, h: number, col: number, a = 1) => { c.fillStyle = css(rgb(col), a); c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
  // Planks, warm under the two work lamps and plum in the corners.
  for (let y = 0; y < WALL_FOOT; y++) for (let x = 0; x < W; x++) {
    const plank = Math.floor(y / 13), py = y % 13, lamp = Math.max(0, 1 - Math.hypot((x - 130) / 150, (y - 24) / 130)) + Math.max(0, 1 - Math.hypot((x - 330) / 150, (y - 24) / 130));
    let col = mix(0x4a3048, 0x5c3a4c, hash(plank, 3));
    if (hash(Math.floor((x + plank * 37) / 9), y) > 0.82) col = mix(col, 0x3a2440, 0.45);
    if (py === 0) col = 0x2a1a34; else if (py === 1) col = mix(col, 0xb07a6a, 0.3);
    if ((x + plank * 61) % 118 === 0) col = 0x2a1a34;
    rect(x, y, 1, 1, mix(col, 0xd8925e, Math.min(0.62, lamp * 0.7) + (bayer(x, y) - 0.5) * 0.08));
  }
  // The dusk outside.
  const { x: wx, y: wy, w: ww, h: wh } = WINDOW;
  rect(wx - 5, wy - 5, ww + 10, wh + 10, 0x2a1a34); rect(wx - 4, wy - 4, ww + 8, wh + 8, 0xb98650); rect(wx - 4, wy - 4, ww + 8, 1, 0xe8bc80);
  ditherGradient(c, wx, wy, ww, 34, [0x3a2a68, 0x7a3c78, 0xd0607a, 0xf8a070], 7); ditherGradient(c, wx, wy + 34, ww, wh - 34, [0xc87088, 0x5a3a78, 0x33285c], 5);
  for (let i = 0; i < 9; i++) rect(wx + 10 + hash(i, 1) * 44, wy + 36 + i * 1.5, 4 + hash(i, 2) * 9, 1, 0xffd09a, 0.7);
  rect(wx + ww / 2 - 1, wy, 3, wh, 0xa87444); rect(wx, wy + 22, ww, 2, 0xa87444); rect(wx - 8, wy + wh + 4, ww + 16, 4, 0xd0a068); rect(wx - 8, wy + wh + 8, ww + 16, 2, 0x2a1a34, 0.7);
  // Shelves of tins down both sides, one for every color on the tray.
  const tin = (x: number, y: number, col: number) => {
    rect(x - 1, y - 14, 15, 14, 0x1f1630); rect(x, y - 13, 13, 13, 0xb8bccc); rect(x, y - 13, 3, 13, 0xeef0f6); rect(x + 10, y - 13, 3, 13, 0x7c7e96);
    rect(x, y - 10, 13, 7, col); rect(x, y - 10, 3, 7, mix(col, 0xffffff, 0.35)); rect(x + 10, y - 10, 3, 7, mix(col, 0x1c1240, 0.35)); rect(x + 2, y - 13, 9, 1, col); rect(x + 6, y - 12, 2, 3, col);
  };
  PAINTS.forEach((p, i) => {
    const right = i % 2, row = Math.floor(i / 2), y = 66 + Math.floor(row / 2) * 27, x = (right ? 443 : 5) + (row % 2) * 16;
    if (row % 2 === 0) { const x0 = right ? 438 : 0; rect(x0, y, 42, 4, 0xb07c4a); rect(x0, y, 42, 1, 0xe8bc80); rect(x0, y + 4, 42, 2, 0x20142c, 0.7); }
    if (y < WALL_FOOT) tin(x, y, parseInt(p.hex.slice(1), 16));
  });
  // Work lamps on their cords.
  for (const x of [130, 330]) { rect(x, 0, 1, 5, 0x1f1630); rect(x - 7, 5, 15, 4, 0x2f4a5a); rect(x - 5, 3, 11, 2, 0x4a7080); rect(x - 4, 9, 9, 2, 0xfff0c0); }
  // Floor, and the drop cloth with everything that ever missed.
  for (let y = WALL_FOOT; y < H; y++) for (let x = 0; x < W; x++) rect(x, y, 1, 1, mix(mix(0x6a4650, 0x3c2844, (y - WALL_FOOT) / 80), 0x241830, (x + Math.floor((y - WALL_FOOT) / 9) * 53) % 90 === 0 ? 0.7 : (y - WALL_FOOT) % 9 === 0 ? 0.55 : hash(x >> 3, y) * 0.16));
  rect(0, WALL_FOOT - 3, W, 3, 0x2a1a34); rect(0, WALL_FOOT - 4, W, 1, 0x9a6a5a);
  for (let y = 186; y < 214; y++) {
    const spread = (y - 186) * 0.9, x0 = 34 - spread + Math.sin(y * 0.8) * 1.5, x1 = 446 + spread + Math.sin(y * 0.7 + 2) * 1.5;
    rect(x0, y, x1 - x0, 1, y === 186 ? 0xf0e4d0 : mix(0xd8c8b8, 0xb49c98, (y - 186) / 28)); rect(x0, y, 1, 1, 0x6a5060); rect(x1 - 1, y, 1, 1, 0x6a5060);
  }
  for (let i = 0; i < 150; i++) { const col = parseInt(PAINTS[Math.floor(hash(i, 3) * PAINTS.length)].hex.slice(1), 16), r = hash(i, 4); rect(30 + hash(i, 1) * 420, 188 + hash(i, 2) * 23, r > 0.85 ? 5 : r > 0.5 ? 2 : 1, r > 0.93 ? 2 : 1, col, 0.8); }
  // The truck's shadow.
  for (let y = -7; y <= 7; y++) { const half = 194 * Math.sqrt(1 - (y / 7.5) ** 2); rect(STUDIO_TRUCK.x - half, STUDIO_FLOOR + 1 + y, half * 2, 1, 0x2a1838, 0.5); }
  return cv;
}
