// Festival platters: two or three dishes for one table, made in any order. All three locations take their tables from
// planTables() and their bonus from plateDish(). Nothing here depends on time, so a finished dish keeps its score.
import { PLATTER } from '../config/festivalData';
import { speciesById } from '../config/fishData';
import type { CaughtFish } from '../state/GameState';

type Rng = () => number;

/** One dish of a platter. `work` is what has been made of it so far, in the location's own terms. */
export interface Dish<O, W> { readonly fish: CaughtFish; readonly order: O; work: W; /** Its locked score once it rests on the platter. */ acc: number | null; }

export class Platter<O, W = null> {
  /** The dish being made. */
  current = 0;
  constructor(readonly dishes: Dish<O, W>[]) {}

  get now(): Dish<O, W> { return this.dishes[this.current]; }
  /** Dishes still to make. */
  get left(): number { return this.dishes.filter((d) => d.acc === null).length; }
  get complete(): boolean { return this.left === 0; }

  /** Turn to dish i. False when it's already done. */
  pick(i: number): boolean {
    if (this.dishes[i]?.acc !== null) return false;
    this.current = i;
    return true;
  }

  /** Lock the current dish's score, and turn to the next one that isn't done. */
  finish(acc: number): void {
    this.now.acc = acc;
    const next = this.dishes.findIndex((d) => d.acc === null);
    if (next >= 0) this.current = next;
  }

  /** The flat bonus for the whole platter, worked out from list prices alone. Zero until every dish is done. */
  bonus(priceFactor: number): number {
    if (!this.complete) return 0;
    const list = this.dishes.reduce((sum, d) => sum + speciesById(d.fish.species).price, 0);
    const average = this.dishes.reduce((sum, d) => sum + d.acc!, 0) / this.dishes.length;
    return Math.round(list * PLATTER.bonus[this.dishes.length] * average * priceFactor);
  }
}

/** A guest at any location: `order` is the dish being made for them now. */
export interface TableGuest<O, W = null> { order: O; platter?: Platter<O, W> | null; }

/** Every dish a guest wants. */
export const tableOrders = <O, W>(g: TableGuest<O, W>): O[] => g.platter?.dishes.map((d) => d.order) ?? [g.order];

/** Turn a guest's table to dish i. */
export function turnTo<O, W>(guest: TableGuest<O, W>, i: number): boolean {
  if (!guest.platter?.pick(i)) return false;
  guest.order = guest.platter.now.order;
  return true;
}

/** The current dish goes out. `more` means the table still waits for another one, which is now the current one. */
export function plateDish<O, W>(guest: TableGuest<O, W>, acc: number, priceFactor: number): { bonus: number; more: boolean } {
  const p = guest.platter;
  if (!p) return { bonus: 0, more: false };
  p.finish(acc);
  if (p.complete) return { bonus: p.bonus(priceFactor), more: false };
  guest.order = p.now.order;
  return { bonus: 0, more: true };
}

/** True for a guest who has had nothing at all tonight. */
export const unfed = (g: TableGuest<unknown, unknown>): boolean => !g.platter || g.platter.dishes.every((d) => d.acc === null);

/**
 * Tonight's cooler shared out between tables, in random order: one fish each, or on a festival night two or three for up to
 * PLATTER.perNight of them. Every fish goes to exactly one table.
 */
export function planTables(cooler: readonly CaughtFish[], festival: boolean, rng: Rng): CaughtFish[][] {
  const fish = shuffled(cooler, rng);
  if (!festival) return fish.map((f) => [f]);
  const tables: CaughtFish[][] = [];
  while (tables.length < PLATTER.perNight && fish.length > 1) tables.push(fish.splice(0, fish.length > 2 && rng() < PLATTER.threeChance ? 3 : 2));
  return shuffled([...tables, ...fish.map((f) => [f])], rng);
}

/** The guest for one table: a platter when it holds more than one fish. */
export function seatTable<O, W>(fish: readonly CaughtFish[], order: (f: CaughtFish) => O, work: (o: O) => W): TableGuest<O, W> {
  const dishes = fish.map((f): Dish<O, W> => { const o = order(f); return { fish: f, order: o, work: work(o), acc: null }; });
  return { order: dishes[0].order, platter: dishes.length > 1 ? new Platter(dishes) : null };
}

function shuffled<T>(items: readonly T[], rng: Rng): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
}
