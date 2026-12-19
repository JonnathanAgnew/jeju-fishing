// Florida Lake title backdrop (v0.3 Pass 2): a golden-hour lake with a bald cypress and sabal palm
// treeline, rippling reflections, and little fishing boats whose anglers cast on staggered timers.
// Everything is procedural pixel art in 480x270 world units (drawn at 2x by the camera). Textures are
// built once on first use (guarded by textures.exists) and the animation runs on delta time.
import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH } from '../../config/gameConfig';
import { RGB, bayer, ditherGradient, fromRows, lerpRGB, rgb } from '../art';

const W = GAME_WIDTH;
const H = GAME_HEIGHT;
/** Shoreline: sky above, lake below. */
export const LAKE_HORIZON = 150;
const HZ = LAKE_HORIZON;
const SUN_X = 318;
const SUN_Y = HZ - 9;

// Golden-hour palette: blue zenith warming to apricot and gold at the treeline.
const SKY = [0x2b65a8, 0x3f80c4, 0x6fa8da, 0xa9cbe2, 0xe6d3b8, 0xf8c784, 0xffb860];
const LAKE = [0xf7bf72, 0xe9bc8c, 0x9fbfd2, 0x5f97c6, 0x3a76aa, 0x2a5d8f];
const TREE = 0x1b322c;
const TREE_MID = 0x24403a;
const TREE_RIM = 0xc9935a;
const MOSS = 0x7d9486;
const HAZE = 0x8ea6b4;

// Small seeded RNG so the scene is identical every visit.
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A direct-pixel buffer over a canvas region, so the art stays perfectly crisp. */
class Pix {
  img: ImageData;
  constructor(private ctx: CanvasRenderingContext2D, public w: number, public h: number) {
    this.img = ctx.getImageData(0, 0, w, h);
  }
  get(x: number, y: number): RGB {
    const i = (y * this.w + x) * 4;
    return [this.img.data[i], this.img.data[i + 1], this.img.data[i + 2]];
  }
  set(x: number, y: number, c: RGB | number) {
    x = Math.round(x); y = Math.round(y);
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const v = typeof c === 'number' ? rgb(c) : c;
    const i = (y * this.w + x) * 4;
    this.img.data[i] = v[0]; this.img.data[i + 1] = v[1]; this.img.data[i + 2] = v[2]; this.img.data[i + 3] = 255;
  }
  blend(x: number, y: number, c: number, t: number) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    this.set(x, y, lerpRGB(this.get(x, y), rgb(c), t));
  }
  flush() { this.ctx.putImageData(this.img, 0, 0); }
}

// ---------- the static backdrop ----------

function makeBackdrop(scene: Phaser.Scene): void {
  const tex = scene.textures.createCanvas('lake-bg', W, H)!;
  const ctx = tex.getContext();
  ditherGradient(ctx, 0, 0, W, HZ, SKY, 18);
  ditherGradient(ctx, 0, HZ, W, H - HZ, LAKE, 14);
  const p = new Pix(ctx, W, H);
  const r = rng(1987);

  // Sun glow: a dithered halo, then the disc sitting low on the treeline.
  for (let y = SUN_Y - 60; y < HZ; y++) for (let x = SUN_X - 90; x < SUN_X + 90; x++) {
    const d = Math.hypot((x - SUN_X) * 0.8, y - SUN_Y);
    const t = Math.max(0, 1 - d / 70);
    if (t * t * 0.9 > bayer(x, y)) p.blend(x, y, 0xffe2a0, 0.45);
  }
  for (let y = -15; y <= 15; y++) for (let x = -15; x <= 15; x++) {
    const d = x * x + y * y;
    if (d <= 225) p.set(SUN_X + x, SUN_Y + y, d < 150 ? 0xfff6d6 : d < 196 ? 0xffe7a2 : 0xffd27a);
  }

  // Long golden strata clouds, lit from below by the low sun; kept clear of the title.
  const clouds: [number, number, number, number][] = [
    [60, 108, 80, 5], [190, 118, 56, 3], [392, 102, 96, 6], [262, 128, 44, 2], [456, 124, 40, 3], [34, 42, 54, 4], [420, 56, 44, 3],
  ];
  for (const [cx, cy, cw, ch] of clouds) {
    // Puffs on a flat base: a small mask, then shade it (white tops, peach body, gold underside).
    const puffs: [number, number, number][] = [];
    const n = Math.max(3, Math.round(cw / 11));
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5) / n;
      const env = Math.sin(Math.PI * u);
      puffs.push([cx - cw / 2 + u * cw + (r() - 0.5) * 6, cy, 2 + (ch + 2) * env * (0.6 + r() * 0.5)]);
    }
    const inside = (x: number, y: number) => y <= cy && puffs.some(([px, py, pr]) => ((x - px) ** 2) / ((pr * 1.7) ** 2) + ((y - py) ** 2) / (pr * pr) <= 1);
    for (let y = cy - ch * 2 - 6; y <= cy; y++) for (let x = Math.round(cx - cw / 2 - 8); x < cx + cw / 2 + 8; x++) {
      if (!inside(x, y)) continue;
      const above = inside(x, y - 1), above2 = inside(x, y - 2);
      const fromBase = cy - y;
      let col = 0xf3ddd2;
      if (fromBase === 0) col = 0xf2a865;
      else if (fromBase === 1) col = 0xf8c48c;
      else if (!above) col = 0xfff8f0;
      else if (!above2) col = bayer(x, y) < 0.5 ? 0xfff8f0 : 0xf3ddd2;
      else if (x > cx + cw * 0.2 && bayer(x, y) < 0.3) col = 0xe7cfc8;
      p.set(x, y, col);
    }
  }

  // Far shore haze: soft blue cypress domes on the far side of the lake.
  for (let x = 0; x < W; x++) {
    const h = Math.round(7 + 3 * Math.sin(x * 0.07) + 2 * Math.sin(x * 0.19 + 1) + 2 * Math.max(0, Math.sin(x * 0.43)));
    for (let k = 0; k < h; k++) p.blend(x, HZ - 1 - k, HAZE, k === h - 1 ? 0.6 : 0.85);
  }

  // Near treeline mask: bald cypress, sabal palms and low scrub.
  const mask: number[] = new Array(W * HZ).fill(0); // 0 empty, 1 foliage, 2 trunk, 3 moss
  const put = (x: number, y: number, v: number) => {
    x = Math.round(x); y = Math.round(y);
    if (x >= 0 && x < W && y >= 0 && y < HZ && (mask[y * W + x] === 0 || v !== 3)) mask[y * W + x] = v;
  };
  const blob = (cx: number, cy: number, rw: number, rh: number) => {
    for (let y = -rh; y <= rh; y++) for (let x = -rw; x <= rw; x++) {
      const e = (x * x) / (rw * rw) + (y * y) / (rh * rh);
      if (e <= 1 - (r() < 0.25 && e > 0.7 ? 0.3 : 0)) put(cx + x, cy + y, 1);
    }
  };
  // Scrub along the whole shore, dipping low under the sun.
  for (let x = 0; x < W; x++) {
    const nearSun = Math.abs(x - SUN_X) < 26 ? 0.45 : 1;
    const h = Math.round((4 + 3 * Math.sin(x * 0.21) + 2 * Math.sin(x * 0.57 + 2) + 2) * nearSun) + 1;
    for (let k = 0; k < h; k++) put(x, HZ - 1 - k, 1);
  }
  // Hammock canopy: rounded live-oak and wax-myrtle masses between the tall trees.
  for (let x = 4; x < W; x += 6 + Math.floor(r() * 7)) {
    if (Math.abs(x - SUN_X) < 30) continue;
    blob(x, HZ - 6, 5 + Math.floor(r() * 5), 4 + Math.floor(r() * 6));
  }
  const cypress = (x0: number, hgt: number) => {
    const base = HZ - 1;
    const top = base - hgt;
    // Buttressed trunk flaring at the waterline.
    for (let y = top + 6; y <= base; y++) {
      const fromBase = base - y;
      const half = 1 + (fromBase < 7 ? Math.round((7 - fromBase) * 0.6) : 0);
      for (let x = -half; x <= half; x++) put(x0 + x, y, 2);
    }
    // Flat-topped crown in ragged tiers with short branches, moss hanging below each tier.
    const tiers = 3 + Math.floor(r() * 2);
    for (let i = 0; i < tiers; i++) {
      const ty = top + 3 + i * Math.round(hgt * 0.16);
      const side = i % 2 === 0 ? -1 : 1;
      const reach = 4 + Math.round(r() * 6) - i;
      for (let k = 0; k < reach; k++) put(x0 + side * k, ty + 1 + Math.round(k * 0.2), 2);
      blob(x0 + side * reach, ty, 5 + Math.round(r() * 3), 2 + Math.round(r()));
      blob(x0 - side * 2, ty - 1, 4 + Math.round(r() * 3), 2);
      for (let k = -5; k <= 5; k += 2) {
        if (r() < 0.55) continue;
        const len = 2 + Math.round(r() * 5);
        for (let j = 1; j <= len; j++) put(x0 + side * reach + k, ty + 2 + j, 3);
      }
    }
    blob(x0, top + 1, 7, 2); // the flat crown
  };
  const palm = (x0: number, hgt: number, lean: number) => {
    const base = HZ - 1;
    let tx = x0, ty = base - hgt;
    for (let y = base; y >= base - hgt; y--) {
      const t = (base - y) / hgt;
      const x = x0 + Math.round(lean * t * t);
      put(x, y, 2);
      if (t < 0.15) put(x + 1, y, 2);
      tx = x; ty = y;
    }
    // Fan crown: fronds radiating out and drooping at the tips, a dark boot of old fronds below.
    const fronds = [-170, -150, -128, -105, -80, -55, -32, -10, 12, 168, 192];
    for (const deg of fronds) {
      const a = (deg * Math.PI) / 180;
      const len = 7 + Math.round(r() * 3);
      for (let k = 1; k <= len; k++) {
        const droop = Math.max(0, k - len * 0.55) * 0.5;
        put(tx + Math.cos(a) * k, ty + Math.sin(a) * k + droop, 1);
        if (k > 2 && k < len - 1) put(tx + Math.cos(a) * k, ty + Math.sin(a) * k + droop + 1, 1);
      }
    }
    for (let y = 0; y < 4; y++) for (let x = -1; x <= 1; x++) put(tx + x, ty + 1 + y, 1);
  };
  // Layout: tall trees frame the edges, a gap of low scrub lets the sun sit on the shore.
  cypress(12, 50); palm(34, 42, 3); palm(44, 34, -2); cypress(72, 38); palm(98, 52, -4); cypress(124, 46); palm(146, 32, 2);
  cypress(178, 54); palm(196, 30, -2); cypress(214, 34); palm(234, 48, 4); palm(248, 40, -3); cypress(274, 40); palm(293, 28, 3);
  palm(346, 34, -3); cypress(366, 48); palm(392, 54, 4); palm(404, 40, -2); cypress(428, 38); palm(450, 46, -2); cypress(472, 52);

  // Colour the mask: dark backlit trees, warm rim light on edges that face the sky.
  const at = (x: number, y: number) => (x < 0 || x >= W || y < 0 || y >= HZ ? 0 : mask[y * W + x]);
  for (let y = 0; y < HZ; y++) for (let x = 0; x < W; x++) {
    const v = at(x, y);
    if (!v) continue;
    if (v === 3) { p.set(x, y, bayer(x, y) < 0.5 ? MOSS : lerpRGB(rgb(MOSS), rgb(0xd8b48a), 0.2)); continue; }
    const sunward = x < SUN_X ? 1 : -1;
    const edge = !at(x, y - 1) || !at(x + sunward, y);
    const near = Math.abs(x - SUN_X) < 120;
    if (edge && (near || !at(x, y - 1))) p.set(x, y, near ? TREE_RIM : 0x6f6a4e);
    else p.set(x, y, v === 2 ? 0x1a2a26 : (bayer(x, y) < 0.18 ? TREE_MID : TREE));
  }

  // Lake: treeline reflection with ripple displacement, broken into rows that fade with distance.
  for (let y = HZ; y < HZ + 52; y++) {
    const d = y - HZ;
    const sy = HZ - 1 - Math.round(d * 0.95);
    if (sy < 0) break;
    const wob = Math.round(Math.sin(y * 0.9) * (0.6 + d * 0.03) + Math.sin(y * 0.33 + 1) * (d * 0.04));
    const fade = Math.max(0, 1 - d / 52);
    if (d % 5 === 4 && d > 8 && bayer(d, 0) < 0.6) continue; // ripple gaps
    for (let x = 0; x < W; x++) {
      const v = at(x - wob, sy);
      const far = sy < HZ && sy >= 0 && x - wob >= 0 && x - wob < W && !v && d < 12 && (HZ - 1 - sy) < 10;
      if (v) p.blend(x, y, v === 3 ? 0x40564e : 0x1e3438, 0.72 * fade + 0.1);
      else if (far) p.blend(x, y, HAZE, 0.35);
    }
  }
  // Shoreline lip and cypress knees poking out of the shallows.
  for (let x = 0; x < W; x++) p.blend(x, HZ, 0x1e3438, 0.85);
  for (let i = 0; i < 40; i++) {
    const kx = Math.floor(r() * W);
    if (Math.abs(kx - SUN_X) < 20) continue;
    const kh = 1 + Math.floor(r() * 3);
    for (let k = 0; k < kh; k++) { p.set(kx, HZ + 1 - k, TREE); if (k === 0) p.set(kx + 1, HZ + 1, TREE); }
    p.blend(kx, HZ + 2, 0x1e3438, 0.5);
  }

  // Sun path on the water: a column of broken golden streaks that widens toward the viewer.
  for (let y = HZ + 1; y < H; y++) {
    const d = y - HZ;
    const half = 3 + d * 0.16;
    if (d % 2 === 1 && d > 10) continue;
    for (let x = Math.floor(SUN_X - half * 1.8); x < SUN_X + half * 1.8; x++) {
      const u = Math.abs(x - SUN_X) / (half * 1.8);
      const t = (1 - u) * (1 - d / (H - HZ) * 0.6);
      if (t * 0.9 > bayer(x * 2 + y, y)) p.blend(x, y, d < 30 ? 0xfff0c0 : 0xffd98c, d < 30 ? 0.85 : 0.6);
    }
  }

  // Foreground lily pads (one in bloom) scattered across the shallows.
  const pads: [number, number, number][] = [[64, 244, 7], [92, 256, 9], [128, 236, 6], [26, 226, 6], [196, 262, 8], [160, 250, 5], [430, 206, 5], [452, 214, 4]];
  pads.forEach(([cx, cy, rw], i) => {
    const rh = Math.max(2, Math.round(rw * 0.38));
    for (let y = -rh; y <= rh; y++) for (let x = -rw; x <= rw; x++) {
      const e = (x * x) / (rw * rw) + (y * y) / (rh * rh);
      if (e > 1) continue;
      if (x > 0 && Math.abs(y) <= x * 0.25 && y >= 0) continue; // the notch
      const edge = e > 0.62;
      p.set(cx + x, cy + y, y < 0 && !edge ? 0x5f9a4c : edge && y > 0 ? 0x234a33 : 0x3f7a44);
    }
    p.blend(cx - rw + 1, cy + rh, 0x234a33, 0.6);
    if (i === 1 || i === 6) {
      const fx = cx - 2, fy = cy - rh - 1;
      [[0, 0, 0xfff4f6], [-1, 0, 0xf4b8c8], [1, 0, 0xf4b8c8], [0, -1, 0xffe4ec], [-1, -1, 0xf4b8c8], [1, -1, 0xf4b8c8], [0, -2, 0xfff4f6]]
        .forEach(([dx, dy, c]) => p.set(fx + dx, fy + dy, c));
      p.set(fx, fy + 1, 0xf2c230);
    }
  });
  p.flush();
  tex.refresh();
}

/** Sawgrass and cattails for the bottom-left corner, drawn as their own layer over the water. */
function makeReeds(scene: Phaser.Scene): void {
  const RW = 56, RH = 48;
  const tex = scene.textures.createCanvas('lake-reeds', RW, RH)!;
  const ctx = tex.getContext();
  const p = new Pix(ctx, RW, RH);
  p.img.data.fill(0);
  const r = rng(77);
  for (let i = 0; i < 34; i++) {
    const bx = Math.floor(r() * 46);
    const len = 14 + Math.floor(r() * (bx < 24 ? 32 : 18));
    const lean = (r() - 0.35) * 0.6;
    const col = r() < 0.5 ? 0x2c5a3a : 0x3d6e42;
    for (let k = 0; k < len; k++) {
      const x = bx + Math.round(lean * k + (k / len) * (k / len) * lean * 10);
      const y = RH - 1 - k;
      p.set(x, y, k > len - 4 ? 0x7fa85a : col);
    }
  }
  // Cattails: brown heads on tall stems.
  for (const [cx, hgt] of [[10, 40], [18, 34], [31, 44], [40, 30]] as [number, number][]) {
    for (let k = 0; k < hgt; k++) p.set(cx, RH - 1 - k, 0x3d6e42);
    for (let k = 0; k < 6; k++) { p.set(cx, RH - hgt + 3 + k, k === 0 ? 0x8a6038 : 0x5e3c22); p.set(cx + 1, RH - hgt + 3 + k, k < 2 ? 0x8a6038 : 0x6b4a2a); }
    p.set(cx, RH - hgt + 1, 0x3d6e42); p.set(cx, RH - hgt + 2, 0x3d6e42);
  }
  p.flush();
  tex.refresh();
}

function makeEgret(scene: Phaser.Scene): void {
  const pal = { w: 0xf7faf6, s: 0xc3d2dc, y: 0xf2c230, k: 0x23303a };
  fromRows(scene, 'lake-egret-0', [
    'yyw.......', '..ww......', '...w......', '...w......', '...ww.....', '....w.....', '....ww....',
    '...wwwww..', '..wwwwwwww', '..swwwwwws', '...sswwss.', '.....ss...', '.....k.k..', '.....k.k..', '.....k.k..', '.....k.k..',
  ], pal);
  fromRows(scene, 'lake-egret-1', [
    '..........', '..........', '..........', '..........', '..........', '..........', '...ww.....',
    '..wwwwww..', 'yywwwwwwww', '..swwwwwws', '...sswwss.', '.....ss...', '.....k.k..', '.....k.k..', '.....k.k..', '.....k.k..',
  ], pal);
}

// ---------- boats ----------

interface AnglerDef { at: number; dir: 1 | -1; shirt: number; hat: number; }
interface BoatDef {
  key: string; L: number; x: number; y: number; flip: boolean;
  hull: number; trim: number; stripe?: number; motor: boolean; anglers: AnglerDef[]; haze: number;
  drift: number; // horizontal sway amplitude in px
}

const BOATS: BoatDef[] = [
  { key: 'lake-boat-a', L: 12, x: 198, y: 159, flip: false, hull: 0xb8b0a0, trim: 0xe8e0d0, motor: true, haze: 0.45, drift: 3,
    anglers: [{ at: 0.45, dir: 1, shirt: 0xd86a50, hat: 0xe8dcc0 }] },
  { key: 'lake-boat-b', L: 18, x: 404, y: 166, flip: true, hull: 0x5f8fae, trim: 0xe4eef0, motor: true, haze: 0.3, drift: 4,
    anglers: [{ at: 0.45, dir: -1, shirt: 0xf2c84a, hat: 0x3a6a5a }] },
  { key: 'lake-boat-c', L: 30, x: 286, y: 186, flip: false, hull: 0x2f7a6e, trim: 0xf0ece0, stripe: 0xf2b632, motor: true, haze: 0.12, drift: 5,
    anglers: [{ at: 0.42, dir: 1, shirt: 0xf4f0e6, hat: 0xc84a3a }] },
  { key: 'lake-boat-d', L: 46, x: 344, y: 228, flip: true, hull: 0xd8463a, trim: 0xf6f2ea, stripe: 0x14a3b8, motor: true, haze: 0, drift: 3,
    anglers: [{ at: 0.3, dir: 1, shirt: 0x14a3b8, hat: 0xf6f2ea }, { at: 0.68, dir: -1, shirt: 0xf2b632, hat: 0x2a4a6a }] },
];

interface BoatGeom { w: number; h: number; hullTop: number; bottom: number; hands: { x: number; y: number }[]; }
/** Boat geometry survives scene restarts alongside the textures. */
const geomCache = new Map<string, BoatGeom>();

/** Draws a little bass/jon boat with seated anglers; returns geometry (unflipped texture coords). */
function makeBoat(scene: Phaser.Scene, d: BoatDef): BoatGeom {
  const L = d.L;
  const hullH = Math.max(2, Math.round(L / 7));
  const anglerH = Math.max(4, Math.round(L / 4));
  const mw = d.motor ? (L >= 20 ? 3 : 1) : 0;
  const w = L + mw + 2;
  const h = anglerH + hullH + 2;
  const y0 = anglerH + 1;
  const grid: (number | null)[][] = Array.from({ length: h }, () => Array(w).fill(null));
  const haze = (c: number) => { const v = lerpRGB(rgb(c), rgb(HAZE), d.haze); return (v[0] << 16) | (v[1] << 8) | v[2]; };
  const set = (x: number, y: number, c: number) => { if (x >= 0 && y >= 0 && x < w && y < h) grid[y][x] = haze(c); };
  const sx = mw + 1;
  const dark = lerpRGB(rgb(d.hull), [16, 24, 40], 0.35);
  const hullDark = (dark[0] << 16) | (dark[1] << 8) | dark[2];
  for (let row = 0; row < hullH; row++) {
    const xs = sx + (row === hullH - 1 ? 1 : 0);
    const xe = sx + L - 1 - Math.round(row * (L >= 20 ? 2 : 1.4));
    for (let x = xs; x <= xe; x++) {
      let c = row === 0 ? d.trim : row === hullH - 1 ? hullDark : d.hull;
      if (d.stripe !== undefined && row === 1 && hullH >= 4) c = d.stripe;
      set(x, y0 + row, c);
    }
  }
  // Raised bow deck.
  const bowLen = Math.max(2, Math.round(L * 0.18));
  for (let x = sx + L - bowLen - 1; x < sx + L - 1; x++) set(x, y0 - 1, d.trim);
  // Outboard motor on the transom.
  if (d.motor) {
    if (L >= 20) {
      for (let y = y0 - 3; y <= y0 + hullH; y++) for (let x = 0; x < mw; x++) set(x + 1, y, y < y0 ? 0x2a2e38 : 0x3a404c);
      set(1, y0 - 3, 0x5a6270); set(2, y0 - 3, 0x5a6270);
    } else {
      set(0, y0 - 1, 0x2a2e38); set(0, y0, 0x2a2e38); set(0, y0 + 1, 0x3a404c);
    }
  }
  // Anglers: seated torso, head, hat (with a brim on the bigger boats).
  const hands: { x: number; y: number }[] = [];
  const skin = 0xe2a878;
  for (const a of d.anglers) {
    const ax = sx + Math.round(a.at * L);
    const bw = Math.max(1, Math.round(L / 15));
    const bodyH = Math.max(2, Math.round(anglerH * 0.5));
    const hs = Math.max(1, Math.round(L / 18));
    for (let y = y0 - bodyH; y < y0; y++) for (let x = 0; x < bw; x++) set(ax + x, y, a.shirt);
    const hy = y0 - bodyH - hs;
    for (let y = hy; y < hy + hs; y++) for (let x = 0; x < Math.max(1, hs); x++) set(ax + x + (bw > hs ? Math.floor((bw - hs) / 2) : 0), y, skin);
    const hatW = L >= 20 ? hs + 2 : Math.max(1, hs);
    const hx = ax + Math.floor((bw - hatW) / 2);
    for (let x = 0; x < hatW; x++) set(hx + x, hy - 1, a.hat);
    if (L >= 30) for (let x = 1; x < hatW - 1; x++) set(hx + x, hy - 2, a.hat);
    const td = d.flip ? -a.dir : a.dir;
    hands.push({ x: ax + (td > 0 ? bw : 0), y: y0 - Math.ceil(bodyH * 0.6) });
  }
  // Navy outline on the nearer boats.
  const out = grid.map((rw) => rw.slice());
  if (L >= 18) {
    const ink = haze(0x16223a);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (grid[y][x] !== null) continue;
      if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => grid[y + dy]?.[x + dx] != null)) out[y][x] = ink;
    }
  }
  const tex = scene.textures.createCanvas(d.key, w, h)!;
  const ctx = tex.getContext();
  out.forEach((rw, y) => rw.forEach((c, x) => {
    if (c === null) return;
    ctx.fillStyle = `#${c.toString(16).padStart(6, '0')}`;
    ctx.fillRect(x, y, 1, 1);
  }));
  tex.refresh();
  const geom = { w, h, hullTop: y0, bottom: y0 + hullH - 1, hands };
  geomCache.set(d.key, geom);
  return geom;
}

// ---------- animation ----------

type CastPhase = 'wait' | 'reel' | 'back' | 'fling';
interface Angler {
  def: AnglerDef; hand: { x: number; y: number }; dir: 1 | -1;
  phase: CastPhase; t: number; dur: number;
  bob: { x: number; y: number }; from: { x: number; y: number }; to: { x: number; y: number };
  angle: number; nibbleAt: number;
}
interface Boat {
  def: BoatDef; geom: BoatGeom; img: Phaser.GameObjects.Image; refl: Phaser.GameObjects.Image;
  phase: number; anglers: Angler[]; ox: number; oy: number;
}
interface Ripple { x: number; y: number; r: number; max: number; life: number; dur: number; }
interface Drop { x: number; y: number; vx: number; vy: number; life: number; }
interface Glint { x: number; y: number; len: number; phase: number; speed: number; drift: number; gold: boolean; }

/**
 * Builds the Florida Lake scene in `scene` (depth 0-6) and animates it until the scene shuts down.
 * UI should sit at depth 10 or above.
 */
export function createFloridaLake(scene: Phaser.Scene): void {
  const tx = scene.textures;
  if (!tx.exists('lake-bg')) makeBackdrop(scene);
  if (!tx.exists('lake-reeds')) makeReeds(scene);
  if (!tx.exists('lake-egret-0')) makeEgret(scene);
  const r = Math.random;

  scene.add.image(0, 0, 'lake-bg').setOrigin(0).setDepth(0);

  // Water shimmer and sun glints, redrawn every frame.
  const water = scene.add.graphics().setDepth(1);
  const glints: Glint[] = [];
  for (let i = 0; i < 90; i++) {
    const y = HZ + 3 + (H - HZ - 4) * Math.pow(r(), 1.5);
    const k = (y - HZ) / (H - HZ);
    glints.push({ x: r() * W, y, len: 2 + Math.round(k * 9 * r() + 1), phase: r() * 6.28, speed: 0.8 + r() * 1.6, drift: (r() < 0.5 ? -1 : 1) * (1 + r() * 2), gold: false });
  }
  for (let i = 0; i < 34; i++) {
    const y = HZ + 2 + (H - HZ - 4) * Math.pow(r(), 1.3);
    const half = (3 + (y - HZ) * 0.16) * 1.6;
    glints.push({ x: SUN_X + (r() * 2 - 1) * half, y, len: 1 + Math.round(r() * 4), phase: r() * 6.28, speed: 3 + r() * 4, drift: 0, gold: true });
  }

  // Boats with reflections, sorted far to near.
  const boats: Boat[] = BOATS.map((def) => {
    let geom = geomCache.get(def.key);
    if (!geom || !tx.exists(def.key)) {
      if (tx.exists(def.key)) tx.remove(def.key);
      geom = makeBoat(scene, def);
    }
    const img = scene.add.image(def.x, def.y, def.key).setOrigin(0, geom.bottom / geom.h).setFlipX(def.flip).setDepth(3 + def.y / 1000);
    const refl = scene.add.image(def.x, def.y + 1, def.key).setOrigin(0, 1 - img.originY).setFlipX(def.flip).setFlipY(true)
      .setAlpha(0.28).setTint(0x2a4a6a).setDepth(2);
    const gm = geom;
    const anglers = def.anglers.map((a, i): Angler => {
      const hx = def.flip ? gm.w - gm.hands[i].x : gm.hands[i].x;
      const an: Angler = {
        def: a, hand: { x: hx, y: gm.hands[i].y }, dir: a.dir, phase: 'wait', t: 0, dur: 0,
        bob: { x: 0, y: 0 }, from: { x: 0, y: 0 }, to: { x: 0, y: 0 }, angle: 0.5, nibbleAt: -1,
      };
      return an;
    });
    return { def, geom, img, refl, phase: r() * 6.28, anglers, ox: 0, oy: 0 };
  });
  const lines = scene.add.graphics().setDepth(4);
  const ripples: Ripple[] = [];
  const drops: Drop[] = [];

  // Egret wading in the shallows by the reeds, plus its wobbly reflection.
  const egret = scene.add.image(74, 239, 'lake-egret-0').setOrigin(0.5, 1).setDepth(5);
  const egretRefl = scene.add.image(74, 239, 'lake-egret-0').setOrigin(0.5, 1).setFlipY(true).setAlpha(0.3).setTint(0x6a8aa8).setDepth(2);
  egretRefl.setOrigin(0.5, 0);
  scene.add.image(0, H, 'lake-reeds').setOrigin(0, 1).setDepth(6);

  // Birds crossing the sky and a couple of dragonflies over the reeds.
  const sky = scene.add.graphics().setDepth(1.5);
  const birds = { x: W + 30, y: 70, t: 4 + r() * 6 };
  const flies = [0, 1].map((i) => ({ x: 30 + i * 30, y: 214 - i * 10, a: r() * 6.28, t: r() * 10 }));

  const geomOf = (b: Boat) => ({ L: b.def.L, x: b.def.x + b.ox, y: b.def.y + b.oy });
  const tipOf = (b: Boat, a: Angler) => {
    const g = geomOf(b);
    const hx = g.x + a.hand.x;
    const hy = g.y + a.hand.y - b.geom.bottom;
    const R = Math.max(5, b.def.L * 0.42);
    return { hx, hy, x: hx + a.dir * Math.cos(a.angle) * R, y: hy - Math.sin(a.angle) * R };
  };
  const startWait = (b: Boat, a: Angler, first: boolean) => {
    a.phase = 'wait'; a.t = 0; a.dur = (first ? 0.5 + r() * 5 : 3 + r() * 4.5);
    a.nibbleAt = r() < 0.6 ? a.dur * (0.3 + r() * 0.5) : -1;
    a.angle = 0.55;
    if (first) {
      const tip = tipOf(b, a);
      a.bob = { x: Phaser.Math.Clamp(tip.hx + a.dir * b.def.L * (0.9 + r()), 6, W - 6), y: b.def.y + 1 + Math.round(r() * b.def.L * 0.1) };
    }
  };
  boats.forEach((b) => b.anglers.forEach((a) => startWait(b, a, true)));
  const ripple = (x: number, y: number, max: number, dur = 1.4) => ripples.push({ x, y, r: 0.5, max, life: 0, dur });

  let time = 0;
  let riseIn = 2;
  let egretT = 3 + r() * 3, egretDown = 0;
  const update = (_t: number, deltaMs: number) => {
    const dt = Math.min(0.05, deltaMs / 1000);
    time += dt;

    // Shimmer: short pale dashes breathing in and out, golden sparkles in the sun path.
    water.clear();
    for (const g of glints) {
      g.x += g.drift * dt;
      if (g.x < -12) g.x += W + 24; else if (g.x > W + 12) g.x -= W + 24;
      const s = Math.sin(time * g.speed + g.phase);
      if (s < 0.25) continue;
      const near = g.y > HZ + 40;
      water.fillStyle(g.gold ? 0xfff4c8 : 0xe8f6ff, (g.gold ? 0.95 : 0.55) * (s - 0.25) / 0.75);
      water.fillRect(Math.round(g.x * 2) / 2, Math.round(g.y), g.len, near ? 1 : 0.5);
    }

    // Boats: gentle bob and sway; foam at the waterline.
    for (const b of boats) {
      b.phase += dt;
      b.oy = Math.round(Math.sin(b.phase * (1.4 + b.def.L * 0.01)) * (b.def.L >= 30 ? 1 : 0.5) * 2) / 2;
      b.ox = Math.round(Math.sin(b.phase * 0.12) * b.def.drift * 2) / 2;
      b.img.setPosition(b.def.x + b.ox, b.def.y + b.oy);
      b.refl.setPosition(b.def.x + b.ox, b.def.y + 1 - b.oy * 0.5);
      const fw = b.geom.w;
      water.fillStyle(0xf4fbff, 0.55);
      const fx = b.def.x + b.ox;
      const wl = b.def.y + 1;
      for (let i = 0; i < 3; i++) {
        const off = ((time * 3 + i * 4 + b.phase) % 10);
        water.fillRect(Math.round(fx - 2 - off), wl, Math.max(1, 3 - off * 0.3), 0.5);
        water.fillRect(Math.round(fx + fw + off), wl, Math.max(1, 3 - off * 0.3), 0.5);
      }
    }

    // Casting.
    lines.clear();
    for (const b of boats) for (const a of b.anglers) {
      a.t += dt;
      const L = b.def.L;
      const bobS = L >= 30 ? 2 : 1;
      if (a.phase === 'wait') {
        a.angle = 0.55 + Math.sin(time * 0.8 + b.phase) * 0.03;
        if (a.t >= a.dur) {
          a.phase = 'reel'; a.t = 0; a.dur = 1.1 + r() * 0.6;
          a.from = { ...a.bob };
          const tip = tipOf(b, a);
          a.to = { x: tip.hx + a.dir * L * 0.25, y: b.def.y + 1 };
        }
      } else if (a.phase === 'reel') {
        const u = Math.min(1, a.t / a.dur);
        a.angle = 0.7 + Math.sin(a.t * 18) * 0.05;
        a.bob = { x: Phaser.Math.Linear(a.from.x, a.to.x, u * u), y: Phaser.Math.Linear(a.from.y, a.to.y, u) };
        if (L >= 18 && Math.floor(a.t * 8) !== Math.floor((a.t - dt) * 8)) ripple(a.bob.x, a.bob.y, L >= 30 ? 3 : 2, 0.6);
        if (u >= 1) { a.phase = 'back'; a.t = 0; a.dur = 0.35; }
      } else if (a.phase === 'back') {
        const u = Math.min(1, a.t / a.dur);
        a.angle = Phaser.Math.Linear(0.7, 2.1, Phaser.Math.Easing.Sine.Out(u));
        const tip = tipOf(b, a);
        a.bob = { x: tip.x, y: tip.y + 2 };
        if (u >= 1) {
          a.phase = 'fling'; a.t = 0; a.dur = 0.7 + L * 0.006;
          a.from = { x: tip.x, y: tip.y };
          const dist = L * (0.9 + r() * 1.3) + 6;
          a.to = { x: Phaser.Math.Clamp(tip.hx + a.dir * dist, 6, W - 6), y: b.def.y + 1 + Math.round(r() * L * 0.12) };
        }
      } else {
        const u = Math.min(1, a.t / a.dur);
        a.angle = Phaser.Math.Linear(2.1, 0.45, Math.min(1, u * 4));
        const peak = 6 + L * 0.5;
        a.bob = { x: Phaser.Math.Linear(a.from.x, a.to.x, u), y: Phaser.Math.Linear(a.from.y, a.to.y, u) - peak * 4 * u * (1 - u) };
        if (u >= 1) {
          a.bob = { ...a.to };
          ripple(a.bob.x, a.bob.y + 0.5, L >= 30 ? 9 : L >= 18 ? 6 : 4);
          for (let i = 0; i < (L >= 30 ? 5 : 3); i++) drops.push({ x: a.bob.x, y: a.bob.y, vx: (r() * 2 - 1) * 10, vy: -12 - r() * 14, life: 0.5 });
          startWait(b, a, false);
        }
      }
      // Rod, line and bobber.
      const tip = tipOf(b, a);
      lines.lineStyle(L >= 30 ? 1 : 0.5, 0x3a2a22, 1).lineBetween(tip.hx, tip.hy, tip.x, tip.y);
      let by = a.bob.y;
      if (a.phase === 'wait') {
        by += Math.round(Math.sin(time * 2.4 + b.phase) * 0.5 * 2) / 2;
        if (a.nibbleAt > 0 && a.t > a.nibbleAt && a.t < a.nibbleAt + 0.5) {
          by += Math.sin((a.t - a.nibbleAt) * 25) > 0 ? 1 : 0;
          if (a.t - dt <= a.nibbleAt) ripple(a.bob.x, a.bob.y + 0.5, bobS * 2.5, 0.7);
        }
      }
      lines.lineStyle(0.5, 0xfdf6e4, 0.75);
      if (a.phase === 'wait' || a.phase === 'reel') {
        const mx = (tip.x + a.bob.x) / 2;
        const my = Math.min(by, (tip.y + by) / 2 + Math.abs(a.bob.x - tip.x) * 0.18);
        const curve = new Phaser.Curves.QuadraticBezier(new Phaser.Math.Vector2(tip.x, tip.y), new Phaser.Math.Vector2(mx, my), new Phaser.Math.Vector2(a.bob.x, by));
        lines.strokePoints(curve.getPoints(12));
      } else {
        lines.lineBetween(tip.x, tip.y, a.bob.x, by);
      }
      const bx = Math.round(a.bob.x * 2) / 2 - bobS / 2;
      const byy = Math.round(by * 2) / 2 - bobS;
      lines.fillStyle(0xf23a2e, 1).fillRect(bx, byy, bobS, bobS / 2 + (bobS > 1 ? 0 : 0.5));
      if (bobS > 1) lines.fillStyle(0xffffff, 1).fillRect(bx, byy + 1, bobS, 1);
    }

    // Fish rising somewhere on the lake now and then.
    riseIn -= dt;
    if (riseIn <= 0) {
      riseIn = 1.2 + r() * 3;
      const y = HZ + 8 + r() * (H - HZ - 30);
      ripple(20 + r() * (W - 40), y, 3 + (y - HZ) * 0.08, 1.8);
    }
    for (let i = ripples.length - 1; i >= 0; i--) {
      const rp = ripples[i];
      rp.life += dt;
      const u = rp.life / rp.dur;
      if (u >= 1) { ripples.splice(i, 1); continue; }
      const rad = 0.5 + rp.max * Phaser.Math.Easing.Quadratic.Out(u);
      lines.lineStyle(0.5, 0xf4fbff, 0.75 * (1 - u)).strokeEllipse(rp.x, rp.y, rad * 2, rad * 0.7);
      if (u > 0.3 && rp.max > 4) {
        const r2 = rad * 0.55;
        lines.lineStyle(0.5, 0xf4fbff, 0.5 * (1 - u)).strokeEllipse(rp.x, rp.y, r2 * 2, r2 * 0.7);
      }
    }
    for (let i = drops.length - 1; i >= 0; i--) {
      const dp = drops[i];
      dp.life -= dt;
      if (dp.life <= 0) { drops.splice(i, 1); continue; }
      dp.vy += 60 * dt; dp.x += dp.vx * dt; dp.y += dp.vy * dt;
      lines.fillStyle(0xffffff, Math.min(1, dp.life * 3)).fillRect(Math.round(dp.x * 2) / 2, Math.round(dp.y * 2) / 2, 0.5, 0.5);
    }

    // Egret: stands still, then strikes at the water now and then.
    egretT -= dt;
    if (egretDown > 0) {
      egretDown -= dt;
      if (egretDown <= 0) { egret.setTexture('lake-egret-0'); egretRefl.setTexture('lake-egret-0'); }
    } else if (egretT <= 0) {
      egretT = 4 + r() * 5; egretDown = 0.6;
      egret.setTexture('lake-egret-1'); egretRefl.setTexture('lake-egret-1');
      ripple(egret.x - 5, egret.y - 6, 3, 0.9);
    }
    egretRefl.x = egret.x + (Math.sin(time * 3) > 0.6 ? 0.5 : 0);

    // Birds in a loose V, right to left, every so often.
    sky.clear();
    birds.t -= dt;
    if (birds.t <= 0) {
      birds.x -= 16 * dt;
      if (birds.x < -40) { birds.x = W + 30; birds.y = 56 + r() * 34; birds.t = 10 + r() * 12; }
      for (let i = 0; i < 3; i++) {
        const bx = Math.round(birds.x + i * 9);
        const by = Math.round(birds.y + (i === 0 ? 0 : 4 * i) + Math.sin(time * 1.5 + i) * 0.6);
        const up = Math.sin(time * 7 + i * 1.7) > 0;
        sky.fillStyle(0x203250, 0.85);
        sky.fillRect(bx - 1, by, 3, 1);
        sky.fillRect(bx - 2, by + (up ? -1 : 1), 1, 1);
        sky.fillRect(bx + 2, by + (up ? -1 : 1), 1, 1);
      }
    }
    // Dragonflies hovering and darting.
    for (const f of flies) {
      f.t += dt;
      if (f.t > 1.4 + Math.sin(f.a) * 0.6) { f.t = 0; f.a += (r() * 2 - 1) * 2.2; }
      const v = f.t < 0.25 ? 40 : 2;
      f.x = Phaser.Math.Clamp(f.x + Math.cos(f.a) * v * dt, 6, 110);
      f.y = Phaser.Math.Clamp(f.y + Math.sin(f.a) * v * 0.5 * dt, 196, 236);
      const fx = Math.round(f.x), fy = Math.round(f.y + Math.sin(time * 4 + f.a) * 0.5);
      sky.fillStyle(0x2fb8c8, 1).fillRect(fx, fy, 3, 1);
      sky.fillStyle(0xe8f6ff, Math.sin(time * 40) > 0 ? 0.8 : 0.4).fillRect(fx + 1, fy - 1, 1, 1);
    }
  };
  sky.setDepth(5.5);
  scene.events.on(Phaser.Scenes.Events.UPDATE, update);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => scene.events.off(Phaser.Scenes.Events.UPDATE, update));
}

