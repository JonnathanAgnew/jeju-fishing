// Beach metal detector: hunt tuning, loot table and copy. World units are 480x270 px, times seconds.

export type FindKind = 'coins' | 'watch' | 'ring' | 'cap' | 'relic';
export type RelicKind = 'hareubang' | 'celadon';

export const BEACH = {
  width: 1760, // about 3.7 screens
  minX: 46, // how far the walker can go
  maxX: 1690,
  startX: 78,
  targetFrom: 240, // targets are buried between these
  targetTo: 1650,
  spacing: 192, // least distance between two targets (more than twice the signal range)
};

export const HUNT = {
  targets: [4, 5] as [number, number],
  battery: 46, // seconds of sweeping; it doesn't drain while you dig
  lowBattery: 10,
  emptyDigCost: 4, // battery seconds lost to a hole with nothing in it
  range: 88, // the detector hears a target this far off
  clean: 7, // dig this close and it comes straight up
  near: 19, // this close loosens it; a second scoop gets it
  signalCurve: 1.5,
  commitAfter: 2, // seconds of sweeping that use up today's go (the first dig does too)
  speed: 78,
  accel: 260,
  brake: 520,
  reach: 23, // coil distance in front of the walker
  backstep: 30, // walk backwards this far before turning round, so an overshoot is easy to correct
  swing: 7, // how fast the detector swings across when you turn
};

export interface FindDef { name: string; cash: [number, number]; weight: number; note: string; }

/** Weights are per target. A target averages a little over $14, so a good session is around $60. */
export const FINDS: Record<FindKind, FindDef> = {
  coins: { name: 'Lost coins', cash: [8, 20], weight: 54, note: 'Somebody\u2019s ferry fare.' },
  cap: { name: 'Bottle cap', cash: [1, 1], weight: 33, note: 'One less to step on.' },
  ring: { name: 'Brass ring', cash: [35, 35], weight: 7.6, note: 'Polishes up nicely.' },
  watch: { name: 'Vintage watch', cash: [45, 45], weight: 3.7, note: 'Still ticking, just about.' },
  relic: { name: 'Rare Jeju relic', cash: [85, 120], weight: 1.8, note: '' },
};
export const FIND_KINDS: FindKind[] = ['relic', 'watch', 'ring', 'coins', 'cap'];

/** At most this many of a kind in one session; extras turn into lost coins. */
export const MAX_PER_SESSION: Partial<Record<FindKind, number>> = { cap: 2, relic: 1 };

export const RELICS: Record<RelicKind, { name: string; note: string }> = {
  hareubang: { name: 'Dol hareubang charm', note: 'A pocket-sized stone grandfather.' },
  celadon: { name: 'Celadon shard', note: 'A crane, still flying after 800 years.' },
};
