// Pixel art for the Special Orders corkboard (v0.6): golden-hour pier backdrop, a cork board in a
// salt-bleached driftwood frame with three pinned notes, and the red ink "FILLED!" stamp.
// Everything is painted pixel by pixel on the 480x270 grid. The notes and the stamp are rotated while
// painting (inverse mapping), so a tilted note still has clean pixels. Their words are DOM text laid
// over them at the same tilt (src/ui/dom/ordersOverlay.ts), placed from NOTES.
import Phaser from 'phaser';
import { bayer, css, ditherGradient, lerpRGB, rgb, silhouette, type RGB } from '../art';

const W = 480, H = 270;
const HORIZON = 150;
const DECK_Y = 246;

/** Frame outer box, world px. */
export const BOARD = { x: 26, y: 38, w: 428, h: 198 };
const FRAME = 9;

export interface NoteBox { cx: number; cy: number; w: number; h: number; deg: number; }
/** Where each note hangs: center, size (world px) and tilt. */
export const NOTES: NoteBox[] = [
  { cx: 104, cy: 138, w: 126, h: 172, deg: -1.7 },
  { cx: 240, cy: 137, w: 126, h: 172, deg: 1.1 },
  { cx: 376, cy: 138, w: 126, h: 172, deg: -0.9 },
];
/** Center of the fish drawing and of the stamp, measured down from a note's top edge. */
export const FISH_V = 70;
export const STAMP_V = 141;

/** A point in a note's own space (from its top-left corner) in world px. */
export function notePoint(n: NoteBox, u: number, v: number): { x: number; y: number } {
  const a = (n.deg * Math.PI) / 180, du = u - n.w / 2, dv = v - n.h / 2;
  return { x: n.cx + du * Math.cos(a) - dv * Math.sin(a), y: n.cy + du * Math.sin(a) + dv * Math.cos(a) };
}

function hash(a: number, b: number, c = 0): number {
  const s = Math.sin(a * 12.9898 + b * 78.233 + c * 37.719) * 43758.5453;
  return s - Math.floor(s);
}
/** Smooth value noise, 0..1. */
function noise(x: number, y: number, seed: number): number {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
  const s = (t: number) => t * t * (3 - 2 * t);
  const a = hash(xi, yi, seed), b = hash(xi + 1, yi, seed), c = hash(xi, yi + 1, seed), d = hash(xi + 1, yi + 1, seed);
  return a + (b - a) * s(fx) + (c - a) * s(fy) + (a - b - c + d) * s(fx) * s(fy);
}

/** A little RGBA pixel buffer. */
class Pix {
  img: ImageData;
  /** Nothing solid behind the paper: tape shows through to whatever is there. */
  loose = false;
  constructor(private ctx: CanvasRenderingContext2D, readonly w: number, readonly h: number) { this.img = ctx.createImageData(w, h); }
  set(x: number, y: number, c: RGB, a = 255): void {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const i = (y * this.w + x) * 4, d = this.img.data;
    d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = a;
  }
  /** Darken what's there (or lay a see-through shadow over nothing). */
  shade(x: number, y: number, k: number): void {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const i = (y * this.w + x) * 4, d = this.img.data;
    if (!d[i + 3]) return;
    d[i] *= k; d[i + 1] *= k; d[i + 2] = Math.min(255, d[i + 2] * (k + 0.06));
  }
  rect(x: number, y: number, w: number, h: number, c: RGB): void { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, c); }
  put(): void { this.ctx.putImageData(this.img, 0, 0); }
}

const step = (pal: RGB[], v: number, x: number, y: number): RGB => {
  const f = Math.max(0, Math.min(0.999, v)) * (pal.length - 1);
  const lo = Math.floor(f);
  return pal[f - lo > bayer(x, y) ? lo + 1 : lo];
};
const ramp = (...hex: number[]) => hex.map(rgb);

// ------------------------------------------------------------------ backdrop

export function ensureSky(scene: Phaser.Scene): string {
  const key = 'orders-sky';
  if (scene.textures.exists(key)) return key;
  const tex = scene.textures.createCanvas(key, W, H)!;
  const ctx = tex.getContext();
  ditherGradient(ctx, 0, 0, W, HORIZON, [0x4a3a72, 0x8c5484, 0xd8787c, 0xf6a868, 0xffd88a], 11);
  // Low sun beside the board, half behind its left post.
  for (let y = 88; y < HORIZON; y++) for (let x = 0; x < 60; x++) {
    const d = Math.hypot(x - 17, y - 132);
    if (d <= 11) ctx.fillStyle = '#fff6d6';
    else if (d <= 15) ctx.fillStyle = '#ffe79c';
    else if (d <= 24 && bayer(x, y) > (d - 15) / 9) ctx.fillStyle = '#ffd07c';
    else continue;
    ctx.fillRect(x, y, 1, 1);
  }
  ctx.fillStyle = '#ffcf9a';
  for (const [x, y, w] of [[0, 30, 40], [150, 22, 70], [300, 30, 90], [436, 60, 44], [452, 88, 28]]) {
    ctx.fillRect(x, y, w, 2); ctx.fillRect(x + 6, y - 2, w * 0.55, 2); ctx.fillStyle = '#f0a086'; ctx.fillRect(x + 4, y + 2, w - 8, 1); ctx.fillStyle = '#ffcf9a';
  }
  silhouette(ctx, 440, W, HORIZON, (x) => (x > 456 ? 15 : Math.max(0, 15 - (456 - x))), css(rgb(0x5a3866)));
  ditherGradient(ctx, 0, HORIZON, W, DECK_Y - HORIZON, [0xf2a878, 0xb8688a, 0x54488a, 0x2c3468], 9);
  ctx.fillStyle = '#ffe6ac'; ctx.fillRect(0, HORIZON, W, 1);
  ctx.fillStyle = '#ffdc94';
  for (let y = HORIZON + 3; y < DECK_Y; y += 3) for (let x = Math.floor(hash(y, 2) * 5); x < 34 - (y - HORIZON) * 0.1; x += 7) ctx.fillRect(x, y, 2 + Math.floor(hash(x, y) * 3), 1);
  // Pier deck, with the board's long shadow falling toward us.
  for (let y = DECK_Y; y < H; y++) {
    const row = Math.floor((y - DECK_Y) / 8), gap = (y - DECK_Y) % 8 === 7;
    for (let x = 0; x < W; x++) {
      const joint = (x + row * 37) % 74 === 0;
      const g = noise(x / 14, y * 1.7, row);
      let c = y === DECK_Y ? rgb(0xf0c088) : gap || joint ? rgb(0x3c2620) : lerpRGB(rgb(0x8c5e40), rgb(0xb88458), g > bayer(x, y) ? 1 : 0.35);
      const lean = (y - DECK_Y) * 0.8 + bayer(x, y) * 5; // the low sun is on the left, so the shade slides right
      if (x > 34 + lean && x < 456 + lean && !gap) c = lerpRGB(c, rgb(0x2a1a34), y < DECK_Y + 5 ? 0.5 : 0.34);
      ctx.fillStyle = css(c); ctx.fillRect(x, y, 1, 1);
    }
  }
  tex.refresh();
  return key;
}

// ------------------------------------------------------------------ board

export function ensureBoard(scene: Phaser.Scene): string {
  const key = 'orders-board';
  if (scene.textures.exists(key)) return key;
  const tex = scene.textures.createCanvas(key, W, H)!;
  const ctx = tex.getContext();
  const p = new Pix(ctx, W, H);
  posts(p);
  cork(p);
  frame(p);
  net(p);
  NOTES.forEach((n, i) => { noteShadow(p, n, i); notePaper(p, n, i); });
  p.put();
  tex.refresh();
  return key;
}

/** The notes alone, over see-through shadows, for when the board behind them is the 3D one. */
export function ensureNotes(scene: Phaser.Scene): string {
  const key = 'orders-notes';
  if (scene.textures.exists(key)) return key;
  const tex = scene.textures.createCanvas(key, W, H)!, ctx = tex.getContext(), p = new Pix(ctx, W, H), dark = rgb(0x1c0e14);
  p.loose = true;
  NOTES.forEach((n, i) => {
    eachPixel(n, 10, (x, y, u, v) => {
      const lift = 1.5 + (v / n.h) * 4;
      if (onPaper(n, i, u - lift, v - lift)) p.set(x, y, dark, 120); else if (onPaper(n, i, u - lift - 2, v - lift - 2)) p.set(x, y, dark, 58);
    });
    notePaper(p, n, i);
  });
  p.put();
  tex.refresh();
  return key;
}
/** The cork by itself, inside the frame, as a texture for the 3D board. */
export function corkCanvas(): HTMLCanvasElement {
  const all = document.createElement('canvas'), out = document.createElement('canvas');
  all.width = W; all.height = H; out.width = BOARD.w - 8; out.height = BOARD.h - 8;
  const p = new Pix(all.getContext('2d')!, W, H);
  cork(p); p.put();
  out.getContext('2d')!.drawImage(all, -BOARD.x - 4, -BOARD.y - 4);
  return out;
}

const WOOD = ramp(0x4c4038, 0x7c6c5c, 0xa08e78, 0xc4b296, 0xe2d4b6);

/** One driftwood beam: long grain, splits and a sunlit upper edge. */
function beam(p: Pix, x0: number, y0: number, w: number, h: number, vertical: boolean, seed: number): void {
  const len = vertical ? h : w, th = vertical ? w : h;
  for (let l = 0; l < len; l++) {
    const wobA = noise(l / 23, 0, seed) > 0.62 ? 1 : 0, wobB = noise(l / 19, 5, seed) > 0.62 ? 1 : 0;
    for (let t = wobA; t < th - wobB; t++) {
      const x = vertical ? x0 + t : x0 + l, y = vertical ? y0 + l : y0 + t;
      const edge = t === wobA ? 0.95 : t === th - wobB - 1 ? 0.12 : 0;
      const grain = noise(l / 26, t * 0.9 + noise(l / 40, t, seed) * 2, seed + 3);
      const split = noise(l / 17, t * 1.6, seed + 9) > 0.83;
      const v = edge || (split ? 0.08 : 0.38 + grain * 0.5);
      p.set(x, y, step(WOOD, v, x, y));
    }
  }
}

function posts(p: Pix): void {
  for (const [x, s] of [[70, 1], [400, 2]]) {
    beam(p, x, BOARD.y + BOARD.h - 4, 11, DECK_Y + 7 - (BOARD.y + BOARD.h - 4), true, 40 + s);
    // The board throws its shade on the top of the post.
    for (let y = BOARD.y + BOARD.h; y < BOARD.y + BOARD.h + 4; y++) for (let i = 0; i < 11; i++) p.shade(x + i, y, 0.6);
  }
}

const CORK = ramp(0x6a4224, 0x8e5c32, 0xb07a44, 0xc89458, 0xdcae74);

function cork(p: Pix): void {
  const x1 = BOARD.x + BOARD.w, y1 = BOARD.y + BOARD.h;
  for (let y = BOARD.y + 4; y < y1 - 4; y++) for (let x = BOARD.x + 4; x < x1 - 4; x++) {
    const sun = 0.16 * (1 - (x - BOARD.x) / BOARD.w) + 0.06 * (1 - (y - BOARD.y) / BOARD.h);
    let v = 0.34 + sun + (noise(x / 38, y / 30, 1) - 0.5) * 0.22 + (noise(x / 2.3, y / 1.9, 2) - 0.5) * 0.5;
    const speck = hash(x, y, 4);
    if (speck > 0.965) v = 0.02; else if (speck < 0.02) v = 0.98;
    // Old tide-mark from a storm along the lower edge.
    const tide = y1 - 26 + noise(x / 20, 0, 7) * 9;
    if (Math.abs(y - tide) < 0.8) v -= 0.22; else if (y > tide) v -= 0.07;
    p.set(x, y, step(CORK, v, x, y));
  }
  // Pinholes and a couple of scraps left by older notes.
  for (let i = 0; i < 46; i++) {
    const x = BOARD.x + 14 + Math.floor(hash(i, 1) * (BOARD.w - 28)), y = BOARD.y + 14 + Math.floor(hash(i, 2) * (BOARD.h - 28));
    p.set(x, y, rgb(0x3a2214)); p.set(x + 1, y + 1, rgb(0xe8c088));
  }
}

function frame(p: Pix): void {
  const { x, y, w, h } = BOARD;
  // Shadow the frame drops onto the cork (light from the upper left).
  for (let i = 0; i < 4; i++) for (let k = 0; k < w; k++) if (i < 2 || bayer(k, i) > 0.5) p.shade(x + k, y + FRAME + i, 0.62);
  for (let i = 0; i < 3; i++) for (let k = 0; k < h; k++) if (i < 1 || bayer(i, k) > 0.5) p.shade(x + FRAME + i, y + k, 0.66);
  beam(p, x, y + 5, FRAME, h - 10, true, 11);
  beam(p, x + w - FRAME, y + 5, FRAME, h - 10, true, 12);
  beam(p, x - 6, y, w + 11, FRAME, false, 13);
  beam(p, x - 3, y + h - FRAME, w + 7, FRAME, false, 14);
  // Sun on the outer left edge.
  for (let k = 8; k < h - 8; k++) if (p.img.data[((y + k) * W + x) * 4 + 3]) p.set(x, y + k, rgb(0xffe4a8));
  // Rope lashings hold the corners together.
  for (const [cx, cy] of [[x + 4, y + 4], [x + w - 5, y + 4], [x + 4, y + h - 5], [x + w - 5, y + h - 5]]) lashing(p, cx, cy);
}

const ROPE = ramp(0x6e4c2a, 0xb08a54, 0xe6cc94);
function lashing(p: Pix, cx: number, cy: number): void {
  for (let j = -7; j <= 7; j++) for (let i = -7; i <= 7; i++) {
    const a = i + j, b = i - j;
    const one = Math.abs(a) <= 4 && Math.abs(b) <= 12, two = Math.abs(b) <= 4 && Math.abs(a) <= 12;
    if (!one && !two) continue;
    const top = one, across = top ? a : b, along = top ? b : a;
    const k = ((across + 4) % 4 + 4) % 4;
    const c = Math.abs(along) === 12 || k === 0 ? ROPE[0] : (along & 2) === 0 ? ROPE[2] : ROPE[1];
    if (Math.max(Math.abs(i), Math.abs(j)) === 7 && Math.abs(across) > 3) continue;
    p.set(cx + i, cy + j, c);
  }
}

/** A scrap of net with two glass floats, slung over the right end of the top beam. */
function net(p: Pix): void {
  const dark = rgb(0x2b4658), lit = rgb(0x5f97a0);
  const x0 = 455, x1 = 479;
  for (let y = 46; y < 118; y++) for (let x = x0; x <= x1; x++) {
    const sag = 46 + Math.sin(((x - x0) / 27) * Math.PI) * -3;
    const end = 96 + noise(x / 5, 1, 21) * 20;
    if (y < sag || y > end) continue;
    const u = x + Math.sin(y / 11) * 1.5, k = 8;
    const a = ((Math.round(u + y) % k) + k) % k, b = ((Math.round(u - y) % k) + k) % k;
    if (a === 0 || b === 0) p.set(x, y, a === 0 && b === 0 ? lit : dark);
  }
  for (const [cx, cy, r, base] of [[463, 108, 8, 0x3f9c8c], [472, 124, 6, 0x5a8ac0]]) {
    const pal = [lerpRGB(rgb(base), rgb(0x10203a), 0.6), rgb(base), lerpRGB(rgb(base), rgb(0xffffff), 0.45)];
    for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
      const d = Math.hypot(i, j);
      if (d > r + 0.3) continue;
      p.set(cx + i, cy + j, d > r - 0.8 ? rgb(0x1c3444) : step(pal, 0.75 - (i + j) / (r * 2.6), cx + i, cy + j));
    }
    p.set(cx - 3, cy - 3, rgb(0xffffff)); p.set(cx - 2, cy - 3, rgb(0xffffff)); p.set(cx - 3, cy - 2, rgb(0xffffff));
    for (let i = -r; i <= r; i++) p.set(cx + i, cy + Math.round(Math.sqrt(Math.max(0, r * r - i * i)) * 0.25), ROPE[1]);
    p.rect(cx - 1, cy - r - 3, 3, 3, ROPE[1]);
  }
}

// ------------------------------------------------------------------ notes

const CURL = 13;
/** Is (u, v) on the paper? Each note is torn, clipped or curled its own way. */
function onPaper(n: NoteBox, i: number, u: number, v: number): boolean {
  if (u < 0 || v < 0 || u >= n.w || v >= n.h) return false;
  const side = noise(v / 9, i, 31) > 0.78 ? 1 : 0;
  if (u < side || u >= n.w - side) return false;
  if (i === 0) { // notebook page: ripped out along the top, corner curling up
    if (v < 1 + noise(u / 2.2, 0, 32) * 3.5) return false;
    if (u + v > n.w + n.h - CURL) return false;
  } else if (i === 1) { // grocery-bag kraft: torn off by hand at the bottom
    if (v > n.h - 2 - noise(u / 7, 0, 33) * 5 - noise(u / 1.7, 0, 34) * 2) return false;
  } else { // ferry form: perforated top, dog-eared corner
    if (v < 2 && u % 5 < 2) return false;
    if (u + (n.h - v) < 9) return false;
  }
  return true;
}

// Close steps, so the dither reads as paper grain and never fights the handwriting.
const PAPER: RGB[][] = [ramp(0xcdb98c, 0xdccb9f, 0xe8dab2, 0xf0e4c0, 0xf7ecca), ramp(0xa9804e, 0xbf965f, 0xcda56e, 0xd8b27c, 0xe0bd88), ramp(0xa8bcae, 0xc0d0bf, 0xd2dfcc, 0xdee8d5, 0xe8efdc)];
const RULE: RGB[] = ramp(0x9fc4d4, 0xc49a62, 0xb4cbbd);

function eachPixel(n: NoteBox, pad: number, fn: (x: number, y: number, u: number, v: number) => void): void {
  const a = (n.deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
  for (let y = Math.floor(n.cy - n.h / 2 - pad); y <= n.cy + n.h / 2 + pad; y++) for (let x = Math.floor(n.cx - n.w / 2 - pad); x <= n.cx + n.w / 2 + pad; x++) {
    const dx = x + 0.5 - n.cx, dy = y + 0.5 - n.cy;
    fn(x, y, dx * c + dy * s + n.w / 2, -dx * s + dy * c + n.h / 2);
  }
}

function noteShadow(p: Pix, n: NoteBox, i: number): void {
  eachPixel(n, 8, (x, y, u, v) => {
    // The paper lifts away from the cork toward the bottom, so its shadow grows there.
    const lift = 1 + (v / n.h) * 3;
    if (onPaper(n, i, u - lift, v - lift)) p.shade(x, y, 0.52);
    else if (onPaper(n, i, u - lift - 1.5, v - lift - 1.5) && bayer(x, y) > 0.5) p.shade(x, y, 0.62);
  });
}

function notePaper(p: Pix, n: NoteBox, i: number): void {
  const pal = PAPER[i];
  eachPixel(n, 4, (x, y, u, v) => {
    if (!onPaper(n, i, u, v)) return;
    const edge = !onPaper(n, i, u - 1, v) || !onPaper(n, i, u, v - 1) || !onPaper(n, i, u + 1, v) || !onPaper(n, i, u, v + 1);
    let val = 0.86 - (v / n.h) * 0.12 + (noise(u / 22, v / 18, 50 + i) - 0.5) * 0.3;
    // Crease across the middle where it was folded in a pocket.
    if (i !== 1 && Math.abs(v - n.h * 0.53) < 0.6) val -= 0.35;
    if (i === 1) { val += (noise(u / 9, v / 1.3, 60) - 0.5) * 0.28; if (hash(Math.floor(u), Math.floor(v), 61) > 0.985) val = 0.1; }
    let c = step(pal, val, x, y);
    if (i === 0) {
      if (v > 47 && Math.round(v - 47) % 15 === 0) c = lerpRGB(c, RULE[0], 0.38);
      if (Math.floor(u) === 7) c = rgb(0xe3a99a);
    }
    if (i === 2) { // printed form border
      const m = 4, U = Math.floor(u), V = Math.floor(v);
      const inside = U >= m && U < n.w - m && V >= m + 2 && V < n.h - m;
      if (inside && (U === m || U === n.w - m - 1 || V === m + 2 || V === n.h - m - 1)) c = RULE[2];
    }
    // Watercolor dab behind the fish, so pale fish stay readable on every paper.
    const du = (u - n.w / 2) / 47, dv = (v - FISH_V) / 20;
    const d = Math.hypot(du, dv) + (noise(u / 6, v / 5, 70 + i) - 0.5) * 0.45;
    if (d < 0.93) c = lerpRGB(c, rgb(0x5fb0b8), d > 0.8 ? 0.55 : 0.32 + 0.16 * (step(ramp(0, 0xffffff), 0.5 + dv * 0.5, x, y)[0] ? 1 : 0));
    if (edge) c = lerpRGB(c, v < n.h / 2 && u < n.w - 3 ? rgb(0xffffff) : rgb(0x7a5630), 0.4);
    p.set(x, y, c);
  });
  if (i === 0) curl(p, n);
  if (i === 1) { tape(p, notePoint(n, 9, 5), -0.75); tape(p, notePoint(n, n.w - 9, 5), 0.7); }
  if (i === 0) pin(p, notePoint(n, n.w / 2, 7), ramp(0x7a4a10, 0xd8982c, 0xffe08a));
  if (i === 2) pin(p, notePoint(n, n.w / 2, 7), ramp(0x123c5c, 0x2a7cae, 0x9ce0f4));
}

/** The lower-right corner rolls up and shows the back of the page. */
function curl(p: Pix, n: NoteBox): void {
  eachPixel(n, 0, (x, y, u, v) => {
    const du = n.w - u, dv = n.h - v;
    if (du < 0 || dv < 0 || du > CURL || dv > CURL || du + dv < CURL) return;
    const fold = du + dv - CURL; // 0 along the crease line
    const lim = CURL - 1;
    if (du > lim || dv > lim) return;
    p.set(x, y, fold < 1.4 ? rgb(0xfffbe6) : fold < 5 ? rgb(0xdac694) : fold < 9 ? rgb(0xbca06a) : rgb(0xa08250));
  });
}

function tape(p: Pix, at: { x: number; y: number }, ang: number): void {
  const c = Math.cos(ang), s = Math.sin(ang);
  for (let y = -16; y <= 16; y++) for (let x = -16; x <= 16; x++) {
    const u = x * c + y * s, v = -x * s + y * c;
    if (Math.abs(v) > 4.5 || Math.abs(u) > 13 + (Math.floor(v) % 2 ? 1 : 0)) continue;
    const px = Math.round(at.x + x), py = Math.round(at.y + y), i = (py * W + px) * 4, d = p.img.data;
    if (px < 0 || py < 0) continue;
    if (p.loose && d[i + 3] < 255) { p.set(px, py, Math.abs(v) > 3.5 ? rgb(0xfff6d8) : rgb(0xf4e4b0), 172); continue; }
    if (!d[i + 3]) continue;
    const under: RGB = [d[i], d[i + 1], d[i + 2]];
    p.set(px, py, lerpRGB(under, Math.abs(v) > 3.5 ? rgb(0xfff6d8) : rgb(0xf4e4b0), 0.66));
  }
}

function pin(p: Pix, at: { x: number; y: number }, pal: RGB[]): void {
  const cx = Math.round(at.x), cy = Math.round(at.y);
  for (let k = 0; k < 6; k++) { p.shade(cx + 2 + k, cy + 3 + k, 0.55); p.shade(cx + 3 + k, cy + 3 + k, 0.55); }
  for (let j = -5; j <= 5; j++) for (let i = -5; i <= 5; i++) {
    const d = Math.hypot(i, j);
    if (d > 5.2) continue;
    p.set(cx + i, cy + j, d > 4.3 ? lerpRGB(pal[0], rgb(0x140c10), 0.4) : step(pal, 0.62 - (i + j) / 11, cx + i, cy + j));
  }
  for (let j = -2; j <= 1; j++) for (let i = -2; i <= 1; i++) p.set(cx + i, cy + j, i + j < -1 ? rgb(0xfff8e4) : pal[2]);
}

// ------------------------------------------------------------------ stamp

const GLYPH: Record<string, string[]> = {
  F: ['######', '######', '##....', '##....', '#####.', '#####.', '##....', '##....', '##....', '##....'],
  I: ['####', '####', '.##.', '.##.', '.##.', '.##.', '.##.', '.##.', '####', '####'],
  L: ['##....', '##....', '##....', '##....', '##....', '##....', '##....', '##....', '######', '######'],
  E: ['######', '######', '##....', '##....', '#####.', '#####.', '##....', '##....', '######', '######'],
  D: ['#####.', '######', '##..##', '##..##', '##..##', '##..##', '##..##', '##..##', '######', '#####.'],
  '!': ['##', '##', '##', '##', '##', '##', '##', '..', '##', '##'],
};
export const STAMP_DEG = -9;
export const STAMP_INK = 0xc4201c;

/** "FILLED!" in a double ring, printed with a worn rubber stamp: ragged edge, dry patches, over-inked rim. */
export function ensureStamp(scene: Phaser.Scene, seed: number): string {
  const key = `orders-stamp-${seed}`;
  if (scene.textures.exists(key)) return key;
  const SX = 2, SY = 2;
  const word = [...'FILLED!'];
  const wordW = word.reduce((n, ch) => n + GLYPH[ch][0].length * SX + 4, -4);
  const bw = wordW + 18, bh = 10 * SY + 15;
  const solid: boolean[] = Array(bw * bh).fill(false);
  const ring = (m: number, t: number, r: number) => {
    for (let y = m; y < bh - m; y++) for (let x = m; x < bw - m; x++) {
      const inBox = (g: number, rr: number) => {
        const a = Math.max(m + g + rr - x, x - (bw - 1 - m - g - rr), 0), b = Math.max(m + g + rr - y, y - (bh - 1 - m - g - rr), 0);
        return x >= m + g && x < bw - m - g && y >= m + g && y < bh - m - g && Math.hypot(a, b) <= rr + 0.4;
      };
      if (inBox(0, r) && !inBox(t, Math.max(0, r - t))) solid[y * bw + x] = true;
    }
  };
  ring(0, 3, 6); ring(4, 1, 3);
  let gx = 9;
  for (const ch of word) {
    GLYPH[ch].forEach((row, j) => [...row].forEach((c, i) => {
      if (c === '#') for (let b = 0; b < SY; b++) for (let a = 0; a < SX; a++) solid[(8 + j * SY + b) * bw + gx + i * SX + a] = true;
    }));
    gx += GLYPH[ch][0].length * SX + 4;
  }
  const TW = bw + 12, TH = bh + 24;
  const tex = scene.textures.createCanvas(key, TW, TH)!;
  const ctx = tex.getContext();
  const p = new Pix(ctx, TW, TH);
  const a = (STAMP_DEG * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
  const ink = rgb(STAMP_INK), deep = rgb(0x8e1018);
  for (let y = 0; y < TH; y++) for (let x = 0; x < TW; x++) {
    const dx = x + 0.5 - TW / 2, dy = y + 0.5 - TH / 2;
    // Slight wobble makes the edges bleed into the paper instead of ending on a ruler line.
    const wob = (noise(x / 2.1, y / 2.1, 80 + seed) - 0.5) * 0.7;
    const u = Math.floor(dx * c + dy * s + bw / 2 + wob), v = Math.floor(-dx * s + dy * c + bh / 2 + wob);
    if (u < 0 || v < 0 || u >= bw || v >= bh || !solid[v * bw + u]) continue;
    const dry = noise(x / 9, y / 6, 90 + seed);
    const h = hash(x, y, 91 + seed);
    if (dry > 0.74 && h < (dry - 0.66) * 2) continue; // the rubber missed the paper here
    if (h > 0.975) continue;
    p.set(x, y, noise(x / 4, y / 4, 95 + seed) > 0.66 ? deep : ink, 232);
  }
  p.put();
  tex.refresh();
  return key;
}
