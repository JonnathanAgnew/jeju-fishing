// Pixel sprites drawn to plain canvases for the 3D sets (and shared with demo.html's Phaser version). Boats, fish and people come from the game's own painters.
import type Phaser from 'phaser';
import { LEGENDARIES, SPECIES } from '../../config/fishData';
import type { AvatarSettings } from '../../state/GameState';
import { makeFish } from '../../ui/art';
import { FH, FW, renderFrame, type FramePose } from '../../ui/avatar/render';
import { BOAT_MODELS, type BoatLayers, paintBoat } from '../../ui/boat/boatModels';

export type Canvas = HTMLCanvasElement;
export type Ctx = CanvasRenderingContext2D;

export function makeCanvas(w: number, h: number, draw?: (ctx: Ctx, w: number, h: number) => void): Canvas {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.imageSmoothingEnabled = false;
  draw?.(ctx, w, h);
  return c;
}

export const hex = (n: number): string => '#' + n.toString(16).padStart(6, '0');

export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function fromRows(rows: string[], pal: Record<string, number>): Canvas {
  return makeCanvas(Math.max(...rows.map((r) => r.length)), rows.length, (ctx) => {
    rows.forEach((row, y) => [...row].forEach((ch, x) => {
      if (pal[ch] === undefined) return;
      ctx.fillStyle = hex(pal[ch]);
      ctx.fillRect(x, y, 1, 1);
    }));
  });
}

// ---------- people ----------
const POSES: Record<string, FramePose> = {
  idle0: { legs: 'stand', bob: 0, blink: false, look: 0, swing: 0 },
  idle1: { legs: 'stand', bob: 1, blink: false, look: 0, swing: 0 },
  blink: { legs: 'stand', bob: 0, blink: true, look: 0, swing: 0 },
  sit: { legs: 'sit', bob: 0, blink: false, look: 0, swing: 0 },
};
export type Pose = keyof typeof POSES;

export const PLAYER: AvatarSettings = { body: 'male', hair: 1, hairColor: 0, skin: 3, outfit: 0, top: 0, bottom: 4 };
export const DIVER: AvatarSettings = { body: 'female', hair: 8, hairColor: 0, skin: 2, outfit: 4, top: 4, bottom: 4 };
export const GUEST: AvatarSettings = { body: 'female', hair: 2, hairColor: 2, skin: 1, outfit: 2, top: 1, bottom: 4 };

export function person(look: AvatarSettings, pose: Pose): Canvas {
  return makeCanvas(FW, FH, (ctx) => {
    const img = ctx.createImageData(FW, FH);
    img.data.set(renderFrame(look, POSES[pose]));
    ctx.putImageData(img, 0, 0);
  });
}

// ---------- boats ----------
export interface BoatArt { canvas: Canvas; w: number; h: number; waterRow: number; seat: { x: number; y: number }; rodBase: { x: number; y: number }; rodTip: { x: number; y: number }; /** Names the paint job. */ look?: string; flag?: { name: string; frames: Canvas[]; x: number; y: number; roof?: boolean } }

/** A factory-fresh boat. The player's own look is playerBoat() in gameArt.ts. */
export const boat = (level: number): BoatArt => boatFrom(level, paintBoat(level, BOAT_MODELS[level - 1].factoryHull, null, []));

export function boatFrom(level: number, { back, front }: BoatLayers): BoatArt {
  const m = BOAT_MODELS[level - 1];
  const layer = (g: typeof back) => makeCanvas(m.w, m.h, (ctx) => g.paint(ctx));
  const canvas = makeCanvas(m.w, m.h, (ctx) => { ctx.drawImage(layer(back), 0, 0); ctx.drawImage(layer(front), 0, 0); });
  return { canvas, w: m.w, h: m.h, waterRow: m.h - m.below, seat: m.seat, rodBase: m.rodBase, rodTip: m.rodTip };
}

/** Blank color per rod level (same values as ui/boatArt.ts, which would pull in the game state). */
export const ROD_COLORS = [0x8a6a3a, 0xc8a060, 0xe8e0c8, 0x6a6276, 0x4a62b0, 0xe4b84a];

export function rod(level: number): Canvas {
  return makeCanvas(64, 26, (ctx) => {
    const c = hex(ROD_COLORS[level - 1]);
    for (let i = 0; i < 52; i++) {
      const t = i / 51;
      const y = Math.round(22 - 16 * t - (level === 1 ? Math.sin(i * 0.5) : 5 * t * t));
      ctx.fillStyle = '#141020'; ctx.fillRect(4 + i, y - 1, 1, t < 0.25 ? 4 : 3);
      ctx.fillStyle = t < 0.2 ? '#3a2a2e' : c; ctx.fillRect(4 + i, y, 1, t < 0.25 ? 2 : 1);
      if (level > 1 && i % 11 === 10) { ctx.fillStyle = '#f5d94a'; ctx.fillRect(4 + i, y + 1, 1, 1); }
    }
    if (level > 1) { ctx.fillStyle = '#141020'; ctx.fillRect(13, 20, 6, 6); ctx.fillStyle = '#c8d0dc'; ctx.fillRect(14, 21, 4, 4); ctx.fillStyle = c; ctx.fillRect(15, 22, 2, 2); }
    ctx.fillStyle = 'rgba(234,244,239,.75)'; ctx.fillRect(56, 2, 1, 18);
    ctx.fillStyle = '#e86a5a'; ctx.fillRect(55, 19, 3, 3);
  });
}

// ---------- fish ----------
const fishCache = new Map<string, Canvas>();
export function fish(id: string): Canvas {
  const hit = fishCache.get(id);
  if (hit) return hit;
  let out: Canvas | null = null;
  // makeFish only needs a texture factory, so hand it one that keeps the canvas.
  const shim = { textures: { createCanvas: (_k: string, w: number, h: number) => { out = makeCanvas(w, h); return { getContext: () => out!.getContext('2d')!, refresh: () => undefined }; } } };
  const sp = [...SPECIES, ...LEGENDARIES].find((s) => s.id === id)!;
  makeFish(shim as unknown as Phaser.Scene, id, sp.art);
  fishCache.set(id, out!);
  return out!;
}

/** The abyss lanternfish: dark body, needle teeth, cyan photophores and a gold lure. `glowOnly` = its light map. */
export function lanternfish(glowOnly = false): Canvas {
  return makeCanvas(46, 32, (ctx) => {
    const px = (x: number, y: number, c: string) => { ctx.fillStyle = c; ctx.fillRect(x, y, 1, 1); };
    const cx = 25, cy = 19;
    const inside = (x: number, y: number) => {
      const dx = (x - cx) / 14, dy = (y - cy) / (9.5 - Math.max(0, cx - x) * 0.32);
      return dx * dx + dy * dy < 1;
    };
    if (!glowOnly) {
      for (let k = 0; k < 8; k++) for (let y = -k; y <= k; y++) px(11 - k, cy + y, Math.abs(y) === k || k === 7 ? '#141020' : (y + k) % 3 ? '#2c2750' : '#443c74');
      for (let y = 0; y < 32; y++) for (let x = 0; x < 46; x++) {
        if (!inside(x, y)) { if (inside(x + 1, y) || inside(x - 1, y) || inside(x, y + 1) || inside(x, y - 1)) px(x, y, '#120e22'); continue; }
        const t = (y - cy) / 9;
        px(x, y, t < -0.55 ? '#5a5096' : t < -0.1 ? '#443c78' : t < 0.45 ? '#332c5e' : '#241f46');
      }
      for (let i = 0; i < 12; i++) { const y = 21 + Math.round(Math.sin(i * 0.4)); px(28 + i, y, '#0a0814'); px(28 + i, y + 1, '#0a0814'); px(28 + i, y + 2, i % 2 ? '#0a0814' : '#f4f0dc'); if (i % 3 === 1) px(28 + i, y, '#f4f0dc'); }
      for (let i = 0; i < 6; i++) { px(18 + i, 9 - (i % 2), '#5a5096'); px(16 + i, 27 + (i % 2), '#332c5e'); }
    }
    // stalk and lure
    if (!glowOnly) for (let i = 0; i < 14; i++) px(27 + i, Math.round(10 - Math.sin((i / 13) * Math.PI * 0.75) * 7), '#6a5fb0');
    const disc = (x: number, y: number, r: number, c: string) => { for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (i * i + j * j <= r * r) px(x + i, y + j, c); };
    disc(41, 6, 3, '#ffb83a'); disc(41, 6, 2, '#ffe48a'); px(41, 6, '#ffffff'); px(40, 5, '#ffffff');
    for (let i = 0; i < 7; i++) { const x = 13 + i * 4; px(x, 20 + (i % 2), '#7dfcf0'); px(x + 1, 20 + (i % 2), '#34c8d8'); }
    for (let i = 0; i < 4; i++) px(5 + i * 2, 19, '#34c8d8');
    disc(34, 15, 2, '#ffe48a'); px(35, 15, '#1a1430'); px(35, 14, '#1a1430');
  });
}

// ---------- cats (rows match the Harbor's orange tom and black queen) ----------
const TOM = ['.o......o...', 'opo....opo..', 'obboooobbo..', 'obbbbbbbbo..', 'obekbbekbo..', 'obbbplbbbo..', '.obllllbo...', '.obbbbbbo..o', 'obdbbbbdbo.o', 'obbbllbbbobo', 'obdbllbdbobo', 'obbbllbbbobo', 'obbbbbbbbooo', '.owwoooowwo.'];
const QUEEN = ['.o.....o...', 'opo...opo..', 'orbooobbo..', 'orbbbbbbo..', 'orekbekbo..', 'obbbpbbbo..', '.obbbbbo...', '..obbbo....', '.orbbbbo..o', '.orbbbbdo.o', 'orbbbbbdo.o', 'orbbbbbdo.o', 'orbbbbbdooo', 'orbbbbbbbo.', '.ollooollo.'];
const TOM_PAL = { o: 0x4a2212, b: 0xf0943a, d: 0xc8641e, l: 0xffe2b4, p: 0xf08a8a, e: 0xf4ffd0, k: 0x1a1018, w: 0xfff2dc };
const QUEEN_PAL = { o: 0x0c0a14, b: 0x2c2a42, d: 0x17151f, l: 0x5a5680, r: 0xc06a80, p: 0xb86a84, e: 0xffc23a, k: 0x120e18 };
export type CatFrame = 'sit' | 'blink' | 'happy' | 'flick';
export function cat(kind: 'tom' | 'queen', frame: CatFrame): Canvas {
  const rows = (kind === 'tom' ? TOM : QUEEN).slice();
  const [shut, blush, mouth] = kind === 'tom'
    ? ['oboobboobo..', 'opbbplbbpo..', '.oblkklbo...'] : ['orllbllbo..', 'opbbpbbpo..', '.obbkbbo...'];
  if (frame === 'blink' || frame === 'happy') rows[4] = shut;
  if (frame === 'happy') { rows[5] = blush; rows[6] = mouth; }
  if (frame === 'flick') {
    // Tail tip swings outward.
    const at = kind === 'tom' ? 7 : 8;
    for (let i = 0; i < 2; i++) rows[at + i] = rows[at + i].slice(0, -1) + '.o';
  }
  const w = Math.max(...rows.map((r) => r.length), kind === 'tom' ? 13 : 12);
  return fromRows(rows.map((r) => r.padEnd(w, '.')), kind === 'tom' ? TOM_PAL : QUEEN_PAL);
}
export const heart = (): Canvas => fromRows(['.oo.oo.', 'ohppppo', 'opppppo', '.opppo.', '..opo..', '...o...'], { o: 0x8a1f3a, p: 0xff5f7e, h: 0xffd0d8 });

// ---------- trees and props ----------
function blobs(ctx: Ctx, list: [number, number, number][], ramp: string[], seed: number): void {
  const r = rng(seed);
  const field = (x: number, y: number) => {
    let best = -1;
    for (const [bx, by, br] of list) {
      const d = Math.hypot(x - bx, (y - by) * 1.15) / br;
      if (d < 1) best = Math.max(best, 0.62 - (y - by) / (br * 2.4) - (x - bx) / (br * 4) - d * 0.12);
    }
    return best;
  };
  const W = ctx.canvas.width, H = ctx.canvas.height;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const v = field(x, y);
    if (v < 0) { if (field(x + 1, y) >= 0 || field(x - 1, y) >= 0 || field(x, y + 1) >= 0 || field(x, y - 1) >= 0) { ctx.fillStyle = '#12121e'; ctx.fillRect(x, y, 1, 1); } continue; }
    const n = v + (r() - 0.5) * 0.28;
    ctx.fillStyle = ramp[Math.max(0, Math.min(ramp.length - 1, Math.floor(n * ramp.length)))];
    ctx.fillRect(x, y, 1, 1);
  }
}

/** A Jeju Hallabong (tangerine) tree heavy with fruit. */
export function citrusTree(seed = 1): Canvas {
  return makeCanvas(48, 58, (ctx) => {
    ctx.fillStyle = '#1a1218'; ctx.fillRect(20, 34, 8, 24);
    ctx.fillStyle = '#5a3c2a'; ctx.fillRect(21, 34, 6, 23); ctx.fillStyle = '#8a6040'; ctx.fillRect(21, 36, 2, 20);
    blobs(ctx, [[24, 16, 14], [13, 25, 12], [35, 25, 12], [24, 30, 14]], ['#16302c', '#1f4a36', '#2f6b3e', '#4d8f45', '#86b84e'], seed);
    const r = rng(seed + 9);
    for (let i = 0; i < 15; i++) {
      const a = r() * 6.28, d = r() * 15;
      const x = Math.round(23 + Math.cos(a) * d * 1.1), y = Math.round(23 + Math.sin(a) * d * 0.9);
      ctx.fillStyle = '#7a3408'; ctx.fillRect(x - 1, y, 4, 2); ctx.fillRect(x, y - 1, 2, 4);
      ctx.fillStyle = '#f39a2b'; ctx.fillRect(x, y, 2, 2); ctx.fillStyle = '#ffd27a'; ctx.fillRect(x, y, 1, 1);
    }
  });
}

/** A windswept coastal black pine. */
export function pineTree(seed = 3): Canvas {
  return makeCanvas(60, 74, (ctx) => {
    for (let y = 22; y < 74; y++) {
      const x = Math.round(26 + Math.sin((y - 22) * 0.07) * 5 - (74 - y) * 0.06);
      const w = y > 66 ? 8 : 6;
      ctx.fillStyle = '#1a1218'; ctx.fillRect(x - 1, y, w + 2, 1);
      ctx.fillStyle = (y * 7) % 5 < 2 ? '#5e3a2e' : '#7a4c38'; ctx.fillRect(x, y, w, 1);
      ctx.fillStyle = '#a87050'; ctx.fillRect(x, y, 1, 1);
    }
    blobs(ctx, [[28, 12, 13], [42, 17, 11], [16, 25, 11], [46, 32, 11], [30, 27, 11], [12, 40, 8]], ['#10262c', '#183c38', '#265a44', '#3d7a4c', '#6fa35a'], seed);
  });
}

/** Dol hareubang, the Jeju stone grandfather. */
export const stoneGrandfather = (): Canvas => fromRows([
  '....oooooooo....', '...ohhhhhggdo...', '..ohhggggggddo..', '..oggggggggddo..', '.oooooooooooooo.', '.ohhggggggggddo.',
  '..oggggggggddo..', '..ogookggookdo..', '..ogokkggokkdo..', '..oggggggggddo..', '..ogggghhggddo..', '..oggghhhgdddo..', '..oggghggddddo..', '..ogggkkkkgddo..',
  '...oggggggddo...', '..oooggggddooo..', '.ohhgoooooogddo.', '.ohggggggggggdo.', '.ohgghhgggggddo.', '.ohgkkkkkggggdo.', '.ohggghhggkkkdo.', '.oggggkkkkkgddo.',
  '.oggggggggggddo.', '..ogggggggggdo..', '..oggdggdggddo..', '..ooooooooooooo.',
], { o: 0x17141c, h: 0x8a8494, g: 0x5e5868, d: 0x403a4a, k: 0x241f2a });

export const lantern = (): Canvas => fromRows([
  '....kk....', '...kkkk...', '..oyyyyo..', '.oywwwwyo.', 'oywwwwwwyo', 'orrrrrrrro', 'oywwwwwwyo', 'oywwwwwwyo', 'orrrrrrrro', '.oywwwwyo.', '..oyyyyo..', '...kkkk...', '....rr....', '....r.....',
], { k: 0x3a2018, o: 0xd8571c, y: 0xffa63a, w: 0xfff0b8, r: 0xe0402a });

// ---------- the grill ----------
export const FILLETS = [
  { name: 'Red tilefish', raw: [0xf2a596, 0xe07a70, 0xfad0c0] },
  { name: 'Mackerel', raw: [0xb8a4a8, 0x5f7d98, 0xe8d8d4] },
  { name: 'Sea bream', raw: [0xf0b8a8, 0xd87888, 0xffe0d4] },
] as const;
export const SEAR_STEPS = 6;

/** One fillet side at a sear step 0 (raw) .. 5 (burnt). */
export function fillet(kind: number, step: number): Canvas {
  const [flesh, skin, line] = FILLETS[kind].raw;
  const seared = [0, 0.22, 0.5, 0.78, 0.92, 1][step];
  const target = step === 5 ? 0x1c1416 : step === 4 ? 0x5a2c16 : 0xc87430;
  const mix = (a: number, b: number, t: number) => {
    const ch = (s: number) => Math.round(((a >> s) & 255) * (1 - t) + ((b >> s) & 255) * t);
    return hex((ch(16) << 16) | (ch(8) << 8) | ch(0));
  };
  return makeCanvas(34, 16, (ctx) => {
    const half = (x: number) => { const t = x / 33; return 7 * Math.pow(Math.sin(Math.PI * Math.min(1, t * 0.86 + 0.12)), 0.55) * (t > 0.86 ? 1 - (t - 0.86) * 2.4 : 1); };
    for (let y = 0; y < 16; y++) for (let x = 0; x < 34; x++) {
      const d = Math.abs(y - 7.5), h = half(x);
      if (d > h) continue;
      const edge = d > h - 1.2;
      let c = mix(y < 5 ? line : flesh, target, seared);
      if ((x + Math.round(d * 0.8)) % 6 === 0 && step < 4) c = mix(line, target, seared * 0.7);
      if (y > 11) c = mix(skin, target, seared * 0.8);
      if (step > 0 && (x - y + 32) % 9 < 2) c = step >= 4 ? '#140c0e' : mix(0x7a3a1a, 0x2a1410, seared);
      ctx.fillStyle = edge ? mix(0x6a2f2a, 0x1c1012, seared) : c;
      ctx.fillRect(x, y, 1, 1);
    }
  });
}

export const SEASONINGS = [
  { name: 'Sea salt', color: 0xf4f7fb, key: '1' },
  { name: 'Garlic herb', color: 0x8fd45a, key: '2' },
  { name: 'Jeju chili', color: 0xff5a36, key: '3' },
] as const;

export function shaker(color: number): Canvas {
  return fromRows(['..kkkkkk..', '.kmmmmmmk.', '.kMmMmMmk.', '.kkkkkkkk.', 'kwccccccgk', 'kwccccccgk', 'kwllllllgk', 'kwllccllgk', 'kwllllllgk', 'kwccccccgk', 'kwccccccgk', '.kkkkkkkk.'],
    { k: 0x17141c, m: 0xb8c0cc, M: 0x4a5262, w: 0xffffff, c: color, l: 0xfff4dc, g: 0x9ab0bc });
}

/** Soft radial glow, white: tint it where it is used. */
export function glow(size = 128, power = 2): Canvas {
  return makeCanvas(size, size, (ctx) => {
    const img = ctx.createImageData(size, size);
    const c = (size - 1) / 2;
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const a = Math.pow(Math.max(0, 1 - Math.hypot(x - c, y - c) / c), power);
      const i = (y * size + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = 255; img.data[i + 3] = Math.round(a * 255);
    }
    ctx.putImageData(img, 0, 0);
  });
}

/** Lumpy smoke puff: several soft lobes, so stacked puffs read as volume. */
export function puff(seed = 5): Canvas {
  const r = rng(seed);
  const lobes = Array.from({ length: 9 }, () => [64 + (r() - 0.5) * 50, 64 + (r() - 0.5) * 46, 20 + r() * 22]);
  return makeCanvas(128, 128, (ctx) => {
    const img = ctx.createImageData(128, 128);
    for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) {
      let a = 0, lit = 0;
      for (const [lx, ly, lr] of lobes) { const d = Math.max(0, 1 - Math.hypot(x - lx, y - ly) / lr); a += d * d * 0.55; lit += d * d * (ly - y) / lr; }
      const i = (y * 128 + x) * 4;
      const v = Math.round(205 - Math.max(-0.4, Math.min(0.4, lit)) * 110); // underside catches the coals
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = Math.round(Math.min(1, a) * 255);
    }
    ctx.putImageData(img, 0, 0);
  });
}

/** Seamless plank texture; `tone` is the base color. */
export function planks(tone: [string, string, string, string], w = 64, h = 64, plankH = 8, seed = 2): Canvas {
  const r = rng(seed);
  return makeCanvas(w, h, (ctx) => {
    for (let y = 0; y < h; y += plankH) {
      ctx.fillStyle = tone[1]; ctx.fillRect(0, y, w, plankH);
      for (let i = 0; i < w * 0.9; i++) { ctx.fillStyle = r() < 0.5 ? tone[0] : tone[2]; ctx.fillRect(Math.floor(r() * w), y + 1 + Math.floor(r() * (plankH - 2)), 2 + Math.floor(r() * 9), 1); }
      ctx.fillStyle = tone[0]; ctx.fillRect(0, y, w, 1);
      ctx.fillStyle = tone[3]; ctx.fillRect(0, y + plankH - 1, w, 1);
      const seam = Math.floor(r() * w);
      ctx.fillRect(seam, y, 1, plankH); ctx.fillRect((seam + 3) % w, y + 3, 1, 1); ctx.fillRect((seam + w - 3) % w, y + 3, 1, 1);
    }
  });
}

/** Porous basalt / sand / grass speckle, seamless. */
export function speckle(cols: string[], size = 64, seed = 4, density = 0.5): Canvas {
  const r = rng(seed);
  return makeCanvas(size, size, (ctx) => {
    ctx.fillStyle = cols[0]; ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < size * size * density; i++) { ctx.fillStyle = cols[1 + Math.floor(r() * (cols.length - 1))]; ctx.fillRect(Math.floor(r() * size), Math.floor(r() * size), 1 + Math.floor(r() * 2), 1); }
  });
}
