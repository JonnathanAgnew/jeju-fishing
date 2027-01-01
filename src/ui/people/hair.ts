// Hairstyles as data: where the fringe falls, how far the sides and back hang, and any buns, tails or spikes. Strands
// and a band of shine are drawn on all of them.
import type { BodyType } from '../../config/avatarData';
import { clamp, hash, mix, noise } from '../fish/raster';
import { hatOf, hatLine } from './extras';
import type { Fit } from './person';
import { egg, slab, type Solid, tube } from './solids';

type Extra = ['ball' | 'curl' | 'spike' | 'lock', ...number[]];
interface Style {
  /** The lowest hair on the forehead: [x, y] from left to right. */
  line: [number, number][];
  /** How deep the tips of the fringe are cut. */
  jag?: number;
  /** How far the hair stands off the head, at the sides and on top. */
  puff?: [number, number];
  /** How far down it reaches in front of the ears, left and right. */
  side?: [number, number];
  /** Locks hanging in front of the shoulders, and the hair behind them: end row, half width. */
  front?: [number, number];
  back?: [number, number];
  /** Where the parting is. */
  part?: number;
  curly?: boolean;
  /** Clipped short, so skin shows through: everywhere, or at the sides only. */
  clipped?: 'all' | 'sides';
  /** ball x y z r, curl x y r, spike x0 y0 x1 y1 r, lock z then x y r three times. */
  more?: Extra[];
  hat?: 'beanie' | 'wrap';
  bald?: boolean;
}

const SIDE: Style['side'] = [8.2, 8.2];
export const HAIR = {
  buzz: { line: [[7, 6.4], [9, 5.2], [12, 4.9], [15, 5.2], [17, 6.4]], puff: [0.2, 0.1], side: SIDE, clipped: 'all' },
  sidePart: { line: [[7, 7.4], [8.4, 5], [9.2, 4.5], [12, 5.6], [15, 6.9], [17, 8]], jag: 0.5, puff: [0.55, 0.7], side: [8.4, 8.8], part: 8.9 },
  spiky: { line: [[7, 6.8], [9, 5.6], [12, 6], [15, 5.6], [17, 6.8]], jag: 1, puff: [0.5, 0.3], side: SIDE, more: [['spike', 8, 4.6, 5.9, 1.9, 1.5], ['spike', 10.2, 3.8, 9.1, 1, 1.6], ['spike', 12.6, 3.6, 13, 0.6, 1.7], ['spike', 14.7, 3.9, 16.3, 1.2, 1.6], ['spike', 16.2, 5, 18.5, 2.8, 1.4], ['spike', 7.3, 6, 5.2, 4, 1.1]] },
  undercut: { line: [[7, 4.8], [8.6, 5], [11, 6.1], [14, 5.2], [16, 4.2], [17, 4]], jag: 0.5, puff: [0.3, 0.9], side: [8.6, 8.6], clipped: 'sides', more: [['lock', 11, 8.6, 3.6, 1.5, 12, 2.5, 1.9, 16.4, 4.2, 1.2]] },
  curlyTop: { line: [[7, 5], [9, 5.9], [11, 5.3], [13, 6], [15, 5.3], [17, 5]], puff: [0.5, 1], side: [8.4, 8.4], curly: true, clipped: 'sides', more: [['curl', 7.2, 3.9, 1.8], ['curl', 9.3, 2.8, 1.8], ['curl', 12, 2.4, 1.9], ['curl', 14.7, 2.8, 1.8], ['curl', 16.8, 3.9, 1.8]] },
  mohawk: { line: [[7, 3.4], [10.2, 3.4], [10.6, 5.8], [12, 6.9], [13.4, 5.8], [13.8, 3.4], [17, 3.4]], puff: [0.15, 0.1], side: [8.6, 8.6], clipped: 'sides', more: [['spike', 12, 4.4, 12.2, 1.1, 1.6], ['spike', 11.3, 4, 10.3, 1, 1], ['spike', 12.8, 4, 13.9, 1.1, 1], ['lock', 11.5, 12, 2.2, 1.5, 12, 3.6, 1.8, 12.2, 5.8, 0.8]] },
  surfer: { line: [[7, 8.6], [8.6, 6.4], [11.4, 3.9], [12.6, 3.9], [15.4, 6.4], [17, 8.6]], puff: [0.6, 0.6], side: [11.5, 11.5], front: [15, 1.25], back: [16.4, 6], part: 12 },
  manBun: { line: [[7, 6.4], [9, 4.9], [12, 4.4], [15, 4.9], [17, 6.4]], puff: [0.3, 0.3], side: [8.4, 8.4], more: [['ball', 12, 2.1, 8.4, 1.75]] },
  afro: { line: [[7, 6.2], [9, 5.2], [12, 5], [15, 5.2], [17, 6.2]], puff: [1.9, 1.2], side: [10, 10], curly: true, back: [11.6, 7.2], more: [['curl', 5.2, 4.6, 2.3], ['curl', 7.6, 3, 2.3], ['curl', 10.5, 2.6, 2.2], ['curl', 13.5, 2.6, 2.2], ['curl', 16.4, 3, 2.3], ['curl', 18.8, 4.6, 2.3], ['curl', 4.8, 7.6, 2.2], ['curl', 19.2, 7.6, 2.2], ['curl', 5.6, 10, 1.7], ['curl', 18.4, 10, 1.7]] },
  beanie: { line: [[7, 6], [17, 6]], puff: [0.15, 0], side: [8.6, 8.6], clipped: 'all', hat: 'beanie' },
  pixie: { line: [[7, 8.4], [8.4, 7], [10.5, 6.6], [13, 5.5], [14.6, 4.9], [16, 6.6], [17, 8]], jag: 0.8, puff: [0.55, 0.5], side: [10, 9.6], more: [['lock', 9.4, 6.8, 8, 1, 6.5, 9.6, 0.9, 7, 11, 0.3], ['lock', 9.4, 17.2, 8, 1, 17.5, 9.4, 0.9, 17.1, 10.8, 0.3]] },
  bob: { line: [[7, 7.1], [9.5, 7], [12, 7.2], [14.5, 7], [17, 7.1]], jag: 0.45, puff: [0.9, 0.5], side: [12, 12], back: [13.2, 6.2], more: [['lock', 9.7, 6.5, 7, 1.3, 5.9, 10, 1.45, 6.9, 12.9, 0.9], ['lock', 9.7, 17.5, 7, 1.3, 18.1, 10, 1.45, 17.1, 12.9, 0.9]] },
  ponytail: { line: [[7, 8], [8.6, 6.2], [11, 6.6], [13.6, 5], [15.4, 6], [17, 7.8]], jag: 0.7, puff: [0.45, 0.4], side: [10, 9.2], more: [['lock', 1, 16.6, 3.4, 1.9, 20.3, 6.4, 2.2, 19.6, 14.4, 0.8], ['lock', 9.5, 6.8, 7.6, 0.9, 6.5, 10, 0.8, 6.9, 12, 0.3]] },
  twinBuns: { line: [[7, 8], [8.8, 6.8], [11.6, 4.6], [12.4, 4.6], [15.2, 6.8], [17, 8]], jag: 0.5, puff: [0.45, 0.4], side: [9.6, 9.6], part: 12, more: [['ball', 7.4, 2.5, 8.5, 2], ['ball', 16.6, 2.5, 8.5, 2]] },
  long: { line: [[7, 9], [8.4, 6.9], [11.5, 4], [12.5, 4], [15.6, 6.9], [17, 9]], puff: [0.65, 0.5], side: [12, 12], front: [18, 1.35], back: [20, 6.3], part: 12 },
  braid: { line: [[7, 8.6], [8.6, 7.2], [11, 6.8], [14.4, 4.6], [16, 6], [17, 7.8]], jag: 0.5, puff: [0.55, 0.45], side: [10.6, 9.4], part: 14.3, more: [['ball', 7, 12.2, 10, 1.35], ['ball', 6.7, 14, 10.1, 1.35], ['ball', 6.9, 15.8, 10, 1.3], ['ball', 6.7, 17.5, 10.1, 1.2], ['ball', 6.9, 19, 10, 1]] },
  curls: { line: [[7, 7.6], [9, 6.4], [12, 6.7], [15, 6.1], [17, 7.6]], puff: [1.5, 1.2], side: [13, 13], curly: true, back: [15.4, 7.2], more: [['curl', 5.6, 4.4, 2.1], ['curl', 8.2, 3, 2.1], ['curl', 12, 2.6, 2.1], ['curl', 15.8, 3, 2.1], ['curl', 18.4, 4.4, 2.1], ['curl', 5, 7.4, 2.1], ['curl', 19, 7.4, 2.1], ['curl', 5, 10.4, 2], ['curl', 19, 10.4, 2], ['curl', 5.6, 13.2, 1.9], ['curl', 18.4, 13.2, 1.9]] },
  sideSwept: { line: [[7, 5.6], [8.4, 4.6], [11, 5.6], [14, 7], [17, 9]], jag: 0.3, puff: [0.6, 0.6], side: [8.8, 12], part: 8.6, back: [14, 5.8], more: [['lock', 9.8, 17, 7, 1.5, 18.2, 12, 1.9, 16.9, 18.6, 0.8]] },
  wrap: { line: [[7, 7.4], [9, 6.6], [12, 7], [15, 6.6], [17, 7.4]], jag: 0.6, puff: [0.2, 0.1], side: [9, 9], hat: 'wrap' },
  spaceBuns: { line: [[7, 8.2], [8.6, 7], [11, 6], [13, 6], [15.4, 7], [17, 8.2]], jag: 0.8, puff: [0.45, 0.4], side: [10, 10], part: 12, more: [['ball', 6.6, 2.7, 11, 2.2], ['ball', 17.4, 2.7, 11, 2.2], ['lock', 9.6, 6.8, 8, 0.9, 6.2, 11, 0.75, 6.8, 13.6, 0.2], ['lock', 9.6, 17.2, 8, 0.9, 17.8, 11, 0.75, 17.2, 13.6, 0.2]] },
  // Cuts that only other people wear.
  bald: { line: [[7, 0], [17, 0]], bald: true },
  crown: { line: [[7, 9], [7.8, 7], [8, 0], [16, 0], [16.2, 7], [17, 9]], puff: [0.7, 0.1], side: [10, 10] },
  receding: { line: [[7, 6.4], [8.6, 4.2], [10.4, 3.6], [12, 4.5], [13.6, 3.6], [15.4, 4.2], [17, 6.4]], puff: [0.3, 0.35], side: [9, 9] },
  lowBun: { line: [[7, 7], [9, 5.4], [11.5, 4], [12.5, 4], [15, 5.4], [17, 7]], puff: [0.35, 0.3], side: [8.8, 8.8], part: 12, more: [['ball', 16.6, 11.4, 5, 2]] },
  highBun: { line: [[7, 7.4], [9, 5.8], [12, 5], [15, 5.8], [17, 7.4]], jag: 0.4, puff: [0.4, 0.3], side: [10.4, 10.4], more: [['ball', 12, 2.3, 8.4, 2.1]] },
  wavy: { line: [[7, 8], [8.5, 6.6], [10.6, 6.4], [13.4, 4.4], [15.4, 6.2], [17, 8.4]], jag: 0.5, puff: [0.8, 0.7], side: [12, 12], front: [16, 1.5], back: [16.8, 6.5], part: 13.6 },
  bowl: { line: [[7, 7.4], [12, 6.9], [17, 7.4]], jag: 0.35, puff: [0.7, 0.5], side: [9.4, 9.4] },
  quiff: { line: [[7, 6], [9, 4.4], [12, 4.2], [15, 4.6], [17, 6.2]], puff: [0.4, 0.6], side: [9, 9], more: [['lock', 11, 8.4, 3.8, 1.5, 11.6, 1.5, 2, 15.8, 2.7, 1.3]] },
  pigtails: { line: [[7, 7.4], [9.5, 7], [12, 7.2], [14.5, 7], [17, 7.4]], jag: 0.45, puff: [0.45, 0.4], side: [9, 9], part: 12, more: [['lock', 2, 6.6, 8.6, 1.3, 3.9, 11, 1.7, 4.7, 15.4, 0.6], ['lock', 2, 17.4, 8.6, 1.3, 20.1, 11, 1.7, 19.3, 15.4, 0.6]] },
} satisfies Record<string, Style>;
export type HairId = keyof typeof HAIR;

/** The order the player's save numbers them in. */
export const PLAYER_HAIR: Record<BodyType, HairId[]> = {
  male: ['buzz', 'sidePart', 'spiky', 'undercut', 'curlyTop', 'mohawk', 'surfer', 'manBun', 'afro', 'beanie'],
  female: ['pixie', 'bob', 'ponytail', 'twinBuns', 'long', 'braid', 'curls', 'sideSwept', 'wrap', 'spaceBuns'],
};

/** Round curls: each cell of a loose grid is a ringlet, lit from above left and dark where two meet. */
function ringlets(x: number, y: number): number {
  const g = 1.75, ci = Math.floor(x / g), cj = Math.floor(y / g); let d1 = 9, d2 = 9, lx = 0, ly = 0;
  for (let j = cj - 1; j <= cj + 1; j++) for (let i = ci - 1; i <= ci + 1; i++) {
    const dx = x / g - (i + 0.25 + hash(i, j, 3) * 0.5), dy = y / g - (j + 0.25 + hash(i, j, 4) * 0.5), d = Math.hypot(dx, dy);
    if (d < d1) { d2 = d1; d1 = d; lx = dx; ly = dy; } else if (d < d2) d2 = d;
  }
  return d2 - d1 < 0.14 ? -1.5 : clamp((-lx * 0.6 - ly * 0.8) * 2.6, -1, 1.4);
}

export function hairOf(f: Fit): Solid[] {
  const { p, pose, up: u } = f, s: Style = HAIR[p.hair.style], c = p.hair.color, out: Solid[] = [], look = pose.look * 0.75;
  if (s.bald) return out;
  const brim = hatLine(s.hat ? { kind: s.hat, color: c } : p.hat), under = (y: number) => y - u > brim, [px, py] = s.puff ?? [0.45, 0.4], part = s.part === undefined ? null : s.part + look;
  const strands = (x: number, y: number): number => {
    const Y = y - u; if (s.curly) return ringlets(x, Y);
    const from = part ?? 12, fan = (x - from) * (1 - clamp((Y - 2) / 14) * 0.35), n = noise(fan * 2.1 + 40, Y * 0.3 + fan * 0.12, 5), shine = Math.abs(Y - 4.3 - (x - 12) * (x - 12) * 0.055) < 0.65 && x < 15.5 ? 0.9 : 0;
    return (n > 0.68 ? 0.8 : n < 0.3 ? -0.9 : 0) + shine + (part !== null && !pose.back && Y < 5.4 && Math.abs(x - part) < 0.28 ? -2 : 0);
  };
  const short = (x: number, y: number) => (Math.floor(x * 2) + Math.floor(y * 2)) % 2 ? mix(c, p.skin, 0.3) : mix(c, p.skin, 0.16);
  const line = (x: number): number => {
    const X = x - look, l = s.line, i = Math.max(1, l.findIndex((q) => q[0] >= X)), [a, b] = X >= l[l.length - 1][0] ? [l[l.length - 1], l[l.length - 1]] : [l[i - 1], l[i]], t = b[0] === a[0] ? 0 : clamp((X - a[0]) / (b[0] - a[0]));
    return a[1] + (b[1] - a[1]) * t + (s.jag ?? 0) * (Math.abs(((X * 0.62) % 1) - 0.5) * 2 - 0.5) * 1.3;
  };
  const side = s.side ?? [8, 8], top = s.clipped === 'sides';
  const cap = (grow: [number, number], z: number, paint: Solid['paint'], keep: (x: number, y: number) => boolean, lift?: Solid['lift']) => egg('hair', 12, 7.4 + u - grow[1] * 0.45, z, 5.15 + grow[0], 5 + grow[1] * 0.75, paint, { depth: 4.75, square: 2.2, shine: 0.8, lift, keep: (x, y) => under(y) && keep(x, y - u) });
  const onSide = (x: number, Y: number) => Math.abs(x - 12) > 4.15 - (Y > 9 ? 0.25 : 0) && Y < (x < 12 ? side[0] : side[1]);
  if (top) out.push({ ...cap([0.2, 0.1], 10.1, short, (x, Y) => pose.back ? Y < 10.6 : Y < 5.3 + Math.abs(x - 12 - look) * 0.12 || onSide(x, Y)), group: 'sides' });
  out.push(cap([px, py], 10.9, s.clipped === 'all' ? short : c, (x, Y) => (pose.back ? Y < (top ? 7 : 11.6) : Y < line(x) || (!top && onSide(x, Y))), s.clipped === 'all' ? undefined : strands));
  const behind = pose.back ? 10 : 0.6;
  if (s.back) { const [end, half] = s.back; out.push(slab(pose.back ? 'hair' : 'back-hair', behind, 2, [[4, 12, half * 0.8], [8, 12, half], [end - 2, 12, half * 0.96], [end, 12, half * 0.78]].map(([y, x, h]) => [y + u, x, h]), c, { cap: 1.4, lift: (x, y) => strands(x, y) - (pose.back ? 0 : 1), keep: (x, y) => under(y) && y - u < end - 0.9 * Math.abs(((x * 0.55) % 1) - 0.5) * 2 })); }
  if (s.front && !pose.back) for (const k of [-1, 1]) { const [end, r] = s.front, X = (d: number) => 12 + k * d; out.push(tube('hair', 9.3, [[X(5.1), 6.5 + u, r * 0.9], [X(5.5), 10.5 + u, r], [X(5), end - 2 + u, r * 0.95], [X(4.7), end + u, 0.35]], c, { lift: strands, keep: (_, y) => under(y) })); }
  for (const e of s.more ?? []) {
    const n = e.slice(1) as number[], keep = (_: number, y: number) => under(y);
    if (e[0] === 'ball') out.push(egg(`bun${n[0]}${n[1]}`, n[0], n[1] + u, pose.back ? 14 - n[2] / 2 : n[2], n[3], n[3] * 0.95, c, { lift: (x, y) => (noise((x - n[0]) * 1.6 + (y - u - n[1]) * 1.5, (x - n[0]) * 0.4, 8) > 0.6 ? 0.7 : 0) + (noise((x - n[0]) * 1.7 - (y - u - n[1]), 2, 9) < 0.34 ? -0.9 : 0) }));
    else if (e[0] === 'curl') out.push(egg('hair', n[0], n[1] + u, 9.6, n[2], n[2], c, { lift: strands, keep: (x, y) => keep(x, y) && (pose.back || y - u < 6.4 || Math.abs(x - 12) > 4.4), depth: 3.4 }));
    else if (e[0] === 'spike') out.push(tube('hair', 10.6, [[n[0], n[1] + u, n[4]], [n[2], n[3] + u, 0.12]], c, { lift: strands, keep }));
    else out.push(tube(n[0] < 5 && !pose.back ? 'tail' : 'hair', pose.back && n[0] < 5 ? 11 : n[0], [[n[1], n[2] + u, n[3]], [n[4], n[5] + u, n[6]], [n[7], n[8] + u, n[9]]], c, { lift: strands, keep }));
  }
  if (s.hat) out.push(...hatOf({ kind: s.hat, color: s.hat === 'wrap' ? 0xf0ead8 : c }, f));
  return out;
}
