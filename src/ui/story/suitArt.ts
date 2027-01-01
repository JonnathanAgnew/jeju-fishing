// Someone in a suit, with the sunset behind them. Their face stays in shadow and their hair is only a shape, because the
// player hasn't chosen theirs yet. Points are half stage units, on a frame of 96 by 80 with the sand on row 79.
import { hash, mix, noise, type Raster, tone } from '../fish/raster';
import { egg, hit, raw, renderSolids, slab, type Solid, type SolidOptions, tube } from '../people/solids';

export const SUIT_FRAME = { x: 0, y: 0, w: 96, h: 80 };
const CLOTH = 0x3d3a66, FAR = 0x2c294c, TROUSER = 0x312e56, SHOE = 0x1e1a34, SKIN = 0x6a4560, HAIR = 0x2a2036, SHIRT = 0xd8b8b4, TIE = 0xa03c54, LEATHER = 0x7c4a3a, BRASS = 0xe8b85c, PAPER = 0xfff0d8, INK = 0x181226;
/** The sun is low, behind and to the right. */
const LOW_SUN = [0.72, -0.5, 0.42];
type Pts = [number, number][];

const creases = (x: number, y: number) => { const n = noise(x * 0.26 + y * 0.1, y * 0.13, 5); return n > 0.68 ? 0.7 : n < 0.34 ? -0.8 : 0; };
const limb = (group: string, z: number, pts: Pts, from: number, to: number, c: number, o: SolidOptions = {}): Solid => tube(group, z, pts.map(([x, y], i) => [x, y, (from + ((to - from) * i) / (pts.length - 1)) / 2]), c, { lift: creases, ...o });
const sleeve = (group: string, z: number, pts: Pts, c: number): Solid[] => {
  const [x, y] = pts[2], [px, py] = pts[1], m = Math.hypot(x - px, y - py) || 1, ux = (x - px) / m, uy = (y - py) / m;
  return [limb(group, z, pts, 7.4, 5.6, c), tube(`${group}-cuff`, z + 0.2, [[x + ux * 1.6, y + uy * 1.6, 2.5], [x + ux * 2.6, y + uy * 2.6, 2.4]], SHIRT, { straight: true, cut: true }), egg(`${group}-hand`, x + ux * 4.8, y + uy * 4.8, z + 0.1, 2.6, 2.6, SKIN)];
};
const shoe = (group: string, x: number, y: number, z: number, way: number): Solid[] => [egg(group, x + way * 2, y + 1.8, z, 5.4, 2.5, (_, py) => (py > y + 3.1 ? raw(INK) : SHOE), { square: 2.4, shine: 1.7 }), egg(group, x - way, y, z - 0.2, 2.9, 2.6, SHOE, { shine: 1.7 })];
const leg = (group: string, z: number, hip: [number, number], knee: [number, number], foot: [number, number], c: number): Solid[] => [
  limb(group, z, [hip, knee, [foot[0], foot[1] - 2]], 8.6, 6.4, c, { lift: (x, y) => creases(x, y) + (Math.abs(hit.nx) < 0.16 ? 0.9 : 0) }), ...shoe(`${group}-shoe`, foot[0], foot[1], z + 0.4, 1),
];

/** A head turned three quarters to the right, or from behind: an ear, a jaw and neat short hair, all in shadow. */
function head(x: number, y: number, back: boolean, tilt = 0): Solid[] {
  const strands = (px: number, py: number) => (noise((px - x) * 0.55, (py - y) * 0.16, 9) > 0.62 ? 1 : noise((px - x) * 0.6, (py - y) * 0.16, 10) < 0.3 ? -0.8 : 0);
  const skull = egg('head', x, y, 20, 7.4, 8.4, SKIN, { depth: 6.5, turn: tilt });
  if (back) return [skull, egg('hair', x, y - 1.4, 21, 8, 8.2, HAIR, { depth: 7, lift: strands }), egg('ear0', x - 7.5, y + 1, 20.4, 1.4, 2.1, SKIN), egg('ear1', x + 7.5, y + 1, 20.4, 1.4, 2.1, SKIN), slab('neck', 15, 3, [[y + 5, x, 3.4], [y + 12, x, 3.8]], SKIN)];
  return [
    skull, egg('head', x + 1.4, y + 4, 20, 5.6, 4.4, SKIN, { depth: 5.4 }), egg('head', x + 7.2, y + 1.6, 21, 1.5, 1.7, SKIN), // jaw and nose
    egg('hair', x - 1, y - 2.2, 21.4, 7.9, 7.4, HAIR, { depth: 7, lift: strands, turn: tilt, keep: (px, py) => py < y - 1.8 - (px - x) * 0.28 || px < x - 1.6 }),
    egg('ear', x - 0.6, y + 1.6, 28.4, 1.5, 2.2, mix(SKIN, 0xe08a70, 0.25)),
    slab('neck', 15, 3, [[y + 5, x - 0.6, 3.2], [y + 12, x - 0.4, 3.7]], SKIN),
  ];
}

function bag(x: number, y: number): Solid[] {
  return [
    tube('handle', 31, [[x + 7, y + 1, 1], [x + 7.4, y - 3, 1], [x + 14.6, y - 3, 1], [x + 15, y + 1, 1]], tone(LEATHER, -1)),
    slab('bag', 32, 2, [[y, x + 11, 11], [y + 15, x + 11, 11.4]], (px, py) => {
      const u = px - x, v = py - y;
      if (v > 4 && v < 7.4 && (Math.abs(u - 5.5) < 1.3 || Math.abs(u - 16.5) < 1.3)) return raw(v < 5 ? 0xffe4a0 : BRASS);
      return Math.abs(v - 5) < 0.45 ? raw(tone(LEATHER, -2)) : v < 5 ? tone(LEATHER, 1) : (Math.abs(v - 13.4) < 0.3 || Math.abs(u - 1.6) < 0.3 || Math.abs(u - 20.4) < 0.3) && hash(Math.floor(u * 1.5), Math.floor(v * 1.5)) > 0.4 ? raw(tone(LEATHER, 2)) : LEATHER;
    }, { square: 9, cap: 1.4, shine: 1.3 }),
  ];
}
const paper = (x: number, y: number): Solid => slab('paper', 36, 0.6, [[y, x + 4.5, 4.8], [y + 11.5, x + 4.5, 4.8]], (px, py) => {
  const u = px - x, v = py - y;
  return raw(u > 0.8 && u < 2.8 && v > 1 && v < 2.6 ? 0x6a8ac0 : v > 3.4 && v < 10 && Math.floor(v * 1.1) % 2 === 0 && u > 0.8 && u < 8 - hash(Math.floor(v), 3) * 2.4 ? 0xc8a4a8 : u > 8.6 ? 0xe4c8b8 : PAPER);
}, { square: 12, cap: 0.2 });

/** The jacket's front, turned to the right: lapels over a shirt and tie, one button, a pocket and its square. */
function jacket(x: number, y: number): Solid[] {
  return [
    slab('jacket', 12, 6, [[y, x, 5.6], [y + 2, x, 8.2], [y + 5, x, 9.4], [y + 17, x, 8.3], [y + 30, x, 9.8]], (px, py) => {
      const u = px - x - 3.4, v = py - y, open = Math.max(0, 3.4 - v * 0.24), edge = Math.abs(u) - open;
      if (v < 14 && edge < 0) return Math.abs(u) < 0.95 + v * 0.03 ? (v < 2.4 ? raw(tone(TIE, 1)) : Math.floor(v * 0.8 + u * 0.5) % 3 === 0 ? tone(TIE, 1) : TIE) : SHIRT;
      if (v < 15 && edge < 1.9) return Math.abs(v - 5.4 - Math.abs(u) * 0.3) < 0.35 && edge > 0.7 ? raw(tone(CLOTH, -2)) : tone(CLOTH, edge > 1.5 ? -1 : 1);
      if (Math.abs(u - 0.4) < 0.3 && v > 14) return raw(tone(CLOTH, -2));
      if (Math.hypot(u + 0.7, v - 16.4) < 0.75) return raw(INK);
      if (u < -2 && u > -7 && Math.abs(v - 21) < 0.8) return v < 20.6 ? raw(tone(CLOTH, 1)) : raw(tone(CLOTH, -2));
      return CLOTH;
    }, { lift: creases }),
    egg('pocket', x - 2.4, y + 8.6, 18.6, 1.4, 0.9, raw(0xf4dcc8)),
    slab('collar', 18.4, 2, [[y - 1.8, x + 1.4, 3.6], [y + 1.4, x + 2, 4.4]], SHIRT, { cap: 0.4, keep: (px, py) => Math.abs(px - x - 2.8) > (py - y + 1.6) * 0.3 }),
  ];
}

const over = (solids: Solid[], density: number): Raster => renderSolids(solids, { ...SUIT_FRAME, density, light: LOW_SUN });
/** `under` and `over` are the picture below and above a stick they carry, which runs from `grip` to `tip` in stage units. */
export interface SuitPicture { under: Raster; over: Raster | null; grip?: [number, number]; tip?: [number, number] }

export function paintSuit(frame: string, density: number): SuitPicture {
  const f = frame.split(' '), pose = f[0], has = (w: string) => f.includes(w), step = Number(pose.at(-1)) || 0, out: Solid[] = [];
  if (pose.startsWith('away')) {
    // From behind, walking off: one shoe leaves the sand at a time, and the coat tails swing.
    const x = 48, up = step === 0 ? [4, 0] : step === 2 ? [0, 4] : [1, 1], sway = step === 0 ? 1 : step === 2 ? -1 : 0;
    for (const s of [0, 1]) { const lx = x - 5 + s * 10; out.push(limb(`leg${s}`, 4, [[lx, 48], [lx, 62 - up[s] * 0.4], [lx, 74 - up[s]]], 9, 7, s ? TROUSER : FAR), egg(`shoe${s}`, lx, 76.6 - up[s], 5, 4.6, 2.4, (_, py) => (py > 77.6 - up[s] ? raw(INK) : SHOE), { square: 2.5, shine: 1.6 })); }
    out.push(...sleeve('arm0', 8, [[x - 9, 29], [x - 14, 38], [x - 13 + sway * 2, 46]], FAR));
    out.push(slab('jacket', 12, 7, [[23.4, x, 6], [26, x, 11], [30, x, 12.3], [42, x, 11], [47, x, 11.2], [54, x + sway * 0.5, 13]], (px, py) => {
      const u = px - x, v = py - 24;
      return Math.abs(u) < 0.35 && v > 4 ? raw(tone(CLOTH, v > 20 ? -3 : -1)) : Math.abs(v - 21) < 0.35 && Math.abs(u) > 3 ? raw(tone(CLOTH, -1)) : CLOTH;
    }, { lift: creases }), slab('collar', 20.4, 2, [[21.6, x, 4.4], [23.2, x, 4.8]], SHIRT, { cap: 0.3 }), slab('collar-back', 20, 2.4, [[22.8, x, 5.4], [25.4, x, 6.4]], tone(CLOTH, 1), { cap: 0.4 }));
    out.push(limb('arm1', 22, [[x + 9.4, 28.6], [x + 15.4, 35], [x + 13, 41]], 7.4, 5.8, CLOTH), ...head(x, 13.6, true));
    return { under: over(out, density), over: over([egg('hand', x + 13.4, 43, 30, 2.9, 2.8, SKIN)], density), ...(has('stick') ? { grip: [29, 23], tip: [46, 2] } as const : {}) } as SuitPicture;
  }
  if (pose === 'stoop') {
    out.push(...leg('leg1', 2, [41, 52], [47, 61], [40, 75], FAR), ...leg('leg0', 5, [37, 52], [37, 64], [28, 75], TROUSER));
    out.push(tube('jacket', 12, [[36, 52, 9], [41, 43, 10], [50, 39, 9.6], [57, 40, 8]], (px, py) => (Math.abs(py - 47 - (px - 40) * 0.1) < 0.3 && px < 47 ? raw(tone(CLOTH, -1)) : CLOTH), { lift: creases }));
    out.push(tube('collar', 20, [[60, 35.5, 3], [62, 41, 3.4]], SHIRT, { straight: true }), ...head(69, 41.5, false, 0.35).filter((s) => s.group !== 'neck'));
    const hand: [number, number] = has('stick') ? [66, 62] : [64, 61];
    out.push(limb('arm', 26, [[57, 43], [62, 52], hand], 7.6, 5.8, tone(CLOTH, 1)));
    if (has('case')) out.push(...bag(53, 64));
    return { under: over(out, density), over: over([egg('hand', hand[0] + 0.6, hand[1] + 4.2, 34, 2.9, 2.7, SKIN)], density), ...(has('stick') ? { grip: [29, 36], tip: [47, 28] } : {}) } as SuitPicture;
  }
  const walking = pose.startsWith('walk'), x = 46, bob = walking && step % 2 === 0 ? 1 : 0, stride = walking ? [11, 4, 9, 3][step] : 4, lift = walking ? [2, 0, 3, 1][step] : 0, hip = 51 + bob, y = 24 + bob;
  out.push(...leg('leg1', 2, [x + 0.6, hip], [x - stride * 0.3, 64 - lift * 0.4], [x - stride, 75.4 - lift], FAR), ...leg('leg0', 5, [x - 0.4, hip], [x + stride * 0.66, 64], [x + stride, 75.4], TROUSER));
  if (has('case')) out.push(limb('arm0', 8, [[x - 3, y + 4], [x - 10, y + 16], [x - 9, y + 27]], 7.4, 5.6, FAR), ...bag(x - 20, y + 32), egg('fist', x - 9, y + 29.4, 34, 2.7, 2.3, SKIN));
  else out.push(...sleeve('arm0', 8, [[x - 2, y + 4], [x - (walking ? 8 : 5), y + 15], [x - 6, y + 24]], FAR));
  out.push(...jacket(x, y), ...head(x + 1, y - 10, false));
  if (pose === 'reach') out.push(...sleeve('arm1', 26, [[x + 1, y + 6], [x + 14, y + 3], [x + 27, y - 3]], tone(CLOTH, 1)), egg('arm1-hand', x + 32.6, y - 7, 26.4, 1, 2.2, SKIN, { turn: 0.4 }), ...(has('paper') ? [paper(x + 31, y - 14)] : []));
  else if (has('paper')) out.push(...sleeve('arm1', 26, [[x + 1, y + 6], [x + 5, y + 16], [x + 13, y + 13.6]], tone(CLOTH, 1)), paper(x + 17, y + 3), egg('thumb', x + 18, y + 11.4, 38, 1.4, 1, SKIN));
  else out.push(...sleeve('arm1', 26, [[x + 1, y + 6], [x + 6, y + 16], [x + (walking ? [12, 7, 9, 6][step] : 5), y + 23]], tone(CLOTH, 1)));
  return { under: over(out, density), over: null };
}
