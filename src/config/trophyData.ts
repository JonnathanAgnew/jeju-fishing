// The Fish Journal's 28 trophies: what each is called, how it's won and how many it takes. Rules live in src/systems/Trophies.ts.
import { PURSES } from './derbyData';
import { FESTIVALS } from './festivalData';
import { LEGENDARIES } from './fishData';
import { REGULARS } from './regularsData';
import { RIVAL_BOATS } from './rivalBoatData';
import { RIVALS } from './rivalData';
import { WEATHER_EVENTS } from './weatherData';

export type TrophyGroup = 'kitchen' | 'sea' | 'places' | 'harbor' | 'friends';
/** In shelf order. */
export const TROPHY_GROUPS: { id: TrophyGroup; name: string }[] = [
  { id: 'kitchen', name: 'Kitchen' }, { id: 'sea', name: 'Sea' }, { id: 'places', name: 'Places' }, { id: 'harbor', name: 'Harbor' }, { id: 'friends', name: 'Friends' },
];

export interface TrophyDef<Id extends string = string> {
  id: Id;
  group: TrophyGroup;
  name: string;
  /** How it's won. It has to fit one line under the shelf. */
  how: string;
  /** How many of it. Left out for the pier activities, which are counted from the save. */
  goal?: number;
}
const trophy = <Id extends string>(group: TrophyGroup, id: Id, name: string, how: string, goal?: number): TrophyDef<Id> => ({ id, group, name, how, goal });

/** A five-star night. A night with fewer plates neither adds to a streak nor breaks it. */
export const FIVE_STAR = { stars: 4.8, plates: 3 };
/** A clean night: this many plates or more, every one perfect. */
export const CLEAN_PLATES = 5;
/** What counts as a gold derby score. */
export const DERBY_GOLD = PURSES.find((p) => p.medal === 'gold')!.score;

/** In shelf order, group by group. */
export const TROPHIES = [
  trophy('kitchen', 'opening-night', 'Opening night', 'Serve your first plate', 1),
  trophy('kitchen', 'clean-plates', 'Clean plates', `Serve ${CLEAN_PLATES} or more in a night, all perfect`, 1),
  trophy('kitchen', 'five-star', 'Five-star night', `Earn ${FIVE_STAR.stars} stars with ${FIVE_STAR.plates} plates or more`, 1),
  trophy('kitchen', 'hat-trick', 'Hat trick', 'Three five-star nights in a row', 3),
  trophy('kitchen', 'seven-straight', 'Seven straight', 'Seven five-star nights in a row', 7),
  trophy('kitchen', 'crispy-business', 'Crispy business', 'Land 25 Crispy Flips at the grill', 25),
  trophy('kitchen', 'packed-tight', 'Packed tight', 'Serve on 10 Fresh-Packed nights', 10),
  trophy('sea', 'first-keeper', 'First keeper', 'Land your first fish', 1),
  trophy('sea', 'deep-end', 'The deep end', 'Land a Tier 5 fish', 1),
  trophy('sea', 'a-legend', 'A legend', 'Land a Legendary', 1),
  trophy('sea', 'four-legends', 'All four legends', 'Land every Legendary', LEGENDARIES.length),
  trophy('sea', 'golden-tide', 'Golden tide', 'Press Gold seals on 5 species', 5),
  trophy('sea', 'rain-or-shine', 'Rain or shine', 'Land a fish in each weather event', WEATHER_EVENTS.length),
  trophy('sea', 'fair-race', 'Fair race', 'Out-fish all four rival boats', RIVAL_BOATS.length),
  trophy('places', 'on-the-road', 'On the road', 'Own the Food Truck', 1),
  trophy('places', 'golden-hour', 'Golden hour', 'Own the Pier Sunset Restaurant', 1),
  trophy('places', 'three-kitchens', 'Three kitchens', 'A five-star night at each location', 3),
  trophy('places', 'baker', 'Baker', 'Bake 10 Golden Batches', 10),
  trophy('places', 'bartender', 'Bartender', 'Pour 25 parts right on the line', 25),
  trophy('places', 'top-of-the-island', 'Top of the island', 'Pass all four rival restaurants', RIVALS.length),
  trophy('harbor', 'full-set', 'The full set', 'Boat Lv.6, Rod Lv.6 and Grill Lv.3', 3),
  trophy('harbor', 'odd-jobs', 'Odd jobs', 'Play every pier activity'),
  trophy('harbor', 'derby-gold', 'Derby gold', 'Cast a gold score at the derby', 1),
  trophy('harbor', 'old-friend', 'Old friend', 'Pet the cat on 10 different days', 10),
  trophy('friends', 'family-table', 'Family table', 'Become Family to all six regulars', REGULARS.length),
  trophy('friends', 'front-page', 'Front page', 'Serve 10 Trending Fish', 10),
  trophy('friends', 'festival-season', 'Festival season', 'Finish a platter at both festivals', FESTIVALS.length),
  trophy('friends', 'say-cheese', 'Say cheese', 'Take 10 photos', 10),
];
export type TrophyId = (typeof TROPHIES)[number]['id'];
