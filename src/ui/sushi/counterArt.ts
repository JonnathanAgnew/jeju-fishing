// The Pier Sunset Restaurant in 2D Lite, from the chef's side: golden hour over the sea behind the guests, then the
// noren, the cypress hand-over shelf and the basalt worktop with the board, the trays and the bar. Static pixels are
// painted once into textures. The sun, its path on the water, the darker sky and the lanterns move each frame.
//
// Only scenery lives here, so the 3D set can replace all of it. Guests, plates, the fillet and the knife are the scene's.
import Phaser from 'phaser';
import type { TruckLook } from '../../systems/TruckLook';
import type { LegendMount } from '../../systems/LegendWall';
import { bayer, css, ditherGradient, rgb, silhouette } from '../art';
import { Px, clamp01, hash } from '../hallabong/px';
import { BAR_AT, BOARD, HORIZON_Y, HUD_Y, OPENING, SEAT_X, SHELF, SUN, TRAYS, type SushiLive } from './layout';
import { sideWindow } from './sideWindowArt';
import { iceAt, mix, paintStoneware } from './plateArt';
import { trophyWall } from './trophyWallArt';

const W = 480, H = 270;
const KEY = { sky: 'sushi-sky', skyDusk: 'sushi-sky-dusk', sun: 'sushi-sun', sea: 'sushi-sea', seaDusk: 'sushi-sea-dusk', front: 'sushi-front', bar: 'sushi-front-bar', lantern: 'sushi-lantern', glow: 'sushi-lantern-glow' };
const HINOKI = { lit: 0xf6dcae, pale: 0xe6c795, mid: 0xc99a62, low: 0x8a5f38, deep: 0x553620 };
const BASALT = { lit: 0x4c4658, mid: 0x2f2a38, low: 0x1c1924 };
const DECK_Y = 101;
const HALO = 34;
/** How far the sun sinks over a night's service. */
const SUN_DROP = 9;
const NOREN = { y: OPENING.y, h: 17, panel: 80 };
/** Lanterns hang between the seats, clear of the sun. */
const LANTERNS = [{ x: 22, y: 34 }, { x: 162, y: 38 }, { x: 458, y: 34 }];

const canvas = (w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')!]; };
const rect = (ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, c: number, a = 1) => { ctx.fillStyle = css(rgb(c), a); ctx.fillRect(x, y, w, h); };

// ---------- outside ----------

const LIGHT = {
  gold: { sky: [0x4a2a5e, 0x8a3c66, 0xc85062, 0xe8705a, 0xf89c64, 0xffc27a], sea: [0xf0a274, 0xb65c6c, 0x70406c, 0x46305e], cloud: 0x9a4a72, under: 0xffd08a, isle: 0x5a3458, isleLit: 0xb8606a, far: 0xb45c6a, swell: 0xffb486 },
  dusk: { sky: [0x241d48, 0x4a2a62, 0x8c3c68, 0xc4546a, 0xe87c62, 0xf8a870], sea: [0xc06a6c, 0x7c3f68, 0x452f62, 0x2a2450], cloud: 0x552f60, under: 0xf08a70, isle: 0x34244a, isleLit: 0x7a4260, far: 0x7a4064, swell: 0xe08078 },
};
type Light = (typeof LIGHT)['gold'];

/** Long flat clouds: x, y, length, thickness. */
const CLOUDS = [[34, 38, 92, 4], [66, 44, 54, 2], [196, 34, 64, 3], [176, 48, 46, 2], [352, 36, 104, 4], [392, 43, 60, 2], [246, 57, 38, 1], [338, 53, 62, 2], [4, 54, 44, 2]];

function paintSky(l: Light): HTMLCanvasElement {
  const [cv, ctx] = canvas(W, HORIZON_Y + 1);
  ditherGradient(ctx, 0, 0, W, HORIZON_Y + 1, l.sky, 14);
  for (const [x0, y0, len, thick] of CLOUDS) for (let x = 0; x < len; x++) {
    const u = x / len, bump = Math.sin(Math.PI * u) ** 0.6;
    const top = Math.round(thick * bump * (0.65 + 0.5 * Math.sin(x * 0.21 + y0) * Math.sin(x * 0.07 + x0))), low = Math.round(thick * 0.4 * bump);
    for (let y = -top; y <= low; y++) {
      if ((u < 0.14 || u > 0.86) && bayer(x, y0 + y + 8) > Math.min(u, 1 - u) / 0.14) continue;
      rect(ctx, x0 + x, y0 + y, 1, 1, y === low ? l.under : l.cloud, y === low ? 0.85 : 0.62);
    }
  }
  return cv;
}

function paintSun(): HTMLCanvasElement {
  const p = new Px(HALO * 2, HALO * 2), { r } = SUN;
  for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) {
    const dx = x + 0.5 - HALO, dy = y + 0.5 - HALO, d = Math.hypot(dx, dy);
    if (d <= r) p.set(x, y, d > r - 1 ? 0xffe09a : mix(0xfffbe2, 0xffd884, (dy + r) / (2 * r) + (bayer(x, y) - 0.5) * 0.3));
    else if (d < HALO) { const t = 1 - (d - r) / (HALO - r); if (bayer(x, y) < t * 0.85) p.set(x, y, 0xffdc92, 0.2 + t * 0.4); }
  }
  return p.canvas();
}

/** The sea, the islets and the terrace's edge. */
function paintSea(l: Light): HTMLCanvasElement {
  const [cv, ctx] = canvas(W, SHELF.y + 4);
  ditherGradient(ctx, 0, HORIZON_Y, W, DECK_Y - HORIZON_Y, l.sea, 12);
  // The coast toward Seogwipo, low and hazy.
  silhouette(ctx, 360, W, HORIZON_Y, (x) => ((x - 360) / 120) * 8 + (Math.sin(x * 0.09) * 1.4 + Math.sin(x * 0.23) * 0.7) * Math.min(1, (x - 360) / 40), css(rgb(l.far)));
  // Beomseom: sheer columnar cliffs under a rounded cap, and its small companion.
  const isle = (cx: number, half: number, tall: number) => {
    const height = (x: number) => { const u = Math.abs(x - cx) / half; return u > 1 ? 0 : tall * (1 - u ** 5) * (0.86 + 0.14 * Math.cos(u * 2.4)) + Math.sin(x * 0.8) * 0.6; };
    silhouette(ctx, cx - half, cx + half + 1, HORIZON_Y + 1, height, css(rgb(l.isle)));
    for (let x = cx - half; x <= cx + half; x++) {
      const h = Math.round(height(x));
      if (h < 3) continue;
      rect(ctx, x, HORIZON_Y + 1 - h, 1, 1, l.isleLit, x > cx ? 0.95 : 0.5);
      if (x > cx + half * 0.2 && x % 3 === 0) rect(ctx, x, HORIZON_Y + 4 - h, 1, Math.max(1, h - 6), l.isleLit, 0.45);
      if (x % 4 === 1) rect(ctx, x, HORIZON_Y + 5 - h, 1, Math.max(1, h - 6), 0x1c1230, 0.3);
    }
    // Its reflection, broken by the swell.
    for (let y = 1; y < tall * 0.6; y++) { const w = Math.round(half * (1 - y / (tall * 0.8)) * (y % 2 ? 0.95 : 0.6)); rect(ctx, cx - w + (y % 3), HORIZON_Y + y, w * 2, 1, l.isle, 0.55 - y * 0.035); }
  };
  isle(118, 21, 19); isle(146, 5, 6);
  // A squid boat heading out.
  rect(ctx, 214, HORIZON_Y - 2, 11, 2, 0x35203e); rect(ctx, 215, HORIZON_Y, 9, 1, 0x35203e); rect(ctx, 221, HORIZON_Y - 5, 3, 3, 0x35203e); rect(ctx, 217, HORIZON_Y - 7, 1, 5, 0x35203e); rect(ctx, 222, HORIZON_Y - 4, 1, 1, 0xffe8a0);
  // Swell: short bright dashes, longer and further apart toward the pier.
  for (let y = HORIZON_Y + 3, k = 0; y < DECK_Y; y += 2 + (k >> 2), k++) for (let x = Math.floor(hash(k, 1) * 24); x < W; x += 16 + Math.floor(hash(x, k) * 34)) {
    const len = 3 + Math.floor(hash(k, x) * (3 + k));
    rect(ctx, x, y, len, 1, l.swell, 0.42 - k * 0.022); rect(ctx, x + 1, y + 1, len, 1, 0x2a1c48, 0.22);
  }
  // The terrace: a dark deck with the low sun along its rail.
  rect(ctx, 0, DECK_Y, W, SHELF.y + 4 - DECK_Y, 0x3c2636);
  for (let y = DECK_Y + 3; y < SHELF.y + 4; y += 4) rect(ctx, 0, y, W, 1, 0x26182a);
  rect(ctx, 0, DECK_Y, W, 1, l.swell); rect(ctx, 0, DECK_Y + 1, W, 1, 0x6e3e48);
  return cv;
}

// ---------- the room ----------

/** Long-grained cypress. `run` stretches the grain, `t` 0-1 is how far the light falls off down the plank. */
function wood(p: Px, x0: number, y0: number, w: number, h: number, top: number, bottom: number, seed: number): void {
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const wave = y + Math.sin((x + seed * 31) * 0.021) * 2.2 + Math.sin((x + seed * 7) * 0.057) * 0.8, line = Math.floor(wave), n = hash(line, seed);
    let c = mix(top, bottom, y / Math.max(1, h - 1) + (bayer(x0 + x, y0 + y) - 0.5) * 0.2);
    if (n > 0.72) c = mix(c, HINOKI.mid, 0.42); else if (n < 0.2) c = mix(c, HINOKI.lit, 0.4);
    if (n > 0.9 && hash(x >> 4, line) > 0.4) c = mix(c, HINOKI.low, 0.3);
    p.set(x0 + x, y0 + y, c);
  }
}

/** A breaking wave, repeated along the noren. */
const CREST = [
  '....#####.......',
  '..##....##......',
  '.#..###...#.....',
  '.#.#...#...#....',
  '#..#.#.#...#....',
  '#...##..#...##..',
  '#........##...##',
];
function paintNoren(p: Px): void {
  const { y, h, panel } = NOREN;
  for (let x = 0; x < W; x++) {
    const i = Math.floor(x / panel), s = x % panel;
    if (s === 0 || s === panel - 1) { p.rect(x, y, 1, 5, 0x1a2450); continue; }
    const drop = h + (s < 3 || s > panel - 4 ? -1 : Math.round(Math.sin((s / panel) * Math.PI * 2 + i * 1.4) * 0.8));
    const fold = Math.sin((s / panel) * Math.PI * 5 + i * 2);
    for (let j = 0; j < drop; j++) p.set(x, y + j, j === drop - 1 ? 0x161e44 : j < 2 ? 0x1c2650 : fold > 0.7 ? 0x354890 : fold < -0.75 ? 0x1f2b5a : 0x27356b);
  }
  // Crests ride the hem with a few flecks of spray over them.
  for (let i = 0; i < W / panel; i++) for (let k = 0; k < 4; k++) {
    const x0 = i * panel + 8 + k * 16, y0 = y + 7;
    CREST.forEach((row, j) => [...row].forEach((ch, c) => { if (ch === '#') p.set(x0 + c, y0 + j, 0xf4f0e6); }));
    p.set(x0 + 12, y0 + 1, 0xf4f0e6); p.set(x0 + 14, y0 + 3, 0xf4f0e6, 0.8); p.set(x0 + 10, y0 - 1, 0xf4f0e6, 0.8);
  }
  // The rod it hangs from.
  p.rect(0, y - 1, W, 2, HINOKI.deep); p.rect(0, y - 1, W, 1, 0xa8743e);
}

/** An ellipse of whole-px radii without the lone pixel an exact one leaves at each pole. */
const oval = (p: Px, cx: number, cy: number, rx: number, ry: number, c: number, a = 1) => p.ellipse(cx, cy, rx + 0.4, ry + 0.4, c, a);
/** A soft pool of shade under something standing on the stone. */
const shade = (p: Px, x: number, y: number, w: number, h: number) => { for (let k = 0; k < 3; k++) p.rect(x + k, y + h + k, w, 1, 0x08060c, 0.55 - k * 0.15); p.rect(x + w, y + 3, 2, h, 0x08060c, 0.4); };

function paintBoard(p: Px): void {
  const { x, y, w, h } = BOARD, edge = 5;
  shade(p, x, y, w, h);
  wood(p, x, y, w, h - edge, 0xdcb57c, 0xd0a468, 5);
  p.rect(x, y, w, 1, HINOKI.lit); p.rect(x, y, 1, h - edge, 0xeccb94); p.rect(x + w - 1, y, 1, h - edge, HINOKI.mid);
  // Knife marks from nights before.
  for (let k = 0; k < 16; k++) { const X = x + 12 + Math.floor(hash(k, 8) * (w - 30)), Y = y + 2 + Math.floor(hash(8, k) * (h - 18)); for (let j = 0; j < 6; j++) p.set(X + (j >> 1), Y + j, 0xb08048, 0.55); }
  wood(p, x, y + h - edge, w, edge, 0xb07c48, 0x8a5a32, 9);
  p.rect(x, y + h - edge, w, 1, HINOKI.pale);
  for (const [X, Y] of [[x, y], [x + w - 1, y], [x, y + h - 1], [x + w - 1, y + h - 1]]) p.set(X, Y, BASALT.low);
}

function paintTrays(p: Px): void {
  const X = TRAYS.x, Y = TRAYS.y;
  // The rice tub: a banded cypress hangiri seen from above, with a paddle in it.
  const cx = X + 25, cy = Y + 18, rx = 25, ry = 16;
  oval(p, cx + 2, cy + 10, rx, ry, 0x08060c, 0.5);
  for (let y = -ry; y <= ry + 9; y++) for (let x = -rx; x <= rx; x++) {
    const rim = (x / (rx + 0.4)) ** 2 + (y / (ry + 0.4)) ** 2, wall = y > 0 ? (x / (rx + 0.4)) ** 2 + ((y - 9) / (ry + 0.4)) ** 2 <= 1 || (y <= 9 && Math.abs(x) <= rx) : false;
    const inner = (x / (rx - 2.6)) ** 2 + (y / (ry - 2.6)) ** 2;
    if (inner <= 1) {
      const heap = (x / (rx - 4.6)) ** 2 + ((y - 1) / (ry - 3.6)) ** 2, n = hash(x + 60, y + 60);
      p.set(cx + x, cy + y, heap > 1 ? (y < 0 ? 0x7a5230 : 0xb0804c) : n > 0.8 ? 0xd4c6b4 : n > 0.45 || heap > 0.78 ? 0xf0e8d8 : 0xfffdf4);
    } else if (rim <= 1) p.set(cx + x, cy + y, y < 0 ? HINOKI.pale : HINOKI.lit);
    else if (wall) {
      const fall = y - ry * Math.sqrt(Math.max(0, 1 - (x / rx) ** 2));
      p.set(cx + x, cy + y, fall > 2 && fall < 5 ? mix(0xf4d078, 0xa06c30, (x + rx) / (2 * rx) + (bayer(x + 64, y + 64) - 0.5) * 0.3) : (x + 60) % 7 === 0 ? 0x8a5f38 : mix(0xd0a068, 0x8a5f38, (x + rx) / (2 * rx)));
    }
  }
  for (let k = 0; k < 20; k++) { p.rect(cx + 5 + k, cy - 2 - (k >> 1), 1, k < 9 ? 5 : 2, k < 9 ? 0xf2d6a0 : 0xd8b074); p.set(cx + 5 + k, cy + (k < 9 ? 3 : 0) - (k >> 1), 0x8a5f38); }
  // Nori, a stack of dark sheets on a slip of paper.
  const nx = X + 57, ny = Y;
  shade(p, nx, ny, 23, 24);
  p.rect(nx, ny, 23, 24, 0xf0e6d0); p.rect(nx, ny + 23, 23, 1, 0xb8a88e);
  for (let s = 0; s < 3; s++) for (let y = 0; y < 18; y++) for (let x = 0; x < 18; x++) {
    const a = nx + 3 - s + (s === 1 ? 1 : 0), b = ny + 4 - s;
    p.set(a + x, b + y, y === 17 ? 0x0e1612 : x === 0 || y === 0 ? 0x55705a : hash(x >> 1, y + s) > 0.78 ? 0x3c5444 : 0x24352c);
  }
  // Wasabi in a pale dish.
  const wx = X + 93, wy = Y + 11;
  oval(p, wx + 1, wy + 3, 11, 9, 0x08060c, 0.5); oval(p, wx, wy, 11, 9, 0xb8c8c0); oval(p, wx, wy - 1, 11, 9, 0xf0f4ea); oval(p, wx, wy, 8, 6, 0xc4d0c4);
  oval(p, wx, wy, 6, 4, 0x5f8a34); oval(p, wx - 1, wy - 1, 5, 3, 0x93bc4c); oval(p, wx - 2, wy - 2, 2, 1, 0xc4e07a);
  // Crushed ice in a steel tray.
  const ix = X + 56, iy = Y + 30, iw = 48, ih = 35;
  shade(p, ix, iy, iw, ih);
  p.rect(ix, iy, iw, ih, 0x8a96a6); p.rect(ix, iy, iw, 1, 0xe8f0f4); p.rect(ix, iy + ih - 4, iw, 1, 0xd8e2ea); p.rect(ix, iy + ih - 3, iw, 3, 0x5c6676);
  for (let y = 3; y < ih - 5; y++) for (let x = 3; x < iw - 3; x++) {
    p.set(ix + x, iy + y, y === 3 ? 0x5a7a96 : iceAt(x, y));
  }
  // Soy, yuzu and chili oil in little cruets.
  [[0x5a2c18, 0x9a5a34], [0xf4cf4a, 0xfff0a8], [0xe04a2a, 0xff9a70]].forEach(([c, lit], i) => {
    const x = X + 3 + i * 17, y = Y + 45;
    p.rect(x + 1, y + 20, 14, 1, 0x08060c, 0.6); p.rect(x + 13, y + 9, 2, 11, 0x08060c, 0.4);
    p.rect(x + 4, y, 5, 3, 0xd0a068); p.rect(x + 4, y, 5, 1, HINOKI.lit); p.rect(x + 3, y + 3, 7, 1, 0x17141c);
    p.rect(x + 4, y + 4, 5, 3, 0xd8e6ea); p.rect(x + 1, y + 7, 11, 13, 0x17141c); p.rect(x + 2, y + 6, 9, 13, 0xd8e6ea);
    p.rect(x + 2, y + 9, 9, 10, c); p.rect(x + 2, y + 9, 9, 1, lit); p.rect(x + 3, y + 7, 1, 10, 0xffffff, 0.75); p.rect(x + 9, y + 10, 2, 9, 0x000000, 0.2);
  });
}

/** The Full Bar: lit bottles on the upper shelf, glasses on the lower one. */
function paintBar(p: Px): void {
  const { x, y, w, h } = BAR_AT, split = y + 40;
  shade(p, x, y, w, h - 3);
  p.rect(x, y, w, h - 2, HINOKI.deep);
  const back = (y0: number, y1: number, top: number, bottom: number) => { for (let Y = y0; Y < y1; Y++) for (let X = x + 3; X < x + w - 3; X++) p.set(X, Y, mix(top, bottom, (Y - y0) / (y1 - y0) + (bayer(X, Y) - 0.5) * 0.3)); };
  back(y + 3, split, 0x7a3c24, 0xffb858); back(split + 4, y + h - 6, 0x4a2826, 0xb86a3c);
  wood(p, x, y, w, 3, HINOKI.lit, HINOKI.pale, 2); wood(p, x, split, w, 4, HINOKI.pale, HINOKI.mid, 3); wood(p, x, y + h - 6, w, 4, HINOKI.pale, HINOKI.mid, 4);
  for (const X of [x, x + w - 3]) { p.rect(X, y + 3, 3, h - 5, HINOKI.mid); p.rect(X, y + 3, 1, h - 5, HINOKI.pale); }
  p.rect(x + 3, split - 1, w - 6, 1, 0xffe6a8);
  // Soju, whisky, yuzu, omija, hallabong, gin, sake: glass colour, label, width, height, neck.
  const bottles: [number, number, number, number, number][] = [
    [0x3f9a62, 0xf4ecd8, 10, 19, 8], [0xb0622a, 0xf0d8a0, 12, 17, 6], [0xf0c848, 0xfff8e0, 9, 21, 7], [0xd23c5c, 0xffe0d8, 11, 16, 8], [0xf08a34, 0xfff0d0, 11, 20, 6], [0x5aa8c8, 0xf0f8fa, 10, 18, 9], [0xe8e2d0, 0x27356b, 10, 22, 5],
  ];
  let X = x + 6;
  for (const [c, label, bw, bh, neck] of bottles) {
    const base = split - 1, top = base - bh, nx = X + (bw >> 1) - 2;
    p.rect(X - 1, top, bw + 2, bh, 0x2a1416, 0.75); p.rect(nx - 1, top - neck, 6, neck, 0x2a1416, 0.75);
    p.rect(nx, top - neck + 1, 4, neck, c); p.rect(nx, top - neck - 1, 4, 3, 0x3a2a30); p.rect(nx, top - neck - 1, 4, 1, 0xd8b060);
    p.rect(X + 1, top - 1, bw - 2, 1, c); p.rect(X, top, bw, bh, c);
    p.rect(X + bw - 2, top + 1, 2, bh - 1, mix(c, 0x200810, 0.4)); p.rect(X + 1, top + 1, 1, bh - 3, mix(c, 0xffffff, 0.75)); p.rect(nx + 1, top - neck + 2, 1, neck - 2, mix(c, 0xffffff, 0.6));
    p.rect(X, top + 7, bw - 1, 7, label); p.rect(X + 2, top + 9, bw - 5, 1, mix(label, 0x3a2030, 0.6)); p.rect(X + 3, top + 11, bw - 7, 1, mix(label, 0x3a2030, 0.4));
    X += bw + 3;
  }
  // Highballs, coupes and rocks glasses, upside down on the lower shelf.
  const floor = y + h - 7;
  const glass = (gx: number, gw: number, gh: number) => { p.rect(gx, floor - gh, gw, gh + 1, 0xe8f4fa, 0.32); p.rect(gx, floor - gh, 1, gh + 1, 0xffffff, 0.85); p.rect(gx + gw - 1, floor - gh, 1, gh + 1, 0xffffff, 0.5); p.rect(gx, floor - gh, gw, 1, 0xffffff, 0.8); p.rect(gx + 2, floor - gh + 2, 1, gh - 5, 0xffffff, 0.6); };
  for (const k of [0, 1, 2]) glass(x + 7 + k * 10, 8, 16);
  for (const k of [0, 1]) {
    const gx = x + 41 + k * 14;
    for (let j = 0; j < 6; j++) p.rect(gx + (j >> 1), floor - j, 12 - (j >> 1) * 2, 1, j === 0 ? 0xffffff : 0xe8f4fa, j === 0 ? 0.9 : 0.4);
    p.rect(gx + 5, floor - 13, 2, 8, 0xffffff, 0.75); p.rect(gx + 2, floor - 14, 8, 1, 0xffffff, 0.9);
  }
  for (const k of [0, 1, 2]) glass(x + 70 + k * 10, 9, 9);
}

/** Without the bar: spare plates in two stacks, and a pot of barley tea with its cups. */
function paintSpares(p: Px): void {
  const { x, y, w, h } = BAR_AT;
  shade(p, x, y + 4, w, h - 7);
  wood(p, x, y + 4, w, h - 10, HINOKI.pale, HINOKI.mid, 6); p.rect(x, y + 4, w, 1, HINOKI.lit); p.rect(x, y + h - 6, w, 4, HINOKI.low); p.rect(x, y + h - 6, w, 1, HINOKI.pale);
  for (let k = 0; k < 5; k++) paintStoneware(p, x + 33, y + 30 - k * 4, 56, 21);
  for (let k = 0; k < 3; k++) paintStoneware(p, x + 25, y + 58 - k * 4, 38, 15);
  // A cast-iron teapot with a cane handle.
  const tx = x + 80, ty = y + 27;
  oval(p, tx + 2, ty + 9, 17, 6, 0x3a2016, 0.4);
  for (let a = 0; a <= 40; a++) { const t = (a / 40) * Math.PI, X = tx - Math.cos(t) * 11, Y = ty - 6 - Math.sin(t) * 13; p.rect(Math.round(X), Math.round(Y), 2, 2, a % 8 < 2 ? 0x4a2c1c : 0x7a4c2a); }
  for (let k = 0; k < 7; k++) p.rect(tx - 20 + k, ty - 4 + (k >> 1), 2, 4, 0x35424c);
  oval(p, tx, ty + 2, 15, 10, 0x1c2630); oval(p, tx - 1, ty + 1, 14, 9, 0x35424c); oval(p, tx - 4, ty - 2, 7, 4, 0x4c5e6a); p.rect(tx - 9, ty - 4, 4, 1, 0x9ab0ba);
  for (let k = 0; k < 24; k += 3) p.set(tx - 11 + k, ty + 3 + (k % 2), 0x1c2630);
  oval(p, tx, ty - 7, 8, 2, 0x4c5e6a); p.rect(tx - 1, ty - 11, 3, 3, 0x1c2630);
  for (const [cx, cy] of [[x + 62, y + 53], [x + 86, y + 54]]) {
    oval(p, cx + 1, cy + 6, 9, 3, 0x3a2016, 0.4); p.rect(cx - 8, cy, 17, 5, 0xa8c0b0); oval(p, cx, cy + 5, 7, 3, 0xa8c0b0); p.rect(cx + 3, cy + 1, 5, 5, 0x7c988a);
    oval(p, cx, cy, 8, 3, 0xe4ece0); oval(p, cx, cy, 6, 2, 0xb8742c); p.rect(cx - 3, cy - 1, 3, 1, 0xf0c070);
  }
}

function paintFront(fullBar: boolean): HTMLCanvasElement {
  const p = new Px(W, H);
  // Header beam and the two posts, their inner faces catching the sun.
  wood(p, 0, 0, W, OPENING.y, 0x9c6c40, 0xb98650, 1);
  p.rect(0, OPENING.y - 3, W, 1, HINOKI.pale, 0.7);
  for (const [x, lit] of [[0, 7], [W - 8, 0]]) {
    for (let y = OPENING.y; y < SHELF.y; y++) for (let k = 0; k < 8; k++) p.set(x + k, y, k === lit ? 0xffcf90 : mix(HINOKI.low, HINOKI.mid, (lit ? k : 7 - k) / 9 + (hash(k, y >> 4) - 0.5) * 0.3));
    p.rect(x, SHELF.y - 3, 8, 3, BASALT.mid);
  }
  paintNoren(p);
  // The hand-over shelf, with the sun's sheen on the polish.
  const face = SHELF.y + SHELF.h - SHELF.edge;
  wood(p, 0, SHELF.y, W, SHELF.h - SHELF.edge, 0xeccb96, 0xe0bc86, 7);
  for (let y = SHELF.y; y < face; y++) for (let x = SUN.x - 90; x < SUN.x + 90; x++) {
    const d = Math.abs(x - SUN.x) / (34 + (y - SHELF.y) * 2);
    if (d < 1 && bayer(x, y) < (1 - d) * 0.7) p.set(x, y, 0xffe6b4, 0.55);
  }
  p.rect(0, SHELF.y, W, 1, 0xffe2a8); p.rect(0, SHELF.y + 1, W, 1, 0xf8d49a);
  for (const x of SEAT_X) for (const k of [-1, 1]) p.rect(x + k * 78, SHELF.y + 2, 1, SHELF.h - SHELF.edge - 2, HINOKI.mid, 0.6);
  wood(p, 0, face, W, SHELF.edge, HINOKI.mid, 0x94643a, 8);
  p.rect(0, face, W, 1, HINOKI.lit); p.rect(0, SHELF.y + SHELF.h - 1, W, 1, HINOKI.deep);
  // The worktop: honed basalt, darker under the shelf.
  const top = SHELF.y + SHELF.h;
  for (let y = top; y < HUD_Y; y++) for (let x = 0; x < W; x++) {
    const n = hash(x, y), under = clamp01(1 - (y - top) / 9);
    let c = mix(BASALT.mid, 0x3a3444, (y - top) / (HUD_Y - top) + (bayer(x, y) - 0.5) * 0.35);
    if (n > 0.975) c = BASALT.lit; else if (n < 0.035) c = BASALT.low;
    p.set(x, y, mix(c, 0x0e0a12, under * 0.7 + (under > 0 ? (bayer(x, y) - 0.5) * 0.25 : 0)));
  }
  // The near side, under the HUD.
  p.rect(0, HUD_Y - 2, W, 1, 0x6a6278);
  wood(p, 0, HUD_Y, W, H - HUD_Y, HINOKI.mid, HINOKI.low, 11);
  p.rect(0, HUD_Y - 1, W, 1, BASALT.low); p.rect(0, HUD_Y, W, 1, HINOKI.pale);
  paintBoard(p);
  paintTrays(p);
  if (fullBar) paintBar(p); else paintSpares(p);
  return p.canvas();
}

const LANTERN = { w: 17, h: 24 };
function paintLantern(): HTMLCanvasElement {
  const p = new Px(LANTERN.w, LANTERN.h), cx = 8;
  for (let y = 0; y < 17; y++) {
    const half = Math.round(7.4 * Math.sqrt(1 - ((y - 8) / 9.6) ** 2));
    for (let x = -half; x <= half; x++) {
      const d = Math.hypot(x / 7, (y - 9) / 9) + (bayer(x + 8, y) - 0.5) * 0.25;
      p.set(cx + x, 3 + y, y % 4 === 3 ? 0xe8944c : Math.abs(x) === half ? 0xe8844a : d < 0.45 ? 0xfffbe0 : d < 0.8 ? 0xffe8a8 : 0xffc878);
    }
  }
  p.rect(cx - 4, 1, 9, 2, 0x2a1c22); p.rect(cx - 4, 20, 9, 2, 0x2a1c22); p.rect(cx - 4, 1, 9, 1, 0x6a4a3a);
  p.rect(cx, 22, 1, 2, 0xe05a4a);
  return p.canvas();
}
const GLOW_R = 24;
function paintGlow(): HTMLCanvasElement {
  const p = new Px(GLOW_R * 2, GLOW_R * 2);
  for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) { const t = 1 - Math.hypot(x + 0.5 - GLOW_R, y + 0.5 - GLOW_R) / GLOW_R; if (t > 0 && bayer(x, y) < t * 1.1) p.set(x, y, 0xffd28a, 0.12 + t * 0.3); }
  return p.canvas();
}

/** The 2D Lite set. Built inside the scene's captureArt() so the 3D set can take over all of it. */
export class SushiCounterArt {
  private readonly skyDusk: Phaser.GameObjects.Image;
  private readonly seaDusk: Phaser.GameObjects.Image;
  private readonly sun: Phaser.GameObjects.Image;
  private readonly water: Phaser.GameObjects.Graphics;
  private readonly cords: Phaser.GameObjects.Graphics;
  private readonly lanterns: { glow: Phaser.GameObjects.Image; body: Phaser.GameObjects.Image }[];
  private t = 0;

  constructor(scene: Phaser.Scene, opts: { fullBar: boolean; truck: TruckLook | null; trophies: (LegendMount | null)[] }) {
    const add = (key: string, paint: () => HTMLCanvasElement, x: number, y: number, depth: number) => {
      if (!scene.textures.exists(key)) scene.textures.addCanvas(key, paint());
      return scene.add.image(x, y, key).setOrigin(0).setDepth(depth);
    };
    add(KEY.sky, () => paintSky(LIGHT.gold), 0, 0, -20);
    this.skyDusk = add(KEY.skyDusk, () => paintSky(LIGHT.dusk), 0, 0, -19).setAlpha(0);
    this.sun = add(KEY.sun, paintSun, SUN.x - HALO, SUN.y - HALO, -18);
    add(KEY.sea, () => paintSea(LIGHT.gold), 0, 0, -17);
    this.seaDusk = add(KEY.seaDusk, () => paintSea(LIGHT.dusk), 0, 0, -16).setAlpha(0);
    this.water = scene.add.graphics().setDepth(-15);
    // Lanterns hang on the guests' side of the noren.
    this.cords = scene.add.graphics().setDepth(-14);
    this.lanterns = LANTERNS.map(({ x, y }) => ({
      glow: add(KEY.glow, paintGlow, x - GLOW_R, y + 11 - GLOW_R, -14), body: add(KEY.lantern, paintLantern, x - 8, y, -13),
    }));
    sideWindow(scene, opts.truck);
    trophyWall(scene, opts.trophies);
    add(opts.fullBar ? KEY.bar : KEY.front, () => paintFront(opts.fullBar), 0, 0, 4);
    this.update(0, { dusk: 0 });
  }

  /** Sea, sun and lanterns move with dt. */
  update(dt: number, live: SushiLive): void {
    this.t += dt;
    const dusk = clamp01(live.dusk);
    this.skyDusk.setAlpha(dusk); this.seaDusk.setAlpha(dusk);
    this.sun.setY(SUN.y - HALO + Math.round(dusk * SUN_DROP));
    this.drawSunPath(dusk);
    this.cords.clear();
    this.lanterns.forEach(({ glow, body }, i) => {
      const { x, y } = LANTERNS[i], sway = Math.round(Math.sin(this.t * 0.9 + i * 2.1) * 1.4);
      body.setX(x - 8 + sway);
      glow.setX(x - GLOW_R + sway).setAlpha((0.55 + dusk * 0.4) * (0.94 + 0.06 * Math.sin(this.t * 5.3 + i * 3)));
      const top = NOREN.y + NOREN.h - 4, mid = Math.round((top + y) / 2);
      this.cords.fillStyle(0x2a1c22).fillRect(x, top, 1, mid - top).fillRect(x + Math.sign(sway) * (Math.abs(sway) > 1 ? 1 : 0), mid, 1, y - mid + 1);
    });
  }

  /** Broken bars of light from the sun to the pier, widest near the horizon and again up close. */
  private drawSunPath(dusk: number): void {
    const g = this.water.clear(), t = this.t, bright = mix(0xfff4c8, 0xffd09a, dusk), warm = mix(0xffcc80, 0xff9a70, dusk);
    for (let y = HORIZON_Y + 1, k = 0; y < DECK_Y; y += k < 5 ? 1 : 2, k++) {
      const near = (y - HORIZON_Y) / (DECK_Y - HORIZON_Y), half = 15 - 6 * Math.sin(Math.PI * near) + 5 * near;
      const sway = Math.sin(t * 1.3 + k * 0.9) * (1 + near * 3), w = half * (0.75 + 0.25 * Math.sin(t * 2.1 + k * 1.7));
      g.fillStyle(warm, 0.75 - near * 0.3).fillRect(Math.round(SUN.x + sway - w), y, Math.round(w * 2), 1);
      const core = w * (0.55 + 0.25 * Math.sin(t * 2.7 + k * 2.3));
      g.fillStyle(bright, 0.95 - near * 0.35).fillRect(Math.round(SUN.x + sway * 1.4 - core), y, Math.round(core * 2), 1);
      // Sparks thrown wide of the path.
      const spark = Math.sin(t * 1.9 + k * 4.1);
      if (spark > 0.2) g.fillStyle(bright, (spark - 0.2) * 0.8).fillRect(Math.round(SUN.x + (k % 2 ? 1 : -1) * (half + 5 + (k * 7) % 13)), y, 2 + (k % 3), 1);
    }
  }
}
