// Everything that moves with a cast: the three floating targets, the angler's rod and arm, the bobber
// with its line, and the marker of the last cast. The rivals' casts use the same pieces in their own colors.
import type Phaser from 'phaser';
import type { RingDef } from '../../config/derbyData';
import { bayer } from '../art';
import { ink, tone } from '../fish/raster';
import { project, unproject } from './view';

type G = Phaser.GameObjects.Graphics;
export const INK = 0x1c1a2c;
export interface Pt { x: number; y: number; }
/** The pixels a ring covers on screen, its shadow and foam included. */
export interface Box { x: number; y: number; w: number; h: number; }
const DIMMED = 0.34;

/**
 * A foam target seen in true perspective: every pixel looks up its distance from the centre on the
 * water, which is the same test the scoring uses. What looks in is in. A ring that isn't in play is `dim`.
 */
export function drawRing(g: G, def: RingDef, at: { x: number; z: number }, t: number, o: { aimed: boolean; flash: number; blow: number; dim: boolean }): Box {
  const c = project(at.x, at.z), R = def.r.outer, bob = Math.round(Math.sin(t * 1.7 + def.period) * 0.7), show = o.dim ? DIMMED : 1;
  const x0 = Math.floor(c.x - R * c.s * 1.12) - 2, x1 = Math.ceil(c.x + R * c.s * 1.12) + 2;
  const y0 = Math.floor(project(at.x + R * 0.4, at.z + R).y) - 3, y1 = Math.ceil(project(at.x - R * 0.4, at.z - R).y) + 4;
  for (let y = y0; y <= y1; y++) {
    let run = x0, col = -1, al = 1;
    const flush = (x: number) => { if (col >= 0) g.fillStyle(col, al * show).fillRect(run, y + bob, x - run, 1); };
    for (let x = x0; x <= x1 + 1; x++) {
      let k = -1, a = 1;
      if (x <= x1) {
        const p = unproject(x + 0.5, y + 0.5), dx = p.x - at.x, dz = p.z - at.z, d = Math.hypot(dx, dz);
        if (d <= R) {
          const seg = Math.floor(((Math.atan2(dz, dx) + Math.PI) / (Math.PI * 2)) * 12) % 2;
          if (d < def.r.gold) k = d > def.r.gold - 0.28 ? 0xc87e18 : dz > 0.15 && dx < 0.4 ? 0xfff3a8 : 0xffcf33;
          else if (d < def.r.gold + 0.22) k = 0x9a5a20;
          else if (d < def.r.inner - 0.2) k = bayer(x, y) < 0.3 && dz < 0 ? 0xe4dcc8 : 0xfffaea;
          else if (d < def.r.inner) k = 0x7c2c38;
          else if (d > R - 0.55) k = seg ? 0xfffaea : 0xff6a4c;
          else k = seg ? 0xe04a3a : 0xc63a36;
          if (o.flash > 0 && bayer(x, y) < o.flash) k = 0xffffff;
        } else {
          const q = unproject(x + 0.5, y - 1.5), e = Math.hypot(q.x - at.x, q.z - at.z);
          const f = unproject(x + 0.5, y - 2.5), m = Math.hypot(f.x - at.x, f.z - at.z);
          if (e <= R) k = 0x7a2436; else if (m <= R) { k = 0xe8fff6; a = (x + Math.floor(t * 5)) % 7 < 5 ? 0.9 : 0.3; } else if (o.aimed && d < R + 0.75 && d > R + 0.4) { k = 0xfff6c0; a = 0.9; }
        }
      }
      if (k !== col || a !== al) { flush(x); run = x; col = k; al = a; }
    }
  }
  // A pennant on the far rim shows the breeze out there.
  const f = project(at.x + 1, at.z + R - 0.2), h = Math.round(c.s * 2.1), fx = Math.round(f.x), fy = Math.round(f.y) + bob;
  g.fillStyle(INK, show).fillRect(fx, fy - h, 1, h);
  const side = o.blow < 0 ? -1 : 1, lift = Math.min(1, Math.abs(o.blow) * 1.4), n = Math.round(c.s * 1.2);
  for (let i = 0; i < n; i++) g.fillStyle(0x2f6fc0, show).fillRect(fx + side * (1 + Math.round(i * (0.35 + lift * 0.65))), Math.round(fy - h + i * (1 - lift) * 0.9 + Math.sin(t * 9 - i * 0.7) * 0.7 * lift), 1, Math.max(1, Math.round((n - i) * 0.6)));
  if (o.aimed) { // the chosen ring
    const y = Math.round(c.y - R * c.s * 0.42 - 13 + Math.sin(t * 4.5) * 1.6), x = Math.round(c.x);
    for (let i = 0; i < 5; i++) { g.fillStyle(INK).fillRect(x - 5 + i, y + i, 11 - i * 2, 2); }
    for (let i = 0; i < 4; i++) g.fillStyle(i ? 0xffd23e : 0xfff6c0).fillRect(x - 4 + i, y + i, 9 - i * 2, 1);
  }
  return { x: x0, y: y0 + bob, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

/** Dots on the water from the pier to the chosen ring. */
export function drawAimLine(g: G, to: { x: number; z: number }, t: number): void {
  const d = Math.hypot(to.x, to.z);
  for (let r = 4.5 + ((t * 2.2) % 2.4); r < d - 5; r += 2.4) { const p = project((to.x / d) * r, (to.z / d) * r); g.fillStyle(0xfff6d0, Math.min(0.75, (r - 4) * 0.25)).fillRect(Math.round(p.x), Math.round(p.y), p.s > 6 ? 2 : 1, 1); }
}

/** Where the last cast came down: a cork on a little cross of rope. */
export function drawMarker(g: G, x: number, z: number, t: number, a: number): void {
  const p = project(x, z), px = Math.round(p.x), py = Math.round(p.y + Math.sin(t * 2.1) * 0.6);
  g.fillStyle(0xf4fffa, 0.7 * a).fillRect(px - 5, py + 1, 11, 1).fillRect(px - 3, py + 2, 7, 1).fillRect(px - 3, py, 7, 1);
  g.fillStyle(INK, a).fillRect(px - 2, py - 6, 5, 7);
  g.fillStyle(0x9ad8ff, a).fillRect(px - 1, py - 5, 3, 3); g.fillStyle(0xffffff, a).fillRect(px - 1, py - 2, 3, 2).fillRect(px - 1, py - 5, 1, 2);
}

/** The blur the rod leaves behind as it whips forward. */
export function drawSmear(g: G, hx: number, hy: number, angle: number, bend: number, len: number, a: number): void {
  let x = hx, y = hy;
  for (let i = 0; i <= len; i++) {
    const u = i / len, q = ((angle + bend * u * u) * Math.PI) / 180;
    if (i > 6) g.fillStyle(0xffffff, 0.5 * a * u).fillRect(Math.round(x) - 1, Math.round(y) - 1, 3, 3);
    x += Math.cos(q); y -= Math.sin(q);
  }
}

/** The rod from grip to tip as a bent curve. Angles in degrees: 0 points out to sea, 90 straight up. Returns the tip. */
export function drawRod(g: G, hx: number, hy: number, angle: number, bend: number, len: number, col: number): Pt {
  const pts: Pt[] = [];
  let x = hx, y = hy;
  for (let i = -6; i < 0; i++) pts.push({ x: hx + Math.cos((angle * Math.PI) / 180) * i, y: hy - Math.sin((angle * Math.PI) / 180) * i });
  for (let i = 0; i <= len; i++) {
    const u = i / len, a = ((angle + bend * u * u) * Math.PI) / 180;
    pts.push({ x, y });
    x += Math.cos(a); y -= Math.sin(a);
  }
  pts.forEach((p, i) => { if (i < pts.length * 0.72) g.fillStyle(INK).fillRect(Math.round(p.x) - 1, Math.round(p.y) - 1, 3, 3); else g.fillStyle(INK, 0.9).fillRect(Math.round(p.x), Math.round(p.y) - 1, 1, 3); });
  pts.forEach((p, i) => g.fillStyle(i < 12 ? 0xd89a5c : i > pts.length - 4 ? 0xfff6e2 : (i + 3) % 9 === 0 ? 0xf2f6f2 : col).fillRect(Math.round(p.x), Math.round(p.y), 1, 1));
  // Reel just ahead of the grip.
  const r = pts[8]; g.fillStyle(INK).fillRect(Math.round(r.x) - 2, Math.round(r.y) + 1, 5, 4); g.fillStyle(0xd8e4e8).fillRect(Math.round(r.x) - 1, Math.round(r.y) + 2, 3, 2);
  return { x: pts[pts.length - 1].x, y: pts[pts.length - 1].y };
}

/** The casting arm from the shoulder to the grip, over a figure painted without one. */
export function drawArm(g: G, sx: number, sy: number, hx: number, hy: number, { skin, sleeve, reach }: Arm): void {
  const n = Math.max(1, Math.ceil(Math.hypot(hx - sx, hy - sy) * 2)), half = (v: number) => Math.round(v * 2) / 2;
  const at = (i: number) => ({ x: half(sx + ((hx - sx) * i) / n), y: half(sy + ((hy - sy) * i) / n), r: 1.5 - (i / n) * 0.5, c: i / n < reach ? sleeve : skin });
  for (let i = 0; i <= n; i++) { const { x, y, r, c } = at(i); g.fillStyle(ink(c)).fillRect(x - r - 0.5, y - r, r * 2 + 1, r * 2).fillRect(x - r, y - r - 0.5, r * 2, r * 2 + 1); }
  for (let i = 0; i <= n; i++) { const { x, y, r, c } = at(i); g.fillStyle(tone(c, -1)).fillRect(x - r, y - r, r * 2, r * 2); }
  for (let i = 0; i <= n; i++) { const { x, y, r, c } = at(i); g.fillStyle(c).fillRect(x - r, y - r, r * 2 - 0.5, r * 2 - 0.5).fillStyle(tone(c, 1)).fillRect(x - r, y - r, 1, 0.5); }
  const x = half(hx), y = half(hy);
  g.fillStyle(ink(skin)).fillRect(x - 2, y - 1.5, 4, 3).fillRect(x - 1.5, y - 2, 3, 4).fillStyle(skin).fillRect(x - 1.5, y - 1.5, 3, 3).fillStyle(tone(skin, 1)).fillRect(x - 1, y - 1.5, 1.5, 0.5).fillStyle(tone(skin, -1)).fillRect(x - 1, y + 0.5, 2, 0.5).fillRect(x + 1, y - 0.5, 0.5, 1.5);
}
/** What an arm wears: the sleeve ends at `reach` of its length. */
export interface Arm { skin: number; sleeve: number; reach: number }

/** Fishing line: hangs from the tip in an arc, bellied sideways by the wind. */
export function drawLine(g: G, a: Pt, b: Pt, arch: number, belly: number, alpha = 0.9): void {
  const n = Math.max(6, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y)));
  let lx = 1e9, ly = 1e9;
  for (let i = 0; i <= n; i++) {
    const u = i / n, s = Math.sin(u * Math.PI), x = Math.round(a.x + (b.x - a.x) * u + belly * s), y = Math.round(a.y + (b.y - a.y) * u - arch * s * (0.6 + 0.8 * (1 - u)));
    if (x === lx && y === ly) continue;
    g.fillStyle(0xffffff, alpha * (i % 2 ? 0.75 : 1)).fillRect(x, y, 1, 1);
    lx = x; ly = y;
  }
}

/** Your bobber's painted half: its color and the glint on it. */
const RED: [number, number] = [0xf0402e, 0xff8a6a];
/** A two-tone bobber, white below; `r` is its radius in pixels, `spin` tumbles it. */
export function drawBobber(g: G, x: number, y: number, r: number, spin = 0, [paint, glint] = RED): void {
  const R = Math.ceil(r) + 1, c = Math.cos(spin), s = Math.sin(spin), X = Math.round(x), Y = Math.round(y);
  for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) {
    const d = Math.hypot(i, j);
    if (d > r + 0.9) continue;
    const v = i * s + j * c;
    g.fillStyle(d > r - 0.1 ? INK : Math.abs(v) < 0.55 ? 0x33303e : v < 0 ? (i - j > r * 0.5 || i + j < -r * 0.7 ? glint : paint) : 0xfffaf0).fillRect(X + i, Y + j, 1, 1);
  }
}
