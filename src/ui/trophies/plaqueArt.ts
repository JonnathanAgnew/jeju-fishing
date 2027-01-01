// The Fish Journal's trophy plaques in pixel art: bare wood until one is won, then polished brass. A small carved emblem says
// which part of the shelf it belongs to.
import type Phaser from 'phaser';
import type { TrophyGroup } from '../../config/trophyData';
import { bayer } from '../art';

/** World units, one art pixel each. */
export const PLAQUE = { w: 93, h: 20, emblem: 9 };
const BADGE = 17;

const EMBLEMS: Record<TrophyGroup, string[]> = {
  kitchen: ['....#....', '...##....', '...###.#.', '.#.#####.', '.#######.', '.###.###.', '.##...##.', '..##.##..', '...###...'],
  sea: ['.........', '...###...', '.######.#', '##.######', '#########', '.######.#', '...###...', '.........', '#.##.##.#'],
  places: ['....#....', '...###...', '..#####..', '.#######.', '#########', '.#######.', '.##...##.', '.##...##.', '.##...##.'],
  harbor: ['...###...', '...#.#...', '...###...', '.#######.', '....#....', '#...#...#', '##..#..##', '.#######.', '...###...'],
  friends: ['.........', '.###.###.', '#########', '#########', '#########', '.#######.', '..#####..', '...###...', '....#....'],
};

type Metal = 'wood' | 'brass';
const FACE: Record<Metal, { ramp: number[][]; rim: string; lip: string; foot: string; cut: string; glint: string }> = {
  wood: { ramp: [[118, 76, 42], [136, 90, 52], [153, 105, 63]], rim: '#4c2c16', lip: '#b98654', foot: '#6b4122', cut: '#5e3a1e', glint: '#bd8d5c' },
  brass: { ramp: [[176, 122, 34], [212, 158, 56], [240, 196, 92], [255, 226, 140]], rim: '#6e4710', lip: '#fff0b4', foot: '#9a6816', cut: '#6e4710', glint: '#fff0b4' },
};

function face(c: CanvasRenderingContext2D, w: number, h: number, metal: Metal, seed: number): void {
  const { ramp, rim, lip, foot } = FACE[metal], img = c.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    // Brass catches the lamp in two slanted bands; wood runs with its grain.
    const v = metal === 'brass'
      ? 0.34 + 0.36 * (1 - y / h) + 0.42 * Math.max(0, 1 - Math.abs(((x + y * 0.8 + seed * 13) % 70) - 22) / 11)
      : 0.5 + 0.32 * Math.sin(y * 1.9 + Math.sin(x * 0.07 + seed) * 2.2) + 0.14 * Math.sin(x * 0.9 + y * 5 + seed);
    const step = Math.max(0, Math.min(ramp.length - 1, Math.floor(v * (ramp.length - 1) + bayer(x, y)))), k = (y * w + x) * 4;
    img.data.set([...ramp[step], 255], k);
  }
  c.putImageData(img, 0, 0);
  c.fillStyle = rim; c.fillRect(0, 0, w, 1); c.fillRect(0, h - 1, w, 1); c.fillRect(0, 0, 1, h); c.fillRect(w - 1, 0, 1, h);
  c.fillStyle = lip; c.fillRect(1, 1, w - 2, 1);
  c.fillStyle = foot; c.fillRect(1, h - 2, w - 2, 1);
  for (const [x, y] of [[0, 0], [w - 1, 0], [0, h - 1], [w - 1, h - 1]]) c.clearRect(x, y, 1, 1);
}

/** The emblem cut into the face, its lower edge catching the light. */
function carve(c: CanvasRenderingContext2D, group: TrophyGroup, x0: number, y0: number, metal: Metal): void {
  const { cut, glint } = FACE[metal];
  for (const [dy, color] of [[1, glint], [0, cut]] as const) {
    c.fillStyle = color;
    EMBLEMS[group].forEach((row, y) => [...row].forEach((ch, x) => { if (ch === '#') c.fillRect(x0 + x, y0 + y + dy, 1, 1); }));
  }
}

function painted(scene: Phaser.Scene, key: string, w: number, h: number, paint: (c: CanvasRenderingContext2D) => void): string {
  if (!scene.textures.exists(key)) {
    const tex = scene.textures.createCanvas(key, w, h)!;
    paint(tex.getContext());
    tex.refresh();
  }
  return key;
}

export function plaqueTexture(scene: Phaser.Scene, group: TrophyGroup, won: boolean, seed: number): string {
  const { w, h, emblem } = PLAQUE, metal: Metal = won ? 'brass' : 'wood';
  return painted(scene, `plaque-${metal}-${group}-${seed}`, w, h, (c) => {
    face(c, w, h, metal, seed);
    if (won) {
      // Screwed to the shelf.
      for (const x of [2, w - 4]) for (const y of [3, h - 5]) { c.fillStyle = '#6e4710'; c.fillRect(x, y, 2, 2); c.fillStyle = '#fff0b4'; c.fillRect(x, y, 1, 1); }
    }
    carve(c, group, 6, (h - emblem) >> 1, metal);
  });
}

/** A little brass square with the emblem on it, for a trophy's note. */
export const badgeTexture = (scene: Phaser.Scene, group: TrophyGroup): string => painted(scene, `plaque-badge-${group}`, BADGE, BADGE, (c) => {
  face(c, BADGE, BADGE, 'brass', 0);
  carve(c, group, 4, 4, 'brass');
});
