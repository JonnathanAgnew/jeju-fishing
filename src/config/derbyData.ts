// Harbor Casting Derby tuning. World units are "bay metres": X runs out from the pier along the
// casting line, Z runs sideways (positive = away from the viewer), Y is height above the water.

export type Zone = 'miss' | 'outer' | 'inner' | 'gold';
export type RingId = 'near' | 'mid' | 'far';
export type Medal = 'none' | 'bronze' | 'silver' | 'gold';

/** The Casting Derby runs every 7th day. */
export const DERBY_EVERY = 7;
export const DERBY = {
  /** Casts at each ring. The best one counts, and a gold moves on at once. */
  chances: 3,
  points: { miss: 0, outer: 100, inner: 250, gold: 500 } as Record<Zone, number>,
  /** Added to any hit: how far out the ring floats, and a skip off the water on the way in. */
  reach: { near: 0, mid: 50, far: 100 } as Record<RingId, number>,
  skip: 50,
};

/** Score needed for each purse: the sum of your best cast at each ring. */
export const PURSES: { medal: Exclude<Medal, 'none'>; score: number; cash: number }[] = [
  { medal: 'gold', score: 1400, cash: 300 },
  { medal: 'silver', score: 900, cash: 160 },
  { medal: 'bronze', score: 450, cash: 75 },
];

export const CAST = {
  powerSweep: 4.2, // seconds for the power bar to fill evenly (then it empties again, and so on)
  powerCurve: 2.5, // cast power = fill ^ this, so the near ring takes about 2 seconds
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
  minChange: 4, // knots of difference (signed along the line) from one ring to the next
};

export interface RingDef {
  id: RingId;
  name: string;
  x: [number, number]; // the ring settles somewhere in this stretch
  z: number;
  driftX: number; driftZ: number; period: number;
  r: { outer: number; inner: number; gold: number };
}

/** Three rings. The far one is the smallest and pays best. */
export const RINGS: RingDef[] = [
  { id: 'near', name: 'Near ring', x: [20, 22.5], z: -2.5, driftX: 1.5, driftZ: 0.8, period: 13, r: { outer: 4.2, inner: 2.25, gold: 0.9 } },
  { id: 'mid', name: 'Middle ring', x: [36, 38], z: 2, driftX: 2.1, driftZ: 1.1, period: 15, r: { outer: 4.1, inner: 2.3, gold: 1.05 } },
  { id: 'far', name: 'Far ring', x: [51, 53], z: 5.5, driftX: 2.2, driftZ: 1.2, period: 17, r: { outer: 3.9, inner: 2.4, gold: 1.1 } },
];

export interface DerbyRivalDef {
  name: string;
  /** Bobber, rod and board color. */
  color: number;
  /** How far its casts scatter around the ring's center (metres), and how much of the wind it misjudges. */
  stray: number;
  misread: number;
  /** Median score this is tuned for. */
  median: number;
}
/** The three who cast beside you, easiest first. */
export const DERBY_RIVALS: DerbyRivalDef[] = [
  { name: 'Kwame', color: 0x5fd08a, stray: 5.4, misread: 0.4, median: 550 },
  { name: 'Layla', color: 0xb48af0, stray: 3.5, misread: 0.3, median: 850 },
  { name: 'Kenji', color: 0xf4c542, stray: 2.2, misread: 0.2, median: 1150 },
];
/** When rivals cast (seconds). */
export const QUICK_CAST = {
  first: 0.7, // from the start of a ring to its first quick-cast
  gap: 1.1, // between one rival's cast and the next
  flight: 0.5,
  rush: 0.4, // once you finish a ring, every cast still to come leaves within this
};

export const MEDAL_COPY: Record<Medal, { title: string; line: string }> = {
  gold: { title: 'Gold! The pier is yours', line: 'Somebody is already painting your name on the harbor wall.' },
  silver: { title: 'Silver, and well earned', line: 'The judges are arguing about your wrist.' },
  bronze: { title: 'Bronze for the shelf', line: 'A medal is a medal. The cat approves.' },
  none: { title: 'No medal this time', line: 'The wind had the last word today.' },
};
