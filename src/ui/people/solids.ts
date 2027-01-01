// The rounded solids people are built from, and the renderer that lights them: every pixel takes the nearest solid, its
// slope picks one of six tones, and steps between parts are drawn in ink. Sizes are world units on the figure's 24 by 32
// frame, so one figure can be painted at any density. No DOM or Phaser in here.
import { clamp, curve, dot, ink, mix, type Raster, raster, smooth, tone } from '../fish/raster';

/** The last hit: surface slope, and place on the part (-1..1 across and down, or 0..1 along a tube). */
export const hit = { nx: 0, ny: 0, nz: 1, u: 0, v: 0 };
/** Marks a color that goes on as it is, with no light or shade: eyes, mouths and other drawn details. */
const RAW = 1 << 24;
export const raw = (c: number): number => c | RAW;
export type Paint = number | ((x: number, y: number) => number);
export interface SolidOptions {
  /** Tones lighter or darker, flat or by place. */
  lift?: number | ((x: number, y: number) => number);
  /** Only the pixels where this holds. */
  keep?: (x: number, y: number) => boolean;
  /** How much the slope matters: 1 is skin or cloth, less is flatter, more is shinier. */
  shine?: number;
}
export interface Solid extends SolidOptions {
  /** A crease is drawn between groups. */
  group: string;
  paint: Paint;
  box: [number, number, number, number];
  /** The nearest it comes. */
  near: number;
  /** Height toward the viewer at (x, y), or null outside. Fills `hit`. */
  at(x: number, y: number): number | null;
}

/** An upright form with a width for every height: points are [y, middle, half width], top to bottom. */
export function slab(group: string, z: number, depth: number, pts: number[][], paint: Paint, o: SolidOptions & { square?: number; cap?: number } = {}): Solid {
  const n = o.square ?? 2.6, cap = o.cap ?? 1, top = pts[0][0], low = pts[pts.length - 1][0], reach = Math.max(...pts.map((p) => p[2])) + 0.5, mids = pts.map((p) => p[1]);
  return { ...o, group, paint, near: z + depth, box: [Math.min(...mids) - reach, top, Math.max(...mids) + reach, low], at(x, y) {
    if (y < top || y >= low) return null;
    const half = curve(pts, y, 2); if (half <= 0) return null;
    const u = (x - curve(pts, y, 1)) / half, a = Math.abs(u);
    if (a >= 1) return null;
    const h = Math.pow(1 - Math.pow(a, n), 1 / n), slope = (curve(pts, y + 0.5, 2) - curve(pts, y - 0.5, 2)) * a;
    let ny = -slope * 0.9;
    if (y - top < cap) ny -= (1 - (y - top) / cap) * 0.9; else if (low - y < cap) ny += (1 - (low - y) / cap) * 0.7;
    const nx = Math.sign(u) * Math.pow(a, n - 1), nz = Math.pow(h, n - 1) * 0.9 + 0.1, m = Math.hypot(nx, ny, nz);
    hit.nx = nx / m; hit.ny = ny / m; hit.nz = nz / m; hit.u = u; hit.v = ((y - top) / (low - top)) * 2 - 1;
    return z + depth * h;
  } };
}

export function egg(group: string, x: number, y: number, z: number, rx: number, ry: number, paint: Paint, o: SolidOptions & { depth?: number; square?: number; turn?: number } = {}): Solid {
  const depth = o.depth ?? Math.min(rx, ry), n = o.square ?? 2, c = Math.cos(o.turn ?? 0), s = Math.sin(o.turn ?? 0), m = o.turn ? Math.max(rx, ry) : 0;
  return { ...o, group, paint, near: z + depth, box: [x - (m || rx), y - (m || ry), x + (m || rx), y + (m || ry)], at(px, py) {
    const X = px - x, Y = py - y, u = (X * c + Y * s) / rx, v = (-X * s + Y * c) / ry, d = Math.pow(Math.abs(u), n) + Math.pow(Math.abs(v), n);
    if (d >= 1) return null;
    const h = Math.pow(1 - d, 1 / n), nx = (Math.sign(u) * Math.pow(Math.abs(u), n - 1)) / rx, ny = (Math.sign(v) * Math.pow(Math.abs(v), n - 1)) / ry, nz = Math.pow(h, n - 1) / depth, k = Math.hypot(nx, ny, nz);
    hit.nx = (nx * c - ny * s) / k; hit.ny = (nx * s + ny * c) / k; hit.nz = nz / k; hit.u = u; hit.v = v;
    return z + depth * h;
  } };
}

/** A tapered tube through points [x, y, radius], smooth between them unless `straight`. Its far end is round, or flat with `cut`. */
export function tube(group: string, z: number, pts: number[][], paint: Paint, o: SolidOptions & { straight?: boolean; cut?: boolean } = {}): Solid {
  const seg: number[][] = [], n = pts.length, steps = o.straight || n < 3 ? 1 : 5;
  for (let i = 0; i < n - 1; i++) for (let k = 0; k < steps; k++) {
    const at = (c: number) => { const p0 = (pts[i - 1] ?? pts[i])[c], p1 = pts[i][c], p2 = pts[i + 1][c], p3 = (pts[i + 2] ?? pts[i + 1])[c], t = k / steps; return 0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t * t * t); };
    seg.push([at(0), at(1), at(2)]);
  }
  seg.push(pts[n - 1]);
  const m = Math.max(...pts.map((p) => p[2])), xs = seg.map((p) => p[0]), ys = seg.map((p) => p[1]);
  return { ...o, group, paint, near: z + m, box: [Math.min(...xs) - m, Math.min(...ys) - m, Math.max(...xs) + m, Math.max(...ys) + m], at(px, py) {
    let best = 1, bx = 0, by = 0, br = 1, along = 0;
    for (let i = 0; i < seg.length - 1; i++) {
      const [x0, y0, r0] = seg[i], [x1, y1, r1] = seg[i + 1], dx = x1 - x0, dy = y1 - y0, free = ((px - x0) * dx + (py - y0) * dy) / (dx * dx + dy * dy || 1), t = clamp(free), r = r0 + (r1 - r0) * t;
      if (r <= 0 || (o.cut && free > 1.06 && i === seg.length - 2)) continue;
      const ex = px - x0 - dx * t, ey = py - y0 - dy * t, d = Math.hypot(ex, ey) / r;
      if (d < best) { best = d; bx = ex / r; by = ey / r; br = r; along = (i + t) / (seg.length - 1); }
    }
    if (best >= 1) return null;
    const h = Math.sqrt(1 - best * best); hit.nx = bx; hit.ny = by; hit.nz = h; hit.u = along; hit.v = by;
    return z + br * h;
  } };
}

/** What part of the world a picture shows: its left and top edge, and its size, in world units. */
export interface Frame { x: number; y: number; w: number; h: number; density: number; /** Where the light comes from, for a figure that will be turned on its side. */ light?: readonly number[] }

export const SUN = [-0.46, -0.62, 0.64];
/** Warm evening light that wraps round the side turned from the sun. */
const RIM = 0xffdcb0;

export function renderSolids(solids: Solid[], f: Frame): Raster {
  const W = Math.round(f.w * f.density), H = Math.round(f.h * f.density), out = raster(W, H), depth = new Float32Array(W * H).fill(-99), part: string[] = new Array<string>(W * H).fill('');
  // Nearest first, so a pixel can stop looking as soon as nothing left could be in front.
  const all = [...solids].sort((a, b) => b.near - a.near), sun = f.light ?? SUN;
  const lit = (s: Solid, x: number, y: number) => (typeof s.lift === 'function' ? s.lift(x, y) : s.lift ?? 0);
  for (let j = 0; j < H; j++) { const y = f.y + (j + 0.5) / f.density, row = all.filter((s) => y >= s.box[1] && y <= s.box[3]); for (let i = 0; i < W; i++) {
    const x = f.x + (i + 0.5) / f.density;
    let top = -99, won: Solid | null = null, nx = 0, ny = 0, nz = 1, u = 0, v = 0;
    for (const s of row) {
      if (s.near < top - 1) break;
      const b = s.box; if (x < b[0] || x > b[2] || (s.keep && !s.keep(x, y))) continue;
      const z = s.at(x, y); if (z === null || (z <= top && won?.group !== s.group)) continue;
      // Two solids of one part melt into each other.
      if (won?.group === s.group && Math.abs(z - top) < 1) { const k = smooth(-1, 1, z - top); nx = nx * (1 - k) + hit.nx * k; ny = ny * (1 - k) + hit.ny * k; nz = nz * (1 - k) + hit.nz * k; if (z > top) { top = z; won = s; u = hit.u; v = hit.v; } continue; }
      if (z > top) { top = z; won = s; nx = hit.nx; ny = hit.ny; nz = hit.nz; u = hit.u; v = hit.v; }
    }
    if (!won) continue;
    hit.u = u; hit.v = v;
    const m = Math.hypot(nx, ny, nz) || 1, l = ((nx * sun[0] + ny * sun[1] + nz * sun[2]) / m - 0.56) * 3.1 * (won.shine ?? 1) + lit(won, x, y);
    const c = typeof won.paint === 'function' ? won.paint(x, y) : won.paint, k = j * W + i;
    dot(out, i, j, c & RAW ? c ^ RAW : tone(c, clamp(Math.round(l), -3, 2))); depth[k] = top; part[k] = won.group;
  } }
  const src = out.data.slice(), on = (i: number, j: number) => i >= 0 && j >= 0 && i < W && j < H && src[(j * W + i) * 4 + 3] > 0, colAt = (k: number) => (src[k * 4] << 16) | (src[k * 4 + 1] << 8) | src[k * 4 + 2];
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const k = j * W + i;
    if (on(i, j)) {
      let step = 0; for (const [dx, dy] of NEXT) if (on(i + dx, j + dy)) { const n = k + dy * W + dx; if (part[n] !== part[k]) step = Math.max(step, depth[n] - depth[k]); }
      if (step > 0.35) dot(out, i, j, ink(colAt(k)), step > 1.2 ? 0.74 : 0.46);
      else if (!on(i + 1, j) && on(i - 1, j) && on(i - 2, j)) dot(out, i, j, RIM, 0.3);
    } else {
      // The outline keeps the hue of what it runs round.
      for (const [dx, dy] of NEXT) if (on(i + dx, j + dy)) { dot(out, i, j, mix(ink(colAt((j + dy) * W + i + dx)), 0x1a1228, 0.35)); break; }
    }
  }
  return out;
}
const NEXT = [[0, 1], [1, 0], [-1, 0], [0, -1]] as const;
