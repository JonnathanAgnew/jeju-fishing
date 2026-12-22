// Pixel sprites for the crab-pot haul: Jeju Snow Crab, Spiny Lobster, Jeju Shrimp, their tiny in-pot
// silhouettes, and the wire pot itself. Also exported as data URLs for the DOM panels.
import type Phaser from 'phaser';
import type { LootKind } from '../../config/trapData';
import { INK, PixelGrid } from '../boat/pixelGrid';

export const POT_W = 40;
export const POT_H = 28;
/** Texture keys. */
export const CRITTER: Record<LootKind, string> = { crab: 'trap-crab', lobster: 'trap-lobster', shrimp: 'trap-shrimp' };
export const MINI: Record<LootKind, string> = { crab: 'trap-mini-crab', lobster: 'trap-mini-lobster', shrimp: 'trap-mini-shrimp' };

function bake(scene: Phaser.Scene, key: string, g: PixelGrid): void {
  if (scene.textures.exists(key)) return;
  const tex = scene.textures.createCanvas(key, g.w, g.h)!;
  g.paint(tex.getContext());
  tex.refresh();
}

/** Snow crab from above: a small pebbled shell slung between long jointed legs. */
function crab(): PixelGrid {
  const g = new PixelGrid(33, 21, 16, 10);
  const base = 0xe2703a, hi = 0xf9a862, pale = 0xffd9a0, lo = 0xb0452e, deep = 0x7c2a2c;
  for (const s of [-1, 1]) {
    // [hip y, knee x, knee y, tip x, tip y] from the front pair to the back pair.
    const legs = [[-1, 10, -7, 14, -3], [1, 12, -3, 15, 3], [2, 11, 2, 14, 7], [4, 8, 5, 10, 9]];
    legs.forEach(([hy, kx, ky, tx, ty], i) => {
      g.line(s * 5, hy, s * kx, ky, i % 2 ? base : hi);
      g.line(s * 5, hy + 1, s * (kx - 1), ky + 1, lo);
      g.line(s * kx, ky, s * tx, ty, base);
      g.set(s * kx, ky, pale);
      g.set(s * tx, ty, deep);
    });
    // Slim claws reaching forward.
    g.line(s * 4, -4, s * 7, -8, base);
    g.line(s * 4, -3, s * 6, -6, lo);
    g.set(s * 6, -9, hi); g.set(s * 5, -9, pale); g.set(s * 7, -9, base); g.set(s * 4, -8, pale);
  }
  const rows = [3, 5, 6, 7, 7, 7, 6, 5, 3];
  rows.forEach((w, i) => {
    const y = i - 4;
    for (let x = -w; x <= w; x++) {
      const rim = Math.abs(x) >= w - 1;
      g.set(x, y, y <= -3 ? hi : y >= 3 ? lo : rim ? (y > 0 ? lo : base) : x < 1 && y < 0 ? hi : base);
    }
  });
  for (const [x, y] of [[-3, -2], [2, -1], [-1, 0], [4, 1], [-4, 1], [1, 2]]) g.set(x, y, pale);
  for (const [x, y] of [[3, -2], [-2, 2], [0, -1]]) g.set(x, y, lo);
  g.outline();
  for (const s of [-1, 1]) { g.set(s * 2, -5, INK); g.set(s * 2, -6, 0xffffff); }
  return g;
}

/** Spiny lobster, side on: whip antennae, armoured head, banded tail and a wide fan. */
function lobster(): PixelGrid {
  const g = new PixelGrid(43, 19, 0, 0);
  const base = 0xb8362f, hi = 0xe8694a, pale = 0xffc58a, lo = 0x842638, deep = 0x561c34;
  // Tail fan (left), then six banded segments arching up to the carapace.
  g.stamp(1, 9, ['.hhb', 'hhbb', 'bbll', '.bbl', '..dd'], { h: hi, b: base, l: lo, d: deep });
  for (let i = 0; i < 6; i++) {
    const x = 5 + i * 3, top = 8 - Math.round(Math.sin(((i + 1) / 7) * Math.PI) * 2) - (i > 3 ? 1 : 0);
    const bot = 13 + (i > 1 ? 0 : -1);
    for (let y = top; y <= bot; y++) for (let k = 0; k < 3; k++) {
      g.set(x + k, y, k === 2 ? lo : y === top ? pale : y < top + 3 ? hi : y > bot - 2 ? lo : base);
    }
    g.set(x + 1, bot + 1, deep); // swimmerets
  }
  // Carapace with spines along the top.
  const cw = [[23, 5, 13], [24, 5, 14], [25, 4, 14], [26, 4, 14], [27, 4, 14], [28, 5, 14], [29, 5, 13], [30, 6, 13], [31, 7, 12], [32, 8, 11]];
  for (const [x, t, b] of cw) for (let y = t; y <= b; y++) g.set(x, y, y === t ? pale : y < t + 3 ? hi : y > b - 3 ? lo : base);
  for (const [x, y] of [[24, 4], [27, 3], [30, 5]]) g.set(x, y, pale);
  for (const [x, y] of [[25, 8], [28, 9], [26, 11], [30, 9]]) g.set(x, y, pale);
  // Legs.
  for (const [x, dx] of [[23, -2], [26, -1], [29, 1], [31, 3]]) { g.line(x, 14, x + dx, 17, base); g.set(x + dx, 17, deep); }
  // Whip antennae: thick at the base, sweeping back over the body.
  g.line(32, 7, 36, 3, hi); g.line(33, 7, 37, 3, base); g.line(37, 3, 41, 1, hi);
  g.line(33, 9, 38, 7, hi); g.line(38, 7, 41, 7, base);
  g.outline();
  g.set(30, 7, INK); g.set(31, 7, 0xffffff);
  return g;
}

/** Jeju shrimp: a curled, glassy pink comma with feelers. */
function shrimp(): PixelGrid {
  const g = new PixelGrid(20, 14, 0, 0);
  g.stamp(1, 1, [
    '.....hhhhh......a.',
    '...hhpPhPPhh...a..',
    '..hpPbpPbpPphha...',
    '.hpbbpPbpPbPPkp...',
    '.pPb.....bpPPppaaa',
    '.bP......bb.bb....',
    '.pb......b..b.....',
    '.fbf..............',
    'ff.ff.............',
    'f...f.............',
  ], { h: 0xffd3bd, p: 0xf79a80, P: 0xfab49c, b: 0xd8604f, a: 0xc8584c, k: 0x141020, f: 0xe8503f });
  g.outline();
  return g;
}

const mini: Record<LootKind, string[]> = {
  crab: ['w.w.....w.w', '.w.www.w.w.', '.wwwwwwwww.', 'w.wwwwwww.w', '.wwwwwwwww.', 'w..w.w.w..w'],
  lobster: ['............w..', 'w..wwwwwww.w.w.', 'wwwwwwwwwwww.w.', '.wwwwwwwwwwww..', 'w...w.w.w.w....'],
  shrimp: ['..wwww..', '.wwwwwww', 'ww..w.w.', 'w.......'],
};

/** Wire pot: an open frame and mesh, drawn over the catch so it shows through. */
function pot(): PixelGrid {
  const g = new PixelGrid(POT_W, POT_H, 0, 0);
  const w = POT_W - 2, h = POT_H - 2;
  // Rounded shoulders: how far the frame pulls in at each row.
  const inset = (y: number) => (y < 2 ? 5 - y * 2 : y < 4 ? 1 : 0);
  // Steel frame, 2px, with zinc corners and a rust streak or two.
  for (let y = 0; y <= h; y++) {
    const i = inset(y);
    for (const k of [0, 1]) { g.set(1 + i + k, y + 1, k ? 0x8fa6a4 : 0xdfe8d8); g.set(w - i - k, y + 1, k ? 0x74898c : 0x4e6268); }
  }
  for (let x = 6; x <= w - 5; x++) { g.set(x, 1, 0xf2f4e2); g.set(x, 2, 0x93a8a6); }
  for (let x = 1; x <= w; x++) { g.set(x, h, 0x8fa6a4); g.set(x, h + 1, 0x4e6268); }
  for (const [x, y] of [[1, 20], [2, 21], [37, 8], [37, 9], [12, h], [28, h]]) g.set(x, y, 0xb0683a);
  g.outline();
  // Then the open diamond mesh, thin and unoutlined so the catch shows through.
  for (let y = 2; y < h - 1; y++) {
    for (let x = 2 + inset(y); x < w - 2 - inset(y); x++) {
      const a = (x + y + 1) % 9 === 0, b = (x - y + 91) % 9 === 0;
      if ((a || b) && !g.filled(x + 1, y + 1)) g.set(x + 1, y + 1, a && b ? 0xfaf4d8 : y < 10 ? 0xc3cdbb : 0x93a8a0);
    }
  }
  // Orange float lashed to the shoulder: it brings the pot back up if the rope goes.
  g.stamp(29, 0, ['.oooo.', 'ohhooo', 'ohooor', 'wwwwww', 'ooorrr', '.orrr.'], { o: 0xf28a30, h: 0xffcf8a, r: 0xb8541e, w: 0xfff2d8 });
  return g;
}

export function ensureTrapSprites(scene: Phaser.Scene): void {
  bake(scene, CRITTER.crab, crab());
  bake(scene, CRITTER.lobster, lobster());
  bake(scene, CRITTER.shrimp, shrimp());
  bake(scene, 'trap-pot', pot());
  for (const k of Object.keys(mini) as LootKind[]) {
    const g = new PixelGrid(mini[k][0].length, mini[k].length, 0, 0);
    g.stamp(0, 0, mini[k], { w: 0xffffff });
    bake(scene, MINI[k], g);
  }
}

/** A sprite as an <img> source for the DOM panels, with its size in world pixels. */
export function critterImage(scene: Phaser.Scene, kind: LootKind): { src: string; w: number; h: number } {
  const c = (scene.textures.get(CRITTER[kind]) as Phaser.Textures.CanvasTexture).getSourceImage() as HTMLCanvasElement;
  return { src: c.toDataURL(), w: c.width, h: c.height };
}
