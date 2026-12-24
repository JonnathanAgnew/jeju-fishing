// Food Truck rules (Location 2): buying it and picking tonight's location, the shrimp pantry, the oven, the guests
// at the window, building a Po'Boy, and what each plate pays. Nothing here draws; FoodTruckScene asks these for
// every rule. Numbers live in config/truckData.ts.
import { MAX_SEATED_CUSTOMERS, PERFECT_ACCURACY } from '../config/cookingData';
import { speciesById } from '../config/fishData';
import {
  BLEND, CRUSTS, CRUST_ADJACENT_CREDIT, CRUST_THRESHOLDS, GARNISHES, GARNISH_WEIGHTS, GUEST_NAMES, ORDERABLE_CRUSTS, OVEN, SAUCES, SAUCE_WEIGHTS,
  SHRIMP, SMOOTHIE_STATION, TRUCK, TRUCK_ACCURACY, type Crust, type Garnish, type NightLocation, type Sauce,
} from '../config/truckData';
import type { CaughtFish, GameState } from '../state/GameState';
import { platePay, receiptPieces } from './RatingSystem';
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
  return true;
}

export function buySmoothieStation(s: GameState): boolean {
  if (!s.truckOwned || s.hasSmoothieStation || s.money < SMOOTHIE_STATION.cost) return false;
  s.money -= SMOOTHIE_STATION.cost;
  s.hasSmoothieStation = true;
  return true;
}

/** Pick where tonight is served. The truck needs to be owned. */
export function chooseLocation(s: GameState, loc: NightLocation): boolean {
  if (loc === 'truck' && !s.truckOwned) return false;
  s.tonightLocation = loc;
  return true;
}

/** The pantry after `shrimp` more come in, up to its size. */
export const pantryWith = (s: GameState, shrimp: number): number => Math.min(SHRIMP.stockMax, s.shrimpStock + Math.max(0, Math.floor(shrimp)));

/** Hauled shrimp also stock the pantry. */
export function stockShrimp(s: GameState, shrimp: number): void { s.shrimpStock = pantryWith(s, shrimp); }

// ---------- Crust ----------

export function crustOf(crust: number): Crust {
  let c: Crust = 'Doughy';
  for (const band of CRUSTS) if (crust >= CRUST_THRESHOLDS[band]) c = band;
  return c;
}

/** Doughy rolls stay in the oven and Burnt ones are thrown away: neither reaches a guest. */
export const servable = (c: Crust): boolean => c !== 'Doughy' && c !== 'Burnt';

export function crustScore(got: Crust, want: Crust): number {
  if (!servable(got)) return 0;
  const diff = Math.abs(CRUSTS.indexOf(got) - CRUSTS.indexOf(want));
  return diff === 0 ? 1 : diff === 1 ? CRUST_ADJACENT_CREDIT : 0;
}

/** Two rolls, one door. Closed bakes fast and hides the crust; open bakes slowly and shows it. */
export class TruckOven {
  doorOpen = false;
  /** Crust 0-100 per rack, null when empty. */
  readonly rolls: (number | null)[] = Array(OVEN.rolls).fill(null);

  /** Put a fresh roll on the first free rack. Returns the rack, or -1 when the oven is full. */
  insert(): number {
    const i = this.rolls.indexOf(null);
    if (i >= 0) this.rolls[i] = 0;
    return i;
  }

  update(dt: number): void {
    const rate = this.doorOpen ? OVEN.openRate : OVEN.closedRate;
    for (let i = 0; i < this.rolls.length; i++) {
      const c = this.rolls[i];
      if (c !== null) this.rolls[i] = Math.min(OVEN.maxCrust, c + rate * dt);
    }
  }

  crustAt(i: number): Crust | null {
    const c = this.rolls[i];
    return c === null ? null : crustOf(c);
  }

  /**
   * Take the roll off rack i. A Doughy roll stays in (null). A Burnt one is thrown away and a fresh roll goes in
   * its place for free. Otherwise the rack empties and the roll's crust comes back.
   */
  pull(i: number): Crust | null {
    const crust = this.crustAt(i);
    if (crust === null || crust === 'Doughy') return null;
    this.rolls[i] = crust === 'Burnt' ? 0 : null;
    return crust;
  }
}

// ---------- Orders and scoring ----------

export type Filling = { kind: 'fish'; fish: CaughtFish } | { kind: 'shrimp' };
export interface TruckOrder { filling: Filling; crust: Crust; sauce: Sauce; garnish: Garnish; }
export interface TruckGuest { name: string; order: TruckOrder; }
/** What is on a guest's board so far. Nothing on it times out. */
export interface Board { crust: Crust | null; filled: boolean; sauce: Sauce | null; garnish: Garnish | null; }
export const emptyBoard = (): Board => ({ crust: null, filled: false, sauce: null, garnish: null });

export function truckAccuracy(made: { crust: Crust; sauce: Sauce | null; garnish: Garnish | null }, order: TruckOrder): number {
  if (!servable(made.crust)) return 0;
  const acc = TRUCK_ACCURACY.crust * crustScore(made.crust, order.crust)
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
 * pantry can cover every shrimp order already in line.
 */
export function planGuests(cooler: CaughtFish[], shrimpStock: number, rng: Rng = Math.random): TruckGuest[] {
  const fish = [...cooler];
  for (let i = fish.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [fish[i], fish[j]] = [fish[j], fish[i]]; }
  const names = [...GUEST_NAMES];
  for (let i = names.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [names[i], names[j]] = [names[j], names[i]]; }
  // A shrimp guest before a fish guest at this rate makes `orderShare` of all guests shrimp.
  const shrimpChance = SHRIMP.orderShare / (1 - SHRIMP.orderShare);
  let reserved = 0;
  const guests: TruckGuest[] = [];
  const order = (filling: Filling): TruckGuest => ({
    name: names[guests.length % names.length],
    order: {
      filling,
      crust: ORDERABLE_CRUSTS[Math.min(ORDERABLE_CRUSTS.length - 1, Math.floor(rng() * ORDERABLE_CRUSTS.length))],
      sauce: weighted(SAUCES, SAUCE_WEIGHTS, rng),
      garnish: weighted(GARNISHES, GARNISH_WEIGHTS, rng),
    },
  });
  for (const f of fish) {
    if (canOrderShrimp(shrimpStock - reserved) && rng() < shrimpChance) {
      reserved += SHRIMP.perPlate;
      guests.push(order({ kind: 'shrimp' }));
    }
    guests.push(order({ kind: 'fish', fish: f }));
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
  /** After every multiplier, before the smoothie. */
  pay: number;
  streakBonus: number;
  smoothie: number;
  /** Flat tip for a sea fog catch's filling (systems/Weather.ts). */
  fog: number;
  /** What the guest pays in all. */
  total: number;
}

/**
 * One night at the truck. Guests never leave on their own and nothing here depends on time except the oven.
 * Serving writes the plate to the state's served list and receipt; the money is banked by the Night Summary.
 */
export class FoodTruckNight {
  readonly oven = new TruckOven();
  readonly queue: TruckGuest[];
  readonly seats: (TruckGuest | null)[] = Array(MAX_SEATED_CUSTOMERS).fill(null);
  readonly boards: Board[] = Array.from({ length: MAX_SEATED_CUSTOMERS }, emptyBoard);
  readonly total: number;
  streak = 0;
  earnings = 0;

  constructor(private readonly s: GameState, rng: Rng = Math.random) {
    this.queue = planGuests(s.cooler, s.shrimpStock, rng);
    this.total = this.queue.length;
  }

  /** Bring the next guest in line to window seat i. */
  seatNext(i: number): TruckGuest | null {
    if (this.seats[i]) return this.seats[i];
    const g = this.queue.shift() ?? null;
    this.seats[i] = g;
    this.boards[i] = emptyBoard();
    return g;
  }

  update(dt: number): void { this.oven.update(dt); }

  /** True once every guest has been served. */
  get done(): boolean { return !this.queue.length && this.seats.every((g) => !g); }

  /**
   * Pull rack `rack` for the guest at `seat`. A Burnt roll is thrown away (see TruckOven.pull) and the board is
   * left as it was; a Doughy one stays in. Returns the crust pulled, or null when nothing came out.
   */
  pull(rack: number, seat: number): Crust | null {
    if (!this.seats[seat] || this.boards[seat].crust) return null;
    const crust = this.oven.pull(rack);
    if (crust && servable(crust)) this.boards[seat].crust = crust;
    return crust;
  }

  /** Throw a Burnt roll out of rack `rack` (a fresh one goes in), whether or not a board is free for it. */
  toss(rack: number): boolean {
    if (this.oven.crustAt(rack) !== 'Burnt') return false;
    this.oven.pull(rack);
    return true;
  }

  /** Lay the guest's filling on their roll. */
  fill(seat: number): boolean {
    const b = this.boards[seat];
    if (!this.seats[seat] || !b.crust || b.filled) return false;
    b.filled = true;
    return true;
  }

  sauce(seat: number, sauce: Sauce): boolean {
    const b = this.boards[seat];
    if (!this.seats[seat] || !b.crust) return false;
    b.sauce = sauce;
    return true;
  }

  garnish(seat: number, garnish: Garnish): boolean {
    const b = this.boards[seat];
    if (!this.seats[seat] || !b.crust) return false;
    b.garnish = garnish;
    return true;
  }

  /** The Po'Boy at `seat` can go through the window. */
  ready(seat: number): boolean {
    const g = this.seats[seat], b = this.boards[seat];
    if (!g || !b.crust || !b.filled || !b.sauce || !b.garnish) return false;
    return g.order.filling.kind !== 'shrimp' || canOrderShrimp(this.s.shrimpStock);
  }

  /**
   * Hand the Po'Boy at `seat` through the window. `smoothie` is true while tonight's smoothie jug is full: the plate
   * then also earns a flat tip after every multiplier, as a sea fog catch's filling does. Uses the shrimp for a shrimp order. Null when not ready.
   */
  serve(seat: number, opts: { tightPack: boolean; smoothie: boolean; rng?: Rng }): TruckPlate | null {
    if (!this.ready(seat)) return null;
    const guest = this.seats[seat]!, b = this.boards[seat];
    const crust = b.crust!;
    const { filling } = guest.order;
    const acc = truckAccuracy({ crust, sauce: b.sauce, garnish: b.garnish }, guest.order);
    const perfect = acc >= PERFECT_ACCURACY;
    this.streak = perfect ? this.streak + 1 : 0;
    const craving = filling.kind === 'fish' && this.s.isCraving(filling.fish.tier);
    const list = listPrice(filling);
    const species = filling.kind === 'fish' ? filling.fish.species : 'shrimp';
    const { base, pay, streakBonus } = platePay({
      species, listPrice: list, acc, craving, streak: this.streak, tightPack: opts.tightPack, crispy: false,
    });
    const smoothie = opts.smoothie && pay > 0 ? smoothieTip(opts.rng ?? Math.random) : 0;
    const fog = filling.kind === 'fish' && filling.fish.bonus === 'fog' ? fogTip(list, pay) : 0;
    if (filling.kind === 'shrimp') this.s.shrimpStock -= SHRIMP.perPlate;

    this.s.served.push({
      tier: filling.kind === 'fish' ? filling.fish.tier : 1, species, accuracy: acc, payout: pay + smoothie + fog, craving,
      doneness: crust, targetDoneness: guest.order.crust, streak: this.streak,
    });
    const pieces = receiptPieces({ list, acc, burnt: false, base, pay, streakBonus, flipTip: 0, tightPack: opts.tightPack });
    this.s.ledgerPlate({ species, name: fillingName(filling), ...pieces, smoothie, fog, perfect, missed: !perfect });

    this.earnings += pay + smoothie + fog;
    this.seats[seat] = null;
    this.boards[seat] = emptyBoard();
    return { guest, acc, perfect, craving, base, pay, streakBonus, smoothie, fog, total: pay + smoothie + fog };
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
