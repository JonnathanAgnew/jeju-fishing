// Patterns and stamps for both studios, as yes/no shapes in screen pixels: origin at the middle of what is being
// painted, its front to the right. The painter (paintLayer.ts) fills them with the picked color and opacity.
import type { PatternId, StampId } from '../../config/surfboardData';
import type { DecalId } from '../../config/truckStudioData';
import { bayer, css, rgb } from '../art';
import { SUN_U, inDecal } from '../surf/boardArt';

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

/** Is this pixel, measured from the middle of the decal, inked? Same size as a stamp. */
export function inDecalShape(id: DecalId, x: number, y: number): boolean {
  const near = (ax: number, ay: number, bx: number, by: number, r: number) => {
    const dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
    return Math.hypot(x - ax - dx * t, y - ay - dy * t) < r;
  };
  if (id === 'shrimp') {
    // A curled body in bands, a tail fan at the bottom and two feelers.
    const r = Math.hypot(x, y - 1), a = mod(Math.atan2(y - 1, x) + Math.PI * 1.25, Math.PI * 2), fat = 2.6 + (1 - a / 5) * 2.2;
    const body = a > 0.35 && a < 4.9 && Math.abs(r - 7.2) < fat && (a < 1.3 || mod(a, 0.72) > 0.17), eye = Math.hypot(x + 4.6, y + 5.2) < 1.2;
    return (body && !eye) || near(-7, -4.5, -12, -10.5, 0.8) || near(-4.5, -7, -5.5, -12.5, 0.8) || near(1.5, 7.5, -4.5, 10.5, 1.7) || near(1.5, 7.5, -3.5, 5.8, 1.6);
  }
  if (id === 'wave') {
    // One breaker curling over to the left, on two lines of swell.
    const hump = x > -9 && y > -9 + (x + 1) ** 2 * (x < -1 ? 0.13 : 0.062) && y < 5.5, tube = Math.hypot(x + 6, y + 0.5) < 5.2 && !(Math.hypot(x + 4.6, y + 3.2) < 2.1);
    return (hump && !tube) || (y > 7 && y < 9 && Math.abs(x) < 12 && mod(x, 9) > 1.6) || (y > 10.4 && y < 12 && Math.abs(x) < 8);
  }
  if (id === 'tangerine') {
    // Cut across: rind, pith, eight segments, and one leaf.
    const r = Math.hypot(x, y - 1.6), a = Math.atan2(y - 1.6, x), leaf = ((x - 5) * 0.8 + (y + 10.4) * 0.6) ** 2 / 26 + ((y + 10.4) * 0.8 - (x - 5) * 0.6) ** 2 / 5 < 1;
    return (r > 8.7 && r < 10.6) || (r > 1.4 && r < 7.5 && Math.abs(mod(a, Math.PI / 4) - Math.PI / 8) * r < Math.PI / 8 * r - 0.62) || (leaf && r > 11.2);
  }
  if (id === 'anchor') {
    const r = Math.hypot(x, y - 1), arms = y > 1.5 && Math.abs(r - 9) < 1.5;
    const fluke = [-1, 1].some((s) => near(s * 9.2, 1.4, s * 11.4, 4.6, 1.3) || near(s * 9.2, 1.4, s * 6, 4.2, 1.3));
    const ring = Math.abs(Math.hypot(x, y + 9.4) - 2.3) < 1;
    return ring || (Math.abs(x) < 1.4 && y > -7 && y < 10.6) || (Math.abs(x) < 5.6 && Math.abs(y + 4) < 1.2) || arms || fluke;
  }
  if (id === 'palm') {
    const trunk = y > -4 && y < 11 && Math.abs(x - 0.4 + (y - 11) ** 2 * 0.012) < 1.2 + (y + 4) * 0.045 && mod(y, 3.2) > 0.7;
    const frond = ([[-11, -3.5], [-8.5, -10], [9.5, -9], [11, -2], [6.5, 2.2], [-7, 2.4]] as const).some(([tx, ty]) => {
      const k = Math.max(0, Math.min(1, ((x + 1.8) * (tx + 1.8) + (y + 5) * (ty + 5)) / ((tx + 1.8) ** 2 + (ty + 5) ** 2)));
      return Math.hypot(x + 1.8 - (tx + 1.8) * k, y + 5 - (ty + 5) * k + Math.sin(k * Math.PI) * 2.2) < 1.7 * (1 - k * 0.65);
    });
    const sand = ((x - 0.4) / 9) ** 2 + ((y - 12) / 1.7) ** 2 < 1;
    return trunk || frond || sand;
  }
  return inStamp(id, x, y);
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
export const decalThumb = (id: DecalId): HTMLCanvasElement => thumb(26, 26, (x, y) => inDecalShape(id, x, y));
