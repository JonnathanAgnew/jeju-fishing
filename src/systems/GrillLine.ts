// Tonight's line at the Beach Grill: who comes, what they want done to their fish, and what goes back in the cooler.
import { ORDERABLE_DONENESS, SEASONINGS, SEASONING_WEIGHTS, TOPPINGS, TOPPING_WEIGHTS } from '../config/cookingData';
import type { CaughtFish } from '../state/GameState';
import { guestNames } from './GuestLine';
import { planTables, seatTable, turnTo, type TableGuest } from './Platters';
import type { Order } from './RatingSystem';

type Rng = () => number;

export interface GrillGuest extends TableGuest<Order> {
  name: string;
  /** The fish for `order`. */
  fish: CaughtFish;
}

function weighted<T>(items: readonly T[], weights: number[], rng: Rng): T {
  const total = weights.reduce((a, b) => a + b, 0);
  let r = rng() * total;
  for (let i = 0; i < items.length; i++) { r -= weights[i]; if (r <= 0) return items[i]; }
  return items[items.length - 1];
}

/** Every fish in the cooler is ordered once. */
export function planGrillGuests(cooler: readonly CaughtFish[], festival: boolean, rng: Rng = Math.random): GrillGuest[] {
  const tables = planTables(cooler, festival, rng), names = guestNames(tables.length, rng);
  const order = (f: CaughtFish): Order => ({
    tier: f.tier, species: f.species,
    doneness: ORDERABLE_DONENESS[Math.floor(rng() * ORDERABLE_DONENESS.length)],
    seasoning: weighted(SEASONINGS, SEASONING_WEIGHTS, rng),
    topping: weighted(TOPPINGS, TOPPING_WEIGHTS, rng),
  });
  return tables.map((fish, i) => ({ name: names[i], fish: fish[0], ...seatTable(fish, order, () => null) }));
}

/** Turn a guest to the dish made from fish `id`. */
export function turnToFish(g: GrillGuest, id: number): void {
  if (g.platter && turnTo(g, g.platter.dishes.findIndex((d) => d.fish.id === id))) g.fish = g.platter.now.fish;
}

/** A guest's fish that haven't been served. */
export const fishWanted = (g: GrillGuest): CaughtFish[] => (g.platter ? g.platter.dishes.filter((d) => d.acc === null).map((d) => d.fish) : [g.fish]);
