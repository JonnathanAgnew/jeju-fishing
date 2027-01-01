// The seafloor map for placing crab pots: shallow Jeju ground seen at three-quarters through clear
// water. Sand, weed meadows, basalt, burrows and the wreck are painted once per map into a texture;
// whatever lives there (kelp, bubbles, crabs, shrimp, the light on the sand) is drawn per frame.
import Phaser from 'phaser';
import { TILT, groundDist, seeded, type Clue, type Point, type Seafloor } from '../../systems/PotSpots';
import { bayer, lerpRGB, rgb } from '../art';
import { PixelGrid } from '../boat/pixelGrid';
import { addHiResTexture, SPRITE_DENSITY } from '../hires';
import { type Person, STAND } from '../people/person';
import { personCanvas } from '../people/sprites';
import { Px, clamp01, hash, texture } from '../hallabong/px';

const W = 480, H = 270;
export const SKIFF_W = 34, SKIFF_H = 30;
/** How far the keel hangs below the skiff's own position. Its deck is 11 rows above the keel. */
export const SKIFF_DRAFT = 12;
const MURK_W = 1040, MURK_H = 600;

// ---------------------------------------------------------------- noise

function valueNoise(seed: number, size: number): (x: number, y: number) => number {
  const at = (i: number, j: number) => hash(i + seed * 0.37, j - seed * 0.73);
  return (x, y) => {
    const u = x / size, v = y / size, i = Math.floor(u), j = Math.floor(v);
    const fx = u - i, fy = v - j, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    const a = at(i, j) + (at(i + 1, j) - at(i, j)) * sx, b = at(i, j + 1) + (at(i + 1, j + 1) - at(i, j + 1)) * sx;
    return a + (b - a) * sy;
  };
}

// ---------------------------------------------------------------- static ground

const SAND = [0x2c7f86, 0x43968f, 0x62ab97, 0x86bf9f, 0xabd0a6, 0xcfe0b2];
const WEED = [0x1f6464, 0x2a7466, 0x3c8768];

function paintGround(p: Px, seed: number): void {
  const big = valueNoise(seed, 96), mid = valueNoise(seed + 9, 34), fine = valueNoise(seed + 21, 9);
  const weed = valueNoise(seed + 40, 58);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const v = y / TILT;
    // Ripples run across the current and bend around the dunes.
    const warp = mid(x, v) * 26;
    const ripple = Math.sin((v + x * 0.22 + warp) * 0.62);
    let tone = big(x, v) * 0.62 + mid(x, v) * 0.34 + fine(x, v) * 0.1 + (y / H) * 0.12;
    if (ripple > 0.55) tone += 0.08; else if (ripple < -0.7) tone -= 0.07;
    const f = clamp01((tone - 0.2) / 0.72) * (SAND.length - 1);
    const lo = Math.floor(f);
    p.set(x, y, SAND[Math.min(SAND.length - 1, lo + (f - lo > bayer(x, y) ? 1 : 0))]);
    // Weed meadows: flat dark patches of short grass. Scenery, no reading in them.
    const m = weed(x, v) + fine(x, v) * 0.16;
    if (m > 0.8 && bayer(x, y) < (m - 0.8) * 9) p.set(x, y, WEED[Math.floor(hash(x, Math.floor(y / 3)) * 3)]);
    else if (hash(x, y) > 0.996) p.set(x, y, 0xe8ecc8);
    else if (hash(y, x) > 0.996) p.set(x, y, 0x2f7078);
  }
}

/** One basalt column: its top's middle on the map. A pit is the floor of a crevice. */
export interface RockCell { x: number; y: number; tone: number; pit: boolean }
/** For the 3D set: the map without its rocks, and where they and the kelp stand. */
export interface FloorSet { bare: Px; cells: RockCell[]; kelp: { x: number; y: number; h: number }[] }

/**
 * A basalt outcrop: the tops of packed columns, a dark side face, a shadow on the sand. `crack` opens a
 * crevice across it. Returns the crack's points, where kelp takes root.
 */
function paintRock(p: Px, cx: number, cy: number, rx: number, ry: number, rise: number, seed: number, crack: boolean, set: FloorSet): Point[] {
  const cells: RockCell[] = [];
  const lean = (hash(seed, 5) - 0.5) * 0.7;
  const crackY = (x: number) => cy + (x - cx) * lean + Math.sin((x - cx) * 0.35 + seed) * 2;
  const CW = 7, CH = 5;
  for (let j = -Math.ceil(ry / CH) - 1; j <= ry / CH + 1; j++) for (let i = -Math.ceil(rx / CW) - 1; i <= rx / CW + 1; i++) {
    const x = cx + (i + (j & 1) * 0.5) * CW + (hash(i + seed, j) - 0.5) * 3, y = cy + j * CH + (hash(j, i + seed) - 0.5) * 2;
    const edge = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2;
    if (edge > 0.82 + hash(i, j + seed) * 0.35) continue;
    cells.push({ x, y, tone: hash(i * 3 + seed, j * 7), pit: crack && Math.abs(y - crackY(x)) < 3 && Math.abs(x - cx) < rx * 0.8 });
  }
  const x0 = Math.floor(cx - rx - 10), x1 = Math.ceil(cx + rx + 10), y0 = Math.floor(cy - ry - 10), y1 = Math.ceil(cy + ry + 10);
  const w = x1 - x0 + 1;
  const top = new Int16Array(w * (y1 - y0 + 1)).fill(-1), rim = new Uint8Array(top.length);
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    let d1 = 99, d2 = 99, at = -1;
    cells.forEach((c, i) => { const d = Math.hypot(x - c.x, (y - c.y) * 1.35); if (d < d1) { d2 = d1; d1 = d; at = i; } else if (d < d2) d2 = d; });
    if (d1 > 5) continue;
    const k = (y - y0) * w + x - x0;
    top[k] = at; rim[k] = d2 - d1 < 1.1 ? 1 : 0;
  }
  const each = (fn: (x: number, y: number, k: number) => void) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const k = (y - y0) * w + x - x0; if (top[k] >= 0) fn(x, y, k); } };
  const shade = new Set<number>();
  each((x, y) => { for (let s = 1; s <= 4; s++) shade.add((y + rise + s - 1) * W + x + s); });
  for (const k of shade) p.set(k % W, Math.floor(k / W), 0x0e3c4c, 0.42);
  set.cells.push(...cells);
  each((x, y) => { for (let s = rise; s > 0; s--) p.set(x, y + s, s === rise ? 0x14303a : (x + Math.floor(seed)) % 6 === 0 ? 0x18343e : 0x2a4c55); });
  each((x, y, k) => {
    const c = cells[top[k]];
    if (c.pit) { p.set(x, y, rim[k] ? 0x0c222c : 0x122c36); return; }
    const hi = x - c.x + (y - c.y) * 1.3 < -2.4;
    p.set(x, y, rim[k] ? 0x223f49 : hi ? 0x86a59b : c.tone > 0.66 ? 0x63847f : c.tone > 0.3 ? 0x527470 : 0x436460);
    if (!rim[k] && !hi && hash(x, y + seed) > 0.93) p.set(x, y, 0x9fb79c); // barnacles
  });
  const roots: Point[] = [];
  if (crack) for (let x = cx - rx * 0.7; x <= cx + rx * 0.7; x += 4) roots.push({ x: Math.round(x), y: Math.round(crackY(x)) + 2 });
  return roots;
}

/** Burrow with its spoil heap, and the crab tracks that lead out of it. */
function paintBurrow(p: Px, c: Clue, trails: Point[][]): void {
  for (const path of trails) for (let i = 5; i < path.length; i += 3) {
    const a = path[i], b = path[Math.min(path.length - 1, i + 1)];
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1, nx = -(b.y - a.y) / len, ny = (b.x - a.x) / len;
    for (const s of [-1, 1]) {
      const x = a.x + nx * s * 2.6, y = a.y + ny * s * 2;
      p.rect(Math.round(x), Math.round(y), 2, 1, 0x1f6470, 0.85); p.set(x, y + 1, 0xe9efca, 0.7);
    }
  }
  p.ellipse(c.x, c.y + 1, 10, 5, 0xd9e2b8, 0.55);
  p.ellipse(c.x, c.y, 6, 3, 0xe9ecc8);
  p.ellipse(c.x, c.y + 0.5, 4, 2, 0x123440);
  p.rect(c.x - 3, c.y - 1, 6, 1, 0x0a222c);
  for (let i = 0; i < 12; i++) { const a = hash(i, c.seed) * 6.28, r = 7 + hash(c.seed, i) * 5; p.set(c.x + Math.cos(a) * r, c.y + Math.sin(a) * r * 0.6, i % 2 ? 0xf3f3d6 : 0x4f8f8c); }
}

/** Bubble vent: a pale crusted ring with a dark throat. */
function paintVent(p: Px, c: Clue): void {
  for (let i = 0; i < 3; i++) {
    const x = c.x + [0, -8, 7][i], y = c.y + [0, 4, 3][i], r = i ? 2 : 4;
    p.ellipse(x, y, r + 2, r * 0.6 + 1, 0xdfe6c6); p.ellipse(x, y + 0.4, r + 1, r * 0.6 + 0.4, 0x9db79a);
    p.ellipse(x, y, r - 0.6, Math.max(0.6, r * 0.5), 0x143a46);
  }
}

/** A small fishing boat on her side, half sunk in the sand. */
function paintWreck(p: Px, c: Clue): void {
  const flip = hash(c.seed, 3) > 0.5 ? -1 : 1;
  const s = (x: number, y: number, col: number, a = 1) => p.set(c.x + x * flip, c.y + y, col, a);
  for (let x = -27; x <= 28; x++) for (let y = -3; y <= 11; y++) if ((x / 28) ** 2 + ((y - 4) / 8) ** 2 < 1) s(x + 3, y + 2, 0x0e3c4c, 0.4);
  const half = (x: number) => { const u = (x + 26) / 52; return 9.5 * Math.pow(Math.sin(Math.PI * Math.min(1, u * 0.86 + 0.13)), 0.72); };
  for (let x = -26; x <= 26; x++) {
    const h = half(x), tilt = x * 0.1;
    for (let y = -h; y <= h; y++) {
      const yy = Math.round(y + tilt);
      const rim = y > h - 2.4 || y < -h + 1.4;
      const plank = Math.round(y + 20) % 3 === 0;
      const rib = (x + 40) % 8 < 2;
      if (rim) s(x, yy, y > 0 ? 0x4e4236 : 0xb79a72);
      else if (rib) s(x, yy, 0x8a6f50);
      else if (x > -4 && x < 9 && y > -3) s(x, yy, hash(x, y) > 0.86 ? 0x2c5a5c : 0x12303a); // the hole in her
      else s(x, yy, plank ? 0x3c4a44 : (x + yy) % 7 === 0 ? 0x6f7a5e : 0x5c6452);
    }
    for (let k = 1; k <= 4; k++) if (half(x) > 3) s(x, Math.round(half(x) + tilt) + k, k > 2 ? 0x2b3a3c : 0x5b4a3a);
  }
  // Wheelhouse and the snapped mast across the sand.
  for (let y = -9; y < 2; y++) for (let x = -19; x < -8; x++) s(x, y, y === -9 ? 0xc9c3a2 : y < -5 ? 0x9aa08a : (x > -17 && x < -10 && y < -1) ? 0x1a3c46 : 0x77806f);
  for (let i = 0; i < 26; i++) { s(8 + i, -5 - Math.round(i * 0.45), 0xb79a72); s(8 + i, -4 - Math.round(i * 0.45), 0x54483a); }
  for (let i = 0; i < 30; i++) s(-26 + hash(i, c.seed) * 52, 8 + hash(c.seed, i) * 4, i % 2 ? 0x86bf9f : 0xabd0a6); // sand drifted over her side
}

/** The burrow's tracks: three wandering paths that all lead home. */
function trailPaths(c: Clue): Point[][] {
  const rng = seeded(c.seed);
  const start = rng() * 6.28;
  return [0, 1, 2].map((i) => {
    let a = start + i * 2.1 + (rng() - 0.5) * 0.5, x = c.x, y = c.y;
    const bend = (rng() - 0.5) * 0.09, steps = 30 + Math.floor(rng() * 14), out: Point[] = [];
    for (let k = 0; k < steps; k++) { out.push({ x, y }); x += Math.cos(a) * 1.35; y += Math.sin(a) * 1.35 * TILT; a += bend; }
    return out;
  });
}

// ---------------------------------------------------------------- sprites

const potIcon = (): PixelGrid => {
  const g = new PixelGrid(18, 14, 0, 0);
  g.stamp(1, 1, [
    '...ffffffffff...',
    '..fkmkkmkkmkkf..',
    '.fkmkmkmkmkmkmf.',
    '.fmkkkmkkkmkkkf.',
    'fkkmkkkmkkkmkkmf',
    'fkmkmkmkmkmkmkmf',
    'fmkkkmkkkmkkkmkf',
    'fffffffffffffffd',
    'fkkmkkkmkkkmkkmd',
    'fkmkmkmkmkmkmkmd',
    'fmkkkmkkkmkkkmkd',
    'dddddddddddddddd',
  ], { f: 0xe6ecd8, d: 0x74898c, m: 0xb3c2b2, k: 0x2b4650 });
  g.outline();
  return g;
};

const buoyIcon = (): PixelGrid => {
  const g = new PixelGrid(9, 11, 0, 0);
  g.stamp(1, 1, ['...w...', '...w...', '..ooo..', '.ohooo.', 'ohhooor', 'wwwwwww', 'ooooorr', '.ooorr.', '..rrr..'], { o: 0xf28a30, h: 0xffcf8a, r: 0xb8541e, w: 0xfff2d8 });
  g.outline();
  return g;
};

/** The pot skiff, side on, with the fisher in the stern under a straw hat. Bow to the right. */
const skiff = (who: Person): HTMLCanvasElement => {
  const g = new PixelGrid(SKIFF_W, SKIFF_H, 0, 0), y = SKIFF_H - 11;
  g.stamp(1, y, [
    'wwwwwwwwwwwwwwwwwwwwwwwwwwwww...',
    'rccccccccccccccccccccccccccccww.',
    '.rcccccccccccccccccccccccccccc..',
    '.rddddddddddddddddddddddddddd...',
    '..rrrrrrrrrrrrrrrrrrrrrrrrrr....',
  ], { w: 0xfff3d6, c: 0xe2604a, d: 0xb8423c, r: 0x7e2c34 });
  g.rect(1, y - 4, 2, 5, 0x5d7078); g.rect(1, y - 4, 3, 2, 0x9fb3b2); // outboard
  g.outline();
  const boat = document.createElement('canvas'), out = document.createElement('canvas'), ctx = out.getContext('2d')!, k = 1.25;
  boat.width = SKIFF_W; boat.height = SKIFF_H; g.paint(boat.getContext('2d')!);
  out.width = SKIFF_W * SPRITE_DENSITY; out.height = SKIFF_H * SPRITE_DENSITY;
  ctx.imageSmoothingEnabled = false;
  // One hand on the tiller.
  ctx.drawImage(personCanvas({ ...who, hat: { kind: 'straw', color: 0xf0d8a0, band: 0xc05a40 } }, { ...STAND, legs: 'sit', look: 1, left: [[4.6, 18], [2.4, 20.4]] }, k, { x: -4, y: 0, w: 32, h: 32 }), 2, (y + 1) * SPRITE_DENSITY - Math.round(26 * k));
  ctx.drawImage(boat, 0, 0, out.width, out.height);
  return out;
};

/** Crab from above, 11 x 8, in two leg poses. */
const CRAB = [
  ['.c.......c.', 'cc..o.o..cc', '.lccchccl..', 'l.chhccco.l', '.lccccccl..', 'l..lcccl..l'],
  ['c.........c', 'cc..o.o..cc', '..lchhccl.l', '.lchccccl..', 'l.lcccccl.l', '.l.lccl..l.'],
];
const CRAB_INK: Record<string, number> = { c: 0xe2703a, h: 0xffb072, o: 0x141020, l: 0xa03c30 };

function bakeGrid(scene: Phaser.Scene, key: string, g: PixelGrid): void {
  if (scene.textures.exists(key)) scene.textures.remove(key);
  const tex = scene.textures.createCanvas(key, g.w, g.h)!;
  g.paint(tex.getContext());
  tex.refresh();
}

export function ensureSpotSprites(scene: Phaser.Scene, who: Person): void {
  addHiResTexture(scene, 'spot-skiff', skiff(who)); // repainted each visit: the avatar may have changed
  if (scene.textures.exists('spot-pot')) return;
  bakeGrid(scene, 'spot-pot', potIcon());
  bakeGrid(scene, 'spot-buoy', buoyIcon());
}

// ---------------------------------------------------------------- the live map

interface Kelp { x: number; y: number; h: number; ph: number; tone: number; }
interface Crab { path: Point[]; at: number; to: number; wait: number; speed: number; ph: number; }
interface Shrimp { x: number; y: number; ph: number; }
interface Bubble { x: number; y: number; top: number; r: number; ph: number; }

const KELP = [[0x4c5a2c, 0x7a7c34, 0xc4ac4c], [0x3c5a34, 0x5f7c38, 0xa9b850], [0x5a4a28, 0x8a6c30, 0xd8a84a]];

export class SeafloorView {
  /** What the 3D set replaces: the ground and the light on it. Clues that move, murk and tackle stay. */
  readonly scenery: Phaser.GameObjects.GameObject[];
  private life: Phaser.GameObjects.Graphics;
  private kelpG: Phaser.GameObjects.Graphics;
  private bubbleG: Phaser.GameObjects.Graphics;
  private light: Phaser.GameObjects.TileSprite[];
  private murk: Phaser.GameObjects.Image;
  private kelp: Kelp[] = [];
  private crabs: Crab[] = [];
  private shrimp: Shrimp[] = [];
  private bubbles: Bubble[] = [];
  private vents: { x: number; y: number; next: number }[] = [];
  private fish = { x: -60, y: 150, dir: 1 };
  private t = 0;

  constructor(scene: Phaser.Scene, private map: Seafloor, private still: boolean) {
    this.grow();
    const key = 'spot-floor';
    if (scene.textures.exists(key)) scene.textures.remove(key);
    const floor = scene.add.image(0, 0, texture(scene, key, () => this.paintFloor())).setOrigin(0).setDepth(0);
    texture(scene, 'spot-light', paintLight);
    this.light = [0, 1].map((i) => scene.add.tileSprite(0, 0, W, H, 'spot-light').setOrigin(0).setDepth(1).setBlendMode(Phaser.BlendModes.ADD).setAlpha(i ? 0.1 : 0.15));
    this.scenery = [floor, ...this.light];
    this.life = scene.add.graphics().setDepth(2);
    this.kelpG = scene.add.graphics().setDepth(4);
    this.bubbleG = scene.add.graphics().setDepth(8);
    this.murk = scene.add.image(W / 2, H / 2, texture(scene, 'spot-murk', paintMurk)).setDepth(9);
  }

  private roots: { rock: Clue; rx: number; ry: number }[] = [];
  private trails = new Map<Clue, Point[][]>();

  /** Lay out everything that moves. Rock sizes and trails are shared with the painter. */
  private grow(): void {
    for (const c of this.map.clues) {
      const rng = seeded(c.seed + 7);
      if (c.kind === 'kelp') this.roots.push({ rock: c, rx: 17 + rng() * 4, ry: 9 + rng() * 2 });
      else if (c.kind === 'trail') {
        const paths = trailPaths(c);
        this.trails.set(c, paths);
        paths.forEach((path, i) => { if (i < 2) this.crabs.push({ path, at: 6 + rng() * 20, to: 0, wait: rng() * 2, speed: 16 + rng() * 10, ph: rng() * 6 }); });
      } else if (c.kind === 'shrimp') for (let i = 0; i < 15; i++) { const a = rng() * 6.28, r = Math.sqrt(rng()) * 15; this.shrimp.push({ x: c.x + Math.cos(a) * r, y: c.y + Math.sin(a) * r * TILT, ph: rng() * 20 }); }
      else if (c.kind === 'bubbles') this.vents.push({ x: c.x, y: c.y, next: rng() });
    }
  }

  set!: FloorSet;
  private paintFloor(): Px {
    const p = new Px(W, H), { map } = this;
    paintGround(p, map.seed);
    for (const [c, paths] of this.trails) paintBurrow(p, c, paths);
    for (const c of map.clues) if (c.kind === 'bubbles') paintVent(p, c); else if (c.kind === 'wreck') paintWreck(p, c);
    const set: FloorSet = (this.set = { bare: new Px(W, H), cells: [], kelp: this.kelp });
    set.bare.data.set(p.data);
    // Bare rock, and the reef's edge crowding in at the corners of the map.
    const rocks = map.stones.map((s, i) => ({ ...s, rx: 10 + (i % 3) * 5, ry: 6 + (i % 3) * 3 }));
    for (const [x, y, rx, ry] of [[4, 20, 46, 20], [474, 14, 40, 22], [-2, 262, 44, 20], [482, 256, 46, 22]]) rocks.push({ x, y, rx, ry });
    for (const r of rocks) paintRock(p, r.x, r.y, r.rx, r.ry, 5, r.x + r.y, false, set);
    for (const { rock, rx, ry } of this.roots) {
      const rng = seeded(rock.seed + 3);
      for (const at of paintRock(p, rock.x, rock.y, rx, ry, 5, rock.seed % 97, true, set)) for (let i = 0; i < 2; i++) {
        this.kelp.push({ x: at.x + Math.round((rng() - 0.5) * 4), y: at.y, h: 13 + Math.floor(rng() * 13), ph: rng() * 6, tone: Math.floor(rng() * 3) });
      }
    }
    this.kelp.sort((a, b) => a.y - b.y);
    return p;
  }

  /** A sonar ping reaches this point: crabs bolt and shrimp flash. Radius is in ground units. */
  startle(x: number, y: number, r: number, dt: number): void {
    for (const c of this.crabs) {
      const p = c.path[Math.floor(c.at)];
      if (c.wait > 0 && Math.abs(groundDist(x, y, p.x, p.y) - r) < 130 * dt + 2) c.wait = 0;
    }
  }

  /** A good pot just landed: every crab nearby comes for the bait. */
  lure(x: number, y: number): void {
    for (const c of this.crabs) {
      const home = c.path[0];
      if (groundDist(x, y, home.x, home.y) > 60) continue;
      let best = 0;
      c.path.forEach((p, i) => { if (groundDist(x, y, p.x, p.y) < groundDist(x, y, c.path[best].x, c.path[best].y)) best = i; });
      c.to = best; c.wait = 0; c.speed = 38;
    }
  }

  update(dt: number, look: Point, ping: number): void {
    const t = (this.t += dt);
    const drift = this.still ? 0 : t;
    this.light[0].setTilePosition(Math.round(drift * 5), Math.round(drift * 3));
    this.light[1].setTilePosition(Math.round(-drift * 4 + 60), Math.round(drift * 4 + 30));
    this.murk.setPosition(Math.round(look.x), Math.round(look.y));

    const g = this.life.clear();
    this.paintFish(g, dt);
    for (const c of this.crabs) this.runCrab(g, c, dt);
    for (const s of this.shrimp) {
      // They flick about in place; each one catches the light for a moment as it turns.
      const hop = Math.floor(t * 0.9 + s.ph);
      const x = Math.round(s.x + (hash(hop, s.ph) - 0.5) * 7), y = Math.round(s.y + (hash(s.ph, hop) - 0.5) * 5);
      const lit = (t * 0.9 + s.ph) % 1 < 0.2 || (ping > 0 && Math.abs(groundDist(look.x, look.y, x, y) - ping) < 7);
      g.fillStyle(0xd8604f, 0.95).fillRect(x, y, 3, 1).fillRect(x - 1, y + 1, 1, 1);
      g.fillStyle(0xffc6b2, 1).fillRect(x + 1, y - 1, 2, 1);
      if (lit) g.fillStyle(0xfffbe6, 1).fillRect(x, y - 1, 3, 1).fillRect(x + 1, y - 2, 1, 3);
    }

    const k = this.kelpG.clear();
    for (const b of this.kelp) {
      const [dark, body, tip] = KELP[b.tone];
      for (let i = 0; i < b.h; i += 2) {
        const f = i / b.h;
        const x = Math.round(b.x + Math.sin(drift * 1.1 + b.ph + f * 2.6) * f * 4 + f * 3), y = b.y - i;
        k.fillStyle(f < 0.25 ? dark : f > 0.75 ? tip : body, 1).fillRect(x, y, 2, 2);
        if (i % 4 === 2 && f < 0.9) k.fillRect(x + ((i / 4) % 2 ? 2 : -2), y - 1, 2, 1);
      }
    }

    const b = this.bubbleG.clear();
    for (const v of this.vents) {
      v.next -= dt;
      if (v.next <= 0) { v.next = 0.09 + Math.random() * 0.26; const side = [0, 0, -8, 7][Math.floor(Math.random() * 4)]; this.bubbles.push({ x: v.x + side, y: v.y + (side ? 3 : 0), top: v.y - 30 - Math.random() * 16, r: 1, ph: Math.random() * 6 }); }
    }
    for (const q of this.bubbles) {
      q.y -= (13 + q.r * 5) * dt;
      q.r = Math.min(3, q.r + dt * 0.8);
      const x = Math.round(q.x + Math.sin(t * 3 + q.ph) * 1.6), y = Math.round(q.y), r = Math.round(q.r);
      b.fillStyle(0xeafcf6, 0.85).fillRect(x, y, r, r);
      if (r > 2) b.fillStyle(0x7fc6bd, 0.9).fillRect(x + 1, y + 1, 1, 1);
    }
    this.bubbles = this.bubbles.filter((q) => q.y > q.top);
  }

  private runCrab(g: Phaser.GameObjects.Graphics, c: Crab, dt: number): void {
    if (c.wait > 0) c.wait -= dt;
    else {
      const step = Math.min(Math.abs(c.to - c.at), c.speed * dt);
      c.at += Math.sign(c.to - c.at) * step;
      if (Math.abs(c.to - c.at) < 0.5) {
        // Home or the far end: rest, then scuttle off again.
        c.wait = c.speed > 30 ? 3 : 0.6 + Math.random() * 2.4;
        c.speed = 16 + Math.random() * 10;
        c.to = c.at < c.path.length / 2 ? c.path.length - 2 - Math.random() * 8 : 3 + Math.random() * 5;
      }
    }
    const p = c.path[Math.max(0, Math.min(c.path.length - 1, Math.round(c.at)))];
    const rows = CRAB[c.wait > 0 ? 0 : Math.floor(this.t * 12 + c.ph) % 2];
    const x0 = Math.round(p.x) - 5, y0 = Math.round(p.y) - 4;
    g.fillStyle(0x0e3c4c, 0.35).fillRect(x0 + 1, y0 + 4, 10, 3);
    rows.forEach((row, y) => [...row].forEach((ch, x) => { if (ch !== '.') g.fillStyle(CRAB_INK[ch], 1).fillRect(x0 + x, y0 + y, 1, 1); }));
  }

  /** A shoal passing over, seen as shadows on the sand. */
  private paintFish(g: Phaser.GameObjects.Graphics, dt: number): void {
    const f = this.fish;
    f.x += f.dir * 20 * dt;
    if (f.x < -90 || f.x > W + 90) { f.dir = Math.random() < 0.5 ? 1 : -1; f.x = f.dir > 0 ? -80 : W + 80; f.y = 70 + Math.random() * 140; }
    for (let i = 0; i < 9; i++) {
      const x = Math.round(f.x - f.dir * (i % 3) * 13 + Math.floor(i / 3) * 6), y = Math.round(f.y + Math.floor(i / 3) * 9 + (i % 2) * 4 + Math.sin(this.t * 1.6 + i) * 1.5);
      g.fillStyle(0x15505e, 0.55).fillRect(x, y, 6, 2).fillRect(x + 1, y - 1, 4, 1).fillRect(f.dir > 0 ? x - 2 : x + 6, y - 1 + (Math.floor(this.t * 7 + i) % 2), 2, 2);
    }
  }
}

/** Dappled light: the edges between drifting cells, on a tile that repeats. */
function paintLight(): Px {
  const S = 128, p = new Px(S, S);
  const pts = Array.from({ length: 22 }, (_, i) => ({ x: hash(i, 1) * S, y: hash(1, i) * S }));
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    let a = 1e9, b = 1e9;
    for (const q of pts) {
      let dx = Math.abs(q.x - x), dy = Math.abs(q.y - y);
      if (dx > S / 2) dx = S - dx;
      if (dy > S / 2) dy = S - dy;
      const d = Math.hypot(dx, dy * 1.5);
      if (d < a) { b = a; a = d; } else if (d < b) b = d;
    }
    const e = b - a;
    if (e < 1.6) p.set(x, y, 0xf4ffe0); else if (e < 4 && bayer(x, y) > e / 5) p.set(x, y, 0xbfe8d0, 0.6);
  }
  return p;
}

/** Deeper water away from the skiff: clear under the sonar, dim beyond it. */
function paintMurk(): Px {
  const p = new Px(MURK_W, MURK_H);
  const deep = lerpRGB(rgb(0x0b3a50), rgb(0x0a2c44), 0.4);
  for (let y = 0; y < MURK_H; y++) for (let x = 0; x < MURK_W; x++) {
    const d = Math.hypot(x - MURK_W / 2, (y - MURK_H / 2) / 0.8);
    const f = clamp01((d - 62) / 110) * 4, lo = Math.floor(f);
    const step = Math.min(4, lo + (f - lo > bayer(x, y) ? 1 : 0));
    if (step) p.set(x, y, deep, step * 0.115);
  }
  return p;
}
