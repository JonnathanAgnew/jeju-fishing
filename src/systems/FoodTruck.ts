// Food Truck rules (Location 2): buying it and picking tonight's location, the shrimp pantry, the guests
// at the window, building a Po'Boy, and what each plate pays. Nothing here draws; FoodTruckScene asks these for
// every rule. Numbers live in config/truckData.ts.
import { MAX_SEATED_CUSTOMERS, PERFECT_ACCURACY } from '../config/cookingData';
import { speciesById } from '../config/fishData';
import {
  BLEND, GARNISHES, GARNISH_WEIGHTS, SAUCES, SAUCE_WEIGHTS,
  SHRIMP, SMOOTHIE_STATION, TRUCK, TRUCK_ACCURACY, type Garnish, type NightLocation, type Sauce,
} from '../config/truckData';
import type { FruitId } from '../config/fruitStandData';
import { GUEST_NAMES } from '../config/guestNames';
import type { RegularId } from '../config/regularsData';
import type { CaughtFish, GameState } from '../state/GameState';
import { BatchBake } from './BatchBake';
import { festivalOn } from './Festivals';
import { trendingPay } from './Gazette';
import { guestNames } from './GuestLine';
import { catTip } from './CatCare';
import { noteNews } from './News';
import { planTables, plateDish, seatTable, tableOrders, turnTo, unfed, type TableGuest } from './Platters';
import { platePay, receiptPieces } from './RatingSystem';
import { countPlate, seatRegular, type SpokenVisit } from './Regulars';
import { fogTip } from './Weather';

/** A source of random numbers in [0, 1). Math.random in the game; fixed in the tests. */
export type Rng = () => number;

// ---------- Harbor: buying, tonight's location, the pantry ----------

/** Buy the truck. It is picked for tonight straight away. False when it is owned or unaffordable. */
export function buyTruck(s: GameState): boolean {
  if (s.truckOwned || s.money < TRUCK.cost) return false;
  s.money -= TRUCK.cost;
  s.truckOwned = true;
  s.tonightLocation = 'truck';
  noteNews(s, { kind: 'truck' });
  return true;
}

export function buySmoothieStation(s: GameState): boolean {
  if (!s.truckOwned || s.hasSmoothieStation || s.money < SMOOTHIE_STATION.cost) return false;
  s.money -= SMOOTHIE_STATION.cost;
  s.hasSmoothieStation = true;
  return true;
}

/** Pick where tonight is served. The truck and the restaurant need to be owned. */
export function chooseLocation(s: GameState, loc: NightLocation): boolean {
  if ((loc === 'truck' && !s.truckOwned) || (loc === 'sushi' && !s.sushiOwned)) return false;
  s.tonightLocation = loc;
  return true;
}

/** The pantry after `shrimp` more come in, up to its size. */
export const pantryWith = (s: GameState, shrimp: number): number => Math.min(SHRIMP.stockMax, s.shrimpStock + Math.max(0, Math.floor(shrimp)));

/** Hauled shrimp also stock the pantry. */
export function stockShrimp(s: GameState, shrimp: number): void { s.shrimpStock = pantryWith(s, shrimp); }

// ---------- Orders and scoring ----------

export type Filling = { kind: 'fish'; fish: CaughtFish } | { kind: 'shrimp' };
export interface TruckOrder { filling: Filling; sauce: Sauce; garnish: Garnish; }
/** `regular` is set for tonight's VIP. */
export interface TruckGuest extends TableGuest<TruckOrder, Board> { name: string; regular?: RegularId; }
/** What is on a guest's roll so far. Nothing on it times out. */
export interface Board { filled: boolean; sauce: Sauce | null; garnish: Garnish | null; }
export const emptyBoard = (): Board => ({ filled: false, sauce: null, garnish: null });

export function truckAccuracy(made: { sauce: Sauce | null; garnish: Garnish | null }, order: TruckOrder): number {
  const acc = TRUCK_ACCURACY.roll
    + TRUCK_ACCURACY.sauce * (made.sauce === order.sauce ? 1 : 0)
    + TRUCK_ACCURACY.garnish * (made.garnish === order.garnish ? 1 : 0);
  return Math.round(acc * 1e6) / 1e6; // the weights don't add to exactly 1 in floating point
}

/** What a Po'Boy lists for before craving and accuracy. */
export function listPrice(f: Filling): number {
  return f.kind === 'shrimp' ? SHRIMP.price : speciesById(f.fish.species).price * TRUCK.fishPriceFactor;
}

export function fillingName(f: Filling): string {
  return f.kind === 'shrimp' ? SHRIMP.name : `${speciesById(f.fish.species).name} Po'Boy`;
}

export const smoothieTip = (rng: Rng): number => SMOOTHIE_STATION.tip.min + Math.floor(rng() * (SMOOTHIE_STATION.tip.max - SMOOTHIE_STATION.tip.min + 1));

function weighted<T>(items: readonly T[], weights: number[], rng: Rng): T {
  const total = weights.reduce((a, b) => a + b, 0);
  let r = rng() * total;
  for (let i = 0; i < items.length; i++) { r -= weights[i]; if (r <= 0) return items[i]; }
  return items[items.length - 1];
}

/**
 * Tonight's line at the window: one guest per fish in the cooler, plus a shrimp guest now and then while the
 * pantry can cover every shrimp order already in line. On a festival night some guests order a platter of fish.
 */
export function planGuests(cooler: CaughtFish[], shrimpStock: number, rng: Rng = Math.random, festival = false): TruckGuest[] {
  const tables = planTables(cooler, festival, rng);
  const names = guestNames(GUEST_NAMES.length, rng);
  // A shrimp guest before a fish guest at this rate makes `orderShare` of all guests shrimp.
  const shrimpChance = SHRIMP.orderShare / (1 - SHRIMP.orderShare);
  let reserved = 0;
  const guests: TruckGuest[] = [];
  const order = (filling: Filling): TruckOrder => ({
    filling,
    sauce: weighted(SAUCES, SAUCE_WEIGHTS, rng),
    garnish: weighted(GARNISHES, GARNISH_WEIGHTS, rng),
  });
  const name = () => names[guests.length % names.length];
  for (const fish of tables) {
    if (canOrderShrimp(shrimpStock - reserved) && rng() < shrimpChance) {
      reserved += SHRIMP.perPlate;
      guests.push({ name: name(), order: order({ kind: 'shrimp' }), platter: null });
    }
    guests.push({ name: name(), ...seatTable(fish, (f) => order({ kind: 'fish', fish: f }), emptyBoard) });
  }
  return guests;
}

export const canOrderShrimp = (stock: number): boolean => stock >= SHRIMP.perPlate;

export interface TruckPlate {
  guest: TruckGuest;
  acc: number;
  perfect: boolean;
  craving: boolean;
  /** Before streak and Fresh-Packed. */
  base: number;
  /** After every multiplier, before the flat tips. */
  pay: number;
  streakBonus: number;
  smoothie: number;
  /** Fresh-bread tip. */
  bread: number;
  /** Flat tip for a sea fog catch's filling (systems/Weather.ts). */
  fog: number;
  /** An admirer's tip for the cat. */
  cat: number;
  /** Flat bonus for the platter this plate finished. */
  platter: number;
  /** The guest waits for the rest of their platter. */
  more: boolean;
  /** Flat tip from a regular. */
  regular: number;
  /** What a Trending Fish adds. */
  trending: number;
  visit: SpokenVisit | null;
  /** What the guest pays in all. */
  total: number;
}

/**
 * One night at the truck. Guests never leave on their own and nothing here depends on time except the bake.
 * Serving writes the plate to the state's served list and receipt; the money is banked by the Night Summary.
 */
export class FoodTruckNight {
  /** Tonight's Batch Bake once it has started, else null. */
  bake: BatchBake | null = null;
  readonly queue: TruckGuest[];
  readonly seats: (TruckGuest | null)[] = Array(MAX_SEATED_CUSTOMERS).fill(null);
  readonly boards: Board[] = Array.from({ length: MAX_SEATED_CUSTOMERS }, emptyBoard);
  /** Plates to serve tonight. */
  readonly total: number;
  streak = 0;
  earnings = 0;

  constructor(private readonly s: GameState, rng: Rng = Math.random) {
    this.queue = planGuests(s.cooler, s.shrimpStock, rng, !!festivalOn(s.day));
    seatRegular(s, this.queue, (g) => tableOrders(g).flatMap((o) => (o.filling.kind === 'fish' ? [o.filling.fish.species] : [])), rng);
    this.total = this.queue.reduce((n, g) => n + (g.platter?.dishes.length ?? 1), 0);
  }

  /** Begin the Batch Bake. The window stays shut until it's done. */
  startBake(): BatchBake { return (this.bake ??= new BatchBake()); }

  /** Orders, fillings and smoothies can be started: no bake is under way. */
  get open(): boolean { return !this.bake || this.bake.done; }

  /** Bring the next guest in line to window seat i. */
  seatNext(i: number): TruckGuest | null {
    if (!this.open) return null;
    if (this.seats[i]) return this.seats[i];
    const g = this.queue.shift() ?? null;
    this.seats[i] = g;
    this.boards[i] = g?.platter?.now.work ?? emptyBoard();
    return g;
  }

  /** Turn to dish i of the platter at `seat`. What is on the board stays with its own dish. */
  pickDish(seat: number, i: number): boolean {
    const g = this.seats[seat];
    if (!this.open || !g || !turnTo(g, i)) return false;
    this.boards[seat] = g.platter!.now.work;
    return true;
  }

  update(dt: number): void { this.bake?.update(dt); }

  /** True once every guest has been served. */
  get done(): boolean { return !this.queue.length && this.seats.every((g) => !g); }

  /** Lay the guest's filling on their roll. */
  fill(seat: number): boolean {
    const b = this.boards[seat];
    if (!this.open || !this.seats[seat] || b.filled) return false;
    b.filled = true;
    return true;
  }

  sauce(seat: number, sauce: Sauce): boolean {
    const b = this.boards[seat];
    if (!this.open || !this.seats[seat]) return false;
    b.sauce = sauce;
    return true;
  }

  garnish(seat: number, garnish: Garnish): boolean {
    const b = this.boards[seat];
    if (!this.open || !this.seats[seat]) return false;
    b.garnish = garnish;
    return true;
  }

  /** The Po'Boy at `seat` can go through the window. */
  ready(seat: number): boolean {
    const g = this.seats[seat], b = this.boards[seat];
    if (!this.open || !g || !b.filled || !b.sauce || !b.garnish) return false;
    return g.order.filling.kind !== 'shrimp' || canOrderShrimp(this.s.shrimpStock);
  }

  /**
   * Hand the Po'Boy at `seat` through the window. `smoothie` is true while tonight's smoothie jug is full: the plate
   * then also earns a flat tip after every multiplier, as a sea fog catch's filling does. `bread` is the batch's
   * fresh-bread tip, paid the same way. `fruits` is what the jug was blended from. Uses the shrimp for a shrimp order. Null when not ready.
   */
  serve(seat: number, opts: { tightPack: boolean; smoothie: boolean; fruits?: FruitId[]; bread?: number; rng?: Rng }): TruckPlate | null {
    if (!this.ready(seat)) return null;
    const at = this.seats[seat]!, guest = { ...at }, b = this.boards[seat];
    const { filling } = guest.order;
    const acc = truckAccuracy({ sauce: b.sauce, garnish: b.garnish }, guest.order);
    const perfect = acc >= PERFECT_ACCURACY;
    this.streak = perfect ? this.streak + 1 : 0;
    const craving = filling.kind === 'fish' && this.s.craves(filling.fish);
    const list = listPrice(filling);
    const species = filling.kind === 'fish' ? filling.fish.species : 'shrimp';
    const { base, pay, streakBonus } = platePay({
      species, listPrice: list, acc, craving, streak: this.streak, tightPack: opts.tightPack, crispy: false,
    });
    const smoothie = opts.smoothie && pay > 0 ? smoothieTip(opts.rng ?? Math.random) : 0;
    const bread = pay > 0 ? opts.bread ?? 0 : 0;
    const fog = filling.kind === 'fish' && filling.fish.bonus === 'fog' ? fogTip(list, pay) : 0;
    const cat = catTip(this.s, pay, this.s.served.length);
    const trending = trendingPay(this.s, pay, [{ species, list }], acc);
    const facts = { species: [species], fruits: opts.smoothie ? opts.fruits ?? [] : [], drink: null, perfect, burnt: false, pay };
    if (filling.kind === 'shrimp') this.s.shrimpStock -= SHRIMP.perPlate;
    const { bonus: platter, more } = plateDish(at, acc, TRUCK.fishPriceFactor);
    const visit = countPlate(this.s, at, facts, more, opts.rng), regular = visit?.tip ?? 0;
    const total = pay + smoothie + bread + fog + cat + platter + trending + regular;

    this.s.served.push({
      tier: filling.kind === 'fish' ? filling.fish.tier : 1, species, accuracy: acc, payout: total, craving,
      doneness: 'Golden', targetDoneness: 'Golden', streak: this.streak,
    });
    const pieces = receiptPieces({ list, acc, burnt: false, base, pay, streakBonus, flipTip: 0, tightPack: opts.tightPack });
    this.s.ledgerPlate({ species, name: fillingName(filling), ...pieces, smoothie, bread, fog, cat, platter, trending, regular, perfect, missed: !perfect });

    this.earnings += total;
    if (!more) this.seats[seat] = null;
    this.boards[seat] = more ? at.platter!.now.work : emptyBoard();
    return { guest, acc, perfect, craving, base, pay, streakBonus, smoothie, bread, fog, cat, platter, more, trending, regular, visit, total };
  }

  /** Guests at the window and in line, for the top bar. */
  get guestsLeft(): number { return this.queue.length + this.seats.filter(Boolean).length; }

  /** Guests who go home with nothing if the truck closes now. */
  get hungry(): number { return [...this.seats, ...this.queue].filter((g) => g && unfed(g)).length; }

  /** Fish that never went on a roll, for the Harbor's Special Orders board after closing. */
  leftovers(): CaughtFish[] {
    const orders = [
      ...this.seats.flatMap((g, i) => (!g ? [] : g.platter ? g.platter.dishes.filter((d) => d.acc === null && !d.work.filled).map((d) => d.order) : this.boards[i].filled ? [] : [g.order])),
      ...this.queue.flatMap((g) => g.platter?.dishes.map((d) => d.order) ?? [g.order]),
    ];
    return orders.flatMap((o) => (o.filling.kind === 'fish' ? [o.filling.fish] : []));
  }
}

// ---------- Smoothie Station ----------

/** Blender fill (0-1) after holding the blend button for dt seconds. */
export const blendStep = (level: number, dt: number): number => Math.min(1, level + BLEND.rate * dt);

/** Letting go at `level`: short of the line keeps blending; on it or past it fills the jug. */
export function blendStop(level: number): 'short' | 'perfect' | 'over' {
  if (level < BLEND.line - BLEND.window) return 'short';
  return level <= BLEND.line + BLEND.window ? 'perfect' : 'over';
}
