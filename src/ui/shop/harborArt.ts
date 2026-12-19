// Harbor Shop pixel art (v0.3 Pass 4): a golden-hour boathouse dock in the 480x270 world.
//
// Composition: the DOM shop cards sit on the left (x 8-190) and right (x 290-472) of the frame, so the
// story of the scene lives in the clear column between them: the sun setting on the horizon, a piling
// with the "Jay's Bait & Tackle" chalkboard and a seagull, the player's real boat moored to a cleat at
// the pier end, a swaying brass lantern reflected on the water, a coiled rope and a sleepy dock cat
// on a cooler (it perks up when you buy an upgrade). The boathouse and more pier lanterns glow softly
// through the glass cards.
//
// Static scenery is painted once into a cached canvas texture; the water shimmer, lanterns, gulls,
// rope and cat are small Graphics layers redrawn at a stepped rate from delta time. Nothing here is
// interactive, so the DOM and canvas input are never blocked.
import Phaser from 'phaser';
import { BoatView, boatDims, currentBoatLook, type BoatLook } from '../boatArt';
import { drawRodPreview } from '../gearPreview';

const W = 480, H = 270;
const HORIZON = 120;
const WATER = 196; // boat waterline
const DECK = 176; // pier deck top
const PIER_X = 254; // pier end (lantern post)
const SUN_X = 240;
const BG_KEY = 'harbor-dock-bg-v1';
const FG_KEY = 'harbor-dock-fg-v1';

type Ctx = CanvasRenderingContext2D;

/** Deterministic 0..1 hash for sparkle patterns. */
function hash(a: number, b: number, c = 0): number {
  const s = Math.sin(a * 12.9898 + b * 78.233 + c * 37.719) * 43758.5453;
  return s - Math.floor(s);
}

// ---------- tiny 3x5 chalk font for the sign -------------------------------------------------------
const CHALK: Record<string, string[]> = {
  J: ['..#', '..#', '..#', '#.#', '.#.'], A: ['.#.', '#.#', '###', '#.#', '#.#'], Y: ['#.#', '#.#', '.#.', '.#.', '.#.'],
  "'": ['#', '#', '.', '.', '.'], S: ['.##', '#..', '.#.', '..#', '##.'], B: ['##.', '#.#', '##.', '#.#', '##.'],
  I: ['###', '.#.', '.#.', '.#.', '###'], T: ['###', '.#.', '.#.', '.#.', '.#.'], '&': ['.##..', '#..#.', '.##..', '#..##', '.##.#'],
  C: ['.##', '#..', '#..', '#..', '.##'], K: ['#.#', '#.#', '##.', '#.#', '#.#'], L: ['#..', '#..', '#..', '#..', '###'],
  E: ['###', '#..', '##.', '#..', '###'], ' ': ['..', '..', '..', '..', '..'],
};
const chalkWidth = (s: string) => [...s].reduce((n, ch) => n + (CHALK[ch]?.[0].length ?? 2) + 1, -1);
function chalkText(ctx: Ctx, s: string, x: number, y: number, color: string): void {
  ctx.fillStyle = color;
  let cx = x;
  for (const ch of s) {
    const g = CHALK[ch] ?? CHALK[' '];
    g.forEach((row, ry) => { for (let rx = 0; rx < row.length; rx++) if (row[rx] === '#') ctx.fillRect(cx + rx, y + ry, 1, 1); });
    cx += g[0].length + 1;
  }
}

// ---------- static backdrop ------------------------------------------------------------------------
const SKY = ['#2b2d5c', '#3a376a', '#563d78', '#7a447e', '#a34e7c', '#c75c74', '#e2726a', '#f08e5e', '#f7ac5a', '#fccb74'];
const SEA = ['#f6b06a', '#e48a6c', '#c26878', '#96527c', '#6c4476', '#4a3a6c', '#34305e', '#272650'];

/** Banded gradient with a checker/75% dither at each band edge, so it reads as pixel art. */
function ditherBands(ctx: Ctx, colors: string[], y0: number, y1: number): void {
  const band = (y1 - y0) / colors.length;
  for (let y = y0; y < y1; y++) {
    const f = (y - y0) / band;
    const i = Math.min(colors.length - 1, Math.floor(f));
    const fr = f - i;
    ctx.fillStyle = colors[i];
    ctx.fillRect(0, y, W, 1);
    if (i + 1 >= colors.length || fr < 0.5) continue;
    ctx.fillStyle = colors[i + 1];
    for (let x = 0; x < W; x++) {
      const on = fr > 0.8 ? (x + y) % 4 !== 0 : (x + y) % 2 === 0;
      if (on) ctx.fillRect(x, y, 1, 1);
    }
  }
}

function cloud(ctx: Ctx, x: number, y: number, w: number): void {
  ctx.fillStyle = '#f8b890'; ctx.fillRect(x + 4, y, w - 8, 1);
  ctx.fillStyle = '#b8607c'; ctx.fillRect(x, y + 1, w, 2);
  ctx.fillStyle = '#7c4878'; ctx.fillRect(x + 3, y + 3, w - 7, 1);
  const px = x + Math.round(w * 0.28), pw = Math.round(w * 0.36);
  ctx.fillStyle = '#fbd0a0'; ctx.fillRect(px + 1, y - 2, pw - 2, 1);
  ctx.fillStyle = '#d27884'; ctx.fillRect(px, y - 1, pw, 1);
}

/** A wooden piling: lit left edge (the sun is center-frame), wet band at the waterline, dark below. */
function piling(ctx: Ctx, x: number, top: number, w = 4): void {
  ctx.fillStyle = '#55362a'; ctx.fillRect(x, top, w, WATER - top);
  ctx.fillStyle = '#86583a'; ctx.fillRect(x, top, 1, WATER - top);
  ctx.fillStyle = '#3c2620'; ctx.fillRect(x + w - 1, top, 1, WATER - top);
  ctx.fillStyle = '#2e3a34'; ctx.fillRect(x, WATER - 3, w, 3);
  ctx.fillStyle = 'rgba(40,30,58,0.75)'; ctx.fillRect(x, WATER, w, 14); // submerged, under the tinted water
  ctx.fillStyle = 'rgba(40,30,58,0.35)'; ctx.fillRect(x, WATER + 14, w, 6);
}

function paintBackdrop(ctx: Ctx): void {
  ctx.imageSmoothingEnabled = false;
  ditherBands(ctx, SKY, 0, HORIZON);

  // Setting sun with a dithered halo, half under the horizon.
  for (let y = HORIZON - 26; y < HORIZON; y++) {
    for (let x = SUN_X - 26; x <= SUN_X + 26; x++) {
      const d = Math.hypot(x - SUN_X, y - HORIZON);
      if (d <= 11) ctx.fillStyle = '#fff4d0';
      else if (d <= 16) ctx.fillStyle = '#ffe08a';
      else if (d <= 22 && (x + y) % 2 === 0) ctx.fillStyle = '#fcc070';
      else if (d <= 26 && (x + y) % 4 === 0) ctx.fillStyle = '#f8b064';
      else continue;
      ctx.fillRect(x, y, 1, 1);
    }
  }
  for (const [x, y, w] of [[40, 36, 74], [318, 26, 96], [146, 64, 52], [392, 74, 64], [262, 52, 30]] as const) cloud(ctx, x, y, w);

  // Far haze island, then Hallasan's long shield and Seongsan's flat crown as violet silhouettes.
  ctx.fillStyle = '#8a4c76';
  for (let x = 250; x < W; x++) { const hgt = 3 + Math.round(2 * Math.sin(x * 0.05)); ctx.fillRect(x, HORIZON - hgt, 1, hgt); }
  for (let x = 0; x < 330; x++) {
    const d = (x - 110) / 200;
    const hgt = Math.round(Math.max(0, 30 * (1 - d * d)) + (Math.abs(x - 110) < 10 ? 2 : 0));
    if (hgt <= 0) continue;
    ctx.fillStyle = '#5e3a6a'; ctx.fillRect(x, HORIZON - hgt, 1, hgt);
    if (x > 110) { ctx.fillStyle = '#a0587a'; ctx.fillRect(x, HORIZON - hgt, 1, 1); } // sunlit flank
  }
  for (let x = 372; x < 466; x++) {
    const d = Math.abs(x - 418);
    const hgt = Math.round(d < 16 ? 17 : Math.max(0, 17 - (d - 16) * 0.75));
    if (hgt <= 0) continue;
    ctx.fillStyle = '#523462'; ctx.fillRect(x, HORIZON - hgt, 1, hgt);
    if (x < 418) { ctx.fillStyle = '#8c4c74'; ctx.fillRect(x, HORIZON - hgt, 1, 1); }
  }

  // Harbor water with fine ripple lines; the horizon catches the light.
  ditherBands(ctx, SEA, HORIZON, H);
  ctx.fillStyle = '#ffe2a8'; ctx.fillRect(0, HORIZON, W, 1);
  for (let y = HORIZON + 4; y < H; y += 3) {
    const dark = y > 170;
    ctx.fillStyle = dark ? 'rgba(18,14,40,0.32)' : 'rgba(255,214,160,0.30)';
    const step = 18 + (y - HORIZON) * 0.25;
    for (let x = Math.floor(hash(y, 1) * step); x < W; x += step) ctx.fillRect(Math.round(x), y, 2 + Math.floor(hash(x, y) * 5), 1);
  }

}

/** Structures in front of the water shimmer: boathouse, pier, posts, cooler, sign. */
function paintStructures(ctx: Ctx): void {
  ctx.imageSmoothingEnabled = false;
  // ---- Boathouse (left, glows through the Boat card) ----
  for (let x = 16; x < 148; x += 16) piling(ctx, x, 178, 3);
  ctx.fillStyle = '#6e4630'; ctx.fillRect(10, 172, 142, 6);
  ctx.fillStyle = '#a8764a'; ctx.fillRect(10, 172, 142, 1);
  ctx.fillStyle = '#6a4232'; ctx.fillRect(20, 92, 122, 80);
  for (let x = 20; x < 142; x += 6) { ctx.fillStyle = '#55341f'; ctx.fillRect(x, 92, 1, 80); }
  ctx.fillStyle = '#8a5a3c'; ctx.fillRect(137, 92, 5, 80);
  for (let y = 58; y < 94; y++) {
    const hw = Math.round((y - 58) * 1.95) + 3;
    ctx.fillStyle = '#3c2a32'; ctx.fillRect(81 - hw, y, hw * 2, 1);
    ctx.fillStyle = '#c87650'; ctx.fillRect(81 + hw - 1, y, 1, 1);
    ctx.fillStyle = '#7a4a42'; ctx.fillRect(81 - hw, y, 1, 1);
  }
  ctx.fillStyle = '#1c1420'; ctx.fillRect(52, 120, 58, 52);
  ctx.fillStyle = '#3a2424'; ctx.fillRect(52, 150, 58, 22);
  ctx.fillStyle = '#6a4232'; ctx.fillRect(50, 118, 62, 2);
  for (const wx of [28, 118]) {
    ctx.fillStyle = '#4a2c20'; ctx.fillRect(wx - 1, 101, 17, 13);
    ctx.fillStyle = '#ffcf7a'; ctx.fillRect(wx, 102, 15, 11);
    ctx.fillStyle = '#fff0c0'; ctx.fillRect(wx + 1, 103, 5, 4);
    ctx.fillStyle = '#6a4232'; ctx.fillRect(wx + 7, 102, 1, 11); ctx.fillRect(wx, 107, 15, 1);
  }

  // ---- Pier (right): deck on pilings, lantern posts ----
  for (let x = PIER_X + 2; x < W; x += 28) piling(ctx, x, DECK + 10);
  ctx.fillStyle = '#c08a54'; ctx.fillRect(PIER_X, DECK, W - PIER_X, 4);
  ctx.fillStyle = '#e8b474'; ctx.fillRect(PIER_X, DECK, W - PIER_X, 1);
  ctx.fillStyle = '#6e4630'; ctx.fillRect(PIER_X, DECK + 4, W - PIER_X, 6);
  for (let x = PIER_X + 13; x < W; x += 14) { ctx.fillStyle = '#4e301d'; ctx.fillRect(x, DECK + 4, 1, 6); }
  ctx.fillStyle = '#3a2418'; ctx.fillRect(PIER_X, DECK + 10, W - PIER_X, 1);
  // Main lantern post at the pier end, with an arm over the water.
  ctx.fillStyle = '#4a3024'; ctx.fillRect(PIER_X, 116, 3, DECK - 116);
  ctx.fillStyle = '#7a5038'; ctx.fillRect(PIER_X, 116, 1, DECK - 116);
  ctx.fillStyle = '#8a6040'; ctx.fillRect(PIER_X - 1, 114, 5, 2);
  ctx.fillStyle = '#3a2418'; ctx.fillRect(PIER_X - 7, 120, 7, 1);
  ctx.fillStyle = '#6a4a34'; ctx.fillRect(PIER_X - 7, 119, 7, 1);
  // Pier lantern posts behind the Rod card.
  for (const px of PIER_POSTS) {
    ctx.fillStyle = '#4a3024'; ctx.fillRect(px, 134, 2, DECK - 134);
    ctx.fillStyle = '#8a6040'; ctx.fillRect(px - 1, 133, 4, 1);
    ctx.fillStyle = '#3a2418'; ctx.fillRect(px - 5, 136, 5, 1);
  }
  // Crates and a barrel on the far pier.
  ctx.fillStyle = '#8a5a34'; ctx.fillRect(330, 164, 14, 12); ctx.fillRect(346, 168, 10, 8);
  ctx.fillStyle = '#5a3a22'; ctx.fillRect(330, 169, 14, 1); ctx.fillRect(336, 164, 1, 12); ctx.fillRect(346, 171, 10, 1);
  ctx.fillStyle = '#6a4a3a'; ctx.fillRect(420, 162, 11, 14);
  ctx.fillStyle = '#3a3a44'; ctx.fillRect(420, 165, 11, 1); ctx.fillRect(420, 172, 11, 1);

  // Cleat, coiled mooring rope and the cat's cooler on the deck in the clear column.
  ctx.fillStyle = '#26242c'; ctx.fillRect(258, 174, 5, 2); ctx.fillRect(259, 173, 3, 1);
  ctx.fillStyle = '#8a8c98'; ctx.fillRect(258, 174, 5, 1);
  ctx.fillStyle = '#7a5a30'; ctx.fillRect(264, 172, 8, 4); ctx.fillRect(263, 173, 10, 2);
  ctx.fillStyle = '#d8b478'; ctx.fillRect(265, 172, 6, 1); ctx.fillRect(264, 174, 1, 1); ctx.fillRect(271, 174, 1, 1); ctx.fillRect(266, 175, 4, 1);
  ctx.fillStyle = '#b8945a'; ctx.fillRect(266, 173, 4, 1);
  ctx.fillStyle = '#4a3418'; ctx.fillRect(267, 174, 2, 1);
  // Cooler (Yeti-style): x 273-288, lid top at y 166.
  ctx.fillStyle = '#24223a'; ctx.fillRect(273, 165, 16, 11);
  ctx.fillStyle = '#eef2f2'; ctx.fillRect(274, 168, 14, 7);
  ctx.fillStyle = '#c4d2d8'; ctx.fillRect(274, 173, 14, 2);
  ctx.fillStyle = '#3aa6b0'; ctx.fillRect(274, 166, 14, 2);
  ctx.fillStyle = '#86d6dc'; ctx.fillRect(274, 166, 14, 1);
  ctx.fillStyle = '#24223a'; ctx.fillRect(276, 170, 2, 1); ctx.fillRect(284, 170, 2, 1);
  ctx.fillStyle = '#e08a30'; ctx.fillRect(280, 169, 2, 2); // little sticker

  // Left piling with the chalkboard sign on an arm.
  piling(ctx, 192, 127, 5);
  ctx.fillStyle = '#8a6040'; ctx.fillRect(191, 125, 7, 2);
  ctx.fillStyle = '#4a3024'; ctx.fillRect(197, 132, 47, 2);
  ctx.fillStyle = '#7a5038'; ctx.fillRect(197, 132, 47, 1);
  ctx.fillStyle = '#9a9aa4'; for (const cx of [202, 239]) { ctx.fillRect(cx, 134, 1, 1); ctx.fillRect(cx, 136, 1, 1); }
  ctx.fillStyle = '#6a3e24'; ctx.fillRect(199, 137, 45, 19);
  ctx.fillStyle = '#a06a3e'; ctx.fillRect(199, 137, 45, 1);
  ctx.fillStyle = '#2a3a34'; ctx.fillRect(201, 139, 41, 15);
  ctx.fillStyle = '#34463e'; ctx.fillRect(201, 139, 41, 1);
  const l1 = "JAY'S BAIT", l2 = '& TACKLE';
  chalkText(ctx, l1, 201 + Math.floor((41 - chalkWidth(l1)) / 2), 140, '#eef0e6');
  chalkText(ctx, l2, 201 + Math.floor((41 - chalkWidth(l2)) / 2), 147, '#eef0e6');
  ctx.fillStyle = '#f29aa0'; ctx.fillRect(206, 153, 31, 1); // pink chalk underline
  ctx.fillStyle = 'rgba(238,240,230,0.35)'; ctx.fillRect(238, 141, 2, 1); ctx.fillRect(203, 150, 1, 1); // smudges
}

// ---------- sprites --------------------------------------------------------------------------------
const PIER_POSTS = [318, 390, 456];
/** Hanging lanterns: hook point (x, y), where the reflection starts on the water, swing phase. */
const LANTERNS = [
  { x: PIER_X - 6, y: 121, refl: WATER + 4, phase: 0 },
  ...PIER_POSTS.map((px, i) => ({ x: px - 4, y: 137, refl: WATER + 4, phase: 1.3 + i * 1.7 })),
  { x: 81, y: 117, refl: 212, phase: 2.1 }, // over the boathouse door
];

const GULL = [
  '......ww.',
  '.....wkwo',
  '..gggwww.',
  '.gggwwww.',
  'ggwwwwss.',
  '..wssss..',
  '...y.y...',
];
const GULL_FLY = [
  ['g.....g', '.w...w.', '..wkw..'],
  ['...k...', 'gwwwwwg', 'g.....g'],
];
const CAT_SLEEP = [
  '..........o...o...',
  '.........opo.opo..',
  '..oooooooobbbbbbo.',
  '.obdbbdbbbbbbbbbbo',
  'obbbbbbbbbbkkbkkbo',
  'obdbbdbbbbbbbplbbo',
  'obbbbbbbbbbllllbo.',
  '.oddddooooooooooo.',
];
const CAT_PERK = [
  '.o......o...',
  'opo....opo..',
  'obboooobbo..',
  'obbbbbbbbo..',
  'obekbbekbo..',
  'obbbplbbbo..',
  '.obllllbo...',
  '.obbbbbbo..o',
  'obdbbbbdbo.o',
  'obbbllbbbobo',
  'obdbllbdbobo',
  'obbbllbbbobo',
  'obbbbbbbbooo',
  '.owwoooowwo.',
];
const PAL: Record<string, number> = {
  w: 0xf4f4f0, g: 0x9aa4b0, s: 0xc8ccd4, k: 0x1a1a22, o: 0xf0a030, y: 0xe08a30,
};
const CAT_PAL: Record<string, number> = {
  o: 0x3a2018, b: 0xe8903a, d: 0xb8642a, l: 0xf8c890, p: 0xf29aa0, e: 0x7ad05a, k: 0x1a1a22, w: 0xfff6ea,
};

function sprite(g: Phaser.GameObjects.Graphics, rows: string[], x: number, y: number, pal: Record<string, number>, flip = false, alpha = 1): void {
  const w = rows[0].length;
  rows.forEach((row, ry) => {
    for (let rx = 0; rx < w; rx++) {
      const c = pal[row[rx]];
      if (c === undefined) continue;
      g.fillStyle(c, alpha).fillRect(x + (flip ? w - 1 - rx : rx), y + ry, 1, 1);
    }
  });
}

/** Dithered warm glow disc (pixel-exact, no anti-aliased circles). */
function glow(g: Phaser.GameObjects.Graphics, cx: number, cy: number, r: number, color: number, alpha: number): void {
  for (let dy = -r; dy <= r; dy++) {
    for (let dx = -r; dx <= r; dx++) {
      const d = Math.hypot(dx, dy);
      if (d > r) continue;
      const inner = d < r * 0.55;
      if (!inner && ((cx + dx + cy + dy) & 1)) continue;
      g.fillStyle(color, inner ? alpha * 1.3 : alpha).fillRect(cx + dx, cy + dy, 1, 1);
    }
  }
}

function lantern(g: Phaser.GameObjects.Graphics, hx: number, hy: number, swing: number, flicker: number): void {
  const lx = hx + swing, ly = hy + 2;
  glow(g, lx, ly + 4, 8 + flicker, 0xffc46a, 0.16);
  g.fillStyle(0x2a1a14).fillRect(hx, hy, 1, 1);
  if (swing !== 0) g.fillRect(hx + Math.sign(swing), hy + 1, 1, 1); else g.fillRect(hx, hy + 1, 1, 1);
  g.fillStyle(0x3a2a1a).fillRect(lx - 1, ly, 3, 1);
  g.fillStyle(0xc9953a).fillRect(lx - 3, ly + 1, 7, 1);
  g.fillStyle(0xf0c060).fillRect(lx - 2, ly + 1, 3, 1);
  g.fillStyle(0xffe6a0).fillRect(lx - 2, ly + 2, 5, 5);
  g.fillStyle(0xfff6d0).fillRect(lx - 1, ly + 3, 3, 3);
  g.fillStyle(0x8a6020).fillRect(lx - 3, ly + 2, 1, 5).fillRect(lx + 3, ly + 2, 1, 5);
  g.fillStyle(0xc9953a).fillRect(lx - 3, ly + 7, 7, 1);
  g.fillStyle(0x8a6020).fillRect(lx, ly + 8, 1, 1);
}

export interface HarborDock {
  readonly boat: BoatView;
  /** Swap the moored boat's look (after a boat upgrade); it re-centers against the pier. */
  setBoatLook(look: BoatLook): void;
  /** The dock cat wakes, hops and sits up for a moment (after a purchase). */
  perkCat(): void;
}

/** Build the golden-hour dock. Everything is cleaned up with the scene. */
export function createHarborDock(scene: Phaser.Scene): HarborDock {
  if (!scene.textures.exists(BG_KEY)) {
    const tex = scene.textures.createCanvas(BG_KEY, W, H)!;
    paintBackdrop(tex.getContext());
    tex.refresh();
  }
  if (!scene.textures.exists(FG_KEY)) {
    const tex = scene.textures.createCanvas(FG_KEY, W, H)!;
    paintStructures(tex.getContext());
    tex.refresh();
  }
  scene.add.image(0, 0, BG_KEY).setOrigin(0).setDepth(0);
  const waterG = scene.add.graphics().setDepth(1);
  scene.add.image(0, 0, FG_KEY).setOrigin(0).setDepth(1.5);
  const boat = new BoatView(scene, 0, WATER, currentBoatLook());
  boat.setRodVisible(false).setDepth(2);
  const topG = scene.add.graphics().setDepth(3);

  const placeBoat = () => {
    const w = boatDims(boat.look.level).w;
    boat.x = Math.round(PIER_X - 3 - w / 2);
  };
  placeBoat();

  let t = 0, step = -1;
  let perkT = 0;
  let gullFly = -1, gullNext = 4 + Math.random() * 6, gullY = 50;
  let gullLook = [0, 0]; // per perched gull: seconds left facing the other way
  let zT = 0;

  const draw = () => {
    const s = step;
    waterG.clear();
    // Sun's broken reflection column, wobbling down the water.
    for (let y = HORIZON + 2; y < H - 6; y += 2) {
      const hw = Math.max(3, Math.round(13 - (y - HORIZON) * 0.06));
      const off = Math.round(Math.sin(t * 2 + y * 0.4) * 1.5);
      for (let x = -hw; x <= hw; x += 4) {
        if (hash(x, y, s % 23) < 0.32) continue;
        waterG.fillStyle(y < 150 ? 0xfff0c0 : 0xffd890, y < 150 ? 0.75 : 0.45).fillRect(SUN_X + x + off, y, 3, 1);
      }
    }
    // Scattered sunset glints.
    for (let i = 0; i < 26; i++) {
      const gx = Math.floor(hash(i, 3) * W), gy = HORIZON + 4 + Math.floor(hash(i, 7) * (H - HORIZON - 10));
      const on = Math.sin(t * (1.2 + hash(i, 9)) + i * 2.3);
      if (on < 0.55) continue;
      waterG.fillStyle(gy < 170 ? 0xffe2a8 : 0xf6a87a, 0.7).fillRect(gx, gy, on > 0.85 ? 3 : 2, 1);
    }
    // Lantern reflections: soft wobbling dashes under each light.
    for (const l of LANTERNS) {
      for (let k = 0; k < 18; k++) {
        const y = l.refl + k * 2;
        if (y >= H) break;
        const off = Math.round(Math.sin(t * 3 + y * 0.5 + l.phase) * 1.5);
        const w = 2 + (k % 3 === 0 ? 1 : 0);
        waterG.fillStyle(0xffcc70, 0.55 - k * 0.028).fillRect(l.x - 1 + off, y, w, 1);
      }
    }
    // Boat's shadow on the water.
    const bw = boatDims(boat.look.level).w;
    waterG.fillStyle(0x1e1a40, 0.35).fillRect(boat.x - Math.floor(bw / 2) + 2, WATER + 1, bw - 4, 2);

    topG.clear();
    // Mooring line: bow to the cleat, with a little sag that follows the bob.
    const bx = boat.x + Math.floor(bw / 2) - 3, by = WATER - 5 + boat.bobY;
    const cx = 260, cy = 173;
    const n = Math.max(1, cx - bx);
    for (let i = 0; i <= n; i++) {
      const f = i / n;
      const y = Math.round(by + (cy - by) * f + Math.sin(f * Math.PI) * 3);
      topG.fillStyle(0xd8b478).fillRect(bx + i, y, 1, 1);
      topG.fillStyle(0x7a5a30).fillRect(bx + i, y + 1, 1, 1);
    }
    // Lanterns sway (1 px either side) and flicker.
    LANTERNS.forEach((l, i) => {
      const sw = Math.round(Math.sin(t * 1.5 + l.phase) * 1.2);
      lantern(topG, l.x, l.y, sw, hash(i, s % 7) > 0.7 ? 1 : 0);
    });
    // Perched gulls: left piling cap and the lantern post.
    const hop0 = Math.sin(t * 0.9) > 0.97 ? -1 : 0;
    sprite(topG, GULL, 190, 118 + hop0, PAL, gullLook[0] > 0);
    sprite(topG, GULL, PIER_X - 3, 107, PAL, gullLook[1] <= 0);
    // A gull gliding across the sunset now and then.
    if (gullFly >= 0) {
      const fx = Math.round(-10 + gullFly * 26), fy = Math.round(gullY + Math.sin(gullFly * 1.7) * 4);
      sprite(topG, GULL_FLY[Math.floor(gullFly * 5) % 2], fx, fy, PAL);
    }
    // Dock cat on the cooler: asleep (breathing, drifting z's) or perked up after a purchase.
    if (perkT > 0) {
      const age = 1.9 - perkT;
      const hop = age < 0.28 ? -Math.round(Math.sin((age / 0.28) * Math.PI) * 4) : 0;
      sprite(topG, CAT_PERK, 275, 152 + hop, CAT_PAL);
      if (age > 0.1 && age < 1.4) {
        topG.fillStyle(0xffd24a).fillRect(280, 146 + hop, 1, 3).fillRect(280, 150 + hop, 1, 1);
      }
    } else {
      sprite(topG, CAT_SLEEP, 271, 158, CAT_PAL);
      if (Math.floor(t / 1.4) % 2 === 0) {
        topG.fillStyle(CAT_PAL.o).fillRect(273, 159, 8, 1);
        topG.fillStyle(CAT_PAL.b).fillRect(273, 160, 8, 1);
      }
      const zf = (zT % 2.6) / 2.6;
      const zx = 284 + Math.round(zf * 4), zy = 154 - Math.round(zf * 12);
      const za = zf < 0.75 ? 0.9 : 0.9 * (1 - (zf - 0.75) / 0.25);
      topG.fillStyle(0xfff6ea, za).fillRect(zx, zy, 3, 1).fillRect(zx + 1, zy + 1, 1, 1).fillRect(zx, zy + 2, 3, 1);
    }
  };

  const tick = (_time: number, deltaMs: number) => {
    const dt = Math.min(deltaMs, 100) / 1000;
    t += dt;
    zT += dt;
    if (perkT > 0) perkT = Math.max(0, perkT - dt);
    gullLook = gullLook.map((v) => v - dt);
    if (hash(Math.floor(t * 2), 5) > 0.985 && gullLook[0] <= 0) gullLook[0] = 1.5;
    if (hash(Math.floor(t * 2), 11) > 0.985 && gullLook[1] <= 0) gullLook[1] = 1.8;
    if (gullFly >= 0) {
      gullFly += dt;
      if (gullFly * 26 > W + 20) { gullFly = -1; gullNext = 8 + Math.random() * 10; }
    } else if ((gullNext -= dt) <= 0) { gullFly = 0; gullY = 34 + Math.random() * 36; }
    const ns = Math.floor(t * 12);
    if (ns !== step) { step = ns; draw(); }
  };
  draw();
  scene.events.on(Phaser.Scenes.Events.UPDATE, tick);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => scene.events.off(Phaser.Scenes.Events.UPDATE, tick));

  return {
    boat,
    setBoatLook(look) { boat.setLook(look); placeBoat(); draw(); },
    perkCat() { perkT = 1.9; draw(); },
  };
}

// ---------- crisp gear previews for the DOM cards --------------------------------------------------
export const PREVIEW_W = 100;
export const PREVIEW_H = 44;
const PV_WATER = 35;

/** Golden-hour sea window behind a boat preview. */
function previewSea(g: Phaser.GameObjects.Graphics): void {
  const sky = [0x6e4a86, 0xa4567e, 0xd8747a, 0xf2a066, 0xfccb7c];
  const band = PV_WATER / sky.length;
  for (let i = 0; i < sky.length; i++) g.fillStyle(sky[i]).fillRect(0, Math.round(i * band), PREVIEW_W, Math.ceil(band) + 1);
  for (let y = 0; y < PV_WATER; y++) {
    const f = (y / band) % 1, i = Math.floor(y / band);
    if (f < 0.6 || i + 1 >= sky.length) continue;
    for (let x = (y & 1); x < PREVIEW_W; x += 2) g.fillStyle(sky[i + 1]).fillRect(x, y, 1, 1);
  }
  g.fillStyle(0xfff0c0).fillRect(66, PV_WATER - 5, 9, 5).fillRect(67, PV_WATER - 6, 7, 1); // sun on the horizon
  g.fillStyle(0x5a3a6c).fillRect(0, PV_WATER, PREVIEW_W, PREVIEW_H - PV_WATER);
  g.fillStyle(0x3a3060).fillRect(0, PV_WATER + 5, PREVIEW_W, PREVIEW_H - PV_WATER - 5);
  g.fillStyle(0xffd890).fillRect(0, PV_WATER, PREVIEW_W, 1);
  for (let y = PV_WATER + 2; y < PREVIEW_H; y += 2) {
    for (let x = 64 + ((y * 3) % 4); x < 78; x += 4) g.fillStyle(0xffd890, 0.7).fillRect(x, y, 2, 1);
  }
}

/** Warm wooden tackle rack behind a rod preview: dark planks, a lit rail with pegs. */
function previewRack(g: Phaser.GameObjects.Graphics): void {
  g.fillStyle(0x5e3a24).fillRect(0, 0, PREVIEW_W, PREVIEW_H);
  for (let x = 0; x < PREVIEW_W; x += 12) {
    g.fillStyle(0x6e4530).fillRect(x + 1, 0, 10, PREVIEW_H);
    g.fillStyle(0x7d5236).fillRect(x + 1, 0, 1, PREVIEW_H);
    g.fillStyle(0x4a2c1a).fillRect(x, 0, 1, PREVIEW_H);
    g.fillStyle(0x553420).fillRect(x + 5, 6 + ((x * 7) % 25), 2, 1); // knots
  }
  // Lamp glow in the corner.
  for (let y = 0; y < 18; y++) for (let x = 0; x < 30 - y; x++) if ((x + y) % 2 === 0) g.fillStyle(0xffc46a, 0.10).fillRect(x, y, 1, 1);
  g.fillStyle(0x3a2214).fillRect(0, 4, PREVIEW_W, 4);
  g.fillStyle(0xb07a4a).fillRect(0, 4, PREVIEW_W, 1);
  g.fillStyle(0x8a5a34).fillRect(0, 5, PREVIEW_W, 2);
  for (const px of [16, 50, 84]) { g.fillStyle(0xd8b478).fillRect(px, 8, 2, 3); g.fillStyle(0x3a2214).fillRect(px, 11, 2, 1); }
  g.fillStyle(0x3a2214).fillRect(0, PREVIEW_H - 4, PREVIEW_W, 4);
  g.fillStyle(0xa06a3e).fillRect(0, PREVIEW_H - 4, PREVIEW_W, 1);
}

function snapshot(scene: Phaser.Scene, paint: (rt: Phaser.GameObjects.RenderTexture) => void, cb: (img: HTMLImageElement) => void): void {
  const rt = scene.make.renderTexture({ x: 0, y: 0, width: PREVIEW_W, height: PREVIEW_H }, false);
  paint(rt);
  rt.snapshot((res) => {
    if (res instanceof HTMLImageElement) {
      if (res.complete) cb(res);
      else res.addEventListener('load', () => cb(res), { once: true });
    }
    rt.destroy();
  });
}

/** The player's real boat (paint, decal, stickers) in a golden-hour window, as an image. */
export function snapshotBoat(scene: Phaser.Scene, look: BoatLook, cb: (img: HTMLImageElement) => void): void {
  snapshot(scene, (rt) => {
    const g = scene.make.graphics({}, false);
    previewSea(g);
    rt.draw(g, 0, 0);
    g.destroy();
    const view = new BoatView(scene, PREVIEW_W / 2, PV_WATER, look);
    view.setRodVisible(false);
    // DynamicTexture.draw only flattens one container level, so draw each leaf at its absolute spot.
    const leaves = (c: Phaser.GameObjects.Container, ox: number, oy: number) => {
      for (const ch of c.list as Phaser.GameObjects.GameObject[]) {
        const o = ch as Phaser.GameObjects.Image;
        if (ch instanceof Phaser.GameObjects.Container) leaves(ch, ox + ch.x, oy + ch.y);
        else if (o.visible) rt.draw(o, ox + o.x, oy + o.y);
      }
    };
    leaves(view, view.x, view.y);
    view.destroy();
  }, cb);
}

/** A rod (level 1-5) resting on the wooden tackle rack, as an image. */
export function snapshotRod(scene: Phaser.Scene, level: number, cb: (img: HTMLImageElement) => void): void {
  snapshot(scene, (rt) => {
    const g = scene.make.graphics({}, false);
    previewRack(g);
    drawRodPreview(g, 0, 6, PREVIEW_W, PREVIEW_H - 8, level);
    rt.draw(g, 0, 0);
    g.destroy();
  }, cb);
}
