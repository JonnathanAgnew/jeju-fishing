// Pixel sprites for beach finds, shared by the scene and (as data URLs) the DOM cards.
import type Phaser from 'phaser';
import { INK, PixelGrid } from '../boat/pixelGrid';
import type { Find } from '../../systems/DetectorHunt';

type Key = 'coins' | 'watch' | 'ring' | 'cap' | 'hareubang' | 'celadon';
export const findKey = (f: Pick<Find, 'kind' | 'relic'>): string => `detector-${f.kind === 'relic' ? f.relic ?? 'hareubang' : f.kind}`;

/** A coin lying at a slight tilt: rim, face, a stamped mark and a thick lower edge. */
function coin(g: PixelGrid, cx: number, cy: number, c: { hi: number; base: number; lo: number; deep: number }): void {
  const inside = (x: number, y: number, r: number) => (x / (r + 0.4)) ** 2 + (y / (r * 0.72 + 0.4)) ** 2 <= 1;
  for (let y = -6; y <= 7; y++) for (let x = -7; x <= 7; x++) {
    const face = inside(x, y, 5), edge = inside(x, y - 1, 5);
    if (!face && !edge) { if (inside(x, y, 6) || inside(x, y - 1, 6)) g.set(cx + x, cy + y, INK); continue; }
    if (!face) { g.set(cx + x, cy + y, c.deep); continue; }
    const rim = !inside(x, y, 4);
    g.set(cx + x, cy + y, rim ? (x + y < 0 ? c.hi : c.lo) : x + y * 1.4 < -1 ? c.hi : c.base);
  }
  for (const [x, y] of [[-1, 0], [0, -1], [1, 0], [0, 1], [0, 0]]) g.set(cx + x, cy + y, c.lo);
}

function coins(): PixelGrid {
  const g = new PixelGrid(25, 21, 0, 0);
  const silver = { hi: 0xf2f7f4, base: 0xb9c9cc, lo: 0x7e929c, deep: 0x4e6070 };
  const gold = { hi: 0xffe99a, base: 0xf0b63c, lo: 0xb87a24, deep: 0x7a4a1c };
  coin(g, 13, 5, silver);
  coin(g, 7, 12, silver);
  coin(g, 17, 14, gold);
  return g;
}

function watch(): PixelGrid {
  const g = new PixelGrid(17, 25, 8, 12);
  // Strap, two halves with stitching and holes.
  for (const s of [-1, 1]) for (let i = 6; i <= 11; i++) for (let x = -3; x <= 3; x++) g.set(x, s * i, x === -3 ? 0xb8794a : x === 3 ? 0x5e3426 : (i === 8 || i === 10) && x === 0 ? 0x3a2020 : 0x8f5434);
  for (let y = -6; y <= 6; y++) for (let x = -6; x <= 6; x++) {
    const d = Math.hypot(x, y);
    if (d > 6.4) continue;
    g.set(x, y, d > 4.6 ? (x + y < -2 ? 0xffeeb0 : x + y > 4 ? 0xa06a24 : 0xe0a840) : x + y < -3 ? 0xfffdf0 : 0xf3e6c4);
  }
  for (const [x, y] of [[0, -4], [4, 0], [0, 4], [-4, 0]]) g.set(x, y, 0x6e5030);
  g.vline(0, -3, 0, INK); g.hline(0, 2, 1, INK); g.set(1, 2, 0xd0453a); g.set(0, 0, 0xd0453a);
  g.set(7, 0, 0xe0a840); g.set(7, 1, 0xa06a24);
  g.outline();
  return g;
}

function ring(): PixelGrid {
  const g = new PixelGrid(17, 19, 8, 10);
  for (let y = -6; y <= 7; y++) for (let x = -7; x <= 7; x++) {
    const d = Math.hypot(x, y * 1.03);
    if (d > 6.9 || d < 4.1) continue;
    const a = x + y;
    g.set(x, y, d < 5 ? (a > 0 ? 0xffe08a : 0x8a5420) : a < -5 ? 0xfff0b4 : a < 1 ? 0xf0b84a : a < 5 ? 0xc78630 : 0x8a5420);
  }
  // A square-cut stone of green sea glass.
  g.stamp(-3, -10, ['.aab..', 'aabbc.', 'abbcc.', '.bcc..'], { a: 0xd8fff0, b: 0x58c8a8, c: 0x268078 });
  g.outline();
  for (const [x, y] of [[-3, -3], [3, -3], [-3, 3], [3, 3]]) g.set(x, y, INK);
  return g;
}

function cap(): PixelGrid {
  const g = new PixelGrid(17, 17, 8, 8);
  for (let y = -7; y <= 7; y++) for (let x = -7; x <= 7; x++) {
    const d = Math.hypot(x, y), ridge = Math.cos(Math.atan2(y, x) * 12) > 0, l = x + y;
    if (d > 6.7) continue;
    g.set(x, y, d > 4.9 ? (ridge ? (l < 2 ? 0xfaf6ee : 0xc2bcba) : 0x8f8b94) : l < -4 ? 0xff9a80 : l > 4 ? 0xa03038 : 0xdc4c46);
  }
  g.stamp(-2, -2, ['.w.w.', 'wwwww', '.www.', '..w..'], { w: 0xfff2e0 });
  for (const [x, y] of [[4, 3], [3, 4], [-5, 2], [2, 5]]) g.set(x, y, 0x9a6238); // rust
  g.outline();
  return g;
}

/** Dol hareubang: round-brimmed hat, bulging eyes, long nose, one hand above the other on the belly. */
function hareubang(): PixelGrid {
  const g = new PixelGrid(19, 27, 1, 1);
  const pal = { h: 0xc9ccc0, a: 0x9aa09c, b: 0x737a80, c: 0x505764, d: 0x343848, k: 0x20202e };
  g.stamp(0, 0, [
    '.....haaab.......',
    '....haaaaabc.....',
    '....haaabbbc.....',
    '..hhaaaabbbbcc...',
    '..ddddddddddddd..',
    '...haaaaabbbbc...',
    '..hahhaaahhabbc..',
    '..hhkkhahhkkabc..',
    '..hhkkhahhkkabc..',
    '..aahhaaahhabbc..',
    '...aaahaabbbbc...',
    '...aahhaaabbbc...',
    '...aaddddddbbc...',
    '....abbbbbbcc....',
    '..haaaccccbbbcc..',
    '.haaaaabbbbbbbcc.',
    '.haadaaabbbbdbcc.',
    '.haadhhhhhabdbcc.',
    '.haaddddddddbbcc.',
    '.aaabhhhhhhadbcc.',
    '.aaddddddddddbcc.',
    '.aaabbbbbbbbbbcd.',
    '.aabbbbbbbbbbccd.',
    '..bbbbbbbbbbccd..',
    '..ddddddddddddd..',
  ], pal);
  g.outline();
  return g;
}

/** A broken curve of jade-green celadon with an inlaid white crane. */
function celadon(): PixelGrid {
  const g = new PixelGrid(23, 21, 1, 1);
  g.stamp(0, 0, [
    '....hhhh.............',
    '..hhhaaaahhh.........',
    '.haaaaaaaaaahhhh.....',
    '.haaaaaaaaaaaaaahhh..',
    'haaaawaaaaaaaaaaaabe.',
    'haaaawwaaaaaawwaaabe.',
    'haaaaawwwaaawwwaabbe.',
    'haaaaaawwwwwwwaaabe..',
    '.haaaaakwwwwaaaabbe..',
    '.haaaaaaawwwwaaabbe..',
    '.haaaaaaaaaawwwabe...',
    '..haaabaaaaaaaarbe...',
    '..haaaabaaaaaabbe....',
    '..haaaaabaabbbbe.....',
    '...haabaabbbbee......',
    '...hbbbbbbbee........',
    '...ebbbbee...........',
    '....eee..............',
  ], { h: 0xe4f8de, a: 0x9ccfb2, b: 0x6ea892, e: 0xb58a62, w: 0xfcfff4, k: 0x2e3a44, r: 0xc05a48 });
  g.outline();
  return g;
}

const MAKE: Record<Key, () => PixelGrid> = { coins, watch, ring, cap, hareubang, celadon };

export function ensureLootSprites(scene: Phaser.Scene): void {
  for (const k of Object.keys(MAKE) as Key[]) {
    const key = `detector-${k}`;
    if (scene.textures.exists(key)) continue;
    const g = MAKE[k]();
    const tex = scene.textures.createCanvas(key, g.w, g.h)!;
    g.paint(tex.getContext());
    tex.refresh();
  }
}

export function findImage(scene: Phaser.Scene, f: Pick<Find, 'kind' | 'relic'>): { src: string; w: number; h: number } {
  const c = (scene.textures.get(findKey(f)) as Phaser.Textures.CanvasTexture).getSourceImage() as HTMLCanvasElement;
  return { src: c.toDataURL(), w: c.width, h: c.height };
}
