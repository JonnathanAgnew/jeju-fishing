// Fishing backdrop (v0.3 Pass 4): a sunlit Jeju coast above the water and depth-graded biomes below.
//
//   Sky       morning gradient, Hallasan with its oreum cones, Seongsan Ilchulbong, basalt sea stacks,
//             drifting clouds, seabirds, sun glitter and ripples around the player's boat.
//   T1-T2     sunbeams, mossy basalt walls with swaying kelp, rising bubbles.
//   T3-T4     cobalt reef: coral fans and anemones on the walls, a sunken stone lantern.
//   T5        a narrowing volcanic trench with faint magma seams and bioluminescent specks.
//   Cameos    now and then: a haenyeo diver with her white float, a sleepy sea turtle, or (on Calm
//             Seas days) a distant dolphin fin. Purely atmospheric, never interactive.
//
// Everything is procedural pixel art at integer world coords in a 480-wide world, built once per
// texture key (guarded by textures.exists) and animated on delta time. All depths stay below the
// fish (10), so nothing here can cover or interfere with gameplay; nothing is interactive.
import Phaser from 'phaser';
import { OCEAN } from '../../config/fishData';
import { GAME_WIDTH } from '../../config/gameConfig';
import { RGB, bayer, ditherGradient, lerpRGB, rgb } from '../art';

const W = GAME_WIDTH;
const SY = OCEAN.surfaceY;
const BAND = OCEAN.bandHeight;
const bandTop = (tier: number) => SY + (tier - 1) * BAND;

// Depths: the scene draws fish at 10, plankton at 15, the line at 19 and the boat at 20.
const D_BG = 0;
const D_SKY = 1;
const D_RAYS = 2;
const D_KELP = 3;
const D_CAMEO = 6;
const D_SURFACE = 7;

/** Small seeded RNG so the coast is identical every visit. */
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

/** Direct-pixel buffer over a canvas so every pixel stays crisp. */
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
    x = Math.round(x); y = Math.round(y);
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    this.set(x, y, lerpRGB(this.get(x, y), rgb(c), t));
  }
  rect(x: number, y: number, w: number, h: number, c: number) {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, c);
  }
  flush() { this.ctx.putImageData(this.img, 0, 0); }
}

/** Build a canvas texture once; returns its key. */
function canvasTexture(scene: Phaser.Scene, key: string, w: number, h: number, draw: (p: Pix, ctx: CanvasRenderingContext2D) => void): string {
  if (scene.textures.exists(key)) return key;
  const tex = scene.textures.createCanvas(key, w, h)!;
  const ctx = tex.getContext();
  const p = new Pix(ctx, w, h);
  draw(p, ctx);
  p.flush();
  tex.refresh();
  return key;
}

/** Texture from ASCII rows ('.' = transparent). */
function rowsTexture(scene: Phaser.Scene, key: string, rows: string[], pal: Record<string, number>): string {
  if (scene.textures.exists(key)) return key;
  const w = Math.max(...rows.map((r) => r.length));
  const tex = scene.textures.createCanvas(key, w, rows.length)!;
  const ctx = tex.getContext();
  rows.forEach((row, y) => [...row].forEach((ch, x) => {
    const c = pal[ch];
    if (c === undefined) return;
    const v = rgb(c);
    ctx.fillStyle = `rgb(${v[0]},${v[1]},${v[2]})`;
    ctx.fillRect(x, y, 1, 1);
  }));
  tex.refresh();
  return key;
}

// ---------------------------------------------------------------------------------------------------
// Static backdrop: sky + coastline + the whole water column with walls, reef, lantern and trench.
// ---------------------------------------------------------------------------------------------------

const SKY = [0x3f93d2, 0x66b0e0, 0x9fd0ec, 0xd6ecf0, 0xfbe9c6];
const WATER = [0x5ed9cc, 0x3cc0c0, 0x2a9fb2, 0x2073aa, 0x1c4f92, 0x1a3170, 0x141a48, 0x0b0a24, 0x06050f];
const HAZE_MID = 0x86a2c0;
const OREUM = 0x7895b4;
const SEONGSAN = 0x5c7a80;
const SEONGSAN_HI = 0x7d9a92;
const BASALT = 0x2e3440;
const BASALT_HI = 0x4b5566;
const BASALT_LO = 0x1b1f29;
const MOSS = 0x5e8f4e;

/** Wall thickness at depth y on one side (world px from the screen edge). */
function wallWidth(y: number, side: 0 | 1): number {
  const t5 = bandTop(5);
  const base = 10 + Math.sin(y * 0.021 + side * 2.1) * 4 + Math.sin(y * 0.067 + side) * 2;
  const reef = y > bandTop(3) && y < t5 ? 6 + Math.sin(y * 0.013 + side * 3) * 5 : 0;
  // The trench pinches in toward the floor.
  const trench = y > t5 - 60 ? Math.pow((y - (t5 - 60)) / (OCEAN.worldHeight - t5 + 60), 1.4) * 78 : 0;
  return Math.max(4, Math.round(base + reef + trench));
}

function drawBackdrop(p: Pix, ctx: CanvasRenderingContext2D, H: number): void {
  const r = rng(7);
  // Sky and water gradients (dithered 16-bit bands).
  ditherGradient(ctx, 0, 0, W, SY, SKY, 10);
  ditherGradient(ctx, 0, SY, W, H - SY, WATER, 30);
  p.img = ctx.getImageData(0, 0, W, H);

  const horizon = SY - 6; // far sea strip between the coast and the waterline
  // Far sea strip: pale, with a dithered sun-glitter path.
  for (let y = horizon; y < SY; y++) for (let x = 0; x < W; x++) {
    const t = (y - horizon) / 6;
    p.set(x, y, lerpRGB(rgb(0xbfe4ec), rgb(0x8ed6dc), t));
    if (Math.abs(x - 300) < 30 - (y - horizon) * 2 && bayer(x, y) > 0.55) p.set(x, y, 0xfff6d8);
  }

  // Hallasan: a wide shield volcano with a crater notch, snow-pale rim light and a cloud wisp.
  const peak = 150;
  const hallasan = (x: number) => {
    const d = Math.abs(x - peak) / 190;
    if (d >= 1) return 0;
    let h = 34 * (1 - Math.pow(d, 1.35));
    if (Math.abs(x - peak) < 7) h -= 1.5; // Baengnokdam crater
    return h;
  };
  for (let x = 0; x < W; x++) {
    const h = Math.round(hallasan(x));
    for (let k = 0; k < h; k++) {
      const y = horizon - 1 - k;
      // Haze-blue at the shoreline lifting to a pale, sunlit summit (dithered between the two).
      const t = k / 34;
      let c = t + (bayer(x, y) - 0.5) * 0.35 > 0.55 ? 0xb8cade : t + (bayer(x, y) - 0.5) * 0.35 > 0.22 ? 0x9fb6d0 : HAZE_MID;
      if (k >= h - 2) c = 0xd8e4ef; // rim light along the skyline
      else if (x > peak && k > h - 5) c = 0x93abc6; // the shaded east shoulder
      p.set(x, y, c);
    }
  }
  // Oreum: little parasitic cones on Hallasan's flanks, a shade nearer.
  for (const [cx, hw, hh] of [[46, 14, 7], [92, 10, 5], [232, 13, 8], [268, 9, 5], [318, 12, 6]]) {
    for (let x = cx - hw; x <= cx + hw; x++) {
      const d = Math.abs(x - cx) / hw;
      const h = Math.round(hh * Math.sqrt(1 - d * d));
      for (let k = 0; k < h; k++) p.set(x, horizon - 1 - k, k === h - 1 ? HAZE_MID : OREUM);
    }
  }
  // A long cloud wisp across Hallasan's shoulder, feathered with dither at both ends.
  for (let x = 92; x < 220; x++) {
    const y = horizon - 21 + Math.round(Math.sin(x * 0.06) * 1.2);
    const edge = Math.min(x - 92, 220 - x) / 18;
    if (edge >= 1 || bayer(x, y) < edge) { p.set(x, y, 0xf6f9fc); p.set(x, y + 1, 0xe4edf5); }
  }

  // Seongsan Ilchulbong: a steep tuff cone with a flat crater rim and vertical ridges, plus its isthmus.
  const sx = 404;
  for (let x = sx - 34; x <= sx + 34; x++) {
    const d = Math.abs(x - sx);
    const h = d < 16 ? 22 - (d < 11 ? 0 : (d - 11) * 0.4) : Math.max(0, 22 - 2 - (d - 16) * 1.15);
    for (let k = 0; k < Math.round(h); k++) {
      const y = horizon - 1 - k;
      const ridge = (x + Math.floor(k / 3)) % 5 === 0;
      p.set(x, y, k >= Math.round(h) - 1 ? SEONGSAN_HI : ridge ? 0x4b666c : SEONGSAN);
    }
  }
  for (let x = sx - 70; x < sx - 30; x++) p.set(x, horizon - 1, SEONGSAN);

  // Basalt sea stacks rising out of the near water: columned, mossy caps, foam at their feet.
  const stack = (x0: number, w: number, topY: number) => {
    // Columns 3px wide; the middle ones stand tallest, so the stack tapers like Jeju's basalt pillars.
    for (let x = x0; x < x0 + w; x++) {
      const ci = Math.floor((x - x0) / 3);
      const n = Math.ceil(w / 3);
      const mid = (ci + 0.5) / n - 0.5;
      const top = Math.round(topY + Math.abs(mid) * 2 * (SY - topY) * 0.45 + ((ci * 7) % 5));
      const col = (x - x0) % 3;
      for (let y = top; y < SY + 2; y++) {
        let c = col === 0 ? BASALT_LO : col === 1 ? BASALT_HI : BASALT;
        if ((y - top) % 7 === 6 && col !== 0) c = BASALT_LO; // column joints
        if (y > SY - 4) c = lerpRGB(rgb(c), rgb(0x8ed6dc), 0.35).reduce((a, v) => (a << 8) | v, 0); // wet base
        p.set(x, y, c);
      }
      if (col !== 0) p.set(x, top - 1, MOSS);
      if (col === 1) p.set(x, top, 0x7fb06a);
    }
    for (let x = x0 - 2; x < x0 + w + 2; x++) if (x % 2 === 0) p.set(x, SY, 0xeafcff); // foam at the foot
  };
  stack(78, 21, 36);
  stack(102, 9, 52);
  stack(440, 21, 40);
  stack(464, 9, 54);

  // Underwater: faint dotted ledges marking each depth band (the HUD names them).
  for (let b = 1; b < 5; b++) {
    const y = bandTop(b + 1);
    for (let x = 0; x < W; x += 6) { p.blend(x, y, 0xffffff, 0.14); p.blend(x + 1, y, 0xffffff, 0.14); }
  }

  // Depth-tinted basalt walls on both sides, reefs on them in T3-T4, a trench in T5.
  for (let y = SY + 2; y < H; y++) {
    const depth = (y - SY) / (H - SY);
    const wallCol = lerpRGB(rgb(0x2f6f78), rgb(0x150f22), Math.min(1, depth * 1.15));
    const hiCol = lerpRGB(rgb(0x4f9a92), rgb(0x2a2040), Math.min(1, depth * 1.15));
    const loCol = lerpRGB(rgb(0x1d4e5c), rgb(0x0a0712), Math.min(1, depth * 1.15));
    for (const side of [0, 1] as const) {
      const w = wallWidth(y, side);
      for (let i = 0; i < w; i++) {
        const x = side === 0 ? i : W - 1 - i;
        const edge = i === w - 1;
        const col = Math.floor(i / 5) % 2;
        let c = edge ? hiCol : col ? wallCol : lerpRGB(wallCol, loCol, 0.4);
        if ((y + i * 3) % 17 === 0) c = loCol; // column joints
        p.set(x, y, c);
      }
      // Moss tufts on the shallow walls.
      if (y < bandTop(3) && (y * 7 + side * 13) % 23 === 0) {
        const x = side === 0 ? w : W - 1 - w;
        p.set(x, y, MOSS); p.set(x, y + 1, 0x497a40);
      }
    }
  }

  // T3-T4: cobalt reef. Coral fans (branching), anemones and sponge blobs along the walls.
  const fan = (x0: number, y0: number, dir: 1 | -1, size: number, col: number, hi: number) => {
    const grow = (x: number, y: number, ang: number, len: number, depth: number) => {
      for (let i = 0; i < len; i++) {
        x += Math.cos(ang) * dir; y -= Math.sin(ang);
        p.set(x, y, i > len - 2 ? hi : col);
      }
      if (depth > 0) {
        grow(x, y, ang + 0.42, len * 0.72, depth - 1);
        grow(x, y, ang - 0.38, len * 0.72, depth - 1);
      }
    };
    grow(x0, y0, 1.2, size, 3);
    grow(x0, y0, 0.7, size * 0.8, 3);
  };
  const corals = [0xf2707e, 0xff9a52, 0xc46ad6, 0xf6c454];
  for (let i = 0; i < 26; i++) {
    const side = (i % 2) as 0 | 1;
    const y = Math.round(bandTop(3) + 30 + r() * (BAND * 2 - 60));
    const w = wallWidth(y, side);
    const x = side === 0 ? w - 1 : W - w;
    const col = corals[i % corals.length];
    fan(x, y, side === 0 ? 1 : -1, 5 + Math.floor(r() * 4), col, lerpRGB(rgb(col), [255, 255, 255], 0.45).reduce((a, v) => (a << 8) | v, 0));
    // An anemone tuft beside it.
    const ax = side === 0 ? w + 1 : W - w - 2;
    for (let k = -2; k <= 2; k++) for (let j = 0; j < 3 + ((k + i) % 2); j++) p.set(ax + k, y + 6 - j, j === 0 ? 0x7a2e5a : 0xe48ad0);
  }
  // Reef floor ledge (end of T4 drops away into the trench), with sponge blobs.
  for (let i = 0; i < 40; i++) {
    const side = (i % 2) as 0 | 1;
    const y = Math.round(bandTop(3) + r() * BAND * 2);
    const w = wallWidth(y, side);
    const x = side === 0 ? w - 2 : W - w + 1;
    p.blend(x, y, 0xffd28a, 0.55); p.blend(x + 1, y, 0xffd28a, 0.35);
  }

  // Sunken stone lantern (seokdeung) on a basalt ledge near the bottom of T4.
  const lx = 46, ly = bandTop(5) - 34; // base of the lantern
  for (let x = 0; x < 52; x++) {
    const hgt = 4 + Math.round(Math.sin(x * 0.3) * 1.2);
    for (let k = 0; k < hgt; k++) p.set(x, ly + k, k === 0 ? 0x3a4a6a : 0x1e2440);
  }
  const STONE = 0x7d8c8a, STONE_HI = 0xa3b0aa, STONE_LO = 0x4d5a5c;
  p.rect(lx - 6, ly - 3, 13, 3, STONE_LO); // plinth
  p.rect(lx - 5, ly - 4, 11, 1, STONE);
  p.rect(lx - 2, ly - 12, 5, 8, STONE);   // pillar
  p.rect(lx - 2, ly - 12, 1, 8, STONE_HI);
  p.rect(lx - 5, ly - 14, 11, 2, STONE);  // lower deck
  p.rect(lx - 4, ly - 21, 9, 7, STONE);   // firebox
  p.rect(lx - 4, ly - 21, 1, 7, STONE_HI);
  p.rect(lx - 2, ly - 19, 2, 3, 0x1a2238); // windows
  p.rect(lx + 1, ly - 19, 2, 3, 0x1a2238);
  p.rect(lx - 7, ly - 23, 15, 2, STONE_LO); // roof
  p.rect(lx - 6, ly - 24, 13, 1, STONE);
  p.rect(lx - 3, ly - 25, 7, 1, STONE_HI);
  p.rect(lx - 1, ly - 28, 3, 3, STONE);    // finial
  p.set(lx, ly - 29, STONE_HI);
  for (const [x, y] of [[lx - 4, ly - 13], [lx + 3, ly - 22], [lx - 6, ly - 22], [lx + 4, ly - 5]]) p.set(x, y, MOSS);

  // T5 trench: magma seams in the walls and black-sand floor with vents.
  for (let i = 0; i < 18; i++) {
    const side = (i % 2) as 0 | 1;
    let y = Math.round(bandTop(5) + 20 + r() * (H - bandTop(5) - 40));
    let x = side === 0 ? Math.floor(r() * (wallWidth(y, side) - 4)) : W - 1 - Math.floor(r() * (wallWidth(y, side) - 4));
    for (let k = 0; k < 10 + r() * 14; k++) {
      p.blend(x, y, 0xb0381e, 0.55);
      p.blend(x, y - 1, 0xff7a2e, 0.18);
      y += 1; x += Math.round(r() * 2 - 1);
    }
  }
  const floorTop = H - 22;
  for (let x = 0; x < W; x++) {
    const h = Math.round(18 + Math.sin(x * 0.05) * 4 + Math.sin(x * 0.19) * 2);
    for (let y = H - h; y < H; y++) p.set(x, y, y === H - h ? 0x3a3150 : y < H - h + 3 ? 0x241d34 : 0x14101e);
  }
  // Vent chimneys on the trench floor.
  for (const vx of [150, 312, 356]) {
    const hgt = 10 + (vx % 7);
    for (let k = 0; k < hgt; k++) {
      const half = 3 - Math.floor(k / 5);
      for (let i = -half; i <= half; i++) p.set(vx + i, floorTop - k, i === -half ? 0x3a3150 : 0x1c1628);
    }
    p.set(vx, floorTop - hgt, 0xff7a2e);
    p.blend(vx - 1, floorTop - hgt, 0xb0381e, 0.6);
  }
  // Basalt pebbles in the sand.
  for (let i = 0; i < 160; i++) p.set(Math.floor(r() * W), floorTop + 6 + Math.floor(r() * 14), 0x0c0a14);
}

// ---------------------------------------------------------------------------------------------------
// Sprites
// ---------------------------------------------------------------------------------------------------

function makeCloud(scene: Phaser.Scene, key: string, w: number, h: number, seed: number): string {
  return canvasTexture(scene, key, w, h, (p) => {
    const r = rng(seed);
    const puffs = Array.from({ length: 5 }, (_, i) => ({ x: 6 + (i / 4) * (w - 12) + r() * 4 - 2, y: h - 4 - r() * (h - 8), rr: 3 + r() * (h / 2 - 2) }));
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let inside = y < h - 2;
      if (inside) inside = puffs.some((q) => (x - q.x) ** 2 + (y - q.y) ** 2 < q.rr * q.rr) || (y > h - 6 && x > 4 && x < w - 4);
      if (!inside) { p.img.data[(y * w + x) * 4 + 3] = 0; continue; }
      const shade = y > h - 5 ? 0xd2e2ee : y < h * 0.45 ? 0xffffff : 0xf0f6fa;
      p.set(x, y, shade);
    }
  });
}

const GULL_UP = ['k.....k', '.k...k.', '..kwk..'];
const GULL_DN = ['.......', '..kwk..', '.k...k.', 'k.....k'];

const DIVER = [
  // a tiny haenyeo in a black wetsuit with an orange mask strap, swimming right
  '......oo....',
  '.kk..kssk...',
  'kkkkkkkkkkk.',
  '.kk.kkkk..kk',
  'k.......k...',
];
const FLOAT = ['.www.', 'wwwww', 'wwwww', '.ggg.'];
const TURTLE = [
  '.....gggg.......',
  '...gGGGGGGg..ss.',
  '..gGHGGHGGGgssks',
  'ssgGGGHGGGGgssss',
  '..gGGGGGGGGg....',
  '...ssg....ss....',
  '..ss.......ss...',
];
const FIN = ['..k', '.kk', 'kkk'];

function makeSprites(scene: Phaser.Scene) {
  makeCloud(scene, 'jc-cloud-a', 42, 14, 3);
  makeCloud(scene, 'jc-cloud-b', 30, 11, 9);
  makeCloud(scene, 'jc-cloud-c', 56, 16, 21);
  rowsTexture(scene, 'jc-gull-0', GULL_UP, { k: 0x3a4658, w: 0xf6f6f2 });
  rowsTexture(scene, 'jc-gull-1', GULL_DN, { k: 0x3a4658, w: 0xf6f6f2 });
  rowsTexture(scene, 'jc-diver', DIVER, { k: 0x14161e, s: 0xe8b48a, o: 0xff8a3c });
  rowsTexture(scene, 'jc-float', FLOAT, { w: 0xfbfbf6, g: 0x9aa8a8 });
  rowsTexture(scene, 'jc-turtle', TURTLE, { g: 0x3e6a3a, G: 0x6f9a4a, H: 0xa8c070, s: 0x9cb07a, k: 0x141810 });
  rowsTexture(scene, 'jc-fin', FIN, { k: 0x5a6878 });
  rowsTexture(scene, 'jc-bubble', ['.w.', 'w.w', '.w.'], { w: 0xdaf6fa });
  rowsTexture(scene, 'jc-glow', ['.c.', 'cwc', '.c.'], { c: 0x2aa8c8, w: 0xb8fff0 });
}

// ---------------------------------------------------------------------------------------------------
// Live coast
// ---------------------------------------------------------------------------------------------------

export interface CoastOptions {
  /** Live world x of the boat (for the ripples around it). */
  boatX: () => number;
  /** Sea condition id from seaData ('calm' enables the dolphin cameo; 'current' speeds clouds and chop). */
  seaId: string;
}

export interface JejuCoast {
  /** Advance the animation (seconds). */
  update(dt: number): void;
}

interface Kelp { x: number; base: number; h: number; dir: 1 | -1; phase: number; col: number }
interface Drifter { s: Phaser.GameObjects.Image; vx: number; vy: number; minY: number; maxY: number; x0?: number }

/**
 * Build the whole fishing backdrop. Call once from create() before any gameplay objects, then call
 * the returned updater from update() with delta seconds.
 */
export function createJejuCoast(scene: Phaser.Scene, worldHeight: number, opts: CoastOptions): JejuCoast {
  const H = worldHeight;
  const bgKey = `jc-backdrop-${H}`;
  canvasTexture(scene, bgKey, W, H, (p, ctx) => drawBackdrop(p, ctx, H));
  makeSprites(scene);
  scene.add.image(0, 0, bgKey).setOrigin(0).setDepth(D_BG);

  const choppy = opts.seaId === 'current';
  const r = rng(Math.floor(Math.random() * 1e9));

  // Clouds drift right to left; strong current days are breezier.
  const cloudSpeed = choppy ? 2.2 : 1;
  const clouds: Drifter[] = [
    { key: 'jc-cloud-c', x: 60, y: 8, v: -3.2 },
    { key: 'jc-cloud-a', x: 250, y: 18, v: -4.4 },
    { key: 'jc-cloud-b', x: 380, y: 4, v: -2.6 },
    { key: 'jc-cloud-b', x: 170, y: 30, v: -5.4 },
  ].map((c) => ({ s: scene.add.image(c.x, c.y, c.key).setOrigin(0).setDepth(D_SKY).setAlpha(0.95), vx: c.v * cloudSpeed, vy: 0, minY: 0, maxY: 0 }));

  // Seabirds: lazy glides with a slow flap.
  const gulls = Array.from({ length: 3 }, (_, i) => ({
    s: scene.add.image(80 + i * 140, 14 + i * 7, 'jc-gull-0').setDepth(D_SKY),
    vx: (i % 2 ? -1 : 1) * (9 + i * 3), phase: i * 1.3, y0: 14 + i * 7,
  }));
  gulls.forEach((g) => g.s.setFlipX(g.vx < 0));

  // Surface layer: sun glitter + ripples ringing the boat.
  const surface = scene.add.graphics().setDepth(D_SURFACE);
  // Sunbeams fanning down through T1-T2.
  const rays = scene.add.graphics().setDepth(D_RAYS).setBlendMode(Phaser.BlendModes.ADD);
  // Kelp strands rooted on the shallow walls, redrawn as crisp 1px columns with a travelling sway.
  const kelpG = scene.add.graphics().setDepth(D_KELP);
  const kelp: Kelp[] = [];
  const kelpCols = [0x3f8a4a, 0x5aa04e, 0x2f6e46];
  for (let i = 0; i < 22; i++) {
    const side = (i % 2) as 0 | 1;
    const base = Math.round(SY + 60 + r() * (BAND * 2 - 70));
    const w = wallWidth(base, side);
    kelp.push({ x: side === 0 ? w + (i % 3) : W - 1 - w - (i % 3), base, h: 22 + Math.floor(r() * 46), dir: side === 0 ? 1 : -1, phase: r() * 6, col: kelpCols[i % 3] });
  }
  // A small kelp patch on the floor too, by the vents' cooler side.
  for (const x of [60, 84, 418, 436]) kelp.push({ x, base: H - 20, h: 18 + (x % 13), dir: 1, phase: x, col: 0x2c4a3e });

  // Bubbles rising from kelp beds (shallows) and vents (trench).
  const bubbles: Drifter[] = [];
  for (let i = 0; i < 26; i++) {
    const deep = i >= 20;
    const minY = deep ? bandTop(5) : SY + 4;
    const maxY = deep ? H - 30 : bandTop(3);
    const x0 = deep ? [150, 312, 356][i % 3] : kelp[i % 22].x;
    bubbles.push({ s: scene.add.image(x0, minY + r() * (maxY - minY), 'jc-bubble').setDepth(D_KELP).setAlpha(0.55), vx: 0, vy: -(10 + r() * 14), minY, maxY, x0 });
  }

  // Bioluminescent specks drifting in the trench.
  const specks = Array.from({ length: 34 }, () => ({
    s: scene.add.image(20 + r() * (W - 40), bandTop(5) + 10 + r() * (H - bandTop(5) - 40), r() < 0.4 ? 'px' : 'jc-glow')
      .setDepth(D_KELP).setBlendMode(Phaser.BlendModes.ADD).setTint(r() < 0.5 ? 0x6ff0e0 : 0x8ab8ff),
    phase: r() * 6, speed: 0.6 + r() * 1.4, vx: (r() - 0.5) * 3, vy: (r() - 0.5) * 2,
  }));

  // A faint glow in the sunken lantern's windows.
  const lanternGlow = scene.add.image(46, bandTop(5) - 34 - 17, 'jc-glow').setDepth(D_KELP).setBlendMode(Phaser.BlendModes.ADD).setScale(2).setAlpha(0.2);

  // ---------- cameos ----------
  type Cameo = { tick(dt: number): boolean; destroy(): void };
  let cameo: Cameo | null = null;
  let cameoIn = 12 + r() * 10; // first one appears a little into the day
  const calm = opts.seaId === 'calm';

  const diverCameo = (): Cameo => {
    // She swims from one side, dives under her float and surfaces again further along.
    const dir: 1 | -1 = r() < 0.5 ? 1 : -1;
    const startX = dir === 1 ? -14 : W + 14;
    const diver = scene.add.image(startX, SY + 40, 'jc-diver').setDepth(D_CAMEO).setFlipX(dir === -1).setAlpha(0.9);
    const float = scene.add.image(startX, SY - 1, 'jc-float').setOrigin(0.5, 1).setDepth(D_SURFACE);
    const tether = scene.add.graphics().setDepth(D_CAMEO);
    let t = 0;
    return {
      tick(dt) {
        t += dt;
        diver.x += dir * 11 * dt;
        diver.y = SY + 44 + Math.sin(t * 0.55) * 34; // gentle dive cycle in mid-water
        diver.setAngle(Math.cos(t * 0.55) * 18 * dir);
        float.x = Phaser.Math.Linear(float.x, diver.x - dir * 10, Math.min(1, dt * 1.5));
        float.y = SY + 1 + Math.round(Math.sin(t * 2.2) * 0.6);
        tether.clear().lineStyle(0.5, 0xeaf4ef, 0.45).lineBetween(float.x, SY + 1, diver.x, diver.y);
        return dir === 1 ? diver.x < W + 20 : diver.x > -20;
      },
      destroy() { diver.destroy(); float.destroy(); tether.destroy(); },
    };
  };

  const turtleCameo = (): Cameo => {
    const dir: 1 | -1 = r() < 0.5 ? 1 : -1;
    const y = bandTop(2) + 40 + r() * (BAND * 1.6);
    const turtle = scene.add.image(dir === 1 ? -20 : W + 20, y, 'jc-turtle').setDepth(D_CAMEO).setFlipX(dir === -1).setAlpha(0.85);
    let t = 0;
    return {
      tick(dt) {
        t += dt;
        turtle.x += dir * 7 * dt; // sleepy
        turtle.y = y + Math.sin(t * 0.7) * 4;
        turtle.setAngle(Math.sin(t * 0.7) * 4);
        return dir === 1 ? turtle.x < W + 24 : turtle.x > -24;
      },
      destroy() { turtle.destroy(); },
    };
  };

  const dolphinCameo = (): Cameo => {
    // A distant dorsal fin cutting the far sea strip, arcing up and down a few times.
    const dir: 1 | -1 = r() < 0.5 ? 1 : -1;
    const fin = scene.add.image(dir === 1 ? 70 : 410, SY - 3, 'jc-fin').setOrigin(0.5, 1).setDepth(D_SKY).setFlipX(dir === -1);
    let t = 0;
    return {
      tick(dt) {
        t += dt;
        fin.x += dir * 16 * dt;
        const arc = Math.sin(t * 1.6);
        fin.setVisible(arc > 0);
        fin.y = SY - 3 + Math.round((1 - arc) * 2);
        return t < 9;
      },
      destroy() { fin.destroy(); },
    };
  };

  const pickCameo = (): Cameo => {
    const roll = r();
    if (calm && roll < 0.4) return dolphinCameo();
    return roll < 0.7 ? diverCameo() : turtleCameo();
  };

  let elapsed = 0;

  return {
    update(dt: number) {
      elapsed += dt;
      const cam = scene.cameras.main;
      const viewTop = cam.scrollY;
      const viewBot = viewTop + cam.height / cam.zoom;
      const visible = (y0: number, y1: number) => y1 >= viewTop - 8 && y0 <= viewBot + 8;

      for (const c of clouds) {
        c.s.x += c.vx * dt;
        if (c.s.x < -c.s.width) c.s.x = W + 4;
        c.s.x = Math.round(c.s.x * 2) / 2;
      }
      for (const g of gulls) {
        g.phase += dt;
        g.s.x += g.vx * dt;
        g.s.y = Math.round(g.y0 + Math.sin(g.phase * 0.8) * 3);
        g.s.setTexture(Math.sin(g.phase * 5) > 0.2 ? 'jc-gull-0' : 'jc-gull-1');
        if (g.vx > 0 && g.s.x > W + 10) g.s.x = -10;
        if (g.vx < 0 && g.s.x < -10) g.s.x = W + 10;
      }

      // Surface: glitter + boat ripples (only while the surface is on screen).
      surface.clear();
      if (visible(SY - 4, SY + 8)) {
        const bx = opts.boatX();
        for (let k = 0; k < 3; k++) {
          const ph = (elapsed * 0.6 + k / 3) % 1;
          const rw = Math.round(28 + ph * 40);
          surface.fillStyle(0xeafcff, 0.55 * (1 - ph));
          for (let x = -rw; x <= rw; x += 3) {
            if (Math.abs(x) < 20) continue;
            surface.fillRect(Math.round(bx + x), SY + 2 + Math.round(ph * 3), 2, 1);
          }
        }
        for (let i = 0; i < 14; i++) {
          const x = (i * 37 + Math.floor(elapsed * (choppy ? 22 : 9) + i * 13)) % W;
          const on = Math.sin(elapsed * 3 + i * 2.1) > 0.4;
          if (on) surface.fillStyle(0xffffff, 0.75).fillRect(x, SY + 3 + (i % 4) * 3, i % 3 === 0 ? 2 : 1, 1);
        }
      }

      // Sunbeams.
      rays.clear();
      if (visible(SY, bandTop(3))) {
        const top = SY + 1;
        for (let i = 0; i < 5; i++) {
          const sway = Math.sin(elapsed * 0.4 + i * 1.7) * 14;
          const x = 40 + i * 100 + sway;
          const len = 260 + i * 40;
          rays.fillStyle(0xfff2c0, 0.06 + 0.03 * Math.sin(elapsed * 0.9 + i));
          rays.fillTriangle(x, top, x + 18, top, x + 60 + sway, top + len);
          rays.fillTriangle(x, top, x + 60 + sway, top + len, x + 30 + sway, top + len);
        }
      }

      // Kelp sway.
      kelpG.clear();
      for (const k of kelp) {
        if (!visible(k.base - k.h, k.base)) continue;
        kelpG.fillStyle(k.col);
        for (let j = 0; j < k.h; j++) {
          const bend = (j / k.h) ** 1.3 * (3 + Math.sin(elapsed * 0.9 + k.phase - j * 0.12) * 4) * k.dir;
          const x = Math.round(k.x + bend);
          kelpG.fillRect(x, k.base - j, j % 6 === 3 ? 2 : 1, 1);
        }
      }

      for (const b of bubbles) {
        b.s.y += b.vy * dt;
        b.s.x = Math.round((b.x0 ?? b.s.x) + Math.sin(elapsed * 2 + b.vy) * 2);
        if (b.s.y < b.minY) b.s.y = b.maxY;
      }

      for (const s of specks) {
        s.phase += dt * s.speed;
        s.s.x += s.vx * dt; s.s.y += s.vy * dt;
        s.s.setAlpha(0.2 + 0.75 * Math.max(0, Math.sin(s.phase)));
      }
      lanternGlow.setAlpha(0.14 + 0.08 * Math.sin(elapsed * 1.3));

      if (cameo) {
        if (!cameo.tick(dt)) { cameo.destroy(); cameo = null; cameoIn = 20 + r() * 18; }
      } else if ((cameoIn -= dt) <= 0) {
        cameo = pickCameo();
      }
    },
  };
}
