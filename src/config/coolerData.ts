// v0.4 "Pack the Cooler": the crushed-ice grid of each boat's cooler and the polyomino shape of each
// fish species. Usable tiles (cols × rows minus built-in ice packs) always equal BOATS[lv].capacity.
import type { FishTier } from './fishData';

/** A shape as rows of '#' (fish) and '.' (empty), drawn facing right (nose on the right). */
export type ShapeRows = readonly string[];

export interface CoolerGrid {
  level: number; // boat level 1-6
  name: string;
  cols: number;
  rows: number;
  blocked: readonly [number, number][]; // built-in blue ice packs [col, row]
  style: 'lunchbox' | 'cooler' | 'twin' | 'chest' | 'freezer' | 'hold';
  shell: { hi: number; body: number; lo: number; rim: number; trim: number };
}

export const COOLER_GRIDS: CoolerGrid[] = [
  { level: 1, name: 'Lunchbox', cols: 3, rows: 2, blocked: [[2, 1]], style: 'lunchbox',
    shell: { hi: 0xff9a7a, body: 0xe2553f, lo: 0xa8342a, rim: 0xfff1de, trim: 0x2f6fb0 } },
  { level: 2, name: 'Yeti Cooler', cols: 5, rows: 2, blocked: [], style: 'cooler',
    shell: { hi: 0xf4ecdc, body: 0xd8ccb2, lo: 0xa69878, rim: 0xffffff, trim: 0x2a2a34 } },
  { level: 3, name: 'Twin Coolers', cols: 5, rows: 3, blocked: [], style: 'twin',
    shell: { hi: 0x7ec8f0, body: 0x3f8fd0, lo: 0x285f98, rim: 0xeaf6ff, trim: 0xf4f4f4 } },
  { level: 4, name: 'Ice Chest', cols: 6, rows: 4, blocked: [[5, 0], [0, 3]], style: 'chest',
    shell: { hi: 0x5fd0c4, body: 0x2a9a94, lo: 0x1a6a6a, rim: 0xe8fff8, trim: 0xd8a64a } },
  { level: 5, name: 'Deck Freezer', cols: 6, rows: 5, blocked: [], style: 'freezer',
    shell: { hi: 0xffffff, body: 0xdfe6ee, lo: 0xa4b0c0, rim: 0xffffff, trim: 0x5a6a80 } },
  { level: 6, name: 'Cold Hold', cols: 8, rows: 5, blocked: [], style: 'hold',
    shell: { hi: 0xb4c2d2, body: 0x7a8ca2, lo: 0x4c5a6e, rim: 0xe0e8f0, trim: 0xf2c440 } },
];

export const coolerGrid = (boatLevel: number): CoolerGrid =>
  COOLER_GRIDS[Math.max(0, Math.min(COOLER_GRIDS.length - 1, boatLevel - 1))];

/** Named polyominoes. Each tier's shapes cover exactly `tier` tiles. */
export const SHAPES = {
  dot: ['#'], // T1
  bar2: ['##'], // T2
  bar3: ['###'], // T3 long
  ell3: ['##', '#.'], // T3 curved / deep-bodied
  square4: ['##', '##'], // T4 chunky
  bar4: ['####'], // T4 long
  trophyP: ['###', '##.'], // T5: 3×2 minus a corner (fits the Lv.1 Lunchbox exactly)
  trophyL: ['####', '#...'], // T5 L pentomino (long bill)
  trophyT: ['..#', '###', '..#'], // T5 T pentomino (the hammer is the bar)
} satisfies Record<string, ShapeRows>;

export type ShapeId = keyof typeof SHAPES;

/** Per-species shape. Unknown species fall back to the tier default. */
export const SPECIES_SHAPE: Record<string, ShapeId> = {
  sardine: 'dot', anchovy: 'dot', 'jeju-mackerel': 'dot', croaker: 'dot',
  'flying-fish': 'bar2', 'red-tilefish': 'bar2', 'spanish-mackerel': 'bar2',
  'black-rockfish': 'ell3', 'sea-bream': 'ell3', yellowtail: 'bar3',
  'giant-hairtail': 'bar4', amberjack: 'square4', grouper: 'square4',
  'bluefin-tuna': 'trophyP', swordfish: 'trophyL', hammerhead: 'trophyT',
};

export const TIER_SHAPE: Record<FishTier, ShapeId> = { 1: 'dot', 2: 'bar2', 3: 'bar3', 4: 'square4', 5: 'trophyP' };

/** Outline / tile tint of a packed fish by tier (reads on crushed ice). */
// Gold is kept for 2× Craving fish, so no tier uses it.
export const TIER_TINT: Record<FishTier, number> = { 1: 0x5aa8d8, 2: 0x4cc0a0, 3: 0xd86aa8, 4: 0x8a7ae6, 5: 0xe25a5a };

export const COOLER_TUNING = {
  maxCell: 32, // world px per ice tile on small coolers
  minTrayCell: 9, // the deck tray shrinks fish down to this when the haul is big
  cascadeStep: 55, // ms between fish in the Auto-Pack cascade
  solverBudgetMs: 6, // Auto-Pack search time cap
  solverNodeCap: 60000,
  hand: {
    speed: 260, // world px/s at full tilt
    curve: 1.7, // above 1, a gentle push moves it more slowly for lining up
    padSpeed: 170, // world px/s while the D-pad is held
    padHold: 0.22, // s held before it glides; a tap moves it one ice tile
    reach: 7, // world px it may miss a fish by and still pick it up
  },
  tightPackScore: 1.1, // Auto-Pack weighs a 100% fill like the +10% Fresh-Packed tip it earns
};

/** Where a fish sprite sits on its shape, in tiles of the base (rotation 0) shape: centre + fit box. */
export const SPRITE_BOX: Record<ShapeId, { cx: number; cy: number; w: number; h: number }> = {
  dot: { cx: 0.5, cy: 0.5, w: 1, h: 1 },
  bar2: { cx: 1, cy: 0.5, w: 2, h: 1 },
  bar3: { cx: 1.5, cy: 0.5, w: 3, h: 1 },
  ell3: { cx: 1, cy: 0.62, w: 2, h: 1.25 },
  square4: { cx: 1, cy: 1, w: 2, h: 2 },
  bar4: { cx: 2, cy: 0.5, w: 4, h: 1 },
  trophyP: { cx: 1.5, cy: 0.82, w: 3, h: 1.6 },
  trophyL: { cx: 2, cy: 0.62, w: 4, h: 1.25 },
  trophyT: { cx: 1.5, cy: 1.5, w: 3, h: 1.5 },
};
