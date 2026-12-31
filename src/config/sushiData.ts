// Location 3: the Pier Sunset Restaurant. Prices, cuts, slice scoring and the order menu. Rules live in
// src/systems/SushiCounter.ts; the Full Bar's drinks are in barData.ts.
import type { FishTier } from './fishData';

export const SUSHI = {
  name: 'Pier Sunset Restaurant',
  cost: 7000,
  /** Star rating needed on the day you buy it. A rating that falls later changes nothing. */
  minRating: 4,
  /** A sushi plate sells for the fish's list price times this, before craving and accuracy. */
  priceFactor: 1.6,
  /** Fish below this tier go out as small plates instead. */
  minTier: 2 as FishTier,
};

/** Fish too small to slice share a small plate: list price, nothing to cut. */
export const SMALL_PLATE = { name: 'Mixed small plate', perPlate: 3 };

export const CUTS = ['Thin', 'Classic', 'Thick'] as const;
export type Cut = (typeof CUTS)[number];
/** `tilt` is the guide lines' lean in degrees from straight down, positive when the top leans right. */
export const CUT_DEFS: Record<Cut, { slices: number; tilt: number }> = {
  Thin: { slices: 6, tilt: 24 },
  Classic: { slices: 4, tilt: 12 },
  Thick: { slices: 3, tilt: 0 },
};

/** The fillet on the cutting board, in world px (480x270). Cuts are scored in these pixels. */
export const FILLET = { x: 150, y: 166, w: 180, h: 46 };

export const SLICE = {
  freeDeg: 5,
  lossPerDeg: 0.02,
  freePx: 2,
  lossPerPx: 0.05,
  /** Share of the fillet's height a drag must cover to count as a cut. */
  minCross: 0.75,
  /** Every slice at least this good, with the right style and finish, makes a perfect plate. */
  perfect: 0.95,
};

/** The knife on the keyboard: a tap moves it one step, and an arrow held for `holdDelay` seconds moves or tilts it at these speeds. */
export const KNIFE = { pxPerSec: 70, degPerSec: 40, stepPx: 1, stepDeg: 1, maxTilt: 40, holdDelay: 0.2 };
/** The knife on a gamepad's sticks: its speed at full tilt. A light push is slower still, for landing on the line. */
export const KNIFE_STICK = { pxPerSec: 110, degPerSec: 60 };

export const STYLES = ['Nigiri', 'Maki', 'Sashimi'] as const;
export type SushiStyle = (typeof STYLES)[number];
export const PARTS = ['Nori', 'Rice', 'Wasabi', 'Ice', 'Fish', 'Roll'] as const;
export type SushiPart = (typeof PARTS)[number];
/** What each style is built from, in order. */
export const STYLE_PARTS: Record<SushiStyle, SushiPart[]> = {
  Nigiri: ['Rice', 'Wasabi', 'Fish'],
  Maki: ['Nori', 'Rice', 'Fish', 'Roll'],
  Sashimi: ['Ice', 'Fish'],
};

export const FINISHES = ['Soy', 'Yuzu', 'Chili Oil', 'Plain'] as const;
export type Finish = (typeof FINISHES)[number];
export const FINISH_COLORS: Record<Finish, number> = { Soy: 0x5a2c18, Yuzu: 0xf4cf4a, 'Chili Oil': 0xe04a2a, Plain: 0xf4ecd8 };

/** Accuracy = weighted sum, slices counted by their average. */
export const SUSHI_ACCURACY = { slices: 0.5, style: 0.3, finish: 0.2 };

/** What a small plate is served as, in place of one species. It always counts as 100% accurate. */
export const SMALL_PLATE_ID = 'small-plate';
