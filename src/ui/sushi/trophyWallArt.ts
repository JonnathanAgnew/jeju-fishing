// The trophy wall at the sushi counter: a low cypress wall with a board for each Legendary, the fish on it and a brass
// plate under it. The 2D set hangs each mount as one picture, the 3D set as the same layers standing out from the wall.
// Everything is painted at two pixels per world unit, like the fish.
import type Phaser from 'phaser';
import type { LegendMount } from '../../systems/LegendWall';
import { canvasOf, css, rgb } from '../art';
import { fishSpec } from '../fish/fishSpecs';
import { paintFish } from '../fish/paintFish';
import { hash } from '../hallabong/px';
import { addHiResTexture } from '../hires';
import { MOUNT, mountAt, TROPHY_WALL } from './layout';
import { mix } from './plateArt';

const D = 2;
const WALL = 'trophy-wall';
const CEDAR = { lit: 0x7c4a34, mid: 0x5a3228, low: 0x452420, joint: 0x2c1518 };
const CYPRESS = { lit: 0xf0d09a, mid: 0xc99a62, low: 0x8a5f38, deep: 0x553620 };
const BOARD = { lit: 0xf2cf92, top: 0xd9a566, low: 0xb67c46, edge: 0x6e4226, grain: 0x9a6538 };
const BRASS = { shine: 0xfff2b0, top: 0xf2ca5c, low: 0xb98428, edge: 0x5c3a14, ink: 0x4a2c0c };

/** Names a mount's picture: the same for the same record in both graphics modes, and blank about a bare board. */
export const mountKey = (m: LegendMount | null): string => (m ? `trophy-mount-${m.id}-${m.weight}` : 'trophy-mount');

function sheet(w: number, h: number): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D; px: (c: number, x: number, y: number, pw?: number, ph?: number, a?: number) => void } {
  const canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return { canvas, ctx, px: (c, x, y, pw = 1, ph = 1, a = 1) => { ctx.fillStyle = css(rgb(c), a); ctx.fillRect(x, y, pw, ph); } };
}

/** Dark cedar planks under a pale cypress cap, closed off by a post on the guests' side. */
export function paintWall(): HTMLCanvasElement {
  const w = TROPHY_WALL.w * D, h = TROPHY_WALL.h * D, { canvas, px } = sheet(w, h);
  for (let x = 0; x < w; x++) for (let y = 0; y < h; y++) {
    const plank = Math.floor(x / 10), n = hash(x, (y >> 3) + plank * 5);
    px(x % 10 === 9 ? CEDAR.joint : x % 10 === 0 ? CEDAR.lit : n > 0.78 ? CEDAR.lit : n < 0.24 ? CEDAR.low : CEDAR.mid, x, y);
  }
  px(CYPRESS.mid, 0, 0, w, 3); px(CYPRESS.lit, 0, 0, w, 1); px(CEDAR.joint, 0, 3, w, 1);
  px(CYPRESS.mid, w - 3, 0, 3, h); px(CYPRESS.lit, w - 3, 0, 1, h); px(CYPRESS.deep, w - 1, 1, 1, h - 1);
  return canvas;
}

/** A honey-colored board with clipped corners, holding `fish` over its own shadow. */
function paintBoard(w: number, h: number, fish: { art: HTMLCanvasElement; x: number; y: number } | null): HTMLCanvasElement {
  const { canvas, ctx, px } = sheet(w, h), clip = Math.max(2, Math.round(h / 14));
  for (let y = 0; y < h; y++) {
    const cut = Math.max(0, clip - Math.min(y, h - 1 - y));
    for (let x = cut; x < w - cut; x++) {
      const edge = x === cut || x === w - 1 - cut || y === 0 || y === h - 1;
      const wave = Math.floor(y + Math.sin(x * 0.09) * 1.6), n = hash(wave, 41), c = mix(BOARD.top, BOARD.low, y / (h - 1));
      px(edge ? BOARD.edge : y === 1 || (y < clip && x === cut + 1) ? BOARD.lit : y === h - 2 ? BOARD.grain : n > 0.8 ? mix(c, BOARD.grain, 0.45) : n < 0.16 ? mix(c, BOARD.lit, 0.4) : c, x, y);
    }
  }
  if (!fish) return canvas;
  const shadow = sheet(fish.art.width, fish.art.height);
  shadow.ctx.drawImage(fish.art, 0, 0);
  shadow.ctx.globalCompositeOperation = 'source-in';
  shadow.px(0x3a1c14, 0, 0, fish.art.width, fish.art.height);
  ctx.globalAlpha = 0.5;
  ctx.drawImage(shadow.canvas, fish.x + 1, fish.y + Math.max(1, clip - 1));
  ctx.globalAlpha = 1;
  return canvas;
}

/** 3x5 figures, engraved on the small plates. */
const FIGURES: Record<string, string[]> = {
  0: ['###', '#.#', '#.#', '#.#', '###'], 1: ['.#.', '##.', '.#.', '.#.', '###'], 2: ['###', '..#', '###', '#..', '###'], 3: ['###', '..#', '.##', '..#', '###'],
  4: ['#.#', '#.#', '###', '..#', '..#'], 5: ['###', '#..', '###', '..#', '###'], 6: ['###', '#..', '###', '#.#', '###'], 7: ['###', '..#', '..#', '.#.', '.#.'],
  8: ['###', '#.#', '###', '#.#', '###'], 9: ['###', '#.#', '###', '..#', '###'],
};
function paintPlate(weight: string): HTMLCanvasElement {
  const w = 23, h = 9, { canvas, px } = sheet(w, h), figures = [...String(Math.round(parseFloat(weight)))];
  px(BRASS.edge, 0, 0, w, h);
  for (let y = 1; y < h - 1; y++) px(mix(BRASS.top, BRASS.low, (y - 1) / (h - 3)), 1, y, w - 2, 1);
  px(BRASS.shine, 1, 1, w - 2, 1);
  for (const x of [2, w - 3]) px(BRASS.edge, x, 4);
  const x0 = Math.round((w - figures.length * 4 + 1) / 2);
  figures.forEach((f, i) => FIGURES[f].forEach((row, y) => [...row].forEach((c, x) => { if (c === '#') px(BRASS.ink, x0 + i * 4 + x, 2 + y); })));
  return canvas;
}

export interface MountLayer { name: string; art: HTMLCanvasElement; /** From the mount's top left, in world px. */ x: number; y: number; }
/** A mount from the wall outward: its board, then the fish and its plate. */
export function mountLayers(m: LegendMount | null): MountLayer[] {
  const w = MOUNT.w * D, h = MOUNT.h * D;
  if (!m) return [{ name: mountKey(null), art: paintBoard(w, h, null), x: 0, y: 0 }];
  const spec = fishSpec(m.id), art = canvasOf(paintFish(m.id, 0, Math.min((w - 3) / spec.w, 25 / spec.h)));
  const x = Math.round((w - art.width) / 2), y = Math.max(1, Math.round((h - 6 - art.height) / 2)), plate = paintPlate(m.weight);
  return [
    { name: mountKey(m), art: paintBoard(w, h, { art, x, y }), x: 0, y: 0 },
    { name: `trophy-fish-${m.id}`, art, x: x / D, y: y / D },
    { name: 'trophy-plate', art: plate, x: (w - plate.width) / 2 / D, y: (h - plate.height) / D },
  ];
}

/** The board up close, at the size the fish were drawn for. */
export const CLOSE_UP = { w: 144, h: 68 };
export function paintCloseUp(m: LegendMount | null): HTMLCanvasElement {
  const { w, h } = CLOSE_UP;
  if (!m) return paintBoard(w, h, null);
  const art = canvasOf(paintFish(m.id)), x = Math.round((w - art.width) / 2), y = Math.round((h - art.height) / 2) - 2;
  const board = paintBoard(w, h, { art, x, y });
  board.getContext('2d')!.drawImage(art, x, y);
  return board;
}

export function trophyWall(scene: Phaser.Scene, mounts: (LegendMount | null)[]): void {
  if (!scene.textures.exists(WALL)) addHiResTexture(scene, WALL, paintWall());
  scene.add.image(TROPHY_WALL.x, TROPHY_WALL.y, WALL).setOrigin(0).setDepth(-9);
  mounts.forEach((m, i) => {
    const key = mountKey(m), { x, y } = mountAt(i);
    if (!scene.textures.exists(key)) {
      const [board, ...rest] = mountLayers(m), ctx = board.art.getContext('2d')!;
      for (const l of rest) ctx.drawImage(l.art, l.x * D, l.y * D);
      addHiResTexture(scene, key, board.art);
    }
    scene.add.image(x, y, key).setOrigin(0).setDepth(-9);
  });
}
