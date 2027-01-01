// Clothes: shells fitted over the body, with their seams, folds, pockets, straps and prints.
import { hash, luma, mix, noise, tone } from '../fish/raster';
import type { Fit } from './person';
import { egg, hit, type Paint, raw, slab, type Solid, type SolidOptions, tube } from './solids';

const GOLD = 0xe8bc4a;
/** The first `t` joints of a limb. */
function part(pts: number[][], t: number): number[][] {
  const i = Math.min(pts.length - 2, Math.floor(t)), k = Math.min(1, t - i), a = pts[i], b = pts[i + 1];
  return [...pts.slice(0, i + 1), a.map((v, n) => v + (b[n] - v) * k)];
}
const grown = (pts: number[][], by: number): number[][] => pts.map(([x, y, r]) => [x, y, r + by]);
/** The stretch of a limb between two joints. */
const from = (pts: number[][], a: number, b: number): number[][] => { const head = part(pts, a).pop()!, rest = part(pts, b); return [head, ...rest.slice(Math.floor(a) + 1)]; };
const folds = (x: number, y: number, seed: number, much = 1): number => { const n = noise(x * 0.9 + y * 0.45, y * 0.42 - x * 0.16, seed); return n > 0.7 ? 0.6 * much : n < 0.33 ? -0.85 * much : 0; };

export function dress(f: Fit): Solid[] {
  const { p, pose, up: u, wide, female } = f, { top, bottom, shoes } = p, out: Solid[] = [], back = !!pose.back, skin = p.skin;
  const X = (x: number) => (x - 12) / wide, c = top.color, trim = top.trim ?? 0xf6f0e0, light = luma(c) > 0.62;
  const edge = (k: number) => tone(k, -2), seam = raw(edge(c));

  // ---------- below ----------
  const b = bottom.color, btrim = bottom.trim ?? tone(b, 1), legs = (t: number, by: number, paint: Paint, group = 'bottom', o: SolidOptions = {}) => f.legs.forEach((l, i) => out.push(tube(group + i, 2.2, grown(part(l, f.sit ? Math.min(t, 1.7) : t), by), paint, { lift: (x, y) => folds(x, y, 11 + i), straight: true, ...o })));
  const hipPts = f.sit ? [[24.6, 12, 4.5], [28.4, 12, 4.7]] : [[21, 12, 4.55], [23, 12, 4.62], [24.5, 12, 4.55]];
  const hips = (paint: Paint, by = 0) => out.push(slab('bottom', 2.9, 2.5, hipPts.map(([y, x, h]) => [y, x, (h + by) * (0.5 + wide / 2)]), paint, { lift: (x, y) => folds(x, y, 12) + (!f.sit && Math.abs(x - 12) < 0.3 && y > 22.6 ? -1.2 : 0) }));
  const waist = (k: Paint, h = 0.9) => out.push(slab('belt', 4.4, 2.5, [[21.2 + (f.sit ? u : u * 0.5), 12, 4.6 * (0.5 + wide / 2)], [21.2 + h + (f.sit ? u : u * 0.5), 12, 4.62 * (0.5 + wide / 2)]], k, { cap: 0.2 }));
  const outer = (x: number, y: number): boolean => { const q = f.legs[x < 12 ? 0 : 1]; return y > 22 && Math.abs(x - 12) - Math.abs(q[0][0] - 12) > 0.85; };
  switch (bottom.kind) {
    case 'shorts': legs(0.95, 0.42, b); hips(b); waist((x) => (Math.abs(X(x)) < 0.5 ? raw(tone(b, 2)) : tone(b, -1)), 0.7); break;
    case 'board': legs(1.05, 0.45, (x, y) => (outer(x, y) ? btrim : noise(x * 0.8, y * 0.9, 21) > 0.72 ? mix(b, btrim, 0.45) : b)); hips(b); waist((x) => (Math.abs(Math.abs(X(x)) - 0.45) < 0.28 ? raw(0xfff8ea) : tone(b, -1))); break;
    case 'cargo': legs(1.1, 0.5, (x, y) => { const q = Math.abs(x - 12); if (!f.sit && q > 3.1 && y > 23.9 && y < 26) return y < 24.5 ? raw(tone(b, 1)) : Math.abs(y - 24.6) < 0.25 ? raw(edge(b)) : q < 3.5 ? raw(tone(b, -1)) : b; return b; }); hips(b);
      waist((x) => (Math.abs(X(x)) < 0.75 ? raw(Math.abs(X(x)) < 0.3 ? 0xa87a2c : GOLD) : Math.abs(Math.abs(X(x)) - 2.6) < 0.3 ? tone(b, 1) : 0x3a2a24)); break;
    case 'trousers': legs(1.95, 0.32, (x) => (Math.abs(Math.abs(x - 12) - 2.5) < 0.14 ? tone(b, 1) : b)); hips(b); waist((x) => (Math.abs(X(x)) < 0.5 ? raw(GOLD) : tone(b, -2)), 0.7); break;
    case 'overalls': legs(1.72, 0.45, (x, y) => (Math.abs(Math.abs(x - 12) - 3.9) < 0.22 && y > 23 ? raw(tone(b, 1)) : b)); legs(1.9, 0.62, tone(b, 1), 'cuff', { keep: (_, y) => !f.sit && y > 27.1, lift: 0.5 }); hips(b); break;
    case 'waders': legs(1.7, 0.5, b, 'bottom', { shine: 1.3 }); hips(b); break;
    case 'legs': legs(1.95, 0.12, (x, y) => (Math.abs(y - 25.7) < 0.85 && !f.sit ? btrim : outer(x, y) ? tone(b, 1) : b), 'bottom', { shine: 1.25 }); hips(b, -0.25); break;
    case 'swim': hips(b, -0.15); break;
    case 'skirt': hips(b); out.push(slab('skirt', 3.2, 2.9, f.sit ? [[25, 12, 4.6], [29.4, 12, 5.3]] : [[21.2, 12, 4.4], [23.5, 12, 5.1], [26.4, 12, 5.7]], (_, y) => (!f.sit && y > 25.7 ? btrim : b), { cap: 0.5, lift: (x, y) => { const k = ((x - 12) / (1 + Math.max(0, y - 21) * 0.07) * 0.62 + 50) % 1; return k < 0.2 ? -1.5 : k < 0.5 ? 0.6 : 0; } })); break;
    case 'long-skirt': hips(b); out.push(slab('skirt', 3.2, 3, f.sit ? [[25, 12, 4.8], [30.4, 12, 5.8]] : [[20, 12, 4.2], [23.5, 12, 5.3], [28.9, 12, 6.1]], (_, y) => (y > (f.sit ? 29.6 : 28.1) ? btrim : b), { cap: 0.6, lift: (x, y) => { const k = ((x - 12) / (1 + Math.max(0, y - 20) * 0.06) * 0.5 + 50.1) % 1; return k < 0.18 ? -1.4 : k < 0.45 ? 0.6 : 0; } })); break;
  }
  const s = shoes.color;
  f.feet.forEach(([x, y], i) => {
    const g = `foot${i}`, sit = f.sit ? 0.85 : 1, sole = (k: number, upper: Paint): Paint => (px, py) => (py > y + 0.62 * sit ? k : typeof upper === 'function' ? upper(px, py) : upper);
    const foot = (paint: Paint, rx = 2.15, ry = 1.4, o: SolidOptions = {}) => out.push(egg(g, x, y, 4, rx, ry * sit, paint, { square: 2.5, depth: 1.9, ...o }));
    const shaft = (t: number, by: number, paint: Paint) => { if (!f.sit) out.push(tube(g, 2.6, grown(from(f.legs[i], t, 2), by), paint, { straight: true })); };
    if (shoes.kind === 'bare') foot((px, py) => (py > y + 0.5 && hash(Math.floor(px * 2), 3) > 0.55 ? tone(skin, -1) : skin), 2, 1.25);
    else if (shoes.kind === 'sandal') foot(sole(0x6a4630, (px, py) => (Math.abs(Math.abs(px - x) - (y + 0.3 - py) * -0.9 - 0.9) < 0.42 ? s : skin)), 2.1, 1.35);
    else if (shoes.kind === 'boot') { shaft(1.45, 0.5, (_, py) => (py < 27.9 ? tone(s, 1) : s)); foot(sole(0x3a2c2a, (px, py) => (Math.abs(px - x) < 0.5 && Math.floor(py * 2) % 2 ? raw(0xe8d8b0) : s))); }
    else if (shoes.kind === 'rubber') { shaft(1.05, 0.55, (_, py) => (py < 26.6 ? tone(s, 1) : s)); foot(sole(tone(s, -2), s), 2.2, 1.45, { shine: 1.4 }); }
    else if (shoes.kind === 'sneaker') foot(sole(0xfdf8ee, (px, py) => (Math.abs(px - x) < 0.5 && Math.floor(py * 2) % 2 ? raw(0xffffff) : s)), 2.2);
    else foot(sole(0x241c26, s), 2.1, 1.3, { shine: 1.5 });
  });

  // ---------- above ----------
  const end = f.sit ? 22.6 : 22.5, torso = (by: number, low = end): number[][] => { const t = f.torso.map(([y, x, h]) => [y, x, h + by]); return low > 22.6 ? [...t, [low + u, 12, t[t.length - 1][2] + 0.25]] : t; };
  const neck = (x: number, Y: number, r = 1) => (X(x) / (1.95 * r)) ** 2 + ((Y - 13.3) / (1.5 * r)) ** 2;
  const collar = (x: number, Y: number) => !back && neck(x, Y) < 1;
  const shell = (group: string, by: number, paint: (x: number, Y: number) => number, o: SolidOptions & { low?: number; z?: number } = {}) => out.push(slab(group, 4.1 + by + (o.z ?? 0), 2.5, torso(by, o.low), (x, y) => paint(X(x), y - u), { lift: (x, y) => folds(x, y - u, 31), ...o, keep: (x, y) => (o.keep ? o.keep(X(x), y - u) : !collar(x, y - u)) }));
  const sleeves = (t: number, by: number, paint: (x: number, Y: number, along: number) => number, group = 'sleeve', o: SolidOptions = {}) => f.arms.forEach((a, i) => { if (i && pose.oneArm) return; out.push(tube(group + i, armZ(i) + 0.35, grown(part(a, t), by), (x, y) => paint(X(x), y - u, hit.u), { cut: t > 1.4, lift: (x, y) => folds(x, y - u, 41 + i), ...o })); });
  /** The end of a sleeve, turned back or ribbed. */
  const cuffs = (t: number, by: number, k: number) => f.arms.forEach((a, i) => (i && pose.oneArm ? 0 : out.push(tube(`cuff${i}`, armZ(i) + 0.65, grown(from(a, t - 0.16, t + 0.06), by), k, { straight: true, cut: true }))));
  const armZ = (i: number) => (i === 0 && pose.turned ? 1.4 : (i ? pose.right : pose.left) ? 8 : 4.6);
  const near = (x: number, Y: number, at: [number, number][], r: number) => at.some(([a, d]) => (x - a) ** 2 + (Y - d) ** 2 < r * r);
  const short = top.sleeve !== 'none', long = top.sleeve === 'long', tube2 = (k: (x: number, Y: number, along: number) => number, t = long ? 1.8 : 0.78) => { if (short) sleeves(t, 0.42, k); };
  const ring = (x: number, Y: number, k: number, base: number) => (!back && neck(x * wide + 12, Y) < 1.65 ? raw(k) : base);
  const under = top.under ?? 0xf2ece0;
  const hood = (k: number) => out.push(egg('hood', 12, 13.3 + u, back ? 8.5 : 5.6, 5, back ? 2.6 : 2, k, { lift: back ? 0 : -0.6, keep: (x, y) => back || (x - 12) ** 2 / 7 + (y - u - 14.3) ** 2 / 1.2 > 1 }));

  switch (top.kind) {
    case 'bare': case 'bikini': {
      const mark = (x: number, Y: number) => (top.kind === 'bare' && !female && !back ? (Math.abs(Y - 17.6 + Math.abs(Math.abs(x) - 2) * 0.25) < 0.3 && Math.abs(x) < 3.8 && Math.abs(x) > 0.4 ? -1 : Math.abs(x) < 0.25 && Y > 15.4 ? -1 : Math.abs(Y - 20.6) < 0.25 && Math.abs(x) < 0.3 ? -2 : 0) : Math.abs(x) < 0.25 && Math.abs(Y - 20.2) < 0.3 && !back ? -2 : 0);
      out.push(slab('torso', 4.05, 2.45, torso(0.02), (x, y) => { const Q = X(x), Y = y - u; return top.kind === 'bikini' && Math.abs(Y - 16.9) < (back ? 0.5 : 1.15 - Math.abs(Math.abs(Q) - 1.7) * 0.25) ? c : top.kind === 'bikini' && !back && Math.abs(Math.abs(Q) - 1.5 - (16 - Y) * -0.1) < 0.25 && Y < 16 ? c : skin; }, { lift: (x, y) => mark(X(x), y - u) })); break;
    }
    case 'onepiece': shell('top', 0.15, (x, Y) => (Math.abs(x) > 2.6 && Y > 17 ? trim : Math.abs(Y - 19.4) < 0.3 ? trim : c), { keep: (x, Y) => Y > (back ? 18 : 16 + (x * x) * 0.03) || Math.abs(Math.abs(x) - 2.4) < 0.5 }); break;
    case 'tank': shell('top', 0.25, (_, Y) => (Math.abs(Y - 18.6) < 0.5 ? trim : c), { keep: (x, Y) => Math.abs(x) < 3.1 + Math.max(0, Y - 16.2) * 2 && (back || neck(x * wide + 12, Y, 1.25) > 1) }); break;
    case 'tee': case 'print': case 'striped': {
      const flowers: [number, number][] = [[-3.2, 16.2], [2.6, 15.9], [0.2, 18], [-2.8, 20.1], [3, 19.5], [0.9, 21.6], [-5.8, 17.2], [5.9, 16.6], [-0.9, 15.4]];
      const pattern = (x: number, Y: number) => {
        if (top.kind === 'striped') return ((Y + 0.2) % 1.5) < 0.62 ? trim : c;
        if (top.kind !== 'print') return c;
        for (const [a, d] of flowers) { const r = Math.hypot(x - a, Y - d), petals = 0.95 + 0.25 * Math.cos(Math.atan2(Y - d, x - a) * 5); if (r < 0.34) return raw(0xffe070); if (r < petals) return trim; if (r < petals + 0.45 && Y > d && x > a) return tone(0x4a9a5a, light ? 0 : 1); }
        return c;
      };
      shell('top', 0.35, (x, Y) => ring(x, Y, edge(c), Y > 21.7 ? tone(c, -1) : pattern(x, Y))); tube2((x, Y, k) => (k > 0.86 ? tone(c, -1) : pattern(x, Y))); break;
    }
    case 'shirt': case 'apron': {
      shell('top', 0.38, (x, Y) => (!back && near(x, Y, [[0, 16], [0, 17.9], [0, 19.8]], 0.3) ? raw(light ? mix(c, 0x3a2a30, 0.5) : 0xfff4e0) : !back && Math.abs(x - 0.55) < 0.14 ? seam : !back && x > 1.5 && x < 3.3 && Math.abs(Y - 17) < 0.2 ? seam : c));
      tube2((_, __, k) => (k > 0.88 ? tone(c, 1) : c)); if (long) cuffs(1.72, 0.55, tone(c, 1));
      if (!back) out.push(slab('collar', 6.5, 2, [[13.3 + u, 12, 2.2], [15.6 + u, 12, 2.9]], tone(c, 1), { cap: 0.3, keep: (x, y) => Math.abs(X(x)) > 0.3 + (15.4 - (y - u)) * 0.75 && Math.abs(X(x)) < 2.9 - (y - u - 14.4) * 0.6 }));
      if (top.kind === 'apron') {
        const bib = (x: number, Y: number) => (Y < 17.2 ? Math.abs(x) < 2.6 : Math.abs(x) < 3.9);
        if (back) shell('apron', 0.62, () => trim, { keep: (x, Y) => Math.abs(Y - 20.3) < 0.4 || Math.abs(Math.abs(x) - 2.2) < 0.3 && Y < 17 });
        else { shell('apron', 0.72, (x, Y) => (Math.abs(x) < 2.2 && Math.abs(Y - 19.9) < 0.2 ? raw(edge(trim)) : Math.abs(x) < 0.18 && Y > 20 && Y < 22 ? raw(edge(trim)) : trim), { low: f.sit ? 23.5 : 25.2, keep: (x, Y) => (Y > 15.9 ? bib(x, Y) : Math.abs(Math.abs(x) - 2.2) < 0.35) }); }
      }
      break;
    }
    case 'vest': {
      shell('under', 0.25, (x, Y) => ring(x, Y, edge(under), under)); sleeves(0.8, 0.4, (_, __, k) => (k > 0.86 ? tone(under, -1) : under));
      const pocket = (x: number, Y: number): number | null => {
        const q = Math.abs(x);
        if (Y > 18.5 && Y < 21.2 && q > 1.9 && q < 4.1) return Y < 19.2 ? raw(tone(c, 1)) : Y < 19.6 ? raw(edge(c)) : near(q, Y, [[3, 19]], 0.25) ? raw(GOLD) : q < 2.15 || q > 3.9 || Y > 20.95 ? raw(tone(c, -1)) : c;
        if (x > 1.8 && x < 3.8 && Y > 15.9 && Y < 17.6) return Y < 16.3 ? raw(tone(c, 1)) : Y < 16.65 ? raw(edge(c)) : c;
        return null;
      };
      shell('vest', 0.62, (x, Y) => {
        if (back) return Math.abs(Y - 16.2) < 0.2 ? raw(edge(c)) : Math.abs(x) < 2.4 && Y > 17.6 && Y < 20.6 ? (Y < 18.1 || Math.abs(x) > 2.15 ? raw(tone(c, -1)) : tone(c, 1)) : c;
        const q = Math.abs(x), g = pocket(x, Y); if (q < 1.45) return tone(c, 1);
        // A lure pinned on the left, over a webbing strap.
        if (x < 0 && near(x, Y, [[-2.9, 16.9]], 0.42)) return raw(0xe8503a); if (x < 0 && near(x, Y, [[-2.9, 16.1]], 0.35)) return raw(0xf4f0e0); if (x < 0 && near(x, Y, [[-2.7, 17.7]], 0.3)) return raw(0xd8dce8);
        return g ?? (Math.abs(q - 3.1) < 0.45 && Y < 15.6 ? tone(c, -2) : Y > 21.6 ? tone(c, -1) : c);
      }, { keep: (x, Y) => (back || Math.abs(x) > 1.05 + Math.max(0, 15.4 - Y) * 0.6) && Math.abs(x) < 4.1 + Math.max(0, Y - 15) * 2 }); break;
    }
    case 'sailor': {
      const stripe = (_: number, Y: number) => ((Y + 0.35) % 1.5) < 0.62 ? trim : c;
      shell('top', 0.35, stripe); sleeves(1.72, 0.4, (x, Y, k) => (k > 0.9 ? c : stripe(x, Y)));
      const white = 0xf6f2e6, blue = luma(c) > 0.4 && !light ? 0x2c3a6a : light ? 0x2c3a6a : c;
      if (back) out.push(slab('collar', 7.4, 2, [[13.3 + u, 12, 3.4], [17.6 + u, 12, 3.9]], (_, y) => (y - u > 16.7 && y - u < 17.1 ? blue : white), { cap: 0.3 }));
      else { out.push(slab('collar', 6.9, 2, [[13.2 + u, 12, 3.6], [16.9 + u, 12, 3.6]], (x, y) => { const q = Math.abs(X(x)) - (16.7 - (y - u)) * 0.95; return q < 0.95 && q > 0.45 ? blue : white; }, { cap: 0.3, keep: (x, y) => { const q = Math.abs(X(x)), Y = y - u; return q > (16.7 - Y) * 0.95 - 1.4 && q < 3.6 - Math.max(0, Y - 15) * 0.9 && !collar(x, Y + 0.2); } }));
        out.push(tube('kerchief', 8.3, [[11.6, 16 + u, 0.6], [10.9, 17.9 + u, 0.55]], 0xe0503a, { straight: true }), tube('kerchief', 8.3, [[12.4, 16 + u, 0.6], [13.2, 17.7 + u, 0.55]], 0xd0442f, { straight: true }), egg('knot', 12, 15.9 + u, 8.5, 0.85, 0.7, 0xf06a4a)); }
      break;
    }
    case 'slicker': {
      const low = f.sit ? 23 : 24.4, band = (Y: number) => Math.abs(Y - 20.9) < 0.42;
      shell('top', 0.75, (x, Y) => (back ? (band(Y) ? raw(0xf4f2e0) : Math.abs(Y - 16) < 0.2 ? seam : c) : Math.abs(x - 1.1) < 0.16 ? seam : near(x, Y, [[0.2, 16.3], [0.2, 18.4], [0.2, 20]], 0.42) ? raw(0xf2dca8) : Math.abs(x) < 0.95 && [16.3, 18.4, 20].some((q) => Math.abs(Y - q) < 0.16) ? raw(0x8a5a30) : band(Y) ? raw(0xf4f2e0) : Math.abs(Math.abs(x) - 3.3) < 1 && Math.abs(Y - 22.2) < 0.2 ? seam : c), { low, lift: (x, y) => folds(x, y - u, 33, 1.2), shine: 1.25, keep: (x, Y) => !(neck(x * wide + 12, Y) < 0.8 && !back) && !(!back && Y > 22.4 && Math.abs(x - 0.4) < (Y - 22.4) * 0.5) });
      sleeves(1.8, 0.62, () => c, 'sleeve', { shine: 1.25 }); cuffs(1.68, 0.78, tone(c, 1)); hood(c); break;
    }
    case 'wetsuit': {
      shell('top', 0.18, (x, Y) => (!back && Math.abs(x) < 0.22 && Y < 19 ? raw(0xd8dce8) : !back && near(x, Y, [[0, 19.3]], 0.35) ? raw(GOLD) : Y < 15.5 + Math.abs(x) * 0.28 ? trim : Math.abs(Y - 15.9 - Math.abs(x) * 0.28) < 0.22 ? raw(tone(c, 2)) : Math.abs(x) > 3.1 ? trim : !back && near(x, Y, [[-1.9, 17.4]], 0.5) ? raw(0xf4f0e0) : c), { shine: 1.35, keep: () => true });
      sleeves(1.85, 0.16, (_, __, k) => (k < 0.32 ? trim : Math.abs(k - 0.36) < 0.05 ? raw(tone(c, 2)) : k > 0.93 ? trim : c), 'sleeve', { shine: 1.35 });
      out.push(tube('collar', 6.5, [[12, 12.9 + u, 1.95], [12, 14.2 + u, 2.2]], trim, { straight: true, shine: 1.2 })); break;
    }
    case 'jacket': case 'happi': {
      const happi = top.kind === 'happi';
      if (!happi) shell('under', 0.2, (x, Y) => ring(x, Y, edge(under), under)); else shell('under', 0.2, () => under);
      shell('jacket', 0.66, (x, Y) => {
        const q = Math.abs(x); if (happi) return back ? (Math.hypot(x, Y - 17.6) < 1.9 ? (Math.hypot(x, Y - 17.6) < 1.1 ? c : trim) : Y > 21.3 ? trim : c) : q < 1.9 + Math.max(0, 15 - Y) * 0.5 ? trim : Y > 21.5 && Math.floor((x + 20) * 0.9) % 2 ? trim : c;
        return back ? (Math.abs(Y - 15.9) < 0.2 ? raw(edge(c)) : Y > 21.4 ? tone(trim, -1) : c) : q < 1.5 ? raw(tone(trim, q < 1.2 ? 0 : -1)) : Y > 21.4 ? trim : q > 2.2 && q < 4 && Math.abs(Y - 19.4 + q * 0.2) < 0.25 ? seam : x > 2 && x < 3.4 && Math.abs(Y - 16.6) < 0.5 ? trim : c;
      }, { low: happi && !f.sit ? 24 : end, keep: (x, Y) => back || Math.abs(x) > 0.9 + Math.max(0, 15.8 - Y) * 0.7 });
      sleeves(happi ? 1.35 : 1.75, happi ? 0.75 : 0.55, (_, __, k) => (happi && k > 0.82 ? trim : c)); if (!happi) { cuffs(1.72, 0.62, trim); if (!back) for (const k of [-1, 1]) out.push(tube('collar', 7.4, [[12 + k * 2.7, 13.4 + u, 0.7], [12 + k * 1.5, 15.7 + u, 0.55]], trim, { straight: true })); }
      else waist(0xf2ece0, 1); break;
    }
    case 'suit': {
      shell('under', 0.15, (x, Y) => (Math.abs(x) < 0.55 + (Y - 15) * 0.05 && Y > 14.3 ? trim : 0xf8f4ec));
      shell('top', 0.5, (x, Y) => (back ? (Math.abs(x) < 0.15 && Y > 19 ? seam : c) : near(x, Y, [[0.1, 19.9], [0.1, 21.2]], 0.3) ? raw(0x1c1822) : x > 1.9 && x < 3.2 && Math.abs(Y - 16.7) < 0.35 ? raw(0xf4eee2) : Math.abs(Math.abs(x) - 3) < 0.9 && Math.abs(Y - 20.3) < 0.2 ? seam : c), { low: f.sit ? end : 23.4, keep: (x, Y) => back || Math.abs(x) > (19.3 - Y) * 0.42 });
      if (!back) out.push(slab('lapel', 5.4, 2.4, [[13.9 + u, 12, 3.2], [19.3 + u, 12, 2.6]], tone(c, 1), { cap: 0.2, keep: (x, y) => { const q = Math.abs(X(x)) - (19.3 - (y - u)) * 0.42; return q > 0 && q < 1.05 - Math.max(0, y - u - 17) * 0.35; } }));
      sleeves(1.78, 0.45, () => c); cuffs(1.8, 0.2, 0xf8f4ec); break;
    }
    case 'coat': {
      const low = f.sit ? end : 23.8;
      shell('top', 0.65, (x, Y) => { const q = Math.abs(x); return back ? (Math.abs(Y - 20) < 0.5 ? tone(c, -1) : Math.abs(x) < 0.15 && Y > 20.5 ? seam : c) : near(q, Y, [[1.9, 16.9], [1.9, 18.7], [1.9, 20.5]], 0.45) ? raw(trim) : near(q, Y, [[2.15, 17.2], [2.15, 19], [2.15, 20.8]], 0.5) ? raw(edge(c)) : Math.abs(x - 0.1) < 0.14 ? seam : c; }, { low });
      sleeves(1.8, 0.55, (_, __, k) => (k > 0.8 && k < 0.87 ? raw(trim) : c));
      f.arms.forEach((a, i) => out.push(egg(`epaulette${i}`, a[0][0], a[0][1] - 1.2, 9, 1.7, 0.55, trim)));
      if (!back) for (const k of [-1, 1]) out.push(tube('collar', 7.5, [[12 + k * 2.9, 13.5 + u, 0.75], [12 + k * 0.9, 16 + u, 0.6]], tone(c, 1), { straight: true })); break;
    }
    case 'hoodie': shell('top', 0.55, (x, Y) => (back ? c : Math.abs(Math.abs(x) - 0.75) < 0.2 && Y > 14.6 && Y < 17.6 ? raw(trim) : Y > 18.8 && Y < 21.3 && Math.abs(x) < 3 - (Y < 19.9 ? (19.9 - Y) * 0.9 : 0) ? (Y < 19.1 ? raw(edge(c)) : tone(c, Math.abs(x) > 2.6 ? -1 : 0)) : Y > 21.6 ? tone(c, -1) : c)); sleeves(1.78, 0.55, () => c); cuffs(1.72, 0.5, tone(c, -1)); hood(c); break;
    case 'knit': shell('top', 0.45, (x, Y) => (Y > 21.4 ? tone(c, Math.floor((x + 20) * 2) % 2 ? -1 : 0) : Math.abs(Y - 16.6) < 0.35 || Math.abs(Y - 18) < 0.35 ? (Math.floor((x + 20) * 2) % 2 ? trim : c) : c), { keep: () => true, lift: (x, y) => folds(x, y, 35) * 0.7 + (Math.floor(x * 2) % 2 ? 0.35 : -0.25) }); sleeves(1.8, 0.48, (_, __, k) => (k > 0.9 ? tone(c, -1) : c)); out.push(tube('collar', 7, [[12, 13 + u, 2.05], [12, 14.5 + u, 2.3]], (x) => tone(c, Math.floor(x * 2) % 2 ? 0 : 1), { straight: true })); break;
    case 'chef': shell('top', 0.5, (x, Y) => (back ? c : near(Math.abs(x), Y, [[1.5, 16.8], [1.5, 18.5], [1.5, 20.2]], 0.33) ? raw(0x3a3440) : Math.abs(x - 0.2) < 0.14 && Y > 15.5 ? raw(tone(c, -1)) : c)); sleeves(1.7, 0.5, () => c); cuffs(1.55, 0.62, c); if (!back) out.push(egg('kerchief', 12, 14.4 + u, 7, 2.6, 0.9, trim), tube('kerchief', 7.8, [[12, 14.8 + u, 0.7], [11.5, 16.4 + u, 0.3]], trim, { straight: true })); break;
    case 'hanbok': {
      const sash = (x: number, Y: number) => Math.abs(x - (Y - 16.6) * -0.75) < 0.55;
      shell('top', 0.6, (x, Y) => (back ? c : sash(x, Y) && Y < 17.4 && Y > 14 ? raw(0xfdf8ee) : Math.abs(Math.abs(x) - 1.7 + (Y - 14) * 0.55) < 0.5 && Y < 17 ? trim : Y > 21.2 ? tone(c, -1) : c), { keep: (x, Y) => !collar(x * wide + 12, Y + 0.3) });
      sleeves(1.6, 0.85, (_, __, k) => (k > 0.84 ? trim : c)); if (!back) out.push(tube('ribbon', 7.7, [[11.4, 17.3 + u, 0.55], [10.9, 21.6 + u, 0.5]], trim, { straight: true }), tube('ribbon', 7.6, [[12, 17.3 + u, 0.5], [12.6, 20 + u, 0.45]], tone(trim, -1), { straight: true }), egg('knot', 11.8, 17.1 + u, 8, 1, 0.65, tone(trim, 1))); break;
    }
  }
  if (bottom.kind === 'overalls' || bottom.kind === 'waders') {
    const over = top.kind === 'slicker', strap = (x: number) => Math.abs(Math.abs(x) - 2.5) < 0.52;
    if (!over) shell('bib', 0.75, (x, Y) => { const q = Math.abs(x); return !back && near(q, Y, [[2.5, 18]], 0.45) ? raw(GOLD) : !back && q < 1.5 && Y > 18.7 && Y < 20.8 ? (Y < 19 || q > 1.3 || Y > 20.6 ? raw(tone(b, Y < 19 ? 1 : -1)) : b) : Math.abs(Y - 17.65) < 0.2 || (Math.abs(q - 2.95) < 0.15 && Y > 17.6 && Y < 21) ? raw(tone(b, 1)) : b; }, { keep: (x, Y) => (Y > (back ? 19.6 : 17.5) ? Math.abs(x) < 3.1 + Math.max(0, Y - 20.6) * 4 : strap(x)) });
  }
  if (p.necklace !== undefined && !back) out.push(tube('necklace', 7.6, [[10.2, 14 + u, 0.3], [11, 15.4 + u, 0.34], [12, 15.9 + u, 0.42], [13, 15.4 + u, 0.34], [13.8, 14 + u, 0.3]], p.necklace, { shine: 1.4 }));
  if (p.scarf !== undefined) {
    const k = p.scarf; out.push(slab('scarf', 7.2, 2.4, [[12.6 + u, 12, 3.3], [13.6 + u, 12, 4], [15.2 + u, 12, 3.4]], k, { lift: (x, y) => folds(x * 1.4, (y - u) * 2, 51, 1.3) }));
    if (!back) out.push(tube('scarf-end', 8, [[13.8, 14.8 + u, 1], [14.3, 17.4 + u, 1.15], [14, 19.6 + u, 1.05]], (_, y) => (y - u > 18.9 ? tone(k, 1) : Math.abs(y - u - 18) < 0.3 ? tone(k, -1) : k)));
  }
  if (p.beard && !back) {
    const k = p.beard.color, hair = (x: number, y: number) => (noise(x * 1.8, (y - u) * 0.6, 61) > 0.62 ? 0.6 : noise(x * 1.9, (y - u) * 0.6, 62) < 0.34 ? -0.9 : 0), mouth = (x: number, Y: number) => Math.abs(x - pose.look * 0.75) < 1.1 && Math.abs(Y - 11.35) < 0.3;
    const line = { full: [[9.3, 12, 5.1], [11, 12, 4.9], [13, 12, 4], [14.8, 12, 2.2], [15.8, 12, 0.8]], short: [[9.4, 12, 5.15], [11, 12, 4.75], [12.6, 12, 3.3], [13.4, 12, 1.9]], goatee: [[11.2, 12, 1.9], [12.6, 12, 1.9], [14.6, 12, 0.8]], moustache: [[10, 12, 2.6], [11.2, 12, 2.9]] }[p.beard.kind].map(([y, x, h]) => [y + u, x + (p.beard!.kind === 'full' || p.beard!.kind === 'short' ? 0 : pose.look * 0.75), h]);
    out.push(slab('beard', p.beard.kind === 'full' ? 10 : 9.4, 4.3, line, k, { lift: hair, cap: 0.6, keep: (x, y) => { const q = x - 12, Y = y - u; return !mouth(q, Y) && (p.beard!.kind === 'goatee' || p.beard!.kind === 'moustache' ? p.beard!.kind === 'goatee' || Math.abs(q) > 0.3 : Y > 10.3 || Math.abs(q) > 4 - (Y - 9.3) * 0.5); } }));
  }
  if (p.earrings !== undefined && !back) for (const k of [-1, 1]) out.push(egg(`earring${k}`, 12 + k * 5.35, 10.5 + u, 13.5, 0.55, 0.7, p.earrings, { shine: 1.4 }));
  return out;
}
