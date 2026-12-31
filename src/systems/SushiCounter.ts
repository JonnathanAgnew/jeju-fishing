// Pier Sunset Restaurant rules (Location 3): buying it, tonight's guests, slicing along the guide lines, building the
// plate in order, and what it pays. Nothing here draws and guests never leave on their own; SushiScene asks these for
// every rule. Numbers live in config/sushiData.ts, drinks in systems/Bar.ts.
import { FULL_BAR } from '../config/barData';
import { MAX_SEATED_CUSTOMERS } from '../config/cookingData';
import { speciesById } from '../config/fishData';
import { GUEST_NAMES } from '../config/guestNames';
import { regularById, type RegularId } from '../config/regularsData';
import {
  CUTS, CUT_DEFS, FILLET, FINISHES, SLICE, SMALL_PLATE, SMALL_PLATE_ID, STYLES, STYLE_PARTS, SUSHI, SUSHI_ACCURACY,
  type Cut, type Finish, type SushiPart, type SushiStyle,
} from '../config/sushiData';
import type { CaughtFish, GameState } from '../state/GameState';
import { DrinkMix, drinkName, rollDrink, type DrinkOrder } from './Bar';
import { festivalOn } from './Festivals';
import { trendingPay } from './Gazette';
import { guestNames } from './GuestLine';
import { noteNews } from './News';
import { planTables, plateDish, seatTable, tableOrders, turnTo, unfed, type TableGuest } from './Platters';
import { platePay, receiptPieces } from './RatingSystem';
import { catTip } from './CatCare';
import { countPlate, seatRegular, type SpokenVisit } from './Regulars';
import { fogTip } from './Weather';

type Rng = () => number;

// ---------- Harbor ----------

/** What still stands between the player and the restaurant, or null when it can be bought (or is owned). */
export function sushiNeeds(s: GameState): 'truck' | 'rating' | 'money' | null {
  if (s.sushiOwned) return null;
  if (!s.truckOwned) return 'truck';
  if (s.rating < SUSHI.minRating) return 'rating';
  return s.money < SUSHI.cost ? 'money' : null;
}

/** Buy the restaurant. It is picked for tonight straight away. False when it is owned or can't be bought yet. */
export function buySushi(s: GameState): boolean {
  if (s.sushiOwned || sushiNeeds(s)) return false;
  s.money -= SUSHI.cost;
  s.sushiOwned = true;
  s.tonightLocation = 'sushi';
  noteNews(s, { kind: 'restaurant' });
  return true;
}

export function buyFullBar(s: GameState): boolean {
  if (!s.sushiOwned || s.hasFullBar || s.money < FULL_BAR.cost) return false;
  s.money -= FULL_BAR.cost;
  s.hasFullBar = true;
  return true;
}

// ---------- Slicing ----------

export interface Point { x: number; y: number; }
/** A straight cut: where it crosses the fillet's middle line, and its lean in degrees (positive: top leans right). */
export interface Slash { at: number; tilt: number; }

const RAD = Math.PI / 180;
const MID_Y = FILLET.y + FILLET.h / 2;

/** The guide lines for a cut, left to right. Each one frees a slice; the tail stays on the board. */
export function guideLines(cut: Cut): Slash[] {
  const { slices, tilt } = CUT_DEFS[cut];
  return Array.from({ length: slices }, (_, i) => ({ at: FILLET.x + (FILLET.w * (i + 1)) / (slices + 1), tilt }));
}

/** Where a slash is at height y. */
export const slashX = (s: Slash, y: number): number => s.at - (y - MID_Y) * Math.tan(s.tilt * RAD);

export function sliceScore(offDeg: number, offPx: number): number {
  const loss = Math.max(0, Math.abs(offDeg) - SLICE.freeDeg) * SLICE.lossPerDeg + Math.max(0, Math.abs(offPx) - SLICE.freePx) * SLICE.lossPerPx;
  return Math.max(0, Math.round((1 - loss) * 1e6) / 1e6);
}

/**
 * The straight line that best fits a drag where it crosses the fillet, or null when it doesn't go far enough through.
 * The fit is weighted by height travelled and not by point, so it doesn't depend on speed or on how often the pointer reports.
 */
export function slashFrom(points: readonly Point[]): Slash | null {
  const top = FILLET.y, bottom = FILLET.y + FILLET.h;
  let w = 0, sx = 0, sy = 0, sxy = 0, syy = 0, lo = Infinity, hi = -Infinity;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i], dy = b.y - a.y;
    if (!dy) continue;
    const y0 = Math.max(top, Math.min(a.y, b.y)), y1 = Math.min(bottom, Math.max(a.y, b.y)), h = y1 - y0;
    if (h <= 0) continue;
    const xAt = (y: number) => a.x + ((y - a.y) / dy) * (b.x - a.x);
    // Exact integrals over the segment of x, y, xy and y squared, with y measured from the middle.
    const xm = (xAt(y0) + xAt(y1)) / 2, ym = (y0 + y1) / 2 - MID_Y, slope = (b.x - a.x) / dy;
    w += h; sx += xm * h; sy += ym * h;
    sxy += (xm * ym + (slope * h * h) / 12) * h;
    syy += (ym * ym + (h * h) / 12) * h;
    lo = Math.min(lo, y0); hi = Math.max(hi, y1);
  }
  if (hi - lo < FILLET.h * SLICE.minCross) return null;
  const slope = (w * sxy - sx * sy) / (w * syy - sy * sy);
  return { at: (sx - slope * sy) / w, tilt: -Math.atan(slope) / RAD };
}

/** A finished cut: the line it took and its score. */
export interface Slice extends Slash { score: number; }

// ---------- Orders ----------

export interface SushiOrder { kind: 'sushi'; fish: CaughtFish; style: SushiStyle; cut: Cut; finish: Finish; }
/** Tier 1 fish on one plate: nothing to slice or build. */
export interface SmallOrder { kind: 'small'; fish: CaughtFish[]; }
/** `regular` is set for tonight's VIP. */
export interface SushiGuest extends TableGuest<SushiOrder | SmallOrder, SushiPlate> { name: string; drink: DrinkOrder | null; regular?: RegularId; }
const fishOn = (o: SushiOrder | SmallOrder): CaughtFish[] => (o.kind === 'sushi' ? [o.fish] : o.fish);

/** A guest's plate so far. Nothing on it times out. */
export interface SushiPlate {
  /** One entry per guide line, in line order. Null until it's cut. */
  slices: (Slice | null)[];
  /** The one fresh fillet has been used. */
  wiped: boolean;
  style: SushiStyle | null;
  /** How many of the style's parts are down. */
  parts: number;
  finish: Finish | null;
}
const plateFor = (o: SushiOrder | SmallOrder | null): SushiPlate => ({
  slices: o?.kind === 'sushi' ? guideLines(o.cut).map(() => null) : [], wiped: false, style: null, parts: 0, finish: null,
});

/** Slicing 50% (average of all slices), style 30%, finish 20%. A perfect plate counts as 1. */
export function sushiAccuracy(slices: readonly number[], rightStyle: boolean, rightFinish: boolean): { acc: number; perfect: boolean } {
  if (rightStyle && rightFinish && slices.length > 0 && slices.every((s) => s >= SLICE.perfect)) return { acc: 1, perfect: true };
  const average = slices.length ? slices.reduce((a, b) => a + b, 0) / slices.length : 0;
  const acc = SUSHI_ACCURACY.slices * average + SUSHI_ACCURACY.style * (rightStyle ? 1 : 0) + SUSHI_ACCURACY.finish * (rightFinish ? 1 : 0);
  return { acc: Math.round(acc * 1e6) / 1e6, perfect: false };
}

/** What a plate lists for before craving and accuracy. */
export function sushiListPrice(o: SushiOrder | SmallOrder): number {
  return o.kind === 'sushi' ? speciesById(o.fish.species).price * SUSHI.priceFactor : o.fish.reduce((sum, f) => sum + speciesById(f.species).price, 0);
}

export function dishName(o: SushiOrder | SmallOrder): string {
  return o.kind === 'sushi' ? `${speciesById(o.fish.species).name} ${o.style.toLowerCase()}` : SMALL_PLATE.name;
}

function shuffled<T>(items: readonly T[], rng: Rng): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
}

/**
 * Tonight's line: one guest per fish that can be sliced, and one per small plate of the rest. On a festival night some order a
 * platter first. Drinks need the Full Bar.
 */
export function planSushiGuests(cooler: readonly CaughtFish[], fullBar: boolean, rng: Rng = Math.random, festival = false): SushiGuest[] {
  const pick = <T,>(items: readonly T[]): T => items[Math.min(items.length - 1, Math.floor(rng() * items.length))];
  const platters = festival ? planTables(cooler, true, rng).filter((t) => t.length > 1) : [], shared = new Set(platters.flat());
  const singles = cooler.filter((f) => !shared.has(f)), small = singles.filter((f) => f.tier < SUSHI.minTier);
  const slice = (fish: CaughtFish): SushiOrder => ({ kind: 'sushi', fish, style: pick(STYLES), cut: pick(CUTS), finish: pick(FINISHES) });
  const orders: (SushiOrder | SmallOrder)[] = singles.filter((f) => f.tier >= SUSHI.minTier).map(slice);
  for (let i = 0; i < small.length; i += SMALL_PLATE.perPlate) orders.push({ kind: 'small', fish: small.slice(i, i + SMALL_PLATE.perPlate) });
  const names = guestNames(GUEST_NAMES.length, rng);
  const tables: TableGuest<SushiOrder | SmallOrder, SushiPlate>[] = [
    ...orders.map((order) => ({ order, platter: null })),
    ...platters.map((t) => seatTable(t, (f) => (f.tier < SUSHI.minTier ? { kind: 'small' as const, fish: [f] } : slice(f)), plateFor)),
  ];
  return shuffled(tables, rng).map((t, i) => ({ name: names[i % names.length], ...t, drink: fullBar ? rollDrink(rng) : null }));
}

export type SushiStep = 'slice' | 'build' | 'finish' | 'drink' | 'serve';

export interface ServedSushi {
  guest: SushiGuest;
  acc: number;
  perfect: boolean;
  craving: boolean;
  /** After every multiplier, before the flat tips. */
  pay: number;
  streakBonus: number;
  /** Flat tip for the drink. */
  drink: number;
  /** Flat tip for sea fog catches. */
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

/** One night at the counter. Serving writes the plate to the state's served list and receipt; the Night Summary banks it. */
export class SushiNight {
  readonly queue: SushiGuest[];
  readonly seats: (SushiGuest | null)[] = Array(MAX_SEATED_CUSTOMERS).fill(null);
  readonly plates: SushiPlate[] = Array.from({ length: MAX_SEATED_CUSTOMERS }, () => plateFor(null));
  /** Each seat's drink, null when they didn't order one. */
  readonly drinks: (DrinkMix | null)[] = Array(MAX_SEATED_CUSTOMERS).fill(null);
  /** Plates to serve tonight. */
  readonly total: number;
  streak = 0;
  earnings = 0;

  constructor(private readonly s: GameState, rng: Rng = Math.random) {
    this.queue = planSushiGuests(s.cooler, s.hasFullBar, rng, !!festivalOn(s.day));
    const vip = seatRegular(s, this.queue, (g) => tableOrders(g).flatMap(fishOn).map((f) => f.species), rng);
    // A regular always asks for their own drink.
    if (vip && s.hasFullBar) this.queue.find((g) => g.regular)!.drink = { ...regularById(vip).drink };
    this.total = this.queue.reduce((n, g) => n + (g.platter?.dishes.length ?? 1), 0);
  }

  /** Seat the next guest in line at stool i. */
  seatNext(i: number): SushiGuest | null {
    if (this.seats[i]) return this.seats[i];
    const g = this.queue.shift() ?? null;
    this.seats[i] = g;
    this.plates[i] = g?.platter?.now.work ?? plateFor(g?.order ?? null);
    this.drinks[i] = g?.drink ? new DrinkMix(g.drink) : null;
    return g;
  }

  /** Turn to dish i of the platter at `seat`. What has been cut and built stays with its own dish. */
  pickDish(seat: number, i: number): boolean {
    const g = this.seats[seat];
    if (!g || !turnTo(g, i)) return false;
    this.plates[seat] = g.platter!.now.work;
    return true;
  }

  /** Only a drink in the player's hands moves with time. */
  update(dt: number): void { for (const d of this.drinks) d?.update(dt); }

  /** True once every guest has been served. */
  get done(): boolean { return !this.queue.length && this.seats.every((g) => !g); }

  private sushi(seat: number): SushiOrder | null {
    const o = this.seats[seat]?.order;
    return o?.kind === 'sushi' ? o : null;
  }

  /** What seat's order needs next, or null at an empty stool. A platter's drink can go out with its last dish. */
  step(seat: number): SushiStep | null {
    if (!this.seats[seat]) return null;
    const p = this.plates[seat];
    if (this.sushi(seat)) {
      if (p.slices.some((s) => !s)) return 'slice';
      if (!p.style || p.parts < STYLE_PARTS[p.style].length) return 'build';
      if (!p.finish) return 'finish';
    }
    const drink = this.drinks[seat];
    return drink && !drink.done && this.lastPlate(seat) ? 'drink' : 'serve';
  }

  private lastPlate(seat: number): boolean { return (this.seats[seat]?.platter?.left ?? 1) === 1; }

  /**
   * Cut the fillet along `slash`. It counts for the nearest guide line; returns that line's index and the slice. Null, with
   * nothing changed, when it misses the fillet or lands on a line that is already cut.
   */
  cut(seat: number, slash: Slash | null): { line: number; slice: Slice } | null {
    const o = this.sushi(seat);
    if (!o || !slash || slash.at < FILLET.x || slash.at > FILLET.x + FILLET.w || this.step(seat) !== 'slice') return null;
    const lines = guideLines(o.cut), away = lines.map((l) => Math.abs(l.at - slash.at));
    const line = away.indexOf(Math.min(...away)), { slices } = this.plates[seat];
    if (slices[line]) return null;
    const slice = { ...slash, score: sliceScore(slash.tilt - lines[line].tilt, away[line]) };
    slices[line] = slice;
    return { line, slice };
  }

  /** A fresh fillet is still to be had, until the cut fish is on the plate. */
  canWipe(seat: number): boolean {
    const p = this.plates[seat], laid = p.style ? STYLE_PARTS[p.style].slice(0, p.parts) : [];
    return !!this.sushi(seat) && !p.wiped && p.slices.some(Boolean) && !laid.includes('Fish');
  }

  /** Wipe the board and start over on a fresh fillet. Once per plate. */
  wipe(seat: number): boolean {
    if (!this.canWipe(seat)) return false;
    Object.assign(this.plates[seat], plateFor(this.seats[seat]!.order), { wiped: true });
    return true;
  }

  /** Pick the style to build. Changing it before the last part puts the parts back. */
  setStyle(seat: number, style: SushiStyle): boolean {
    const p = this.plates[seat];
    if (this.step(seat) !== 'build') return false;
    if (p.style !== style) { p.style = style; p.parts = 0; }
    return true;
  }

  /** Lay a part. The wrong one changes nothing and gives false. */
  addPart(seat: number, part: SushiPart): boolean {
    const p = this.plates[seat];
    if (this.step(seat) !== 'build' || !p.style || STYLE_PARTS[p.style][p.parts] !== part) return false;
    p.parts += 1;
    return true;
  }

  /** Brush on a finish, or leave it Plain. It can be changed until the plate goes out. */
  setFinish(seat: number, finish: Finish): boolean {
    const p = this.plates[seat];
    if (!this.sushi(seat) || !p.style || p.parts < STYLE_PARTS[p.style].length) return false;
    p.finish = finish;
    return true;
  }

  ready(seat: number): boolean { return this.step(seat) === 'serve'; }

  /** Hand over the plate and its drink. The drink and fog tips are flat, after every multiplier. Null when not ready. */
  serve(seat: number, opts: { tightPack: boolean }): ServedSushi | null {
    if (!this.ready(seat)) return null;
    const at = this.seats[seat]!, guest = { ...at }, { order } = guest, p = this.plates[seat];
    const { acc, perfect } = order.kind === 'sushi'
      ? sushiAccuracy(p.slices.map((s) => s?.score ?? 0), p.style === order.style, p.finish === order.finish)
      : { acc: 1, perfect: false };
    // A small plate takes no skill, so it neither builds a streak nor breaks one.
    if (order.kind === 'sushi') this.streak = perfect ? this.streak + 1 : 0;
    const streak = order.kind === 'sushi' ? this.streak : 0;
    const fish = fishOn(order);
    const tier = fish[0].tier, craving = this.s.craves(fish[0]), list = sushiListPrice(order);
    const species = order.kind === 'sushi' ? order.fish.species : SMALL_PLATE_ID;
    const { base, pay, streakBonus } = platePay({ species, listPrice: list, acc, craving, streak, tightPack: opts.tightPack, crispy: false });
    const drink = pay > 0 && this.lastPlate(seat) ? this.drinks[seat]?.tip ?? 0 : 0;
    const listOf = (f: CaughtFish) => speciesById(f.species).price * (order.kind === 'sushi' ? SUSHI.priceFactor : 1);
    const fog = fish.filter((f) => f.bonus === 'fog').reduce((sum, f) => sum + fogTip(listOf(f), pay), 0);
    const cat = catTip(this.s, pay, this.s.served.length);
    const trending = trendingPay(this.s, pay, fish.map((f) => ({ species: f.species, list: listOf(f) })), acc);
    const facts = { species: fish.map((f) => f.species), fruits: [], drink: guest.drink, perfect, burnt: false, pay };
    const { bonus: platter, more } = plateDish(at, acc, SUSHI.priceFactor);
    const visit = countPlate(this.s, at, facts, more), regular = visit?.tip ?? 0;
    const total = pay + drink + fog + cat + platter + trending + regular;

    this.s.served.push({ tier, species, accuracy: acc, payout: total, craving, doneness: 'Fresh', targetDoneness: 'Fresh', streak });
    const pieces = receiptPieces({ list, acc, burnt: false, base, pay, streakBonus, flipTip: 0, tightPack: opts.tightPack });
    this.s.ledgerPlate({
      species, name: order.kind === 'sushi' ? `${speciesById(species).name} sushi` : SMALL_PLATE.name, ...pieces, drink, fog, cat, platter, trending, regular, perfect, missed: acc < 1,
    });

    this.earnings += total;
    this.plates[seat] = more ? at.platter!.now.work : plateFor(null);
    if (!more) { this.seats[seat] = null; this.drinks[seat] = null; }
    return { guest, acc, perfect, craving, pay, streakBonus, drink, fog, cat, platter, more, trending, regular, visit, total };
  }

  /** Fish nobody has put a knife to, for the Harbor's Special Orders board after closing. */
  leftovers(): CaughtFish[] {
    const whole = (p: SushiPlate) => !p.wiped && !p.slices.some(Boolean);
    const orders = [
      ...this.seats.flatMap((g, i) => (!g ? [] : g.platter ? g.platter.dishes.filter((d) => d.acc === null && whole(d.work)).map((d) => d.order) : whole(this.plates[i]) ? [g.order] : [])),
      ...this.queue.flatMap((g) => g.platter?.dishes.map((d) => d.order) ?? [g.order]),
    ];
    return orders.flatMap(fishOn);
  }

  /** Guests at the counter and in line, for the top bar. */
  get guestsLeft(): number { return this.queue.length + this.seats.filter(Boolean).length; }

  /** Guests who go home with nothing if the restaurant closes now. */
  get hungry(): number { return [...this.seats, ...this.queue].filter((g) => g && unfed(g)).length; }
}

/** What a guest asked for, in words, for screen readers. */
export function orderText(g: SushiGuest): string {
  const o = g.order;
  const dish = o.kind === 'sushi' ? `${dishName(o)}, ${o.cut.toLowerCase()} cut, ${o.finish === 'Plain' ? 'left plain' : o.finish.toLowerCase()}` : dishName(o).toLowerCase();
  return `${g.name} wants a ${dish}${g.drink ? `, and a ${drinkName(g.drink)}` : ''}`;
}
