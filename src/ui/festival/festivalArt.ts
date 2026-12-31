// Pixel art of the festivals: lanterns, flags, stalls, the drum, the bonfire, boards, season plants and the crowd.
// Everything is painted once into a small buffer. ui/festival/decor.ts places and moves it.
import type { Season } from '../../config/festivalData';
import { SEASON_LOOKS } from '../../config/festivalData';
import { bayer, lerpRGB, rgb } from '../art';
import { hash, Px } from '../hallabong/px';

const INK = 0x17122a;
const WOOD = { lit: 0xc08a54, mid: 0x7e5236, low: 0x4a2e26 };
export const mix = (a: number, b: number, t: number): number => { const c = lerpRGB(rgb(a), rgb(b), Math.max(0, Math.min(1, t))); return (c[0] << 16) | (c[1] << 8) | c[2]; };
/** An ellipse of whole-px radii without a lone pixel at each pole. */
const oval = (p: Px, cx: number, cy: number, rx: number, ry: number, c: number, a = 1) => p.ellipse(cx, cy, rx + 0.35, ry + 0.35, c, a);
const blit = (to: Px, from: Px, x: number, y: number, air?: { color: number; k: number }) => {
  for (let j = 0; j < from.h; j++) for (let i = 0; i < from.w; i++) {
    const o = (j * from.w + i) * 4, d = from.data;
    if (!d[o + 3]) continue;
    const c = (d[o] << 16) | (d[o + 1] << 8) | d[o + 2];
    to.set(x + i, y + j, air ? mix(c, air.color, air.k) : c, d[o + 3] / 255);
  }
};

// ---------- lights ----------

/** A dithered pool of light, `r` px across its radius. */
export function paintGlow(color: number, r: number): Px {
  const p = new Px(r * 2, r * 2);
  for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) {
    const t = 1 - Math.hypot(x + 0.5 - r, y + 0.5 - r) / r;
    if (t > 0 && bayer(x, y) < t * 1.15) p.set(x, y, color, 0.14 + t * 0.4);
  }
  return p;
}

export const LANTERN = { w: 11, h: 15 };
/** A ribbed paper lantern with a tassel, lit from inside. The top middle hangs on the wire. */
export function paintLantern(color: number): Px {
  const p = new Px(LANTERN.w, LANTERN.h), core = mix(color, 0xfffbe6, 0.78), rim = mix(color, 0x3a1020, 0.38);
  for (let y = 0; y < 9; y++) {
    const half = y === 0 || y === 8 ? 3 : 4;
    for (let x = -half; x <= half; x++) {
      const d = Math.hypot(x / 4.6, (y - 4.4) / 5.2) + (bayer(x + 8, y) - 0.5) * 0.2;
      p.set(5 + x, 2 + y, Math.abs(x) === half ? rim : d < 0.42 ? core : y % 3 === 2 ? mix(color, rim, 0.45) : d < 0.75 ? mix(color, 0xffffff, 0.34) : color);
    }
  }
  p.rect(3, 1, 5, 1, 0x2a1a22); p.rect(5, 0, 1, 1, 0x2a1a22); p.rect(3, 11, 5, 1, 0x2a1a22);
  p.rect(5, 12, 1, 3, mix(color, 0xffffff, 0.3)); p.set(5, 14, rim);
  return p;
}

export const FLAG = { w: 9, h: 11 };
/** A pennant, straight or lifted by the wind, with a stripe or a sun on it. */
export function paintFlag(color: number, accent: number, wind: boolean, i: number): Px {
  const p = new Px(FLAG.w, FLAG.h), low = mix(color, 0x241a48, 0.35);
  for (let y = 0; y < 10; y++) {
    const half = Math.round(4 * (1 - y / 10)), push = wind ? Math.round((y / 10) ** 2 * 3) : 0;
    for (let x = -half; x <= half; x++) p.set(4 + x + push - (wind ? 1 : 0), 1 + y, x === half ? low : i % 2 && (y === 2 || y === 3) ? accent : i % 2 === 0 && Math.abs(x) < 2 && y > 1 && y < 5 ? accent : color);
  }
  p.rect(0, 0, 9, 1, 0x2a1a22);
  return p;
}

// ---------- season plants ----------

export const PLANT = { w: 19, h: 22 };
/** What the season puts in the basalt planters: canola, hydrangeas, silver grass or a camellia bush. */
export function paintPlant(season: Season): Px {
  const p = new Px(PLANT.w, PLANT.h), { petal, leaf } = SEASON_LOOKS[season], dark = mix(leaf, 0x0e1428, 0.5), lit = mix(petal, 0xffffff, 0.45), low = mix(petal, 0x3a1440, 0.35);
  if (season === 'canola') {
    for (let y = 9; y < 17; y++) for (let x = 3; x < 16; x++) if (hash(x, y) > 0.3) p.set(x, y, (x + y) % 3 ? leaf : dark);
    // Round heads of tiny four-petal flowers, the back ones higher.
    for (const [x, y] of [[4, 3], [9, 1], [14, 4], [7, 5], [12, 7], [2, 8], [16, 9], [8, 10]]) {
      for (let j = y + 3; j < 14; j++) p.set(x, j, dark);
      for (let j = 0; j < 4; j++) for (let i = -2; i <= 2; i++) if (Math.abs(i) + Math.abs(j - 1.5) < 3) p.set(x + i, y + j, j === 3 || i === 2 ? low : (i + j) % 2 ? petal : j < 2 ? lit : petal);
    }
  } else if (season === 'silvergrass') {
    // Thin blades that part like a fountain, a feathery plume bowing at the end of each long one.
    const blade = mix(leaf, 0x2a4a3a, 0.45);
    for (const [end, top, plume] of [[-8, 7, 1], [-5, 2, 1], [-1, 0, 1], [3, 1, 1], [7, 4, 1], [9, 9, 0], [-9, 12, 0], [1, 6, 0]]) {
      for (let y = 16; y >= top; y--) {
        const t = (16 - y) / (16 - top), x = 9 + end * t * t, side = Math.sign(end);
        if (!plume || t < 0.5) { p.set(x, y, t < 0.3 ? dark : blade); continue; }
        p.set(x, y, t > 0.82 ? lit : petal); p.set(x + side, y + 1, y % 2 ? lit : petal); p.set(x + side * 2, y + 2, low, y % 2 ? 0.9 : 0.4);
      }
    }
  } else {
    const heads = season === 'summer' ? [[5, 5, 2], [12, 4, 2], [9, 10, 2], [16, 9, 2], [3, 12, 2], [14, 14, 1.5]] : [[5, 6, 1], [11, 4, 1], [15, 9, 1], [8, 10, 1], [3, 12, 1], [13, 13, 1]];
    for (let y = 2; y < 17; y++) for (let x = 0; x < 19; x++) {
      const d = Math.hypot((x - 9) / 9.4, (y - 10) / 8.2) + (hash(x >> 1, y >> 1) - 0.5) * 0.24;
      if (d < 1) p.set(x, y, hash(x, y) > 0.66 && d < 0.8 ? mix(leaf, 0xffffff, 0.22) : bayer(x, y) < d - 0.25 ? dark : leaf);
    }
    for (const [x, y, r] of heads) {
      if (r === 1) { p.rect(x - 1, y, 4, 3, low); p.rect(x, y - 1, 2, 4, petal); p.rect(x - 1, y, 3, 2, petal); p.set(x, y - 1, lit); p.rect(x, y + 1, 2, 1, 0xffd84a); continue; }
      for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) {
        const d = i * i + j * j;
        if (d <= r * r + 1) p.set(x + i, y + j, i + j < -1 ? lit : i + j > 1 ? low : (i + j) & 1 ? mix(petal, 0xffffff, 0.2) : petal); else if (d <= r * r + 5 && i + j > 0) p.set(x + i, y + j, dark);
      }
    }
  }
  // The planter: a squat pot cut from Jeju's porous basalt.
  p.rect(4, 16, 11, 6, 0x37313f); p.rect(3, 16, 13, 1, 0x6e6676); p.rect(14, 17, 1, 5, 0x211c2a);
  for (let k = 0; k < 6; k++) p.set(5 + Math.floor(hash(k, 9) * 9), 18 + Math.floor(hash(9, k) * 4), 0x17131f);
  return p;
}

// ---------- stalls ----------

export const STALL = { w: 46, h: 38 };
const awning = (p: Px, y: number, a: number, b: number) => {
  for (let x = 0; x < STALL.w; x++) {
    const stripe = Math.floor(x / 6) % 2 ? a : b, s = x % 6, drop = 8 + (s === 0 || s === 5 ? 0 : 1);
    for (let j = 0; j < drop; j++) {
      const inset = Math.max(0, 3 - j);
      if (x < inset || x >= STALL.w - inset) continue;
      p.set(x, y + j, j === 0 ? mix(stripe, 0xffffff, 0.35) : j > 5 ? mix(stripe, 0x2a1438, 0.32) : stripe);
    }
  }
  p.rect(1, y + 6, STALL.w - 2, 1, mix(a, 0x2a1438, 0.55));
};
/** The warm inside of a stall, from under its awning to the counter. */
const inside = (p: Px, y0: number, y1: number, top: number, low: number) => { for (let y = y0; y < y1; y++) for (let x = 3; x < STALL.w - 3; x++) p.set(x, y, mix(top, low, (y - y0) / (y1 - y0) + (bayer(x, y) - 0.5) * 0.35 + Math.abs(x - 22.5) / 60)); };
const legs = (p: Px, y: number) => { for (const x of [2, STALL.w - 4]) { p.rect(x, y, 2, STALL.h - y, WOOD.mid); p.rect(x, y, 1, STALL.h - y, WOOD.lit); } };

/** A night market stall: skewers and hotteok on the griddle, or tangerines and fish cakes. */
export function paintMarketStall(season: Season, kind: number): Px {
  const p = new Px(STALL.w, STALL.h), [a, b, c] = SEASON_LOOKS[season].colors, seller = kind ? 0x3a8a84 : 0xc84a4a;
  inside(p, 8, 24, 0xffe2a0, 0xc8683a);
  legs(p, 8);
  // The seller, headband on.
  p.rect(19, 15, 8, 9, seller); p.rect(19, 15, 1, 9, mix(seller, 0, 0.35)); p.rect(20, 10, 6, 6, 0xe8b088); p.rect(19, 9, 8, 3, 0x2c2030); p.rect(19, 11, 8, 1, 0xfff4e0); p.set(21, 13, INK); p.set(24, 13, INK);
  // Hanging menu slips.
  for (let k = 0; k < 3; k++) { const x = 6 + k * 4; p.rect(x, 10, 3, 6, 0xfff4dc); p.rect(x + 1, 11, 1, 4, k === 1 ? 0xc84a4a : 0x4a3040); }
  p.rect(0, 24, STALL.w, 3, WOOD.lit); p.rect(0, 24, STALL.w, 1, 0xf0c890); p.rect(0, 26, STALL.w, 1, WOOD.low);
  if (kind) {
    for (let k = 0; k < 9; k++) { const x = 4 + (k % 5) * 3 + (k > 4 ? 1 : 0), y = k > 4 ? 19 : 21; p.rect(x, y, 3, 3, 0xff9a2e); p.set(x, y, 0xffd07a); p.set(x + 2, y + 2, 0xc86418); }
    p.rect(30, 20, 11, 4, 0x8a98a6); p.rect(30, 20, 11, 1, 0xe0ecf0); for (let k = 0; k < 4; k++) { p.rect(31 + k * 3, 16, 1, 5, 0xd8b078); p.rect(30 + k * 3, 17, 2, 2, 0xf0d8a0); }
  } else {
    p.rect(5, 21, 13, 3, 0x2a2430); for (let k = 0; k < 4; k++) { p.rect(6 + k * 3, 19, 2, 3, [0xc85a3a, 0xf0b060][k % 2]); p.rect(6 + k * 3, 17, 1, 2, 0xe8d0a0); }
    p.rect(29, 21, 13, 3, 0x2a2430); for (let k = 0; k < 3; k++) { p.rect(30 + k * 4, 20, 3, 2, 0xe8a850); p.set(30 + k * 4, 20, 0xffe0a0); }
  }
  // A cloth front in the season's color with a round badge.
  for (let y = 27; y < 36; y++) for (let x = 3; x < STALL.w - 3; x++) p.set(x, y, mix(a, 0x2a1438, 0.3 + (y - 27) * 0.035 + (x % 7 === 0 ? 0.18 : 0) + (bayer(x, y) - 0.5) * 0.1));
  oval(p, 22, 31, 4, 3, c); p.rect(20, 31, 4, 1, mix(a, 0x401428, 0.4)); p.set(24, 30, mix(a, 0x401428, 0.4)); p.set(24, 32, mix(a, 0x401428, 0.4));
  awning(p, 0, a, b);
  return p;
}

/** A surf festival hut: grass roof, shave ice and coconuts, a wave along the counter. */
export function paintSurfStall(season: Season, kind: number): Px {
  const p = new Px(STALL.w, STALL.h), [a, , c] = SEASON_LOOKS[season].colors;
  inside(p, 9, 24, 0xffd890, 0xb05a44);
  legs(p, 9);
  p.rect(19, 15, 8, 9, 0x2a7a8a); p.rect(19, 15, 1, 9, 0x1a4a5a); p.rect(18, 9, 10, 7, 0x3a2430); p.rect(20, 10, 6, 6, 0xc88860); p.rect(19, 9, 8, 2, 0xf4e2b0); p.rect(17, 11, 12, 1, 0xd8b878); p.set(21, 13, INK); p.set(24, 13, INK);
  p.rect(0, 24, STALL.w, 3, 0xd8b078); p.rect(0, 24, STALL.w, 1, 0xffe8b8); p.rect(0, 26, STALL.w, 1, WOOD.mid);
  // Shave ice in three colors, and coconuts with straws.
  const ice = (x: number) => [0xff6a8a, 0x5ad0f0, 0xffd84a].forEach((f, k) => { const X = x + k * 5; p.rect(X, 21, 4, 3, 0xf4f8ff); p.rect(X, 18, 4, 3, f); p.rect(X + 1, 17, 2, 1, mix(f, 0xffffff, 0.5)); p.set(X, 18, mix(f, 0xffffff, 0.5)); });
  const nuts = (x: number) => [0, 6].forEach((k) => { p.rect(x + k, 20, 5, 4, 0x7a9a4a); p.rect(x + k, 20, 5, 1, 0xf4f0dc); p.rect(x + k + 3, 16, 1, 4, 0xff7a5a); });
  if (kind) { nuts(5); ice(29); } else { ice(4); nuts(30); }
  // Bamboo front with a painted wave.
  for (let x = 3; x < STALL.w - 3; x++) for (let y = 27; y < 36; y++) p.set(x, y, x % 4 === 0 ? 0x6a5230 : x % 4 === 1 ? 0xd0b070 : 0xa88a50);
  for (let x = 4; x < STALL.w - 4; x++) { const y = 31 + Math.round(Math.sin(x * 0.55) * 1.6); p.rect(x, y, 1, 35 - y, a); p.set(x, y, c); }
  // Dry grass thatch, ragged at the hem.
  for (let x = 0; x < STALL.w; x++) {
    const top = Math.max(0, Math.round(3 - Math.min(x, STALL.w - 1 - x) * 0.6)), hem = 9 + Math.floor(hash(x, 3) * 3);
    for (let y = top; y < hem; y++) p.set(x, y, y === top ? 0xe8c880 : (x + (y >> 2)) % 3 === 0 ? 0x7a5a30 : x % 3 === 1 ? 0xc09a58 : 0xa07c40);
  }
  p.rect(1, 5, STALL.w - 2, 1, 0x6a4a28);
  return p;
}

/** Three surfboards standing in the sand. */
export function paintBoards(season: Season): Px {
  const p = new Px(27, 32), colors = SEASON_LOOKS[season].colors;
  colors.forEach((c, k) => {
    const cx = 4 + k * 9, top = [4, 0, 6][k], len = 31 - top;
    for (let y = 0; y < len; y++) {
      const t = y / len, half = Math.round(3.4 * Math.sqrt(Math.max(0, 1 - ((t - 0.56) / (t < 0.56 ? 0.58 : 0.72)) ** 2)));
      for (let x = -half; x <= half; x++) p.set(cx + x, top + y, x === 0 ? mix(c, 0x3a2030, 0.3) : x === half ? mix(c, 0x2a1840, 0.4) : (k === 1 ? y > 10 && y < 14 : (y + x) % 14 < 3) ? colors[(k + 1) % 3] : x === -half ? mix(c, 0xffffff, 0.5) : c);
    }
  });
  p.outline(INK);
  return p;
}

// ---------- the middle of it all ----------

export const DRUM = { w: 30, h: 27 };
/** The big barrel drum on its stand, with a drummer mid-swing. `up` is the arm in the air. */
export function paintDrum(up: 0 | 1): Px {
  const p = new Px(DRUM.w, DRUM.h);
  // The drummer: white hanbok, red headband, both sticks.
  p.rect(3, 9, 7, 11, 0xf0e8dc); p.rect(3, 9, 1, 11, 0xb8a8b8); p.rect(5, 9, 2, 11, 0x3a6ac0); p.rect(4, 3, 5, 6, 0xe0a880); p.rect(3, 2, 7, 3, 0x241a2a); p.rect(3, 4, 7, 1, 0xe04a4a); p.set(2, 5, 0xe04a4a); p.set(1, 6, 0xe04a4a); p.set(8, 6, INK);
  p.rect(4, 20, 2, 6, 0xd8ccc8); p.rect(8, 20, 2, 6, 0xd8ccc8);
  const arm = (y: number, lift: boolean) => { for (let k = 0; k < 4; k++) p.set(9 + k, y - (lift ? k : 0), 0xf0e8dc); p.rect(13, y - (lift ? 4 : 0), 1, 1, 0xe0a880); for (let k = 0; k < 4; k++) p.set(13 + k, y - (lift ? 5 + k : 0), 0xd8b078); };
  arm(10, up === 0); arm(13, up === 1);
  // Barrel with a tacked skin, on crossed legs.
  for (let k = 0; k < 7; k++) { p.rect(17 + k, 20 + k, 2, 1, WOOD.mid); p.rect(27 - k, 20 + k, 2, 1, WOOD.lit); }
  for (let y = 4; y < 22; y++) for (let x = 16; x < 30; x++) {
    const bulge = Math.round(2 * Math.sin(((x - 15) / 14) * Math.PI)), dy = Math.abs(y - 12.5);
    if (dy > 6 + bulge) continue;
    p.set(x, y, x < 18 ? 0xf4e2c0 : x === 18 || x === 27 ? 0xf0c050 : mix(0xe0503a, 0x5a1828, dy / 9 + (y > 12 ? 0.2 : 0) + (bayer(x, y) - 0.5) * 0.25));
  }
  p.rect(21, 10, 4, 5, 0x3a6ac0); p.rect(21, 12, 4, 3, 0xffe08a);
  p.outline(INK);
  return p;
}

export const FIRE = { w: 25, h: 28 };
/** The bonfire: driftwood in a ring of stones, `f` one of four flame frames. */
export function paintFire(f: number): Px {
  const p = new Px(FIRE.w, FIRE.h);
  for (let x = 0; x < 19; x++) for (let y = 20; y >= 0; y--) {
    const u = (x - 9) / 9, lick = Math.sin(x * 1.1 + f * 1.57) * 2.4 + Math.sin(x * 2.3 - f * 3.14) * 1.4, tall = 19 * (1 - u * u) ** 1.2 + lick * (1 - Math.abs(u));
    const h = (21 - y) / Math.max(1, tall);
    if (h > 1) continue;
    const t = h + Math.abs(u) * 0.55 + (bayer(x, y + f) - 0.5) * 0.2;
    p.set(3 + x, y + 3, t < 0.42 ? 0xfff6c8 : t < 0.68 ? 0xffd04a : t < 0.95 ? 0xff8a2a : 0xd8421e);
  }
  for (const [x0, dir] of [[3, 1], [20, -1]] as const) for (let k = 0; k < 12; k++) { p.rect(x0 + dir * k, 25 - (k >> 1), 2, 2, k % 4 ? 0x5a3424 : 0x8a5434); p.set(x0 + dir * k, 25 - (k >> 1), 0xe07a34); }
  for (let k = 0; k < 6; k++) { p.rect(k * 4 + 1, 25 + (k % 2), 4, 2, 0x4a4252); p.rect(k * 4 + 1, 25 + (k % 2), 3, 1, 0xc08a6a); }
  return p;
}

// ---------- the crowd ----------

interface Look { skin: number; hair: number; top: number; low: number; style: 'short' | 'bun' | 'long' | 'cap' | 'straw'; small?: boolean; holds?: 'stick' | 'lantern' | 'board' | 'ice'; }
const L = (skin: number, hair: number, top: number, low: number, style: Look['style'], holds?: Look['holds'], small?: boolean): Look => ({ skin, hair, top, low, style, holds, small });
const MARKET: Look[] = [
  L(0xf0c09a, 0x2a1e2c, 0xd85a5a, 0x3a3a6a, 'bun', 'stick'), L(0xd89a70, 0x3a2620, 0x4a9a8a, 0x2e2a48, 'short'), L(0xe8b088, 0x241c28, 0xf0d8a8, 0x7a3a5a, 'long', 'lantern'),
  L(0xb87850, 0x1e1822, 0xe89a3a, 0x3a4a6a, 'cap'), L(0xf0c09a, 0x6a4430, 0x7a6ac8, 0x4a3458, 'short', undefined, true), L(0xe0a880, 0x8a8494, 0x6a8ab8, 0x2e3450, 'short', 'stick'),
  L(0xf0c8a4, 0x2a1e2c, 0xf0a0b0, 0x5a3a6a, 'bun', undefined, true), L(0x9a6040, 0x1a141c, 0x5aa060, 0x3a3048, 'short', 'lantern'),
];
const SURF: Look[] = [
  L(0xd89a70, 0xc89a5a, 0x3ab0c8, 0xf0a03a, 'long', 'board'), L(0xe8b088, 0x2a1e2c, 0xff7a6a, 0xf4ecd8, 'straw'), L(0x9a6040, 0x1a141c, 0xf4d85a, 0x3a6ac0, 'short', 'ice'),
  L(0xf0c09a, 0x6a4430, 0x5ac08a, 0x3a4a7a, 'cap'), L(0xb87850, 0x241c28, 0xf49ac0, 0x4aa8b8, 'bun', undefined, true), L(0xe0a880, 0x8a5a3a, 0xf4f0e4, 0xd85a5a, 'short', 'board'),
  L(0xf0c8a4, 0x2a1e2c, 0x8a7ae0, 0x3a3a5a, 'long', 'ice'), L(0xc88860, 0x2e2028, 0xff9a4a, 0x2e5a7a, 'straw', undefined, true),
];
export const PERSON = { w: 17, h: 26, kinds: MARKET.length };

/** One of the crowd, feet on the bottom row, hands down or `up`. `air` sinks them into the scene's light. */
export function paintPerson(surf: boolean, i: number, up: boolean, light: number, air: { color: number; k: number }): Px {
  const p = new Px(PERSON.w, PERSON.h), o = (surf ? SURF : MARKET)[i], y = o.small ? 9 : 5, body = o.small ? 5 : 8, hip = y + 6 + body, cx = 8;
  if (o.holds === 'board' && !up) { for (let k = 0; k < 20; k++) { const half = k < 2 || k > 17 ? 1 : 2; p.rect(14 - half, 5 + k, half * 2, 1, k > 7 && k < 11 ? 0xff7a5a : 0xf4ecd8); } }
  p.rect(cx - 2, hip, 2, 25 - hip, o.low); p.rect(cx + 1, hip, 2, 25 - hip, mix(o.low, 0, 0.25)); p.rect(cx - 3, hip, 6, 2, o.low);
  p.rect(cx - 3, y + 6, 6, body, o.top); p.rect(cx + 2, y + 6, 1, body, mix(o.top, 0x1a1030, 0.35));
  const sleeve = (x: number) => (up ? (p.rect(x, y + 2, 1, 5, o.top), p.rect(x, y - 1, 1, 3, o.skin)) : (p.rect(x, y + 7, 1, body - 3, o.top), p.rect(x, y + 4 + body, 1, 2, o.skin)));
  sleeve(cx - 4); sleeve(cx + 3);
  p.rect(cx - 3, y, 6, 6, o.skin); p.rect(cx - 3, y - 1, 6, 2, o.hair); p.rect(cx - 3, y, 1, 3, o.hair); p.rect(cx + 2, y, 1, 3, o.hair);
  p.set(cx - 2, y + 3, INK); p.set(cx + 1, y + 3, INK);
  if (o.style === 'bun') p.rect(cx - 1, y - 3, 3, 2, o.hair);
  if (o.style === 'long') { p.rect(cx - 3, y + 2, 1, 6, o.hair); p.rect(cx + 2, y + 2, 1, 6, o.hair); }
  if (o.style === 'cap') { p.rect(cx - 3, y - 2, 6, 3, o.low); p.rect(cx + 2, y, 3, 1, o.low); }
  if (o.style === 'straw') { p.rect(cx - 2, y - 3, 4, 3, 0xe8c880); p.rect(cx - 5, y, 10, 1, 0xe8c880); p.rect(cx - 2, y - 1, 4, 1, o.top); }
  p.outline(INK);
  for (let k = 0; k < p.data.length; k += 4) {
    if (!p.data[k + 3]) continue;
    const c = lerpRGB([p.data[k], p.data[k + 1], p.data[k + 2]], rgb(air.color), air.k); p.data.set(c, k);
  }
  // Lantern light on heads and shoulders.
  for (const [x, w, Y] of [[cx - 2, 4, o.style === 'straw' || o.style === 'bun' ? y - 3 : o.style === 'cap' ? y - 2 : y - 1], [cx - 3, 1, y + 6], [cx + 2, 1, y + 6]]) p.rect(x, Y, w, 1, 0xffb878, 0.38);
  const hx = cx + 4, hy = up ? y - 3 : y + 4 + body;
  if (o.holds === 'stick') { p.rect(hx, hy - 5, 1, 6, 0xd8b078); p.rect(hx - 1, hy - 6, 3, 4, 0xc8603a); p.set(hx - 1, hy - 6, 0xf0a060); }
  if (o.holds === 'lantern') { p.rect(hx, hy - 1, 1, 1, 0x2a1a22); p.rect(hx - 1, hy, 4, 4, light); p.rect(hx, hy + 1, 2, 2, 0xfffbe6); }
  if (o.holds === 'ice') { p.rect(hx - 1, hy - 1, 3, 2, 0xf4f8ff); p.rect(hx - 1, hy - 3, 3, 2, light); }
  return p;
}

/** Everything that never moves, on one see-through sheet. `floor` cuts it off at the scene's counter. */
export function paintSheet(surf: boolean, season: Season, at: { stalls: readonly (readonly [number, number])[]; plants: readonly (readonly [number, number])[]; heart: readonly [number, number] }, wires: (p: Px) => void, floor: number, air: { color: number; k: number }): Px {
  const p = new Px(480, 270), soft = { color: air.color, k: air.k * 0.45 };
  wires(p);
  at.stalls.forEach(([x, y], i) => {
    // Its light falls out over the ground.
    for (let j = -3; j < 6; j++) for (let k = -30; k < 30; k++) if (Math.hypot(k / 30, j / 6) < 1 && bayer(x + k, y + j) < 0.42 * (1 - Math.abs(k) / 30)) p.set(x + k, y + j, 0xffb860, 0.45);
    blit(p, surf ? paintSurfStall(season, i % 2) : paintMarketStall(season, i % 2), x - STALL.w / 2, y - STALL.h, soft);
    if (surf && i % 2 === 0) blit(p, paintBoards(season), x + 23, y - 31, soft);
  });
  const plant = paintPlant(season);
  for (const [x, y] of at.plants) blit(p, plant, x - (PLANT.w >> 1), y - PLANT.h, soft);
  for (let y = floor; y < p.h; y++) p.data.fill(0, y * p.w * 4, (y + 1) * p.w * 4);
  return p;
}
