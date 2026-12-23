// Crab & shrimp pot traps: prices, haul tuning and loot. GameState imports TRAP_COSTS, so this file
// must stay free of game imports.

/** Cost of the 1st, 2nd and 3rd wire pot trap. The length is the most you can own. */
export const TRAP_COSTS = [120, 260, 450];

/** Winch feel. Tension runs 0 (slack) to 1 (the rope snaps); times are seconds, speeds metres/second. */
export const HAUL = {
  spinUp: 0.12, // time for the crank to reach full speed
  spinDown: 0.3, // time for it to coast to a stop, long enough that quick taps keep it turning
  rise: 0.44, // tension gained per second at full crank
  redStretch: 0.62, // the rope stretches in the red: tension climbs this much slower there
  easeRate: 1.2, // share of the current tension shed per second with the crank still
  easeBase: 0.05, // plus this much per second, so the rope always ends up slack
  breakFree: 0.3, // the pot sits in the sand until the rope pulls this hard
  sweet: [0.46, 0.76] as [number, number], // good-tension band: the winch bites and reels faster
  danger: 0.8, // the rope is red from here up
  speedSlack: 1.35, // reel speed below the sweet band
  speedSweet: 2.5, // inside it
  speedHigh: 1.7, // above it
  sink: 0.4, // sink speed while you're not cranking
  // Swells: a wave rolls in (telegraph), then lifts the pier and yanks the rope.
  swellTelegraph: 1.0,
  swellActive: 0.8,
  swellRise: 1.85, // cranking through a swell gains tension this much faster
  swellGap: [1.5, 2.7] as [number, number], // calm water between swells
};

/** The three pots: each sits deeper, pulls harder and holds more. */
export interface PotDef { depth: number; rise: number; swell: number; }
export const POTS: PotDef[] = [
  { depth: 6, rise: 0.95, swell: 0.9 },
  { depth: 6.8, rise: 1.05, swell: 1 },
  { depth: 7.6, rise: 1.12, swell: 1.05 },
];

export type LootKind = 'crab' | 'lobster' | 'shrimp';
export const LOOT_KINDS: LootKind[] = ['crab', 'lobster', 'shrimp'];
export const LOOT: Record<LootKind, { name: string; plural: string; price: number }> = {
  crab: { name: 'Jeju Snow Crab', plural: 'crab', price: 12 },
  lobster: { name: 'Spiny Lobster', plural: 'lobster', price: 28 },
  shrimp: { name: 'Jeju Shrimp', plural: 'shrimp', price: 3 },
};

/** How good a seabed spot a pot soaked on. Matches TrapSpot in GameState. */
export type SpotGrade = 'low' | 'good' | 'perfect';
export const GRADE_NAME: Record<SpotGrade, string> = { low: 'Low', good: 'Good', perfect: 'Perfect' };
/** Weights for how many of each kind a pot holds, per ground and pot: [chance of 0, of 1, of 2, ...]. */
export const POT_LOOT: Record<SpotGrade, Record<LootKind, number[]>[]> = {
  low: [
    { crab: [62, 38], lobster: [97, 3], shrimp: [0, 30, 40, 30] }, // about $11 before the bonus
    { crab: [42, 50, 8], lobster: [93, 7], shrimp: [0, 15, 35, 50] }, // about $17
    { crab: [18, 54, 28], lobster: [82, 18], shrimp: [0, 0, 0, 30, 40, 30] }, // about $30
  ],
  good: [
    { crab: [34, 48, 18], lobster: [87, 13], shrimp: [0, 0, 30, 40, 30] }, // about $23
    { crab: [12, 52, 36], lobster: [66, 34], shrimp: [0, 0, 0, 30, 40, 30] }, // about $36
    { crab: [0, 36, 48, 16], lobster: [40, 52, 8], shrimp: [0, 0, 0, 0, 30, 40, 30] }, // about $56
  ],
  perfect: [
    { crab: [8, 58, 34], lobster: [66, 34], shrimp: [0, 0, 0, 30, 40, 30] }, // about $37
    { crab: [0, 24, 52, 24], lobster: [44, 48, 8], shrimp: [0, 0, 0, 0, 30, 40, 30] }, // about $57
    { crab: [0, 6, 50, 34, 10], lobster: [8, 60, 32], shrimp: [0, 0, 0, 0, 0, 0, 30, 40, 30] }, // about $86
  ],
};

/** Extra cash on a pot hauled entirely inside the sweet band; scales down with a rougher haul. */
export const CLEAN_BONUS = 0.12;

// ---------- Finding a spot (the placement game) ----------

/** Signs of life on the seafloor. Each is worth CLUE_YIELD at its heart; different kinds add up. */
export type ClueKind = 'kelp' | 'trail' | 'bubbles' | 'shrimp' | 'wreck';
export const CLUE_KINDS: ClueKind[] = ['kelp', 'trail', 'bubbles', 'shrimp', 'wreck'];
/** One sign alone is Low ground, two together are Good, three or more are Perfect. */
export const CLUE_YIELD: Record<ClueKind, number> = { kelp: 0.36, trail: 0.36, bubbles: 0.29, shrimp: 0.31, wreck: 0.3 };

export const SPOT = {
  sand: 0.05, // yield of bare sand, 0-1
  good: 0.46, // yield where Good ground starts
  perfect: 0.8, // and Perfect ground
  reach: 46, // how far a sign is felt, in world units
  heart: 22, // full strength inside this
  spent: 46, // a pot eats the yield around it out to here
  spentCore: 24, // nothing left inside this, and no second pot fits
  primes: 3, goods: 3, decoys: 4, // sites per map
  // The skiff: top speed, and how quickly it gets there (it drifts to a stop at the same rate).
  speed: 118, glide: 4.2,
  ping: [2.3, 1.0] as [number, number], // seconds between sonar pings, on dead ground and on a hot spot
};
