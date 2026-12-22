// Harbor Casting Derby tuning. World units are "bay metres": X runs out from the pier along the
// casting line, Z runs sideways (positive = away from the viewer), Y is height above the water.

export type Zone = 'miss' | 'outer' | 'inner' | 'gold';
export type Medal = 'none' | 'bronze' | 'silver' | 'gold';

export const DERBY = {
  casts: 5,
  /** Consecutive hits: x1, x1.5, x2, x2.5, x3. A miss starts over. */
  combo: [1, 1.5, 2, 2.5, 3],
  points: { miss: 0, outer: 100, inner: 250, gold: 500 } as Record<Zone, number>,
};

/** Score needed for each purse, tuned with simulated players (first-timer, decent, skilled). */
export const PURSES: { medal: Exclude<Medal, 'none'>; score: number; cash: number }[] = [
  { medal: 'gold', score: 2750, cash: 300 },
  { medal: 'silver', score: 1400, cash: 160 },
  { medal: 'bronze', score: 500, cash: 75 },
];

export const CAST = {
  powerSweep: 1.3, // seconds for the power bar to fill (then it empties again, and so on)
  arcSweep: 0.95, // seconds for the arc needle to cross its dial
  tapGrace: 0.12, // a shorter hold is a tap, not a cast
  arcMin: 22, // degrees: a flat skimmer
  arcMax: 68, // degrees: a high lob
  reachMin: 12, // calm-wind reach at a middle arc, empty and full power
  reachMax: 70,
  gravity: 14,
  tip: 4.2, // height the bobber leaves the rod
  windPush: 0.215, // sideways acceleration per knot; it acts for the whole flight, so lobs drift most
  skipBelow: 31, // flatter casts skip once off the water
  skip: 3.4, // metres added by that skip
  skipTime: 0.36,
};

export const WIND = {
  min: 2, max: 14, // knots
  swing: 0.36, // radians it may blow off the casting line
  minChange: 4, // knots of difference (signed along the line) from one cast to the next
};

export interface RingDef {
  id: 'near' | 'mid' | 'far';
  name: string;
  x: [number, number]; // the ring settles somewhere in this stretch
  z: number;
  driftX: number; driftZ: number; period: number;
  r: { outer: number; inner: number; gold: number };
}

/** Three rings, same points. The far one is small but has the most gold for its size. */
export const RINGS: RingDef[] = [
  { id: 'near', name: 'Near ring', x: [20, 22.5], z: -2.5, driftX: 1.5, driftZ: 0.8, period: 13, r: { outer: 4.2, inner: 2.25, gold: 0.9 } },
  { id: 'mid', name: 'Middle ring', x: [36, 38], z: 2, driftX: 2.1, driftZ: 1.1, period: 15, r: { outer: 4.1, inner: 2.3, gold: 1.05 } },
  { id: 'far', name: 'Far ring', x: [51, 53], z: 5.5, driftX: 2.2, driftZ: 1.2, period: 17, r: { outer: 3.9, inner: 2.4, gold: 1.3 } },
];

export const MEDAL_COPY: Record<Medal, { title: string; line: string }> = {
  gold: { title: 'Gold! The pier is yours', line: 'Somebody is already painting your name on the harbor wall.' },
  silver: { title: 'Silver, and well earned', line: 'The judges are arguing about your wrist.' },
  bronze: { title: 'Bronze for the shelf', line: 'A medal is a medal. The cat approves.' },
  none: { title: 'No medal this time', line: 'Good arm. The wind had the last word today.' },
};
