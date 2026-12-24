// Draws the painted cats (src/ui/cat/paintCat.ts) with a Graphics, or anything with fillStyle and
// fillRect. Each view of each cat is painted once and kept as runs of equal color in half world units,
// one canvas pixel each, so a cat costs a few hundred rects a frame.
import type Phaser from 'phaser';
import { type CatBuild, type CatView, paintCat, REST } from '../cat/paintCat';
import type { Raster } from '../fish/raster';

export type Pen = Pick<Phaser.GameObjects.Graphics, 'fillStyle' | 'fillRect'>;
/** x, y, width (px from the anchor), color, alpha. */
type Run = [number, number, number, number, number];
/** Size in world units, and how far left of the middle of the paws it reaches. */
export interface CatRuns { runs: Run[]; w: number; h: number; left: number; }

export function runsOf(r: Raster, ox = 0, oy = 0): Run[] {
  const runs: Run[] = [];
  for (let y = 0; y < r.h; y++) for (let x = 0; x < r.w;) {
    const at = (i: number) => { const k = (y * r.w + i) * 4; return r.data[k + 3] ? ((r.data[k] << 16) | (r.data[k + 1] << 8) | r.data[k + 2]) * 256 + r.data[k + 3] : 0; };
    const c = at(x); let n = 1; while (x + n < r.w && at(x + n) === c) n++;
    if (c) runs.push([x + ox, y + oy, n, Math.floor(c / 256), (c % 256) / 255]);
    x += n;
  }
  return runs;
}

/** Runs placed at world (x, y); `flip` mirrors them around x. */
export function drawRuns(g: Pen, runs: Run[], x: number, y: number, flip = false, alpha = 1): void {
  let c = -1, a = -1;
  for (const [rx, ry, n, col, al] of runs) {
    if (col !== c || al !== a) { g.fillStyle(col, al * alpha); c = col; a = al; }
    g.fillRect(x + (flip ? -rx - n : rx) / 2, y + ry / 2, n / 2, 0.5);
  }
}

const cache = new Map<string, CatRuns>();
export function catRuns(cat: CatBuild, view: Partial<CatView>): CatRuns {
  const v = { ...REST, ...view }, key = `${cat.key}|${Object.values(v).join()}`, hit = cache.get(key);
  if (hit) return hit;
  if (cache.size > 900) cache.clear();
  const s = paintCat(cat, v), out = { runs: runsOf(s.px, s.ox, s.oy), w: s.px.w / 2, h: s.px.h / 2, left: -s.ox / 2 };
  cache.set(key, out);
  return out;
}

/** Draw a cat with the middle of its paws at (x, y). Side poses face right unless flipped. */
export function drawCat(g: Pen, cat: CatBuild, view: Partial<CatView>, x: number, y: number, flip = false, alpha = 1): CatRuns {
  const c = catRuns(cat, view);
  drawRuns(g, c.runs, x, y, flip, alpha);
  return c;
}

/** Idle life from a clock: a slow swish, breathing and now and then a flicked ear. */
export const idle = (t: number): Pick<CatView, 'tail' | 'breath' | 'ear'> => {
  const s = Math.max(0, t);
  return { tail: Math.floor(s * 5) % 8, breath: Math.round(Math.sin(s * 1.9) + 1), ear: s % 6.7 > 5 && s % 6.7 < 5.18 ? 1 : 0 };
};
