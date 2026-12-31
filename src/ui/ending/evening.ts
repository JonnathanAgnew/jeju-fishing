// The Harbor after the voyage: a later, more golden sun, and the photo framed in the boathouse window. The Harbor's 2D
// dock and 3D set each take the half they need and know nothing of what it shows.
import type { HarborEvening } from '../../render3d/HarborBackdrop3D';
import type { DockEvening } from '../shop/harborArt';
import type { Ctx } from '../paint/pixels';
import { photoPicture } from './keepsakes';

const SKY = ['#5b5088', '#7a628e', '#a07690', '#c48a86', '#de9f72', '#efb05e', '#f8c05a', '#fccf64', '#ffde80', '#fff0b0'];
const SEA = ['#ffe79a', '#f8c270', '#e5a062', '#c7825f', '#9c6a66', '#755470', '#574268', '#40355c'];

/** The room behind the glass, in window pixels: lamplight on boards, a sill, and the photo in a gilt frame. */
function paintRoom(ctx: Ctx, w: number, h: number): void {
  const px = (x: number, y: number, ww: number, hh: number, c: string) => { ctx.fillStyle = c; ctx.fillRect(x, y, ww, hh); };
  px(0, 0, w, h, '#f3a94c');
  for (let x = 0; x < w; x += 9) px(x, 0, 1, h, '#d98a38');
  const lamp = ctx.createRadialGradient(w / 2, h * 0.3, 2, w / 2, h * 0.3, w * 0.62);
  lamp.addColorStop(0, 'rgba(255,244,196,0.95)'); lamp.addColorStop(0.5, 'rgba(255,214,120,0.45)'); lamp.addColorStop(1, 'rgba(170,80,30,0.35)');
  ctx.fillStyle = lamp; ctx.fillRect(0, 0, w, h);
  px(0, h - 5, w, 5, '#7a4a28'); px(0, h - 5, w, 1, '#d99a5a');
  // The frame leans on the sill; the photo keeps its white border and its deep bottom edge.
  const s = Math.floor(h * 0.88), fw = Math.round(s * 0.9), x = Math.round((w - fw) / 2), y = h - 3 - s, b = Math.max(1, Math.round(s * 0.05)), pic = fw - b * 6;
  px(x + 2, y + 2, fw, s, 'rgba(70,34,14,0.45)');
  px(x, y, fw, s, '#8a5a1e'); px(x, y, fw - 1, s - 1, '#f2c04a'); px(x + 1, y + 1, fw - 2, s - 2, '#b97f28');
  px(x + b * 2, y + b * 2, fw - b * 4, s - b * 4, '#fbf6ea');
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(photoPicture(), x + b * 3, y + b * 3, pic, pic);
  ctx.imageSmoothingEnabled = false;
  px(x + fw - 3, y + 1, 1, 2, '#fff6c8');
}
function room(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  paintRoom(c.getContext('2d')!, w, h);
  return c;
}

/** The end of the boathouse, between the cards, in the dock's own pixels at double density. */
const WALL = { x: 180, right: 230, top: 96, foot: 176 };
export const PANE = { x: 202, y: 109, w: 22, h: 17 };

function paintHouse(ctx: Ctx): void {
  const px = (x: number, y: number, w: number, h: number, c: string) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); };
  const { x, right, top, foot } = WALL, w = right - x;
  for (const p of [x + 14, right - 6]) { px(p, foot, 4, 22, '#4a3024'); px(p, foot, 1, 22, '#86583a'); }
  px(x, top, w, foot - top, '#7d5138');
  for (let i = 0, y = top; y < foot; i++, y += 5) { px(x, y, w, 0.5, '#5a3726'); px(x, y + 0.5, w, 0.5, '#96664444'); for (let k = (i * 13) % 17; k < w; k += 17) px(x + k, y, 0.5, 5, '#5a3726'); }
  px(right - 3, top, 3, foot - top, '#a87448'); px(right - 1, top, 1, foot - top, '#d89a5e');
  px(x, foot - 2, w + 1, 3, '#4e301d');
  // Eaves: a lit lip over a shadow on the boards.
  px(x, top, w + 5, 2, '#3c2a32'); px(x, top - 1, w + 6, 1.5, '#d98a56'); px(x, top + 2, w, 2, 'rgba(48,24,28,0.45)');
  const p = PANE;
  px(p.x - 2.5, p.y - 2.5, p.w + 5, p.h + 5, '#3a2218'); px(p.x - 2, p.y - 2, p.w + 4, p.h + 4, '#c98d54'); px(p.x - 0.5, p.y - 0.5, p.w + 1, p.h + 1, '#3a2218');
  ctx.drawImage(room(p.w * 2, p.h * 2), p.x, p.y, p.w, p.h);
  px(p.x - 3.5, p.y + p.h + 2, p.w + 7, 1.5, '#e8b474'); px(p.x - 3, p.y + p.h + 3.5, p.w + 6, 0.5, '#4a2c1c');
  // What the lamp throws on the wall around the glass.
  for (let j = -7; j < p.h + 9; j++) for (let i = -9; i < p.w + 6; i++) {
    if ((i > -3 && i < p.w + 2 && j > -3 && j < p.h + 3) || (i + j) % 2 || p.x + i >= right) continue;
    const d = Math.hypot(Math.max(0, -i, i - p.w), Math.max(0, -j, j - p.h));
    if (d < 7) px(p.x + i, p.y + j, 1, 1, `rgba(255,200,110,${0.3 * (1 - d / 7)})`);
  }
}

export const dockEvening: DockEvening = { sky: SKY, sea: SEA, warm: '#ffb84a', house: paintHouse };

/** The same hour for the 3D set: sunset pulled toward gold, and a longer, softer light. */
const light: HarborEvening['light'] = {
  sky: [0xffe9a8, 0xffc873, 0xf2a164, 0xbe7c84, 0x7a6496, 0x4c4a80], sunColor: 0xffecb0,
  hemi: [0xdcc4d0, 0x8e5c4c, 1.5], key: { color: 0xffb868, power: 3.5, from: [11, 12, -20] }, fill: { color: 0xf0d8d0, power: 1.5, from: [-6, 7, 18] },
  fog: [0xeeae80, 52, 210], rim: { color: 0xffd080, power: 0.95, dir: [0.6, 0.8] },
  water: { deep: 0x274258, shallow: 0x4a8488, sunColor: 0xe09a54, sky: 0xf8bc84, alpha: 0.82 },
  grade: { focus: 0.35, blur: 1, exposure: 1.02, sat: 1.12, bloom: 0.44, tint: 0xfff5e6, cool: 0x7e7c88, warm: 0x90826a },
};
export const setEvening = (): HarborEvening => ({ light, pane: room(112, 84) });
