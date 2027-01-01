// Hats, and the things people carry or wear on their back.
import { mix, noise, tone } from '../fish/raster';
import type { Fit } from './person';
import { egg, type Paint, raw, slab, type Solid, tube } from './solids';

export type HatKind = 'beanie' | 'wrap' | 'cap' | 'sun' | 'captain' | 'beret' | 'bucket' | 'headband' | 'goggles' | 'toque' | 'knit' | 'straw' | 'flower' | 'brushes' | 'visor' | 'headphones';
export interface Hat { kind: HatKind; color: number; band?: number }
/** The row hair stops at under each hat. Hats that sit on the hair leave it alone. */
const LINE: Partial<Record<HatKind, number>> = { beanie: 5.2, wrap: 5.4, cap: 4.9, sun: 5, captain: 5, beret: 4.2, bucket: 5, toque: 4.9, knit: 5.4, straw: 5 };
export const hatLine = (h?: Hat): number => (h ? LINE[h.kind] ?? -99 : -99);

export function hatOf(h: Hat, f: Fit): Solid[] {
  const u = f.up, back = !!f.pose.back, c = h.color, band = h.band ?? tone(c, -2), out: Solid[] = [], look = f.pose.look * 0.75;
  const dome = (top: number, low: number, half: number, paint: Paint, lift?: Solid['lift'], square = 2.3) => out.push(slab('hat', 10.6, 4.9, [[top, 12, half * 0.55], [top + 1, 12, half * 0.82], [(top + low) / 2 + 0.4, 12, half], [low, 12, half]].map(([y, x, r]) => [y + u, x, r]), paint, { cap: 1.5, square, lift }));
  const rib = (low: number, tall: number, half: number, paint: Paint, group = 'band') => out.push(slab(group, 11.1, 5, [[low - tall + u, 12, half], [low + u, 12, half]], paint, { cap: 0.5, lift: (x) => (Math.floor(x * 1.25) % 2 ? 0.5 : -0.8) }));
  const brim = (y: number, rx: number, ry: number, paint: Paint, z = 11.4) => out.push(egg('brim', 12, y + u, z, rx, ry, paint, { depth: 4.4, square: 2.1 }));
  switch (h.kind) {
    case 'beanie': dome(1, 5, 5.6, c, (x) => (Math.floor(x * 1.25) % 2 ? 0.4 : -0.5)); rib(6.1, 1.9, 5.75, tone(c, 1)); break;
    case 'knit': dome(0.8, 5.4, 5.6, (x, y) => ((Math.floor(x * 1.3) + Math.floor((y - u) * 1.3)) % 3 === 0 ? tone(c, 2) : c)); rib(6.3, 2, 5.8, band); out.push(egg('pom', 12, 0.5 + u, 10, 1.5, 1.3, tone(c, 1), { lift: (x, y) => (noise(x * 3, y * 3, 4) - 0.5) * 3 })); break;
    case 'wrap': dome(1, 6, 5.9, c, (x, y) => { const k = (x * 0.5 + (y - u) * 0.9 + 20) % 1.7; return k < 0.35 ? -1.2 : k < 0.9 ? 0.4 : 0; }); rib(6.3, 1.2, 6, c, 'band'); out.push(tube('knot', 9, [[17, 3, 1], [18.9, 1.7, 1.05], [19.4, 1.2, 0.4]].map(([x, y, r]) => [x, y + u, r]), c), tube('knot2', 8.8, [[17, 3.6, 1], [19.6, 4, 0.9], [20.3, 5.4, 0.35]].map(([x, y, r]) => [x, y + u, r]), c), tube('fall', 8.4, [[17.6, 6, 0.9], [18.1, 8.5, 1], [17.6, 11, 0.4]].map(([x, y, r]) => [x, y + u, r]), c)); break;
    case 'cap': dome(1.5, 5.2, 5.5, (x, y) => (!back && Math.hypot(x - 12 - look, y - u - 3.6) < 1.1 ? band : Math.abs(Math.abs(x - 12) - 2.9 - (y - u) * 0.12) < 0.15 ? raw(tone(c, -1)) : c)); out.push(egg('button', 12, 1.5 + u, 12, 0.8, 0.5, band)); if (!back) out.push(egg('brim', 12.6 + look * 1.4, 5.6 + u, 13, 5.2, 1.15, tone(c, 0), { depth: 3.4, lift: (_, y) => (y - u > 5.9 ? -1 : 0.4) })); else rib(5.5, 1, 5.6, c, 'strap'); break;
    case 'visor': out.push(slab('hat', 11, 4.9, [[3.4 + u, 12, 5.6], [5.4 + u, 12, 5.75]], c, { cap: 0.5 })); if (!back) out.push(egg('brim', 12 + look, 5.8 + u, 13, 5.6, 1.15, band, { depth: 3.4 })); break;
    case 'straw': case 'sun': {
      const weave = (x: number, y: number) => ((Math.floor(x * 2) + Math.floor((y - u) * 2)) % 2 ? 0.3 : -0.45);
      dome(0.7, 4.8, 5.1, c, weave); rib(5, 1.5, 5.25, band); brim(5.6, h.kind === 'sun' ? 9.6 : 8.4, 1.5, c, 11); out[out.length - 1].lift = weave; break;
    }
    case 'captain':
      out.push(slab('hat', 10.8, 5, [[0.5 + u, 12, 4.6], [1.7 + u, 12, 6.7], [3.2 + u, 12, 6.6], [4 + u, 12, 5.6]], c, { cap: 1.2, lift: (x, y) => (noise(x * 0.8, (y - u) * 1.1, 7) < 0.34 ? -0.7 : 0) }), slab('band', 11.2, 5, [[3.5 + u, 12, 5.55], [5.5 + u, 12, 5.7]], (_, y) => (Math.abs(y - u - 5.1) < 0.2 ? raw(0xe8bc4a) : band), { cap: 0.3 }));
      if (!back) out.push(egg('brim', 12 + look, 5.9 + u, 12.6, 5.3, 1, 0x1c1c2e, { depth: 3.6, shine: 1.7 }), egg('badge', 12 + look, 3.6 + u, 16, 1.25, 1.2, 0xffd04a, { shine: 1.4 }), egg('badge2', 12 + look, 3.6 + u, 17, 0.5, 0.5, 0xfff8e0)); break;
    case 'beret': out.push(egg('hat', 12.9, 2.7 + u, 11.6, 7.2, 2.9, c, { depth: 4.6, square: 2.2, turn: -0.13, lift: (x, y) => (noise(x * 0.7, (y - u) * 1.2, 15) > 0.62 ? 0.5 : 0) }), slab('band', 11.1, 4.9, [[4 + u, 12, 5.45], [5.1 + u, 12, 5.6]], band, { cap: 0.3 }), tube('stalk', 12, [[13, 0.5 + u, 0.4], [13.5, -0.5 + u, 0.35]], band, { straight: true })); break;
    case 'bucket': dome(1, 4.6, 5.3, (_, y) => (Math.abs(y - u - 4.2) < 0.35 ? band : c)); out.push(slab('brim', 11.4, 4.9, [[4.5 + u, 12, 5.5], [6.5 + u, 12, 6.9]], (_, y) => (Math.floor((y - u) * 2) % 2 ? c : tone(c, -1)), { cap: 0.4 })); break;
    case 'headband': out.push(slab('hat', 10.4, 5, [[4.2 + u, 12, 5.75], [5.8 + u, 12, 5.85]], (_, y) => (Math.abs(y - u - 5) < 0.25 ? tone(c, 1) : c), { cap: 0.4 }), tube('tie', 8.8, [[6.6, 5, 0.8], [4.9, 6.2, 0.75], [4.2, 8.4, 0.35]].map(([x, y, r]) => [x, y + u, r]), c), tube('tie2', 8.7, [[6.6, 5, 0.7], [4.2, 4.9, 0.7], [3.2, 6, 0.3]].map(([x, y, r]) => [x, y + u, r]), c)); break;
    case 'goggles': out.push(slab('strap', 10.6, 5, [[3.5 + u, 12, 5.6], [4.9 + u, 12, 5.75]], c, { cap: 0.3 })); if (!back) for (const k of [-1, 1]) out.push(egg('lens', 12 + k * 2.55 + look, 4.1 + u, 12.3, 2.45, 1.65, (x, y) => { const a = (x - 12 - k * 2.55 - look) / 2.45, b = (y - u - 4.1) / 1.65, r = a * a + b * b; return r > 0.52 ? c : raw(a + b * 1.2 < -0.45 ? 0xe8fcff : b > 0.25 ? 0x3a9ab8 : 0x7fd8e8); }, { depth: 4, square: 2.5 })); break;
    case 'toque': out.push(...[[8.4, 1.3, 2.5], [12, 0.6, 2.9], [15.6, 1.3, 2.5]].map(([x, y, r]) => egg('hat', x, y + u, 11, r, r * 0.95, c)), slab('hat-band', 11.4, 4.9, [[2.4 + u, 12, 5.1], [5.4 + u, 12, 5.4]], c, { cap: 0.3, lift: (x) => (Math.floor(x * 1.1) % 2 ? 0.3 : -0.6) })); break;
    case 'flower': if (!back) { for (let i = 0; i < 5; i++) out.push(egg(`petal${i}`, 16.2 + Math.cos(i * 1.257 - 1.57) * 1.15, 4.6 + u + Math.sin(i * 1.257 - 1.57) * 1.15, 15 + i * 0.1, 1, 1, c)); out.push(egg('heart', 16.2, 4.6 + u, 16.4, 0.7, 0.7, band)); } break;
    case 'brushes': out.push(tube('brush', back ? 15 : 7.5, [[8, 3.4 + u, 0.42], [17.6, -1.4 + u, 0.42]], 0xf0d09a, { straight: true }), tube('tip', back ? 15.2 : 7.7, [[17.2, -1.2 + u, 0.55], [19, -2.1 + u, 0.5]], band, { straight: true })); break;
    case 'headphones': out.push(tube('hat', 11.5, [[6.3, 7 + u, 0.6], [6.9, 2.8 + u, 0.75], [12, 0.9 + u, 0.8], [17.1, 2.8 + u, 0.75], [17.7, 7 + u, 0.6]], c)); for (const k of [-1, 1]) out.push(egg(`cup${k}`, 12 + k * 5.9, 8.4 + u, 13, 1.35, 2, band)); break;
  }
  return out;
}

export type HeldKind = 'surfboard' | 'cane' | 'guitar' | 'skewer' | 'ice' | 'fan' | 'lantern' | 'camera' | 'bag' | 'cup' | 'rod' | 'strap' | 'case' | 'sticks' | 'balloon' | 'tote';
/** Something carried; `side` is the hand it is in, 0 for the left of the picture. */
export interface Held { kind: HeldKind; color: number; trim?: number; side?: 0 | 1 }

export function carry(h: Held, f: Fit): Solid[] {
  const side = h.side ?? 1, [hx, hy] = f.arms[side][2], u = f.up, c = h.color, t = h.trim ?? 0xf6f0e0, m = side || f.pose.turned ? 1 : -1, back = !!f.pose.back, front = back ? -3 : 12, out: Solid[] = [];
  const grip = () => out.push(egg(`arm${side}`, hx, hy + 0.5, front + 2, 1.25, 1.2, f.p.skin));
  switch (h.kind) {
    case 'surfboard': out.push(slab('board', back ? 9 : 0, 1, [[-3, hx + m * 1.7, 0.4], [-1, hx + m * 1.7, 1.9], [6, hx + m * 1.7, 2.75], [18, hx + m * 1.7, 2.75], [26, hx + m * 1.7, 2], [30.4, hx + m * 1.7, 0.8]], (x, y) => (Math.abs(x - hx - m * 1.7) < 0.22 ? raw(tone(t, -1)) : (y > 6 && y < 8.5) || (y > 20 && y < 21) ? t : y > 9 && y < 10 ? tone(t, 1) : c), { shine: 0.9 })); break;
    case 'cane': out.push(tube('held', front, [[hx + m * 0.6, hy - 0.6, 0.6], [hx + m * 0.8, 27 + u * 0, 0.5], [hx + m * 0.8, 30.7, 0.5]], c), tube('held', front, [[hx + m * 0.6, hy - 0.6, 0.62], [hx - m * 0.4, hy - 1.9, 0.62], [hx - m * 1.5, hy - 1, 0.5]], c)); grip(); break;
    case 'guitar': { const z = back ? 11 : -1; out.push(egg('guitar', 6.6, 20.6 + u, z, 4.1, 3.6, c, { depth: 1 }), egg('guitar', 8.6, 16.9 + u, z, 2.9, 2.6, c, { depth: 1 }), tube('neck-g', z + 0.3, [[10.6, 13.6 + u, 0.8], [18.6, 1.4 + u, 0.72]], t, { straight: true }), egg('pegs', 19.3, 0.5 + u, z + 0.6, 1.2, 1.5, tone(t, -2), { turn: 0.6 })); if (!back) out.push(tube('strap', 8, [[16.4, 14.4 + u, 0.62], [12, 18 + u, 0.62], [7.9, 21.6 + u, 0.62]], mix(c, 0x5a2a5a, 0.5), { straight: true })); break; }
    case 'strap': out.push(tube('strap', back ? 8.4 : 8, [[16, 14.4 + u, 0.55], [12, 18 + u, 0.55], [8, 21.4 + u, 0.55]], c, { straight: true })); break;
    case 'tote': case 'bag': out.push(tube('strap', back ? 8.4 : 8, [[12 - m * 3.4, 14.2 + u, 0.42], [12, 17.4 + u, 0.42], [12 + m * 4, 21 + u, 0.42]], tone(c, -1), { straight: true }), egg('bag', 12 + m * 5, 22.4 + u, 9, 2.6, 2.2, (_, y) => (Math.abs(y - u - 21.6) < 0.25 ? raw(t) : c), { square: 3.4, depth: 1.4 })); break;
    case 'camera': if (!back) out.push(tube('strap', 7.8, [[9.4, 14 + u, 0.3], [10.6, 17 + u, 0.3]], 0x2a2430, { straight: true }), tube('strap', 7.8, [[14.6, 14 + u, 0.3], [13.4, 17 + u, 0.3]], 0x2a2430, { straight: true }), egg('camera', 12, 18 + u, 9, 2.3, 1.5, c, { square: 4, depth: 1 }), egg('lens', 12, 18.1 + u, 10.4, 1, 1, (x, y) => (x + y - u < 29.8 ? raw(0xbfe4f4) : 0x243048), { depth: 1 })); break;
    case 'skewer': out.push(tube('stick', front, [[hx, hy + 0.8, 0.28], [hx + m * 0.9, hy - 6.5, 0.28]], 0xe8cf9a, { straight: true })); for (let i = 0; i < 3; i++) out.push(egg(`bite${i}`, hx + m * (0.4 + i * 0.22), hy - 2.6 - i * 1.7, front + 1, 1.15, 0.95, i % 2 ? t : c)); grip(); break;
    case 'ice': out.push(tube('cone', front, [[hx + m * 0.2, hy + 0.7, 0.2], [hx + m * 0.3, hy - 2, 1.15]], 0xe0a860, { straight: true }), egg('ice', hx + m * 0.3, hy - 3.1, front + 1, 1.6, 1.5, c), egg('ice2', hx + m * 0.4, hy - 4.8, front + 0.8, 1.25, 1.2, t)); grip(); break;
    case 'cup': out.push(slab('cup', front, 1, [[hy - 3, hx + m * 0.3, 1.5], [hy + 0.6, hx + m * 0.3, 1.1]], (_, y) => (y < hy - 2.2 ? tone(c, 2) : c), { cap: 0.3 }), tube('straw', front - 0.5, [[hx + m * 0.5, hy - 2.6, 0.28], [hx + m * 1.1, hy - 5, 0.28]], t, { straight: true })); grip(); break;
    case 'fan': out.push(tube('stick', front, [[hx, hy + 0.9, 0.35], [hx + m * 0.5, hy - 2, 0.35]], 0xc08a50, { straight: true }), egg('fan', hx + m * 0.9, hy - 4, front + 0.6, 2.7, 2.5, (x, y) => (Math.hypot(x - hx - m * 0.9, y - hy + 4) < 1.1 ? t : Math.floor(Math.atan2(y - hy + 1.6, x - hx - m * 0.5) * 5) % 2 ? c : tone(c, 1)), { depth: 0.6 })); grip(); break;
    case 'lantern': out.push(tube('stick', front, [[hx, hy + 0.6, 0.32], [hx + m * 2.4, hy - 4.2, 0.3]], 0x8a5a34, { straight: true }), egg('lantern', hx + m * 2.9, hy - 1.6, front + 1, 2.1, 2.3, (_, y) => raw(Math.abs(y - hy + 1.6) > 1.7 ? 0x5a2a30 : Math.floor((y - hy + 20) * 1.1) % 2 ? tone(c, 1) : tone(c, 2)), { square: 2.4 })); grip(); break;
    case 'balloon': out.push(tube('string', front - 1, [[hx, hy, 0.18], [hx + m * 1.4, hy - 9, 0.18], [hx + m * 1, hy - 14, 0.18]], 0xf0ead8), egg('balloon', hx + m * 1, hy - 17.4, front, 3, 3.5, c, { shine: 1.4 })); grip(); break;
    case 'case': out.push(egg('case', hx, hy + 3.6, front, 3.6, 2.5, (_, y) => (Math.abs(y - hy - 2.7) < 0.2 ? raw(tone(c, -2)) : c), { square: 4, depth: 1 }), egg('clasp', hx, hy + 2.9, front + 1.2, 0.6, 0.5, t)); grip(); break;
    case 'rod': out.push(tube('rod', front, [[hx - m * 0.7, hy + 2.4, 0.5], [hx + m * 0.4, hy - 2, 0.42], [hx + m * 4, hy - 16, 0.25]], c, { straight: true })); grip(); break;
    case 'sticks': out.push(tube('stick', front, [[hx, hy + 1, 0.4], [hx + m * 2.4, hy - 4.4, 0.35]], c, { straight: true })); grip(); break;
  }
  return out;
}
