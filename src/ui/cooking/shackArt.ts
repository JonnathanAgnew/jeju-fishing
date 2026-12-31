// Beach Grill backdrop: a moonlit Jeju beach charcoal shack, drawn as pixel art in 480x270 world units.
//
// Static scenery (sky, stars, moon, Hallasan, sea, sand, bamboo posts, thatch, counter, prep shelf with
// spice jars and squeeze bottles, cooler, boombox, wooden prep surface) is painted once into a canvas
// texture. Everything that moves is redrawn per frame from delta time: twinkling stars, the moon's
// glitter on the waves, rolling crests and tide foam, Edison string lights, the neon fish sign, a sand
// crab that wanders by now and then, boombox notes, a fish tail flicking out of the cooler, and the
// charcoal coals under the three grates, whose glow follows the live grill temperature.
//
// Nothing here is interactive and everything sits below the gameplay depths, so clicks on guests and
// grates are never blocked.
import Phaser from 'phaser';
import { state } from '../../state/GameState';
import { addLeaningBoard } from '../surf/boardArt';
import { bayer, css, ditherGradient, lerpRGB, rgb, silhouette } from '../art';

const W = 480;
const H = 270;
const BG_KEY = 'shack-bg-v1';
const BG_JUICER_KEY = 'shack-bg-juicer-v1';
const GLOW_KEY = 'shack-glow-v1';
const COALGLOW_KEY = 'shack-coalglow-v1';
const NEON_KEY = 'shack-neon-v1';
const NEON_GLOW_KEY = 'shack-neon-glow-v1';

const HORIZON = 64;
const SHORE = 96;
const COUNTER_Y = 108;
const MOON = { x: 318, y: 30, r: 8 };
const NEON = { x: 148, y: 25 }; // top-left of the 30x17 sign, in the gap between the first two tickets
const COOLER = { x: 14, y: 156 };
const BOOMBOX = { x: 60, y: 160 };
const SHELF_X = 382;

/** Grill geometry the coals are drawn under. */
export interface GrillGeom { left: number; right: number; grateY: number; slotX: readonly number[]; }

// Charcoal ramp, dead to white-hot.
const COAL_RAMP = [0x1c161a, 0x34262a, 0x6a2618, 0xb23c18, 0xe86a22, 0xffa640, 0xffdc8a].map(rgb);
const SEASON_JAR_COLORS = [0xeeeeee, 0x8a8a8a, 0xd4882a, 0x7cc456, 0xe0402a];

function mulberry(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const hex = (c: number, a = 1) => css(rgb(c), a);
function rect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, c: number, a = 1) {
  ctx.fillStyle = hex(c, a);
  ctx.fillRect(x, y, w, h);
}
function disc(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, c: number, a = 1) {
  ctx.fillStyle = hex(c, a);
  for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (x * x + y * y <= r * r + r * 0.4) ctx.fillRect(cx + x, cy + y, 1, 1);
}

/** Wire sag: scalloped between hooks every 80 px. */
export function wireY(x: number, base: number, sag: number): number {
  const seg = 80;
  const f = (((x - 8) % seg) + seg) % seg / seg;
  return Math.round(base + Math.sin(f * Math.PI) * sag);
}
const WIRES = [{ base: 11, sag: 7 }, { base: 15, sag: 9 }];

// ---------- static textures ----------

/** Squeeze bottles and a lemon on the lower prep shelf. */
function paintBottles(ctx: CanvasRenderingContext2D, sx: number) {
  const bottles = [[0x4a2a18, 0xd03a2a], [0xfff0c0, 0xf0c030], [0xe6e6b4, 0x5ab06a], [0xffa830, 0x2a8a50]];
  bottles.forEach(([body, cap], i) => {
    const x = sx + 6 + i * 16, y = 162;
    rect(ctx, x - 1, y - 1, 9, 17, 0x0c0a12);
    rect(ctx, x, y + 3, 7, 13, body);
    rect(ctx, x + 1, y + 4, 1, 10, 0xffffff, 0.45);
    rect(ctx, x + 5, y + 4, 1, 11, 0x000000, 0.25);
    rect(ctx, x + 1, y, 5, 3, cap);
    rect(ctx, x + 3, y - 3, 1, 3, cap);
  });
  // A lemon by the bottles.
  rect(ctx, sx + 72, 172, 7, 6, 0x0c0a12);
  rect(ctx, sx + 73, 173, 5, 4, 0xf5d94a);
  rect(ctx, sx + 74, 173, 2, 1, 0xfff6b0);
}

/** With the juicer stand (v0.8) on the right of the deck, the spice jars move to a shelf over the cooler. */
function paintBackground(scene: Phaser.Scene, juicer: boolean): string {
  const key = juicer ? BG_JUICER_KEY : BG_KEY;
  if (scene.textures.exists(key)) return key;
  const tex = scene.textures.createCanvas(key, W, H)!;
  const ctx = tex.getContext();
  const rnd = mulberry(1312);

  // Night sky, darkest at the zenith, a hint of violet at the horizon.
  ditherGradient(ctx, 0, 0, W, HORIZON, [0x050716, 0x0b1132, 0x18194a, 0x2f2764], 10);
  for (let i = 0; i < 120; i++) {
    const x = Math.floor(rnd() * W), y = Math.floor(rnd() * (HORIZON - 8));
    const warm = i % 11 === 0;
    rect(ctx, x, y, 1, 1, warm ? 0xffe6a8 : 0xdfe8ff, 0.45 + rnd() * 0.5);
  }
  // Moon with a dithered halo and a few craters.
  for (let y = -18; y <= 18; y++) for (let x = -18; x <= 18; x++) {
    const d = Math.sqrt(x * x + y * y);
    if (d > MOON.r + 1 && d < 18 && bayer(MOON.x + x, MOON.y + y) < 0.32 * (1 - (d - MOON.r) / 10)) rect(ctx, MOON.x + x, MOON.y + y, 1, 1, 0xbfc4ff, 0.35);
  }
  disc(ctx, MOON.x, MOON.y, MOON.r, 0xfff3cf);
  disc(ctx, MOON.x + 2, MOON.y + 1, MOON.r - 2, 0xfff8e2);
  [[-3, -2, 2], [2, 3, 1], [-1, 4, 1], [3, -3, 1]].forEach(([x, y, s]) => rect(ctx, MOON.x + x, MOON.y + y, s, s, 0xe6d9ae));

  // Hallasan's broad shield silhouette and the Seongsan tuff cone far off.
  silhouette(ctx, 0, W, HORIZON, (x) => {
    const d = (x - 130) / 190;
    return Math.abs(d) > 1 ? 0 : 17 * Math.pow(Math.cos((d * Math.PI) / 2), 1.5) + (Math.abs(d) < 0.12 ? -1 : 0);
  }, hex(0x1a1840));
  silhouette(ctx, 380, 460, HORIZON, (x) => {
    const d = Math.abs(x - 420) / 26;
    return d > 1 ? 0 : d < 0.45 ? 9 : 9 * (1 - (d - 0.45) / 0.55);
  }, hex(0x141232));

  // Sea, with faint static swell lines.
  ditherGradient(ctx, 0, HORIZON, W, SHORE - HORIZON, [0x1a2a62, 0x101c46, 0x0a1232], 6);
  for (let y = HORIZON + 3; y < SHORE - 2; y += 4) for (let x = 0; x < W; x++) {
    if (bayer(x >> 1, y) < 0.12 && ((x + y * 7) % 23) < 9) rect(ctx, x, y, 1, 1, 0x3c4c8a, 0.6);
  }
  // Moonlit sand (cool, blue-grey) with a darker wet band at the shore.
  ditherGradient(ctx, 0, SHORE, W, COUNTER_Y - SHORE, [0x3e3c5c, 0x5a5570, 0x4a4258], 5);
  for (let i = 0; i < 60; i++) rect(ctx, Math.floor(rnd() * W), SHORE + 3 + Math.floor(rnd() * 9), 1, 1, 0x8a86a0, 0.6);

  // Foreground prep surface: dark planks lit warm toward the grill.
  ditherGradient(ctx, 0, COUNTER_Y + 10, W, H - COUNTER_Y - 10, [0x3c2620, 0x2a1a1a, 0x1a1016, 0x120a10], 8);
  for (let y = COUNTER_Y + 22; y < H; y += 13) rect(ctx, 0, y, W, 1, 0x0c060a, 0.7);
  for (let y = COUNTER_Y + 23; y < H; y += 13) rect(ctx, 0, y, W, 1, 0x5a3a2a, 0.25);
  for (let y = COUNTER_Y + 10; y < H; y++) for (let x = 0; x < W; x++) {
    const d = Math.hypot((x - 248) / 190, (y - 190) / 70);
    if (d < 1 && bayer(x, y) < (1 - d) * 0.35) rect(ctx, x, y, 1, 1, 0xa0502a, 0.35);
  }

  // Bamboo counter the guests lean on.
  rect(ctx, 0, COUNTER_Y, W, 3, 0x9a6a3a);
  rect(ctx, 0, COUNTER_Y, W, 1, 0xd4a060);
  rect(ctx, 0, COUNTER_Y + 3, W, 7, 0x6a4424);
  for (let x = 0; x < W; x += 5) {
    rect(ctx, x, COUNTER_Y + 3, 4, 7, x % 10 ? 0xa88a48 : 0x947a3c);
    rect(ctx, x, COUNTER_Y + 3, 1, 7, 0xd8c078, 0.6);
    rect(ctx, x, COUNTER_Y + 6, 4, 1, 0x5e4a22);
  }
  rect(ctx, 0, COUNTER_Y + 10, W, 1, 0x1a0e0c);

  // Bamboo posts at both edges of the shack.
  for (const px of [0, W - 7]) {
    rect(ctx, px, 0, 7, COUNTER_Y, 0xa88a48);
    rect(ctx, px + 1, 0, 2, COUNTER_Y, 0xd8c078);
    rect(ctx, px + 5, 0, 2, COUNTER_Y, 0x6e5a2a);
    for (let y = 14; y < COUNTER_Y; y += 19) { rect(ctx, px, y, 7, 2, 0x5e4a22); rect(ctx, px, y - 1, 7, 1, 0xe4cc84, 0.7); }
  }
  // Thatched roof edge with a ragged fringe.
  rect(ctx, 0, 0, W, 6, 0x4a3418);
  for (let x = 0; x < W; x++) {
    const len = 6 + Math.floor(((Math.sin(x * 1.7) + Math.sin(x * 0.37)) * 0.5 + 1) * 2.5);
    rect(ctx, x, 0, 1, len, x % 3 === 0 ? 0x8a6a30 : x % 3 === 1 ? 0x6e5222 : 0x5a4218);
  }
  rect(ctx, 0, 1, W, 1, 0xb08a48, 0.6);

  // String-light wires.
  for (const w of WIRES) for (let x = 7; x < W - 7; x++) rect(ctx, x, wireY(x, w.base, w.sag), 1, 1, 0x1a1420);
  // Neon sign hangers.
  rect(ctx, NEON.x + 4, 6, 1, NEON.y - 6, 0x2a2430);
  rect(ctx, NEON.x + 25, 6, 1, NEON.y - 6, 0x2a2430);

  // Prep shelf with spice jars (top) and squeeze bottles (bottom).
  const sx = juicer ? 3 : SHELF_X, sw = 94, jarY = juicer ? 126 : 138;
  for (const y of juicer ? [138] : [150, 178]) {
    rect(ctx, sx, y, sw, 3, 0x8a5a30);
    rect(ctx, sx, y, sw, 1, 0xc08850);
    rect(ctx, sx, y + 3, sw, 1, 0x1a0e0a);
    rect(ctx, sx + 4, y + 3, 2, 5, 0x5a3a20);
    rect(ctx, sx + sw - 6, y + 3, 2, 5, 0x5a3a20);
  }
  SEASON_JAR_COLORS.forEach((c, i) => {
    const x = sx + 5 + i * 18, y = jarY;
    rect(ctx, x - 1, y - 1, 12, 13, 0x0c0a12);
    rect(ctx, x, y + 2, 10, 10, 0xcfe6f0, 0.55);        // glass
    rect(ctx, x + 1, y + 5, 8, 7, c);                    // spice
    rect(ctx, x + 1, y + 5, 8, 1, lerpHex(c, 0xffffff, 0.35));
    rect(ctx, x + 1, y + 3, 1, 8, 0xffffff, 0.55);       // glint
    rect(ctx, x, y, 10, 2, 0xb08a50);                    // cork lid
    rect(ctx, x + 2, y + 7, 6, 3, 0xf2ead0);             // label
    rect(ctx, x + 3, y + 8, 4, 1, c === 0xeeeeee ? 0x8a8a8a : c);
  });
  if (!juicer) paintBottles(ctx, sx);

  // Yeti-style cooler (left) and a boombox.
  const cx = COOLER.x, cy = COOLER.y;
  rect(ctx, cx - 1, cy - 1, 34, 23, 0x0c0a12);
  rect(ctx, cx, cy + 5, 32, 16, 0xe8eef0);
  rect(ctx, cx, cy + 18, 32, 3, 0xb8c4cc);
  rect(ctx, cx, cy, 32, 5, 0x3fc6c0);
  rect(ctx, cx, cy, 32, 1, 0x8ae6e0);
  rect(ctx, cx + 3, cy + 9, 6, 6, 0xf39a2b);  // sticker
  rect(ctx, cx + 4, cy + 11, 4, 2, 0xfff0c0);
  rect(ctx, cx + 22, cy + 8, 7, 2, 0x8a96a0); // latch
  const bx = BOOMBOX.x, by = BOOMBOX.y;
  rect(ctx, bx + 8, by - 5, 18, 2, 0x2a2430); // handle
  rect(ctx, bx + 8, by - 5, 2, 5, 0x2a2430);
  rect(ctx, bx + 24, by - 5, 2, 5, 0x2a2430);
  rect(ctx, bx + 30, by - 14, 1, 14, 0x8a8a96); // antenna
  rect(ctx, bx - 1, by - 1, 36, 19, 0x0c0a12);
  rect(ctx, bx, by, 34, 17, 0x3a3446);
  rect(ctx, bx, by, 34, 1, 0x6a6278);
  for (const ox of [7, 27]) { disc(ctx, bx + ox, by + 9, 5, 0x18141e); disc(ctx, bx + ox, by + 9, 2, 0x4a4458); }
  rect(ctx, bx + 13, by + 4, 8, 4, 0x6ad0c8, 0.85); // tape window
  rect(ctx, bx + 13, by + 11, 8, 2, 0x1a1620);

  tex.refresh();
  return key;
}

function lerpHex(a: number, b: number, t: number): number {
  const c = lerpRGB(rgb(a), rgb(b), t);
  return (c[0] << 16) | (c[1] << 8) | c[2];
}

/** Soft dithered round glow (white; tinted at use). */
function paintGlow(scene: Phaser.Scene, key: string, w: number, h: number, strength: number) {
  if (scene.textures.exists(key)) return;
  const tex = scene.textures.createCanvas(key, w, h)!;
  const ctx = tex.getContext();
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const d = Math.hypot((x + 0.5 - w / 2) / (w / 2), (y + 0.5 - h / 2) / (h / 2));
    if (d >= 1) continue;
    const a = Math.pow(1 - d, 1.6) * strength;
    if (a > bayer(x, y) * 0.25) rect(ctx, x, y, 1, 1, 0xffffff, Math.min(1, a));
  }
  tex.refresh();
}

/** Neon fish: cyan body tube, pink tail and eye, on a dark backing board. */
function paintNeon(scene: Phaser.Scene) {
  if (scene.textures.exists(NEON_KEY)) return;
  const rows = [
    '..............................',
    '.bbbbbbbbbbbbbbbbbbbbbbbbbbbb.',
    '.b..........................b.',
    '.b.......cccccccc...........b.',
    '.b.....cc........cc.....pp..b.',
    '.b....c....e.......c...p.p..b.',
    '.b...c......c.......c.p..p..b.',
    '.b...c...............cp..p..b.',
    '.b...c......c.......c.p..p..b.',
    '.b....c............c...p.p..b.',
    '.b.....cc........cc.....pp..b.',
    '.b.......cccccccc...........b.',
    '.b..........................b.',
    '.b...yy.yy.y..y.yy.yy.yy.y..b.',
    '.b..........................b.',
    '.bbbbbbbbbbbbbbbbbbbbbbbbbbbb.',
    '..............................',
  ];
  const pal: Record<string, number> = { b: 0x2a2234, c: 0x6af4ff, p: 0xff6ab4, e: 0xff6ab4, y: 0xffd27a };
  const tex = scene.textures.createCanvas(NEON_KEY, rows[0].length, rows.length)!;
  const ctx = tex.getContext();
  rect(ctx, 1, 1, rows[0].length - 2, rows.length - 2, 0x120e1c, 0.92);
  rows.forEach((r, y) => [...r].forEach((ch, x) => { if (pal[ch]) rect(ctx, x, y, 1, 1, pal[ch]); }));
  tex.refresh();
}

// ---------- live scene ----------

interface Coal { x: number; y: number; w: number; h: number; phase: number; speed: number; bias: number; }
interface Spark { x: number; y: number; vx: number; vy: number; life: number; max: number; kind: 'ember' | 'note' | 'smoke'; img?: Phaser.GameObjects.Image; }
interface Bulb { x: number; y: number; img: Phaser.GameObjects.Image; halo: Phaser.GameObjects.Image; phase: number; warm: boolean; }

export class BeachShackArt {
  private t = 0;
  private fx: Phaser.GameObjects.Graphics;
  private embers: Phaser.GameObjects.Graphics;
  private coalG: Phaser.GameObjects.Graphics | null = null;
  private coalGlow: Phaser.GameObjects.Image | null = null;
  private coals: Coal[] = [];
  private sparks: Spark[] = [];
  private bulbs: Bulb[] = [];
  private twinkles: { x: number; y: number; phase: number; speed: number }[] = [];
  private glitter: { x: number; y: number; w: number }[] = [];
  private glitterAcc = 0;
  private neon: Phaser.GameObjects.Image;
  private neonGlow: Phaser.GameObjects.Image;
  private neonFlicker = 0; // seconds left in a flicker burst
  private neonNext = 5;
  private crab = { active: false, x: 0, dir: 1, wait: 9, pause: 0, step: 0 };
  private noteAcc = 0;
  private tail = { wait: 7, t: 0 };
  private emberAcc = 0;
  private wispAcc = 0;
  private heat = 0.4;
  private lidClosed = false;

  constructor(private scene: Phaser.Scene, private grill: GrillGeom | null, juicer: boolean) {
    const bg = paintBackground(scene, juicer);
    paintGlow(scene, GLOW_KEY, 15, 15, 0.9);
    paintGlow(scene, COALGLOW_KEY, 260, 56, 0.8);
    paintNeon(scene);
    paintGlow(scene, NEON_GLOW_KEY, 46, 32, 0.55);

    scene.add.image(0, 0, bg).setOrigin(0).setDepth(-20);
    // v0.6: your latest custom surfboard leans on the counter between the boombox and the grill.
    if (state.lastSurfboard) addLeaningBoard(scene, state.lastSurfboard, { x: 103, footY: 184, len: 62, angle: 7, night: true }).setDepth(-16);
    this.fx = scene.add.graphics().setDepth(-15);
    // Embers draw above the grill body and smoke wisps, under the plated-fish FX.
    this.embers = scene.add.graphics().setDepth(4);

    const rnd = mulberry(77);
    for (let i = 0; i < 18; i++) this.twinkles.push({ x: Math.floor(rnd() * W), y: 8 + Math.floor(rnd() * (HORIZON - 16)), phase: rnd() * 6.28, speed: 0.8 + rnd() * 2 });

    // Edison bulbs: a warm filament dot and an additive halo each.
    WIRES.forEach((w, wi) => {
      for (let x = 16 + wi * 8; x < W - 12; x += 16) {
        const y = wireY(x, w.base, w.sag) + 1;
        const warm = (x / 16 + wi) % 3 !== 0;
        const halo = scene.add.image(x, y + 1, GLOW_KEY).setTint(warm ? 0xffb860 : 0xffe0a0).setBlendMode(Phaser.BlendModes.ADD).setDepth(-14);
        const img = scene.add.image(x, y, 'px').setOrigin(0.5, 0).setScale(2, 3).setTint(warm ? 0xffc870 : 0xfff0c0).setDepth(-13);
        this.bulbs.push({ x, y, img, halo, phase: rnd() * 6.28, warm });
      }
    });

    this.neonGlow = scene.add.image(NEON.x + 15, NEON.y + 8, NEON_GLOW_KEY).setTint(0x6af4ff).setBlendMode(Phaser.BlendModes.ADD).setDepth(-14);
    this.neon = scene.add.image(NEON.x, NEON.y, NEON_KEY).setOrigin(0).setDepth(-13);

    if (grill) {
      this.coalGlow = scene.add.image(Math.round((grill.left + grill.right) / 2), grill.grateY + 8, COALGLOW_KEY)
        .setTint(0xff7a30).setBlendMode(Phaser.BlendModes.ADD).setDepth(2);
      this.coalG = scene.add.graphics().setDepth(-2);
      for (const sx of grill.slotX) {
        for (let x = sx - 34; x < sx + 34; x += 4) {
          this.coals.push({ x, y: grill.grateY + 15, w: 4, h: 3, phase: rnd() * 6.28, speed: 1.5 + rnd() * 2.5, bias: rnd() });
          if (rnd() < 0.7) this.coals.push({ x: x + 2, y: grill.grateY + 12, w: 3 + Math.floor(rnd() * 2), h: 3, phase: rnd() * 6.28, speed: 2 + rnd() * 3, bias: rnd() });
        }
      }
    }
  }

  /** Current coal glow color, for the grill's vents. */
  ventColor(): number {
    const c = COAL_RAMP[Math.min(COAL_RAMP.length - 1, Math.round(this.heat * (COAL_RAMP.length - 1.5)))];
    return (c[0] << 16) | (c[1] << 8) | c[2];
  }

  /** heat01: 0 at the open-lid floor, 1 at max temperature. */
  update(dtRaw: number, heat01: number, lidClosed: boolean): void {
    const dt = Math.min(dtRaw, 0.05);
    this.t += dt;
    this.heat = Phaser.Math.Clamp(heat01, 0, 1);
    this.lidClosed = lidClosed;
    const g = this.fx;
    g.clear();
    this.embers.clear();

    // Stars twinkle.
    for (const s of this.twinkles) {
      const a = 0.35 + 0.65 * Math.max(0, Math.sin(this.t * s.speed + s.phase));
      g.fillStyle(0xf4f2ff, a).fillRect(s.x, s.y, 1, 1);
      if (a > 0.9) g.fillStyle(0xf4f2ff, 0.4).fillRect(s.x - 1, s.y, 3, 1).fillRect(s.x, s.y - 1, 1, 3);
    }

    // Moon glitter: a shimmering column on the waves, re-rolled ~8 times a second.
    this.glitterAcc -= dt;
    if (this.glitterAcc <= 0) {
      this.glitterAcc = 0.12;
      this.glitter = [];
      for (let y = HORIZON + 1; y < SHORE - 1; y += 2) {
        const spread = 2 + (y - HORIZON) * 0.45;
        const n = 1 + Math.floor((y - HORIZON) / 9);
        for (let k = 0; k < n; k++) this.glitter.push({ x: Math.round(MOON.x + (Math.random() * 2 - 1) * spread), y, w: 1 + Math.floor(Math.random() * 3) });
      }
    }
    for (const p of this.glitter) g.fillStyle(0xfff4d0, 0.75).fillRect(p.x, p.y, p.w, 1);

    // Rolling crests.
    for (let i = 0; i < 4; i++) {
      const y = HORIZON + 8 + i * 6;
      const off = (this.t * (6 + i * 3)) % 40;
      for (let x = -40 + off; x < W; x += 40) g.fillStyle(0x6a7cc0, 0.35 + i * 0.1).fillRect(Math.round(x + i * 13), y, 6 + i * 2, 1);
    }
    // Tide foam sliding up and back.
    const tide = Math.sin(this.t * 0.7) * 1.6;
    for (let x = 0; x < W; x += 2) {
      const y = Math.round(SHORE - 1 + tide + Math.sin(x * 0.11 + this.t * 1.3) * 0.9);
      g.fillStyle(0xe8f2ff, 0.55 + 0.25 * Math.sin(x * 0.4 + this.t * 2)).fillRect(x, y, 2, 1);
      if ((x + Math.floor(this.t * 6)) % 7 === 0) g.fillStyle(0xe8f2ff, 0.35).fillRect(x, y + 1, 1, 1);
    }

    this.updateCrab(dt, g);
    this.updateEasterEggs(dt, g);

    // String lights: a slow breathing glow, each bulb out of step.
    for (const b of this.bulbs) {
      const a = 0.78 + 0.22 * Math.sin(this.t * 1.6 + b.phase);
      b.img.setAlpha(a);
      b.halo.setAlpha(0.35 + 0.3 * a);
    }

    // Neon sign: steady hum with an occasional flicker burst.
    this.neonNext -= dt;
    if (this.neonNext <= 0) { this.neonFlicker = 0.45; this.neonNext = 4 + Math.random() * 6; }
    let neonA = 0.92 + 0.08 * Math.sin(this.t * 9);
    if (this.neonFlicker > 0) {
      this.neonFlicker -= dt;
      neonA = Math.sin(this.neonFlicker * 60) > 0.1 ? 1 : 0.35;
    }
    this.neon.setAlpha(neonA);
    this.neonGlow.setAlpha(neonA * 0.75);

    this.updateCoals(dt);
    this.updateSparks(dt);
  }

  private updateCrab(dt: number, g: Phaser.GameObjects.Graphics) {
    const c = this.crab;
    if (!c.active) {
      c.wait -= dt;
      if (c.wait <= 0) { c.active = true; c.dir = Math.random() < 0.5 ? 1 : -1; c.x = c.dir > 0 ? -8 : W + 8; c.pause = 0; }
      return;
    }
    if (c.pause > 0) c.pause -= dt;
    else {
      c.x += c.dir * 16 * dt;
      c.step += dt;
      if (Math.random() < dt * 0.25) c.pause = 0.6 + Math.random() * 1.2; // stops to look around
    }
    if (c.x < -10 || c.x > W + 10) { c.active = false; c.wait = 14 + Math.random() * 18; return; }
    const x = Math.round(c.x), y = SHORE + 7;
    const leg = c.pause > 0 ? 0 : Math.floor(c.step * 10) % 2;
    g.fillStyle(0x0c0a12, 0.5).fillRect(x - 3, y + 3, 7, 1);
    g.fillStyle(0xd0482a).fillRect(x - 2, y, 5, 2);           // shell
    g.fillStyle(0xf07a4a).fillRect(x - 1, y, 3, 1);
    g.fillStyle(0xd0482a).fillRect(x - 4, y - 1 + (c.pause > 0 ? Math.round(Math.sin(this.t * 8)) : 0), 2, 1).fillRect(x + 3, y - 1, 2, 1); // claws
    g.fillStyle(0x141018).fillRect(x - 1, y - 1, 1, 1).fillRect(x + 1, y - 1, 1, 1); // eyes
    g.fillStyle(0xa83a22).fillRect(x - 3, y + 2 - leg, 1, 1).fillRect(x + 3, y + 1 + leg, 1, 1).fillRect(x - 2, y + 2, 1, 1).fillRect(x + 2, y + 2, 1, 1);
  }

  private updateEasterEggs(dt: number, g: Phaser.GameObjects.Graphics) {
    // Boombox: speaker LED pulses to a beat and little notes drift up.
    const beat = Math.floor(this.t * 2.2) % 2 === 0;
    g.fillStyle(beat ? 0xff6ab4 : 0x6a3050).fillRect(BOOMBOX.x + 16, BOOMBOX.y + 1, 2, 1);
    g.fillStyle(0x6a6278, beat ? 0.6 : 0.2).fillRect(BOOMBOX.x + 3, BOOMBOX.y + 5, 8, 8).fillRect(BOOMBOX.x + 23, BOOMBOX.y + 5, 8, 8);
    this.noteAcc += dt;
    if (this.noteAcc > 1.6) {
      this.noteAcc = Math.random() * 0.6;
      this.sparks.push({ x: BOOMBOX.x + 17 + Math.random() * 8 - 4, y: BOOMBOX.y - 4, vx: Math.random() * 6 - 3, vy: -7, life: 0, max: 2.4, kind: 'note' });
    }
    // Cooler: every so often a fish tail flicks out from under the lid.
    const tl = this.tail;
    if (tl.t > 0) {
      tl.t -= dt;
      const flip = Math.floor(tl.t * 12) % 2;
      const x = COOLER.x + 28, y = COOLER.y - 3;
      g.fillStyle(0x0c0a12).fillRect(x - 1, y - 1 + flip, 6, 5);
      g.fillStyle(0x5aa0c8).fillRect(x, y + flip, 4, 3);
      g.fillStyle(0x9ad0e8).fillRect(x, y + flip, 4, 1);
      if (tl.t <= 0) tl.wait = 10 + Math.random() * 14;
    } else {
      tl.wait -= dt;
      if (tl.wait <= 0) tl.t = 0.9;
    }
  }

  private updateCoals(dt: number) {
    const g = this.coalG;
    if (!g || !this.grill) return;
    g.clear();
    const { left, right, grateY } = this.grill;
    // Dark firebox interior behind the coals.
    g.fillStyle(0x0c080c).fillRect(left + 8, grateY + 12, right - left - 16, 6);
    const n = COAL_RAMP.length;
    for (const c of this.coals) {
      const flick = 0.16 * Math.sin(this.t * c.speed + c.phase) + 0.06 * Math.sin(this.t * c.speed * 2.7 + c.bias * 9);
      const b = Phaser.Math.Clamp(0.08 + this.heat * (0.78 + c.bias * 0.3) + flick, 0, 1);
      const idx = Math.min(n - 1, Math.floor(b * (n - 0.01)));
      const col = COAL_RAMP[idx];
      const top = COAL_RAMP[Math.min(n - 1, idx + 1)];
      g.fillStyle((col[0] << 16) | (col[1] << 8) | col[2]).fillRect(c.x, c.y, c.w, c.h);
      g.fillStyle((top[0] << 16) | (top[1] << 8) | top[2], 0.8).fillRect(c.x + 1, c.y, c.w - 2, 1);
      g.fillStyle(0x0c080c, 0.6).fillRect(c.x + c.w - 1, c.y + 1, 1, c.h - 1);
    }
    // Warm light spilling up over the grate, stronger as the temperature climbs.
    this.coalGlow?.setAlpha(0.08 + this.heat * 0.5 + 0.04 * Math.sin(this.t * 5));

    // Embers rise from the coals (only a few escape round the lid when it's closed); a thin charcoal wisp now and then.
    const rate = Math.pow(this.heat, 1.4) * (this.lidClosed ? 3 : 14);
    this.emberAcc += rate * dt;
    while (this.emberAcc >= 1) {
      this.emberAcc -= 1;
      const x = left + 12 + Math.random() * (right - left - 24);
      const y = this.lidClosed ? grateY - 30 : grateY + 8;
      this.sparks.push({ x, y, vx: Math.random() * 16 - 8, vy: -(18 + Math.random() * 26), life: 0, max: 0.8 + Math.random() * 0.9, kind: 'ember' });
    }
    this.wispAcc += (0.6 + this.heat * 1.4) * dt;
    if (this.wispAcc >= 1) {
      this.wispAcc -= 1;
      const x = left + 14 + Math.random() * (right - left - 28);
      const img = this.scene.add.image(x, this.lidClosed ? grateY - 30 : grateY + 6, 'smoke').setTint(0x8a8494).setAlpha(0).setDepth(3);
      this.sparks.push({ x, y: img.y, vx: Math.random() * 6 - 3, vy: -(8 + Math.random() * 6), life: 0, max: 2.6, kind: 'smoke', img });
    }
  }

  private updateSparks(dt: number) {
    this.sparks = this.sparks.filter((s) => {
      s.life += dt;
      const t = s.life / s.max;
      if (t >= 1) { s.img?.destroy(); return false; }
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      if (s.kind === 'ember') {
        s.vx += Math.sin(this.t * 6 + s.max * 10) * 12 * dt;
        const col = t < 0.4 ? 0xffd27a : t < 0.75 ? 0xff8a2a : 0xa83a1a;
        this.embers.fillStyle(col, 1 - t * 0.6).fillRect(Math.round(s.x), Math.round(s.y), 1, 1);
      } else if (s.kind === 'note') {
        s.x += Math.sin(this.t * 3 + s.max) * 4 * dt;
        const a = t < 0.2 ? t / 0.2 : 1 - (t - 0.2) / 0.8;
        const x = Math.round(s.x), y = Math.round(s.y);
        this.fx.fillStyle(0xffd27a, a * 0.85).fillRect(x, y + 2, 2, 2).fillRect(x + 1, y - 1, 1, 3).fillRect(x + 2, y - 1, 1, 1);
      } else if (s.img) {
        s.img.setPosition(Math.round(s.x), Math.round(s.y)).setAlpha(Math.sin(t * Math.PI) * 0.16).setScale(1 + Math.floor(t * 3));
      }
      return true;
    });
  }
}

// ---------------------------------------------------------------- v0.5 hands-on grill props
// Small pixel props the Beach Grill animates: the bamboo coal fan, the spice shaker, the sauce
// bottle and the trophy cutting board. Each is a container whose origin is its pivot.

const shadeHex = (c: number, t: number) => {
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(t >= 0 ? v + (255 - v) * t : v * (1 + t))));
  return (f((c >> 16) & 255) << 16) | (f((c >> 8) & 255) << 8) | f(c & 255);
};

/** Bamboo uchiwa fan, pivot at the bottom of the handle. About 18 x 26 px. */
export function makeBambooFan(scene: Phaser.Scene, x: number, y: number): Phaser.GameObjects.Container {
  const g = scene.add.graphics();
  const ink = 0x1b120a;
  // Handle: two-tone bamboo with nodes.
  g.fillStyle(ink).fillRect(-2, -12, 4, 13);
  g.fillStyle(0xc9a35a).fillRect(-1, -12, 2, 12);
  g.fillStyle(0xe8cd86).fillRect(-1, -12, 1, 12);
  g.fillStyle(0x8a6a2e).fillRect(-1, -8, 2, 1).fillRect(-1, -3, 2, 1);
  // Paddle: a rounded woven-bamboo leaf with ribs fanning from the handle.
  g.fillStyle(ink).fillEllipse(0, -20, 20, 17);
  g.fillStyle(0xd9b46a).fillEllipse(0, -20, 18, 15);
  g.fillStyle(0xf0d898).fillEllipse(-2, -22, 11, 8);
  g.lineStyle(0.5, 0x9a7434, 0.9);
  for (let k = -3; k <= 3; k++) g.lineBetween(0, -12, k * 2.6, -27.5 + Math.abs(k) * 0.9);
  // A red Jeju tangerine stamp on the paper.
  g.fillStyle(0xf39a2b).fillCircle(3, -20, 2.2);
  g.fillStyle(0x5aa04a).fillRect(3, -23, 1, 1);
  return scene.add.container(x, y, [g]);
}

/** Pixel spice shaker in the seasoning's color; pivot at its cap (where the flakes fall from). */
export function makeShaker(scene: Phaser.Scene, color: number): Phaser.GameObjects.Container {
  const g = scene.add.graphics();
  const ink = 0x140c10;
  g.fillStyle(ink).fillRoundedRect(-4.5, 0, 9, 13, 2);
  g.fillStyle(0xf4ecd8).fillRoundedRect(-3.5, 1, 7, 11, 1.5); // glass jar
  g.fillStyle(color).fillRect(-3.5, 5, 7, 7); // spice inside
  g.fillStyle(shadeHex(color, 0.35)).fillRect(-3.5, 5, 7, 1);
  g.fillStyle(0xffffff, 0.55).fillRect(-2.5, 2, 1, 9);
  g.fillStyle(ink).fillRect(-4.5, -3, 9, 4); // cap
  g.fillStyle(0xb8bcc4).fillRect(-3.5, -2, 7, 2);
  g.fillStyle(ink).fillRect(-2, -2, 1, 1).fillRect(0, -2, 1, 1).fillRect(2, -2, 1, 1);
  return scene.add.container(0, 0, [g]);
}

/** Squeeze bottle in the topping's color; pivot at the nozzle tip. */
export function makeSauceBottle(scene: Phaser.Scene, color: number): Phaser.GameObjects.Container {
  const g = scene.add.graphics();
  const ink = 0x140c10;
  g.fillStyle(ink).fillTriangle(-1.5, -3, 1.5, -3, 0, 1);
  g.fillStyle(ink).fillRoundedRect(-4, -16, 8, 13, 2);
  g.fillStyle(color).fillRoundedRect(-3, -15, 6, 11, 1.5);
  g.fillStyle(shadeHex(color, 0.4)).fillRect(-2, -14, 1, 9);
  g.fillStyle(0xf4ecd8).fillRect(-3, -11, 6, 3); // label
  g.fillStyle(ink).fillRect(-2, -18, 4, 2); // cap
  return scene.add.container(0, 0, [g]);
}

/** End-grain cutting board, centred on (0,0), w x h px. Drawn into `g`. */
export function drawCuttingBoard(g: Phaser.GameObjects.Graphics, w: number, h: number): void {
  const ink = 0x1b120a;
  g.fillStyle(0x000000, 0.35).fillRoundedRect(-w / 2 + 3, -h / 2 + 5, w, h, 8);
  g.fillStyle(ink).fillRoundedRect(-w / 2 - 1, -h / 2 - 1, w + 2, h + 2, 8);
  g.fillStyle(0xb7834a).fillRoundedRect(-w / 2, -h / 2, w, h, 7);
  g.fillStyle(0xcf9c5e).fillRoundedRect(-w / 2 + 2, -h / 2 + 2, w - 4, h - 7, 6);
  // Grain: long soft stripes.
  const rnd = mulberry(5);
  for (let i = 0; i < 14; i++) {
    const y = -h / 2 + 5 + rnd() * (h - 14);
    g.fillStyle(i % 2 ? 0xb98650 : 0xdcae72, 0.6).fillRect(-w / 2 + 6 + rnd() * 20, Math.round(y), w - 30 - rnd() * 30, 1);
  }
  g.fillStyle(0xf2c88a, 0.6).fillRect(-w / 2 + 8, -h / 2 + 3, w - 16, 1);
  // Juice groove + hang hole.
  g.lineStyle(1, 0x8a5c2c, 0.8).strokeRoundedRect(-w / 2 + 6, -h / 2 + 6, w - 12, h - 15, 5);
  g.fillStyle(ink).fillCircle(w / 2 - 10, -h / 2 + 10, 2.5);
}

/** A kitchen knife with its point at (x, y), handle up. While it cuts it bites in and its edge flashes. */
export function drawKnife(g: Phaser.GameObjects.Graphics, x: number, y: number, cutting: boolean): void {
  const ink = 0x1b120a, tip = Math.round(y) + (cutting ? 2 : -1), cx = Math.round(x);
  const row = (dy: number, x0: number, w: number, c: number) => g.fillStyle(c).fillRect(cx + x0, tip + dy, w, 1);
  g.fillStyle(0x000000, 0.3).fillRect(cx + 3, tip - 24, 4, 24);
  // The blade narrows to its point over the last eight rows; the straight edge is on the left, where the cut runs.
  for (let k = 0; k < 26; k++) {
    const w = Math.min(7, 1 + Math.floor((k * 6) / 8));
    row(-k, -1, w + 2, ink);
    if (k > 0 && k < 25) { row(-k, 0, w, 0xb9c4d2); row(-k, 0, 1, cutting ? 0xffffff : 0xe8f0f8); if (w > 4) row(-k, w - 2, 2, 0x8794a8); }
  }
  g.fillStyle(ink).fillRect(cx, tip - 42, 7, 17);
  g.fillStyle(0x7a3b22).fillRect(cx + 1, tip - 41, 5, 15);
  g.fillStyle(0xa85a34).fillRect(cx + 1, tip - 41, 2, 15);
  g.fillStyle(0xf0d8a0).fillRect(cx + 3, tip - 38, 1, 1).fillRect(cx + 3, tip - 31, 1, 1);
}
