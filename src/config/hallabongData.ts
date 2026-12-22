// Hallabong Press (v0.6 Pass 2): a 15-second slice-and-pump side game that fills glasses of Hallabong
// Ade for tonight's Beach Grill. The nightly tip per glass lives in cookingData.ts (ADE_TIP); the
// 8-glass ceiling and the save rules live in systems/PierActivities.ts.

export type CutGrade = 'perfect' | 'clean' | 'rough';

export const PRESS = {
  seconds: 15, // the whole pressing, first fruit to last drop
  warnSeconds: 3, // the clock pulses and ticks from here

  /** World px a cut may stray from the glowing line (average of where it enters and leaves the fruit). */
  perfectWithin: 3.5,
  cleanWithin: 9,
  /** Glasses of juice in one fruit, by how clean the cut was. */
  yield: { perfect: 1.8, clean: 1.5, rough: 1.1 } as Record<CutGrade, number>,
  /** A stroke counts as a cut once it has crossed this much of the fruit (fraction of its width). */
  minStroke: 0.55,

  pumpsPerHalf: 3, // two halves per fruit
  pumpCooldown: 0.1, // s; the lever can't be pumped faster than this
  dragPump: 24, // world px of downward drag on a held lever that counts as one more pump

  /** Keyboard knife: it swings across the line; Space cuts wherever it is. */
  guideReach: 30, // world px either side of the line
  guidePeriod: 1.5, // s for a full there-and-back swing

  dropTime: 0.24, // the next fruit lands
  splitTime: 0.34, // halves hop to the juicer
  clearTime: 0.12, // squeezed peel is flicked away
  pourRate: 2.6, // glasses per second the spout can pour
  swapTime: 0.2, // a full glass slides off and an empty one slides in
  /** The last glass counts if the juice already pressed fills it at least this far. */
  lastGlassFrom: 0.65,
};

/** Tilt of each fruit's cut line in degrees from vertical. The first is an easy one; then they vary. */
export const CUT_ANGLES = [-14, 24, -38, 8, 46, -26, 34, -6, -48, 18];
