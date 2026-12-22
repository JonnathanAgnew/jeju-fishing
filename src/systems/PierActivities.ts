// v0.6 pier side activities: the rules for Special Orders and crab traps, and the list the Harbor's
// Pier Activities hub shows. Every rule that touches money or the save lives here, so the scenes only
// draw and play. To add an activity, add an entry to pierActivities().
import { rollOrders } from '../config/ordersData';
import { TRAP_COSTS } from '../config/trapData';
import { state, type CaughtFish, type SpecialOrder } from '../state/GameState';
import { SaveSystem } from '../state/SaveSystem';

// ---------- Special Orders ----------

/** Where the board was opened from: the Harbor (last night's raw leftovers) or the boat (today's catch). */
export type OrdersFrom = 'harbor' | 'day';

/** Today's orders, rolled once per day. Safe to call anytime. */
export function ensureOrders(): SpecialOrder[] {
  if (state.specialOrders.day !== state.day) {
    state.specialOrders = { day: state.day, orders: rollOrders(state.day, state.rodLevel, state.boatLevel) };
  }
  return state.specialOrders.orders;
}

/** The raw fish you can hand in. */
export const orderStock = (from: OrdersFrom): CaughtFish[] => (from === 'day' ? state.caught : state.cooler);

/** How many fish you hold that this order still wants. */
export function matchCount(o: SpecialOrder, from: OrdersFrom): number {
  if (o.completed) return 0;
  return Math.min(o.needed - o.delivered, orderStock(from).filter((f) => f.species === o.speciesId).length);
}

export const hasOrderMatch = (from: OrdersFrom): boolean => ensureOrders().some((o) => matchCount(o, from) > 0);

/**
 * Hand in every matching fish you hold (up to what's still needed). Each fish pays its share of the
 * reward on the spot, so a part-filled order is never wasted. Saves. Returns what happened.
 */
export function deliverOrder(o: SpecialOrder, from: OrdersFrom): { count: number; cash: number; completed: boolean } {
  const count = matchCount(o, from);
  if (!count) return { count: 0, cash: 0, completed: o.completed };
  const stock = orderStock(from);
  for (let i = 0; i < count; i++) stock.splice(stock.findIndex((f) => f.species === o.speciesId), 1);
  const paid = (n: number) => Math.round((o.reward * n) / o.needed);
  const cash = paid(o.delivered + count) - paid(o.delivered);
  o.delivered += count;
  o.completed = o.delivered >= o.needed;
  state.money += cash;
  state.totalEarned += cash;
  // Handed in on the way to the grill: show it on tonight's receipt (Harbor hand-ins happen between nights).
  if (from === 'day') state.ledger.milestoneBounties.push({ title: `Order: ${o.client}`, cash });
  SaveSystem.save();
  return { count, cash, completed: o.completed };
}

// ---------- Crab & shrimp pots ----------

/** Pots were dropped on an earlier day and are waiting to be winched up. */
export const trapsReady = (): boolean => state.crabTraps.deployed && state.day > state.crabTraps.deployedDay;

/** Price of the next pot, or null when you own them all. */
export const nextTrapCost = (): number | null => TRAP_COSTS[state.crabTraps.owned] ?? null;

/** Buy the next pot. Blocked while a haul is waiting, so a new pot can't come up full on day one. */
export function buyTrap(): boolean {
  const cost = nextTrapCost();
  if (cost === null || state.money < cost || trapsReady()) return false;
  state.money -= cost;
  state.crabTraps.owned += 1;
  SaveSystem.save();
  return true;
}

/** Drop the pots (free) or pull them back in the same day. Ignored once a haul is ready. */
export function setTraps(deployed: boolean): void {
  const t = state.crabTraps;
  if (!t.owned || trapsReady() || t.deployed === deployed) return;
  t.deployed = deployed;
  if (deployed) t.deployedDay = state.day;
  SaveSystem.save();
}

/** Call when the first pot starts coming up: the haul is spent, so quitting can't re-roll it. */
export function beginHaul(): void {
  state.crabTraps.deployed = false;
  state.crabTraps.lastHaulDay = state.day;
  SaveSystem.save();
}

/** Sell the haul and log its shrimp. Call once per haul. */
export function sellHaul(cash: number, shrimp: number): void {
  state.money += cash;
  state.totalEarned += cash;
  state.crabTraps.shrimpLogged += shrimp;
  SaveSystem.save();
}

// ---------- Harbor hub ----------

export type PierTone = 'hot' | 'play' | 'wait' | 'done';
export interface PierActivity {
  id: string;
  scene: string; // scene key to open
  name: string;
  blurb: string;
  status: string; // pill text
  tone: PierTone;
  canOpen: boolean;
  action: string; // button label
}

export function pierActivities(): PierActivity[] {
  const orders = ensureOrders();
  const left = orders.filter((o) => !o.completed).length;
  const t = state.crabTraps;
  const ready = trapsReady();
  const pots = `${t.owned} pot${t.owned === 1 ? '' : 's'}`;
  const trap: Pick<PierActivity, 'status' | 'tone' | 'blurb'> = ready
    ? { status: 'TRAPS READY', tone: 'hot', blurb: `${pots} full of something. Winch them up!` }
    : t.deployed ? { status: 'SOAKING', tone: 'wait', blurb: `${pots} on the seabed. Ready tomorrow morning.` }
      : !t.owned ? { status: 'NO POTS YET', tone: 'wait', blurb: 'Buy a wire pot, drop it, haul crab and shrimp next morning.' }
        : t.lastHaulDay === state.day ? { status: 'DONE TODAY', tone: 'done', blurb: 'Hauled today. Drop them again for tomorrow.' }
          : { status: 'POTS ON DECK', tone: 'play', blurb: 'Drop them now, haul them tomorrow morning.' };
  return [
    {
      id: 'orders', scene: 'SpecialOrders', name: 'Special Orders',
      blurb: left ? 'Locals pay 1.5 to 2 times the price for the right raw fish.' : 'Every note is stamped. New orders tomorrow.',
      status: !left ? 'DONE TODAY' : left === orders.length ? 'NEW ORDERS' : `${left} LEFT`,
      tone: left ? 'hot' : 'done', canOpen: true, action: 'See the board',
    },
    { id: 'traps', scene: 'TrapHaul', name: 'Crab & Shrimp Pots', ...trap, canOpen: ready, action: 'Haul pots' },
  ];
}

/** Something on the pier wants attention (drives the Harbor button's badge). */
export const pierHighlights = (): PierActivity[] => pierActivities().filter((a) => a.tone === 'hot');
