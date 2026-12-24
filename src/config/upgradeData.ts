// Boats (cooler capacity), rods (Lv.1-6 stats), Beach Grill tiers (grill slots), and locked future locations.
export interface BoatDef { level: number; name: string; cooler: string; capacity: number; cost: number; }
export interface RodDef {
  level: number; name: string; cost: number;
  dropSpeed: number; // hook sink px/s
  reelSpeed: number; // px/s reeling an empty hook back up (v0.3: halved for finer steering on the way up)
  reelMult: number; // multiplies fish reelRate
  chaosMult: number; // multiplies green-zone speed + shake (lower = calmer)
  tensionMult: number; // line-tension buffer size
  zoneBonus: number; // added to green zone width (fraction of bar)
  steerSpeed: number; // hook px/s side to side, sinking and reeling
  fightSpeed: number; // multiplies the speed and acceleration of the line you steer in a catch fight
}

// v0.4: a scrappy Level 1 tier (Plywood Raft / Stick & String) joined the bottom of both ladders.
export const BOATS: BoatDef[] = [
  { level: 1, name: 'Plywood Raft', cooler: 'Lunchbox', capacity: 5, cost: 0 },
  { level: 2, name: 'Old Kayak', cooler: 'Yeti-style Cooler', capacity: 10, cost: 180 },
  { level: 3, name: 'Fishing Dinghy', cooler: 'Twin Coolers', capacity: 15, cost: 450 },
  { level: 4, name: 'Jeju Skiff', cooler: 'Ice Chest', capacity: 22, cost: 1000 },
  { level: 5, name: 'Haenyeo Trawler', cooler: 'Deck Freezer', capacity: 30, cost: 2000 },
  { level: 6, name: 'Island Cruiser', cooler: 'Cold Hold', capacity: 40, cost: 3800 },
];

export const RODS: RodDef[] = [
  { level: 1, name: 'Stick & String', cost: 0, dropSpeed: 50, reelSpeed: 76, reelMult: 0.78, chaosMult: 1.12, tensionMult: 0.78, zoneBonus: -0.03, steerSpeed: 70, fightSpeed: 1 },
  { level: 2, name: 'Bamboo Rod', cost: 120, dropSpeed: 70, reelSpeed: 100, reelMult: 1.0, chaosMult: 1.0, tensionMult: 1.0, zoneBonus: 0, steerSpeed: 78, fightSpeed: 1.1 },
  { level: 3, name: 'Fiberglass Rod', cost: 320, dropSpeed: 85, reelSpeed: 118, reelMult: 1.12, chaosMult: 0.96, tensionMult: 1.15, zoneBonus: 0.01, steerSpeed: 86, fightSpeed: 1.2 },
  { level: 4, name: 'Graphite Rod', cost: 750, dropSpeed: 100, reelSpeed: 135, reelMult: 1.25, chaosMult: 0.92, tensionMult: 1.3, zoneBonus: 0.02, steerSpeed: 94, fightSpeed: 1.3 },
  { level: 5, name: 'Carbon Rod', cost: 1500, dropSpeed: 115, reelSpeed: 152, reelMult: 1.38, chaosMult: 0.88, tensionMult: 1.45, zoneBonus: 0.03, steerSpeed: 102, fightSpeed: 1.4 },
  { level: 6, name: 'Halla Master Rod', cost: 2800, dropSpeed: 130, reelSpeed: 170, reelMult: 1.5, chaosMult: 0.85, tensionMult: 1.6, zoneBonus: 0.04, steerSpeed: 110, fightSpeed: 1.5 },
];

/** The Harbor card's line about steering. */
export const rodPerk = (rod: RodDef): string => (rod.level === 1
  ? 'Better rods steer the hook and the catch line faster.'
  : `Steers the hook ${Math.round((rod.steerSpeed / RODS[0].steerSpeed - 1) * 100)}% and the catch line ${Math.round((rod.fightSpeed - 1) * 100)}% faster.`);

export type GrillLevel = 1 | 2 | 3;
export interface GrillDef { level: GrillLevel; name: string; blurb: string; slots: number; cost: number; }

/** v0.7: Location 1 grill ladder. Tiers only add slots: heat, lid, cooking and payout rules never change. */
export const GRILL_UPGRADES: GrillDef[] = [
  { level: 1, name: 'Portable Camping Grill', blurb: 'Tabletop charcoal grill', slots: 1, cost: 0 },
  { level: 2, name: 'Backyard Kettle Grill', blurb: 'Round charcoal kettle on wheels', slots: 2, cost: 100 },
  { level: 3, name: 'Beachfront Charcoal Station', blurb: 'The full-size beach grill', slots: 3, cost: 300 },
];

/** v0.8: one-off add-on for Location 1. Puts the optional Fruit Squeezing Stand beside the Beach Grill. */
export const JUICER = {
  name: 'Fruit Juicer Stand', blurb: "Squeeze a jug of juice at night. Every guest who's served tips for a glass.", cost: 100, location: 1,
};

/** v0.4 added one level at the bottom of BOATS and RODS: older saves shift up by this much. */
export const GEAR_LEVEL_SHIFT_V04 = 1;

/** Locations still to come. The Food Truck (Location 2) is TRUCK in truckData.ts. */
export const LOCKED_LOCATIONS = [
  { id: 3, name: 'Pier Sunset Restaurant', dish: 'Sushi', blurb: 'Fine sushi at golden hour.' },
];
