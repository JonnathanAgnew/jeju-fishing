// Seasonal festivals: when they come, the fish they bring, what a platter pays and how the fireworks behave.
// Rules live in src/systems/Festivals.ts, Platters.ts and Fireworks.ts. fishData.ts imports this file, so it only takes types from it.
import type { SpeciesDef } from './fishData';

export type FestivalId = 'market' | 'surf';
export interface FestivalDef { id: FestivalId; name: string; blurb: string; }
/** In the order they take turns, starting with the first one. */
export const FESTIVALS: FestivalDef[] = [
  { id: 'market', name: 'Jeju Night Market', blurb: 'Paper lanterns, food stalls and drums on the pier.' },
  { id: 'surf', name: 'Summer Surf Festival', blurb: 'Bunting, boards and bonfires by the water.' },
];

/** What the decorations are made of. They move on one with every festival, and only the look changes. */
export const SEASONS = ['canola', 'summer', 'silvergrass', 'camellia'] as const;
export type Season = (typeof SEASONS)[number];
export interface SeasonLook { name: string; /** Lanterns and bunting, brightest first. */ colors: [number, number, number]; petal: number; leaf: number; }
export const SEASON_LOOKS: Record<Season, SeasonLook> = {
  canola: { name: 'Canola flowers', colors: [0xffd83a, 0xff9a3a, 0xfff2b0], petal: 0xffe04a, leaf: 0x6aa03a },
  summer: { name: 'Summer blues', colors: [0x5ad0f0, 0x3a8ae8, 0xf4fbff], petal: 0x7ab0ff, leaf: 0x2a9a8a },
  silvergrass: { name: 'Silver grass', colors: [0xf4e4c4, 0xe08a4a, 0xc8b8e0], petal: 0xf0e8d8, leaf: 0xb09a6a },
  camellia: { name: 'Camellias', colors: [0xf04a5a, 0xffb0b8, 0xffe8c8], petal: 0xe8304a, leaf: 0x2a6a4a },
};

export const FESTIVAL = {
  firstDay: 12,
  /** Days from one festival to the next, both ends included. */
  gap: [7, 10] as const,
  /** Festival fish in the water on the day, both ends included. */
  fish: [1, 3] as const,
  /** Days ahead the news of one goes out. */
  noticeDays: 2,
};

/** In the sea on a festival day only. Kept apart from SPECIES, so nothing that rolls or counts everyday fish ever sees them. */
export const FESTIVAL_FISH: (SpeciesDef & { festival: FestivalId })[] = [
  { id: 'moonlit-filefish', tier: 3, name: 'Moonlit Filefish', shortName: 'Moon Filefish', price: 75, weight: 1, swimSpeed: [14, 24], trait: 'Turns side-on and sulks',
    fight: { zoneSpeed: 0.9, tensionDrain: 1.1 }, festival: 'market', art: { sprite: 'moonlit-filefish' } },
  { id: 'lantern-squid', tier: 4, name: 'Lantern Squid', shortName: 'Lantern Squid', price: 130, weight: 1, swimSpeed: [18, 32], trait: 'Jets off in bursts',
    fight: { zoneSpeed: 1.2, retarget: 0.85, tensionDrain: 0.9 }, festival: 'market', art: { sprite: 'lantern-squid' } },
  { id: 'sunray-dorado', tier: 3, name: 'Sunray Dorado', shortName: 'Sun Dorado', price: 80, weight: 1, swimSpeed: [24, 38], trait: 'Quick, bright runs',
    fight: { zoneSpeed: 1.2, retarget: 0.85 }, festival: 'surf', art: { sprite: 'sunray-dorado' } },
  { id: 'painted-sailfish', tier: 4, name: 'Painted Sailfish', shortName: 'Sailfish', price: 140, weight: 1, swimSpeed: [28, 42], trait: 'Sprints with its sail up',
    fight: { zoneSpeed: 1.25, tensionDrain: 1.05, reelRate: 0.95 }, festival: 'surf', art: { sprite: 'painted-sailfish' } },
];

/** One table's order of two or three dishes. */
export const PLATTER = {
  perNight: 3,
  /** Chance that a table wants three dishes when the cooler has them. */
  threeChance: 0.5,
  /** Flat bonus for a finished platter, as a share of its dishes' list prices, by number of dishes. */
  bonus: { 2: 0.8, 3: 1.2 } as Record<number, number>,
};

/** Bursts are at least `gap[0]` seconds apart, so there are never more than three flashes in any second. */
export const FIREWORKS = {
  perShow: 7,
  gap: [0.36, 0.7] as const,
  radius: [22, 38] as const,
  life: 1.7,
  /** Seconds of white pop at the start of a burst. */
  flash: 0.09,
  /** Seconds a glow lasts when the device asks for reduced motion. */
  calmLife: 3.2,
  colors: [0xff5a6a, 0xffd24a, 0x5ae0d0, 0x7a9aff, 0xff9af0],
};
