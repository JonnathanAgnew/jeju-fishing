// Harbor Special Orders (v0.6): who asks, for what, and how much they pay. All tuning lives here.
import type { SpecialOrder } from '../state/GameState';
import { SPECIES, type FishTier } from './fishData';

export const ORDERS_PER_DAY = 3;

/** Notes pay this much over the fish's list price (per fish, rounded so it never leaves the range). */
export const ORDER_PAY = { min: 1.5, max: 2 } as const;

/**
 * When each tier starts showing up. BOTH the day and the rod must be there: every depth is open from
 * day 1, but a branch on a string won't land a tuna, and the first days should stay near the surface.
 */
export const TIER_ACCESS: Record<FishTier, { day: number; rod: number }> = {
  1: { day: 1, rod: 1 },
  2: { day: 1, rod: 1 },
  3: { day: 4, rod: 2 },
  4: { day: 7, rod: 3 },
  5: { day: 11, rod: 4 },
};

/** How many fish a note asks for [min, max]. A decent player lands about 5-10 a day, of 16 species. */
const QUANTITY: Record<FishTier, [number, number]> = { 1: [2, 3], 2: [1, 2], 3: [1, 1], 4: [1, 1], 5: [1, 1] };
/** Better gear, bigger orders: a real boat adds a surface fish, a strong rod can mean two mid-water fish. */
const BIG_BOAT = { level: 3, tier1Max: 4 };
const STRONG_ROD = { level: 4, tier3Max: 2 };
/** Most fish the whole board may ask for: [days 1-3, later]. */
const BOARD_MAX_FISH = [4, 7] as const;

/** From this day the easy note is sometimes Tier 2 instead of Tier 1. */
const EASY_TIER2 = { day: 6, chance: 0.35 };
/** Chance that the big note goes for the best tier you can reach (otherwise one tier below). */
const TOP_TIER_CHANCE = 0.6;

export interface OrderClient {
  name: string; // written big on the note, keep it under about 20 characters
  line: string; // one short sentence, in their voice
  tiers: FishTier[]; // what they can afford / would ask for
}

/** At least 3 clients per tier, so three different people can always be found. */
export const CLIENTS: OrderClient[] = [
  { name: "Grandma's Stew", line: 'The pot is on. Do not be late, sweetie.', tiers: [1, 2] },
  { name: "Dockworkers' Lunch", line: 'Twelve crates in and we are starving.', tiers: [1] },
  { name: 'School Lunch Lady', line: 'Forty kids. Zero leftovers, I hope.', tiers: [1, 2] },
  { name: 'Haenyeo Rest Hut', line: 'We dive for abalone. You bring the fish.', tiers: [1, 2, 3] },
  { name: 'Olle Trail Hikers', line: 'Route 7 nearly finished us. Feed us.', tiers: [1, 2] },
  { name: 'Ferry Crew', line: 'We sail again at six. Hot food first.', tiers: [1, 2, 3] },
  { name: 'Lighthouse Keeper', line: 'Just me and the gulls up here tonight.', tiers: [1, 2] },
  { name: 'Tangerine Farmer', line: 'I pay cash. Also have tangerines.', tiers: [2, 3] },
  { name: 'Black Pork Joint', line: 'One table wants fish. Do not tell the pigs.', tiers: [2, 3] },
  { name: 'Resort Chef', line: 'It must look good on a very big plate.', tiers: [3, 4, 5] },
  { name: 'Wedding Hall', line: 'Two hundred guests. One picky aunt.', tiers: [3, 4, 5] },
  { name: 'Hallasan Lodge', line: 'Snowed in with a grill and big dreams.', tiers: [3, 4] },
  { name: 'Museum Director', line: 'We paint it first. Then we eat it.', tiers: [4, 5] },
  { name: 'Seoul Food Critic', line: 'I flew here for this. Impress me.', tiers: [4, 5] },
  { name: 'Jeju Fish Auction', line: 'Bring the big one. Bidding starts at five.', tiers: [4, 5] },
];

const LINES = new Map(CLIENTS.map((c) => [c.name, c.line]));
/** The client's sentence for the note ('' if an old save names somebody who moved away). */
export const clientLine = (client: string): string => LINES.get(client) ?? '';

const int = (lo: number, hi: number) => lo + Math.floor(Math.random() * (hi - lo + 1));
const pick = <T>(list: T[]): T => list[Math.floor(Math.random() * list.length)];

/** Tiers a note may ask for with this day and rod. */
export const orderTiers = (day: number, rodLevel: number): FishTier[] =>
  ([1, 2, 3, 4, 5] as FishTier[]).filter((t) => day >= TIER_ACCESS[t].day && rodLevel >= TIER_ACCESS[t].rod);

/**
 * Roll a fresh board for a day: one easy note, one middle note and one big note, in random order.
 * Pure apart from Math.random: reads nothing from the game state.
 */
export function rollOrders(day: number, rodLevel: number, boatLevel: number): SpecialOrder[] {
  const top = Math.max(...orderTiers(day, rodLevel)) as FishTier;
  const below = (t: number) => Math.max(1, t) as FishTier;
  const easy: FishTier = day >= EASY_TIER2.day && Math.random() < EASY_TIER2.chance ? 2 : 1;
  const big = Math.random() < TOP_TIER_CHANCE ? top : below(top - 1);
  const mid = top <= 2 ? (int(1, 2) as FishTier) : below(int(2, Math.max(2, top - 2)));

  const species = new Set<string>();
  const clients = new Set<string>();
  const notes = [easy, mid, big].slice(0, ORDERS_PER_DAY).map((tier) => {
    const fish = pick(SPECIES.filter((s) => s.tier === tier && !species.has(s.id)));
    species.add(fish.id);
    const client = pick(CLIENTS.filter((c) => c.tiers.includes(tier) && !clients.has(c.name)));
    clients.add(client.name);
    const [lo, base] = QUANTITY[tier];
    const hi = tier === 1 && boatLevel >= BIG_BOAT.level ? BIG_BOAT.tier1Max
      : tier === 3 && rodLevel >= STRONG_ROD.level ? STRONG_ROD.tier3Max : base;
    // Whole dollars per fish, kept inside 1.5x-2x, so a part delivery always pays an even share.
    const each = int(Math.ceil(fish.price * ORDER_PAY.min), Math.floor(fish.price * ORDER_PAY.max));
    return { client: client.name, speciesId: fish.id, needed: int(lo, hi), each };
  });

  // Keep the whole board doable in the shortest day: trim the longest list until it fits.
  const cap = BOARD_MAX_FISH[day <= 3 ? 0 : 1];
  while (notes.reduce((n, o) => n + o.needed, 0) > cap) notes.reduce((a, b) => (b.needed > a.needed ? b : a)).needed -= 1;

  for (let i = notes.length - 1; i > 0; i--) { const j = int(0, i); [notes[i], notes[j]] = [notes[j], notes[i]]; }
  return notes.map((o, i) => ({
    id: `d${day}-${i}`, client: o.client, speciesId: o.speciesId, needed: o.needed, delivered: 0, reward: o.each * o.needed, completed: false,
  }));
}
