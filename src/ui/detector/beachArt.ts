// Hyeopjae Beach at low tide, late morning: Biyangdo across emerald water, turbines turning on the
// point, black basalt and tide pools on wet gold sand. Static layers are painted once into textures;
// Beach draws what moves (foam, glints, turbines, crabs, gulls) for the visible strip each frame.
import Phaser from 'phaser';
import { BEACH } from '../../config/detectorData';
import { bayer, ditherGradient, lerpRGB, rgb, type RGB } from '../art';

const W = 480, H = 270;
export const HORIZON = 76;
export const LANE_Y = 190; // the walker's feet
const SEA_SCROLL = 0.42, SEA_W = Math.ceil(W + (BEACH.width - W) * SEA_SCROLL);
const ISLE_SCROLL = 0.1, ISLE_W = Math.ceil(W + (BEACH.width - W) * ISLE_SCROLL);
const SAND_TOP = 112;
const FRONT_SCROLL = 1.3;

const hash = (x: number, y: number) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
const smooth = (x: number) => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return hash(i, 7) * (1 - u) + hash(i + 1, 7) * u; };

/** Where the water's edge rests; the foam breathes a few pixels either side of it. */
export const shoreY = (x: number): number => 133 + (smooth(x / 95) - 0.5) * 13 + (smooth(x / 31 + 40) - 0.5) * 4;

class Px {
  private img: ImageData;
  constructor(private ctx: CanvasRenderingContext2D, private w: number, private h: number) { this.img = ctx.getImageData(0, 0, w, h); }
  set(x: number, y: number, c: number, a = 1): void {
    x = Math.round(x); y = Math.round(y);
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const i = (y * this.w + x) * 4, d = this.img.data;
    if (a < 1 && d[i + 3] === 0) { const v = rgb(c); d[i] = v[0]; d[i + 1] = v[1]; d[i + 2] = v[2]; d[i + 3] = Math.round(a * 255); return; }
    const v: RGB = a >= 1 ? rgb(c) : lerpRGB([d[i], d[i + 1], d[i + 2]], rgb(c), a);
    d[i] = v[0]; d[i + 1] = v[1]; d[i + 2] = v[2]; d[i + 3] = 255;
  }
  rect(x: number, y: number, w: number, h: number, c: number, a = 1): void { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, c, a); }
  flush(): void { this.ctx.putImageData(this.img, 0, 0); }
}

function bake(scene: Phaser.Scene, key: string, w: number, h: number, paint: (ctx: CanvasRenderingContext2D) => void): string {
  if (!scene.textures.exists(key)) {
    const tex = scene.textures.createCanvas(key, w, h)!;
    paint(tex.getContext());
    tex.refresh();
  }
  return key;
}

function paintSky(ctx: CanvasRenderingContext2D): void {
  ditherGradient(ctx, 0, 0, W, HORIZON + 2, [0x2f8fd8, 0x57aee6, 0x8fd0f0, 0xcdeef2], 12);
}

/** Fair-weather cumulus: flat shaded base, bright lumpy top. */
function paintClouds(ctx: CanvasRenderingContext2D): void {
  const p = new Px(ctx, 760, 70);
  const cloud = (cx: number, base: number, lumps: [number, number][]) => {
    let x0 = 1e9, x1 = -1e9;
    for (const [dx, r] of lumps) { x0 = Math.min(x0, cx + dx - r); x1 = Math.max(x1, cx + dx + r); }
    for (let x = x0; x <= x1; x++) for (let y = 0; y <= base; y++) {
      let d = 1e9, r0 = 1;
      for (const [dx, r] of lumps) { const v = Math.hypot((x - cx - dx), (y - base + r * 0.35) * 1.25) - r; if (v < d) { d = v; r0 = r; } }
      if (d > 0) continue;
      const k = (base - y) / (r0 * 1.2) + (bayer(x, y) - 0.5) * 0.3;
      p.set(x, y, k > 0.62 || d > -1.4 ? 0xffffff : k > 0.28 ? 0xeaf6fb : 0xc4e0f0);
    }
  };
  cloud(90, 40, [[-30, 9], [-12, 15], [8, 19], [28, 12], [44, 7]]);
  cloud(262, 56, [[-24, 5], [-13, 8], [-2, 10], [10, 8], [21, 5]]);
  cloud(430, 34, [[-34, 8], [-16, 13], [4, 11], [20, 16], [40, 9]]);
  cloud(610, 52, [[-22, 7], [-10, 10], [3, 12], [16, 9], [27, 5]]);
  p.flush();
}

const TURBINES: [number, number, number][] = [[424, 60, 1], [456, 52, 1.2], [492, 57, 1.05], [540, 50, 1.3]];

/** Biyangdo's twin-humped cone with its village and lighthouse, and the low point on the right. */
function paintIsle(ctx: CanvasRenderingContext2D): void {
  const p = new Px(ctx, ISLE_W, 100);
  const cone = (x: number) => {
    const d = (x - 186) / 92;
    if (Math.abs(d) >= 1) return 0;
    const flat = 5 * Math.min(1, (1 - Math.abs(d)) * 5);
    return flat + 27 * Math.exp(-(((x - 178) / 27) ** 2)) + 16 * Math.exp(-(((x - 216) / 20) ** 2)) + (smooth(x / 5) - 0.5) * 2.4;
  };
  for (let x = 90; x < 282; x++) {
    const k = Math.round(cone(x)), slope = cone(x + 2) - cone(x - 2);
    for (let i = 0; i < k; i++) {
      const y = HORIZON - i, lit = slope > 0.2 ? 1 : slope < -0.6 ? -1 : 0; // sun high on the left
      const tree = hash(Math.floor(x / 2), Math.floor(i / 2)) > 0.62;
      let c = lit > 0 ? (tree ? 0x5fa68e : 0x7cbd96) : lit < 0 ? (tree ? 0x3f8088 : 0x4a8f90) : tree ? 0x4f9689 : 0x65ab92;
      if (i === k - 1) c = lit < 0 ? 0x6aa9a0 : 0xa8d8ac;
      if (i < 2) c = 0x3f6c7c;
      else if (i === 2) c = 0xe6dcb0;
      p.set(x, y, c);
    }
  }
  // A village of tiny roofs along the shore, and a white lighthouse.
  for (const [x, c] of [[132, 0xe88a5a], [138, 0x5a9cc8], [143, 0xf0e6d4], [226, 0xe88a5a], [232, 0xf0e6d4], [238, 0x5a9cc8]] as const) { p.rect(x, HORIZON - 5, 4, 2, 0xfaf4e4); p.rect(x, HORIZON - 6, 4, 1, c); }
  p.rect(262, HORIZON - 12, 3, 9, 0xffffff); p.rect(264, HORIZON - 12, 1, 9, 0xb8d4e0); p.rect(262, HORIZON - 15, 3, 3, 0xe4553e); p.set(263, HORIZON - 16, 0xe4553e);
  // The point: a low green shelf that carries the turbines.
  for (let x = 388; x < ISLE_W; x++) {
    const k = Math.round(Math.min(1, (x - 388) / 26) * 6 + (smooth(x / 9) - 0.5) * 3);
    for (let i = 0; i < k; i++) p.set(x, HORIZON - i, i === k - 1 ? 0xa4d49c : i < 2 ? 0x416b78 : 0x5d9f8c);
  }
  for (const [x, top, s] of TURBINES) for (let y = top - 34 * (s - 0.6); y < HORIZON - 4; y++) { p.set(x, y, 0xffffff); p.set(x + 1, y, 0xb4d2e2); }
  p.flush();
}

const turbineHub = (i: number): { x: number; y: number; r: number } => { const [x, top, s] = TURBINES[i]; return { x, y: Math.round(top - 34 * (s - 0.6)), r: 11 * s }; };

/** Emerald shallows over white sand, with dark reefs showing through. */
function paintSea(ctx: CanvasRenderingContext2D): void {
  const h = 62;
  ditherGradient(ctx, 0, 0, SEA_W, h, [0x1f78b4, 0x2596bf, 0x2fb6c4, 0x5fd2c6, 0x94e6d2, 0xaeeeda], 14);
  const p = new Px(ctx, SEA_W, h);
  for (let y = 3; y < h; y++) for (let x = 0; x < SEA_W; x++) {
    const reef = smooth(x / 38 + y * 0.09) * 0.7 + smooth(x / 11 + y * 0.4 + 90) * 0.3;
    if (y > 9 && y < 40 && reef > 0.66 + Math.abs(y - 22) / 90 && bayer(x, y) < (reef - 0.62) * 6) p.set(x, y, y < 20 ? 0x1c7f9e : 0x3a9c9e, 0.8);
    const row = Math.floor(y / (1 + y / 16));
    if (hash(Math.floor((x + row * 13) / (6 + y / 5)), row) > 0.83 && y % (y < 14 ? 2 : 3) === 0) p.set(x, y, y < 14 ? 0x5fb8d8 : 0xc8f6e6, 0.65);
  }
  for (let x = 0; x < SEA_W; x++) p.set(x, 0, 0x7cc4e0);
  p.flush();
}

export interface Rock { x: number; y: number; w: number; h: number; pool?: boolean; }
/** Basalt outcrops behind the walking lane: base centre x, base y, half-width, height. */
const ROCKS: Rock[] = [
  { x: 168, y: 152, w: 26, h: 17 }, { x: 205, y: 160, w: 15, h: 9 },
  { x: 372, y: 134, w: 20, h: 13 }, { x: 402, y: 140, w: 34, h: 24 }, { x: 446, y: 150, w: 17, h: 11 },
  { x: 610, y: 164, w: 20, h: 11 }, { x: 640, y: 158, w: 12, h: 15 },
  { x: 748, y: 128, w: 15, h: 9 }, { x: 838, y: 150, w: 40, h: 28 }, { x: 886, y: 158, w: 22, h: 14 }, { x: 800, y: 160, w: 14, h: 8 },
  { x: 1046, y: 138, w: 24, h: 15 }, { x: 1086, y: 162, w: 13, h: 9 },
  { x: 1216, y: 156, w: 28, h: 18 }, { x: 1254, y: 162, w: 16, h: 10 }, { x: 1184, y: 142, w: 14, h: 12 },
  { x: 1392, y: 132, w: 18, h: 11 }, { x: 1448, y: 158, w: 18, h: 13 },
  { x: 1580, y: 150, w: 32, h: 22 }, { x: 1620, y: 160, w: 18, h: 12 },
];
interface Pool { x: number; y: number; rx: number; ry: number; }
const POOLS: Pool[] = [{ x: 268, y: 160, rx: 27, ry: 6 }, { x: 520, y: 156, rx: 34, ry: 7 }, { x: 710, y: 160, rx: 22, ry: 5 }, { x: 968, y: 158, rx: 38, ry: 8 }, { x: 1146, y: 160, rx: 20, ry: 5 }, { x: 1330, y: 157, rx: 32, ry: 7 }, { x: 1518, y: 161, rx: 22, ry: 5 }];

const poolIn = (o: Pool, x: number, y: number): number => ((x - o.x) / o.rx) ** 2 + ((y - o.y) / o.ry) ** 2 - 1 - 0.16 * Math.sin(x * 0.33 + o.x) - 0.1 * Math.sin(x * 0.81);

/** The beach itself, from under the shallows down to the dry sand in front. */
function paintSand(ctx: CanvasRenderingContext2D): void {
  const w = BEACH.width, h = H - SAND_TOP;
  const p = new Px(ctx, w, h);
  const put = (x: number, y: number, c: number, a = 1) => p.set(x, y - SAND_TOP, c, a);
  for (let x = 0; x < w; x++) {
    const s = shoreY(x), dry = s + 25 + (smooth(x / 60 + 9) - 0.5) * 12;
    for (let y = SAND_TOP; y < H; y++) {
      const b = bayer(x, y);
      let c: number;
      if (y < dry - 5) c = (y - s) / 24 > b + 0.15 ? 0xd2a96c : 0xc0965f; // wet
      else if (y < dry + 5) c = (y - dry + 5) / 10 > b ? 0xecc682 : 0xd2a96c;
      else { const k = (y - dry) / 78; c = k * 2.2 > b + 0.35 && k < 0.66 ? 0xf6da98 : k > 0.8 + b * 0.3 ? 0xe9c27c : 0xf0cd8a; }
      // Wind and tide ripples, widening toward the viewer.
      const zoom = 1 + (y - 130) / 70, phase = (Math.log(1 + (y - 100) / 34) * 24 + smooth(x / (34 * zoom) + 3) * 2.4 + smooth(x / (90 * zoom) + 60) * 3) % 1;
      const patch = smooth(x / (26 * zoom) + Math.floor(Math.log(1 + (y - 100) / 34) * 24) * 7.3);
      if (y > s + 5 && patch > 0.52) {
        const thin = 0.16 / zoom + 0.09;
        if (phase < thin) c = y < dry ? 0xb0875a : y > 228 ? 0xd0a260 : 0xe0b872;
        else if (phase < thin * 2 && y > dry) c = 0xfdeab8;
      }
      put(x, y, c);
      if (y > dry && hash(x, y) > 0.992) put(x, y, hash(y, x) > 0.5 ? 0xa87c4c : 0xfff6d8); // coral grit
    }
  }
  // Rocks and pools mirror into the wet sand.
  for (const r of ROCKS) for (let y = r.y; y < r.y + r.h * 0.7; y++) for (let x = -r.w; x <= r.w; x++) {
    const f = (y - r.y) / (r.h * 0.7);
    if (Math.abs(x) / r.w < 1 - f * 0.5 && bayer(r.x + x, y) > f + 0.1 && (y % 3 || f < 0.3)) put(r.x + x, y, r.y > 154 ? 0xa67e54 : 0x7c6450, 0.6);
  }
  for (const o of POOLS) for (let y = Math.floor(o.y - o.ry * 1.7); y <= o.y + o.ry * 1.7; y++) for (let x = o.x - o.rx - 8; x <= o.x + o.rx + 8; x++) {
    const d = poolIn(o, x, y);
    if (d > 0.42) continue;
    const below = poolIn(o, x, y - 2);
    if (d > 0) { put(x, y, y < o.y ? 0x9a7450 : 0xf8e2a8); continue; } // lip: shaded at the back, lit in front
    const v = (y - o.y) / o.ry;
    put(x, y, below > 0 ? 0x2f7f92 : v + (bayer(x, y) - 0.5) * 0.7 > 0.25 ? 0xb4ecec : v > -0.4 ? 0x7fd6de : 0x4fb4c6);
  }
  for (const o of POOLS) { // life in the pools: weed, a star, an anemone
    for (let i = 0; i < 5; i++) { const x = o.x - o.rx * 0.6 + i * 3, y = o.y - 1 + (i % 2); put(x, y, 0x2f8a6a); put(x, y - 1, 0x58b07c); }
    const sx = Math.round(o.x + o.rx * 0.45); put(sx - 1, o.y, 0xf07a4a); put(sx, o.y, 0xffa86a); put(sx + 1, o.y, 0xf07a4a); put(sx, o.y - 1, 0xf07a4a); put(sx - 1, o.y + 1, 0xc85038); put(sx + 1, o.y + 1, 0xc85038);
  }
  // Strandline litter: kelp ribbons, shells and coral. Scattered evenly, so it never hints at a find.
  for (let i = 0; i < 46; i++) {
    const x = 30 + i * 37 + Math.floor(hash(i, 1) * 24), y = Math.round(shoreY(x) + 26 + hash(i, 2) * 12);
    if (i % 3 === 0) for (let q = 0; q < 3; q++) for (let k = 0; k < 9 + q * 3; k++) { const yy = y + q + Math.round(Math.sin(k * 0.45 + i + q * 2) * 1.3), xx = x + k - q * 2; put(xx, yy, q === 1 ? 0x8a8c40 : 0x5a5c30); if (k % 5 === 2) put(xx, yy - 1, 0x737a38); put(xx, yy + 1, 0xa87c4c, 0.7); }
  }
  for (let i = 0; i < 120; i++) {
    const x = Math.floor(hash(i, 21) * w), y = 172 + Math.floor(hash(i, 22) * 92), v = hash(i, 23);
    if (v < 0.34) { put(x, y, 0xfffaf0); put(x + 1, y, 0xffe4d4); put(x + 2, y, 0xfffaf0); put(x + 1, y - 1, 0xfffaf0); put(x, y + 1, 0xc09058); put(x + 1, y + 1, 0xc09058); put(x + 2, y + 1, 0xc09058); }
    else if (v < 0.6) { put(x, y, 0x4a4652); put(x + 1, y, 0x6a6670); put(x + 1, y + 1, 0xc09058); put(x, y + 1, 0x2e2b38); }
    else if (v < 0.72) { put(x, y, 0xf4b8a0); put(x + 1, y - 1, 0xffd8c4); put(x + 1, y, 0xd88a78); put(x + 1, y + 1, 0xc09058); }
    else { put(x, y, 0xc99c5c); put(x + 1, y, 0xc99c5c); put(x, y - 1, 0xfdeebc); }
  }
  p.flush();
}

/** One basalt outcrop: blocky columns lit from the upper left, full of pores, weed at the foot. */
function basalt(p: Px, r: Rock): void {
  const top = (x: number) => {
    const d = Math.abs(x) / r.w, col = Math.floor((x + 200) / 6);
    return Math.round(r.h * Math.min(1, (1 - d) * 2.1) * (0.66 + hash(col, r.x) * 0.4) * (d > 0.75 ? 0.75 : 1));
  };
  for (let x = -r.w; x <= r.w; x++) {
    const k = top(x), foot = Math.round(2 * Math.sqrt(Math.max(0, 1 - (x / r.w) ** 2)));
    if (k < 1) continue;
    const l = top(x - 1), rt = top(x + 1), inCol = (((x + 200) % 6) + 6) % 6;
    for (let i = -foot; i <= k; i++) {
      const y = r.y - i, X = r.x + x;
      if (i === k || i > l || i > rt || i === -foot) { p.set(X, y, 0x17151f); continue; } // outline
      const cap = k - i;
      let c = cap <= 2 ? 0x8c8c98 : inCol === 0 ? 0x1f1d29 : inCol < 3 ? 0x4c4a59 : 0x353341;
      if (cap === 1 && inCol < 4) c = 0xb6b8bc;
      if (cap > 2 && hash(X, y) > 0.9) c = 0x191722;
      if (cap > 2 && inCol === 1) c = 0x676574;
      if (i < smooth((r.x + x) / 7) * 7 - 2.5) c = (X + y) % 3 ? 0x4e6a3c : 0x7d9a50;
      p.set(X, y, c);
    }
  }
}

function paintRocks(ctx: CanvasRenderingContext2D): void {
  const w = BEACH.width, p = new Px(ctx, w, 200);
  // Headlands that close the beach at both ends.
  for (const [x, y, hw, hh] of [[-6, 140, 34, 62], [16, 158, 30, 34], [44, 162, 14, 14], [1752, 132, 58, 78], [1716, 146, 34, 48], [1748, 164, 40, 40], [1690, 158, 16, 15]]) basalt(p, { x, y, w: hw, h: hh });
  for (let x = 0; x < w; x++) if (x < 26 || x > 1716) for (let y = 40; y < 160; y++) { // sea grass on the caps
    if (hash(x, 5) > 0.45 && isTop(p, x, y)) { const n = 2 + Math.floor(hash(x, 6) * 4); for (let k = 0; k < n; k++) p.set(x + (k > 2 ? 1 : 0), y - k, k === n - 1 ? 0xb6d870 : 0x5c9a4c); break; }
  }
  [...ROCKS].sort((a, b) => a.y - b.y).forEach((r) => basalt(p, r));
  // A bangsatap: the stone tower islanders stack to turn bad luck away.
  const bx = 566, by = 166;
  const stone = (cx: number, cy: number, rw: number, rh: number) => {
    const tone = Math.floor(hash(cx, cy) * 3), base = [0x4a4857, 0x575563, 0x3e3c4b][tone], hi = [0x807e8c, 0x9a9aa4, 0x6e6c7a][tone];
    for (let y = -rh; y <= rh; y++) for (let x = -rw; x <= rw; x++) {
      const d = (Math.abs(x) / (rw + 0.4)) ** 3 + (Math.abs(y) / (rh + 0.4)) ** 3;
      if (d > 1) continue;
      const edge = Math.abs(x) === rw || Math.abs(y) === rh;
      p.set(cx + x, cy + y, edge ? 0x17151f : y === -rh + 1 && x < rw - 1 ? hi : x > rw * 0.4 || y > rh * 0.4 ? 0x2c2a37 : base);
    }
  };
  let y0 = by;
  for (let i = 0; i < 8; i++) {
    const hw = 16 - i * 1.5, rh = i % 3 === 1 ? 3 : 2;
    for (let x = -hw; x < hw - 1;) { const rw = Math.min(3 + Math.floor(hash(i, x + 30) * 3), Math.ceil((hw - x) / 2)); stone(Math.round(bx + x + rw), y0 - rh + (hash(x, i) > 0.7 ? 1 : 0), Math.max(2, rw), rh); x += rw * 2; }
    y0 -= rh * 2;
  }
  stone(bx, y0 - 2, 4, 3); stone(bx + 1, y0 - 7, 2, 3);
  // A haenyeo's orange float and net, left on the rock while she rests.
  const fx = 856, fy = 119;
  for (let y = -6; y <= 6; y++) for (let x = -7; x <= 7; x++) {
    const d = Math.hypot(x, y * 1.1);
    if (d <= 7.4) p.set(fx + x, fy + y, d > 6.3 ? 0x17151f : x + y < -5 ? 0xffd08a : x + y > 4 ? 0xb8482a : 0xf2813a);
  }
  for (let i = 0; i < 9; i++) for (let j = 0; j < 7; j++) if ((i + j) % 2 === 0 || j === 6) p.set(fx + 5 + i, fy + 1 + j, 0x2c7a6a);
  p.flush();
}
function isTop(p: Px, x: number, y: number): boolean {
  const d = (p as unknown as { img: ImageData; w: number }), at = (yy: number) => d.img.data[(yy * d.w + x) * 4 + 3];
  return at(y) > 0 && at(y - 1) === 0;
}

/** Dark, close-up silhouettes that slide past fastest. */
function paintFront(ctx: CanvasRenderingContext2D, seed: number): void {
  const p = new Px(ctx, 110, 44);
  basalt(p, { x: 46, y: 47, w: 34, h: 17 + seed * 4 });
  basalt(p, { x: 74, y: 48, w: 22, h: 11 });
  for (let i = 0; i < 13; i++) {
    const x = 12 + i * 2.2 + hash(i, seed) * 3, n = 14 + Math.floor(hash(i, seed + 3) * 14), lean = (hash(i, seed + 8) - 0.35) * 12;
    for (let k = 0; k < n; k++) { const xx = x + lean * (k / n) ** 2; p.set(xx, 43 - k, k > n * 0.72 ? 0xb8cc6a : 0x4c8a4c); p.set(xx + 1, 43 - k, 0x2c5e42, k < n * 0.6 ? 1 : 0); }
  }
  p.flush();
}

interface Crab { x: number; home: number; y: number; dir: number; hide: number; pause: number; }
interface Gull { x: number; y: number; vx: number; vy: number; up: boolean; ph: number; }
export interface Hole { x: number; y: number; kind: 'empty' | 'loose' | 'done'; }

export class Beach {
  holes: Hole[] = [];
  private live: Phaser.GameObjects.Graphics; // sea glints and turbine blades
  private film: Phaser.GameObjects.Graphics; // the thin sheet of water and its foam
  private ground: Phaser.GameObjects.Graphics; // footprints and holes
  private animals: Phaser.GameObjects.Graphics;
  private clouds: Phaser.GameObjects.TileSprite;
  private prints: { x: number; y: number; age: number }[] = [];
  private crabs: Crab[];
  private gulls: Gull[];
  private lastPrint = 0;
  private foot = 0;

  constructor(private scene: Phaser.Scene) {
    const img = (key: string, x: number, y: number, depth: number, scroll: number) => scene.add.image(x, y, key).setOrigin(0).setDepth(depth).setScrollFactor(scroll, 1);
    img(bake(scene, 'beach-sky', W, HORIZON + 2, paintSky), 0, 0, 0, 0);
    this.clouds = scene.add.tileSprite(0, 0, W, 70, bake(scene, 'beach-clouds', 760, 70, paintClouds)).setOrigin(0).setDepth(1).setScrollFactor(0);
    img(bake(scene, 'beach-isle', ISLE_W, 100, paintIsle), 0, 0, 2, ISLE_SCROLL);
    img(bake(scene, 'beach-sea', SEA_W, 62, paintSea), 0, HORIZON, 4, SEA_SCROLL);
    this.live = scene.add.graphics().setDepth(5).setScrollFactor(0);
    img(bake(scene, 'beach-sand', BEACH.width, H - SAND_TOP, paintSand), 0, SAND_TOP, 6, 1);
    this.film = scene.add.graphics().setDepth(7);
    img(bake(scene, 'beach-rocks', BEACH.width, 200, paintRocks), 0, 0, 8, 1);
    this.ground = scene.add.graphics().setDepth(9);
    this.animals = scene.add.graphics().setDepth(10);
    [[-46, 0], [330, 1], [760, 0], [1180, 1], [1530, 0], [1960, 1]].forEach(([x, s]) => img(bake(scene, `beach-front-${s}`, 110, 44, (c) => paintFront(c, s)), x, H - 36, 22, FRONT_SCROLL));
    this.crabs = [330, 690, 1010, 1300, 1490].map((x, i) => ({ x, home: x, y: 172 + (i % 3) * 3, dir: i % 2 ? 1 : -1, hide: 0, pause: i * 0.7 }));
    this.gulls = [[300, 148], [322, 152], [906, 142], [1286, 149], [1306, 145]].map(([x, y], i) => ({ x, y, vx: 0, vy: 0, up: false, ph: i * 1.3 }));
  }

  /** Leave footprints as the walker moves. */
  step(x: number, face: number): void {
    if (Math.abs(x - this.lastPrint) < 7) return;
    this.lastPrint = x;
    this.foot ^= 1;
    this.prints.push({ x: Math.round(x - face * 3), y: LANE_Y - 1 + this.foot * 3, age: 0 });
    if (this.prints.length > 90) this.prints.shift();
  }

  update(t: number, dt: number, walkerX: number, still: boolean): void {
    const cam = this.scene.cameras.main.scrollX;
    this.clouds.tilePositionX = cam * 0.05 + t * 1.6;
    this.paintLive(t, cam);
    this.paintFilm(still ? t * 0.5 : t, cam);
    this.paintGround(dt, cam);
    this.paintAnimals(t, dt, walkerX, cam);
  }

  private paintLive(t: number, cam: number): void {
    const g = this.live.clear();
    for (let i = 0; i < 70; i++) { // sun glints
      const d = hash(i, 11), y = HORIZON + 2 + Math.floor(d * d * 34);
      const x = (((hash(i, 12) * 1400 - cam * SEA_SCROLL) % 520) + 520) % 520 - 20;
      const v = Math.sin(t * (1.4 + hash(i, 13)) + i * 2.1);
      if (v > 0.35) g.fillStyle(0xffffff, v > 0.8 ? 0.95 : 0.55).fillRect(Math.round(x), y, v > 0.8 ? 3 + Math.floor(d * 4) : 2, 1);
    }
    TURBINES.forEach((_, i) => {
      const h = turbineHub(i), x = Math.round(h.x - cam * ISLE_SCROLL);
      for (let b = 0; b < 3; b++) {
        const a = t * (0.8 + i * 0.07) + i + (b * Math.PI * 2) / 3;
        for (let k = 1; k <= h.r; k++) g.fillStyle(k > h.r * 0.8 ? 0xe8604a : 0xffffff, 1).fillRect(Math.round(x + Math.cos(a) * k), Math.round(h.y + Math.sin(a) * k), 1, 1);
      }
      g.fillStyle(0xb4d2e2, 1).fillRect(x, h.y, 2, 1);
    });
    // A little white fishing boat puttering along the horizon.
    const bx = Math.round(((t * 3 + 330) % 640) - 60 - cam * 0.16), by = HORIZON + 7;
    g.fillStyle(0x17395a, 1).fillRect(bx, by, 17, 3).fillStyle(0xffffff, 1).fillRect(bx - 1, by - 1, 19, 1).fillRect(bx + 4, by - 6, 6, 5).fillStyle(0xe4553e, 1).fillRect(bx + 4, by - 7, 6, 1).fillStyle(0x4c90b8, 1).fillRect(bx + 8, by - 5, 1, 2);
    g.fillStyle(0xe8fbf6, 0.8).fillRect(bx - 9 - (Math.floor(t * 3) % 3), by + 3, 24, 1);
  }

  private paintFilm(t: number, cam: number): void {
    const g = this.film.clear();
    const x0 = Math.floor(cam / 2) * 2 - 2;
    const breath = (o: number) => Math.sin(t * 0.72 + o) * 6.5;
    for (let x = x0; x < x0 + W + 6; x += 2) {
      const base = shoreY(x), wob = Math.sin(x * 0.05 + t * 1.1) * 1.4 + Math.sin(x * 0.021 - t * 0.5) * 2;
      const edge = Math.round(base + breath(x * 0.004) + wob);
      const high = Math.round(base + Math.max(breath(x * 0.004), breath(x * 0.004 - 1.1)) + 3 + Math.sin(x * 0.03) * 1.5);
      // Mirror-wet sand the last wave left behind, then the film, thinner toward its edge.
      if (high > edge) g.fillStyle(0xbfe6ea, 0.34).fillRect(x, edge, 2, high - edge);
      g.fillStyle(0xfff4d0, 0.35).fillRect(x, high, 2, 1);
      const seg = [[SAND_TOP, 0xaeeeda, 1], [SAND_TOP + 5, 0x9fe8d8, 0.9], [SAND_TOP + 11, 0x98e4d6, 0.76], [SAND_TOP + 17, 0xa4e8da, 0.6]] as const;
      seg.forEach(([y, c, a], i) => { const y1 = i < 3 ? seg[i + 1][0] : edge; const yy = Math.min(edge, y1); if (yy > y) g.fillStyle(c, a).fillRect(x, y, 2, yy - y); });
      // Foam: a solid lip, lace behind it, a thin shadow in front.
      const lace = hash(Math.floor(x / 4), Math.floor(t * 1.5 + x / 60));
      g.fillStyle(0xffffff, 1).fillRect(x, edge - 1, 2, lace > 0.35 ? 2 : 1);
      if (lace > 0.55) g.fillStyle(0xffffff, 0.85).fillRect(x, edge - 4 - Math.floor(lace * 3), 2, 1);
      g.fillStyle(0x8f6d48, 0.4).fillRect(x, edge + 1, 2, 1);
      // Two low waves rolling in, one behind the other, fading as they reach the lip.
      for (const o of [0, 0.5]) {
        const f = (t * 0.115 + o) % 1, wy = Math.round(98 + (edge - 100) * f + Math.sin(x * 0.034 + o * 9) * 1.8);
        const a = Math.min(1, f * 4) * Math.min(1, (1 - f) * 3), broken = hash(Math.floor(x / 9), Math.floor(o * 7 + 3)) > 0.24 + (1 - f) * 0.4;
        if (wy < edge - 3) { g.fillStyle(0x5cc8c0, 0.55 * a).fillRect(x, wy + 1, 2, 2); if (broken) g.fillStyle(0xffffff, a).fillRect(x, wy, 2, f > 0.4 ? 2 : 1); }
      }
    }
    for (const r of ROCKS) { // foam collars on rocks the water reaches
      if (r.x + r.w < cam || r.x - r.w > cam + W || r.y > 144) continue;
      const lap = Math.round(Math.sin(t * 0.9 + r.x) * 1.5);
      for (let x = -r.w - 2; x < r.w + 2; x += 2) if (hash(x, r.x + Math.floor(t * 2)) > 0.25) g.fillStyle(0xffffff, 0.9).fillRect(r.x + x, r.y + 3 + lap - Math.round(Math.abs(x) / r.w * 3), 2, 1);
    }
    for (const o of POOLS) { // sky light sliding across the pools
      const k = Math.sin(t * 0.8 + o.x) * o.rx * 0.35;
      g.fillStyle(0xffffff, 0.85).fillRect(Math.round(o.x + k - 5), o.y + 1, 7, 1).fillRect(Math.round(o.x + k + 4), o.y + 2, 4, 1).fillRect(Math.round(o.x - k * 0.6 - 9), o.y - 1, 4, 1);
    }
  }

  private paintGround(dt: number, cam: number): void {
    const g = this.ground.clear();
    for (const f of this.prints) {
      f.age += dt;
      if (f.x < cam - 6 || f.x > cam + W + 6) continue;
      const a = Math.max(0, 1 - f.age / 40);
      g.fillStyle(0xb88a50, 0.85 * a).fillRect(f.x, f.y, 4, 2).fillStyle(0x94693e, 0.7 * a).fillRect(f.x, f.y, 3, 1).fillStyle(0xfdeebc, 0.8 * a).fillRect(f.x, f.y + 2, 4, 1);
    }
    for (const o of this.holes) {
      const r = o.kind === 'loose' ? 8 : 11;
      const at = (y: number, x0: number, w: number, c: number) => g.fillStyle(c, 1).fillRect(o.x + x0, o.y + y, w, 1);
      // Spoil heaped behind and to the sides, a dark mouth, a lit front lip.
      for (let x = -r - 3; x <= r + 3; x++) {
        const q = x / (r + 3), hgt = Math.round((2.4 + hash(x, o.x) * 2.6) * Math.sqrt(1 - q * q * 0.9));
        for (let k = 0; k < hgt; k++) at(-3 - k, x, 1, k === hgt - 1 ? 0xfdeebc : k === 0 ? 0xb98a50 : 0xdcb26c);
      }
      ([[-3, r - 4, 0x3e2a26], [-2, r - 2, 0x3e2a26], [-1, r - 1, 0x4c342a], [0, r, 0x5e4230], [1, r, 0x745236], [2, r - 1, 0x8e6840], [3, r - 3, 0xa87e4c]] as const).forEach(([y, hw, c]) => {
        at(y, -hw - 2, 2, 0xcfa062); at(y, hw, 2, 0xf6da98); at(y, -hw, hw * 2, c);
      });
      at(4, -r + 2, r * 2 - 4, 0xfdeebc); at(5, -r + 4, r * 2 - 8, 0xdcb26c);
      if (o.kind === 'loose') { at(1, -1, 3, 0xffe28a); at(0, 0, 1, 0xffffff); }
    }
  }

  private paintAnimals(t: number, dt: number, walkerX: number, cam: number): void {
    const g = this.animals.clear();
    const px = (x: number, y: number, w: number, h: number, c: number) => g.fillStyle(c, 1).fillRect(Math.round(x), Math.round(y), w, h);
    for (const c of this.crabs) { // ghost crabs: scuttle, stop, bolt down the burrow when you come close
      const near = Math.abs(walkerX - c.home) < 46;
      px(c.home - 3, c.y + 3, 6, 2, 0x6a4830); px(c.home - 4, c.y + 5, 8, 1, 0xfdeebc);
      if (near) c.x += Math.sign(c.home - c.x) * Math.min(Math.abs(c.home - c.x), 90 * dt);
      c.hide = Math.max(0, Math.min(1, c.hide + (near && Math.abs(c.x - c.home) < 2 ? 5 : -0.8) * dt));
      if (c.hide > 0.5) { px(c.home - 2, c.y + 1, 1, 2, 0x17151f); px(c.home + 1, c.y + 1, 1, 2, 0x17151f); continue; }
      if (!near) {
        c.pause -= dt;
        if (c.pause < -0.8) { c.pause = 0.6 + hash(t, c.home) * 1.8; c.dir = c.x > c.home + 16 ? -1 : c.x < c.home - 16 ? 1 : hash(t, 2) > 0.5 ? 1 : -1; }
        if (c.pause < 0) c.x += c.dir * 34 * dt;
      }
      if (c.x < cam - 10 || c.x > cam + W + 10) continue;
      const x = Math.round(c.x), y = c.y, moving = near || c.pause < 0, leg = moving && Math.floor(t * 14) % 2 ? 1 : 0;
      px(x - 5, y + 3 + leg, 2, 1, 0x3a2430); px(x + 4, y + 3 + (1 - leg), 2, 1, 0x3a2430); px(x - 6, y + 4, 1, 1, 0x3a2430); px(x + 6, y + 4, 1, 1, 0x3a2430);
      px(x - 4, y - 1, 9, 5, 0x3a2430); px(x - 5, y, 11, 3, 0x3a2430); px(x - 3, y, 7, 3, 0xee9a62); px(x - 4, y + 1, 9, 1, 0xee9a62); px(x - 3, y, 5, 1, 0xffd0a0); px(x - 2, y + 2, 6, 1, 0xb85c44);
      px(x - 2, y - 3, 1, 2, 0xb85c44); px(x + 2, y - 3, 1, 2, 0xb85c44); px(x - 2, y - 3, 1, 1, 0x17151f); px(x + 2, y - 3, 1, 1, 0x17151f);
      px(x - 8, y - 2, 4, 4, 0x3a2430); px(x - 7, y - 1, 2, 2, 0xffd0a0); px(x + 6, y, 3, 3, 0x3a2430); px(x + 6, y + 1, 2, 1, 0xee9a62);
    }
    for (const b of this.gulls) { // gulls on the wet sand, up and away as you pass
      if (!b.up && Math.abs(walkerX - b.x) < 62) { b.up = true; b.vx = (b.x > walkerX ? 1 : -1) * (46 + b.ph * 6); b.vy = -34 - b.ph * 3; }
      if (b.up) { b.x += b.vx * dt; b.y += b.vy * dt; b.vy -= dt * 6; }
      if (b.y < -20 || b.x < cam - 20 || b.x > cam + W + 20) continue;
      const x = Math.round(b.x), y = Math.round(b.y), d = b.vx < 0 ? -1 : 1;
      if (b.up) {
        const f = Math.floor(t * 9 + b.ph) % 4, w = [-5, -2, 3, -2][f];
        for (const s of [-1, 1]) for (let k = 1; k < 9; k++) px(x + s * k, y + Math.round((w * k) / 8 - Math.sin((k / 8) * Math.PI) * 1.5), 1, k < 6 ? 2 : 1, k > 6 ? 0x3a4250 : k < 4 ? 0xffffff : 0xb8c8d4);
        px(x - 2, y, 5, 2, 0xffffff); px(x + d * 3, y, 2, 1, 0xf0a830);
      } else {
        const peck = Math.sin(t * 0.9 + b.ph * 2) > 0.82 ? 3 : 0;
        px(x - 5, y - 6, 10, 5, 0x2c3442); px(x - 4, y - 6, 8, 4, 0xffffff); px(x - 5, y - 6, 6, 2, 0xa4b6c4); px(x - 7, y - 5, 3, 1, 0x2c3442);
        px(x + 2, y - 10 + peck, 5, 5, 0x2c3442); px(x + 3, y - 9 + peck, 3, 4, 0xffffff); px(x + 5, y - 8 + peck, 1, 1, 0x17151f); px(x + 6, y - 7 + peck, 3, 1, 0xf0a830);
        px(x - 1, y - 1, 1, 3, 0xe8904a); px(x + 2, y - 1, 1, 3, 0xe8904a); px(x - 4, y + 2, 9, 1, 0x9a744e);
      }
    }
  }
}
