// The Casting Derby's harbor on a breezy mid-afternoon: fishing boats and tin roofs along the far
// quay, tetrapod breakwaters with the red and white lighthouses at the mouth, open blue-green water,
// and a basalt pier in the foreground. Backdrop and pier are painted once; the water's surface, flags,
// lanterns, windsock and the festival crowd are live, and every one of them answers to the wind.
import Phaser from 'phaser';
import { HAIRSTYLES } from '../../config/avatarData';
import { catLookOf } from '../../systems/CatCare';
import { state, type AvatarSettings } from '../../state/GameState';
import type { Zone } from '../../config/derbyData';
import type { Wind } from '../../systems/DerbyCast';
import { bayer, ditherGradient } from '../art';
import { makeAvatar } from '../avatarArt';
import { Px, clamp01, hash } from '../hallabong/px';
import { drawCatPose } from '../shop/harborArt';
import { DECK, H, HORIZON, W, project, screenDir, unproject } from './view';

const INK = 0x1c1a2c;
type G = Phaser.GameObjects.Graphics;
const MARGIN = 8; // spare art past the screen edge, seen while the camera shakes
/** Where the crowd and the flagpoles stand on the deck: along the far edge, in the gaps between the rivals. */
export const FANS: [number, number][] = [[-2.1, 3.5], [-4.2, 3.6], [-6.5, 3.5], [-8.9, 3.6]], POLES = [-3.1, -5.7, -8.3, -10.9];
export const PIER = { end: 1.7, near: -4.3, far: 4.3 };

// ------------------------------------------------------------------ backdrop

function paintClouds(p: Px): void {
  const puff = (cx: number, base: number, size: number, seed: number) => {
    const n = 5 + Math.floor(hash(seed, 1) * 4), balls: [number, number, number][] = [];
    for (let i = 0; i < n; i++) { const u = i / (n - 1) - 0.5; balls.push([cx + u * size * 2.4, base - Math.cos(u * 2.6) * size * 0.42 * (0.7 + hash(seed, i) * 0.6), size * (0.62 - Math.abs(u) * 0.62) * (0.8 + hash(i, seed) * 0.4) + 2]); }
    for (let y = Math.floor(base - size * 1.5); y <= base; y++) for (let x = Math.floor(cx - size * 1.6); x <= cx + size * 1.6; x++) {
      let lit = -9;
      for (const [bx, by, r] of balls) { const d = Math.hypot(x - bx, (y - by) * 1.15) / r; if (d < 1) lit = Math.max(lit, (1 - d) * 0.35 + (by - y) / r * 0.75 - (x - bx) / r * 0.35); }
      if (lit < -8) continue;
      const v = lit + (bayer(x, y) - 0.5) * 0.24 - (y > base - 3 ? 0.35 : 0);
      p.set(x, y, v > 0.5 ? 0xffffff : v > 0.12 ? 0xfff4de : v > -0.22 ? 0xe9dcd6 : 0xc9cfdc);
    }
  };
  puff(214, 52, 17, 3); puff(300, 45, 25, 8); puff(434, 56, 21, 5); puff(60, 40, 22, 12);
  for (let i = 0; i < 5; i++) puff(150 + i * 74, 69, 6 + hash(i, 2) * 4, 20 + i); // a low bank out at sea
}

function paintTown(p: Px): void {
  // Oreum hills: soft volcanic cones, tangerine groves on the lower slopes.
  for (let x = 0; x < 262; x++) {
    const fade = clamp01((258 - x) / 60), far = fade * (30 * Math.exp(-(((x - 96) / 62) ** 2)) + 13 * Math.exp(-(((x - 188) / 40) ** 2)) - (Math.abs(x - 96) < 9 ? 2.5 - Math.abs(x - 96) * 0.28 : 0)) - (1 - fade) * 9;
    for (let y = Math.round(96 - far); y < 104; y++) p.set(x, y, bayer(x, y) < (y - 96 + far) / 26 ? 0x7fb0a0 : 0x92bcae);
    const near = -6 * (1 - fade) + 21 * Math.exp(-(((x - 18) / 58) ** 2)) + 13 * Math.exp(-(((x - 138) / 48) ** 2));
    for (let y = Math.round(106 - near); y < 112; y++) {
      const k = y - 106 + near;
      let c = k < 1 ? 0xb7d08a : bayer(x, y) < k / 17 ? 0x5e9266 : 0x7bab6c;
      if (k > 3 && hash(Math.floor(x / 3), Math.floor(y / 2)) > 0.72) c = hash(x, y) > 0.8 ? 0xf0a040 : 0x4c7f58;
      p.set(x, y, c);
    }
  }
  // Tin-roofed houses with black basalt garden walls.
  const roofs = [0xe2603c, 0x3a7fb4, 0xe8943a, 0x4c9c8c, 0xc44c46, 0x4a6fa8, 0xe0a044];
  const house = (x: number, y: number, w: number, h: number, i: number) => {
    const roof = roofs[i % roofs.length];
    p.rect(x, y - h, w, h, 0xf4ead2); p.rect(x, y - h, 2, h, 0xfffaec); p.rect(x + w - 3, y - h, 3, h, 0xcdbfa8);
    for (let k = 0; k < 4; k++) p.rect(x - 1 + k * 0.6, y - h - k - 1, w + 2 - k * 1.2, 1, k === 3 ? 0xffd9a6 : roof);
    p.rect(x - 1, y - h, w + 2, 1, INK, 0.45);
    for (let wx = x + 3; wx < x + w - 3; wx += 5) { p.rect(wx, y - h + 3, 2, 2, 0x4a7f94); p.set(wx, y - h + 3, 0xc6ecec); }
    if (i % 3 === 0) p.rect(x + w - 6, y - 5, 3, 5, 0x6b4a38);
  };
  [[2, 105, 17, 9], [23, 103, 14, 8], [41, 106, 19, 11], [64, 104, 13, 7], [81, 107, 17, 10], [102, 105, 15, 8], [121, 108, 18, 11], [143, 107, 13, 7], [160, 109, 16, 8]].forEach(([x, y, w, h], i) => house(x, y, w, h, i));
  // The market hall: long blue roof, the one big building on the quay.
  p.rect(182, 97, 34, 14, 0xeadfca); p.rect(182, 97, 34, 1, INK, 0.4); for (let k = 0; k < 5; k++) p.rect(180 + k, 92 + (4 - k), 38 - k * 2, 1, k === 4 ? 0x9cd0e4 : 0x3f8ab8);
  for (let x = 185; x < 214; x += 7) { p.rect(x, 102, 5, 9, 0x54636e); p.rect(x, 102, 5, 2, 0xe2603c); p.set(x + 1, 103, 0xffffff); p.set(x + 3, 103, 0xffffff); }
  // Far quay.
  p.rect(0, 111, 226, 2, 0xd8ccb4); p.rect(0, 113, 226, 7, 0x5a5660);
  for (let x = 0; x < 226; x++) { if (hash(Math.floor(x / 5), 7) > 0.5) p.rect(x, 114, 1, 5, 0x6e6a72); if (x % 5 === 0) p.rect(x, 113, 1, 7, 0x3f3c48); }
  p.rect(0, 116, 226, 1, 0x3f3c48);
}

/** Moored fishing boat, bow to the right, on a waterline. */
function paintBoat(p: Px, x: number, y: number, len: number, hull: number, cabin: number): void {
  const h = Math.round(len * 0.17);
  for (let j = 0; j < h; j++) {
    const bow = Math.round((h - j) * 0.9), top = j === 0;
    p.rect(x + Math.round(j * 0.3), y - h + j, len + bow - Math.round(j * 0.3) - 3, 1, top ? 0xfff6e2 : j > h - 3 ? 0xa93c34 : j < 3 ? hull : 0xf2ead8);
  }
  p.rect(x + len * 0.16, y - h - 8, len * 0.3, 8, 0xfaf4e4); p.rect(x + len * 0.16, y - h - 8, len * 0.3, 1, cabin); p.rect(x + len * 0.14, y - h - 9, len * 0.34, 1, cabin);
  p.rect(x + len * 0.2, y - h - 6, len * 0.22, 3, 0x3b6a7c); p.rect(x + len * 0.2, y - h - 6, 2, 1, 0xd6f0ee);
  const mx = Math.round(x + len * 0.58); p.rect(mx, y - h - 17, 1, 17, 0x5a4a48); p.rect(x + len * 0.3, y - h - 14, 1, 6, 0x5a4a48);
  for (let k = 0; k < len * 0.34; k++) p.set(mx + k, y - h - 17 + k * 0.95, 0x6a5a58, 0.7);
  for (let k = 0; k < 4; k++) { p.rect(x + len * 0.62 + k * 3, y - h - 5 - (k % 2), 2, 2, 0xfff2b0); p.set(x + len * 0.62 + k * 3, y - h - 6 - (k % 2), 0x5a4a48); } // squid lamps
}

function paintBreakwaters(p: Px): void {
  const mole = (x0: number, x1: number, y: (x: number) => number, seed: number) => {
    for (let x = x0; x <= x1; x++) { // concrete walk behind the armour
      const b = Math.round(y(x)); p.rect(x, b - 11, 1, 6, 0xb9b2a8); p.set(x, b - 11, 0xf6ecd6); if (x % 13 === 0) p.rect(x, b - 10, 1, 5, 0x8f8a8a);
    }
    // Tetrapods, back row first: a stubby three-armed star, lit from the left.
    for (let row = 0; row < 3; row++) for (let x = x0 - 2 + row * 3; x <= x1 + 2; x += 7) {
      const cx = Math.round(x + hash(x, seed + row) * 3), cy = Math.round(y(Math.max(x0, Math.min(x1, x))) - 7 + row * 3 + hash(row, x) * 1.6), a = Math.floor(hash(x + row, seed) * 3);
      const arm = (dx: number, dy: number, c: number) => { for (let k = 0; k < 4; k++) p.rect(cx + dx * k, cy + dy * k, 2, 2, c); };
      p.rect(cx - 3, cy + 2, 8, 3, 0x474754);
      if (a === 0) { arm(-1, 0.8, 0xcfc6b8); arm(1, 0.8, 0x8f8b90); arm(0, -1, 0xeee4d0); } else if (a === 1) { arm(-1, -0.6, 0xeee4d0); arm(1, -0.6, 0xa7a19f); arm(0, 1, 0x7c7a84); } else { arm(-1, 0.2, 0xdcd2c0); arm(0.8, -0.9, 0xb9b2a8); arm(0.6, 1, 0x7c7a84); }
      p.set(cx, cy, 0xfff8e6);
    }
  };
  mole(226, 268, (x) => 117 - (x - 226) * 0.03, 1);
  mole(352, W, (x) => 114 + (x - 352) * 0.055, 9);
  const tower = (x: number, y: number, h: number, body: number, shade: number, lite: number) => {
    p.rect(x - 8, y - 2, 17, 4, 0xd8ccb8); p.rect(x - 8, y - 2, 17, 1, 0xfff6e2); p.rect(x - 8, y + 1, 17, 1, 0x7c7a84);
    for (let k = 0; k < h; k++) {
      const hw = 5 - (k / h) * 2;
      for (let i = -Math.round(hw); i <= Math.round(hw); i++) p.set(x + i, y - 3 - k, i < -hw * 0.45 ? lite : i > hw * 0.3 ? shade : body);
    }
    const t = y - 3 - h;
    p.rect(x - 5, t, 11, 2, 0xf2ead8); p.rect(x - 5, t + 1, 11, 1, shade); for (let i = -5; i <= 5; i += 2) p.set(x + i, t - 1, 0xf2ead8);
    p.rect(x - 3, t - 6, 7, 6, INK); p.rect(x - 2, t - 5, 5, 5, 0xfff0a8); p.rect(x - 2, t - 5, 1, 5, 0xffffff); p.rect(x + 1, t - 5, 1, 5, 0xe0a850);
    p.rect(x - 4, t - 7, 9, 1, body); p.rect(x - 2, t - 9, 5, 2, body); p.rect(x - 1, t - 10, 2, 1, lite); p.rect(x, t - 13, 1, 3, INK);
    p.rect(x - 1, y - 8, 3, 5, 0x3a3440); p.rect(x - 1, y - 17, 2, 3, 0x3a5a6c);
  };
  tower(260, 107, 31, 0xd8402f, 0x9c2a30, 0xff8a66);
  tower(364, 105, 33, 0xf8f2e2, 0xb6b8c4, 0xffffff);
}

function paintBackdrop(scene: Phaser.Scene): string {
  const key = 'derby-port';
  if (scene.textures.exists(key)) return key;
  const tex = scene.textures.createCanvas(key, W, H)!, ctx = tex.getContext();
  ditherGradient(ctx, 0, 0, W, HORIZON, [0x4fa8d8, 0x7cc3e2, 0xb4e0e2, 0xf2eccc], 11);
  ditherGradient(ctx, 0, HORIZON, W, H - HORIZON, [0xc6e6d6, 0x7ccac6, 0x45acb6, 0x2b90a6, 0x1f7a96, 0x17678a, 0x14587c], 20);
  const p = new Px(W, H);
  paintClouds(p);
  // Swell in true perspective: each pixel looks up its spot on the bay.
  for (let y = 108; y < H; y++) for (let x = 0; x < W; x++) {
    const { x: wx, z: wz } = unproject(x, y);
    const v = Math.sin(wx * 0.5 + wz * 0.95 + Math.sin(wx * 0.17) * 2) * 0.6 + Math.sin(wx * 1.35 - wz * 0.55 + Math.sin(wz * 0.4) * 1.4) * 0.4;
    const j = (bayer(x, y) - 0.5) * 0.5;
    if (v + j > 0.66) p.set(x, y, 0xa8f0e0, 0.24); else if (v + j < -0.62) p.set(x, y, 0x0a3c66, 0.2);
  }
  for (let x = 0; x < W; x++) if (x % 3) p.set(x, HORIZON, 0xfffbe6, 0.8);
  paintTown(p);
  paintBreakwaters(p);
  paintBoat(p, 8, 124, 34, 0x2f7fb0, 0xe2603c); paintBoat(p, 62, 126, 40, 0xe2603c, 0x2f7fb0); paintBoat(p, 120, 124, 32, 0x3f9c80, 0xf0b63c); paintBoat(p, 168, 125, 36, 0x3c5ca0, 0xe2603c);
  // Reflections: the row of colour just above the waterline, broken up as it sinks.
  const line = (x: number) => (x < 226 ? 120 : x <= 270 ? 118 : x >= 350 ? 116 + (x - 352) * 0.055 : -1);
  for (let x = 0; x < W; x++) {
    const y0 = Math.round(line(x)); if (y0 < 0) continue;
    const deep = x > 252 && x < 268 || x > 357 && x < 372 ? 26 : 13;
    for (let k = 1; k < deep; k++) {
      const c = x > 252 && x < 268 && k > 7 ? 0xc04a3e : x > 357 && x < 372 && k > 7 ? 0xf6f0e0 : 0x3a5c6c;
      const wob = Math.round(Math.sin(k * 1.4 + x * 0.05) * (k > 7 ? 1.5 : 0));
      if (bayer(x, y0 + k) < 0.75 - k / deep * 0.7 && (k + Math.floor(x / 9)) % 4 !== 0) p.set(x + wob, y0 + k + 2, c, 0.5);
    }
  }
  const over = p.canvas();
  ctx.drawImage(over, 0, 0);
  tex.refresh();
  return key;
}

// ------------------------------------------------------------------ the pier

function paintPier(scene: Phaser.Scene): string {
  const key = 'derby-pier';
  if (scene.textures.exists(key)) return key;
  const p = new Px(200 + MARGIN, H), set = p.set.bind(p);
  p.set = (x, y, c, a) => set(x + MARGIN, y, c, a); // paint in world pixels, with spare pier past the left edge
  for (let y = 150; y < H; y++) for (let x = -MARGIN; x < 200; x++) {
    const d = unproject(x, y, DECK);
    if (d.x <= PIER.end && d.z >= PIER.near && d.z <= PIER.far) { // concrete deck, sun-warmed, cast in slabs
      const edge = Math.min(d.z - PIER.near, PIER.far - d.z, PIER.end - d.x);
      const sx = ((d.x % 3) + 3) % 3, n = hash(x, y), slab = hash(Math.floor(d.x / 3), Math.floor((d.z + 9) / 2.9));
      let c = n > 0.93 ? 0xb8a58e : slab > 0.5 ? 0xdccbae : 0xd4c1a4;
      if (bayer(x, y) < clamp01((-d.z - 1) / 9)) c = 0xc2ae94;
      if (hash(Math.floor(d.x * 1.3), Math.floor(d.z * 1.1)) > 0.9) c = 0xc4b096;
      if (sx < 0.1 || Math.abs(d.z + 0.2) < 0.06) c = 0x9f8f80;
      if (edge < 0.55) c = Math.floor((d.x + d.z + 60) / 1.1) % 2 ? 0xf4c63c : 0x3a3844; // hazard-striped lip
      if (edge < 0.1) c = 0xfff4d8;
      p.set(x, y, c);
      continue;
    }
    // Side face: the ray meets the plane z = near (linear in depth).
    const a = unproject(x, y, 0), b = unproject(x, y, 4), k = (PIER.near - a.z) / (b.z - a.z || 1);
    const wy = 4 * k, wx = a.x + (b.x - a.x) * k;
    if (wx > PIER.end || wy > DECK || wy < -0.25) continue;
    const row = Math.floor(wy / 0.62), off = row % 2 ? 0.7 : 0, bx = (((wx + off) % 1.5) + 1.5) % 1.5, cell = hash(Math.floor((wx + off) / 1.5), row);
    let c = cell > 0.66 ? 0x5e5a68 : cell > 0.3 ? 0x514d5c : 0x46424f;
    if (bx < 0.12 || ((wy % 0.62) + 0.62) % 0.62 < 0.09) c = 0x2c2a38; else if (hash(x, y) > 0.86) c = 0x353241; else if (((wy % 0.62) + 0.62) % 0.62 > 0.5) c = 0x7a7480;
    if (wy > DECK - 0.24) c = 0xb4a48c;
    if (wy < 0.5 && hash(x, y) > wy * 1.3) c = hash(y, x) > 0.5 ? 0x4c7a54 : 0x35604c; // weed at the waterline
    if (wy < 0) c = 0x1c4a5c;
    p.set(x, y, c);
  }
  // Tyre fenders and a ladder on the side.
  for (const fx of [-2.4, -6.2]) {
    const f = project(fx, PIER.near - 0.2, 1.05), r = f.s * 0.62;
    for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) { const d = Math.hypot(x, y) / r; if (d < 1 && d > 0.46) p.set(f.x + x, f.y + y, y < -r * 0.35 && d > 0.7 ? 0x5c5a68 : 0x211f2c); }
    p.rect(f.x, f.y - r - 6, 1, 6, 0xd8c8a0);
  }
  const l0 = project(-0.2, PIER.near - 0.1, 2.2), l1 = project(-0.2, PIER.near - 0.1, -0.1);
  p.rect(l0.x - 3, l0.y, 1, l1.y - l0.y, 0xe07038); p.rect(l0.x + 3, l0.y, 1, l1.y - l0.y, 0xb04a2c); for (let y = l0.y + 2; y < l1.y; y += 4) p.rect(l0.x - 3, y, 7, 1, 0xf09a58);
  // A bollard.
  {
    const b = project(-1.25, -3.1, DECK), x = Math.round(b.x), y = Math.round(b.y);
    p.rect(x - 5, y, 11, 2, 0x8f7e6c, 0.8); p.rect(x - 4, y - 8, 9, 9, INK); p.rect(x - 3, y - 7, 7, 7, 0xe05a3a); p.rect(x - 3, y - 7, 2, 7, 0xff9a70); p.rect(x + 2, y - 7, 2, 7, 0xa8362e);
    p.rect(x - 5, y - 10, 11, 3, INK); p.rect(x - 4, y - 9, 9, 1, 0xffb08a);
  }
  scene.textures.addCanvas(key, p.canvas());
  return key;
}

// ------------------------------------------------------------------ live pieces

const px = (g: G, x: number, y: number, w: number, h: number, c: number, a = 1) => g.fillStyle(c, a).fillRect(Math.round(x), Math.round(y), w, h);

interface Blow { dir: number; k: number; droop: number; } // screen side, 0-1 strength, how far cloth hangs

/** A cloth flag on a pole: it hangs in a light air and snaps out flat in a blow. */
function drawFlag(g: G, x: number, y: number, w: number, h: number, col: number, trim: number, b: Blow, t: number, emblem?: { rows: string[]; c: number }): void {
  const cos = Math.cos(b.droop), sin = Math.sin(b.droop);
  let lx = 1e9;
  for (let i = w - 1; i >= 0; i--) {
    const wave = Math.sin(t * (4 + b.k * 9) - i * 0.55) * (i / w) * (0.8 + b.k * 1.9);
    const cx = Math.round(x + b.dir * i * cos), cy = Math.round(y + i * sin + wave), fold = Math.cos(t * (4 + b.k * 9) - i * 0.55);
    if (cx === lx && i % 2) continue;
    lx = cx;
    g.fillStyle(col).fillRect(cx, cy, 1, h);
    g.fillStyle(trim).fillRect(cx, cy + h - 2, 1, 2);
    if (fold < -0.35) g.fillStyle(0x1c1a2c, 0.24).fillRect(cx, cy, 1, h); else if (fold > 0.55) g.fillStyle(0xffffff, 0.24).fillRect(cx, cy, 1, h);
    const ei = b.dir > 0 ? i - 5 : w - 1 - i - 4;
    if (emblem && ei >= 0 && ei < emblem.rows[0].length) emblem.rows.forEach((r, j) => { if (r[ei] === '#') g.fillStyle(emblem.c).fillRect(cx, cy + 2 + j, 1, 1); });
  }
}

// Village flags: Hallasan, sunrise, a haenyeo's mask, an Udo peanut.
const FLAGS = [
  { col: 0x3f8f5c, trim: 0xf4ead2, e: { c: 0xffffff, rows: ['...##....', '..####...', '.######..', '#########'] } },
  { col: 0xe8743a, trim: 0xffd86a, e: { c: 0xfff0a0, rows: ['...###...', '..#####..', '.#######.', '#########'] } },
  { col: 0x2b4a86, trim: 0xe85a48, e: { c: 0xf4f0e4, rows: ['.#######.', '#..###..#', '#..###..#', '.###.###.'] } },
  { col: 0xf6e8c0, trim: 0xb87838, e: { c: 0xa8662e, rows: ['.##..###.', '#########', '#########', '.##..###.'] } },
];
const BUNTING = [0xe2503c, 0xffd23e, 0x2f8fb0, 0xf8f2e2, 0x3f9c70];

/** An avatar's look, from the tables in config/avatarData.ts. */
export const look = (body: 'male' | 'female', hair: number, hairColor: number, skin: number, outfit: number, top: number, bottom: number): AvatarSettings =>
  ({ body, hair: hair % HAIRSTYLES[body].length, hairColor, skin, outfit, top, bottom });
/** Festival regulars. */
const LOCALS: AvatarSettings[] = [
  look('female', 8, 5, 4, 0, 1, 3), look('male', 1, 0, 2, 2, 5, 2), look('female', 3, 0, 1, 0, 6, 5), look('male', 2, 3, 6, 1, 2, 1),
  look('male', 6, 4, 1, 0, 3, 2), look('male', 0, 5, 4, 1, 4, 4),
];

interface Dash { x: number; z: number; life: number; max: number; len: number; light: boolean; }
interface Fan { s: Phaser.GameObjects.Sprite; y: number; ph: number; }

export class Port {
  private sea: G;
  private cloth: G;
  private front: G;
  private dashes: Dash[] = [];
  private gusts: { x: number; z: number; len: number; v: number }[] = [];
  private fans: Fan[] = [];
  private judges: Fan[] = [];
  private joy = 0; // crowd excitement, decays
  private paddles = { zone: 'miss' as Zone, u: 9 };
  private shown = { knots: 0, angle: 0, dir: 1 };
  private poles: { x: number; y: number; top: number }[] = [];

  /** What the 3D set replaces. Cloth, crowd, judges and the wind on the water stay. */
  readonly scenery: Phaser.GameObjects.GameObject[];
  in3d = false;

  constructor(scene: Phaser.Scene, readonly festive: boolean, private still: boolean) {
    const far = scene.add.image(-6, -4, paintBackdrop(scene)).setOrigin(0).setDepth(-1).setDisplaySize(W + 12, H + 8); // fills the edges while the camera shakes
    const near = scene.add.image(0, 0, 'derby-port').setOrigin(0).setDepth(0);
    this.sea = scene.add.graphics().setDepth(1);
    const pier = scene.add.image(-MARGIN, 0, paintPier(scene)).setOrigin(0).setDepth(8);
    this.scenery = [far, near, pier];
    this.cloth = scene.add.graphics().setDepth(9);
    this.front = scene.add.graphics().setDepth(13);
    for (let i = 0; i < 130; i++) this.dashes.push(this.dash({} as Dash, Math.random()));
    for (let i = 0; i < 24; i++) this.gusts.push({ x: Math.random() * 70, z: Math.random() * 40 - 16, len: 2 + Math.random() * 4, v: 0.7 + Math.random() * 0.6 });
    for (const x of POLES) { const a = project(x, 4, DECK), b = project(x, 4, 11.6); this.poles.push({ x: Math.round(a.x), y: Math.round(a.y), top: Math.round(b.y) }); }
    if (!festive) return;
    FANS.forEach(([x, z], i) => {
      const at = project(x, z, DECK);
      const s = makeAvatar(scene, at.x, at.y, { settings: LOCALS[i] }).setDepth(10).setTint(0xbccbdc); // a step back from the rivals in front of them
      s.anims.setProgress(hash(i, 4));
      this.fans.push({ s, y: Math.round(at.y), ph: hash(i, 2) * 6 });
    });
    [[24, 4], [6, 5]].forEach(([x, i]) => { const s = makeAvatar(scene, x, 211, { settings: LOCALS[i], anim: 'sit' }).setDepth(12); this.judges.push({ s, y: 211, ph: i }); });
  }

  cheer(size: number): void { this.joy = Math.max(this.joy, size); }
  judge(zone: Zone): void { this.paddles = { zone, u: 0 }; }

  private dash(d: Dash, age: number): Dash {
    const sy = 119 + Math.random() ** 1.3 * 150, sx = Math.random() * W, p = unproject(sx, sy);
    d.x = p.x; d.z = p.z; d.max = 1.8 + Math.random() * 2.4; d.life = d.max * age; d.len = 0.7 + Math.random() * 1.9; d.light = Math.random() < 0.66;
    return d;
  }

  update(t: number, dt: number, wind: Wind): void {
    // The wind swings round rather than jumping.
    const sh = this.shown;
    sh.knots += (wind.knots - sh.knots) * Math.min(1, dt * 2.2);
    sh.angle = wind.angle;
    sh.dir += (Math.sign(screenDir(wind.angle).x) - sh.dir) * Math.min(1, dt * 3.4);
    const turning = Math.abs(sh.dir); // passes through 0 as it backs, so cloth drops, then fills the other way
    const k = clamp01(sh.knots / 14) * turning;
    const blow: Blow = { dir: sh.dir < 0 ? -1 : 1, k, droop: 1.35 * (1 - clamp01(k * 1.35)) + 0.05 };
    const tt = this.still ? 1.3 : t;
    this.paintSea(tt, dt, sh.knots, wind.angle);
    this.joy = Math.max(0, this.joy - dt * 0.55);
    this.fans.forEach((f) => f.s.setY(f.y - (this.still ? 0 : Math.round(Math.abs(Math.sin(t * 9 + f.ph)) * 6 * this.joy))));
    this.paintCloth(tt, blow);
    this.paddles.u += dt;
    this.paintFront(t, tt);
  }

  private paintSea(t: number, dt: number, knots: number, angle: number): void {
    const g = this.sea.clear(), vx = Math.cos(angle) * knots * 0.16, vz = Math.sin(angle) * knots * 0.16 - 0.25;
    for (const d of this.dashes) {
      if (!this.still) { d.life += dt; d.x += vx * dt; d.z += vz * dt; }
      if (d.life > d.max) this.dash(d, 0);
      const p = project(d.x, d.z), a = Math.sin((d.life / d.max) * Math.PI), w = Math.max(1, Math.round(d.len * p.s * 0.75));
      if (p.y < 118 || p.y > H) continue;
      if (!this.in3d) px(g, p.x - w / 2, p.y, w, 1, d.light ? 0xc4f6ea : 0x0f4f76, a * (d.light ? 0.62 : 0.5));
      if (w > 7 && d.light && !this.in3d) px(g, p.x - w / 4, p.y - 1, Math.round(w / 2), 1, 0xeafff6, a * 0.5);
      if (knots > 8.5 && d.light && d.len > 1.7 && w > 4) px(g, p.x - w / 3, p.y - 1, Math.max(2, Math.round(w * 0.6)), 1, 0xffffff, a); // whitecaps
    }
    // Sun sparkle, thick toward the harbor mouth.
    if (!this.in3d) for (let i = 0; i < 46; i++) {
      const u = hash(i, 3), y = 78 + u * u * 74, x = 282 + (hash(i, 5) - 0.5) * (70 + (y - 78) * 3.4);
      if (y < 112 && (x < 276 || x > 346)) continue;
      const s = Math.sin(t * (1.6 + hash(i, 7) * 2) + i * 2.4);
      if (s > 0.35) { px(g, x, y, s > 0.8 ? 3 : 2, 1, 0xfffbe0, 0.9); if (s > 0.92 && y > 100) { px(g, x + 1, y - 1, 1, 3, 0xffffff); } }
    }
    // Gust lines: long pale scratches running exactly the way the wind goes, faster when it blows.
    const n = Math.round(clamp01(knots / 14) * this.gusts.length), dx = Math.cos(angle), dz = Math.sin(angle);
    for (let i = 0; i < n; i++) {
      const s = this.gusts[i];
      if (!this.still) { s.x += dx * knots * s.v * dt * 1.1; s.z += dz * knots * s.v * dt * 1.1; }
      if (s.x < 0 || s.x > 74 || s.z < -17 || s.z > 26) { s.x = dx > 0 ? Math.random() * 20 : 54 + Math.random() * 20; s.z = Math.random() * 38 - 15; }
      const len = s.len * (0.6 + knots / 9), a = project(s.x, s.z), b = project(s.x - dx * len, s.z - dz * len), m = Math.max(1, Math.ceil(Math.abs(b.x - a.x)));
      const fade = Math.min(1, s.x / 6, (74 - s.x) / 6);
      for (let j = 0; j < m; j++) { const u = j / m, y = a.y + (b.y - a.y) * u; if (y > 121) px(g, a.x + (b.x - a.x) * u, y, 1, 1, 0xf4fffa, (1 - u) * 0.75 * fade); }
    }
    // Slap of water along the pier foot.
    for (let i = 0; i < 40; i++) { const p = project(1.9 - i * 0.42, PIER.near - 0.25, 0.02), s = Math.sin(t * 2 + i * 0.7); if (p.x > -8 && s > -0.3) px(g, p.x, p.y + s, 4, 1, 0xe8fff4, 0.75); }
  }

  private paintCloth(t: number, b: Blow): void {
    const g = this.cloth.clear();
    if (this.festive) {
      this.poles.forEach((p, i) => {
        px(g, p.x - 1, p.top - 1, 3, p.y - p.top + 1, INK); px(g, p.x, p.top, 1, p.y - p.top, 0xf2e2c0); px(g, p.x - 1, p.top - 3, 3, 2, 0xffd23e);
        const f = FLAGS[i];
        drawFlag(g, p.x + b.dir * 2, p.top + 1, 20, 9, f.col, f.trim, b, t + i * 0.7, f.e);
      });
      // Bunting from pole to pole, with red-and-blue cheongsachorong lanterns at the dips.
      const pts = [{ x: 141, y: 124 }, ...this.poles.map((p) => ({ x: p.x, y: p.top + 23 })), { x: -14, y: 126 }];
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i], c = pts[i + 1], n = Math.abs(a.x - c.x);
        for (let j = 0; j <= n; j++) {
          const u = j / n, sway = Math.sin(t * 2.2 + i) * b.k * 1.4, y = a.y + (c.y - a.y) * u + Math.sin(u * Math.PI) * (7 + sway), x = a.x + (c.x - a.x) * u;
          px(g, x, y, 1, 1, 0x3a3440);
          if (j % 7 === 3) { // pennants lean with the wind
            const col = BUNTING[(Math.floor(j / 7) + i * 2) % 5], lean = b.dir * b.k * (0.9 + Math.sin(t * 11 + j) * 0.3);
            for (let q = 0; q < 6; q++) px(g, x - (5 - q) / 2 + lean * q, y + 1 + q * (1 - b.k * 0.35), Math.max(1, 5 - q), 1, q ? col : 0xffffff);
          }
        }
        if (i > 0 && i < 4) {
          const x = Math.round((a.x + c.x) / 2 + b.dir * b.k * 3 * (1 + Math.sin(t * 5 + i) * 0.3)), y = Math.round((a.y + c.y) / 2 + 9);
          px(g, x - 4, y, 9, 12, INK); px(g, x - 2, y - 1, 5, 14, INK); px(g, x - 3, y + 1, 7, 5, 0xe23c34); px(g, x - 3, y + 6, 7, 5, 0x2a5cae); px(g, x - 3, y + 1, 2, 5, 0xff8a6c); px(g, x - 3, y + 6, 2, 5, 0x6ea4e4); px(g, x - 1, y + 5, 3, 2, 0xfff0a8);
          px(g, x + b.dir * b.k * 2, y + 13, 1, 4, 0xffd23e);
        }
      }
    }
    // Windsock at the end of the pier: it lifts with every knot.
    const s = project(1.05, 4, DECK), top = project(1.05, 4, 10.6), x = Math.round(s.x), y0 = Math.round(top.y);
    px(g, x - 1, y0 - 1, 3, s.y - y0 + 1, INK); px(g, x, y0, 1, s.y - y0, 0xe8f0ee); px(g, x - 2, s.y - 2, 5, 3, INK);
    const L = 27;
    for (let i = L; i >= 0; i--) {
      const u = i / L, wave = Math.sin(t * (5 + b.k * 9) - i * 0.4) * u * (0.6 + b.k * 1.6), r = 5 - u * 2.6;
      const cx = x + b.dir * (2 + i * Math.cos(b.droop)), cy = y0 + 4 + i * Math.sin(b.droop) + wave, c = Math.floor(i / 6) % 2 ? 0xfff6e2 : 0xf0702c, steep = Math.sin(b.droop);
      px(g, cx - r * steep, cy - r * (1 - steep) - 0.5, Math.max(1, Math.round(r * 2 * steep)), Math.max(2, Math.round(r * 2 * (1 - steep)) + 1), c);
      if (steep < 0.7) { px(g, cx, cy + r * (1 - steep) - 1, 1, 2, i % 12 < 6 ? 0xb84a22 : 0xcfc4b4); px(g, cx, cy - r * (1 - steep) - 0.5, 1, 1, 0xffc89a); }
    }
    px(g, x + b.dir, y0 - 1, 2, 10, INK);
  }

  private paintFront(t: number, tt: number): void {
    const g = this.front.clear();
    // Your cat has the best seat in the house.
    const cx = 79, cy = 216, happy = this.joy > 0.3;
    px(g, cx, cy - 1, 17, 2, 0x8f7e6c, 0.7);
    drawCatPose(g, catLookOf(state), cx, cy - (happy && !this.still ? Math.round(Math.abs(Math.sin(t * 10)) * 3) : 0), { pose: 'sit', blink: t % 4.3 < 0.12, happy, mouth: false, step: false, t: tt });
    if (!this.festive) { // a quiet pier: tackle box and a bucket
      px(g, 22, 211, 16, 9, INK); px(g, 23, 212, 14, 7, 0x3c8f7c); px(g, 23, 212, 14, 2, 0x8fd8bc); px(g, 29, 213, 3, 2, 0xffd23e); px(g, 27, 209, 7, 2, INK);
      px(g, 5, 203, 12, 11, INK); px(g, 6, 204, 10, 9, 0x4c8fc0); px(g, 6, 204, 3, 9, 0x9ccfe8); px(g, 6, 204, 10, 2, 0x1c4a6c); px(g, 7, 205, 8, 1, 0x7fd8dc);
      return;
    }
    // Judges' table under a tangerine parasol, with paddles for every landing.
    px(g, -8, 206, 54, 15, INK); px(g, -8, 207, 53, 5, 0xfaf2de); px(g, -8, 212, 53, 8, 0xe2603c); for (let x = -5; x < 44; x += 7) px(g, x, 212, 3, 8, 0xfaf2de); px(g, -8, 212, 53, 1, 0xa8362e);
    px(g, 38, 203, 4, 4, INK); px(g, 39, 203, 2, 4, 0x8fd8dc); px(g, 14, 205, 9, 2, 0xffffff); px(g, 15, 205, 6, 1, 0x8f9ab0);
    const up = this.paddles.u < 1.7 ? Math.min(1, this.paddles.u * 7) : Math.max(0, 1 - (this.paddles.u - 1.7) * 5);
    if (up > 0) {
      const c = this.paddles.zone === 'gold' ? 0xffd23e : this.paddles.zone === 'inner' ? 0xfdf6e0 : this.paddles.zone === 'outer' ? 0xe8533f : 0x8a94a4;
      for (const [x, d] of [[38, 0], [10, 1]]) { const y = 206 - Math.round(up * (30 + d * 3)); px(g, x, y + 6, 1, 206 - y - 6, 0x9a6a3c); px(g, x - 5, y - 5, 11, 11, INK); px(g, x - 4, y - 4, 9, 9, c); px(g, x - 4, y - 4, 9, 2, 0xffffff, 0.45); if (this.paddles.zone === 'miss') px(g, x - 2, y, 5, 1, INK); else { px(g, x - 1, y - 2, 3, 5, INK, 0.75); px(g, x - 2, y - 1, 5, 3, INK, 0.75); } }
    }
  }
}
