// Slow days and the regulars' wishes: the numbers the rules need. What a player reads about them is in afterData.ts,
// which loads later. Rules are in systems/GoldenRetirement.ts.
import type { FishTier } from './fishData';
import type { RegularId } from './regularsData';
import type { NightLocation } from './truckData';

export const SLOW_TIDE = {
  /** Fish the boat holds on a day with no clock. */
  fish: 40,
};
/** Chance of a Legendary on a day, after sailing. */
export const QUIET_LEGENDARY = 0.3;

/** Something a regular would like you to do today. Everything here can be done with any boat, rod and grill. */
export type Wish =
  | { kind: 'land'; species: string }
  | { kind: 'heavy'; species: string; kg: number }
  | { kind: 'haul'; count: number }
  | { kind: 'favorite' }
  | { kind: 'cook'; tier: FishTier }
  | { kind: 'serve'; count: number }
  | { kind: 'perfect' }
  | { kind: 'place'; at: NightLocation }
  | { kind: 'pet' };

const card = (id: string, from: RegularId, wish: Wish) => ({ id, from, wish });
export type Card = ReturnType<typeof card>;
export const CARDS = [
  card('moon-tilefish', 'moon', { kind: 'land', species: 'red-tilefish' }),
  card('moon-haul', 'moon', { kind: 'haul', count: 6 }),
  card('moon-mackerel', 'moon', { kind: 'heavy', species: 'spanish-mackerel', kg: 1.8 }),
  card('moon-truck', 'moon', { kind: 'place', at: 'truck' }),
  card('moon-supper', 'moon', { kind: 'serve', count: 3 }),
  card('moon-reef', 'moon', { kind: 'cook', tier: 4 }),
  card('bora-flying', 'bora', { kind: 'land', species: 'flying-fish' }),
  card('bora-yellowtail', 'bora', { kind: 'heavy', species: 'yellowtail', kg: 4.2 }),
  card('bora-grill', 'bora', { kind: 'place', at: 'grill' }),
  card('bora-favorite', 'bora', { kind: 'favorite' }),
  card('bora-cat', 'bora', { kind: 'pet' }),
  card('bora-shallows', 'bora', { kind: 'cook', tier: 2 }),
  card('baek-grouper', 'baek', { kind: 'land', species: 'grouper' }),
  card('baek-perfect', 'baek', { kind: 'perfect' }),
  card('baek-pier', 'baek', { kind: 'place', at: 'sushi' }),
  card('baek-bream', 'baek', { kind: 'heavy', species: 'sea-bream', kg: 5.5 }),
  card('baek-midwater', 'baek', { kind: 'cook', tier: 3 }),
  card('baek-favorite', 'baek', { kind: 'favorite' }),
  card('haneul-mackerel', 'haneul', { kind: 'land', species: 'jeju-mackerel' }),
  card('haneul-sardine', 'haneul', { kind: 'heavy', species: 'sardine', kg: 0.3 }),
  card('haneul-grill', 'haneul', { kind: 'place', at: 'grill' }),
  card('haneul-crowd', 'haneul', { kind: 'serve', count: 4 }),
  card('haneul-cat', 'haneul', { kind: 'pet' }),
  card('haneul-hairtail', 'haneul', { kind: 'land', species: 'giant-hairtail' }),
  card('sora-yellowtail', 'sora', { kind: 'land', species: 'yellowtail' }),
  card('sora-tilefish', 'sora', { kind: 'heavy', species: 'red-tilefish', kg: 1.6 }),
  card('sora-pier', 'sora', { kind: 'place', at: 'sushi' }),
  card('sora-truck', 'sora', { kind: 'place', at: 'truck' }),
  card('sora-surface', 'sora', { kind: 'cook', tier: 1 }),
  card('sora-rockfish', 'sora', { kind: 'land', species: 'black-rockfish' }),
  card('elder-croaker', 'elder', { kind: 'land', species: 'croaker' }),
  card('elder-anchovy', 'elder', { kind: 'land', species: 'anchovy' }),
  card('elder-haul', 'elder', { kind: 'haul', count: 5 }),
  card('elder-perfect', 'elder', { kind: 'perfect' }),
  card('elder-shallows', 'elder', { kind: 'cook', tier: 2 }),
  card('elder-cat', 'elder', { kind: 'pet' }),
];
export const cardById = (id: string | null): Card | undefined => CARDS.find((c) => c.id === id);

/** Colors of the paper lanterns along the pier, in the order they hang. */
export const PAPERS = [0xf0644a, 0xffd27a, 0xf8f0dc, 0x6cc4aa, 0xf79a5e];
