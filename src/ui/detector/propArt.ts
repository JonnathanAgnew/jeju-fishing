// Things standing on the beach and the boardwalk, painted once each: palms, sea grapes, umbrellas, the
// lifeguard towers, the volleyball net, coral rocks and so on. Every sprite's feet are at its origin.
import type Phaser from 'phaser';
import type { PropKind } from '../../config/detectorData';
import { bayer } from '../art';
import { mix } from '../avatar/color';
import { hash, Px, texture } from '../hallabong/px';
import { addHiResTexture, SPRITE_DENSITY } from '../hires';
import { BEACH_PEOPLE } from '../people/cast';
import { STAND } from '../people/person';
import { personCanvas } from '../people/sprites';

const INK = 0x1a1830;
/** Four tones for painted things: shade leans to dusty violet, so pastels stay pastel. */
export const soft = (c: number): [number, number, number, number] => [mix(c, 0x5a4a86, 0.52), mix(c, 0x7d5f9c, 0.27), c, mix(c, 0xffffff, 0.45)];
export const PASTEL = { pink: 0xff9fbc, aqua: 0x6fd3d6, lemon: 0xffdf7a, lilac: 0xbfa6ee, mint: 0x9be6c6, coral: 0xff8a70, cream: 0xfff6e2 };

/** A sprite and where its feet are inside it. */
interface Art { key: string; ox: number; oy: number; }
const cached = (scene: Phaser.Scene, key: string, ox: number, oy: number, paint: () => Px): Art => ({ key: texture(scene, `beach-${key}`, paint), ox, oy });

const line = (p: Px, x0: number, y0: number, x1: number, y1: number, c: number, w = 1) => {
  const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
  for (let i = 0; i <= n; i++) p.rect(Math.round(x0 + ((x1 - x0) * i) / n), Math.round(y0 + ((y1 - y0) * i) / n), w, w, c);
};

// ------------------------------------------------------------------ plants

const LEANS = [7, -6, 3, -9, 10];
/** How far a palm's crown sits from its foot. */
export const palmTop = (v: number): { x: number; y: number } => ({ x: LEANS[v % 5], y: -62 - (v % 3) * 5 });

function trunk(scene: Phaser.Scene, v: number): Art {
  return cached(scene, `trunk-${v % 15}`, 16, 78, () => {
    const p = new Px(33, 82), top = palmTop(v), n = -top.y;
    for (let i = 0; i <= n; i++) {
      const k = i / n, cx = 16 + top.x * k ** 1.7, w = i < 5 ? 4 - i * 0.3 : 2.6 - k * 0.8, ring = (i + 2) % 5 === 0;
      for (let x = -w; x <= w; x++) p.set(cx + x, 78 - i, ring ? 0x7c5a48 : x < -w * 0.2 ? 0xd9b590 : x > w * 0.5 ? 0x8d6a56 : 0xb48d6c);
    }
    p.outline(INK);
    return p;
  });
}

/** Fronds arch out and down, each a spine with leaflets hanging off it. */
export function crown(scene: Phaser.Scene, v: number): Art {
  return cached(scene, `crown-${v % 3}`, 45, 34, () => {
    const p = new Px(90, 74), dark = [0x1f6a4c, 0x2f8a56, 0x55ad5c], lit = [0x2f8a56, 0x62b95e, 0xa8dc72];
    const fronds = [[-1, 26, -9, 26], [1, 27, -8, 27], [-1, 34, 2, 15], [1, 35, 1, 14], [-1, 21, -20, 15], [1, 22, -19, 14], [-1, 12, -25, 8], [1, 9, -26, 7], [-1, 14, 6, 24], [1, 15, 5, 23]];
    fronds.forEach(([side, reach, rise, drop], fi) => {
      const c = fi < 2 || fi > 7 ? dark : lit, len = reach + (hash(fi, v) - 0.5) * 6;
      for (let i = 0; i <= 44; i++) {
        const k = i / 44, x = 45 + side * len * k, y = 34 + rise * Math.sin(k * Math.PI * 0.62) + drop * k * k;
        const leaf = Math.sin(Math.min(1, k * 1.1 + 0.08) * Math.PI) * 7 + 1;
        for (let j = 0; j < leaf; j++) p.set(x - side * j * 0.35, y + j, j < 1 ? c[2] : (i + fi) % 3 === 0 && j > 1 ? c[0] : j > leaf * 0.6 ? c[0] : c[1]);
        p.set(x, y - 1, c[2]);
      }
    });
    for (const [x, y] of [[42, 37], [47, 38], [44, 40]]) { p.ellipse(x, y, 2.6, 2.6, 0x8a5a38); p.set(x - 1, y - 1, 0xc99562); }
    p.outline(INK);
    return p;
  });
}

function bush(scene: Phaser.Scene, v: number): Art { // sea grape: round coppery-green leaves
  return cached(scene, `bush-${v % 3}`, 22, 22, () => {
    const p = new Px(45, 26);
    for (let i = 0; i < 70; i++) {
      const a = hash(i, v) * Math.PI * 2, r = Math.sqrt(hash(i, v + 9)), x = 22 + Math.cos(a) * r * 17, y = 13 + Math.sin(a) * r * 8 + Math.abs(Math.cos(a) * r) * 3;
      const up = (13 - y) / 10 + (22 - x) / 60 + (hash(i, 3) - 0.5) * 0.5, c = up > 0.35 ? 0x9ed46e : up > 0 ? 0x5fb060 : up > -0.4 ? 0x3b8c58 : 0x256a50;
      p.ellipse(x, y, 3, 2.4, c); p.set(x - 1, y - 1, mix(c, 0xffffff, 0.35)); if (hash(i, 5) > 0.88) p.ellipse(x, y, 2, 1.6, 0xe08a58);
    }
    for (const x of [13, 27, 31]) { p.set(x, 17, 0x9a4a7a); p.set(x + 1, 18, 0x9a4a7a); p.set(x, 19, 0x7a3464); }
    p.outline(INK);
    return p;
  });
}

/** Sea oats: a tuft of thin blades with nodding seed heads. No outline, they are wisps. */
export function oats(scene: Phaser.Scene, v: number): Art {
  return cached(scene, `oats-${v % 4}`, 12, 24, () => {
    const p = new Px(25, 26);
    for (let i = 0; i < 12; i++) {
      const n = 10 + hash(i, v) * 13, bend = (hash(i, v + 4) - 0.4) * 13, x0 = 5 + hash(i, v + 7) * 14, seed = i % 3 === 0;
      for (let k = 0; k < n; k++) { const t = k / n, x = x0 + bend * t * t; p.set(x, 24 - k, t < 0.25 ? 0x5f8f56 : t > 0.8 && !seed ? 0xd6dc84 : 0x93ba66); if (seed && t > 0.68) { p.set(x + 1, 24 - k, 0xe8c882); p.set(x, 24 - k, 0xc99c58); } }
    }
    return p;
  });
}

// ------------------------------------------------------------------ on the sand

const SHADES: [number, number][] = [[0xff7f9c, 0xfff6ec], [0x43c0c8, 0xfff6ec], [0xffc53a, 0xfffaea], [0x9a80e2, 0xfff0f6], [0xff7f52, 0xffeebc]];

function umbrella(scene: Phaser.Scene, v: number): Art {
  return cached(scene, `umbrella-${v % 5}`, 26, 46, () => {
    const p = new Px(53, 50), [a, b] = SHADES[v % 5].map(soft);
    for (let y = 18; y <= 46; y++) { p.set(26, y, 0xfaf4ea); p.set(27, y, 0xb9a99c); }
    for (let y = 0; y < 27; y++) for (let x = -24; x <= 24; x++) { // the canopy, seen a little from above
      const t = (20 - y) / 18, w = 24 * Math.sqrt(Math.max(0, 1 - t * t)), u = x / Math.max(1, t < 0 ? 24 : w), rib = (Math.asin(Math.max(-1, Math.min(1, u))) / Math.PI + 0.5) * 8;
      const hem = 20 + Math.sin((rib % 1) * Math.PI) * 2.4 + 3 * (1 - (x / 24) ** 2);
      if (Math.abs(u) > 1 || t > 1 || y > hem) continue;
      const c = Math.floor(rib) % 2 ? b : a, tone = u < -0.35 && t > 0.2 ? 3 : u > 0.5 || y > hem - 1.2 ? 1 : 2;
      p.set(26 + x, y + 1, rib % 1 < 0.09 && t < 0.9 ? c[1] : c[tone]);
    }
    p.rect(26, 0, 1, 2, a[1]);
    p.outline(INK);
    return p;
  });
}

function castle(scene: Phaser.Scene): Art {
  return cached(scene, 'castle', 16, 20, () => {
    const p = new Px(33, 25), c = [0xb98650, 0xd8a868, 0xf0cc8c, 0xfde8b4];
    const tower = (x: number, y: number, w: number, h: number) => {
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) p.set(x + i, y + j, i === 0 ? c[3] : i > w - 3 ? c[1] : c[2]);
      for (let i = 0; i < w; i += 2) p.set(x + i, y - 1, i ? c[2] : c[3]);
      p.rect(x + Math.floor(w / 2), y + 3, 1, 2, c[0]);
    };
    tower(12, 6, 8, 12); tower(4, 11, 7, 9); tower(21, 11, 7, 9); p.rect(9, 15, 14, 5, c[2]); p.rect(9, 15, 14, 1, c[3]); p.rect(14, 17, 4, 3, c[0]);
    p.rect(16, 0, 1, 5, 0x8a5a38); p.rect(17, 0, 4, 1, 0xff6f91); p.rect(17, 1, 3, 1, 0xff6f91); p.set(17, 2, 0xff6f91);
    p.rect(28, 17, 4, 3, 0x43c0c8); p.rect(28, 17, 4, 1, 0xb4f0ee); // a bucket
    p.outline(0x6a4830);
    return p;
  });
}

/** Pale coral rock, pitted, with weed at the waterline. */
function rocks(scene: Phaser.Scene, v: number): Art {
  return cached(scene, `rocks-${v}`, 42, 28, () => {
    const p = new Px(85, 36);
    const stone = (cx: number, cy: number, rx: number, ry: number) => {
      for (let y = -ry; y <= ry * 0.55; y++) for (let x = -rx; x <= rx; x++) {
        const lump = 1 + (hash(Math.floor((x + 90) / 4), cx) - 0.5) * 0.28, d = (x / (rx * lump)) ** 2 + (y / ry) ** 2;
        if (d > 1) continue;
        const l = -x / rx * 0.5 - y / ry + (bayer(cx + x + 200, cy + y + 200) - 0.5) * 0.4;
        const pit = hash(cx + x, cy + y) > 0.93;
        p.set(cx + x, cy + y, pit ? 0x7d6a70 : y > ry * 0.25 && hash(x, cx) > 0.35 ? 0x6f9a5c : l > 0.75 ? 0xfff1dc : l > 0.25 ? 0xe6cfb8 : l > -0.25 ? 0xc0a598 : 0x937b80);
      }
    };
    stone(16, 24, 13, 9); stone(68, 25, 14, 8); stone(38, 20, 16, 15); stone(56, 23, 11, 12); stone(27, 28, 8, 6); stone(49, 29, 9, 5);
    p.outline(INK);
    return p;
  });
}

function kayak(scene: Phaser.Scene): Art {
  return cached(scene, 'kayak', 34, 14, () => {
    const p = new Px(69, 20);
    for (let x = -31; x <= 31; x++) { const t = Math.abs(x) / 32, r = 7 * (1 - t ** 2.6), c = soft(Math.abs(x) < 20 ? 0xff8a70 : 0xffdf7a); for (let y = -r; y <= r * 0.7; y++) p.set(34 + x, 10 - t * t * 3 + y, y < -r + 2 ? c[3] : y > r * 0.3 ? c[1] : c[2]); }
    line(p, 12, 16, 56, 5, 0x8a5a38); p.ellipse(11, 16, 4, 2, 0x43c0c8); p.ellipse(57, 5, 4, 2, 0x43c0c8);
    p.outline(INK);
    return p;
  });
}

function boards(scene: Phaser.Scene): Art { // rentals stuck in the sand
  return cached(scene, 'boards', 18, 42, () => {
    const p = new Px(37, 45);
    ([[7, 0x6fd3d6, 0xfff6e2], [18, 0xff9fbc, 0xffdf7a], [29, 0xffdf7a, 0xff8a70]] as const).forEach(([cx, base, stripe], i) => {
      const c = soft(base), h = 38 + (i % 2) * 3;
      for (let y = 0; y < h; y++) { const w = 4.4 * Math.sin(Math.min(1, (y + 1.5) / (h * 0.62)) * Math.PI * 0.5) * (y > h * 0.8 ? 0.94 : 1); for (let x = -w; x <= w; x++) p.set(cx + x, 43 - h + y, Math.abs(x) < 0.9 ? stripe : Math.abs(y - h * 0.6) < 3 ? stripe : x < -w * 0.4 ? c[3] : x > w * 0.5 ? c[1] : c[2]); }
    });
    p.outline(INK);
    p.rect(1, 42, 34, 2, 0xeccf98); // sand heaped at their feet
    return p;
  });
}

function net(scene: Phaser.Scene): Art {
  return cached(scene, 'net', 62, 32, () => {
    const p = new Px(125, 35);
    for (let x = 5; x < 120; x++) for (let y = 7; y < 20; y++) if (x % 3 === 0 || (y - 7) % 3 === 0) p.set(x, y, 0xfdfaf2, 0.85);
    p.rect(4, 4, 117, 3, 0xffffff); p.rect(4, 6, 117, 1, 0xc3d4dc); p.rect(4, 19, 117, 1, 0xffffff);
    for (const x of [2, 120]) { p.rect(x, 2, 3, 31, 0xff9fbc); p.rect(x, 2, 1, 31, 0xffd0dc); p.rect(x + 2, 2, 1, 31, 0xc86a8c); p.rect(x, 1, 3, 1, INK); p.rect(x - 1, 2, 1, 31, INK); p.rect(x + 3, 2, 1, 31, INK); }
    return p;
  });
}

function cart(scene: Phaser.Scene): Art { // cold coconuts
  return cached(scene, 'cart', 28, 50, () => {
    const p = new Px(57, 55);
    p.rect(8, 14, 2, 24, 0xfaf4ea); p.rect(47, 14, 2, 24, 0xc3b0a4);
    for (let y = 0; y < 13; y++) { const w = 21 + y * 0.45; for (let x = -w; x <= w; x++) { const s = Math.floor((x / w + 1) * 4.5) % 2, c = soft(s ? 0xfff6e2 : 0x43c9a8); if (y < 11 || Math.floor((x / w + 1) * 18) % 4 > 0) p.set(28 + x, 2 + y, y < 2 ? c[3] : y > 9 ? c[1] : c[2]); } }
    p.rect(5, 30, 47, 15, 0xff9fbc); p.rect(5, 30, 47, 2, 0xfff6e2); p.rect(5, 43, 47, 2, 0xd46f92); p.rect(48, 32, 4, 13, 0xd46f92);
    for (const [x, y] of [[11, 27], [18, 27]]) { p.ellipse(x, y, 3.4, 3.2, 0x6db65a); p.ellipse(x - 1, y - 1, 1.6, 1.4, 0xb4e08a); }
    p.rect(37, 25, 4, 5, 0xfaf4ea); p.rect(39, 20, 1, 5, 0xff6f6f); p.rect(43, 26, 3, 4, 0x6fd3d6);
    for (const x of [14, 42]) { p.ellipse(x, 46, 5, 5, 0x4c4658); p.ellipse(x, 46, 3.2, 3.2, 0xffdf7a); p.set(x, 46, 0x4c4658); }
    // A painted coconut on the side.
    p.ellipse(28, 38, 4, 4, 0x8a5a38); p.ellipse(28, 38, 2.6, 2.6, 0xfffaf0); p.set(27, 37, 0xd8eef0);
    p.outline(INK);
    return p;
  });
}

// ------------------------------------------------------------------ the lifeguard towers

const TOWER = [{ wall: 0xff9fbc, stripe: 0xffdf7a, roof: 0x4fc4c8, trim: 0xfff6e2 }, { wall: 0x8edfc4, stripe: 0xff9a7a, roof: 0x9f86e6, trim: 0xfff6e2 }];
/** The deck's front edge above the sand, and how far its rail stands. */
export const DECK = { y: -24, x: 27 };

function tower(scene: Phaser.Scene, v: number): Art {
  return cached(scene, `tower-${v}`, 46, 94, () => {
    const p = new Px(93, 100), t = TOWER[v % 2], wall = soft(t.wall), stripe = soft(t.stripe), roof = soft(t.roof), trim = soft(t.trim);
    // Stilts and bracing.
    for (const x of [14, 34, 56, 76]) { p.rect(x, 70, 4, 27, trim[2]); p.rect(x + 3, 70, 1, 27, trim[1]); p.rect(x - 1, 95, 6, 3, 0xcaa874); }
    p.rect(12, 72, 69, 5, 0x6a5470, 0.55);
    line(p, 17, 76, 34, 94, trim[1], 2); line(p, 34, 76, 17, 94, trim[1], 2); line(p, 58, 76, 76, 94, trim[1], 2); line(p, 76, 76, 58, 94, trim[1], 2);
    // The deck.
    p.rect(8, 64, 77, 7, trim[2]); p.rect(8, 64, 77, 2, trim[3]); p.rect(8, 69, 77, 2, wall[2]); p.rect(8, 71, 77, 1, wall[1]);
    // The cabin: sunrise stripes, a round window and an open hatch.
    for (let y = 30; y < 64; y++) for (let x = 14; x < 62; x++) {
      const dx = x - 38, dy = 68 - y, ray = Math.floor((Math.atan2(dy, dx) / Math.PI) * 11) % 2 === 0, c = y > 46 && Math.hypot(dx, dy) > 0 ? (ray ? stripe : wall) : wall;
      p.set(x, y, x < 16 ? c[3] : x > 58 ? c[1] : c[2]);
    }
    p.rect(14, 45, 48, 2, trim[2]); p.rect(14, 62, 48, 2, wall[1]); p.rect(14, 30, 48, 2, wall[1]);
    p.rect(22, 33, 24, 11, trim[2]); p.rect(23, 34, 22, 9, 0x2f6a86); p.rect(23, 34, 22, 2, 0x4c9ab0); line(p, 26, 42, 33, 35, 0xa8e4e8); line(p, 28, 42, 35, 35, 0xa8e4e8);
    p.rect(50, 35, 9, 29, trim[1]); p.rect(51, 36, 7, 28, wall[0]); p.rect(51, 36, 2, 28, wall[1]);
    // A flat roof that overhangs, with a stepped deco fin and a flag.
    for (let y = 0; y < 8; y++) for (let x = 6 - y * 0.4; x < 70 + y * 0.4; x++) p.set(x, 22 + y, y < 2 ? roof[3] : y > 5 ? roof[1] : roof[2]);
    p.rect(6, 27, 64, 1, trim[2]);
    p.rect(26, 15, 22, 7, stripe[2]); p.rect(26, 15, 22, 1, stripe[3]); p.rect(31, 10, 12, 6, trim[2]); p.rect(40, 10, 3, 12, trim[1]);
    for (const x of [28, 45]) p.rect(x, 17, 1, 5, stripe[1]);
    const DIGITS = [['x.xx', 'x..x', 'x.x.', 'x.xx'], ['xxx', '..x', '.x.', '.x.']][v % 2]; // station 12, station 7
    DIGITS.forEach((r, y) => [...r].forEach((c, x) => { if (c === 'x') p.set(34 + x + v, 16 + y - 4, 0x3a3560); }));
    p.rect(36, 0, 1, 10, 0xfaf4ea); p.rect(37, 0, 11, 6, 0x4fce7c); p.rect(37, 0, 11, 1, 0xa8f0b8); p.rect(46, 2, 2, 2, 0x2f9a5c); // green flag: calm water
    // A ring buoy on the wall.
    for (let a = 0; a < 44; a++) { const x = 18 + Math.cos((a / 44) * 6.283) * 3.4, y = 57 + Math.sin((a / 44) * 6.283) * 3.4; p.rect(Math.round(x), Math.round(y), 2, 2, Math.floor(a / 5.5) % 2 ? 0xff5a4a : 0xffffff); }
    // The ramp down to the sand.
    for (let i = 0; i < 27; i++) { const y = 70 + i, x = 84 - i * 0.1; p.rect(Math.round(x) - 12 + Math.floor(i * 0.25), y, 14, 1, i % 4 === 0 ? trim[0] : i % 4 === 1 ? trim[3] : trim[2]); }
    p.outline(INK);
    return p;
  });
}

/** The deck rail, drawn in front of the lifeguard. */
export function towerRail(scene: Phaser.Scene, v: number): Art {
  return cached(scene, `rail-${v}`, 46, 94, () => {
    const p = new Px(93, 100), t = soft(TOWER[v % 2].roof);
    p.rect(9, 52, 76, 2, t[2]); p.rect(9, 52, 76, 1, t[3]); p.rect(9, 59, 76, 1, t[2]);
    for (let x = 9; x < 86; x += 15) { p.rect(x, 52, 2, 13, t[2]); p.rect(x + 1, 53, 1, 12, t[1]); }
    p.outline(INK);
    return p;
  });
}

// ------------------------------------------------------------------ on the boardwalk

function lamp(scene: Phaser.Scene): Art {
  return cached(scene, 'lamp', 7, 48, () => {
    const p = new Px(15, 51), c = soft(0x59c2c4);
    p.rect(6, 12, 3, 37, c[2]); p.rect(6, 12, 1, 37, c[3]); p.rect(8, 12, 1, 37, c[1]); p.rect(4, 45, 7, 4, c[1]); p.rect(4, 45, 7, 1, c[3]); p.rect(5, 11, 5, 2, c[1]); p.rect(5, 24, 5, 2, c[3]);
    p.ellipse(7, 6, 4.6, 4.6, 0xfffbe8); p.ellipse(8, 7, 3, 3, 0xffeeb4); p.set(5, 4, 0xffffff);
    p.outline(INK);
    return p;
  });
}
function bench(scene: Phaser.Scene): Art {
  return cached(scene, 'bench', 15, 15, () => {
    const p = new Px(31, 18), c = soft(0xff9fbc);
    for (const y of [2, 5]) { p.rect(2, y, 27, 2, c[2]); p.rect(2, y, 27, 1, c[3]); }
    p.rect(1, 9, 29, 3, c[2]); p.rect(1, 9, 29, 1, c[3]); for (const x of [3, 26]) { p.rect(x, 1, 2, 15, 0xfaf4ea); p.rect(x + 1, 1, 1, 15, 0xc3b0a4); }
    p.outline(INK);
    return p;
  });
}
function planter(scene: Phaser.Scene, v: number): Art {
  return cached(scene, `planter-${v % 2}`, 12, 26, () => {
    const p = new Px(25, 29), c = soft(v % 2 ? PASTEL.lemon : PASTEL.aqua);
    for (let i = 0; i < 26; i++) { const a = hash(i, v) * 6.28, r = Math.sqrt(hash(i, 8)); const x = 12 + Math.cos(a) * r * 9, y = 9 + Math.sin(a) * r * 7; p.ellipse(x, y, 2.6, 2.2, y < 7 ? 0x7cc86a : 0x3d9458); if (i % 3 === 0) { p.ellipse(x, y - 1, 1.6, 1.6, v % 2 ? 0xff6f91 : 0xff8a5c); p.set(x, y - 1, 0xfff0a0); } }
    p.rect(4, 15, 17, 11, c[2]); p.rect(4, 15, 17, 2, c[3]); p.rect(18, 17, 3, 9, c[1]); for (const x of [7, 11, 15]) p.rect(x, 18, 1, 7, c[1]);
    p.outline(INK);
    return p;
  });
}

/** Beachgoers fill the towels, so they are painted in people.ts. */
export function propArt(scene: Phaser.Scene, kind: Exclude<PropKind, 'towel'>, v: number): Art {
  switch (kind) {
    case 'palm': return trunk(scene, v);
    case 'bush': return bush(scene, v);
    case 'umbrella': return umbrella(scene, v);
    case 'tower': return tower(scene, v);
    case 'net': return net(scene);
    case 'castle': return castle(scene);
    case 'rocks': return rocks(scene, v);
    case 'kayak': return kayak(scene);
    case 'cart': return cart(scene);
    case 'boards': return boards(scene);
    case 'lamp': return lamp(scene);
    case 'bench': return bench(scene);
    default: return planter(scene, v);
  }
}

/** A pink flamingo float with somebody asleep in it, arms over the sides. */
export function flamingo(scene: Phaser.Scene): Art {
  const key = 'beach-flamingo', art = { key, ox: 20, oy: 26 }, D = SPRITE_DENSITY;
  if (scene.textures.exists(key)) return art;
  const c = soft(0xff7fa8), ring = new Px(41 * D, 32 * D), front = new Px(41 * D, 32 * D);
  const inside = (x: number, y: number, rx: number, ry: number, cy: number) => ((x - 19) / rx) ** 2 + ((y - cy) / ry) ** 2 < 1;
  for (let j = 0; j < 32 * D; j++) for (let i = 0; i < 41 * D; i++) {
    const x = (i + 0.5) / D, y = (j + 0.5) / D;
    if (!inside(x, y, 17, 6.6, 23)) continue;
    const hole = inside(x, y, 11, 2.9, 20.6), near = y > 20.6 && !hole, seam = Math.abs(Math.sin(x * 0.55)) < 0.07;
    const tone = hole ? 0x8a3f66 : y > 27.4 || x > 33.5 ? c[1] : seam ? c[1] : !inside(x, y, 15.6, 5, 24) && x < 27 && near ? c[3] : y < 24 && near && x < 24 ? c[3] : c[2];
    (near ? front : ring).set(i, j, tone);
  }
  const neck = (x: number, y: number, rx: number, ry: number, k: number) => front.ellipse(x * D, y * D, rx * D, ry * D, k);
  for (let i = 0; i <= 40; i++) { const k = i / 40, x = 33.5 + Math.sin(k * 4.4) * 2.6, y = 22 - k * 17; neck(x + 0.4, y, 1.9, 1.5, c[1]); neck(x, y, 1.6, 1.4, c[2]); neck(x - 0.7, y - 0.2, 0.6, 1, c[3]); }
  neck(31.6, 4.6, 3.4, 2.7, c[2]); neck(30.8, 3.6, 2, 1.2, c[3]); neck(28.2, 5.8, 1.7, 1.2, 0xfff6e2); neck(26.9, 6.6, 1.1, 1, 0x2c2030); front.rect(61, 7, 3, 3, 0x2c2030); front.set(61, 7, 0xffffff);
  ring.outline(INK); front.outline(INK);
  const out = ring.canvas(), ctx = out.getContext('2d')!;
  ctx.drawImage(personCanvas(BEACH_PEOPLE.dozer, { ...STAND, legs: 'sit', blink: true, left: [[3, 15.4], [0.8, 19]], right: [[21, 15.4], [23.4, 19]] }, D), 7 * D, -3 * D);
  ctx.drawImage(front.canvas(), 0, 0);
  addHiResTexture(scene, key, out);
  return art;
}
