// Your wall: what the regulars gave you, hung at all three locations. The pictures are painted at 2 px per world px and
// measure their world size, so they are never scaled by hand.
import type Phaser from 'phaser';
import type { RegularId, WallItem } from '../../config/regularsData';
import { css, rgb } from '../art';
import { addHiResTexture, SPRITE_DENSITY } from '../hires';
import { REGULAR_COLORS } from './regularArt';

export type WallPlace = 'grill' | 'truck' | 'sushi';
/** Where each wall hangs, in world px. The 3D sets line their props up with these. */
export const WALL_AT: Record<WallPlace, { x: number; y: number; w: number; h: number }> = {
  // On its two posts between the first guest and the cook. Left of the grill, the juice stand's spice shelf and the 3D cooler need the space.
  grill: { x: 99, y: 70, w: 50, h: 38 },
  truck: { x: 66, y: 122, w: 208, h: 15 },
  sushi: { x: 124, y: 144, w: 232, h: 12 },
};

export const wallKey = (place: WallPlace, items: WallItem[]): string => `wall-${place}-${items.map((i) => `${i.id}.${i.kind}`).join('+') || 'empty'}`;

type Ctx = CanvasRenderingContext2D;
const box = (c: Ctx, col: number, x: number, y: number, w = 1, h = 1, a = 1) => { c.fillStyle = css(rgb(col), a); c.fillRect(x, y, w, h); };
const INK = 0x1c1420, SHADE = 0x0c0810;

/** What makes each regular's tiny Polaroid theirs: backdrop, hat or hair, skin, coat, and beard for the Captain. */
const FACES: Record<RegularId, { sky: number; ground: number; top: number; brim: number; skin: number; coat: number; chin: number | null }> = {
  moon: { sky: 0x7cc4e8, ground: 0x2a88a8, top: 0xf8f6ec, brim: 0x1c3060, skin: 0xe0a878, coat: 0x2c4a86, chin: 0xf6f6f2 },
  bora: { sky: 0x9ae4ec, ground: 0x2ab4bc, top: 0xffe08a, brim: 0xe0a850, skin: 0xd8935a, coat: 0x20607a, chin: null },
  baek: { sky: 0x8a4a3e, ground: 0xb0643c, top: 0xb03a5c, brim: 0x7a2444, skin: 0xf0c8a0, coat: 0xf0b83a, chin: null },
  haneul: { sky: 0x2c2868, ground: 0x181a40, top: 0x9a78e0, brim: 0x3a2430, skin: 0xf2ccaa, coat: 0x4a7a6a, chin: null },
  sora: { sky: 0xffb870, ground: 0xf0cc30, top: 0xa8452a, brim: 0xa8452a, skin: 0xf6d4b4, coat: 0xf6efdc, chin: null },
  elder: { sky: 0xa8dcec, ground: 0x5a9a4a, top: 0xfafaf4, brim: 0xe0e0e0, skin: 0xd8a47a, coat: 0x3f9a6a, chin: null },
};

/** The keepsakes again, small enough for a wall: at most 13 by 13. */
const TINY: Record<RegularId, { rows: string[]; pal: Record<string, number> }> = {
  moon: {
    rows: ['.....kkk.....', '....kbbbk....', '...kyyyybk...', '..kyLyyyybk..', '..kyLyyyybk..', '..kyLyyyybk..', '..kyLyyyybk..', '.kyyLyyyybbk.', 'kyyyyyyyyybbk', 'kbbbbbbbbbbbk', '.kkkkkdkkkkk.', '.....krk.....', '......k......'],
    pal: { k: INK, y: 0xe8ae40, L: 0xfff0a0, b: 0xa86a24, d: 0x6a4420, r: 0xd8503a },
  },
  bora: {
    rows: ['........kkkk.', '......kkttttk', '.....kLtttttk', '....kLttttpk.', '...kLttttppk.', '...kLttpppk..', '..kLttpppttk.', '..kLtppptttk.', '.kLttppttttk.', '.kLtttttttttk', 'kdddddddddddk', 'kddddddddddkk', '.kkkkkkkkkkk.'],
    pal: { k: INK, t: 0x2fc4b8, L: 0xb0fff4, p: 0xff7a9a, d: 0x1a7a8a },
  },
  baek: {
    rows: ['.........kkk.', '........kyyyk', '.......kRrryk', '......kRrrkk.', '.....kRrrk...', '....kRrrk....', '...kyrrk.....', '..kjjyk......', '..kjjk.......', '.kyyk........', 'kykk..b..b...', '.k.bbb.bb.bb.'],
    pal: { k: INK, y: 0xffd04a, R: 0xf08aa8, r: 0xc04a70, j: 0x4a485c, b: 0x4a6ab0 },
  },
  haneul: {
    rows: ['kc.........ck', '.kc.......ck.', '..kc.....ck..', '...kckkkck...', '..kvvyyyvvk..', '.kLvvvvvvvvk.', '.kLvvmmvvvvk.', '.kvvvmvvvvvk.', '..kvvmmvvvk..', '..kvvvvvvdk..', '...kvvvvdk...', '....kvvdk....', '.....kkk.....'],
    pal: { k: INK, c: 0xc08a54, v: 0x9a78e0, L: 0xd0bcff, d: 0x6a4ab0, y: 0xe8c060, m: 0xfff0c0 },
  },
  sora: {
    rows: ['.....kkk.....', '....k...k....', 'kkkkkkkkkkkkk', 'kwwwwwwwwwwwk', 'kwppppppppnwk', 'kwoooooooonwk', 'kwoyyooowonwk', 'kwyyyyyywwywk', 'kwsyysskkkkwk', 'kwssysssssswk', 'kwwwwwwwwwwwk', 'kkkkkkkkkkkkk'],
    pal: { k: 0x5a3218, w: 0xd89a54, p: 0x7a4a8a, n: 0x5a3a6a, o: 0xf0805a, y: 0xffe08a, s: 0x33609a },
  },
  elder: {
    rows: ['...kkkkkkk...', '..kLLLLLLsk..', '.kLsssssssdk.', '.kkkkkkkkkkk.', '..kswkskwdk..', '..ksssLssdk..', '..ksskkksdk..', '.kLsssssssdk.', '.kLLLLsssddk.', '.kdddLLLLsdk.', '.kLssddddsdk.', '.ksssssssddk.', '.kkkkkkkkkkk.'],
    pal: { k: INK, s: 0x8c8898, L: 0xbcb8c6, d: 0x5c586a, w: 0xf4f2f8 },
  },
};

type Size = { w: number; h: number };
type Spot = Size & { x: number; y: number };
const NOTE: Size = { w: 13, h: 12 }, PHOTO: Size = { w: 13, h: 15 };
const sizeOf = (i: WallItem): Size => (i.kind === 'note' ? NOTE : i.kind === 'polaroid' ? PHOTO : { w: 13, h: TINY[i.id].rows.length });

/** Handwriting on cream paper with the regular's colored corner. */
function note(c: Ctx, id: RegularId, x: number, y: number): void {
  const col = REGULAR_COLORS[id];
  box(c, 0xb8a47c, x, y, 13, 12); box(c, 0xfff6d8, x, y, 12, 11);
  box(c, 0x6a6078, x + 2, y + 3, 7, 1); box(c, 0x6a6078, x + 2, y + 5, 8, 1); box(c, 0x6a6078, x + 2, y + 7, 5, 1);
  box(c, col, x + 8, y + 8, 4, 3); box(c, 0xfff6d8, x + 8, y + 8, 1, 1);
}
function photo(c: Ctx, id: RegularId, x: number, y: number): void {
  const f = FACES[id];
  box(c, 0xa8a094, x, y, 13, 15); box(c, 0xffffff, x, y, 12, 14);
  box(c, f.sky, x + 1, y + 1, 10, 6); box(c, f.ground, x + 1, y + 7, 10, 4);
  box(c, f.top, x + 3, y + 2, 6, 2); box(c, f.brim, x + 3, y + 4, 6, 1); box(c, f.brim, x + 3, y + 5, 1, 3); box(c, f.brim, x + 8, y + 5, 1, 3);
  box(c, f.skin, x + 4, y + 5, 4, 4); box(c, INK, x + 4, y + 6); box(c, INK, x + 7, y + 6);
  if (f.chin !== null) box(c, f.chin, x + 4, y + 7, 4, 2);
  box(c, f.coat, x + 3, y + 9, 6, 2); box(c, REGULAR_COLORS[id], x + 4, y + 12, 4, 1);
}
function keepsake(c: Ctx, id: RegularId, x: number, y: number): void {
  const { rows, pal } = TINY[id];
  rows.forEach((r, j) => [...r].forEach((ch, i) => { if (pal[ch] !== undefined) box(c, pal[ch], x + i, y + j); }));
}
function hang(c: Ctx, item: WallItem, x: number, y: number): void {
  if (item.kind !== 'keepsake') { const s = sizeOf(item); box(c, SHADE, x + 1, y + 1, s.w, s.h, 0.4); }
  (item.kind === 'note' ? note : item.kind === 'polaroid' ? photo : keepsake)(c, item.id, x, y);
}
/** A round pin, or a magnet, in the regular's color. */
function pin(c: Ctx, col: number, x: number, y: number): void {
  box(c, INK, x - 1, y, 4, 3, 0.55); box(c, col, x - 1, y - 1, 3, 3); box(c, 0xffffff, x - 1, y - 1, 1, 1, 0.8);
}
function hangAll(c: Ctx, items: WallItem[], spots: Spot[], pinned: boolean): void {
  spots.forEach((s, i) => { hang(c, items[i], s.x, s.y); if (pinned) pin(c, REGULAR_COLORS[items[i].id], s.x + Math.floor(s.w / 2), s.y); });
}

const FRAME = 4, LEGS = 6;
/** The grill's cork board. It fills up in rows, spread out while there is room, and still hangs with one card before the first gift. */
function paintBoard(c: Ctx, items: WallItem[], w: number, full: number): void {
  const h = full - LEGS;
  for (const x of [10, w - 16]) { box(c, INK, x, h, 6, LEGS); box(c, 0x8a5a30, x + 1, h, 4, LEGS); box(c, 0xc08850, x + 1, h, 1, LEGS); }
  box(c, INK, 0, 0, w, h); box(c, 0x8a5a30, 1, 1, w - 2, h - 2); box(c, 0xc08850, 1, 1, w - 2, 1); box(c, 0xc08850, 1, 1, 1, h - 2); box(c, 0x5a3a20, 1, h - 2, w - 2, 1);
  box(c, 0x4a2e1c, FRAME - 1, FRAME - 1, w - FRAME * 2 + 2, h - FRAME * 2 + 2); box(c, 0xb0804e, FRAME, FRAME, w - FRAME * 2, h - FRAME * 2);
  for (let i = 0; i < 520; i++) {
    const x = FRAME + ((i * 37 + i * i * 5) % (w - FRAME * 2)), y = FRAME + ((i * 53 + ((i * i) >> 3) * 7) % (h - FRAME * 2));
    box(c, [0x9a6c3e, 0xc4945e, 0x8a5e34][i % 3], x, y);
  }
  box(c, 0x5a3a20, FRAME, FRAME, w - FRAME * 2, 1, 0.6);
  if (!items.length) {
    const x = w / 2 - 12, y = h / 2 - 9;
    box(c, SHADE, x + 1, y + 1, 25, 18, 0.4); box(c, 0xb8a47c, x, y, 25, 18); box(c, 0xfff6d8, x, y, 24, 17);
    // One small fish, drawn by hand.
    box(c, 0x3fa8b0, x + 7, y + 7, 8, 5); box(c, 0x3fa8b0, x + 9, y + 6, 4, 7); box(c, 0x3fa8b0, x + 16, y + 6, 2, 7); box(c, 0x3fa8b0, x + 15, y + 8, 1, 3); box(c, 0xfff6d8, x + 9, y + 8);
    pin(c, 0xe0503c, x + 12, y + 1);
    return;
  }
  hangAll(c, items, boardSpots(items, w, full), true);
}
function boardSpots(items: WallItem[], w: number, full: number): Spot[] {
  const n = items.length, rows = n < 4 ? 1 : n < 9 ? 2 : n < 13 ? 3 : 4, ih = full - LEGS - FRAME * 2, iw = w - FRAME * 2, out: Spot[] = [];
  for (let r = 0, k = 0; r < rows; r++) {
    const count = Math.ceil((n - k) / (rows - r));
    for (let i = 0; i < count; i++, k++) {
      const s = sizeOf(items[k]), loose = rows < 3 ? 1 : 0;
      out.push({ ...s, x: Math.round(FRAME + (iw * (i + 0.5)) / count - s.w / 2), y: Math.round(FRAME + (ih * (r + 0.5)) / rows - s.h / 2) + (((k * 5) % 3) - 1) * loose * 2 });
    }
  }
  return out;
}

/** `n` slots side by side in the middle of `w`, no wider apart than `most`: the left edge of something `iw` wide in each. */
function inSlots(n: number, w: number, most: number, iw: number): number[] {
  const sw = Math.min(most, Math.floor(w / n)), x0 = Math.floor((w - sw * n) / 2);
  return Array.from({ length: n }, (_, i) => x0 + i * sw + Math.floor((sw - iw) / 2));
}
/** The truck's magnets hang straight on the steel. */
const magnetSpots = (items: WallItem[], w: number, h: number): Spot[] => inSlots(items.length, w, 30, NOTE.w).map((x, i) => {
  const s = sizeOf(items[i]);
  return { ...s, x, y: Math.floor((h - s.h) / 2) + (i % 2 ? 2 : -1) };
});
/** The restaurant's frames: dark lacquer, a mat in the regular's color, and what they gave you. */
const FRAME_W = 21;
const frameSpots = (items: WallItem[], w: number, h: number): Spot[] => inSlots(items.length, w, 32, FRAME_W).map((x, i) => {
  const s = sizeOf(items[i]);
  return { ...s, x: x + (FRAME_W - s.w) / 2, y: Math.floor((h - 1 - s.h) / 2) };
});
function paintFrames(c: Ctx, items: WallItem[], w: number, h: number): void {
  const spots = frameSpots(items, w, h);
  spots.forEach((s, i) => {
    const fw = FRAME_W, px = s.x - (fw - s.w) / 2, fh = h - 1;
    box(c, SHADE, px + 1, 1, fw, fh, 0.6); box(c, 0x6e4424, px, 0, fw, fh); box(c, 0xf0c888, px, 0, fw, 1); box(c, 0xd8a868, px, 1, 1, fh - 2);
    box(c, REGULAR_COLORS[items[i].id], px + 2, 2, fw - 4, fh - 4); box(c, 0x2a2230, px + 3, 3, fw - 6, fh - 6);
  });
  hangAll(c, items, spots, false);
}
const SPOTS: Record<WallPlace, (items: WallItem[], w: number, h: number) => Spot[]> = { grill: boardSpots, truck: magnetSpots, sushi: frameSpots };

/** Where each item hangs, in world px from the wall's top left. */
export function wallSpots(place: WallPlace, items: WallItem[]): Spot[] {
  const { w, h } = WALL_AT[place], d = SPRITE_DENSITY;
  return SPOTS[place](items, w * d, h * d).map((s) => ({ x: s.x / d, y: s.y / d, w: s.w / d, h: s.h / d }));
}
/** The item closest to a point on the wall, or 0 on an empty wall. */
export function wallItemAt(place: WallPlace, items: WallItem[], x: number, y: number): number {
  const off = wallSpots(place, items).map((s) => Math.hypot(s.x + s.w / 2 - x, s.y + s.h / 2 - y));
  return Math.max(0, off.indexOf(Math.min(...off)));
}

const PAINT: Record<WallPlace, (c: Ctx, items: WallItem[], w: number, h: number) => void> = { grill: paintBoard, truck: (c, items, w, h) => hangAll(c, items, magnetSpots(items, w, h), true), sushi: paintFrames };

/** The wall at `place`, 2 px per world px. Blank at the truck and the restaurant until the first gift. */
export function wallCanvas(place: WallPlace, items: WallItem[]): HTMLCanvasElement {
  const { w, h } = WALL_AT[place], el = document.createElement('canvas');
  el.width = w * SPRITE_DENSITY; el.height = h * SPRITE_DENSITY;
  if (items.length || place === 'grill') PAINT[place](el.getContext('2d')!, items, el.width, el.height);
  return el;
}

/** The same picture as a Phaser texture that measures WALL_AT's size: place it at (x, y) with origin 0 and leave its scale at 1. */
export function wallTexture(scene: Phaser.Scene, place: WallPlace, items: WallItem[]): string {
  const key = wallKey(place, items);
  if (!scene.textures.exists(key)) addHiResTexture(scene, key, wallCanvas(place, items));
  return key;
}
