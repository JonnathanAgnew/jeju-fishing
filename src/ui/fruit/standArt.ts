// The Fruit Squeezing Stand (v0.8): a plank cart with a striped awning, a lever press, a fruit crate and
// one giant glass jug. One painter feeds the Beach Grill (2D and 3D) and the Harbor's shop card.
import { lerpRGB, rgb } from '../art';
import { Px, clamp01, hash } from '../hallabong/px';
import { fruitIcon } from './fruitArt';

export const STAND_W = 76, STAND_H = 84;
/** Jug interior in stand pixels, for pour effects. */
export const STAND_JUG = { x: 41, y: 33, w: 22, h: 27 };

export interface JugLook {
  /** Juice color, or null for an empty jug. */
  tint: number | null;
  fill: number; // 0-1
}
const INK = 0x20131c;
const mix = (a: number, b: number, t: number): number => { const c = lerpRGB(rgb(a), rgb(b), t); return (c[0] << 16) | (c[1] << 8) | c[2]; };

/** A big glass jug with a handle on the right. (x, y) is the top left of its body. */
export function paintJug(p: Px, x: number, y: number, w: number, h: number, look: JugLook): void {
  const top = y + h - 2 - Math.round((h - 6) * clamp01(look.fill));
  const inset = (j: number) => (j < h * 0.16 ? Math.round(w * 0.1) : j < h * 0.26 ? Math.round(w * 0.05) : 0);
  // Handle first, so the body overlaps it.
  const hx = x + w - 1, hy = y + h * 0.5, hr = h * 0.27;
  for (let j = Math.floor(-hr); j <= hr; j++) for (let i = 0; i <= hr; i++) { const d = Math.hypot(i / 0.8, j); if (d <= hr && d > hr - Math.max(2, h * 0.09)) p.set(hx + i, hy + j, d > hr - 1 ? 0x4f7f8c : 0xcdeff2, 0.95); }
  for (let j = 0; j < h; j++) {
    const k = inset(j), x0 = x + k, x1 = x + w - 1 - k;
    for (let i = x0; i <= x1; i++) {
      const e = (i - x) / (w - 1);
      if (j >= h - 2) { p.set(i, y + j, j === h - 1 ? 0x6f9ca4 : 0xdaf3f2); continue; }
      const wet = look.tint !== null && look.fill > 0 && y + j >= top;
      if (wet) {
        const deep = (y + j - top) / h;
        p.set(i, y + j, y + j === top ? mix(look.tint!, 0xffffff, 0.55) : mix(look.tint!, e > 0.72 ? 0x3a1020 : 0xffffff, e > 0.72 ? 0.2 : 0.12 - deep * 0.12));
        if (y + j > top + 2 && hash(i, j) > 0.965) p.set(i, y + j, mix(look.tint!, 0xffffff, 0.6));
      } else p.set(i, y + j, 0xd8f2f4, e > 0.7 ? 0.24 : 0.34);
    }
    p.set(x0 - 1, y + j, 0x4f7f8c); p.set(x1 + 1, y + j, 0x3c6672);
    if (j > 3 && j < h - 4) { p.set(x0 + 1, y + j, 0xffffff, 0.85); if (w > 16 && j < h * 0.6) p.set(x0 + 2, y + j, 0xffffff, 0.5); p.set(x1 - 1, y + j, 0xffffff, 0.35); }
  }
  const k = inset(0);
  p.rect(x + k - 2, y - 1, w - 2 * k + 4, 1, 0xf6ffff); p.rect(x + k - 2, y, 1, 1, 0x4f7f8c); p.rect(x, y + h, w, 1, 0x3c6672);
}

export function paintStand(look: JugLook, fruit = 'tangerine'): HTMLCanvasElement {
  const p = new Px(STAND_W, STAND_H);
  // Posts and awning.
  for (const x of [5, 68]) { p.rect(x, 10, 3, 52, 0x8a5a34); p.rect(x, 10, 1, 52, 0xb9824e); }
  for (let i = 0; i < 72; i++) {
    const stripe = Math.floor(i / 8) % 2 === 0, c = stripe ? 0xf28a2e : 0xfff2dc;
    p.rect(2 + i, 3, 1, 9, c); p.set(2 + i, 3, mix(c, 0xffffff, 0.4)); p.rect(2 + i, 9, 1, 3, mix(c, 0x5a2030, 0.18));
    const s = i % 8; p.rect(2 + i, 12, 1, s === 0 || s === 7 ? 1 : s === 1 || s === 6 ? 2 : 3, mix(c, 0x5a2030, 0.1));
  }
  // Counter and front planks.
  p.rect(2, 61, 72, 4, 0xc98f58); p.rect(2, 61, 72, 1, 0xf0c088); p.rect(2, 64, 72, 1, 0x7a4a2c);
  for (let j = 0; j < 15; j++) for (let i = 0; i < 66; i++) p.set(5 + i, 65 + j, j % 5 === 4 ? 0x5a3422 : hash(Math.floor(i / 7), Math.floor(j / 5) + 3) > 0.6 ? 0xa06a40 : 0x935f38);
  p.rect(5, 65, 66, 1, 0x5a3422); p.rect(8, 80, 5, 3, 0x6a4028); p.rect(63, 80, 5, 3, 0x6a4028);
  // Chalkboard on the front: a slice of citrus and a price tick.
  p.rect(26, 67, 24, 11, 0x5a3422); p.rect(27, 68, 22, 9, 0x22363a);
  p.ellipse(33, 72, 3.2, 3.2, 0xffb84a); p.ellipse(33, 72, 1.6, 1.6, 0xfff0c0); p.rect(39, 70, 7, 1, 0xe8f0e4); p.rect(39, 72, 5, 1, 0xe8f0e4); p.rect(39, 74, 6, 1, 0xe8f0e4);
  // Lever press: base, post, strainer cup, ram and handle.
  p.rect(9, 57, 20, 4, 0x4c5468); p.rect(9, 57, 20, 1, 0x9aa6bc); p.rect(24, 28, 3, 30, 0x7c889e); p.rect(24, 28, 1, 30, 0xc4cede);
  p.rect(13, 46, 11, 6, 0xaab6c8); p.rect(12, 45, 13, 1, 0xe8f0f8); p.rect(14, 52, 9, 2, 0x6c7890); p.rect(17, 54, 3, 2, 0x9aa6bc);
  p.rect(16, 32, 4, 10, 0x8a96ac); p.rect(16, 32, 1, 10, 0xd4deec); p.rect(14, 41, 8, 2, 0x5c6880);
  p.rect(14, 28, 13, 3, 0x5c6880); for (let i = 0; i < 12; i++) p.rect(13 - Math.round(i * 0.6), 27 - i, 3, 1, i > 8 ? 0xe0503c : 0x9aa6bc);
  // A little fruit waiting beside the press, then the jug.
  const img = fruitIcon(fruit).getContext('2d')!.getImageData(0, 0, 24, 24).data;
  for (let j = 0; j < 12; j++) for (let i = 0; i < 12; i++) { const o = (j * 2 * 24 + i * 2) * 4; if (img[o + 3] > 128) p.set(28 + i, 49 + j, [img[o], img[o + 1], img[o + 2]]); }
  paintJug(p, STAND_JUG.x, STAND_JUG.y, STAND_JUG.w, STAND_JUG.h, look);
  p.outline(INK);
  return p.canvas();
}
