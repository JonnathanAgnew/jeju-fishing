// The press stall: noon in a Jeju citrus grove. Hallasan floats in the haze, canola runs along the foot
// of the grove, fruit-heavy trees lean over a black basalt doldam wall, and a sun-bleached counter with
// a walnut board fills the foreground. Everything here is still; the fruit and the press do the moving.
import Phaser from 'phaser';
import { bayer, ditherGradient } from '../art';
import { paintFruit } from './fruitArt';
import { Px, clamp01, hash, texture } from './px';

const W = 480, H = 270;
const WALL_TOP = 112, COUNTER = 158;
export const BOARD = { x: 98, y: 188 }; // where the fruit's centre rests

interface Blob { x: number; y: number; r: number; }

function canopy(p: Px, blobs: Blob[], fruit: [number, number, number][], far = false): void {
  const ramp = far ? [0x5f9a63, 0x79b06a, 0x93c274, 0xacd184, 0xc2de96] : [0x123f2c, 0x1d5a35, 0x2f7a3c, 0x4e9c44, 0x82c156];
  for (const b of blobs) for (let y = -b.r - 2; y <= b.r + 2; y++) for (let x = -b.r - 2; x <= b.r + 2; x++) {
    const wob = 1 + 0.1 * Math.sin(Math.atan2(y, x) * 9 + b.x) + (hash(b.x + x, b.y + y) - 0.5) * 0.16;
    const d = Math.hypot(x, y) / (b.r * wob);
    if (d > 1) continue;
    const l = clamp01(0.52 - (x * 0.35 + y * 0.75) / b.r * 0.5 - d * 0.12);
    // Leaf clusters: short diagonal strokes of light and shade.
    const leaf = hash(Math.floor((b.x + x + (b.y + y)) / 3), Math.floor((b.y + y) / 2)) - 0.5;
    p.set(b.x + x, b.y + y, ramp[Math.max(0, Math.min(4, Math.floor((l + leaf * 0.36) * 4 + bayer(b.x + x, b.y + y))))]);
  }
  for (const [x, y, r] of fruit) {
    if (far) { p.rect(x, y, r, r, 0xf59a30); p.set(x, y, 0xffc468); continue; }
    p.ellipse(x + 2, y + 3, r, r, 0x123f2c, 0.55);
    const f = new Px(r * 2 + 6, r * 3 + 6);
    paintFruit(f, r + 3, Math.round(r * 1.5) + 3, r, false);
    f.outline(0x7a3208);
    blit(p, f, x - r - 3, y - Math.round(r * 1.5) - 3);
    p.rect(x - Math.round(r * 0.5), y - Math.round(r * 0.5), 2, 1, 0xfff0c0);
    // A leaf or two tucked over the knob.
    const ty = y - Math.round(r * 1.35);
    p.rect(x, ty, 5, 2, 0x4e9c44); p.rect(x + 3, ty - 1, 4, 1, 0x82c156); p.rect(x - 4, ty, 4, 1, 0x2f7a3c); p.set(x - 5, ty + 1, 0x1d5a35);
  }
}

function blit(p: Px, s: Px, x0: number, y0: number): void {
  for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) { const i = (y * s.w + x) * 4; if (s.data[i + 3]) p.set(x0 + x, y0 + y, [s.data[i], s.data[i + 1], s.data[i + 2]], s.data[i + 3] / 255); }
}

/** Dry-stacked basalt: rough stones, no mortar, daylight slipping through the gaps. */
function doldam(p: Px): void {
  const seeds: { x: number; y: number; s: number }[] = [];
  for (let r = 0; r < 4; r++) for (let x = -10; x < W + 14; x += 19 + hash(x, r) * 9) seeds.push({ x: x + (r % 2) * 9, y: WALL_TOP + 5 + r * 13 + (hash(r, x) - 0.5) * 5, s: hash(x, r + 9) });
  for (let y = WALL_TOP - 7; y < COUNTER + 3; y++) for (let x = 0; x < W; x++) {
    let a = 1e9, b = 1e9, n = seeds[0];
    for (const s of seeds) {
      const dx = Math.abs(x - s.x) * 0.72, dy = Math.abs(y - s.y) * 1.25;
      const d = Math.pow(dx ** 2.6 + dy ** 2.6, 1 / 2.6);
      if (d < a) { b = a; a = d; n = s; } else if (d < b) b = d;
    }
    if (y < WALL_TOP + 5 && a > 8.4 + n.s) continue; // knobbly top edge
    const gap = b - a;
    if (gap < 1.3) { p.set(x, y, hash(Math.floor(x / 3), Math.floor(y / 2)) > 0.9 ? 0x86a36a : 0x15131a); continue; }
    const lit = (n.y - y) * 0.09 + (n.x - x) * 0.018 + n.s * 0.35 + (gap < 2.6 && y < n.y ? 0.35 : 0);
    const pore = hash(x * 1.1, y * 1.3) > 0.87;
    const v = lit + bayer(x, y) * 0.4;
    p.set(x, y, pore ? 0x1d1a22 : v > 0.95 ? 0x8b8790 : v > 0.55 ? 0x615d69 : v > 0.1 ? 0x46424f : 0x312d39);
  }
  // Moss and a creeping vine on the sunny side.
  for (let i = 0; i < 130; i++) { const x = hash(i, 1) * W, y = WALL_TOP - 2 + hash(1, i) ** 2 * 26; if (Math.sin(x * 0.045) > -0.1 && p.alpha(Math.round(x), Math.round(y))) { p.rect(x, y, 2, 1, i % 3 ? 0x5d8a4a : 0x86b45c); } }
}

function counter(p: Px): void {
  // Bleached planks running left to right, wider toward us.
  const edges = [COUNTER, 170, 186, 207, 234, H];
  const tone = [0xd9c39a, 0xe4d0a8, 0xdcc79f, 0xe8d6b0, 0xdfcba4];
  for (let b = 0; b < 5; b++) for (let y = edges[b]; y < edges[b + 1]; y++) for (let x = 0; x < W; x++) {
    const k = y - edges[b];
    let c = tone[b];
    const grain = Math.sin(y * 1.9 + Math.sin(x * 0.03 + b * 2) * 2.4 + hash(b, 4) * 9);
    if (grain > 0.86) c = 0xcab188; else if (grain < -0.9) c = 0xf2e4c4;
    if (hash(Math.floor(x / 11), y) > 0.965) c = 0xbfa47a;
    if (k === 0) c = 0xf8eed4; if (y === edges[b + 1] - 1) c = 0x9c7f56;
    p.set(x, y, c);
  }
  p.rect(0, COUNTER - 1, W, 1, 0x6b5438); p.rect(0, COUNTER, W, 1, 0xfff8e2);
  for (const [b, x] of [[0, 330], [1, 206], [2, 366], [3, 188], [4, 420], [1, 12]]) { p.rect(x, edges[b] + 1, 1, edges[b + 1] - edges[b] - 2, 0x9c7f56); p.set(x + 4, edges[b] + 5, 0x7e6644); p.set(x - 4, edges[b] + 5, 0x7e6644); }
  // Leaf shade from the tree overhead, soft and broken.
  for (let y = COUNTER + 1; y < H; y++) for (let x = 0; x < W; x++) {
    const n = Math.sin(x * 0.09 + y * 0.05) + Math.sin(x * 0.043 - y * 0.13 + 2) + Math.sin((x + y) * 0.17) * 0.5;
    const edge = clamp01((150 - x) / 150) + clamp01((x - 400) / 110);
    if (n * 0.4 + edge * 0.9 > 0.72 + bayer(x, y) * 0.16) p.set(x, y, 0x5d6a4c, 0.3);
  }
}

function shadow(p: Px, cx: number, cy: number, rx: number, ry: number): void {
  for (let y = -ry; y <= ry; y++) for (let x = -rx; x <= rx; x++) { const d = (x / rx) ** 2 + (y / ry) ** 2; if (d < 1 && bayer(x + 60, y + 60) > d * 1.1 - 0.4) p.set(cx + x, cy + y, 0x4a3b2c, 0.42); }
}

function board(p: Px): void {
  const x0 = 14, x1 = 184, y0 = 186, y1 = 232;
  shadow(p, 102, 236, 96, 9);
  for (let y = y0; y <= y1 + 7; y++) {
    const t = Math.min(1, (y - y0) / (y1 - y0)), l = Math.round(x0 + 12 * (1 - t)), r = Math.round(x1 - 12 * (1 - t));
    for (let x = l; x <= r; x++) {
      const corner = (Math.min(x - l, r - x) < 3 - Math.min(y - y0, 3)) || (y > y1 + 4 && Math.min(x - l, r - x) < y - y1 - 4);
      if (corner) continue;
      if (y > y1) { p.set(x, y, y === y1 + 1 ? 0xb9794a : y > y1 + 5 ? 0x3a1f16 : 0x5e3524); continue; }
      const g = Math.sin(y * 1.3 + Math.sin(x * 0.035) * 3 + x * 0.012);
      p.set(x, y, y === y0 || x === l ? 0xc88a58 : g > 0.75 ? 0x9a6040 : g < -0.8 ? 0x6b3f2c : 0x7f4c34);
    }
  }
  // Juice groove and a hole for the hook.
  for (let x = 30; x < 170; x++) { p.set(x, 191, 0x5a3324); p.set(x - 8 + ((x - 30) / 140) * 14, 226, 0x5a3324); p.set(x - 8 + ((x - 30) / 140) * 14, 227, 0xa86c48); }
  p.ellipse(172, 209, 4, 3, 0x3a1f16); p.ellipse(172, 210, 3, 2, 0xd9c39a);
}

/** The day's picking, in a slatted crate at the end of the counter. */
function crate(p: Px): void {
  const x0 = 344, x1 = 462, top = 176, bot = 210;
  shadow(p, 408, 212, 72, 8);
  p.rect(x0 + 2, top - 6, x1 - x0 - 4, 14, 0x3c2718);
  const load: [number, number, number][] = [[360, 172, 11], [383, 169, 12], [408, 171, 12], [432, 168, 12], [452, 173, 10], [371, 179, 12], [396, 180, 12], [421, 179, 12], [445, 180, 11]];
  for (const [x, y, r] of load) {
    const f = new Px(r * 2 + 6, r * 3 + 8);
    paintFruit(f, r + 3, Math.round(r * 1.5) + 4, r);
    f.outline(0x7a3208);
    p.ellipse(x + 1, y + 2, r + 1, r, 0x3c2718, 0.5);
    blit(p, f, x - r - 3, y - Math.round(r * 1.5) - 4);
    p.rect(x - 5, y - 5, 3, 2, 0xfff0c0, 0.9);
    const ty = y - Math.round(r * 1.33);
    p.rect(x - 1, ty - 1, 2, 2, 0x6d5a32); p.rect(x + 1, ty, 6, 2, 0x5fae4c); p.rect(x + 4, ty - 1, 5, 1, 0x82c156); p.rect(x + 2, ty + 2, 4, 1, 0x1f5e38);
  }
  for (let k = 0; k < 2; k++) {
    const y = top + 3 + k * 17;
    for (let j = 0; j < 14; j++) for (let x = x0; x < x1; x++) p.set(x, y + j, j === 0 ? 0xf0cf94 : j === 13 ? 0x7a5230 : Math.sin(x * 0.07 + j * 1.8 + k * 3) > 0.8 ? 0xb98650 : 0xcf9e64);
    p.rect(x0, y + 14, x1 - x0, 3, 0x2e1d12);
  }
  for (const x of [x0 - 2, x1 - 6]) { p.rect(x, top - 4, 8, bot - top + 7, 0xb98650); p.rect(x, top - 4, 1, bot - top + 7, 0xf0cf94); p.rect(x + 7, top - 4, 1, bot - top + 7, 0x7a5230); for (const y of [top + 8, top + 25]) { p.rect(x + 3, y, 2, 2, 0x4a4650); p.set(x + 3, y, 0xb8b4bc); } }
  // Stencil: a tangerine.
  p.ellipse(404, 186, 5, 4, 0xe2700e, 0.8); p.rect(402, 180, 4, 3, 0xe2700e, 0.8); p.rect(406, 179, 4, 2, 0x3f8a46, 0.9);
}

function paintGrove(): Px {
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d')!;
  ditherGradient(ctx, 0, 0, W, 116, [0x4fb3e6, 0x7ccbf0, 0xb2e2f2, 0xe6f5e6], 12);
  const p = new Px(W, H);
  p.data.set(ctx.getImageData(0, 0, W, H).data);
  // Hallasan, broad and pale, with its notched crater. The fruit is named after it.
  for (let x = 90; x < 400; x++) {
    const d = Math.abs(x - 214) / 150, k = Math.round(52 * Math.max(0, 1 - Math.pow(d, 0.86)) - (Math.abs(x - 214) < 9 ? 3 : 0) + Math.sin(x * 0.4) * 0.8);
    for (let i = 0; i < k; i++) { const y = 104 - i; if (i < 16 && bayer(x, y) > i / 16 + 0.15) continue; p.set(x, y, i > k - 2 ? 0xc6dcea : x < 214 + Math.sin(i * 0.5) * 6 ? 0xa3c6dc : 0x8fb5d0); }
  }
  for (const [cx, cy, s] of [[196, 26, 1], [318, 44, 0.8], [262, 14, 0.6]]) for (const [dx, dy, r] of [[-20, 3, 7], [-8, -2, 11], [7, 0, 10], [20, 4, 7]]) {
    const R = r * s;
    for (let y = -R; y <= R * 0.5; y++) for (let x = -R * 1.5; x <= R * 1.5; x++) if ((x / 1.5) ** 2 + y * y < R * R) p.set(cx + dx * s * 1.3 + x, cy + dy * s + y, y > R * 0.18 ? 0xd6ecf4 : 0xffffff, 0.95);
  }
  // Rows of grove in the distance, then the canola.
  const far: Blob[] = [], dots: [number, number, number][] = [];
  for (let i = 0; i < 26; i++) { const x = i * 19 + (hash(i, 2) - 0.5) * 8; far.push({ x: Math.round(x), y: 101 + (i % 2) * 2, r: 9 + Math.round(hash(2, i) * 3) }); for (let k = 0; k < 3; k++) dots.push([Math.round(x - 7 + hash(i, k + 5) * 14), Math.round(95 + hash(k + 5, i) * 9), 2]); }
  canopy(p, far, dots, true);
  for (let x = 0; x < W; x++) for (let y = 101; y < 116; y++) {
    const t = 104 + Math.sin(x * 0.05) * 1.5 + hash(x, 5) * 3;
    if (y < t) continue;
    const v = hash(x, y);
    p.set(x, y, v > 0.62 ? 0xffe44a : v > 0.3 ? 0xf5c92c : y > 110 ? 0x8fae3c : 0xd9b02a);
  }
  doldam(p);
  // Near trees lean in from both sides and frame the mountain.
  const trunk = (x: number, w: number, lean: number) => { for (let y = 40; y < WALL_TOP + 6; y++) for (let i = 0; i < w; i++) p.set(x + i + (112 - y) * lean, y, i === 0 ? 0x3d2c24 : i < w * 0.45 ? 0x9a7a5c : (y + i) % 7 === 0 ? 0x4c382c : 0x6e543f); };
  trunk(34, 11, 0.1); trunk(438, 11, -0.12);
  canopy(p, [{ x: 6, y: 78, r: 26 }, { x: 98, y: 58, r: 24 }, { x: 126, y: 34, r: 24 }, { x: 60, y: 74, r: 24 }, { x: 24, y: 48, r: 32 }, { x: 74, y: 34, r: 34 }, { x: 116, y: 6, r: 28 }, { x: 40, y: 8, r: 36 }],
    [[14, 84, 8], [44, 72, 9], [72, 84, 8], [96, 66, 9], [122, 48, 8], [20, 58, 8], [66, 56, 8], [142, 22, 8], [98, 36, 7], [116, 16, 7], [52, 32, 7], [18, 28, 7], [80, 12, 7]]);
  canopy(p, [{ x: 474, y: 82, r: 26 }, { x: 388, y: 62, r: 22 }, { x: 368, y: 34, r: 24 }, { x: 420, y: 78, r: 24 }, { x: 450, y: 50, r: 32 }, { x: 406, y: 34, r: 32 }, { x: 376, y: 4, r: 26 }, { x: 440, y: 8, r: 38 }],
    [[470, 88, 8], [438, 80, 9], [408, 88, 8], [386, 70, 9], [360, 46, 8], [462, 62, 8], [420, 58, 8], [352, 20, 7], [392, 38, 7], [444, 36, 7], [470, 32, 7], [408, 14, 7]]);
  counter(p);
  board(p);
  crate(p);
  shadow(p, 262, 226, 72, 9);
  return p;
}

export function addGrove(scene: Phaser.Scene): void {
  const key = texture(scene, 'hb-grove', paintGrove);
  // A slightly larger copy behind fills the edges while the camera shakes.
  scene.add.image(-6, -4, key).setOrigin(0).setDepth(-1).setDisplaySize(W + 12, H + 8);
  scene.add.image(0, 0, key).setOrigin(0).setDepth(0);
}

/** A small kitchen knife, tip at the texture's bottom-left. */
export const knifeTexture = (scene: Phaser.Scene) => texture(scene, 'hb-knife', () => {
  const p = new Px(48, 48);
  for (let d = 0; d < 42; d++) {
    const x = 3 + d, y = 44 - d;
    if (d < 27) { const w = Math.min(7, 1 + d * 0.55); for (let k = 0; k < w; k++) { p.set(x - k * 0.7, y - k * 0.7, k < 1 ? 0xffffff : k < 3 ? 0xe2eef0 : k > w - 2 ? 0x7c909a : 0xb4c6cc); p.set(x - k * 0.7 + 1, y - k * 0.7, k < 1 ? 0xffffff : 0xcfdee0); } }
    else for (let k = -1; k < 5; k++) { p.set(x - k * 0.7, y - k * 0.7, d < 29 ? 0xe0b050 : k < 1 ? 0xb87448 : k > 3 ? 0x4a2616 : 0x86492c); p.set(x - k * 0.7 + 1, y - k * 0.7, d < 29 ? 0xe0b050 : k < 1 ? 0xb87448 : 0x6e3a24); }
  }
  p.outline(0x232a34);
  return p;
});
