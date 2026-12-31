// How each species is built, in sprite pixels (2 per world unit), head at the right. Body rows are
// [x, top, bottom] from the tail root to the nose; fins stand on the body's own outline.
import { hash, noise } from './raster';

export interface Tail { len: number; up: number; down: number; /** 0 = straight edge, 1 = cut to the root, below 0 = rounded. */ fork: number; /** Below 1 the lobes flare early (a tuna's crescent). */ flare?: number; }
/** A fin along the back or belly: base from x0 to x1, height at even steps along it, `rake` px back per px out. */
export interface Fin { x0: number; x1: number; h: number[]; rake: number; spiny?: boolean; color?: number; solid?: boolean;
  /** Colored patches: `t` along the base, `k` from the root (0) to the edge (1). They show solid, where plain fin is see-through. */
  paint?: (t: number, k: number) => number | null; }
/** A paired fin: root, angle in degrees (180 = straight back, 90 = down), length, half width. */
export interface Paddle { x: number; y: number; angle: number; len: number; w: number; color?: number; back?: boolean; flap?: number; solid?: boolean; }
/** A squid's arms, trailing where a fish has its tail. The two `long` ones end in clubs. */
export interface Arms { n: number; len: number; long: number; w: number; color: number; }
/** A light on the skin: a bright core of radius `r` with a soft halo around it. */
export interface Glow { x: number; y: number; r: number; color: number; }
export interface Mark { x: number; y: number; u: number; v: number; h: number; }

export interface FishSpec {
  w: number; h: number;
  body: number[][];
  /** Colors down the side: [v, color] with v = -1 at the back and 1 at the belly. */
  coat: [number, number][];
  fin: number;
  tailColor?: number;
  tail: Tail | null;
  arms?: Arms;
  glow?: Glow[];
  dorsal: Fin[]; anal: Fin[];
  finlets?: { x0: number; x1: number; n: number; color: number };
  paddles: Paddle[];
  eye: { x: number; y: number; r: number; iris: number };
  gill: number;
  /** Scale size in px (0 = smooth skin) and how strongly the light catches the side. */
  scales: number; sheen: number;
  mouth: { len: number; dy: number; x?: number; teeth?: boolean; open?: boolean };
  lateral?: number;
  hammer?: { x: number; ry: number; rx: number };
  slits?: boolean;
  /** Species markings: a color painted over the coat, with its strength. */
  mark?: (m: Mark) => [number, number] | null;
}

const wavyBack = (dark: number, step: number) => ({ x, v }: Mark): [number, number] | null => {
  if (v > -0.12) return null;
  const s = Math.sin((x + Math.sin(v * 7) * 1.7) * (6.283 / step));
  return s > 0.15 ? [dark, 0.85] : null;
};
const speckles = (color: number, size: number, density: number, seed: number, v0 = -1, v1 = 0.55, a = 0.75) => ({ x, y, v }: Mark): [number, number] | null => {
  if (v < v0 || v > v1) return null;
  const cx = Math.floor(x / size), cy = Math.floor(y / size), ox = hash(cx, cy, seed), oy = hash(cx, cy, seed + 1);
  if (hash(cx, cy, seed + 2) > density) return null;
  return Math.hypot(x / size - cx - 0.3 - ox * 0.4, y / size - cy - 0.3 - oy * 0.4) < 0.36 ? [color, a] : null;
};

/** Festival colors on the sailfish's sail: big uneven patches that keep the sail's own blue between them. */
const SAIL_PAINT = [0xff5a72, 0xffc93c, 0x38dcc4, 0xff8a3a, 0xf07ad8];
const sailPatches = (t: number, k: number): number | null => {
  const u = t * 6.5 + k * 0.5, row = k > 0.5 ? 1 : 0, i = Math.floor(u + row * 0.5);
  const du = u + row * 0.5 - i - 0.5, dk = (k - 0.27 - row * 0.46) / 0.44;
  return du * du * 1.15 + dk * dk < 0.24 ? SAIL_PAINT[(i * 2 + row * 3) % SAIL_PAINT.length] : null;
};

export const FISH_SPECS: Record<string, FishSpec> = {
  sardine: {
    w: 32, h: 16, body: [[7, 7, 9], [11, 5.6, 10.6], [17, 4, 12.4], [23, 4, 12.4], [28, 5.6, 11], [30.6, 7.6, 9.4]],
    coat: [[-1, 0x2c6c9c], [-0.35, 0x3f8cb8], [-0.12, 0x9ccbdc], [0.2, 0xdcebf0], [1, 0xf4f8f4]], fin: 0x9cc0d0,
    tail: { len: 7, up: 5.4, down: 5.4, fork: 0.72 }, dorsal: [{ x0: 14, x1: 19, h: [0.8, 1.8, 2.6], rake: 0.5 }], anal: [{ x0: 11, x1: 15, h: [0.6, 1.2], rake: 0.4 }],
    paddles: [{ x: 23, y: 10.4, angle: 158, len: 4, w: 1.1 }], eye: { x: 27.2, y: 7.2, r: 1.5, iris: 0xe8e4c8 }, gill: 24.4, scales: 0, sheen: 1, mouth: { len: 2, dy: 0.4 },
    mark: ({ x, y, v }) => (v > -0.2 && v < 0.12 && x > 9 && x < 24 && Math.floor(x) % 3 === 0 && Math.abs(y - 7.6) < 0.8 ? [0x1f3a5a, 0.9] : null),
  },
  anchovy: {
    w: 30, h: 14, body: [[7, 6, 7.8], [12, 5, 9.2], [18, 4, 10], [23, 4, 10], [26.4, 5, 9.2], [28.6, 6, 7.4]],
    coat: [[-1, 0x4a7c8c], [-0.4, 0x7ab0b4], [-0.1, 0xf0faff], [0.22, 0xcfe0e4], [1, 0xeef0e6]], fin: 0xa8c4c8,
    tail: { len: 6.4, up: 4.8, down: 4.8, fork: 0.72 }, dorsal: [{ x0: 14, x1: 18, h: [0.6, 1.4, 2], rake: 0.5 }], anal: [{ x0: 10, x1: 15, h: [0.5, 1.2], rake: 0.4 }],
    paddles: [{ x: 21, y: 8.6, angle: 160, len: 3.4, w: 0.9 }], eye: { x: 25.8, y: 6.2, r: 1.5, iris: 0xf4f4e0 }, gill: 22.6, scales: 0, sheen: 1, mouth: { len: 4, dy: 1.6 },
  },
  'jeju-mackerel': {
    w: 36, h: 18, body: [[8, 8, 10], [13, 6, 11.8], [20, 4, 14], [26, 4, 14], [31, 6, 12.2], [34.4, 8.4, 10.4]],
    coat: [[-1, 0x24709c], [-0.4, 0x3aa0bc], [-0.1, 0x8cd0d0], [0.15, 0xe0ecea], [1, 0xf6f4ea]], fin: 0x6a9cb0,
    tail: { len: 7.4, up: 6.6, down: 6.6, fork: 0.74, flare: 0.8 }, dorsal: [{ x0: 21, x1: 27, h: [0.8, 1.8, 3], rake: 0.35, spiny: true }, { x0: 12, x1: 17, h: [0.6, 1.6], rake: 0.5 }], anal: [{ x0: 12, x1: 17, h: [0.6, 1.6], rake: 0.5 }],
    paddles: [{ x: 26, y: 9.8, angle: 170, len: 5, w: 1.3 }], eye: { x: 30.4, y: 8.2, r: 1.6, iris: 0xf0e0a0 }, gill: 27.4, scales: 0, sheen: 0.8, mouth: { len: 3, dy: 0.8 },
    mark: wavyBack(0x143a5c, 3.4),
  },
  croaker: {
    w: 40, h: 25, body: [[8, 10.4, 14.4], [13, 8, 16.4], [20, 5, 19.6], [27, 4.6, 20.2], [33, 7, 18.4], [37, 11, 15.4], [38, 12.6, 14.4]],
    coat: [[-1, 0xa8782a], [-0.45, 0xd8a83c], [0, 0xf0cc58], [0.45, 0xffe07a], [1, 0xfff0b0]], fin: 0xe0b048,
    tail: { len: 7.6, up: 5.6, down: 5.6, fork: -0.3 }, dorsal: [{ x0: 21, x1: 28, h: [1.4, 4, 2.6], rake: 0.35, spiny: true }, { x0: 11, x1: 20, h: [1.4, 2.8, 2.2], rake: 0.4 }], anal: [{ x0: 12, x1: 17, h: [1, 3], rake: 0.5 }],
    paddles: [{ x: 24, y: 19, angle: 125, len: 5, w: 1.6, back: true }, { x: 27, y: 14.4, angle: 158, len: 7, w: 2 }], eye: { x: 32.4, y: 11, r: 2, iris: 0xffe9a0 }, gill: 28.4, scales: 3, sheen: 0.7, lateral: -0.18, mouth: { len: 3.6, dy: 0.6 },
    mark: ({ x, v }) => (x > 34.6 && v > -0.1 && v < 0.35 ? [0xe87a3a, 0.45] : null),
  },
  'flying-fish': {
    w: 40, h: 23, body: [[9, 12.4, 14.2], [15, 11, 15.6], [22, 9.8, 17], [29, 9.6, 17], [34, 10.8, 16], [37.8, 13, 14.8]],
    coat: [[-1, 0x1f4a94], [-0.35, 0x3a74c4], [0, 0x8cc0ec], [0.3, 0xe0eefa], [1, 0xf8fafa]], fin: 0x7cb4e4,
    tail: { len: 8, up: 5.4, down: 8, fork: 0.72 }, dorsal: [{ x0: 12, x1: 18, h: [0.8, 2.2], rake: 0.6 }], anal: [{ x0: 12, x1: 16, h: [0.6, 1.4], rake: 0.5 }],
    paddles: [{ x: 28, y: 11, angle: 218, len: 17, w: 4, color: 0x5a94d8, back: true, flap: 16 }, { x: 20, y: 16, angle: 148, len: 6, w: 1.4, back: true }, { x: 28, y: 12.4, angle: 203, len: 17, w: 3.8, color: 0x9cd0f6, flap: 20 }],
    eye: { x: 33.4, y: 12.6, r: 1.9, iris: 0xf4ecd0 }, gill: 30.4, scales: 0, sheen: 1, mouth: { len: 2.2, dy: 0.5 },
  },
  'red-tilefish': {
    w: 44, h: 23, body: [[9, 9.6, 13.4], [15, 8, 15], [24, 5.6, 17.6], [32, 4.6, 18.4], [37, 5.4, 18], [40.6, 8.4, 16.6], [42, 12, 15]],
    coat: [[-1, 0xc8403c], [-0.4, 0xe8685a], [0.05, 0xf49486], [0.45, 0xfac4b0], [1, 0xfff0e4]], fin: 0xf09078, tailColor: 0xf0a070,
    tail: { len: 8.4, up: 6.2, down: 6.2, fork: 0.12 }, dorsal: [{ x0: 13, x1: 33, h: [1.6, 2.8, 2.8, 2.6, 1.6], rake: 0.4, color: 0xf4b060 }], anal: [{ x0: 13, x1: 24, h: [1.2, 2.6, 1.8], rake: 0.4 }],
    paddles: [{ x: 31, y: 13.4, angle: 166, len: 7.4, w: 2 }], eye: { x: 37, y: 8.6, r: 2, iris: 0xffe070 }, gill: 32.6, scales: 3, sheen: 0.8, lateral: -0.45, mouth: { len: 3, dy: 1.6 },
    mark: ({ x, y, v }) => (x > 37.8 && x < 40 && v > -0.25 && v < 0.4 ? [0xf8f0e8, 0.7] : v > -0.3 && v < 0.35 && x > 14 && x < 31 && Math.sin(x * 0.62 + y * 0.25) > 0.72 ? [0xf8d048, 0.7] : null),
  },
  'spanish-mackerel': {
    w: 48, h: 20, body: [[9, 9, 11], [15, 7.4, 12.4], [24, 5, 14.8], [33, 4.8, 15], [40, 6.6, 13.8], [44, 8.4, 12.2], [46.6, 10, 11.2]],
    coat: [[-1, 0x2f5c80], [-0.4, 0x5a90ac], [-0.05, 0xa8ccd4], [0.25, 0xe4eef0], [1, 0xf8f8f4]], fin: 0x5c7c90,
    tail: { len: 8, up: 8, down: 8, fork: 0.8, flare: 0.72 }, dorsal: [{ x0: 28, x1: 36, h: [0.8, 2, 3.2], rake: 0.3, spiny: true, color: 0x33506c }, { x0: 21, x1: 27, h: [0.6, 1.6, 3.6], rake: 0.7 }], anal: [{ x0: 20, x1: 26, h: [0.6, 1.6, 3.6], rake: 0.7 }],
    finlets: { x0: 11, x1: 20, n: 4, color: 0xd8b850 }, paddles: [{ x: 35.6, y: 10.2, angle: 172, len: 6, w: 1.4 }], eye: { x: 41, y: 8.8, r: 1.6, iris: 0xf4e8a8 }, gill: 36.8, scales: 0, sheen: 0.9, mouth: { len: 5, dy: 1, teeth: true },
    mark: speckles(0xcc9430, 3.4, 0.62, 3, -0.45, 0.5, 0.95),
  },
  'black-rockfish': {
    w: 48, h: 29, body: [[10, 12, 16.4], [16, 9.6, 18.8], [24, 6.6, 22.6], [32, 6, 24], [39, 8.4, 22.6], [44, 12.6, 19.6], [46, 15.2, 18.4]],
    coat: [[-1, 0x2a2c40], [-0.4, 0x444c62], [0.1, 0x626c80], [0.5, 0x848c9c], [1, 0xaab0b8]], fin: 0x3c4256,
    tail: { len: 9, up: 7.4, down: 7.4, fork: -0.22 }, dorsal: [{ x0: 23, x1: 36, h: [2, 4.6, 4.8, 2], rake: 0.35, spiny: true }, { x0: 13, x1: 22, h: [2, 4.4, 2.4], rake: 0.45 }], anal: [{ x0: 14, x1: 21, h: [1.4, 4], rake: 0.5, spiny: true }],
    paddles: [{ x: 29, y: 22.6, angle: 122, len: 6.4, w: 2, back: true }, { x: 33, y: 17, angle: 155, len: 8.4, w: 2.8 }], eye: { x: 39, y: 13, r: 2.6, iris: 0xe8b050 }, gill: 34, scales: 3, sheen: 0.5, lateral: -0.3, mouth: { len: 5, dy: 1 },
    mark: ({ x, y, v }) => (v < 0.35 && noise(x * 0.24, y * 0.3, 4) > 0.6 ? [0x1e2032, 0.55] : null),
  },
  'sea-bream': {
    w: 50, h: 31, body: [[10, 13.4, 17.6], [16, 10.6, 20], [24, 6, 24], [32, 4.4, 26], [39, 6.2, 25], [44.4, 11, 22], [47.6, 17, 20.4]],
    coat: [[-1, 0xc84464], [-0.4, 0xe8708a], [0.05, 0xf49aa8], [0.45, 0xfac8cc], [1, 0xfff2ee]], fin: 0xf08898,
    tail: { len: 9.6, up: 9, down: 9, fork: 0.62 }, dorsal: [{ x0: 15, x1: 37, h: [1.6, 2.8, 4, 4, 1.8], rake: 0.4, spiny: true }], anal: [{ x0: 15, x1: 23, h: [1.4, 3], rake: 0.4, spiny: true }],
    paddles: [{ x: 30, y: 25, angle: 130, len: 6, w: 1.8, back: true }, { x: 34, y: 18.6, angle: 162, len: 11, w: 2.4 }], eye: { x: 40.6, y: 12.6, r: 2.4, iris: 0xffe28a }, gill: 35.4, scales: 4, sheen: 0.9, lateral: -0.42, mouth: { len: 3.4, dy: 1.4 },
    mark: ({ x, y, v }) => { const g = Math.floor(x / 4), r = Math.floor(y / 3); return x > 13 && x < 35 && v < 0.12 && v > -0.85 && hash(g, r, 2) < 0.42 && Math.floor(x) % 4 === 1 && Math.floor(y) % 3 === 1 ? [0x58c8f0, 1] : x > 39 && x < 43 && y > 8.6 && y < 9.8 ? [0x58c8f0, 0.7] : null; },
  },
  yellowtail: {
    w: 50, h: 22, body: [[10, 9.8, 12.2], [16, 7.8, 13.8], [25, 5.2, 16.8], [34, 4.6, 17.4], [41, 6.4, 16], [46, 9.4, 13.8], [48.2, 11.4, 12.8]],
    coat: [[-1, 0x2f6488], [-0.4, 0x5894b4], [-0.1, 0xa0c8d4], [0.2, 0xe6eef0], [1, 0xfafaf4]], fin: 0xd8c058, tailColor: 0xf2cc3c,
    tail: { len: 9.4, up: 8.6, down: 8.6, fork: 0.72, flare: 0.85 }, dorsal: [{ x0: 14, x1: 29, h: [0.8, 1.4, 1.8, 3.4], rake: 0.5, color: 0x7c9c70 }, { x0: 30, x1: 35, h: [0.6, 1.6], rake: 0.4, spiny: true, color: 0x5a86a0 }], anal: [{ x0: 14, x1: 25, h: [0.6, 1.2, 2.8], rake: 0.5 }],
    paddles: [{ x: 32, y: 16.6, angle: 140, len: 5, w: 1.4, back: true }, { x: 36, y: 12, angle: 168, len: 6, w: 1.6 }], eye: { x: 42, y: 9.6, r: 1.8, iris: 0xf4ecc0 }, gill: 37.4, scales: 0, sheen: 1, mouth: { len: 4, dy: 1 },
    mark: ({ v }) => (Math.abs(v + 0.14) < 0.12 ? [0xf6cc2c, 0.95] : null),
  },
  'giant-hairtail': {
    w: 62, h: 17, body: [[1.4, 5, 5.8], [8, 7.2, 9], [16, 9, 12], [25, 8, 12.6], [34, 5.4, 11.4], [43, 4, 10.6], [50, 4.2, 11.2], [55, 5.6, 11.6], [59, 8, 11.4], [60.6, 9.6, 11.2]],
    coat: [[-1, 0x7488b8], [-0.5, 0xacc0e0], [-0.05, 0xf0f8ff], [0.4, 0xccdaee], [1, 0x9cacd0]], fin: 0x9cb4dc,
    tail: null, dorsal: [{ x0: 12, x1: 50, h: [0.8, 2, 2.4, 2.4, 2.4, 1.4], rake: 0.35 }], anal: [],
    paddles: [{ x: 47, y: 9, angle: 150, len: 4.4, w: 1.2 }], eye: { x: 54, y: 7.8, r: 1.9, iris: 0xffe27a }, gill: 49.6, scales: 0, sheen: 1.4, mouth: { len: 6, dy: 0.9, teeth: true, open: true }, lateral: 0.3,
  },
  amberjack: {
    w: 60, h: 27, body: [[11, 12, 15], [18, 9.4, 17], [28, 6, 21], [39, 5, 22], [48, 7, 20.6], [55, 11.6, 17.6], [58, 14.6, 16.4]],
    coat: [[-1, 0x6a5a48], [-0.45, 0x9c8a66], [-0.05, 0xc8bc98], [0.3, 0xece4cc], [1, 0xfbf6e8]], fin: 0x9c7c40,
    tail: { len: 10.4, up: 10.4, down: 10.4, fork: 0.76, flare: 0.8 }, dorsal: [{ x0: 16, x1: 34, h: [1, 1.8, 2.2, 4.4], rake: 0.5 }, { x0: 35, x1: 41, h: [0.8, 2.2], rake: 0.4, spiny: true }], anal: [{ x0: 16, x1: 28, h: [0.8, 1.6, 3.6], rake: 0.5 }],
    paddles: [{ x: 38, y: 21, angle: 138, len: 6, w: 1.8, back: true }, { x: 42, y: 15.4, angle: 166, len: 7.4, w: 1.9 }], eye: { x: 49.6, y: 11.6, r: 2.2, iris: 0xf4e0a0 }, gill: 44, scales: 3, sheen: 0.8, mouth: { len: 5, dy: 1.2 },
    mark: ({ x, y, v }) => (Math.abs(v + 0.1) < 0.13 && x < 45 ? [0xeeb02c, 0.85] : x > 44 && x < 56 && Math.abs(y - (11.6 - (50 - x) * -0.1) - (x - 50) * 0.55) < 1.3 && v < 0.2 ? [0x4c3a28, 0.7] : null),
  },
  grouper: {
    w: 62, h: 33, body: [[12, 13.6, 20], [19, 10.6, 22.4], [28, 6.8, 26], [38, 5.4, 28], [47, 7.4, 27.6], [54, 12, 25], [58.6, 17.4, 22.6], [59.8, 19.4, 21.8]],
    coat: [[-1, 0x5c4228], [-0.4, 0x80623c], [0.1, 0xa48456], [0.5, 0xc4a87c], [1, 0xe0cca8]], fin: 0x7c5c34,
    tail: { len: 10.8, up: 8.6, down: 8.6, fork: -0.34 }, dorsal: [{ x0: 29, x1: 44, h: [2.4, 4.6, 4.6, 2], rake: 0.35, spiny: true }, { x0: 16, x1: 28, h: [2.4, 5, 2.6], rake: 0.45 }], anal: [{ x0: 17, x1: 26, h: [1.6, 5, 2], rake: 0.5 }],
    paddles: [{ x: 38, y: 27, angle: 125, len: 7, w: 2.3, back: true }, { x: 42, y: 20, angle: 155, len: 9.6, w: 3.4 }], eye: { x: 49, y: 13.4, r: 2.3, iris: 0xf0b850 }, gill: 42.6, scales: 0, sheen: 0.4, mouth: { len: 8.4, dy: 0.8 },
    mark: ({ x, y, v }) => (v < 0.6 && Math.sin((x - y * 0.45) * 0.62) > 0.45 && noise(x * 0.3, y * 0.3, 8) > 0.32 ? [0x3e2a18, 0.6] : speckles(0xdcc290, 4, 0.4, 12, -0.8, 0.6, 0.55)({ x, y, v, u: 0, h: 0 })),
  },
  'bluefin-tuna': {
    w: 68, h: 33, body: [[12, 15.4, 17.6], [18, 13.2, 19.6], [28, 8.6, 23.8], [40, 5.6, 26.4], [50, 6.6, 25.8], [58, 10, 23], [64, 14.4, 19], [66.4, 16.4, 17.8]],
    coat: [[-1, 0x122c5c], [-0.45, 0x24508c], [-0.12, 0x5c90bc], [0.15, 0xc0d4e0], [1, 0xf4f6f4]], fin: 0x3c5c8c,
    tail: { len: 11.4, up: 14, down: 14, fork: 0.86, flare: 0.62 }, dorsal: [{ x0: 41, x1: 51, h: [0.6, 1.8, 4.6], rake: 0.4, spiny: true, color: 0x4c6c98 }, { x0: 32, x1: 40, h: [0.6, 1.6, 5], rake: 1, color: 0xd8a838 }], anal: [{ x0: 30, x1: 37, h: [0.6, 1.6, 5], rake: 1, color: 0xe4b848 }],
    finlets: { x0: 14, x1: 30, n: 6, color: 0xffd23c }, paddles: [{ x: 49, y: 17.4, angle: 172, len: 11, w: 1.7, color: 0x2c4c7c }], eye: { x: 57.6, y: 13.8, r: 2.3, iris: 0xf0ecd0 }, gill: 52, scales: 0, sheen: 1.1, mouth: { len: 5, dy: 1.2 },
    mark: ({ x, y, v }) => (v > 0.3 && v < 0.85 && x < 46 && Math.floor(x + y * 0.6) % 6 === 0 && Math.floor(y) % 2 === 0 ? [0xffffff, 0.8] : null),
  },
  swordfish: {
    w: 84, h: 33, body: [[12, 18.4, 21], [18, 16.4, 22.4], [28, 13, 25.4], [40, 11, 27], [48, 11.6, 26.4], [55, 14.4, 24], [59.6, 17, 21.6], [63, 18, 20.4], [72, 18.4, 20], [82.6, 18.8, 19.8]],
    coat: [[-1, 0x2a2c58], [-0.45, 0x484e88], [-0.05, 0x7c84b0], [0.3, 0xc4c8dc], [1, 0xecf0f4]], fin: 0x484c80,
    tail: { len: 11.4, up: 13, down: 11, fork: 0.84, flare: 0.62 }, dorsal: [{ x0: 38, x1: 50, h: [1, 2.4, 6, 9.6], rake: 0.75, color: 0x3c4078 }, { x0: 16, x1: 19, h: [0.6, 2], rake: 0.6 }], anal: [{ x0: 25, x1: 32, h: [0.8, 2, 5], rake: 0.8 }],
    paddles: [{ x: 48, y: 23.4, angle: 142, len: 9.6, w: 1.8, color: 0x3c4078 }], eye: { x: 54.6, y: 18, r: 2.4, iris: 0x7cc0f0 }, gill: 49, scales: 0, sheen: 1, mouth: { len: 6, dy: 1.6 },
  },
  hammerhead: {
    w: 72, h: 35, body: [[13, 15, 18.4], [20, 13.4, 20], [30, 11, 23], [42, 9.4, 25], [52, 11, 24.4], [60, 13.4, 22.4], [66, 15.4, 20.4]],
    coat: [[-1, 0x56646e], [-0.4, 0x7c8c94], [0.1, 0xa0aeb0], [0.32, 0xdce2de], [1, 0xf4f4ee]], fin: 0x64747e,
    tail: { len: 12, up: 14, down: 6, fork: 0.72, flare: 0.8 }, dorsal: [{ x0: 38, x1: 47, h: [1.4, 7, 8.4, 3], rake: 0.62, solid: true }, { x0: 18, x1: 22, h: [0.8, 2.6], rake: 0.6, solid: true }], anal: [{ x0: 18, x1: 23, h: [0.8, 3], rake: 0.6, solid: true }],
    paddles: [{ x: 30, y: 22.4, angle: 135, len: 5, w: 1.6, back: true, solid: true }, { x: 48, y: 22.4, angle: 132, len: 11.4, w: 2.8, solid: true }], eye: { x: 67.4, y: 9, r: 1.6, iris: 0xf0e8c0 }, gill: 0, scales: 0, sheen: 0.6, mouth: { len: 0, dy: 0 }, slits: true,
    hammer: { x: 66.4, rx: 3.6, ry: 10.6 },
  },
  'goliath-grouper': {
    w: 100, h: 50, body: [[18, 21, 31.4], [29, 16, 35.8], [44, 10, 42], [60, 7.8, 45.6], [75, 9.4, 46], [86, 14.4, 44.4], [93, 21, 41], [97, 27.6, 37.4], [98.4, 30.6, 35.4]],
    coat: [[-1, 0x54401f], [-0.4, 0x7c6234], [0.1, 0xa88a50], [0.5, 0xd0b47c], [1, 0xecdcb4]], fin: 0x745828,
    tail: { len: 17, up: 13.4, down: 13.4, fork: -0.36 }, dorsal: [{ x0: 46, x1: 69, h: [3, 6, 6.6, 5.6, 2.4], rake: 0.35, spiny: true }, { x0: 24, x1: 45, h: [3.4, 8, 6.4, 3], rake: 0.45 }], anal: [{ x0: 26, x1: 41, h: [2.4, 8, 3], rake: 0.5 }],
    paddles: [{ x: 62, y: 44, angle: 128, len: 9, w: 3.2, back: true }, { x: 67, y: 32, angle: 156, len: 16, w: 5.8 }], eye: { x: 83, y: 20, r: 2.6, iris: 0xffc850 }, gill: 68, scales: 4, sheen: 0.45, mouth: { len: 15, dy: 1.6 },
    mark: ({ x, y, v }) => (v < 0.7 && Math.sin((x - y * 0.5) * 0.36) > 0.4 && noise(x * 0.2, y * 0.2, 8) > 0.34 ? [0x3a2812, 0.55] : speckles(0x241808, 4.4, 0.6, 12, -0.9, 0.6, 0.75)({ x, y, v, u: 0, h: 0 })),
  },
  'giant-bluefin': {
    w: 104, h: 44, body: [[19, 20.6, 23.6], [28, 17.4, 26.4], [44, 10.4, 33], [62, 6.6, 37], [77, 7.8, 36.4], [89, 12.6, 32.4], [98, 19, 26.4], [101.6, 21.6, 24]],
    coat: [[-1, 0x0c2150], [-0.45, 0x1c4486], [-0.12, 0x4c84bc], [0.15, 0xbcd4e4], [1, 0xf6f8f6]], fin: 0x34548c,
    tail: { len: 18, up: 19, down: 19, fork: 0.87, flare: 0.6 }, dorsal: [{ x0: 63, x1: 79, h: [0.8, 2.6, 6], rake: 0.4, spiny: true, color: 0x44649c }, { x0: 49, x1: 61, h: [0.6, 2, 7.6], rake: 1.1, color: 0xe8b434 }], anal: [{ x0: 45, x1: 56, h: [0.6, 2, 8], rake: 1.1, color: 0xf4c444 }],
    finlets: { x0: 21, x1: 46, n: 8, color: 0xffd84a }, paddles: [{ x: 74, y: 23, angle: 171, len: 19, w: 2.6, color: 0x24447c }], eye: { x: 88, y: 18, r: 3.1, iris: 0xf8f0c0 }, gill: 79, scales: 0, sheen: 1.2, mouth: { len: 8, dy: 1.6 },
    mark: ({ x, y, v }) => (Math.abs(v + 0.16) < 0.05 ? [0xffdc60, 0.7] : v > 0.3 && v < 0.85 && x < 72 && Math.floor(x + y * 0.5) % 8 < 2 && Math.floor(y) % 3 === 0 ? [0xffffff, 0.8] : null),
  },
  'super-swordfish': {
    w: 124, h: 42, body: [[18, 23, 26.6], [27, 20, 29], [42, 15.6, 33], [59, 13, 35.4], [71, 14, 34.4], [81, 18, 31.4], [88, 21.6, 28], [93, 23, 26.2], [107, 23.6, 25.6], [122.4, 24, 25]],
    coat: [[-1, 0x1e2052], [-0.45, 0x3a3e88], [-0.05, 0x747cb8], [0.3, 0xc8ccea], [1, 0xf0f2fa]], fin: 0x3c3c80,
    tail: { len: 17, up: 18, down: 15, fork: 0.86, flare: 0.6 }, dorsal: [{ x0: 55, x1: 74, h: [1.4, 3, 7, 12.6], rake: 0.8, color: 0x34347c }, { x0: 24, x1: 28, h: [0.8, 3], rake: 0.6 }], anal: [{ x0: 38, x1: 48, h: [1, 3, 7], rake: 0.8 }],
    paddles: [{ x: 71, y: 30.4, angle: 145, len: 14, w: 2.5, color: 0x34347c }], eye: { x: 80.4, y: 22.4, r: 3, iris: 0xff8a5a }, gill: 72, scales: 0, sheen: 1.2, mouth: { len: 9, dy: 2 },
    mark: ({ v, x }) => (Math.abs(v + 0.02) < 0.06 && x < 86 ? [0xff7a5c, 0.75] : null),
  },
  'tiger-shark': {
    w: 110, h: 40, body: [[20, 17.6, 21.6], [30, 15.6, 23.6], [46, 12.4, 28], [64, 10.4, 31], [80, 11, 31], [93, 12.6, 29], [101, 15, 26.4], [106.4, 18.4, 23.6], [108, 20, 22.4]],
    coat: [[-1, 0x465a56], [-0.4, 0x6a8078], [0.1, 0x94a698], [0.34, 0xdee2d2], [1, 0xf6f4e8]], fin: 0x546a64,
    tail: { len: 19, up: 16.6, down: 8, fork: 0.74, flare: 0.8 }, dorsal: [{ x0: 58, x1: 73, h: [2, 8, 10, 3], rake: 0.62, solid: true }, { x0: 28, x1: 34, h: [1, 3.4], rake: 0.6, solid: true }], anal: [{ x0: 27, x1: 34, h: [1, 4], rake: 0.6, solid: true }],
    paddles: [{ x: 46, y: 27, angle: 135, len: 7, w: 2.2, back: true, solid: true }, { x: 75, y: 28, angle: 138, len: 15.4, w: 4, solid: true }], eye: { x: 96.4, y: 17.8, r: 1.9, iris: 0xd8e0b0 }, gill: 0, scales: 0, sheen: 0.6, slits: true, mouth: { len: 12, dy: 3.4, x: 101, teeth: true, open: true },
    mark: ({ x, y, v }) => (v < 0.14 && x < 88 && Math.sin(x * 0.72 + Math.sin(y * 0.5) * 0.8) > 0.42 + Math.max(0, v + 0.3) ? [0x26342e, 0.7] : null),
  },
  // Festival fish: brighter than anything that swims on a plain day.
  'moonlit-filefish': {
    w: 54, h: 46, body: [[11, 21, 26], [16, 18.6, 28.6], [23, 13.6, 35], [30, 10.4, 39], [36, 11, 36.4], [42, 15.4, 31], [47, 20, 27], [50.6, 22.4, 25.4]],
    coat: [[-1, 0x7f9ae0], [-0.5, 0xb4c8f4], [-0.05, 0xe6eeff], [0.4, 0xf8f8ff], [1, 0xc8d2f6]], fin: 0x8fb8ff, tailColor: 0x6f9cf4,
    tail: { len: 9, up: 8.4, down: 8.4, fork: -0.3 }, dorsal: [{ x0: 35, x1: 38.4, h: [9.6, 8.6, 4], rake: 0.3, color: 0xdce8ff, solid: true }, { x0: 13, x1: 28, h: [2.4, 5, 6.4, 3.4], rake: 0.45 }], anal: [{ x0: 13, x1: 27, h: [2.4, 5, 6.4, 3], rake: 0.45 }],
    paddles: [{ x: 38, y: 26, angle: 172, len: 6.6, w: 2.4 }], eye: { x: 40.6, y: 19, r: 2.4, iris: 0xffe9a0 }, gill: 0, scales: 0, sheen: 0.7, mouth: { len: 2, dy: 0.4 },
    glow: [{ x: 28, y: 20.6, r: 2.2, color: 0x2ea6ff }, { x: 20.6, y: 23, r: 1.5, color: 0x2ea6ff }, { x: 33, y: 30.6, r: 1.6, color: 0x2ea6ff }, { x: 25.4, y: 29.4, r: 1.5, color: 0x2ea6ff }, { x: 34.4, y: 16, r: 1.1, color: 0x2ea6ff }],
  },
  'lantern-squid': {
    w: 78, h: 34, body: [[27, 13.4, 20.6], [31, 11.6, 22.4], [34.6, 12, 22], [37, 10.4, 23.6], [46, 9, 25], [56, 10, 24], [65, 12.8, 21.2], [72, 15.4, 18.6], [75, 16.6, 17.4]],
    coat: [[-1, 0xd83a5a], [-0.5, 0xf4645c], [0, 0xff9470], [0.45, 0xffbe94], [1, 0xffdcc0]], fin: 0xff7a78,
    tail: null, arms: { n: 6, len: 17, long: 25, w: 1.5, color: 0xf46c64 }, dorsal: [{ x0: 53, x1: 74, h: [1, 6, 8, 5.4, 0.6], rake: 0.3 }], anal: [{ x0: 53, x1: 74, h: [1, 6, 8, 5.4, 0.6], rake: 0.3 }],
    paddles: [], eye: { x: 31.4, y: 16.2, r: 2.8, iris: 0xfff0a0 }, gill: 0, scales: 0, sheen: 0.8, mouth: { len: 0, dy: 0 },
    mark: (m) => (m.x > 35.6 && m.x < 37 ? [0x9c1e44, 0.6] : m.x > 38 ? speckles(0xb42450, 3.6, 0.5, 6, -0.95, 0.2, 0.55)(m) : null),
    glow: [{ x: 41.6, y: 19.4, r: 2, color: 0xffc22e }, { x: 48.4, y: 20.4, r: 2.3, color: 0xffc22e }, { x: 55.4, y: 19.8, r: 2, color: 0xffc22e }, { x: 61.6, y: 18.6, r: 1.6, color: 0xffc22e }, { x: 67, y: 17.6, r: 1.2, color: 0xffc22e }],
  },
  'sunray-dorado': {
    w: 70, h: 36, body: [[13, 17, 20], [22, 14, 22.4], [33, 10.6, 25.4], [44, 8, 27.6], [53, 6.8, 28.6], [59, 7.8, 28.4], [62.6, 11, 27.2], [64.4, 16, 25], [65, 20, 23.4]],
    coat: [[-1, 0x1487b4], [-0.55, 0x1fc09a], [-0.15, 0x9ce04c], [0.15, 0xffdc34], [0.6, 0xffc81e], [1, 0xffe886]], fin: 0x2a8ce0, tailColor: 0xffce2c,
    tail: { len: 11.4, up: 12.4, down: 12.4, fork: 0.84, flare: 0.75 }, dorsal: [{ x0: 17, x1: 59, h: [1.8, 2.6, 3.6, 4.8, 5.6, 3], rake: 0.35 }], anal: [{ x0: 17, x1: 38, h: [1.4, 2.4, 3.4], rake: 0.4, color: 0xffd23a }],
    paddles: [{ x: 46, y: 27, angle: 146, len: 7, w: 1.6, color: 0x2a8ce0, back: true }, { x: 50, y: 20.4, angle: 168, len: 9, w: 2, color: 0xf0f06a }], eye: { x: 58.4, y: 17.6, r: 2.1, iris: 0xfff6c0 }, gill: 52, scales: 0, sheen: 1.2, mouth: { len: 5, dy: 1.4 },
    mark: speckles(0x1488d8, 3.4, 0.5, 9, -0.35, 0.7, 0.9),
  },
  'painted-sailfish': {
    w: 98, h: 48, body: [[14, 31.4, 34], [22, 29.6, 35.4], [34, 26.8, 38.2], [47, 25.4, 40], [57, 25.6, 39.6], [65, 28, 37.4], [70, 30.4, 35.4], [74, 31.6, 34.2], [84, 32.2, 33.8], [96.4, 32.6, 33.6]],
    coat: [[-1, 0x1c3cb4], [-0.45, 0x2f74e4], [-0.08, 0x58c0f4], [0.25, 0xdcf2fc], [1, 0xfffaf0]], fin: 0x2c56d4,
    tail: { len: 12.4, up: 14, down: 12.6, fork: 0.86, flare: 0.62 }, dorsal: [{ x0: 27, x1: 62, h: [5, 13, 18, 19.4, 19, 16, 8], rake: 0.42, paint: sailPatches }, { x0: 18, x1: 22, h: [0.8, 2.6], rake: 0.6 }], anal: [{ x0: 27, x1: 34, h: [0.8, 2.4, 5], rake: 0.8 }],
    paddles: [{ x: 56, y: 38.4, angle: 160, len: 15, w: 1, color: 0xff8a3a }, { x: 59, y: 35, angle: 168, len: 8.6, w: 1.7 }], eye: { x: 65, y: 32, r: 2.3, iris: 0xffe27a }, gill: 60, scales: 0, sheen: 1.1, mouth: { len: 6, dy: 1.6, x: 74 },
    mark: ({ x, v }) => (v > -0.7 && v < 0.35 && x > 20 && x < 57 && Math.floor(x) % 5 < 1 ? [0xbfeaff, 0.75] : null),
  },
};

/** A species' build, redrawn `k` times as big (more pixels, not bigger ones). */
export function fishSpec(id: string, k = 1): FishSpec {
  const s = FISH_SPECS[id] ?? FISH_SPECS['jeju-mackerel'];
  if (k === 1) return s;
  const fin = (f: Fin): Fin => ({ ...f, x0: f.x0 * k, x1: f.x1 * k, h: f.h.map((v) => v * k) });
  const mark = s.mark;
  return {
    ...s, w: Math.round(s.w * k), h: Math.round(s.h * k), body: s.body.map((p) => p.map((v) => v * k)),
    tail: s.tail && { ...s.tail, len: s.tail.len * k, up: s.tail.up * k, down: s.tail.down * k }, dorsal: s.dorsal.map(fin), anal: s.anal.map(fin),
    arms: s.arms && { ...s.arms, len: s.arms.len * k, long: s.arms.long * k, w: s.arms.w * k }, glow: s.glow?.map((q) => ({ ...q, x: q.x * k, y: q.y * k, r: q.r * k })),
    finlets: s.finlets && { ...s.finlets, x0: s.finlets.x0 * k, x1: s.finlets.x1 * k },
    paddles: s.paddles.map((p) => ({ ...p, x: p.x * k, y: p.y * k, len: p.len * k, w: p.w * k })),
    eye: { ...s.eye, x: s.eye.x * k, y: s.eye.y * k, r: s.eye.r * k }, gill: s.gill * k, scales: s.scales * Math.sqrt(k),
    mouth: { ...s.mouth, len: Math.round(s.mouth.len * k), dy: s.mouth.dy * k, x: s.mouth.x && s.mouth.x * k },
    hammer: s.hammer && { x: s.hammer.x * k, rx: s.hammer.rx * k, ry: s.hammer.ry * k },
    mark: mark && ((m) => mark({ ...m, x: m.x / k, y: m.y / k })),
  };
}
