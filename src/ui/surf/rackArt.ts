// The three-place surfboard rack (v0.8), any size: a planked wooden panel with two posts and a foot rail.
// An empty place shows a chalk outline of the board that belongs there. The same painter draws the rack on
// the 2D dock, inside the Surfboards sheet, and the panel art that the 3D Harbor turns into solid wood.
import type { SurfboardDesign } from '../../state/GameState';
import { boardLen, drawBoard, insideBoard, shapeOf } from './boardArt';

type Ctx = CanvasRenderingContext2D;

export interface RackPlace {
  /** Top-left corner and size of the whole rack in canvas px. */
  x: number; y: number; w: number; h: number;
  /** Length of a longboard (other shapes keep their proportions) and half-width of a board. */
  len: number; half: number;
}
interface RackBox extends RackPlace { post: number; foot: number; pitch: number }

const measure = (p: RackPlace): RackBox => {
  const post = Math.max(2, Math.round(p.h / 24));
  return { ...p, post, foot: Math.max(3, Math.round(p.h / 15)), pitch: (p.w - post * 2) / 3 };
};
/** Centre of a place, and the line the tails rest on. */
export function rackSpot(p: RackPlace, slot: number): { x: number; y: number } {
  const b = measure(p);
  return { x: Math.round(p.x + b.post + b.pitch * (slot + 0.5) - 0.5), y: p.y + p.h - b.foot };
}
/** Boards keep the shop's shape differences, but nobody outgrows their place. */
export const rackHalf = (p: RackPlace, d: SurfboardDesign): number => p.half * (shapeOf(d.shape).id === 'fish' ? 1.1 : 1);

/** The bare rack. `lit` warms the wood behind one place (the board on show). */
export function paintRackPanel(ctx: Ctx, p: RackPlace, empty: boolean[], lit: boolean[] = []): void {
  const { x, y, w, h, post, foot, pitch } = measure(p);
  const px = (c: string, a: number, b: number, cw: number, ch: number) => { ctx.fillStyle = c; ctx.fillRect(Math.round(a), Math.round(b), Math.round(cw), Math.round(ch)); };
  const slat = Math.max(5, Math.round(h * 0.11)), top = y + Math.round(h * 0.07), bottom = y + h - foot;
  for (let sy = top; sy < bottom; sy += slat) {
    const sh = Math.min(slat, bottom - sy);
    px('#6e4630', x + post, sy, w - post * 2, sh);
    px('#94623e', x + post, sy, w - post * 2, 1);
    px('#4a2e22', x + post, sy + sh - 1, w - post * 2, 1);
    // A few grain strokes, only where a plank is tall enough to hold them.
    if (sh > 8) for (let i = 0; i < w / 9; i++) px('#5c3a28', x + post + ((i * 37 + sy * 13) % (w - post * 2 - 8)), sy + 2 + ((i * 7 + sy) % (sh - 4)), 4 + (i % 4), 1);
  }
  for (let s = 0; s < 3; s++) {
    const at = rackSpot(p, s), aw = Math.round(pitch), left = Math.round(at.x - aw / 2);
    if (lit[s]) for (let yy = top; yy < bottom; yy++) for (let xx = left; xx < left + aw; xx++) {
      const d = Math.hypot((xx - at.x) / (p.half * 2.5), (yy - (at.y - p.len * 0.48)) / (p.len * 0.6));
      if (d > 1 || (d > 0.82 && (xx + yy) % 2)) continue;
      ctx.fillStyle = `rgba(255,196,110,${d > 0.66 ? 0.16 : 0.3})`; ctx.fillRect(xx, yy, 1, 1);
    }
    if (empty[s]) {
      const long = (dx: number, dy: number) => insideBoard('longboard', dy / p.len, dx / p.half);
      for (let dy = 0; dy <= p.len; dy++) for (let dx = -Math.ceil(p.half); dx <= p.half; dx++) {
        const yy = Math.round(at.y - dy);
        if (!long(dx, dy)) continue;
        const edge = !long(dx - 1, dy) || !long(dx + 1, dy) || !long(dx, dy - 1) || !long(dx, dy + 1);
        ctx.fillStyle = edge ? '#f0dcb0' : 'rgba(30,18,24,0.5)'; ctx.fillRect(at.x + dx, yy, 1, 1);
      }
    }
  }
  for (const [a, lightSide] of [[x, true], [x + w - post, false]] as const) {
    px('#4a3024', a, y, post, h);
    px(lightSide ? '#8a6040' : '#6a4a34', a, y, 1, h);
    px('#a8764a', a - 1, y - 1, post + 2, Math.max(1, Math.round(post / 2)));
  }
  // Foot rail with a lip, so the tails sit in a trough.
  px('#6a4a34', x, bottom, w, foot); px('#c08a54', x, bottom, w, 1); px('#3a2418', x, y + h - 1, w, 1);
}

/** The rack with its boards, on one canvas. */
export function paintRack(ctx: Ctx, p: RackPlace, boards: (SurfboardDesign | null)[], shown: boolean[] = []): void {
  paintRackPanel(ctx, p, boards.map((b) => !b), shown);
  boards.forEach((d, s) => {
    if (!d) return;
    const at = rackSpot(p, s), len = boardLen(d, p.len);
    drawBoard(ctx, d, { cx: at.x, cy: at.y - len / 2, len, half: rackHalf(p, d) });
  });
}
