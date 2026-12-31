// v0.6 pier side activities: the rules for Special Orders and crab traps, and the list the Harbor's
// Pier Activities hub shows. Every rule that touches money or the save lives here, so the scenes only
// draw and play. To add an activity, add an entry to pierActivities().
import { DERBY_EVERY } from '../config/derbyData';
import { rollOrders } from '../config/ordersData';
import { POT_PITCH, TRAP_COSTS } from '../config/trapData';
import { VOLLEYBALL_DAY } from '../config/volleyballData';
import { state, type CaughtFish, type SideActivityDays, type SpecialOrder, type TrapSpot } from '../state/GameState';
import { SaveSystem } from '../state/SaveSystem';
import { medalFor, type DerbyRound } from './DerbyCast';
import { stockShrimp } from './FoodTruck';
import { benefitOf } from './HarborShop';
import { paidMatchLeft, teamForDay } from './Volleyball';
import { bracketToday, cupOpen, isCupDay, nextCupDay } from './VolleyballCup';

// ---------- Unlock ladder (v0.8) ----------

export type PierUnlockId = 'orders' | 'detector' | 'derby' | 'surfboard' | 'reef' | 'traps' | 'volleyball';
/** One new thing to do each morning after Day 3, smallest payday first. */
export const PIER_UNLOCKS: { id: PierUnlockId; day: number; name: string; news: string }[] = [
  { id: 'orders', day: 4, name: 'Special Orders', news: 'Locals now pin fish orders to the pier board.' },
  { id: 'detector', day: 5, name: 'Beach Metal Detector', news: 'Low tide left something shiny in the sand.' },
  { id: 'derby', day: 6, name: 'Casting Derby', news: 'Practice today. The first derby is tomorrow.' },
  { id: 'surfboard', day: 7, name: 'Surfboard Shop', news: 'Jungmun surfers want custom boards.' },
  { id: 'reef', day: 8, name: 'Haenyeo Reef Dive', news: 'The haenyeo saved you a spot on the reef.' },
  { id: 'traps', day: 9, name: 'Crab & Shrimp Pots', news: 'Buy a pot, drop it, haul it up tomorrow.' },
  { id: 'volleyball', day: VOLLEYBALL_DAY, name: 'Beach Volleyball', news: 'Nico the lifeguard needs a partner.' },
];
export const unlockDay = (id: PierUnlockId): number => PIER_UNLOCKS.find((u) => u.id === id)!.day;
/** Pots bought before v0.8 stay usable, so a haul that is already soaking is never stranded. */
export const isUnlocked = (id: PierUnlockId): boolean => state.day >= unlockDay(id) || (id === 'traps' && state.crabTraps.owned > 0);

/** This morning's new activity, once: null if there is none or it was already announced. Saves. */
export function takeUnlockNews(): (typeof PIER_UNLOCKS)[number] | null {
  const news = PIER_UNLOCKS.find((u) => u.day === state.day);
  if (!news || state.unlocksSeenDay >= state.day) return null;
  state.unlocksSeenDay = state.day;
  SaveSystem.save();
  return news;
}

// ---------- Special Orders ----------

/** Where the board was opened from: the Harbor (last night's raw leftovers) or the boat (today's catch). */
export type OrdersFrom = 'harbor' | 'day';

/** Today's orders, rolled once per day (none before the board unlocks). Safe to call anytime. */
export function ensureOrders(rng: () => number = Math.random): SpecialOrder[] {
  if (!isUnlocked('orders')) return [];
  if (state.specialOrders.day !== state.day) {
    state.specialOrders = { day: state.day, orders: rollOrders(state.day, state.rodLevel, state.boatLevel, rng) };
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

/** What `count` more fish pay on this order. */
export function orderPay(o: SpecialOrder, count: number): number {
  const paid = (n: number) => Math.round((o.reward * n) / o.needed);
  return paid(o.delivered + count) - paid(o.delivered);
}

/**
 * Hand in every matching fish you hold (up to what's still needed). Each fish pays its share of the
 * reward on the spot, so a part-filled order is never wasted. Saves. Returns what happened.
 */
export function deliverOrder(o: SpecialOrder, from: OrdersFrom): { count: number; cash: number; completed: boolean } {
  const count = matchCount(o, from);
  if (!count) return { count: 0, cash: 0, completed: o.completed };
  const stock = orderStock(from);
  for (let i = 0; i < count; i++) stock.splice(stock.findIndex((f) => f.species === o.speciesId), 1);
  const cash = orderPay(o, count);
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
  if (!isUnlocked('traps') || cost === null || state.money < cost || trapsReady()) return false;
  state.money -= cost;
  state.crabTraps.owned += 1;
  SaveSystem.save();
  return true;
}

/** True when pots are on deck and today's drop is still open. */
export const canDropPots = (): boolean => isUnlocked('traps') && state.crabTraps.owned > 0 && !state.crabTraps.deployed;

/** Drop every pot (free), one spot grade per pot. They're ready the next morning. Saves. */
export function dropPots(spots: TrapSpot[]): void {
  const t = state.crabTraps;
  if (!canDropPots() || spots.length !== t.owned) return;
  t.deployed = true;
  t.deployedDay = state.day;
  t.spots = [...spots];
  SaveSystem.save();
}

/** Pull the pots back in the same day, to place them again. Ignored once a haul is ready. */
export function recallPots(): void {
  const t = state.crabTraps;
  if (!t.deployed || trapsReady()) return;
  t.deployed = false;
  SaveSystem.save();
}

/** Call when the first pot starts coming up: the haul is spent, so quitting can't re-roll it. */
export function beginHaul(): void {
  state.crabTraps.deployed = false;
  state.crabTraps.lastHaulDay = state.day;
  SaveSystem.save();
}

/** Sell the haul, log its shrimp and stock the Food Truck's shrimp pantry (the shrimp still sell). Call once per haul. */
export function sellHaul(cash: number, shrimp: number): void {
  state.money += cash;
  state.totalEarned += cash;
  state.crabTraps.shrimpLogged += shrimp;
  stockShrimp(state, shrimp);
  SaveSystem.save();
}

// ---------- Once-a-day side games (v0.6 Pass 2) ----------

export type DailyGame = keyof SideActivityDays;
export const playedToday = (g: DailyGame): boolean => state.sideActivityDays[g] === state.day;

/** Call on the player's first real action: today's go is spent, so quitting can't re-roll it. Saves. */
export function beginDaily(g: DailyGame): void {
  state.sideActivityDays[g] = state.day;
  SaveSystem.save();
}

/** Pay out a finished side game. Call once per game. Saves. */
export function payDaily(cash: number): void {
  state.money += cash;
  state.totalEarned += cash;
  SaveSystem.save();
}

/** Keep part of a dive's haul for the Beach Grill's Luxury Reef Garnish. Stays in the pantry until used. Saves. */
export function stockReef(abalone: number, uni: number): void {
  state.reefLuxuryToppings.abalone += abalone;
  state.reefLuxuryToppings.uni += uni;
  SaveSystem.save();
}

export const isDerbyDay = (): boolean => state.day % DERBY_EVERY === 0;
/** A scoring derby is waiting (otherwise the pier is open for free practice). */
export const derbyOpen = (): boolean => isDerbyDay() && !playedToday('derbyDay');

/** Record a scored round's best score and pay its purse on a derby day, once however it ends. Returns the cash. Saves. */
export function settleDerby(round: DerbyRound, purse: boolean): number {
  if (round.mode !== 'best3' || !round.casts || round.paidOut) return 0;
  round.paidOut = true;
  const cash = purse ? medalFor(round.score).cash : 0;
  state.derbyBestScore = Math.max(state.derbyBestScore, Math.round(round.score));
  payDaily(cash);
  return cash;
}

// ---------- Harbor hub ----------

export type PierTone = 'derby' | 'hot' | 'play' | 'wait' | 'done' | 'locked';
export interface PierActivity {
  id: PierUnlockId;
  scene: string; // scene key to open
  name: string;
  blurb: string;
  status: string; // pill text
  tone: PierTone;
  canOpen: boolean;
  action: string; // button label
  note?: string; // a second line under the blurb
}
/** A side game on the Pier Activities sheet. `game` keeps its last day played, which the "Odd jobs" trophy counts. */
export interface PierGame extends PierActivity { game: DailyGame; }

/** Before its day, an activity shows as a locked card that names the day it opens. */
function gate<A extends PierActivity>(a: A): A {
  if (isUnlocked(a.id)) return a;
  return { ...a, blurb: `Opens on Day ${unlockDay(a.id)}.`, status: `DAY ${unlockDay(a.id)}`, tone: 'locked', canOpen: false };
}

function daily(id: PierUnlockId, scene: string, game: DailyGame, name: string, todo: string, done: string, action: string): PierGame {
  const played = playedToday(game);
  return { id, game, scene, name, blurb: played ? done : todo, status: played ? 'DONE TODAY' : 'PLAY', tone: played ? 'done' : 'play', canOpen: !played, action };
}

/** Special Orders: its own button on the Harbor (v0.8). */
export function ordersActivity(): PierActivity {
  const orders = ensureOrders();
  const left = orders.filter((o) => !o.completed).length;
  return gate({
    id: 'orders', scene: 'SpecialOrders', name: 'Special Orders',
    blurb: left ? 'Locals pay 1.5 to 2 times the price for the right raw fish.' : 'Every note is stamped. New orders tomorrow.',
    status: !left ? 'DONE TODAY' : left === orders.length ? 'NEW ORDERS' : `${left} LEFT`,
    tone: left ? 'hot' : 'done', canOpen: true, action: 'Open',
  });
}

/** Crab & Shrimp Pots: its own button on the Harbor (v0.8). */
export function potsActivity(): PierActivity {
  const t = state.crabTraps;
  const ready = trapsReady();
  const pots = `${t.owned} pot${t.owned === 1 ? '' : 's'}`;
  const trap: Pick<PierActivity, 'status' | 'tone' | 'blurb'> = ready
    ? { status: 'TRAPS READY', tone: 'hot', blurb: `${pots} full of something. Winch them up!` }
    : t.deployed ? { status: 'SOAKING', tone: 'wait', blurb: `${pots} on the seabed. Ready tomorrow morning.` }
      : !t.owned ? { status: 'NO POTS YET', tone: 'wait', blurb: 'Buy a wire pot, drop it, haul crab and shrimp next morning.' }
        : t.lastHaulDay === state.day ? { status: 'DONE TODAY', tone: 'done', blurb: 'Hauled today. Drop them again for tomorrow.' }
          : { status: 'POTS ON DECK', tone: 'play', blurb: 'Find good ground, drop them, haul tomorrow morning.' };
  return gate({ id: 'traps', scene: 'TrapHaul', name: 'Crab & Shrimp Pots', ...trap, note: nextTrapCost() === null ? undefined : `${benefitOf(state, 'pot')} ${POT_PITCH}`, canOpen: ready || canDropPots(), action: ready ? 'Haul' : 'Drop pots' });
}

/** Beach volleyball: a tournament on its days, otherwise the day's match, and friendlies whenever you like. */
function volleyballActivity(): PierGame {
  const card = { id: 'volleyball', game: 'volleyballDay', scene: 'Volleyball', name: 'Beach Volleyball', canOpen: true } as const;
  if (cupOpen(state)) return { ...card, blurb: bracketToday(state) ? 'Your next round is waiting on the sand.' : 'Eight teams, three rounds. The champions take $200.', status: 'TOURNAMENT!', tone: 'derby', action: 'Enter' };
  const next = nextCupDay(state.day), cup = isCupDay(state.day) ? '' : next === state.day + 1 ? ' Tournament tomorrow.' : ` Next tournament on Day ${next}.`;
  return paidMatchLeft(state)
    ? { ...card, blurb: `You and Nico against ${teamForDay(state.day).name}.${cup}`, status: 'PLAY', tone: 'play', action: 'Play' }
    : { ...card, blurb: `Friendly matches any time.${cup}`, status: 'DONE TODAY', tone: 'done', action: 'Friendly' };
}

/** The Pier Activities sheet: the five side games, in unlock order. */
export function pierActivities(): PierGame[] {
  const best = state.derbyBestScore ? ` Your best is ${state.derbyBestScore.toLocaleString('en-US')}.` : '';
  const nextDerby = (Math.floor(state.day / DERBY_EVERY) + 1) * DERBY_EVERY;
  const derby: PierGame = derbyOpen()
    ? { id: 'derby', game: 'derbyDay', scene: 'CastingDerby', name: 'Casting Derby', blurb: `Three rings, three casts each. Win up to $300.${best}`, status: 'DERBY DAY!', tone: 'derby', canOpen: true, action: 'Enter' }
    : { id: 'derby', game: 'derbyDay', scene: 'CastingDerby', name: 'Casting Derby', blurb: `Next derby on Day ${nextDerby}.${best}`, status: isDerbyDay() ? 'DONE TODAY' : 'OPEN', tone: isDerbyDay() ? 'done' : 'wait', canOpen: true, action: 'Cast' };
  return [
    daily('detector', 'MetalDetector', 'metalDetectorDay', 'Beach Metal Detector', 'Roam the beach and dig up coins, rings and relics.', 'Beach combed. The tide buries more by tomorrow.', 'Sweep'),
    derby,
    daily('surfboard', 'SurfboardShop', 'surfboardDay', 'Surfboard Shop', 'Shape a board and paint it any way you like.', 'Board sold. The next surfer comes tomorrow.', 'Build'),
    daily('reef', 'ReefDive', 'reefDiveDay', 'Haenyeo Reef Dive', 'Pry abalone, uni and pearls off the reef. Come up for air.', 'Dive done. Rest your lungs until tomorrow.', 'Dive'),
    volleyballActivity(),
  ].map(gate);
}

/** Something in the Pier Activities sheet wants attention (drives its button's badge). */
export const pierHighlights = (): PierActivity[] => pierActivities().filter((a) => a.tone === 'hot' || a.tone === 'derby').sort((a, b) => Number(b.tone === 'derby') - Number(a.tone === 'derby'));
