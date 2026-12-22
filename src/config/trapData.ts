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

/** Weights for how many of each kind a pot holds: [chance of 0, of 1, of 2, ...]. */
export const POT_LOOT: Record<LootKind, number[]>[] = [
  { crab: [34, 48, 18], lobster: [87, 13], shrimp: [0, 0, 30, 40, 30] }, // about $23 before the bonus
  { crab: [12, 52, 36], lobster: [66, 34], shrimp: [0, 0, 0, 30, 40, 30] }, // about $36
  { crab: [0, 36, 48, 16], lobster: [40, 52, 8], shrimp: [0, 0, 0, 0, 30, 40, 30] }, // about $56
];

/** Extra cash on a pot hauled entirely inside the sweet band; scales down with a rougher haul. */
export const CLEAN_BONUS = 0.12;
