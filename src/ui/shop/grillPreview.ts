// Pixel-art Beach Grill previews for the Harbor shop card (v0.7), one per grill tier, on a dusk beach.
// Same 100x44 size and snapshot approach as the boat and rod previews in harborArt.ts. The three
// silhouettes match the grill scene: a squat red camping box on a table, a round black kettle on
// legs, and the wide basalt charcoal station with its long tangerine lid. Fish on the grate = slots.
import Phaser from 'phaser';
import { PALETTE } from '../../config/gameConfig';
import type { GrillLevel } from '../../config/upgradeData';
import { PREVIEW_H, PREVIEW_W } from './harborArt';

type G = Phaser.GameObjects.Graphics;

const INK = 0x120e1a;
const SEA_Y = 24, SAND_Y = 31;

const px = (g: G, c: number, x: number, y: number, w = 1, h = 1, a = 1): void => { g.fillStyle(c, a).fillRect(x, y, w, h); };

/** Violet dusk over the beach: sky bands with dithered seams, Seongsan on the horizon, sand. */
function backdrop(g: G): void {
  const sky = [0x3d3670, 0x5f4482, 0x92558a, 0xcb6f80, 0xf0a070];
  const band = SEA_Y / sky.length;
  for (let y = 0; y < SEA_Y; y++) {
    const i = Math.min(sky.length - 1, Math.floor(y / band));
    px(g, sky[i], 0, y, PREVIEW_W);
    if (i + 1 < sky.length && (y / band) % 1 >= 0.6) for (let x = y & 1; x < PREVIEW_W; x += 2) px(g, sky[i + 1], x, y);
  }
  for (const [x, y] of [[27, 3], [40, 7], [61, 2], [72, 8], [8, 14], [93, 13]]) px(g, 0xffe9c8, x, y, 1, 1, 0.8);
  // Seongsan Ilchulbong: flat crown, steep sides.
  [[4, 14], [3, 17], [2, 19], [0, 23], [0, 26]].forEach(([x, w], i) => px(g, 0x6b4678, x, SEA_Y - 5 + i, w));
  px(g, 0x4a4480, 0, SEA_Y, PREVIEW_W, SAND_Y - SEA_Y);
  px(g, 0xf6b886, 0, SEA_Y, PREVIEW_W);
  for (let i = 0; i < 16; i++) px(g, i % 3 ? 0x6e5a94 : 0xe89a80, (i * 29 + 5) % 97, SEA_Y + 2 + (i % 4), 4);
  px(g, 0xf3dcc4, 0, SAND_Y - 1, PREVIEW_W);
  px(g, 0xc08a68, 0, SAND_Y, PREVIEW_W, PREVIEW_H - SAND_Y);
  px(g, 0xa87058, 0, SAND_Y + 7, PREVIEW_W, PREVIEW_H - SAND_Y - 7);
  for (let i = 0; i < 26; i++) px(g, i % 2 ? 0xdba880 : 0x8e5a4c, (i * 37 + 3) % PREVIEW_W, SAND_Y + 1 + ((i * 5) % 12), 2);
}

/** A bed of coals, brightest in the middle rows. */
function coals(g: G, x: number, y: number, w: number, h: number): void {
  px(g, 0xc8381c, x, y, w, h);
  for (let i = 0; i < w; i++) {
    px(g, [0xffc04a, 0xff7a28, 0xffe08a, 0xe8501e][(i * 7 + y) % 4], x + i, y + ((i * 3) % h));
  }
}

/** A small grilled fish, 11x4 with its outline, head to the right. */
function fish(g: G, x: number, y: number): void {
  px(g, INK, x, y, 2, 4);
  px(g, INK, x + 2, y + 1, 9, 2);
  px(g, INK, x + 3, y, 7, 4);
  px(g, 0xe8b070, x + 3, y + 1, 7, 1);
  px(g, 0xb0683a, x + 3, y + 2, 7, 1);
  px(g, 0xb0683a, x + 1, y + 1, 1, 2);
  px(g, 0x5a2c1c, x + 5, y + 1, 1, 2);
  px(g, 0x5a2c1c, x + 7, y + 1, 1, 2);
}

function smoke(g: G, x: number, y: number): void {
  for (const [dx, dy, w] of [[0, 0, 2], [1, -2, 2], [0, -4, 3], [-1, -6, 2]]) px(g, 0xf4e0dc, x + dx, y + dy, w, 1, 0.55 + dy * 0.05);
}

/** Rows centred on cx: outline, then base, lit left third and shaded right third. */
function rounded(g: G, cx: number, y: number, halves: number[], tones: [number, number, number]): void {
  halves.forEach((hw, i) => {
    px(g, INK, cx - hw - 1, y + i, hw * 2 + 2);
    px(g, tones[1], cx - hw, y + i, hw * 2);
    px(g, tones[0], cx - hw + 1, y + i, Math.max(1, Math.round(hw * 0.4)));
    px(g, tones[2], cx + Math.round(hw * 0.45), y + i, hw - Math.round(hw * 0.45));
  });
}

/** Lv.1: squat red firebox on folding wire legs, on a wooden table. */
function camping(g: G): void {
  // Table: lit top, front lip, two legs into the sand.
  px(g, INK, 13, 33, 74, 7);
  px(g, 0xd09a5c, 14, 34, 72, 2);
  px(g, 0xecc080, 14, 34, 72, 1);
  px(g, 0x8a5430, 14, 36, 72, 3);
  for (let x = 25; x < 86; x += 13) px(g, 0x5e3620, x, 34, 1, 5);
  for (const x of [19, 76]) { px(g, INK, x, 40, 6, 4); px(g, 0x6e4228, x + 1, 39, 4, 5); }
  px(g, 0x6a4028, 33, 35, 34, 1); // shadow under the box
  // Folding wire legs.
  for (const s of [-1, 1]) for (let i = 0; i < 5; i++) {
    px(g, INK, 50 + s * (11 + i) - 1, 29 + i, 3);
    px(g, 0xb8b4c4, 50 + s * (11 + i), 29 + i);
  }
  // Firebox.
  px(g, INK, 32, 20, 36, 10); px(g, INK, 33, 19, 34, 12);
  px(g, 0xc8442a, 33, 21, 34, 8);
  px(g, 0xf07a4a, 34, 21, 32, 1); px(g, 0xe05c38, 34, 22, 8, 5);
  px(g, 0x8a2a20, 34, 28, 32, 2); px(g, 0x9c3022, 61, 22, 6, 6);
  for (const x of [41, 47, 53]) { px(g, INK, x, 24, 5, 3); coals(g, x + 1, 25, 3, 1); }
  // Side handles, coals and grate.
  for (const x of [29, 68]) { px(g, INK, x, 22, 3, 4); px(g, 0xb8b4c4, x + 1, 23, 1, 2); }
  coals(g, 35, 18, 30, 2);
  px(g, INK, 32, 17, 36); px(g, 0x8e889c, 33, 17, 34);
  for (let x = 36; x < 66; x += 3) px(g, 0x4a4352, x, 17);
  fish(g, 45, 13);
  smoke(g, 57, 11);
}

/** Lv.2: glossy black kettle, dome raised over two fish, three legs and two wheels. */
function kettle(g: G): void {
  const black: [number, number, number] = [0x4c4458, 0x2a2432, 0x1a161e];
  px(g, 0x6e4640, 30, 41, 42, 2); // shadow on the sand
  // Legs, axle and wheels.
  for (let i = 0; i < 13; i++) {
    for (const s of [-1, 1]) { const x = 50 + s * (7 + Math.floor(i * 0.6)); px(g, INK, x - 1, 28 + i, 3); px(g, 0x9a94a8, x, 28 + i); }
    px(g, INK, 49, 28 + i, 3); px(g, 0x6c6678, 50, 28 + i);
  }
  px(g, INK, 36, 37, 28, 2); px(g, 0x8e889c, 37, 37, 26);
  for (const x of [36, 64]) {
    px(g, INK, x - 3, 37, 7, 5); px(g, INK, x - 2, 36, 5, 7);
    px(g, 0x4a4352, x - 2, 37, 5, 5); px(g, 0xd8d2dc, x - 1, 38, 3, 3); px(g, INK, x, 39);
  }
  // Ash catcher and bowl.
  px(g, INK, 43, 28, 14, 4); px(g, 0xb8b4c4, 44, 29, 12, 2); px(g, 0x7c7688, 50, 30, 6);
  rounded(g, 50, 19, [18, 18, 17, 16, 15, 13, 11, 8], black);
  px(g, INK, 43, 27, 14);
  px(g, 0xc8c2d4, 38, 21, 4); px(g, 0x8e889c, 39, 22, 2); // gloss
  // Open mouth: coal glow and two fish on the grate.
  px(g, INK, 31, 11, 38, 8);
  px(g, 0x7a2416, 33, 12, 34, 5);
  coals(g, 33, 16, 34, 2);
  px(g, 0xa8a2b4, 32, 18, 36);
  fish(g, 37, 14); fish(g, 52, 14);
  // Domed lid with vent and wood handle.
  rounded(g, 50, 4, [8, 12, 14, 16, 17, 18, 18], black);
  px(g, INK, 42, 3, 16);
  px(g, 0xece6f0, 39, 7, 2); px(g, 0xc8c2d4, 37, 8, 3); px(g, 0x8e889c, 36, 9, 2);
  px(g, 0xa8a2b4, 32, 11, 36);
  px(g, INK, 45, 1, 10, 3); px(g, 0xd09a5c, 46, 2, 8); px(g, 0x8a5430, 46, 3, 8);
  px(g, 0x8e889c, 58, 6, 4);
}

/** Lv.3: wide basalt charcoal station, long tangerine lid propped at the back, three fish. */
function station(g: G): void {
  px(g, 0x6e4640, 10, 41, 82, 2);
  // Lid, propped open behind the grate.
  px(g, INK, 14, 3, 72, 12); px(g, INK, 16, 2, 68, 13);
  px(g, PALETTE.tangerine, 15, 4, 70, 9);
  px(g, 0xffc86a, 17, 3, 66, 1); px(g, 0xffb44a, 16, 4, 68, 2);
  px(g, PALETTE.tangerineDark, 15, 10, 70, 3); px(g, 0x7a3c16, 15, 13, 70, 1);
  px(g, INK, 33, 6, 34, 3); px(g, 0xe8e2ec, 34, 7, 32); px(g, INK, 37, 5, 2); px(g, INK, 61, 5, 2);
  for (const x of [18, 80]) { px(g, INK, x - 1, 14, 4, 6); px(g, 0x8e889c, x, 14, 2, 5); }
  // Heat behind the grate, then the grate.
  px(g, 0x7a2416, 21, 15, 58, 4);
  coals(g, 21, 18, 58, 2);
  px(g, INK, 10, 20, 80, 2); px(g, 0xa8a2b4, 11, 20, 78);
  for (let x = 14; x < 88; x += 4) px(g, 0x4a4352, x, 20);
  for (const x of [24, 45, 66]) fish(g, x, 16);
  // Firebox: stacked basalt with glowing vents.
  px(g, INK, 10, 22, 80, 18);
  px(g, PALETTE.basaltLight, 11, 22, 78, 2);
  px(g, 0x3a3442, 11, 24, 78, 11);
  px(g, PALETTE.basalt, 11, 32, 78, 7);
  for (let r = 0; r < 3; r++) {
    px(g, PALETTE.basaltDark, 11, 27 + r * 4, 78);
    for (let x = 16 + (r % 2) * 7; x < 88; x += 14) px(g, PALETTE.basaltDark, x, 24 + r * 4, 1, 4);
  }
  px(g, 0x6a6276, 11, 22, 1, 16);
  for (const x of [20, 43, 66]) { px(g, INK, x, 27, 14, 5); coals(g, x + 1, 28, 12, 3); for (let i = 3; i < 12; i += 3) px(g, INK, x + i, 28, 1, 3); }
  px(g, INK, 13, 40, 10, 3); px(g, INK, 77, 40, 10, 3);
  px(g, 0x4a4352, 14, 40, 8, 2); px(g, 0x4a4352, 78, 40, 8, 2);
}

/** A grill tier (1-3) on the dusk beach, as an image. */
export function snapshotGrill(scene: Phaser.Scene, level: GrillLevel, cb: (img: HTMLImageElement) => void): void {
  const rt = scene.make.renderTexture({ x: 0, y: 0, width: PREVIEW_W, height: PREVIEW_H }, false);
  const g = scene.make.graphics({}, false);
  backdrop(g);
  [camping, kettle, station][level - 1](g);
  rt.draw(g, 0, 0);
  g.destroy();
  rt.snapshot((res) => {
    if (res instanceof HTMLImageElement) {
      if (res.complete) cb(res);
      else res.addEventListener('load', () => cb(res), { once: true });
    }
    rt.destroy();
  });
}
