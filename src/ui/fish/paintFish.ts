// Paints every species as shaded sprites from fishSpecs.ts, their swimming frames, and how each one
// looks at every stage on the grill.
import type { Doneness } from '../../config/cookingData';
import { type Fin, type FishSpec, fishSpec, type Paddle } from './fishSpecs';
import { alphaAt, bayer, clamp, curve, dot, hash, ink, luma, mix, noise, type Raster, raster, smooth, tone } from './raster';

/** Swimming frames: 0 is the rest pose, 1 and 3 the ends of the tail beat. */
export const SWIM_FRAMES = 4;

interface Pose { squash: number; sway: number; flap: number; }
const POSES: Pose[] = [{ squash: 1, sway: 0, flap: 0 }, { squash: 0.68, sway: 1, flap: 1 }, { squash: 0.96, sway: 0.25, flap: 0.35 }, { squash: 0.74, sway: -1, flap: -0.8 }];

const steps = (h: number[], t: number): number => { const f = clamp(t) * (h.length - 1), i = Math.min(h.length - 2, Math.floor(f)); return h[i] + (h[i + 1] - h[i]) * (f - i); };

export function paintFish(id: string, frame = 0, size = 1): Raster {
  const s: FishSpec = fishSpec(id, size);
  const r = raster(s.w, s.h), p = POSES[frame % SWIM_FRAMES], big = s.w / 60;
  const root = s.body[0][0], nose = s.body[s.body.length - 1][0], len = nose - root;
  // A ribbon fish swims by a wave running down its whole body; the others beat their tails.
  const beat = ((frame % SWIM_FRAMES) * Math.PI) / 2;
  const bend = (x: number) => !s.tail && !s.arms ? (Math.sin(x * 0.15 + beat) - Math.sin(x * 0.15)) * 1.7 * clamp(1.15 - (x - root) / len) : p.sway * Math.min(1.8, 0.7 + big * 0.7) * Math.pow(clamp(1 - (x - root) / (len * 0.75), 0, 1.4), 2);
  const top = (x: number) => curve(s.body, x, 1) + bend(x), bot = (x: number) => curve(s.body, x, 2) + bend(x);
  const inBody = (x: number, y: number) => x >= root && x <= nose + 0.4 && y > top(x) && y < bot(x);
  const part = new Uint8Array(s.w * s.h); // 1 fin, 2 body, 3 paired fin in front

  const put = (x: number, y: number, c: number, a: number, k: number) => { if (x < 1 || y < 1 || x >= s.w - 1 || y >= s.h - 1) return; dot(r, x, y, c, a); part[y * s.w + x] = k; };
  const each = (fn: (x: number, y: number, cx: number, cy: number) => void) => { for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) fn(x, y, x + 0.5, y + 0.5); };

  // ---- tail ----
  if (s.tail) {
    const T = s.tail, L = T.len * p.squash, rx = root + 1.4, ry = (top(root) + bot(root)) / 2 + p.sway * 0.6, rh = (bot(root) - top(root)) / 2, col = s.tailColor ?? s.fin;
    each((x, y, cx, cy) => {
      const k = (rx - cx) / (L + 1.4); if (k < 0 || k > 1) return;
      const dy = cy - ry - p.sway * k * 0.8, lobe = dy < 0 ? T.up : T.down, n = Math.abs(dy) / lobe;
      if (Math.abs(dy) > rh + (lobe - rh) * Math.pow(k, T.flare ?? 1)) return;
      if (k > (T.fork >= 0 ? 1 - T.fork * Math.pow(1 - Math.min(1, n), 1.15) : 1 + T.fork * n * n)) return;
      const ray = Math.floor((Math.atan2(dy, (rx - cx) + 2.5) * (s.w > 80 ? 16 : 10)) + 40) % 2;
      const edge = k > 0.84, st = (dy < 0 ? 0.6 : -0.5) + (ray ? 0.5 : -0.5) - (edge ? 1 : 0) - (p.squash < 0.8 ? 0.5 : 0);
      put(x, y, tone(col, Math.round(st)), T.fork > 0.8 || s.slits ? 1 : ray ? 0.92 : 0.8, 1);
    });
  }
  // ---- a squid's arms: the outer ones curl more, and all of them gather on the push stroke ----
  if (s.arms) {
    const A = s.arms, rx = root + 1.5, rh = (bot(root) - top(root)) / 2 - A.w * 0.5, ry = (top(root) + bot(root)) / 2;
    const strand = (at: number, L: number, w: number, color: number, club: boolean, seed: number) => {
      const reach = L * (1.12 - p.squash * 0.12);
      for (let q = 0; q <= reach * 3; q++) {
        const k = q / (reach * 3), x = rx - k * reach, wave = Math.sin(k * 5.2 + seed - beat) * k * (1 + big * 0.9);
        const y = ry + at * rh + at * k * reach * 0.34 * p.squash + wave, W = club && k > 0.76 ? w * 1.7 * Math.sin(((k - 0.76) / 0.24) * Math.PI * 0.86 + 0.42) : w * (1 - k * 0.62);
        for (let j = Math.floor(y - W); j <= Math.floor(y + W); j++) if (Math.abs(j + 0.5 - y) <= Math.max(0.55, W)) put(Math.floor(x), j, tone(color, j + 0.5 < y - W * 0.2 ? 1 : k > 0.9 ? -1 : j + 0.5 > y + W * 0.45 ? -1 : 0), 1, 1);
      }
    };
    for (const e of [-1, 1]) strand(e * 0.35, A.long, A.w * 0.72, tone(A.color, 1), true, e);
    for (let i = 0; i < A.n; i++) { const at = (i / (A.n - 1)) * 2 - 1; strand(at, A.len * (1 - 0.22 * Math.abs(at)), A.w, tone(A.color, i % 2 ? -1 : 0), false, i * 1.3); }
  }
  // ---- fins along the back and belly ----
  const finAt = (f: Fin, up: boolean) => {
    const col = f.color ?? s.fin, span = f.x1 - f.x0, limit = f.paint ? Math.max(...f.h) : 20;
    each((x, y, cx, cy) => {
      const d = up ? top(cx) - cy : cy - bot(cx); if (d < -1 || d > limit) return;
      const sx = cx + f.rake * d, t = (sx - f.x0) / span; if (t < 0 || t > 1) return;
      const cell = f.spiny ? (s.w > 80 ? 4 : 3) : 2, fr = (sx - f.x0) / cell, saw = fr - Math.floor(fr);
      const hgt = steps(f.h, t) * (f.spiny ? 1 - 0.34 * saw : 1); if (d > hgt) return;
      const spine = !f.solid && saw < 1 / cell + 0.01, st = (spine ? 1 : 0) - (d > hgt - 1 ? 0.6 : 0) - (up ? 0 : 0.5) - (d < 0.8 ? 0.8 : 0) + (f.solid ? (t > 0.6 ? 0.8 : -0.4) : 0);
      const patch = f.paint?.(t, clamp(d / hgt));
      put(x, y, tone(patch ?? col, Math.round(st)), f.solid || patch != null ? 1 : spine ? 0.95 : f.paint ? 0.9 : 0.74, 1);
    });
  };
  for (const f of s.dorsal) finAt(f, true);
  for (const f of s.anal) finAt(f, false);
  if (s.finlets) {
    const F = s.finlets;
    for (let i = 0; i < F.n; i++) { const x = Math.round(F.x0 + ((F.x1 - F.x0) * i) / (F.n - 1)), a = Math.round(top(x) - 0.6), b = Math.round(bot(x) - 0.4); const m = s.w > 80 ? 2 : 1; for (let k = 0; k < m; k++) { put(x - k, a - 1 + k - (m - 1), F.color, 1, 1); put(x - k, b + m - 1 - k, tone(F.color, -1), 1, 1); } }
  }
  // ---- paired fins ----
  const paddle = (f: Paddle) => {
    const ang = ((f.angle + p.flap * (f.flap ?? 12) * (f.angle > 180 ? 1 : -1)) * Math.PI) / 180, ca = Math.cos(ang), sa = Math.sin(ang), col = f.color ?? s.fin, oy = bend(f.x);
    each((x, y, cx, cy) => {
      const dx = cx - f.x, dy = cy - f.y - oy, a = (dx * ca + dy * sa) / f.len, b = -dx * sa + dy * ca;
      if (a < 0 || a > 1) return;
      const w = f.w * Math.pow(Math.sin(Math.PI * Math.min(1, 0.16 + a * 0.8)), 0.7) * (f.solid ? 1.1 - a * 0.7 : 1); if (Math.abs(b) > Math.max(0.55, w)) return;
      const ray = Math.floor((b / Math.max(0.6, w)) * Math.min(3, f.w * 0.9) + 20) % 2, lead = (ca < 0 ? b : -b) > w - 1.1;
      put(x, y, tone(col, Math.round((lead ? 1 : 0) + (ray ? 0.4 : -0.4) - (a > 0.85 ? 0.7 : 0) - (f.back ? 0.9 : 0))), f.solid ? 1 : f.back ? 0.78 : ray ? 0.95 : 0.8, f.back ? 1 : 3);
    });
  };
  for (const f of s.paddles) if (f.back) paddle(f);

  // ---- body ----
  const coat = (v: number): number => { let i = 0; while (i < s.coat.length - 2 && s.coat[i + 1][0] < v) i++; const [a, ca] = s.coat[i], [b, cb] = s.coat[i + 1]; return mix(ca, cb, Math.round(clamp((v - a) / (b - a)) * 3) / 3); };
  each((x, y, cx, cy) => {
    if (!inBody(cx, cy)) return;
    const t = top(cx), b = bot(cx), h = (b - t) / 2, v = (cy - (t + b) / 2) / h, u = (cx - root) / len;
    const slope = (bot(cx + 1) - top(cx + 1) - (bot(cx - 1) - top(cx - 1))) / 4, nz = Math.sqrt(Math.max(0, 1 - v * v));
    let c = coat(v);
    const m = s.mark?.({ x: cx, y: cy - bend(cx), u, v, h }); if (m) c = mix(c, m[0], m[1]);
    // Light from above and a little ahead, with sky bounce under the belly.
    let l = (-v * 0.45 + nz * 0.88 - slope * 0.22 - 0.72) * 1.15 + (v > 0.88 ? 0.2 : 0);
    const inGill = s.gill > 0 && cx < s.gill;
    if (s.scales && inGill && h > 3) {
      const row = (cy - (t + b) / 2) / (s.scales * 0.8), ri = Math.floor(row), a = (cx / s.scales + (ri & 1) * 0.5) % 1, q = row - ri;
      const rim = Math.hypot(a - 0.95, (q - 0.5) * 1.1); l += rim > 0.74 ? -0.26 : rim < 0.4 && v < 0.5 ? 0.16 : 0;
    }
    // Sheen: a broken streak of light along the upper side.
    const flow = 14 / (6 + s.w * 0.16);
    if (u > 0.1 && Math.abs(v + 0.44) * h < (noise(cx * 0.2 * flow, 3, s.w) - 0.26) * Math.min(3, 1.1 + h * 0.2)) l += 0.5 * s.sheen;
    if (s.sheen > 0.75 && u > 0.12 && Math.abs(v - 0.3) * h < (noise(cx * 0.2 * flow, 9, s.w) - 0.46) * (1 + h * 0.2)) l += 0.34 * s.sheen;
    if (s.lateral !== undefined && inGill && u > 0.04 && Math.abs(v - s.lateral * (0.35 + u * 0.65)) * h < 0.5) l -= s.w > 80 || (x & 1) ? 0.55 : 0.2;
    if (s.gill > 0) {
      const g = cx - (s.gill - v * v * (1.4 + big * 1.6) + 0.6); if (Math.abs(v) < 0.8) { if (g > -0.5 && g < 0.5) l -= 0.75; else if (g >= 0.5 && g < 1.6) l += 0.3; }
    }
    if (s.slits) for (let k = 0; k < 4; k++) { const gx = ((s.hammer ? 55 : 84) - k * (s.hammer ? 2.4 : 3)) * size - v * 1.4; if (Math.abs(cx - gx) < 0.5 && v > -0.3 && v < 0.42) l -= 0.8; }
    put(x, y, tone(c, Math.round(clamp(l * 2.9 + (bayer(x, y) - 0.5) * 0.12, -2.4, 3))), 1, 2);
  });
  if (s.hammer) {
    const H = s.hammer, hy = 17.6 * size, e2 = Math.round(2 * size), ex = Math.round(67 * size);
    each((x, y, cx, cy) => {
      const dy = (cy - hy) / H.ry, dx = (cx - H.x + dy * dy * 1.6) / (H.rx * (1 - 0.2 * Math.abs(dy))), d = dx * dx + Math.pow(Math.abs(dy), 5); if (d > 1) return;
      put(x, y, tone(mix(0x74848c, 0xdce2de, smooth(0.55, 0.9, dx + 0.1)), Math.round((-dy * 0.5 - dx * 0.5 + 0.2) * 2.4)), 1, 2);
    });
    for (const e of [-1, 1]) { const y = Math.round(hy + e * (H.ry - 2.2 * size)) - 1; for (let j = 0; j < e2; j++) for (let i = 0; i < e2; i++) put(ex + i, y + j, 0x120e1c, 1, 2); put(ex, y, 0xffffff, 1, 2); }
    for (let i = 0; i < 6; i++) put(Math.round(58 * size) + i, Math.round(21 * size) - (i > 3 ? 1 : 0), 0x3a3442, 0.9, 2);
  }
  // ---- mouth, eye ----
  const M = s.mouth, my = (top(nose) + bot(nose)) / 2 + M.dy - (id.includes('sword') ? 0 : 0.4), mx = M.x ?? (id.includes('sword') ? s.eye.x + M.len + 1 : nose - 1);
  for (let i = 0; i < M.len; i++) {
    const x = Math.floor(mx - i), y = Math.floor(my + (i / Math.max(1, M.len)) * (1 + big * 0.8)); if (!inBody(x + 0.5, y + 0.5)) continue;
    put(x, y, 0x2a1428, big < 0.9 ? 0.6 : 0.88, 2);
    if (M.open && i < M.len - 1 && i > 0) put(x, y + 1, 0x4a1830, 1, 2);
    if (M.teeth && i % 2 === 1 && i < M.len) put(x, y + (M.open ? 1 : 0), 0xffffff, 0.95, 2);
  }
  if (!s.hammer) {
    const E = s.eye, R = E.r;
    each((x, y, cx, cy) => {
      const d = Math.hypot(cx - E.x, cy - E.y); if (d > R + 0.7) return;
      put(x, y, d > R ? mix(ink(coat(-0.4)), coat(-0.2), 0.25) : d > R * 0.62 ? (cy < E.y ? tone(E.iris, -1) : E.iris) : 0x0e0a18, d > R ? 0.8 : 1, 2);
    });
    put(Math.floor(E.x - R * 0.3), Math.floor(E.y - R * 0.45), 0xffffff, 1, 2);
    if (R > 2.7) put(Math.floor(E.x - R * 0.3) + 1, Math.floor(E.y - R * 0.45), 0xffffff, 1, 2);
  }
  for (const q of s.glow ?? []) {
    const oy = q.y + bend(q.x), lit = 1 + p.flap * 0.12;
    each((x, y, cx, cy) => {
      if (part[y * s.w + x] !== 2) return;
      const d = Math.hypot(cx - q.x, cy - oy) / (q.r * lit); if (d > 2) return;
      put(x, y, d < 0.55 ? mix(q.color, 0xffffff, 0.8) : d < 1.1 ? mix(q.color, 0xffffff, 0.25) : q.color, d < 1.1 ? 1 : 0.5 * (2 - d), 2);
    });
  }
  for (const f of s.paddles) if (!f.back) paddle(f);
  // Shade right under a front fin, so it lifts off the side.
  each((x, y) => { if (y > 0 && part[y * s.w + x] === 2 && part[(y - 1) * s.w + x] === 3) dot(r, x, y, 0x1c1034, 0.3); });

  // ---- outline: every edge pixel gets the dark of what it touches, softer on see-through fins ----
  const src = r.data.slice(), at = (x: number, y: number) => (x < 0 || y < 0 || x >= s.w || y >= s.h || !src[(y * s.w + x) * 4 + 3] ? -1 : (y * s.w + x));
  each((x, y) => {
    if (src[(y * s.w + x) * 4 + 3]) return;
    let best = -1;
    for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) { const n = at(x + dx, y + dy); if (n >= 0 && (best < 0 || part[n] > part[best])) best = n; }
    if (best < 0) return;
    const c = (src[best * 4] << 16) | (src[best * 4 + 1] << 8) | src[best * 4 + 2];
    dot(r, x, y, ink(part[best] === 1 ? mix(c, s.fin, 0.5) : c), part[best] === 1 && !s.slits ? 0.82 : 1);
  });
  return r;
}

// ---------- on the grill ----------
interface Cook { flesh: number; crust: number; depth: number; marks: number; char: number; }
const COOK: Record<Doneness, Cook> = {
  Raw: { flesh: 0xffffff, crust: 0xffffff, depth: 0, marks: 0, char: 0 },
  'Light Sear': { flesh: 0xf6dca4, crust: 0xe09a3c, depth: 0.62, marks: 0, char: 0 },
  Medium: { flesh: 0xdc9440, crust: 0xa2541a, depth: 0.84, marks: 0.8, char: 0.05 },
  'Well-Blackened': { flesh: 0x9c5628, crust: 0x3c1c12, depth: 0.96, marks: 1, char: 0.42 },
  Burnt: { flesh: 0x3a3534, crust: 0x161316, depth: 1, marks: 0.25, char: 1 },
};

/** A fish lying on the grate at a doneness, `size` times its swimming sprite. */
export function paintCooked(id: string, done: Doneness, size = 1): Raster {
  const r = paintFish(id, 0, size), { w, h } = r, src = r.data.slice(), k = COOK[done], solid = (x: number, y: number) => alphaAt(r, x, y) > 0;
  const s = fishSpec(id, size), root = s.body[0][0], nose = s.body[s.body.length - 1][0];
  // Distance in from the outline, so the cooking can creep in from the edge.
  const deep = new Float32Array(w * h).fill(99);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (!solid(x, y)) deep[y * w + x] = 0;
  for (const dir of [1, -1]) for (let n = 0; n < w * h; n++) {
    const i = dir > 0 ? n : w * h - 1 - n, x = i % w, y = (i / w) | 0;
    for (const [dx, dy, c] of [[-dir, 0, 1], [0, -dir, 1], [-dir, -dir, 1.4], [dir, -dir, 1.4]]) { const X = x + dx, Y = y + dy; const o = X < 0 || Y < 0 || X >= w || Y >= h ? 0 : deep[Y * w + X]; if (o + c < deep[i]) deep[i] = o + c; }
  }
  const half = h / 2.4, gap = w > 80 ? 11 : w > 44 ? 8 : 6;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4; if (!src[i + 3]) continue;
    const c0 = (src[i] << 16) | (src[i + 1] << 8) | src[i + 2], d = deep[y * w + x], body = x > root && x < nose && y > curve(s.body, x, 1) && y < curve(s.body, x, 2);
    let c = c0;
    const eye = Math.hypot(x + 0.5 - s.eye.x, y + 0.5 - s.eye.y) < s.eye.r + 0.4;
    const n = noise(x * 0.32, y * 0.32, 21), edge = clamp(1 - (d - 1) / (half * 0.62) + (n - 0.5) * 0.7);
    if (k.depth) {
      const base = mix(k.flesh, k.crust, Math.round(clamp(edge * (done === 'Light Sear' ? 1.3 : 1.15)) * 4) / 4);
      // Keep the fish's own light and dark, so scales, gills and fins still read under the crust.
      const lit = clamp((luma(c0) - 0.5) * 1.5, -0.7, 0.7);
      c = mix(c0, mix(base, lit > 0 ? mix(base, 0xffe6b0, 0.6) : 0x1c0c0c, Math.abs(lit) * (done === 'Burnt' ? 0.5 : 0.62)), done === 'Light Sear' ? clamp(0.34 + edge * 0.62, 0, body ? 0.94 : 0.8) : k.depth * (body ? 1 : 0.92));
      const stripe = (((x - y * 0.55 + h) % gap) + gap) % gap, on = stripe < (w > 80 ? 2.4 : 1.7) && d > 1.2 && body;
      if (on && k.marks) c = mix(c, done === 'Medium' ? 0x43200f : 0x140a0c, k.marks * 0.86);
      else if (body && k.marks > 0.5 && stripe > gap - 1.2) c = mix(c, done === 'Medium' ? 0xffc870 : 0xb8622c, 0.42);
      if (hash(x >> 1, y >> 1, 5) * 0.55 + n * 0.45 < k.char * 0.66) c = mix(c, done === 'Burnt' ? 0x0e0c10 : 0x1a0d0c, 0.62);
      if (done === 'Burnt') {
        const crack = Math.abs(noise(x * 0.17, y * 0.22, 31) - 0.5) < 0.026; if (crack && d > 1.5) c = noise(x * 0.2, y * 0.2, 4) > 0.7 ? 0x9c3a1c : 0x5c5356;
        else if (d > 1.5 && hash(x, y, 8) < 0.012) c = 0x8c8688;
      }
      if (done === 'Well-Blackened' && d > 1.4 && edge > 0.35 && hash(x, y, 6) < 0.022) c = 0xff8a34;
      if (eye) c = Math.hypot(x + 0.5 - s.eye.x, y + 0.5 - s.eye.y) < s.eye.r * 0.7 ? (done === 'Burnt' ? 0x141014 : done === 'Well-Blackened' ? 0xc8a888 : 0xf0e2c8) : mix(c, 0x1c1010, 0.55);
      // Coal light from below and moonlight from above keep a dark crust readable on the grate.
      if (k.char > 0.1 && d <= 1) { if (!solid(x, y + 1)) c = mix(c, 0xff7a2c, done === 'Burnt' ? 0.32 : 0.6); else if (!solid(x, y - 1)) c = mix(c, done === 'Burnt' ? 0xb8b4c0 : 0xffc080, 0.36); }
    } else if (!eye) c = mix(c0, 0xdceaf6, body ? 0.1 : 0.04);
    // Wet or oily shine along the top of the side; ash has none.
    if (body && done !== 'Burnt') {
      const t = curve(s.body, x, 1), b = curve(s.body, x, 2), v = (y + 0.5 - t) / (b - t);
      const glint = Math.abs(v - 0.24) < 0.075 / Math.sqrt(size) && noise((x * 0.4) / size, 2, 40) > (done === 'Raw' ? 0.46 : 0.58); if (glint && !eye) c = mix(c, done === 'Raw' ? 0xf4fbff : 0xfff0c8, done === 'Raw' ? 0.75 : done === 'Well-Blackened' ? 0.5 : 0.7);
    }
    r.data[i] = c >> 16; r.data[i + 1] = (c >> 8) & 255; r.data[i + 2] = c & 255; r.data[i + 3] = done === 'Raw' ? Math.max(215, src[i + 3]) : 255;
  }
  // Scored cuts, until the grill marks take over.
  const cuts = k.marks ? 0 : w > 44 ? 3 : 2;
  for (let q = 1; q <= cuts; q++) {
    const x0 = root + ((s.gill || nose - 22) - root) * (q / (cuts + 0.7)), t = curve(s.body, x0, 1), b = curve(s.body, x0, 2), n = Math.max(2, Math.floor((b - t) * 0.42));
    for (let j = 0; j < n; j++) {
      const x = Math.floor(x0 - j * 0.45), y = Math.floor(t + (b - t) * 0.24 + j);
      dot(r, x, y, done === 'Raw' ? 0xc85a5c : 0x8a4418, 0.9);
      dot(r, x + 1, y, done === 'Raw' ? 0xffd8cc : 0xfff4dc, 0.9);
    }
  }
  return r;
}
