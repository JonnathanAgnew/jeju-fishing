// The Surfboard Shop's patterns and stamps, as yes/no shapes in the big board's own pixels: origin at the
// board's centre, nose to the right. The painter (workBoard.ts) fills them with the picked color and opacity.
import type { PatternId, StampId } from '../../config/surfboardData';
import { bayer, css, rgb } from '../art';
import { SUN_U, inDecal } from './boardArt';

const mod = (a: number, n: number) => ((a % n) + n) % n;

/** Is this pixel part of the pattern on a board of this length and half-width? */
export function inPattern(id: PatternId, x: number, y: number, len: number, half: number): boolean {
  const u = x / len + 0.5;
  if (id === 'fill') return true;
  if (id === 'fade') return (u - 0.22) / 0.72 > bayer(Math.floor(x) + 1024, Math.floor(y) + 1024);
  if (id === 'stripe' || id === 'sunset') return inDecal(id, u, y / half, len / half);
  if (id === 'waves') return mod(y + Math.sin(x / 9) * 3.6, 15) < 5.5;
  if (id === 'dots') { const col = Math.round(x / 15); return Math.hypot(x - col * 15, mod(y + (col % 2 ? 8.5 : 0) + 8.5, 17) - 8.5) < 4.6; }
  if (id === 'checker') return mod(Math.floor(x / 12) + Math.floor(y / 12), 2) === 0;
  // Flames: a solid nose with tongues of different lengths licking back toward the tail.
  const d = len / 2 - x, sway = y + Math.sin(d / 15) * 4 * Math.min(1, d / 60), k = sway / 12.5 + 0.5;
  const tongue = 1 - Math.abs(mod(k, 1) - 0.5) * 2, reach = [92, 58, 116, 74, 104, 62][mod(Math.floor(k), 6)];
  return d < 40 + reach * tongue ** 0.7;
}

export const STAMP_R = 13;
/** Is this pixel, measured from the middle of the stamp, inked? */
export function inStamp(id: StampId, x: number, y: number): boolean {
  const r = Math.hypot(x, y), a = Math.atan2(y, x);
  if (id === 'flower') return r > 2.6 && r < 12 * (0.5 + 0.5 * Math.abs(Math.cos(a * 2.5)) ** 0.6);
  if (id === 'star') { const t = Math.abs(mod(a, (Math.PI * 2) / 5) - Math.PI / 5) / (Math.PI / 5); return r < (12.5 * 0.4) / (0.4 * t + (1 - t) + 0.62 * t * (1 - t)); }
  if (id === 'sun') return r < 6.5 || (r > 8 && r < 12.5 && Math.abs(mod(a, Math.PI / 4) - Math.PI / 8) * r < 1.8);
  // A fish swimming for the nose.
  const body = ((x - 2) / 9.5) ** 2 + (y / 5.8) ** 2 < 1 && Math.hypot(x - 7, y + 1.5) > 1.2 && Math.abs(Math.hypot(x - 8, y) - 6.6) > 0.5;
  return body || (x > -12.5 && x < -5 && Math.abs(y) < 1 + (-5 - x) * 0.85);
}

/** Where each pattern's thumbnail looks, and how many board pixels one thumbnail pixel spans. */
const VIEW: Record<PatternId, { x: number; sx: number; s: number }> = {
  fill: { x: 0, sx: 1, s: 1 }, fade: { x: 0, sx: 6, s: 1 }, stripe: { x: 0, sx: 2, s: 2 }, sunset: { x: (SUN_U - 0.5) * 262, sx: 2.4, s: 2.4 },
  waves: { x: 0, sx: 1.5, s: 1.5 }, dots: { x: 7, sx: 1.6, s: 1.6 }, checker: { x: 0, sx: 2, s: 2 }, flames: { x: 60, sx: 4.6, s: 2.2 },
};

function thumb(w: number, h: number, on: (x: number, y: number) => boolean): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = css(rgb(0xfff3d8));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (on(x + 0.5 - w / 2, y + 0.5 - h / 2)) ctx.fillRect(x, y, 1, 1);
  return c;
}
export const patternThumb = (id: PatternId): HTMLCanvasElement => {
  const v = VIEW[id];
  return thumb(30, 18, (x, y) => inPattern(id, v.x + (id === 'fade' ? Math.floor(x) + x * (v.sx - 1) : x * v.sx), y * v.s, 262, 25));
};
export const stampThumb = (id: StampId): HTMLCanvasElement => thumb(26, 26, (x, y) => inStamp(id, x, y));
