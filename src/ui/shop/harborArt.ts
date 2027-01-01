// Harbor pixel art: a golden-hour boathouse dock in the 480x270 world.
//
// Composition: nothing covers it between the header (to y 24) and the dock of buttons (from y 222), so the whole picture tells the
// story: the boathouse on the left, the sun setting on the horizon, a piling with the "Jay's Bait & Tackle" chalkboard, the showcase
// surfboard above it and a seagull, the player's real boat moored to a cleat at the pier end, a swaying brass lantern reflected on
// the water, and the long pier with the surfboard rack, a coiled rope and a sleepy cat on a cooler (he perks up when you buy an upgrade).
//
// Static scenery is painted once into a cached canvas texture; the water shimmer, lanterns, gulls,
// rope and cats are small Graphics layers redrawn at a stepped rate from delta time (the cats faster while one plays). The only input
// objects are the small hit zones that follow the pettable cats.
import Phaser from 'phaser';
import { DEFAULT_CAT, type CatCosmetics } from '../../config/catCosmeticsData';
import type { CatPlay } from '../cat/catPlay';
import { buildCat, QUEEN, reachPaw, type CatBuild, type CatEyes, type CatView } from '../cat/paintCat';
import { paintFish } from '../fish/paintFish';
import { dot, mix, raster } from '../fish/raster';
import { catRuns, drawCat, drawRuns, idle, type Pen, runsOf } from './catStyle';
import { BoatView, boatDims, currentBoatLook, type BoatLook } from '../boatArt';
import { FestivalDecor } from '../festival/decor';
import type { FestivalDress } from '../festival/state';
import { drawRodPreview } from '../gearPreview';
import { placeHarborCup, type HarborCup } from '../volleyball/harborCup';
import { HARBOR_HOMES } from '../../config/catCareData';
import { OLD_BOX } from '../../config/oldBoxData';
import { collarOn } from '../../systems/CatCare';
import type { CatAct } from '../../systems/CatChase';
import { state } from '../../state/GameState';
import { boardLen, drawBoard } from '../surf/boardArt';
import { paintRack } from '../surf/rackArt';
import { paintPierLights, type Strung } from '../pierLights';
import { addHiResTexture, SPRITE_DENSITY } from '../hires';
import { OLD_BOX_AT, OLD_BOX_PX, paintLandingStep, paintOldBox } from './oldBoxArt';

const W = 480, H = 270;
const HORIZON = 120;
const WATER = 196; // boat waterline
const DECK = 176; // pier deck top
const PIER_X = 254; // pier end (lantern post)
const SUN_X = 240;
const BG_KEY = 'harbor-dock-bg-v1';
const LATE_KEY = 'harbor-dock-bg-late';
const HOUSE_KEY = 'harbor-dock-house';
const FG_KEY = 'harbor-dock-fg';
const OLD_BOX_KEY = 'harbor-dock-box';
const BOARDS_KEY = 'harbor-dock-boards';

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

function paintBackdrop(ctx: Ctx, sky = SKY, sea = SEA): void {
  ctx.imageSmoothingEnabled = false;
  ditherBands(ctx, sky, 0, HORIZON);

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
  ditherBands(ctx, sea, HORIZON, H);
  ctx.fillStyle = '#ffe2a8'; ctx.fillRect(0, HORIZON, W, 1);
  for (let y = HORIZON + 4; y < H; y += 3) {
    const dark = y > 170;
    ctx.fillStyle = dark ? 'rgba(18,14,40,0.32)' : 'rgba(255,214,160,0.30)';
    const step = 18 + (y - HORIZON) * 0.25;
    for (let x = Math.floor(hash(y, 1) * step); x < W; x += step) ctx.fillRect(Math.round(x), y, 2 + Math.floor(hash(x, y) * 5), 1);
  }

}

/** What the lantern over the boathouse door shows inside: rods on the wall, a shelf of tins, a life ring and a half-painted board. */
function paintWorkshop(ctx: Ctx): void {
  const px = (c: string, ...r: [number, number, number, number]) => { ctx.fillStyle = c; ctx.fillRect(...r); };
  for (let x = 54; x < 110; x += 7) px('#281a26', x, 120, 1, 30);
  // Lamplight pooled on the floor and the back wall, thinning out in a dither.
  for (let y = 121; y < 170; y++) for (let x = 53; x < 109; x++) {
    const d = Math.hypot((x - 81) / 24, (y - 134) / 20);
    if (d < 1 && (d < 0.55 ? (x + y) % 2 === 0 : (x + y * 2) % 4 === 0)) px(y < 150 ? '#4a2c2e' : '#5c3a2c', x, y, 1, 1);
  }
  [['#b88a4c', 57], ['#8a5a3c', 61], ['#5a86a0', 65]].forEach(([c, x]) => { px(c as string, x as number, 124, 1, 26); px('#1a1018', (x as number) - 1, 142, 3, 4); });
  px('#1a1018', 56, 130, 12, 1);
  px('#8a5a3c', 89, 135, 19, 2); px('#3c2620', 89, 137, 19, 1);
  for (const [x, hgt, c] of [[90, 5, '#4a8a86'], [95, 7, '#b8503c'], [101, 4, '#d0a850'], [105, 6, '#7a6a9a']] as const) { px(c, x, 135 - hgt, 3, hgt); px('#f0dcb0', x, 136 - hgt, 3, 1); }
  // The life ring.
  for (let y = -5; y <= 5; y++) for (let x = -5; x <= 5; x++) { const d = Math.hypot(x, y); if (d > 2.6 && d <= 5.3) px(Math.abs(x) < 2 || Math.abs(y) < 2 ? '#d8543c' : '#e8d8c0', 81 + x, 133 + y, 1, 1); }
  // The bench, and a board across it with its first coat.
  px('#a06a3e', 72, 158, 34, 2); px('#5a3a22', 74, 160, 2, 10); px('#5a3a22', 102, 160, 2, 10);
  px('#1a1018', 74, 153, 30, 5); px('#f0dcb0', 75, 154, 28, 3); px('#3aa6b0', 75, 154, 13, 3); px('#c8a878', 75, 156, 28, 1);
  px('#4a3a5a', 56, 160, 9, 10); px('#8a7a9a', 56, 160, 9, 1); px('#d8b478', 58, 158, 5, 2);
}

/** Structures in front of the water shimmer: boathouse, pier, posts, cooler, sign. */
function paintStructures(ctx: Ctx): void {
  ctx.imageSmoothingEnabled = false;
  // ---- Boathouse (left) ----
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
  paintWorkshop(ctx);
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
  // Lantern posts along the pier.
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

  // Cleat and coiled mooring rope on the deck.
  ctx.fillStyle = '#26242c'; ctx.fillRect(258, 174, 5, 2); ctx.fillRect(259, 173, 3, 1);
  ctx.fillStyle = '#8a8c98'; ctx.fillRect(258, 174, 5, 1);
  ctx.fillStyle = '#7a5a30'; ctx.fillRect(264, 172, 8, 4); ctx.fillRect(263, 173, 10, 2);
  ctx.fillStyle = '#d8b478'; ctx.fillRect(265, 172, 6, 1); ctx.fillRect(264, 174, 1, 1); ctx.fillRect(271, 174, 1, 1); ctx.fillRect(266, 175, 4, 1);
  ctx.fillStyle = '#b8945a'; ctx.fillRect(266, 173, 4, 1);
  ctx.fillStyle = '#4a3418'; ctx.fillRect(267, 174, 2, 1);
  // (The cat's cooler is drawn live by drawCooler(): on Sunset Hangout days it is pushed down the pier.)

  paintLandingStep(ctx);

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

// ---------- surfboards (v0.8) ------------------------------------------------------------------------
/** The rack stands on the pier beside the lantern post, tall enough to show over the cats. */
const RACK = { x: 257, y: 121, w: 33, h: DECK - 121, len: 49, half: 3.6 };
/** The board on show lies on brackets above the chalkboard, like a surf shop's sign. */
const SHOW = { x: 222, foot: 132, len: 44, half: 4 };

function paintBoards(ctx: Ctx): void {
  ctx.clearRect(0, 0, W, H);
  paintRack(ctx, RACK, state.savedSurfboards.map((b) => b?.design ?? null));
  const d = state.lastSurfboard;
  if (!d) return;
  for (const x of [SHOW.x - 13, SHOW.x + 12]) { ctx.fillStyle = '#4a3024'; ctx.fillRect(x, SHOW.foot - 4, 2, 4); ctx.fillStyle = '#7a5038'; ctx.fillRect(x, SHOW.foot - 4, 1, 4); }
  drawBoard(ctx, d, { cx: SHOW.x, cy: SHOW.foot - 7, len: boardLen(d, SHOW.len), half: SHOW.half, angle: 90 });
}

// ---------- sprites --------------------------------------------------------------------------------
const PIER_POSTS = [318, 390, 456];
/** Hanging lanterns: hook point (x, y), where the reflection starts on the water, swing phase. */
const LANTERNS = [
  { x: PIER_X - 6, y: 121, refl: WATER + 4, phase: 0 },
  ...PIER_POSTS.map((px, i) => ({ x: px - 4, y: 137, refl: WATER + 4, phase: 1.3 + i * 1.7 })),
  { x: 81, y: 117, refl: 212, phase: 2.1 }, // over the boathouse door
];

/** Where bought paper lanterns hang: sign to lantern post, then on along the pier. */
const PAPER_LINES: Strung[] = [
  { from: [195, 126], to: [PIER_X, 117], count: 5, sag: 7 },
  ...[[PIER_X + 2, 117, 3], [318, 135, 4], [390, 135, 4]].map(([x, y, count], i): Strung => ({ from: [x, y], to: [[318, 390, 456][i], 135], count, sag: 8 })),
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
const PAL: Record<string, number> = {
  w: 0xf4f4f0, g: 0x9aa4b0, s: 0xc8ccd4, k: 0x1a1a22, o: 0xf0a030, y: 0xe08a30,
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

const shade = (c: number) => mix(c, 0x1c1034, 0.4);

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

// ---------- harbor cats (v0.4): a pettable orange tom and, on sunset days, his black-cat girlfriend --
//
// The pier routine rotates every day (mode = day % 4): 0 Cooler Nap, 1 Pier Stroll, 2 Pier Fishing,
// 3 Sunset Hangout. Each cat owns a small invisible Phaser Zone that follows it, so the pointer shows a
// hand and a click (pet) gives a happy squint, floating pixel hearts and a purr. The cats are drawn
// into the dock's stepped top Graphics layer; all timing comes from delta.

export type CatKind = 'tom' | 'queen';
export type CatMode = 0 | 1 | 2 | 3;
export const CAT_MODE_NAMES = ['Cooler Nap', 'Pier Stroll', 'Pier Fishing', 'Sunset Hangout'] as const;

/** Sounds the cats ask the scene to play (kept out of the art module). */
export interface CatHooks {
  purr(kind: CatKind): void;
  meow(kind: CatKind, volume?: number): void;
}

/** A 7x6 heart, lit from the upper left. */
const HEART = (() => {
  const r = raster(14, 12), inside = (x: number, y: number) => { const X = (x - 6.5) / 5.6, Y = (4.6 - y) / 5.6; return Math.pow(X * X + Y * Y - 1, 3) - X * X * Y * Y * Y * 1.5 <= 0; };
  for (let y = 0; y < 12; y++) for (let x = 0; x < 14; x++) {
    if (!inside(x, y)) { if (inside(x + 1, y) || inside(x - 1, y) || inside(x, y + 1) || inside(x, y - 1)) dot(r, x, y, 0x6a1630); continue; }
    const l = x + y * 1.2; dot(r, x, y, (x === 3 || x === 4) && (y === 2 || y === 3) ? 0xffe8ee : l < 8 ? 0xff8ea6 : l < 14 ? 0xff5c80 : 0xd8385e);
  }
  return runsOf(r);
})();
const NOTE = ['..##', '..#.', '..#.', '###.', '###.'];
const SARDINE = (() => { const f = paintFish('sardine', 0, 0.6); return runsOf(f, -Math.round(f.w / 2), -Math.round(f.h / 2)); })();
const FX_PAL: Record<string, number> = {
  o: 0x6a1630, p: 0xff6688, h: 0xffd6e0, a: 0x5a86b0, b: 0x8ab8d8, w: 0xeef6fa, k: 0x1a1a22, '#': 0xfff0c0,
};

/** Yeti-style cooler, 16x11, lid top at y 166 (x 273 is its usual spot). */
function drawCooler(g: Phaser.GameObjects.Graphics, x: number): void {
  g.fillStyle(0x24223a).fillRect(x, 165, 16, 11);
  g.fillStyle(0xeef2f2).fillRect(x + 1, 168, 14, 7);
  g.fillStyle(0xc4d2d8).fillRect(x + 1, 173, 14, 2);
  g.fillStyle(0x3aa6b0).fillRect(x + 1, 166, 14, 2);
  g.fillStyle(0x86d6dc).fillRect(x + 1, 166, 14, 1);
  g.fillStyle(0x24223a).fillRect(x + 3, 170, 2, 1).fillRect(x + 11, 170, 2, 1);
  g.fillStyle(0xe08a30).fillRect(x + 7, 169, 2, 2); // little sticker
}

/** Walk a 1px pixel line (DDA) from (x0, y0) to (x1, y1). */
function line(x0: number, y0: number, x1: number, y1: number, plot: (x: number, y: number, i: number) => void): void {
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
  for (let i = 0; i <= n; i++) plot(Math.round(x0 + ((x1 - x0) * i) / n), Math.round(y0 + ((y1 - y0) * i) / n), i);
}

interface Particle { kind: 'heart' | 'note' | 'drop'; x: number; y: number; age: number; life: number; vx: number; vy: number; }
type Rect = { x: number; y: number; w: number; h: number };

interface CatActor {
  kind: CatKind;
  zone: Phaser.GameObjects.Zone;
  happyT: number; // squint + blush after a pet
  mouthT: number; // mouth open (meow)
  glanceT: number; // looking at the other cat
  hopT: number; // purchase hop
  blinkT: number; // seconds until the next blink (negative = blinking)
  purrAt: number; // last purr time (t), so rapid petting doesn't stack purrs
}

export interface HarborCats {
  readonly mode: CatMode;
  update(dt: number): void;
  draw(g: Phaser.GameObjects.Graphics, t: number): void;
  perk(): void;
  pet(kind: CatKind): void;
  /** A press on a cat, in either renderer. */
  press(kind: CatKind): void;
  /** v0.5: restyle the tom (breed, size, coat, pattern). */
  setLook(look: CatCosmetics): void;
  /** Whether he is at play, or the laser is out: worth drawing at a smoother rate. */
  lively(): boolean;
  /** Debug/test info: mode, what he's doing, counts, and each cat's world-space hit box. */
  info(): { mode: CatMode; name: string; activity: string; act: CatAct; pets: number; meows: number; pounces: number; hitboxes: Partial<Record<CatKind, Rect>> };
}

// The cats' days happen around the pier's end, where the eye goes first. The stroll goes down the pier and back.
const COOLER_X = 273;
const STROLL_STOPS: { x: number; face: -1 | 1; act: 'sniff' | 'sit' | 'look'; dur: number }[] = [
  { x: 277, face: -1, act: 'sniff', dur: 2.8 }, // nose down over the coiled mooring rope
  { x: 264, face: -1, act: 'sit', dur: 4.2 }, // sits at the pier end and watches the water
  { x: 372, face: 1, act: 'look', dur: 1.8 }, // wanders down the pier, looks back over his shoulder
  { x: 290, face: -1, act: 'sit', dur: 3.4 }, // sits by the cooler, eyes on the sunset
];
const FISH_X = COOLER_X + 2; // fishing tom sits on the cooler (sit sprite left edge)
const BOBBER = { x: 265, y: 198 }; // in the water just in front of the pier, between two pilings
const HANG_QUEEN_X = 257, HANG_TOM_X = 274, HANG_STRETCH_X = 254, HANG_COOLER_X = 296;

/** Things he does without leaving the spot where his routine has him. */
const STAYS: readonly CatAct[] = ['routine', 'sit', 'pet', 'eat', 'happy', 'sniff', 'belly', 'loaf'];
/** The cooler's lid, where two of the routines have him. */
const PERCH = 10, PERCH_SEC = 0.22;

function createHarborCats(scene: Phaser.Scene, mode: CatMode, hooks: CatHooks, play: CatPlay, look0: CatCosmetics = DEFAULT_CAT): HarborCats {
  let t = 0;
  let look = look0, collar = collarOn(state), build = buildCat(look, collar);
  let pets = 0, meows = 0;
  const particles: Particle[] = [];
  const { chase } = play, onCooler = mode === 0 || mode === 2;
  /** How far he still stands above the planks after being on the cooler. */
  let perch = onCooler ? PERCH : 0, lastAct: CatAct = chase.act;

  const makeActor = (kind: CatKind): CatActor => {
    const zone = scene.add.zone(0, 0, 10, 10).setOrigin(0).setDepth(4).setInteractive({ useHandCursor: true });
    zone.on(Phaser.Input.Events.POINTER_DOWN, () => { if (!play.yarnOut) api.press(kind); });
    return { kind, zone, happyT: 0, mouthT: 0, glanceT: 0, hopT: 0, blinkT: 2 + Math.random() * 3, purrAt: -9 };
  };
  const tom = makeActor('tom');
  const queen = mode === 3 ? makeActor('queen') : null;
  const actor = (k: CatKind) => (k === 'tom' ? tom : queen);

  // Mode 0: nap / perk.
  let perkT = 0, perkDur = 1.9, zT = 0;
  // Mode 1: stroll.
  let walkX = 300, stop = 0, waitT = 0.6, pauseT = 0, face: -1 | 1 = -1;
  // Mode 2: fishing.
  let fishPhase: 'idle' | 'bite' | 'tug' | 'fly' | 'hold' | 'fade' = 'idle', fishT = 5 + Math.random() * 3, fishAge = 0, caught = false;
  // Mode 3: hangout.
  let stretchT = 7 + Math.random() * 3, stretchAge = -1, nextSpeaker: CatKind = 'tom';
  // Ambient meows (every ~14-22 s; the first one comes a little sooner).
  let meowT = 7 + Math.random() * 5;
  let answerT = -1; // mode 3: the other cat answers

  const puff = (kind: Particle['kind'], x: number, y: number, n: number) => {
    for (let i = 0; i < n; i++) {
      particles.push({ kind, x: x + (i - (n - 1) / 2) * 5 + (Math.random() * 2 - 1), y, age: -i * 0.14, life: 1.4, vx: (Math.random() * 2 - 1) * 2, vy: -11 - Math.random() * 3 });
    }
    if (particles.length > 24) particles.splice(0, particles.length - 24);
  };

  /** Where each cat's head is right now (for particles), and its hit box. */
  const tomBox = (): Rect => {
    if (chase.busy) { const b = play.box(); return { ...b, y: b.y - perch }; }
    if (mode === 0) return { x: 268, y: 148, w: 24, h: 28 };
    if (mode === 2) return { x: FISH_X - 3, y: 148, w: 18, h: 28 };
    if (mode === 3) return { x: HANG_TOM_X, y: 158, w: 15, h: 19 };
    if (strollSitting()) return { x: Math.round(walkX) - 8, y: 158, w: 16, h: 19 };
    return { x: Math.round(walkX) - 11, y: 162, w: 22, h: 15 };
  };
  const queenBox = (): Rect => (stretchAge >= 0 ? { x: HANG_STRETCH_X, y: 161, w: 17, h: 16 } : { x: HANG_QUEEN_X - 2, y: 157, w: 14, h: 20 });
  const strollSitting = () => mode === 1 && (pauseT > 0 || (waitT > 0 && STROLL_STOPS[stop].act === 'sit'));

  const meow = (k: CatKind, volume = 1) => {
    const a = actor(k);
    if (!a) return;
    hooks.meow(k, volume);
    meows++;
    a.mouthT = 0.45;
    const b = k === 'tom' ? tomBox() : queenBox();
    puff(k === 'queen' ? 'heart' : 'note', b.x + b.w / 2, b.y - 2, 1);
    const other = k === 'tom' ? queen : tom;
    if (other && mode === 3) other.glanceT = 1.4;
  };

  const api: HarborCats = {
    mode,
    press(kind) { if (kind === 'tom') play.press(); else api.pet(kind); },
    lively: () => chase.busy || play.laser,
    pet(kind) {
      const a = actor(kind);
      if (!a) return;
      pets++;
      a.happyT = 2.2;
      a.blinkT = 3;
      if (t - a.purrAt > 1.1) { hooks.purr(kind); a.purrAt = t; }
      const b = kind === 'tom' ? tomBox() : queenBox();
      puff('heart', b.x + b.w / 2, b.y + 1, 2 + (pets % 2));
    },
    setLook(l) { look = l; build = buildCat(look, collar); },
    perk() {
      if (chase.busy) return;
      if (mode === 0) { perkT = perkDur = 1.9; tom.happyT = 0; return; } // hop + "!" on the cooler
      tom.hopT = 0.5;
      tom.happyT = Math.max(tom.happyT, 1.4);
      if (mode === 1) pauseT = Math.max(pauseT, 1.6);
    },
    info() {
      const hitboxes: Partial<Record<CatKind, Rect>> = { tom: tomBox() };
      if (queen) hitboxes.queen = queenBox();
      const activity = chase.busy ? chase.act : mode === 0 ? (perkT > 0 ? 'perked' : 'napping')
        : mode === 1 ? (pauseT > 0 ? 'petted' : waitT > 0 ? STROLL_STOPS[stop].act : 'walking')
        : mode === 2 ? fishPhase
        : stretchAge >= 0 ? stretchFrame(stretchAge) : 'sitting';
      return { mode, name: CAT_MODE_NAMES[mode], activity, act: chase.act, pets, meows, pounces: chase.pounces, hitboxes };
    },
    update(dt) {
      t += dt;
      zT += dt;
      for (const a of [tom, queen]) {
        if (!a) continue;
        a.happyT = Math.max(0, a.happyT - dt);
        a.mouthT = Math.max(0, a.mouthT - dt);
        a.glanceT = Math.max(0, a.glanceT - dt);
        a.hopT = Math.max(0, a.hopT - dt);
        a.blinkT -= dt;
        if (a.blinkT < -0.14) a.blinkT = 2.5 + Math.random() * 3.5;
      }
      chase.rest(mode === 1 ? walkX : HARBOR_HOMES[mode], mode === 1 ? face : -1);
      play.update(dt);
      if (collar !== collarOn(state)) { collar = !collar; build = buildCat(look, collar); }
      const act = chase.act;
      if (act !== lastAct) {
        // Play starts at his strip's end if the stroll had taken him past it, and the stroll picks up from there.
        if (lastAct === 'routine' && mode === 1) walkX = Math.min(walkX, play.spot.strip.x1);
        if (act === 'pet' || act === 'belly') pets++;
        if (act === 'routine' && onCooler && perch === 0) { perch = PERCH; tom.hopT = 0.5; }
        lastAct = act;
      }
      if (!STAYS.includes(act)) perch = Math.max(0, perch - (PERCH / PERCH_SEC) * dt);
      if (perkT > 0 && !chase.busy) perkT = Math.max(0, perkT - dt);
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.age += dt;
        if (p.age < 0) continue;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.kind === 'drop') p.vy += 90 * dt;
        if (p.age > p.life) particles.splice(i, 1);
      }

      // Ambient meows. A napping tom only gives a sleepy little mrrp.
      if ((meowT -= dt) <= 0) {
        meowT = 14 + Math.random() * 8;
        if (chase.busy || (mode === 2 && fishPhase !== 'idle')) meowT = 2; // mouth full / busy: a moment later
        if (mode === 3) {
          meow(nextSpeaker);
          answerT = 0.95;
          nextSpeaker = nextSpeaker === 'tom' ? 'queen' : 'tom';
        } else meow('tom', mode === 0 && perkT <= 0 ? 0.55 : 1);
      }
      if (answerT > 0 && (answerT -= dt) <= 0) meow(nextSpeaker === 'tom' ? 'queen' : 'tom');

      if (mode === 1 && !chase.busy) {
        // Walk between stops; pause at each one (sniff the rope, sit and watch the water, look back).
        if (pauseT > 0) pauseT = Math.max(0, pauseT - dt);
        else if (waitT > 0) {
          waitT -= dt;
          if (waitT <= 0) stop = (stop + 1) % STROLL_STOPS.length;
        } else {
          const s = STROLL_STOPS[stop];
          const dx = s.x - walkX;
          face = dx < 0 ? -1 : 1;
          const stepX = 13 * dt;
          if (Math.abs(dx) <= stepX) { walkX = s.x; face = s.face; waitT = s.dur; }
          else walkX += Math.sign(dx) * stepX;
        }
      }

      if (mode === 2 && !chase.busy) {
        fishT -= dt;
        fishAge += dt;
        const next = (p: typeof fishPhase, dur: number) => { fishPhase = p; fishT = dur; fishAge = 0; };
        if (fishT <= 0) {
          if (fishPhase === 'idle') next('bite', 1.1);
          else if (fishPhase === 'bite') next('tug', 0.3);
          else if (fishPhase === 'tug') {
            caught = Math.random() < 0.7;
            if (caught) {
              next('fly', 0.75);
              for (let i = 0; i < 5; i++) particles.push({ kind: 'drop', x: BOBBER.x + 1, y: BOBBER.y, age: 0, life: 0.55, vx: (i - 2) * 9, vy: -26 - Math.random() * 14 });
            } else next('idle', 3 + Math.random() * 3);
          } else if (fishPhase === 'fly') next('hold', 1.3);
          else if (fishPhase === 'hold') { next('fade', 0.45); tom.happyT = Math.max(tom.happyT, 1.4); }
          else next('idle', 5 + Math.random() * 4);
        }
      }

      if (mode === 3) {
        if (stretchAge < 0 && chase.dot !== null) stretchT = Math.max(stretchT, 2); // she'd rather watch
        if (stretchAge >= 0) {
          stretchAge += dt;
          if (stretchAge > STRETCH_TOTAL) { stretchAge = -1; stretchT = 8 + Math.random() * 5; }
        } else if ((stretchT -= dt) <= 0) stretchAge = 0;
      }

      // Keep the hit zones on the cats.
      const tb = tomBox();
      tom.zone.setPosition(tb.x, tb.y).setSize(tb.w, tb.h);
      if (queen) { const qb = queenBox(); queen.zone.setPosition(qb.x, qb.y).setSize(qb.w, qb.h); }
    },
    draw(g, time) {
      // The 3D set casts its own shadows; on the flat pier each cat gets a soft one under the paws.
      const flat = g instanceof Phaser.GameObjects.Graphics;
      const cat = (who: CatBuild, a: CatActor, view: Partial<CatView>, x: number, y: number, flip = false) => {
        const hop = a.hopT > 0 ? -Math.sin((1 - a.hopT / 0.5) * Math.PI) * 4 : 0, half = catRuns(who, view).w / 2 - 2;
        if (flat) for (const [w, h] of [[half, 1], [half - 1.5, 1.5]]) g.fillStyle(0x1c1034, 0.2).fillRect(x - w, y - h / 2, w * 2, h);
        drawCat(g, who, { ...idle(time + (who === QUEEN ? 1.7 : 0)), blush: a.happyT > 0, mouth: a.mouthT > 0, ...view }, x, y + Math.round(hop * 2) / 2, flip);
      };
      const eyes = (a: CatActor): CatEyes => (a.happyT > 0 ? 'happy' : a.blinkT < -0.045 && a.blinkT > -0.1 ? 'shut' : a.blinkT < 0 ? 'half' : 'open');
      const tomSit = (x: number, y: number, dir: 'left' | 'right', more: Partial<CatView> = {}) => cat(build, tom, { eyes: eyes(tom), look: dir === 'left' ? -1 : 1, ...more }, x, y);

      drawCooler(g, mode === 1 || mode === 3 ? HANG_COOLER_X : COOLER_X);

      if (mode === 0 && !chase.busy) {
        // Dock cat on the cooler: asleep (breathing, drifting z's) or perked up (after a pet or a purchase).
        if (perkT > 0) {
          const age = perkDur - perkT;
          const hop = age < 0.28 ? -Math.round(Math.sin((age / 0.28) * Math.PI) * 4) : 0;
          const pleased = tom.happyT > 0 && age > 0.3;
          cat(build, tom, { eyes: pleased ? 'happy' : age < 1.4 && tom.happyT <= 0 ? 'wide' : 'open', blush: pleased }, 281, 166 + hop);
          if (tom.happyT <= 0 && age > 0.1 && age < 1.4) g.fillStyle(0xffd24a).fillRect(280.5, 141 + hop, 1, 3).fillRect(280.5, 145 + hop, 1, 1);
        } else {
          cat(build, tom, { body: 'nap', eyes: 'shut', mouth: false, ear: 0 }, 280, 166);
          // Two z's drifting up, out of phase.
          for (const off of [0, 1.3]) {
            const zf = ((zT + off) % 2.6) / 2.6;
            const big = off === 0 ? 1 : 0;
            const zx = 284 + Math.round(zf * 5) + (off ? 3 : 0), zy = 155 - Math.round(zf * 13);
            const za = zf < 0.7 ? 0.9 : 0.9 * (1 - (zf - 0.7) / 0.3);
            g.fillStyle(0xfff6ea, za).fillRect(zx, zy, 3 + big, 1).fillRect(zx + 1 + big, zy + 1, 1, 1);
            if (big) g.fillRect(zx + 1, zy + 2, 1, 1);
            g.fillRect(zx, zy + 2 + big, 3 + big, 1);
          }
        }
      }

      if (mode === 1 && !chase.busy) {
        const s = STROLL_STOPS[stop];
        const x = Math.round(walkX);
        if (strollSitting()) {
          tomSit(x, DECK, (tom.glanceT > 0 ? -face : face) < 0 ? 'left' : 'right');
        } else {
          const walking = waitT <= 0 && pauseT <= 0;
          const sniff = !walking && s.act === 'sniff';
          const back = !walking && s.act === 'look' && waitT < s.dur - 0.4;
          cat(build, tom, { body: walking ? 'walk' : 'stand', gait: walking ? Math.floor(time * 9) % 8 : Math.floor(time * 3) % 2, sniff, back, look: back ? -1 : 1, eyes: sniff ? 'half' : eyes(tom) }, x, DECK, face < 0);
        }
      }

      if (mode === 2 && !chase.busy) {
        // Perched on the cooler with a stick rod; the line drops off the front of the pier to a bobber.
        const tug = fishPhase === 'tug' || (fishPhase === 'fly' && fishAge < 0.25);
        const tipX = tug ? BOBBER.x + 3 : BOBBER.x + 1, tipY = tug ? 150 : 154;
        tomSit(FISH_X + 6, 166, fishPhase === 'hold' ? 'right' : 'left', { reach: true });
        // Stick: paw to tip, a 1px brown line with a lighter top edge.
        const paw = reachPaw(build), px0 = Math.round(FISH_X + 6 + paw.x), py0 = Math.round(166 + paw.y);
        line(px0, py0, tipX, tipY, (x, y, i) => {
          g.fillStyle(0x6a4424).fillRect(x, y, 1, 1);
          if (i % 3 === 1) g.fillStyle(0xb08050).fillRect(x, y - 1, 1, 1);
        });
        g.fillStyle(build.paw).fillRect(px0 - 0.5, py0 - 0.5, 2, 1.5).fillStyle(shade(build.paw)).fillRect(px0 - 0.5, py0 + 0.5, 2, 0.5); // paw on the stick
        const dip = fishPhase === 'bite' ? (Math.floor(fishAge * 7) % 3 === 0 ? 2 : 0) : fishPhase === 'tug' ? 2 : 0;
        const bobY = BOBBER.y + Math.round(Math.sin(time * 2.2) * 0.6) + dip;
        const flying = fishPhase === 'fly';
        const endY = flying ? Math.max(tipY + 2, Math.round(BOBBER.y - fishAge * 60)) : bobY - 2;
        line(tipX, tipY + 1, BOBBER.x + 1, endY, (x, y) => { g.fillStyle(0xf2ecd8, 0.6).fillRect(x, y, 1, 1); });
        if (!flying) {
          g.fillStyle(0xe04848).fillRect(BOBBER.x, bobY - 1, 3, 1).fillRect(BOBBER.x + 1, bobY - 2, 1, 1);
          g.fillStyle(0xfff4ea).fillRect(BOBBER.x, bobY, 3, 1);
          g.fillStyle(0x2a1a2a).fillRect(BOBBER.x + 1, bobY + 1, 1, 1);
          if (dip) g.fillStyle(0xffe2a8, 0.8).fillRect(BOBBER.x - 3, BOBBER.y + 2, 2, 1).fillRect(BOBBER.x + 4, BOBBER.y + 2, 2, 1);
        }
        // The sardine: flicked up out of the water in an arc, caught in his mouth, then gobbled.
        if (flying || fishPhase === 'hold' || fishPhase === 'fade') {
          const mouth = { x: FISH_X + 4, y: 157 };
          let fx = mouth.x, fy = mouth.y, flip = false, alpha = 1;
          if (flying) {
            const f = Math.min(1, fishAge / 0.75);
            fx = BOBBER.x + (mouth.x - BOBBER.x) * f;
            fy = BOBBER.y + (mouth.y - BOBBER.y) * f - Math.sin(f * Math.PI) * 18;
            flip = Math.floor(fishAge * 10) % 2 === 0;
          } else {
            flip = fishPhase === 'hold' && Math.floor(fishAge * 6) % 2 === 0; // still wriggling
            if (fishPhase === 'fade') alpha = Math.max(0, 1 - fishAge / 0.45);
          }
          drawRuns(g, SARDINE, Math.round(fx), Math.round(fy), flip, alpha);
        }
      }

      if (mode === 3) {
        // Side by side at the end of the pier, watching the sun go down.
        const q = queen!;
        if (stretchAge < 0) cat(QUEEN, q, { eyes: eyes(q), look: chase.dot !== null ? (chase.dot > HANG_QUEEN_X + 5 ? 1 : -1) : q.glanceT > 0 ? 1 : -1 }, HANG_QUEEN_X + 5, DECK);
        else {
          // In profile facing the sunset, with a little yawn at the top of the arch.
          const body = stretchFrame(stretchAge);
          cat(QUEEN, q, { body, eyes: body === 'bow' ? 'shut' : eyes(q), mouth: body === 'arch' || q.mouthT > 0, look: 1 }, HANG_STRETCH_X + 11, DECK, true);
        }
        if (!chase.busy) tomSit(HANG_TOM_X + 7, DECK, 'left');
      }

      // At play, or with the laser out, he is painted from the chase. A lifted pen keeps him on the cooler until he hops down.
      const lifted: Pen = perch > 0 && chase.busy ? { fillStyle(c, a) { g.fillStyle(c, a); return lifted as Phaser.GameObjects.Graphics; }, fillRect(x, y, w, h) { g.fillRect(x, y - perch, w, h); return lifted as Phaser.GameObjects.Graphics; } } : g;
      play.draw(lifted);

      // Floating hearts, notes and splash drops.
      for (const p of particles) {
        if (p.age < 0) continue;
        const f = p.age / p.life;
        const a = f < 0.6 ? 1 : Math.max(0, 1 - (f - 0.6) / 0.4);
        const sway = p.kind === 'drop' ? 0 : Math.round(Math.sin(p.age * 5 + p.x) * 1);
        if (p.kind === 'heart') drawRuns(g, HEART, Math.round(p.x - 3 + sway), Math.round(p.y - 6), false, a);
        else if (p.kind === 'note') sprite(g, NOTE, Math.round(p.x - 2 + sway), Math.round(p.y - 5), FX_PAL, false, a);
        else g.fillStyle(0xd8eef8, a).fillRect(Math.round(p.x), Math.round(p.y), 1, 1);
      }
    },
  };
  return api;
}

/** The stretch, in seconds: get up, stand, play-bow (front paws low, rump high), stand, arch, stand, sit. */
const STRETCH_STEPS: [frame: 'stand' | 'bow' | 'arch', dur: number][] = [
  ['stand', 0.45], ['bow', 1.4], ['stand', 0.3], ['arch', 1.3], ['stand', 0.45],
];
const STRETCH_TOTAL = STRETCH_STEPS.reduce((n, [, d]) => n + d, 0);
function stretchFrame(age: number): 'stand' | 'bow' | 'arch' {
  let acc = 0;
  for (const [frame, d] of STRETCH_STEPS) { acc += d; if (age < acc) return frame; }
  return 'stand';
}

/** The finger dock from the chalkboard's piling to the pier: the plank the cat plays on, in front of the moored boat. */
function paintFingerDock(g: Phaser.GameObjects.Graphics): void {
  const x0 = 189, w = PIER_X - x0;
  g.fillStyle(0xe8b474).fillRect(x0, DECK, w, 1).fillStyle(0xc08a54).fillRect(x0, DECK + 1, w, 2).fillStyle(0x6e4630).fillRect(x0, DECK + 3, w, 2).fillStyle(0x3a2418).fillRect(x0, DECK + 5, w, 1);
  for (let x = x0 + 9; x < PIER_X; x += 11) g.fillStyle(0x8a5c38).fillRect(x, DECK + 1, 1, 2).fillStyle(0x4e301d).fillRect(x, DECK + 3, 1, 2);
  // Knee braces down to the piling and the pier.
  for (let i = 0; i < 7; i++) g.fillStyle(0x55362a).fillRect(197 + i, DECK + 12 - i, 2, 1).fillRect(PIER_X - 2 - i, DECK + 12 - i, 2, 1);
}

export interface HarborDock {
  /** Change the hour: another sky and sea, and what stands behind the pier. */
  wear(e: DockEvening): void;
  readonly boat: BoatView;
  /** Swap the moored boat's look (after a boat upgrade); it re-centers against the pier. */
  setBoatLook(look: BoatLook): void;
  /** The pier cats (pettable; the routine rotates by day). */
  readonly cats: HarborCats;
  /** The dock cat wakes, hops and sits up for a moment (after a purchase). */
  perkCat(): void;
  /** v0.8: redraw the surfboard rack and the showcase board after they changed. */
  syncBoards(): void;
  /** Whether a world point is on the old box at the end of the dock (2D only: the 3D set has its own). */
  boxAt(x: number, y: number): boolean;
  boxRect: Rect;
  rattleBox(): void;
  /** Where the things that open something are drawn. */
  doors(): Record<HarborDoor, Rect>;
}
/** What in the picture opens one of the Harbor's sheets: your boat, the shop's sign and the surfboard rack. */
export type HarborDoor = 'boat' | 'shop' | 'rack';

/** The most of a boat's height that takes a click: the hull and the cabin, not the top of the mast. */
const BOAT_TALL = 34;
const BOX_RECT: Rect = { x: OLD_BOX_AT.x - 1, y: OLD_BOX_AT.y - OLD_BOX_PX.h / SPRITE_DENSITY - 1, w: OLD_BOX_PX.w / SPRITE_DENSITY + 2, h: OLD_BOX_PX.h / SPRITE_DENSITY + 3 };

/** Another hour for the dock, brought by a screen that has one. `house` paints behind the pier, over the water, in dock pixels. */
export interface DockEvening { sky: string[]; sea: string[]; warm: string; house(ctx: CanvasRenderingContext2D): void }

export interface HarborDockOptions {
  /** Pier routine: 0 Cooler Nap, 1 Pier Stroll, 2 Pier Fishing, 3 Sunset Hangout (usually day % 4). */
  catMode?: number;
  /** Cat sounds (purr / meow); silent if left out. */
  catHooks?: CatHooks;
  /** The player's customized dock cat (breed, size, pattern, colors). */
  catLook?: CatCosmetics;
  /** The old box's latch hangs loose. */
  boxOpen?: boolean;
  /** The volleyball cup on its counter, and the banner of a tournament day. */
  cup?: HarborCup;
  /** The festival coming tonight, or null. The dock hangs its decorations in the morning. */
  festival?: FestivalDress | null;
  /** The player's side of the cat: laser, treats, petting. */
  play: CatPlay;
}

/** Build the golden-hour dock. Everything is cleaned up with the scene. */
export function createHarborDock(scene: Phaser.Scene, opts: HarborDockOptions): HarborDock {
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
  const back = scene.add.image(0, 0, BG_KEY).setOrigin(0).setDepth(0);
  const waterG = scene.add.graphics().setDepth(1);
  // Blank until the dock wears another evening, so the 3D switch already holds it with everything else.
  const houseTex = scene.textures.exists(HOUSE_KEY) ? scene.textures.get(HOUSE_KEY) as Phaser.Textures.CanvasTexture : scene.textures.createCanvas(HOUSE_KEY, W * 2, H * 2)!;
  houseTex.getContext().clearRect(0, 0, W * 2, H * 2); houseTex.refresh();
  scene.add.image(0, 0, HOUSE_KEY).setOrigin(0).setScale(0.5).setDepth(1.2);
  scene.add.image(0, 0, FG_KEY).setOrigin(0).setDepth(1.5);
  // Your surfboards, behind the pier edge, the mooring rope and the cats. One texture, repainted in place, so
  // the image that the 3D switch hides stays the same object.
  const boardsTex = scene.textures.exists(BOARDS_KEY) ? scene.textures.get(BOARDS_KEY) as Phaser.Textures.CanvasTexture : scene.textures.createCanvas(BOARDS_KEY, W, H)!;
  const syncBoards = () => { paintBoards(boardsTex.getContext()); boardsTex.refresh(); };
  syncBoards();
  scene.add.image(0, 0, BOARDS_KEY).setOrigin(0).setDepth(1.4);
  const party = opts.festival ? new FestivalDecor(scene, 'harbor', opts.festival) : null;
  const boat = new BoatView(scene, 0, WATER, currentBoatLook());
  boat.setRodVisible(false).setDepth(2);
  for (const open of [false, true]) if (!scene.textures.exists(`${OLD_BOX_KEY}-${open}`)) addHiResTexture(scene, `${OLD_BOX_KEY}-${open}`, paintOldBox(open));
  const boxImg = scene.add.image(OLD_BOX_AT.x, OLD_BOX_AT.y, `${OLD_BOX_KEY}-${opts.boxOpen === true}`).setOrigin(0, 1).setDepth(2.5);
  paintFingerDock(scene.add.graphics().setDepth(2.6));
  if (opts.cup) placeHarborCup(scene, opts.cup);
  const topG = scene.add.graphics().setDepth(3), catsG = scene.add.graphics().setDepth(3.1);
  const drawCats = () => { catsG.clear(); cats.draw(catsG, t); };
  const catMode = ((Math.floor(opts.catMode ?? 0) % 4) + 4) % 4 as CatMode;
  const cats = createHarborCats(scene, catMode, opts.catHooks ?? { purr: () => {}, meow: () => {} }, opts.play, opts.catLook);

  const placeBoat = () => {
    const w = boatDims(boat.look.level).w;
    boat.x = Math.round(PIER_X - 3 - w / 2);
  };
  placeBoat();

  let t = 0, step = -1, catStep = -1, shake = 0;
  let gullFly = -1, gullNext = 4 + Math.random() * 6, gullY = 50;
  let gullLook = [0, 0]; // per perched gull: seconds left facing the other way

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
    if (state.keepsakes.lanterns) paintPierLights(topG, PAPER_LINES, t);
    // Perched gulls: left piling cap and the lantern post.
    const hop0 = Math.sin(t * 0.9) > 0.97 ? -1 : 0;
    sprite(topG, GULL, 190, 118 + hop0, PAL, gullLook[0] > 0);
    sprite(topG, GULL, PIER_X - 3, 107, PAL, gullLook[1] <= 0);
    // A gull gliding across the sunset now and then.
    if (gullFly >= 0) {
      const fx = Math.round(-10 + gullFly * 26), fy = Math.round(gullY + Math.sin(gullFly * 1.7) * 4);
      sprite(topG, GULL_FLY[Math.floor(gullFly * 5) % 2], fx, fy, PAL);
    }
    drawCats();
  };

  const tick = (_time: number, deltaMs: number) => {
    if (scene.time.paused) return; // the pause menu is open
    const dt = Math.min(deltaMs, 100) / 1000;
    t += dt;
    cats.update(dt);
    party?.update(dt);
    if (shake > 0) {
      shake = Math.max(0, shake - dt);
      boxImg.x = OLD_BOX_AT.x + (shake > 0 ? Math.round(Math.sin(shake * 60)) / SPRITE_DENSITY : 0);
    }
    gullLook = gullLook.map((v) => v - dt);
    if (hash(Math.floor(t * 2), 5) > 0.985 && gullLook[0] <= 0) gullLook[0] = 1.5;
    if (hash(Math.floor(t * 2), 11) > 0.985 && gullLook[1] <= 0) gullLook[1] = 1.8;
    if (gullFly >= 0) {
      gullFly += dt;
      if (gullFly * 26 > W + 20) { gullFly = -1; gullNext = 8 + Math.random() * 10; }
    } else if ((gullNext -= dt) <= 0) { gullFly = 0; gullY = 34 + Math.random() * 36; }
    const ns = Math.floor(t * 12);
    if (ns !== step) { step = ns; draw(); } else if (cats.lively() && Math.floor(t * 30) !== catStep) { catStep = Math.floor(t * 30); drawCats(); }
  };
  draw();
  scene.events.on(Phaser.Scenes.Events.UPDATE, tick);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => scene.events.off(Phaser.Scenes.Events.UPDATE, tick));

  return {
    boat,
    setBoatLook(look) { boat.setLook(look); placeBoat(); draw(); },
    cats,
    wear(e) {
      if (!scene.textures.exists(LATE_KEY)) {
        const tex = scene.textures.createCanvas(LATE_KEY, W, H)!, ctx = tex.getContext();
        paintBackdrop(ctx, e.sky, e.sea);
        ctx.globalCompositeOperation = 'soft-light'; ctx.globalAlpha = 0.6; ctx.fillStyle = e.warm; ctx.fillRect(0, 0, W, H);
        ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
        tex.refresh();
      }
      back.setTexture(LATE_KEY);
      const ctx = houseTex.getContext();
      ctx.save(); ctx.scale(2, 2); ctx.imageSmoothingEnabled = false; e.house(ctx); ctx.restore();
      houseTex.refresh();
    },
    perkCat() { cats.perk(); draw(); },
    syncBoards,
    boxRect: BOX_RECT,
    boxAt: (x, y) => x >= BOX_RECT.x && x <= BOX_RECT.x + BOX_RECT.w && y >= BOX_RECT.y && y <= BOX_RECT.y + BOX_RECT.h,
    rattleBox() { shake = OLD_BOX.rattleSec; },
    doors() {
      const { w, h } = boatDims(boat.look.level), up = Math.min(h, BOAT_TALL);
      return { boat: { x: boat.x - w / 2, y: WATER + 4 - up, w, h: up }, shop: { x: 197, y: 120, w: 48, h: 37 }, rack: { x: RACK.x - 1, y: RACK.y, w: RACK.w + 2, h: RACK.h } };
    },
  };
}

// ---------- crisp gear previews for the Upgrades sheet --------------------------------------------------
export const PREVIEW_W = 100;
export const PREVIEW_H = 44;
const PV_WATER = 38; // room for a flag above the biggest boat, and just enough below it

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

// ---------------------------------------------------------------- v0.5 Pass 2: cat customizer preview

export type CatPose = 'sit' | 'walk' | 'nap';

export interface CatPoseState {
  pose: CatPose;
  blink: boolean; // eyes shut for a blink
  happy: boolean; // squint + blush after a pet
  mouth: boolean; // meowing
  step: boolean; // walk frame
  t: number; // seconds, for the tail swish and breathing
}

/** The player's cat at rest in a pose: its size, and where the middle of its paws is. */
export const restCat = (look: CatCosmetics, body: CatPose) => catRuns(buildCat(look), { body, eyes: body === 'nap' ? 'shut' : 'open', look: body === 'walk' ? 1 : 0 });

/** When each pen last saw a blink start or end, for the half-closed lids on either side of it. */
const blinks = new WeakMap<object, { shut: boolean; at: number }>();

/**
 * Draw the player's cat in a pose, standing on y with its left side at x (world units; scale the Graphics
 * for a big preview). Returns the drawn size, so a caller can center or hit-test it.
 */
export function drawCatPose(g: Phaser.GameObjects.Graphics, look: CatCosmetics, x: number, y: number, st: CatPoseState): { w: number; h: number } {
  let b = blinks.get(g);
  if (!b) blinks.set(g, b = { shut: st.blink, at: -9 });
  if (b.shut !== st.blink) { b.shut = st.blink; b.at = st.t; }
  const lid = st.t - b.at, eyes: CatEyes = st.pose === 'nap' ? (st.happy ? 'happy' : 'shut') : st.happy ? 'happy' : lid >= 0 && lid < 0.045 ? 'half' : st.blink ? 'shut' : 'open';
  const cat = buildCat(look), body = st.pose, rest = restCat(look, body); // measured at rest, so it stays put while it swishes and breathes
  drawCat(g, cat, { ...idle(st.t), body, eyes, blush: st.happy, mouth: st.mouth && body !== 'nap', look: body === 'walk' ? 1 : 0, gait: body === 'walk' ? (Math.floor(st.t * 9) + (st.t === 0 && st.step ? 4 : 0)) % 8 : 0 }, x + rest.left, y);
  return { w: rest.w, h: rest.h };
}

/** Pixel heart for pet feedback (same art as the harbor). */
export function drawHeart(g: Phaser.GameObjects.Graphics, x: number, y: number, alpha: number): void {
  drawRuns(g, HEART, x, y, false, alpha);
}
