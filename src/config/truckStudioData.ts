// The Food Truck's paint: the picture's size and layout, its tools and its rust. Painting is free and is never judged.
// GameState imports the rules built on this, so it must stay free of game imports.
import type { StampId } from './surfboardData';

/** The service side of the truck, in picture pixels. The ground is the bottom edge and the cab is on the right. */
export const TRUCK_PIC = { w: 128, h: 64 };
/** Screen pixels (480x270) per picture pixel in the studio. Brushes keep the size they have at the Surfboard Shop. */
export const STUDIO_ZOOM = 3;
/** The smallest brush still covers a whole picture pixel. */
export const MIN_BRUSH_R = 0.75;
/** Radius of a decal, in picture pixels. */
export const DECAL_R = 9;

/** Where everything sits on the picture. Edges are inclusive. */
export const TRUCK_SHAPE = {
  body: { x0: 0, x1: 99, y0: 11, y1: 55 },
  /** The cab's roof runs from the body to `slope`, then the windshield leans down to the hood at the nose. */
  cab: { x0: 100, x1: 127, roof: 23, slope: 114, hood: 41 },
  window: { x0: 11, x1: 72, y0: 23, y1: 38 },
  /** The open hatch over the window, and the ledge under it. */
  hatch: { x0: 7, x1: 76, y0: 14, y1: 22 },
  ledge: { x0: 7, x1: 76, y0: 39, y1: 41 },
  /** The side window: a quad, clockwise from the bottom left. */
  glass: [[103, 40], [123, 40], [113, 26], [103, 26]] as [number, number][],
  headlight: { x0: 125, x1: 127, y0: 45, y1: 49 },
  tailLight: { x0: 0, x1: 2, y0: 45, y1: 49 },
  wheels: { x: [18, 102], y: 55, tire: 8, arch: 10.5 },
};

/** Colors as it left the factory, top to bottom: each runs down to and including `to`. */
export const FACTORY_BANDS = [
  { to: 34, color: 0xf4e8d8 },
  { to: 36, color: 0xf39a2b },
  { to: 47, color: 0x3fc6c0 },
  { to: 55, color: 0x1d8a8a },
];

export const WEAR = {
  /** The share of a worn spot where rust shows through the paint. The rest of it is only faded. */
  chipped: 0.35,
  /** About how much of the paintwork has worn by the time you buy it. */
  spread: 0.55,
  /** How far the faded part drifts toward dust. */
  fade: 0.3,
};

/** The most the truck may add to the save, in bytes. */
export const TRUCK_SAVE_MAX = 24 * 1024;

export type DecalId = StampId | 'shrimp' | 'wave' | 'tangerine' | 'anchor' | 'palm';
/** The truck's own decals, beside the four stamps from the Surfboard Shop. */
export const TRUCK_DECALS: { id: DecalId; name: string }[] = [
  { id: 'shrimp', name: 'Shrimp' },
  { id: 'wave', name: 'Wave' },
  { id: 'tangerine', name: 'Tangerine' },
  { id: 'anchor', name: 'Anchor' },
  { id: 'palm', name: 'Palm' },
];
