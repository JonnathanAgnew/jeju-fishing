// The Jeju reef: bright emerald shallows over hexagonal basalt columns, gamtae kelp, red sea fans and
// pink coralline crust, with Seongsan Ilchulbong on the horizon. Big layers are painted once into
// textures; Reef moves what lives (light shafts, caustics, kelp, fish, bubbles, the surface).
import Phaser from 'phaser';
import { REEF } from '../../config/reefData';
import { COLUMNS, topAt } from '../../systems/ReefDive';
import { bayer, lerpRGB, rgb, type RGB } from '../art';
import { clamp01, hash, Px, texture } from '../hallabong/px';

const VW = 480, VH = 270, W = REEF.width, H = REEF.height, SEA = REEF.water, C = REEF.column;
const num = (c: RGB) => (c[0] << 16) | (c[1] << 8) | c[2];
export const mixHex = (a: number, b: number, t: number) => num(lerpRGB(rgb(a), rgb(b), clamp01(t)));
const noise = (x: number, seed: number) => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return hash(i, seed) * (1 - u) + hash(i + 1, seed) * u; };

// Water by depth: sunlit mint, emerald, turquoise, then a clear teal blue. Never the fishing trip's indigo.
const WATER = [0xa6f3d6, 0x62e0c4, 0x35c9ba, 0x1fb0b4, 0x158fa4, 0x10718f, 0x0e5a7c];
export function waterAt(y: number): number {
  const t = clamp01((y - SEA) / (H - SEA)) ** 0.82 * (WATER.length - 1), i = Math.min(WATER.length - 2, Math.floor(t));
  return mixHex(WATER[i], WATER[i + 1], t - i);
}

// ---------------------------------------------------------------- painted layers

const BACK_W = VW + 16;
/** Sky, Seongsan, the open sea, then the water itself seen side on. */
function paintBack(): Px {
  const p = new Px(BACK_W, H);
  const SKY = [0x55b7e8, 0x86d0ef, 0xb9e6f2, 0xe6f6ee], HOR = 66;
  for (let y = 0; y < SEA; y++) for (let x = 0; x < BACK_W; x++) {
    if (y < HOR) {
      const f = (y / HOR) * 11, k = Math.floor(f) + (f % 1 > bayer(x, y) ? 1 : 0), t = (k / 11) * (SKY.length - 1), i = Math.min(SKY.length - 2, Math.floor(t));
      p.set(x, y, mixHex(SKY[i], SKY[i + 1], t - i));
    } else {
      const k = (y - HOR) / (SEA - HOR), glint = hash(Math.floor((x + y * 3) / (3 + k * 9)), y) > 0.8;
      p.set(x, y, glint ? 0xc8f6ee : mixHex(0x3f9fc8, 0x35c4bc, k + (bayer(x, y) - 0.5) * 0.4));
    }
  }
  const cloud = (cx: number, base: number, lumps: [number, number][]) => {
    for (let x = cx - 60; x < cx + 60; x++) for (let y = 0; y <= base; y++) {
      let d = 9;
      for (const [dx, r] of lumps) d = Math.min(d, Math.hypot(x - cx - dx, (y - base + r * 0.3) * 1.35) / r);
      if (d <= 1) p.set(x, y, d > 0.78 || base - y > 10 ? 0xffffff : base - y > 4 ? 0xeef9fa : 0xcfe9f0);
    }
  };
  cloud(128, 34, [[-26, 9], [-10, 15], [8, 18], [26, 11]]);
  cloud(300, 24, [[-20, 6], [-6, 10], [9, 8], [20, 5]]);
  // Seongsan Ilchulbong: a steep tuff crown with a ragged rim, on its low green neck of land.
  const crown = (x: number) => {
    const d = (x - 398) / 52;
    if (Math.abs(d) > 1) return Math.max(0, 5 - Math.abs(x - 330) / 14) + (x > 440 ? Math.max(0, 3 - (x - 440) / 12) : 0);
    return Math.min(1, (1 - Math.abs(d)) * 3.1) * (29 + (noise(x / 3.2, 5) - 0.5) * 9) + 2;
  };
  for (let x = 250; x < BACK_W; x++) {
    const k = Math.round(crown(x)), lit = crown(x - 3) < crown(x + 3);
    for (let i = 0; i < k; i++) {
      const y = HOR - i, gully = noise(x / 2.4, 9) > 0.62, green = i < 7 + noise(x / 6, 3) * 8 || i > k - 3;
      p.set(x, y, green ? (gully ? 0x5b9c84 : lit ? 0x8cc894 : 0x6fb08c) : gully ? 0x6c8d98 : lit ? 0xb9c4b4 : 0x8fa9aa);
    }
    if (k) p.set(x, HOR + 1, 0x4a8ea4);
  }
  // Under water: gradient in dithered bands.
  for (let y = SEA; y < H; y++) for (let x = 0; x < BACK_W; x++) p.set(x, y, waterAt(SEA + Math.floor((y - SEA) / 7 + bayer(x, y)) * 7));
  return p;
}

/** Distant column clusters, fading into the water. */
function paintFar(): Px {
  const w = 720, p = new Px(w, H);
  const range = (base: (x: number) => number, step: number, seed: number, haze: number) => {
    const tops = Array.from({ length: Math.ceil(w / step) + 1 }, (_, i) => Math.round(base((i + 0.5) * step) + (hash(i, seed) - 0.5) * 9));
    for (let x = 0; x < w; x++) {
      const i = Math.floor(x / step), top = tops[i], f = (x % step) / step;
      for (let y = top; y < H; y++) {
        const rock = f < 0.3 ? 0x3f6f7a : f < 0.8 ? 0x2c5a68 : 0x1f4a5a, w0 = waterAt(y - 14), fade = haze + clamp01((y - top) / 200) * (0.97 - haze);
        p.set(x, y, mixHex(y - top < 2 ? 0x86d0bc : rock, w0, fade));
      }
      // Weed on the crests, so they read as reef.
      const tuft = noise(x / 4, seed) * noise(x / 23, seed + 3) * 26;
      for (let k = 1; k < tuft; k++) if ((x + Math.round(Math.sin(k * 0.5 + i) * 1.2)) % 3 !== 0) p.set(x, top - k, mixHex(0x2f7a62, waterAt(top - k), haze + 0.06));
    }
  };
  range((x) => 250 + Math.sin(x / 62) * 34 + Math.sin(x / 21) * 9 + x * 0.14, 7, 21, 0.76);
  range((x) => 336 + Math.sin(x / 80 + 2) * 56 + Math.sin(x / 33) * 13 + x * 0.12, 11, 33, 0.58);
  return p;
}

/** The reef you can touch: columns with lit caps and cooling joints, pillow lava in the gully. */
function paintReef(): Px {
  const p = new Px(W, H);
  const LIT = 0x8c9da0, FACE = 0x4d5a68, SHADE = 0x2f3848, DEEP = 0x1c2434, CAP = 0xaebcb4;
  const col = (x0: number, w: number, top: number, id: number, back: boolean) => {
    const cap = back ? 3 : 4, tone = (hash(id, 4) - 0.5) * 0.34;
    let joint = top + 12 + Math.floor(hash(id, 1) * 16);
    for (let y = top - cap; y < H; y++) {
      if (y >= joint) joint += 9 + Math.floor(hash(id, joint) * 19);
      const d = y - top, sun = clamp01(1 - (y - SEA) / 420);
      for (let i = 0; i < w; i++) {
        const f = i / (w - 1);
        let c: number;
        if (d < 0) { // hexagonal cap
          const inset = (d === -cap ? 0.24 : d === -cap + 1 ? 0.12 : 0) ;
          if (f < inset || f > 1 - inset) continue;
          c = mixHex(CAP, FACE, hash(x0 + i, y) > 0.8 ? 0.5 : 0.08);
        } else {
          c = f < 0.3 ? LIT : f < 0.72 ? FACE : SHADE;
          if (f < 0.3) c = mixHex(LIT, FACE, clamp01(d / 90) * 0.75);
          if (i === 0 || i === w - 1) c = DEEP;
          else if (d === 0) c = 0xc7d2c4;
          
          if (hash(x0 + i * 3, y * 7) > 0.93) c = mixHex(c, DEEP, 0.55); // gas pores
          c = mixHex(c, tone > 0 ? 0xffffff : 0x000814, Math.abs(tone));
          c = mixHex(c, DEEP, clamp01(d / 170) * 0.5);
          if (y === joint) c = 0x121a2a; else if (y === joint + 1 && f < 0.72 && i) c = mixHex(c, 0xcfe2da, 0.42); else if (y === joint + 2 && f < 0.3 && i) c = mixHex(c, 0xcfe2da, 0.2);
          if (d > 26 && noise((x0 + i) / 7, 70) * noise(y / 15, 71 + (id % 7)) > 0.5) c = mixHex(c, hash(x0 + i, y) > 0.5 ? 0xb8567e : 0x6f9a72, 0.42);
        }
        // Living crust: pink coralline on sunny rock, green turf, both thinning downwards.
        const n = noise((x0 + i) / 5 + id, 40) + noise(y / 6, 41 + (id % 5));
        if (!back && d < 26 && n > 1.28 + d * 0.012 && hash(x0 + i, y + 90) > 0.24) c = mixHex(c, n > 1.5 ? 0xf08fae : 0xc65f8c, 0.75);
        else if (d < 3 && noise((x0 + i) / 9, 44) > 0.6 && hash(x0 + i, y) > 0.35) c = mixHex(c, 0x8fd07a, 0.7);
        c = mixHex(c, waterAt(y), (back ? 0.42 : 0.14) + (1 - sun) * 0.2);
        p.set(x0 + i, y, c);
      }
    }
  };
  // A back row peeks up behind, then the row the diver touches.
  for (let i = -1; i < COLUMNS.length; i++) { const a = COLUMNS[Math.max(0, i)], b = COLUMNS[Math.min(COLUMNS.length - 1, i + 1)]; col(i * C + 6, C, Math.max(a, b) - 8 - Math.floor(hash(i, 60) * 9), i + 300, true); }
  COLUMNS.forEach((top, i) => col(i * C, C, top, i, false));
  // Ropy pillow lava banked over the lower columns.
  const pillow = (cx: number, cy: number, rx: number, ry: number) => {
    for (let y = -ry; y <= ry; y++) for (let x = -rx; x <= rx; x++) {
      const r = (x / rx) ** 2 + (y / ry) ** 2;
      if (r > 1) continue;
      const l = -x / rx * 0.55 - y / ry * 0.95, crease = Math.abs(Math.sin((x + y * 0.6) * 0.55 + cx)) < 0.13 && r < 0.8;
      let c = r > 0.84 ? DEEP : crease ? 0x2a3444 : l > 0.62 ? 0x9aaaa8 : l > 0.2 ? 0x62717a : l > -0.35 ? 0x434f5e : 0x2b3444;
      if (l > 0.5 && hash(cx + x, cy + y) > 0.72) c = 0xd77f9f;
      p.set(cx + x, cy + y, mixHex(c, waterAt(cy + y), 0.24));
    }
  };
  for (const [x0, x1, off, step] of [[66, 236, 30, 25], [262, 430, 26, 24], [560, 762, 12, 26], [552, 770, 27, 23], [792, 852, 30, 22]]) {
    for (let x = x0, k = 0; x < x1; x += step * (0.8 + hash(x, 3) * 0.45), k++) { const cx = Math.round(x), top = Math.max(topAt(cx - 9), topAt(cx), topAt(cx + 9)); pillow(cx, top + off + Math.floor(hash(k, x0) * 6), 13 + Math.floor(hash(k, 8) * 5), 8 + Math.floor(hash(k, 9) * 4)); }
  }
  // Soft corals and small residents on the rock.
  const tuft = (x: number, y: number, c: number, hi: number) => {
    for (let i = 0; i < 26; i++) { const a = -Math.PI * hash(i, x), r = 2 + hash(x, i) * 6; p.set(x + Math.cos(a) * r, y + Math.sin(a) * r, i % 3 ? c : hi); }
    p.rect(x - 1, y - 3, 2, 4, 0xf6d9d0);
  };
  for (const [x, c, hi] of [[92, 0xf2a43c, 0xffd98a], [150, 0xe86a8f, 0xffc0cf], [222, 0xf2a43c, 0xffd98a], [288, 0xb77be0, 0xe6c8ff], [392, 0xe86a8f, 0xffc0cf], [486, 0xf2a43c, 0xffd98a], [580, 0xb77be0, 0xe6c8ff], [692, 0xe86a8f, 0xffc0cf], [742, 0xf2a43c, 0xffd98a], [822, 0xe86a8f, 0xffc0cf]]) tuft(x, topAt(x) - 3, c, hi);
  const star = (x: number, y: number, c: number) => { for (let k = 0; k < 5; k++) for (let r = 0; r < 4; r++) { const a = -Math.PI / 2 + (k * Math.PI * 2) / 5; p.set(x + Math.cos(a) * r, y + Math.sin(a) * r, r < 1 ? 0xffd0a0 : c); } };
  star(200, topAt(200) + 9, 0xf0683c); star(418, topAt(418) + 12, 0x4c7df0); star(640, topAt(640) + 10, 0xf0683c); star(842, topAt(842) + 9, 0xf0683c);
  return p;
}

// ---------------------------------------------------------------- plants

const KELP = { w: 72, h: 96, frames: 12 };
/** Gamtae: a holdfast, a short stalk, then long ruffled blades streaming up and folding over in the surge. */
function paintKelp(v: number, frame: number): Px {
  const { w, h } = KELP, p = new Px(w, h), ph = (frame / KELP.frames) * Math.PI * 2, len = [62, 48, 36][v];
  const dark = 0x3f3a18, base = [0x8f7a26, 0x74792a, 0xa2742a][v], lit = [0xd9bd52, 0xb9c25a, 0xe8b45c][v];
  const cx = 36, by = h - 1, n = [7, 6, 6][v], stalk = [12, 9, 7][v];
  const sway = (up: number, id: number) => Math.sin(ph - up * 0.055 - id * 0.35) * (up / 30) ** 1.35 * 4.2;
  const blade = (id: number, spread: number, L: number, back: boolean) => {
    let px = cx, py = by - stalk;
    for (let s = 0; s < L; s += 0.4) {
      const f = s / L, up = s * (1 - 0.1 * Math.abs(spread) * f * f), x = cx + spread * (4 + s * 0.17) * f ** 0.7 + sway(s, id) + spread * f ** 4 * 3, y = by - stalk - up + f ** 6 * L * 0.05;
      const tx = x - px, ty = y - py, m = Math.hypot(tx, ty) || 1, nx = -ty / m, ny = tx / m;
      px = x; py = y;
      const r = (back ? 2.6 : 3.1) * Math.sin(Math.PI * Math.min(1, 0.1 + f * 0.9)) ** 0.6, wave = Math.sin(s * 0.62 + id * 2.1 - ph) * 0.9;
      for (let k = -r; k <= r; k += 0.5) {
        const e = k / Math.max(0.8, r), fold = Math.sin(s * 0.62 + id * 2.1 + e * 1.3);
        const c = Math.abs(e) > 0.84 ? dark : Math.abs(k) < 0.4 ? mixHex(base, dark, 0.45) : fold > 0.45 ? lit : fold < -0.65 ? mixHex(base, dark, 0.35) : base;
        p.set(x + nx * k + wave * Math.abs(e) * 0.8, y + ny * k, back ? mixHex(c, 0x1f6a60, 0.45) : c);
      }
    }
  };
  for (let i = 0; i < n; i += 2) blade(i + 11, ((i + 0.6) / (n - 1)) * 2.4 - 1.2, L0(len, i + 3) * 0.95, true);
  for (let up = 0; up <= stalk; up++) { p.rect(cx - 2, by - up, 5, 1, dark); p.rect(cx - 1, by - up, 3, 1, up % 4 ? base : lit); }
  for (const i of [0, n - 1, 1, n - 2, 2, n - 3, 3].slice(0, n)) blade(i, (i / (n - 1)) * 2.6 - 1.3, L0(len, i), false);
  p.rect(cx - 6, by - 1, 13, 2, dark); p.rect(cx - 4, by - 2, 9, 1, base);
  return p;
}
const L0 = (len: number, i: number) => len * (0.72 + 0.28 * Math.sin((i * 2.4) + 1));

const FAN = { w: 48, h: 42, frames: 8 };
/** A red sea fan: flat branching lace, leaning with the surge. */
function paintFan(frame: number): Px {
  const p = new Px(FAN.w, FAN.h), ph = (frame / FAN.frames) * Math.PI * 2;
  const branch = (x: number, y: number, a: number, len: number, depth: number, id: number) => {
    for (let s = 0; s < len; s++) {
      const up = FAN.h - y, lean = Math.sin(ph - up * 0.05) * up * 0.055;
      x += Math.cos(a); y += Math.sin(a);
      const c = depth < 1 ? 0xa8203c : (Math.round(x) + Math.round(y)) % 3 === 0 ? 0xffa08a : a < -1.57 ? 0xf0524e : 0xd43248;
      p.set(x + lean, y, c); if (depth < 2) p.set(x + lean + 1, y, 0x8a1a38);
    }
    if (depth > 5) return;
    const n = depth < 2 ? 3 : 2;
    for (let k = 0; k < n; k++) branch(x, y, a + (k - (n - 1) / 2) * (0.56 - depth * 0.035) + (hash(id, k) - 0.5) * 0.22 + (-1.57 - a) * 0.08, len * (0.7 + hash(k, id) * 0.16), depth + 1, id * 3 + k + 1);
  };
  branch(24, FAN.h - 1, -Math.PI / 2, 8, 0, 1);
  return p;
}

// ---------------------------------------------------------------- light, fish, float

/** One slanting shaft of sun, soft at the edges, in dithered steps. */
function paintShaft(): Px {
  const w = 150, h = 380, p = new Px(w, h);
  for (let y = 0; y < h; y++) {
    const c = 34 + y * 0.2, r = 13 + y * 0.075, fade = (1 - y / h) ** 1.25 * Math.min(1, y / 10);
    for (let x = 0; x < w; x++) {
      const e = Math.abs(x - c) / r;
      if (e >= 1) continue;
      const v = fade * (1 - e) ** 0.8 * (0.8 + 0.35 * Math.sin((x - c) / r * 9)), k = Math.floor(v * 7 + bayer(x, y)) / 7;
      p.set(x, y, 0xe9ffe2, k * 0.5);
    }
  }
  return p;
}

const FISH: Record<string, { body: number; back: number; fin: number; rows: string[] }> = {
  damsel: { body: 0x3f7cf0, back: 0x2348b8, fin: 0xffd23c, rows: ['....bb...', 'ff.bbbbb.', 'ffaaaaaea', '.faaaaaa.', 'ff..aaa..'] },
  jari: { body: 0xf2c65a, back: 0xb07a34, fin: 0xfff0c0, rows: ['...bbb..', 'f.bbbbb.', 'ffaaaaea', 'f.aaaaa.', '...aa...'] },
  wrasse: { body: 0xff7e4a, back: 0xd8443c, fin: 0xfff0d8, rows: ['...bbbbbb..', 'ffbbbbbbbb.', 'fffffffffea', 'ffaaaaaaaa.', '...aaaa....'] },
};
function paintFish(k: string, flap: number): Px {
  const f = FISH[k], p = new Px(f.rows[0].length + 2, f.rows.length + 2);
  f.rows.forEach((r, y) => [...r].forEach((ch, x) => { if (ch !== '.') p.set(x + 1 + (flap && x < 2 ? 1 : 0), y + 1, ch === 'a' ? f.body : ch === 'b' ? f.back : ch === 'e' ? 0x10202c : f.fin); }));
  p.outline(0x0c4a5c);
  return p;
}

/** The tewak: an orange float with its net bag slung under it. fill 0-3 = how full the bag looks. */
function paintTewak(fill: number): Px {
  const p = new Px(44, 66), cx = 22, cy = 14;
  // Net first: a ring, then a bag that sags as it fills.
  const deep = 26 + fill * 5, wide = 11 + fill * 1.4;
  if (fill) for (let i = 0; i < fill * 7; i++) { const q = 5 + hash(i, 5) * fill * 6, x = cx + (hash(i, 2) - 0.5) * 2 * Math.max(0, wide * Math.min(1, 0.3 + q / 22) - 4), y = 24 + deep - q; const uni = i % 3 === 0; p.ellipse(x, y, 3, 2.4, uni ? 0x2c1d44 : 0x8a5a4a); p.ellipse(x - 0.5, y - 0.7, 1.8, 1.2, uni ? 0x5c3f86 : 0xd29a80); }
  for (let y = 0; y <= deep; y++) {
    const r = wide * Math.sin(Math.PI * (0.28 + 0.72 * (y / deep))) ** 0.55 + 0.5;
    for (let x = -Math.ceil(r); x <= r; x++) if ((x + y + 99) % 5 === 0 || (x - y + 99) % 5 === 0 || Math.abs(Math.abs(x) - r) < 0.8) p.set(cx + x, 24 + y, Math.abs(x) > r - 2 ? 0x1f6b60 : 0xd8f4d8, 0.92);
  }
  for (let x = -12; x <= 12; x++) { const y = 23 + Math.round(Math.sqrt(Math.max(0, 1 - (x / 12.5) ** 2)) * 2); p.rect(cx + x, y, 1, 2, x % 6 < 3 ? 0xfff2d0 : 0xe08a3c); }
  for (let y = -13; y <= 13; y++) for (let x = -14; x <= 14; x++) {
    const r = (x / 14) ** 2 + (y / 12.5) ** 2;
    if (r > 1) continue;
    const l = -x / 14 * 0.6 - y / 12.5;
    p.set(cx + x, cy + y, r > 0.87 ? 0x7c2412 : l > 0.85 ? 0xffe2a6 : l > 0.45 ? 0xffb04a : l > -0.3 ? 0xf47a22 : 0xc84a18);
  }
  p.rect(cx - 7, cy - 9, 5, 2, 0xfff6dc); p.rect(cx - 9, cy - 7, 2, 3, 0xfff6dc);
  for (let x = -13; x <= 13; x++) { const y = cy + Math.round(Math.sqrt(1 - (x / 14) ** 2) * 4); p.set(cx + x, y, 0xfff2d0); p.set(cx + x, y + 1, 0x8a3216); } // rope round the middle
  return p;
}

function paintVignette(): Px {
  const p = new Px(VW / 2 + 8, VH / 2 + 8), cx = p.w / 2, cy = p.h / 2;
  for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) {
    const d = Math.hypot((x - cx) / cx, (y - cy) / cy), k = clamp01((d - 0.52) / 0.72), v = Math.floor(k * 10 + bayer(x, y)) / 10;
    p.set(x, y, 0x06203a, v);
  }
  return p;
}

// ---------------------------------------------------------------- the living reef

interface School { img: Phaser.GameObjects.Image[]; kind: string; cx: number; cy: number; rx: number; ry: number; w: number; ph: number; off: { x: number; y: number; dx: number; dy: number }[]; }
interface Drop { x: number; y: number; vx: number; vy: number; s: number; }
interface Bubble { x: number; y: number; r: number; v: number; ph: number; }

export class Reef {
  readonly tewak: Phaser.GameObjects.Image;
  readonly vignette: Phaser.GameObjects.Image;
  private rope: Phaser.GameObjects.Graphics;
  private light: Phaser.GameObjects.Graphics;
  private top: Phaser.GameObjects.Graphics;
  private bub: Phaser.GameObjects.Graphics;
  private shafts: { img: Phaser.GameObjects.Image; x: number; ph: number }[] = [];
  private kelp: { img: Phaser.GameObjects.Image; v: number; ph: number }[] = [];
  private fans: { img: Phaser.GameObjects.Image; ph: number }[] = [];
  private schools: School[] = [];
  private bubbles: Bubble[] = [];
  private drops: Drop[] = [];
  private foam: { x: number; u: number }[] = [];
  private fill = 0;
  /** Painted scenery the 3D set replaces; everything else is part of the dive. */
  readonly scenery: Phaser.GameObjects.GameObject[] = [];
  /** While the 3D set is up, the light on the rock and the water's body come from there. */
  in3d = false;
  private tx = REEF.startX - 40;

  constructor(private scene: Phaser.Scene) {
    const add = scene.add, had = new Set(scene.children.list);
    add.image(-8, 0, texture(scene, 'reef-back', paintBack)).setOrigin(0).setScrollFactor(0, 1).setDepth(-10);
    add.image(-6, 0, texture(scene, 'reef-far', paintFar)).setOrigin(0).setScrollFactor(0.5, 0.86).setDepth(-8);
    texture(scene, 'reef-shaft', paintShaft);
    [40, 190, 300, 470, 610, 730].forEach((x, i) => this.shafts.push({ img: add.image(x, SEA, 'reef-shaft').setOrigin(0).setScrollFactor(0.8, 1).setBlendMode(Phaser.BlendModes.ADD).setDepth(i % 3 === 1 ? 19 : -6), x, ph: i * 1.9 }));
    for (let v = 0; v < 3; v++) for (let f = 0; f < KELP.frames; f++) texture(scene, `reef-kelp-${v}-${f}`, () => paintKelp(v, f));
    for (let f = 0; f < FAN.frames; f++) texture(scene, `reef-fan-${f}`, () => paintFan(f));
    // Kelp forests where the sun reaches, thinning on the way down. Half stand behind the front columns.
    for (const [x, v, d] of [[14, 0, 4], [30, 1, 6], [46, 2, 6], [74, 0, 3], [97, 1, 3], [128, 2, 3], [171, 0, 3], [214, 1, 3], [231, 0, 3], [275, 2, 3], [300, 0, 3], [366, 1, 3], [425, 0, 3], [447, 2, 3], [470, 1, 3], [497, 0, 3], [585, 2, 3], [668, 1, 3], [756, 2, 3], [806, 0, 3], [836, 1, 3], [868, 0, 4], [888, 2, 6]] as const) {
      this.kelp.push({ img: add.image(x, topAt(x) + 2, `reef-kelp-${v}-0`).setOrigin(0.5, 1).setDepth(d).setFlipX(x % 2 === 0).setTint(mixHex(0xffffff, 0x7cc4c8, clamp01((topAt(x) - 200) / 380))), v, ph: x * 0.021 });
    }
    add.image(0, 0, texture(scene, 'reef-rock', paintReef)).setOrigin(0).setDepth(5);
    for (const [x, d] of [[118, 6], [262, 4], [345, 6], [520, 4], [560, 6], [628, 6], [722, 6], [800, 4]]) this.fans.push({ img: add.image(x, topAt(x) + 2, 'reef-fan-0').setOrigin(0.5, 1).setDepth(d).setFlipX(x % 4 === 0).setTint(mixHex(0xffffff, 0x8cc0d0, clamp01((topAt(x) - 240) / 420))), ph: x });
    this.scenery.push(...scene.children.list.filter((o) => !had.has(o)));
    this.light = add.graphics().setDepth(7).setBlendMode(Phaser.BlendModes.ADD);
    this.rope = add.graphics().setDepth(12);
    this.bub = add.graphics().setDepth(18);
    for (let i = 0; i < 4; i++) texture(scene, `reef-tewak-${i}`, () => paintTewak(i));
    this.tewak = add.image(this.tx, SEA, 'reef-tewak-0').setOrigin(0.5, 14 / 66).setDepth(20);
    this.top = add.graphics().setDepth(21);
    this.vignette = add.image(-8, -8, texture(scene, 'reef-vignette', paintVignette)).setOrigin(0).setScale(2).setScrollFactor(0).setDepth(40).setAlpha(0);
    for (const k of Object.keys(FISH)) for (const f of [0, 1]) texture(scene, `reef-fish-${k}-${f}`, () => paintFish(k, f));
    const school = (kind: string, n: number, cx: number, cy: number, rx: number, ry: number, secs: number, spread: number) => {
      const s: School = { kind, cx, cy, rx, ry, w: (Math.PI * 2) / secs, ph: cx, img: [], off: [] };
      for (let i = 0; i < n; i++) { s.img.push(add.image(cx, cy, `reef-fish-${kind}-0`).setDepth(i % 3 ? 2 : 9).setTint(mixHex(0xffffff, 0x9adfdc, clamp01((cy - 160) / 420)))); s.off.push({ x: (hash(i, cx) - 0.5) * spread, y: (hash(cx, i) - 0.5) * spread * 0.6, dx: 0, dy: 0 }); }
      this.schools.push(s);
    };
    school('jari', 11, 250, 160, 150, 18, 34, 62); school('damsel', 7, 380, 290, 70, 20, 26, 44); school('wrasse', 2, 150, 200, 60, 10, 19, 40);
    school('damsel', 6, 660, 380, 80, 40, 30, 40); school('wrasse', 3, 640, 470, 70, 10, 23, 60); school('jari', 8, 700, 230, 120, 26, 38, 54);
  }

  /** The plants' art and places, for the 3D set. */
  flora(): { kelp: HTMLCanvasElement[]; fan: HTMLCanvasElement; plants: { art: number; x: number; y: number; d: number; flip: boolean }[]; fans: { art: number; x: number; y: number; d: number; flip: boolean }[] } {
    const art = (key: string) => this.scene.textures.get(key).getSourceImage() as HTMLCanvasElement;
    const spot = (o: { img: Phaser.GameObjects.Image; v?: number }) => ({ art: o.v ?? 0, x: o.img.x, y: o.img.y, d: o.img.depth, flip: o.img.flipX });
    return { kelp: [0, 1, 2].map((v) => art(`reef-kelp-${v}-0`)), fan: art('reef-fan-0'), plants: this.kelp.map(spot), fans: this.fans.map(spot) };
  }

  /** Seen from the diver: puff n bubbles out here. */
  puff(x: number, y: number, n: number): void { for (let i = 0; i < n; i++) this.bubbles.push({ x: x + (Math.random() - 0.5) * 5, y: y - Math.random() * 6, r: Math.random() < 0.3 ? 2 : 1, v: 26 + Math.random() * 26, ph: Math.random() * 6 }); }
  /** Someone breaks the surface: a crown of n drops, a spreading ring of foam and a puff of breath. */
  splash(x: number, n: number): void {
    this.foam.push({ x, u: 0 });
    for (let i = 0; i < n; i++) { const a = (i / (n - 1) - 0.5) * 2; this.drops.push({ x: x + a * 12, y: SEA, vx: a * 62 + (Math.random() - 0.5) * 22, vy: -(80 + Math.random() * 95) * (1.1 - Math.abs(a) * 0.4), s: Math.random() < 0.45 ? 3 : 2 }); }
  }
  setFill(n: number): void { const f = n ? Math.min(3, 1 + Math.floor((n - 1) / 3)) : 0; if (f !== this.fill) { this.fill = f; this.tewak.setTexture(`reef-tewak-${f}`); } }
  /** Height of the swell at x. */
  swell(x: number, t: number): number { return Math.sin(x * 0.045 + t * 1.5) * 1.6 + Math.sin(x * 0.11 - t * 2.1) * 0.8; }

  update(t: number, dt: number, d: { x: number; y: number }, atSurface: boolean, still: boolean): void {
    const cam = this.scene.cameras.main, sx = cam.scrollX, sy = cam.scrollY, clock = still ? 0 : t;
    for (const s of this.shafts) s.img.setAlpha(0.62 + 0.38 * Math.sin(clock * 0.5 + s.ph)).setX(s.x + Math.sin(clock * 0.16 + s.ph) * 9);
    for (const k of this.kelp) if (Math.abs(k.img.x - sx - 240) < 290) k.img.setTexture(`reef-kelp-${k.v}-${Math.floor(((clock * 0.24 + k.ph) % 1) * KELP.frames)}`);
    for (const f of this.fans) if (Math.abs(f.img.x - sx - 240) < 290) f.img.setTexture(`reef-fan-${Math.floor(((clock * 0.2 + f.ph * 0.013) % 1) * FAN.frames)}`);

    // The float drifts along over the diver on its line.
    const want = atSurface ? this.tx : d.x - 26;
    this.tx += (Math.max(24, Math.min(W - 24, want)) - this.tx) * Math.min(1, dt * 0.9);
    this.tewak.setPosition(Math.round(this.tx), Math.round((SEA - 2 + this.swell(this.tx, t)) * 2) / 2).setAngle(still ? 0 : Math.round(Math.sin(t * 1.3) * 3));
    const g = this.rope.clear(), ax = this.tx, ay = SEA + 20, slack = Math.min(20, Math.hypot(d.x - ax, d.y - ay) * 0.09), n = Math.ceil(Math.hypot(d.x - ax, d.y - ay) / 1.4);
    if (!atSurface) for (let i = 0; i <= n; i++) { const k = i / n, y = ay + (d.y - ay) * k; if (y > sy - 4 && y < sy + VH + 4) g.fillStyle(i % 6 < 3 ? 0xfff2cc : 0xf0a24c, 0.8).fillRect(Math.round(ax + (d.x - ax) * k + Math.sin(k * Math.PI) * slack * Math.sin(t * 0.7 + k * 3)), Math.round(y), 1, 1); }

    this.drawCaustics(clock, sx, sy);
    this.drawSurface(t, sx, sy);
    this.drawSplash(dt);

    for (const s of this.schools) {
      const a = s.ph + t * s.w, lx = s.cx + Math.sin(a) * s.rx, ly = s.cy + Math.sin(a * 2.3) * s.ry, right = Math.cos(a) > 0;
      if (Math.abs(lx - sx - 240) > 330 || Math.abs(ly - sy - 135) > 220) { for (const i of s.img) i.setVisible(false); continue; }
      s.img.forEach((im, i) => {
        const o = s.off[i], x = lx + o.x, y = Math.min(topAt(lx + o.x) - 8, ly + o.y + Math.sin(t * 1.4 + i) * 2), ddx = x + o.dx - d.x, ddy = y + o.dy - d.y, dist = Math.hypot(ddx, ddy) || 1;
        const shy = dist < 46 ? (46 - dist) * 5 : 0; // they part around the diver
        o.dx += ((ddx / dist) * shy - o.dx * 1.4) * dt; o.dy += ((ddy / dist) * shy - o.dy * 1.4) * dt;
        im.setVisible(true).setPosition(Math.round(x + o.dx), Math.round(y + o.dy)).setFlipX(!right).setTexture(`reef-fish-${s.kind}-${Math.floor(t * 5 + i) % 2}`);
      });
    }

    const b = this.bub.clear();
    if (Math.random() < dt * 0.9) { const x = sx + Math.random() * VW; this.puff(x, topAt(x) - 2, 1 + Math.floor(Math.random() * 3)); }
    for (const q of this.bubbles) {
      q.y -= q.v * dt; q.ph += dt * 5;
      const x = Math.round(q.x + Math.sin(q.ph) * 2), y = Math.round(q.y);
      if (q.r > 1) { b.fillStyle(0xd8fff4, 0.8).fillRect(x, y - 1, 2, 1).fillRect(x - 1, y, 1, 2).fillRect(x + 2, y, 1, 2).fillRect(x, y + 2, 2, 1); b.fillStyle(0xffffff, 1).fillRect(x, y, 1, 1); } else b.fillStyle(0xe6fff8, 0.85).fillRect(x, y, 1, 1);
    }
    this.bubbles = this.bubbles.filter((q) => q.y > SEA + 2);
    for (let i = 0; i < 26; i++) { // drifting plankton, wrapped to the view
      const x = (hash(i, 1) * 600 + t * (2 + hash(i, 2) * 4) - sx * 1.15) % 500, y = (hash(i, 3) * 500 + t * 3 - sy * 1.1) % 290;
      const wy = sy + (y < 0 ? y + 290 : y);
      if (wy > SEA + 8) b.fillStyle(0xf2fff0, 0.35).fillRect(Math.round(sx + (x < 0 ? x + 500 : x)), Math.round(wy), 1, 1);
    }
  }

  /** Sunlight through the ripples, sliding over the tops and down the faces of the columns. */
  private drawCaustics(t: number, sx: number, sy: number): void {
    const g = this.light.clear();
    if (this.in3d) return;
    for (let i = Math.max(0, Math.floor(sx / C)); i <= Math.min(COLUMNS.length - 1, (sx + VW) / C); i++) {
      const top = COLUMNS[i];
      if (top > sy + VH) continue;
      const sun = clamp01(1.1 - (top - SEA) / 430);
      for (let y = top - 3; y < Math.min(top + 54, sy + VH); y += 3) {
        if (y < sy - 3) continue;
        const fade = sun * (1 - (y - top) / 60);
        for (let k = 0; k < 3; k++) {
          const x = i * C + k * 4, v = Math.sin(x * 0.11 + t * 1.1 + Math.sin(y * 0.09 + t * 0.7) * 1.7) + Math.sin(y * 0.16 - x * 0.05 - t * 0.9 + Math.sin(x * 0.07) * 2);
          if (Math.abs(v) < 0.2) g.fillStyle(0xd6ffc8, 0.42 * fade).fillRect(x, y, 4, Math.abs(v) < 0.09 ? 2 : 1);
        }
      }
    }
  }

  private drawSplash(dt: number): void {
    const g = this.top;
    for (const f of this.foam) {
      f.u += dt * 1.3;
      const w = 12 + f.u * 34, a = Math.max(0, 1 - f.u);
      for (let i = -w; i < w; i += 3) if (Math.abs(i) > w * 0.55 || f.u < 0.35) g.fillStyle(0xffffff, a).fillRect(Math.round(f.x + i), SEA - 1 + Math.round(Math.sin(i * 1.7)), 3, 2);
      for (let i = 0; i < 6; i++) { // the whistled breath, drifting off
        const k = f.u - 0.12 - i * 0.05;
        if (k > 0 && k < 0.7) g.fillStyle(0xffffff, 0.75 * (1 - k / 0.7)).fillRect(Math.round(f.x + 11 + k * (34 + i * 5)), Math.round(SEA - 17 - k * 14 - (i % 3) * 3), 2 + Math.round(k * 5), 2);
      }
    }
    this.foam = this.foam.filter((f) => f.u < 1);
    for (const q of this.drops) {
      q.vy += 270 * dt; q.x += q.vx * dt; q.y += q.vy * dt;
      g.fillStyle(q.s > 2 ? 0xffffff : 0xd2fff2, 1).fillRect(Math.round(q.x), Math.round(q.y), q.s - 1, q.s);
    }
    this.drops = this.drops.filter((q) => q.y <= SEA + 1);
  }

  private drawSurface(t: number, sx: number, sy: number): void {
    const g = this.top.clear();
    if (sy > SEA + 40) return;
    for (let x = Math.floor(sx / 2) * 2 - 6; x < sx + VW + 6; x += 2) {
      const y = SEA + Math.round(this.swell(x, t));
      g.fillStyle(0xfaffee, 0.95).fillRect(x, y, 2, 1);
      g.fillStyle(0xb8fbe2, 0.75).fillRect(x, y + 1, 2, 2);
      g.fillStyle(0x35c4bc, 1).fillRect(x, SEA - 4, 2, Math.max(0, y - SEA + 4)); // the near face of the swell
      const v = Math.sin(x * 0.09 + t * 1.3) + Math.sin(x * 0.031 - t * 0.8);
      if (v > 0.5) g.fillStyle(0xffffff, 0.5).fillRect(x, y + 4 + Math.round(v * 2), 2, 1); // ceiling glints
      if (v < -0.9) g.fillStyle(0xeafff4, 0.35).fillRect(x, y + 9 + Math.round(v * 2), 2, 1);
    }
  }
}
