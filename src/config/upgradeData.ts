// Boats (cooler capacity), rods (Lv.1-5 stats), and locked future locations.
export interface BoatDef { level: number; name: string; cooler: string; capacity: number; cost: number; }
export interface RodDef {
  level: number; name: string; cost: number;
  dropSpeed: number; // hook sink px/s
  reelSpeed: number; // px/s reeling an empty hook back up (v0.3: halved for finer steering on the way up)
  reelMult: number; // multiplies fish reelRate
  chaosMult: number; // multiplies green-zone speed + shake (lower = calmer)
  tensionMult: number; // line-tension buffer size
  zoneBonus: number; // added to green zone width (fraction of bar)
}

export const BOATS: BoatDef[] = [
  { level: 1, name: 'Old Kayak', cooler: 'Yeti-style Cooler', capacity: 10, cost: 0 },
  { level: 2, name: 'Fishing Dinghy', cooler: 'Twin Coolers', capacity: 15, cost: 250 },
  { level: 3, name: 'Jeju Skiff', cooler: 'Ice Chest', capacity: 22, cost: 600 },
  { level: 4, name: 'Haenyeo Trawler', cooler: 'Deck Freezer', capacity: 30, cost: 1200 },
  { level: 5, name: 'Island Cruiser', cooler: 'Cold Hold', capacity: 40, cost: 2200 },
];

export const RODS: RodDef[] = [
  { level: 1, name: 'Bamboo Rod', cost: 0, dropSpeed: 70, reelSpeed: 100, reelMult: 1.0, chaosMult: 1.0, tensionMult: 1.0, zoneBonus: 0 },
  { level: 2, name: 'Fiberglass Rod', cost: 150, dropSpeed: 85, reelSpeed: 118, reelMult: 1.12, chaosMult: 0.96, tensionMult: 1.15, zoneBonus: 0.01 },
  { level: 3, name: 'Graphite Rod', cost: 400, dropSpeed: 100, reelSpeed: 135, reelMult: 1.25, chaosMult: 0.92, tensionMult: 1.3, zoneBonus: 0.02 },
  { level: 4, name: 'Carbon Rod', cost: 800, dropSpeed: 115, reelSpeed: 152, reelMult: 1.38, chaosMult: 0.88, tensionMult: 1.45, zoneBonus: 0.03 },
  { level: 5, name: 'Halla Master Rod', cost: 1500, dropSpeed: 130, reelSpeed: 170, reelMult: 1.5, chaosMult: 0.85, tensionMult: 1.6, zoneBonus: 0.04 },
];

export const LOCKED_LOCATIONS = [
  { id: 2, name: 'Food Truck', dish: "Fish Po'Boys", blurb: 'Po\'boys + shrimp on wheels.' },
  { id: 3, name: 'Pier Sunset Restaurant', dish: 'Sushi', blurb: 'Fine sushi at golden hour.' },
];
