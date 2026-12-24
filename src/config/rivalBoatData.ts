// Rival restaurants out fishing on race days. Rules live in systems/RivalBoat.ts.
import type { FishTier } from './fishData';

export interface RivalBoatDef {
  /** Matches a name in RIVALS (rivalData.ts). */
  name: string;
  /** Seconds between catches. */
  catchEvery: number;
  /** The tiers it goes after, lowest and highest. */
  tiers: [FishTier, FishTier];
  /** Paid once for beating it. */
  prize: number;
  /** Hull color. */
  hull: number;
  /** Name tag and target marker color. */
  color: number;
}

/** Race order: the first race day gets the first one, and so on around. */
export const RIVAL_BOATS: RivalBoatDef[] = [
  { name: 'Udo Peanut Fish Shack', catchEvery: 22, tiers: [1, 2], prize: 15, hull: 0xd9a24a, color: 0xffcf7a },
  { name: 'Seongsan Sunrise Grill', catchEvery: 18, tiers: [1, 3], prize: 25, hull: 0xe0674a, color: 0xff9a7a },
  { name: 'Halla Hoe Hut', catchEvery: 15, tiers: [2, 4], prize: 40, hull: 0x4a8a6a, color: 0x8ee0b0 },
  { name: 'Grandma Kim Haenyeo Kitchen', catchEvery: 12, tiers: [3, 5], prize: 60, hull: 0x5a6ab0, color: 0xb0c0ff },
];

export const RIVAL_RACE = {
  /** The first race day. */
  firstDay: 8,
  /** Days between races. */
  every: 3,
  /** A rival never takes a fish that would leave its band with fewer than this. */
  minPerBand: 2,
  /** Where its boat anchors (world x). */
  boatX: 412,
};
