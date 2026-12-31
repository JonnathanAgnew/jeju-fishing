// Plays whole runs without drawing, to check how long the climb takes (tests/economy.test.ts). Every price, payout and rule
// comes from the config tables and the game's own functions, so a changed number changes the answer. How each player behaves
// is in config/economySimData.ts. The game itself never imports this file.
//
// A run is played on the shared `state`, because the logbook's rules read it. Nothing here saves, but `state` is left as the
// last run ended.
import { JUICE_TIP, PERFECT_ACCURACY } from '../config/cookingData';
import { SIM, SIM_PLAYERS, type PlayerId, type SimPlayer } from '../config/economySimData';
import { FISH, FISH_TIERS, LEGENDARIES, CRAVING_MULTIPLIER, rollSpecies, speciesById, type FishTier } from '../config/fishData';
import { ORDER_PAY, TIER_ACCESS } from '../config/ordersData';
import { regularById, type RegularId } from '../config/regularsData';
import { RIVAL_BOATS } from '../config/rivalBoatData';
import { FULL_BAR } from '../config/barData';
import { FINISHES, STYLE_PARTS, STYLES, SUSHI, SUSHI_ACCURACY } from '../config/sushiData';
import { rollBoardWish, sellBoard } from '../config/surfboardData';
import { GARNISHES, SAUCES, SMOOTHIE_STATION, TRUCK, TRUCK_ACCURACY, type NightLocation } from '../config/truckData';
import { CUP, CUP_PRIZES, type SkillId, type Stars } from '../config/volleyballData';
import { weatherById } from '../config/weatherData';
import { state, type CaughtFish, type GameState } from '../state/GameState';
import { batchFor } from './BatchBake';
import { buyTreat, buyYarn, catTip, feedTreat, legendaryToday, luckyTier, moodPerks, morningGift, petCat, playedWithCat, takeGift } from './CatCare';
import { dayLength } from './DayClock';
import { medalFor } from './DerbyCast';
import { buryTargets } from './DetectorHunt';
import { festivalFishFor, festivalOn } from './Festivals';
import { FishStock } from './FishStock';
import { buySmoothieStation, buyTruck, FoodTruckNight, stockShrimp } from './FoodTruck';
import { todaysPaper, trendingPay, trendingTonight } from './Gazette';
import { buyGear, GEAR_KINDS, nextGear } from './HarborShop';
import { checkRivalMilestones, recordCatch, recordPlate } from './JournalSystem';
import { DERBY_EVERY } from '../config/derbyData';
import { ensureOrders, isUnlocked, matchCount, nextTrapCost, orderPay, unlockDay } from './PierActivities';
import { planTables, plateDish, seatTable, tableOrders, type TableGuest } from './Platters';
import { accuracy, platePay, scoreNight, type Order, type PlateFacts } from './RatingSystem';
import { ReefDive } from './ReefDive';
import { countPlate, nextRegular, seatRegular } from './Regulars';
import { catchValue, raceOnDay, settleRace } from './RivalBoat';
import { buyFullBar, buySushi, SushiNight, sushiNeeds } from './SushiCounter';
import { boxReady } from './TackleBox';
import { cleanBonus, lootValue, rollLoot } from './TrapHaul';
import { cashFor, teamForDay } from './Volleyball';
import { isCupDay, opponentsFor } from './VolleyballCup';
import { fogTip, seeded, weatherForDay, type Rng } from './Weather';

// ---------- what a run reports ----------

export interface SimOptions {
  /** False plays without caring for the cat. */
  catCare?: boolean;
  /** False ignores festival fish and finishes no platter. */
  festivals?: boolean;
  /** False never serves the regular. */
  regulars?: boolean;
  games?: readonly SideGame[];
  /** Hears about every plate as it's paid: the facts, and its pay before flat tips. */
  onPlate?(facts: PlateFacts, pay: number, at: NightLocation): void;
}
export interface Purchase { id: string; day: number; cost: number; }
export interface SimNight { day: number; at: NightLocation; earned: number; festivalFish: boolean; gear: Gear; }
export type Gear = Pick<GameState, 'boatLevel' | 'rodLevel' | 'grillLevel' | 'hasJuicer' | 'truckOwned' | 'hasSmoothieStation' | 'sushiOwned' | 'hasFullBar'>;
/** One day's money in, from the Harbor visit that opens it to the night that ends it. */
export interface DayIncome { total: number; side: number; drinks: number; }
export interface SimRun {
  /** Upgrades, locations and drink stations, in order. Crab pots cost money but don't count. */
  purchases: Purchase[];
  /** The Harbor visit that has everything for the ending, or Infinity. */
  endingDay: number;
  /** One entry a day, from Day 1. */
  income: DayIncome[];
  nights: SimNight[];
}

const buyDay = (r: SimRun, id: string): number => r.purchases.find((p) => p.id === id)?.day ?? Infinity;
export const milestones = {
  first: (r: SimRun): number => r.purchases[0]?.day ?? Infinity,
  truck: (r: SimRun): number => buyDay(r, 'truck'),
  sushi: (r: SimRun): number => buyDay(r, 'sushi'),
  ending: (r: SimRun): number => r.endingDay,
  /** Most days between one purchase and the next, counting from Day 1. */
  longestWait: (r: SimRun): number => Math.max(...r.purchases.map((p, i) => p.day - (r.purchases[i - 1]?.day ?? 1))),
};
export const median = (values: readonly number[]): number => {
  const v = [...values].sort((a, b) => a - b), mid = v.length >> 1;
  return v.length % 2 ? v[mid] : (v[mid - 1] + v[mid]) / 2;
};

// ---------- one run ----------

interface Run {
  readonly s: GameState;
  readonly p: SimPlayer;
  readonly rng: Rng;
  readonly opt: SimOptions;
  readonly out: SimRun;
  today: DayIncome;
  /** Which day of the side-game rhythm Day 0 falls on. */
  phase: number;
  spent: number;
  /** Special Orders are today's side game. */
  board: boolean;
}

export function simulate(player: PlayerId, seed: number, opt: SimOptions = {}): SimRun {
  const s = state, p = SIM_PLAYERS[player], rng = seeded(seed);
  s.newGame(rng);
  const out: SimRun = { purchases: [], endingDay: Infinity, income: [], nights: [] };
  const run: Run = { s, p, rng, opt, out, today: { total: 0, side: 0, drinks: 0 }, phase: Math.floor(rng() * p.sideGames.outOf), spent: 0, board: false };
  while (s.day <= SIM.maxDays) {
    const purse = s.money;
    run.today = { total: 0, side: 0, drinks: 0 };
    run.spent = 0;
    run.board = false;
    if (s.day > 1) {
      playSideGame(run);
      shop(run);
      if (boxReady(s)) out.endingDay = Math.min(out.endingDay, s.day);
      if (Number.isFinite(out.endingDay) && !forSale(run).length) break;
    }
    playDay(run);
    run.today.total = s.money - purse + run.spent;
    out.income.push(run.today);
  }
  return out;
}

/** Many runs of one player, each with its own seed. */
export const simulateMany = (player: PlayerId, runs: number, opt?: SimOptions): SimRun[] => Array.from({ length: runs }, (_, i) => simulate(player, i + 1, opt));

/** One day and night with this gear, on any day. For comparing nights without the climb between them. */
export function oneNight(player: PlayerId, seed: number, day: number, gear: Gear): SimNight {
  const s = state, p = SIM_PLAYERS[player], rng = seeded(seed);
  s.newGame(rng);
  Object.assign(s, gear, { day, tonightLocation: gear.sushiOwned ? 'sushi' : gear.truckOwned ? 'truck' : 'grill' });
  s.rollCravings(rng);
  const out: SimRun = { purchases: [], endingDay: Infinity, income: [], nights: [] };
  playDay({ s, p, rng, opt: {}, out, today: { total: 0, side: 0, drinks: 0 }, phase: 0, spent: 0, board: false });
  return out.nights[0];
}

function playDay(run: Run): void {
  const { s, rng } = run, day = s.day;
  careForCat(run);
  todaysPaper(s, rng);
  s.startDay();
  fish(run);
  if (run.board) handInOrders(run);
  pack(run);
  const at = s.nightScene === 'Sushi' ? 'sushi' : s.nightScene === 'FoodTruck' ? 'truck' : 'grill';
  const festivalFish = !!festivalOn(day) && s.cooler.some((f) => festivalFishFor(day).includes(f.species));
  SERVE[at](run);
  const res = scoreNight(s.served, s.rating);
  s.money += res.earnings;
  s.rating = res.newRating;
  checkRivalMilestones();
  const { boatLevel, rodLevel, grillLevel, hasJuicer, truckOwned, hasSmoothieStation, sushiOwned, hasFullBar } = s;
  run.out.nights.push({ day, at, earned: res.earnings, festivalFish, gear: { boatLevel, rodLevel, grillLevel, hasJuicer, truckOwned, hasSmoothieStation, sushiOwned, hasFullBar } });
  s.advanceDay(rng);
}

function careForCat({ s, p, opt }: Run): void {
  if (opt.catCare !== false && p.mood !== 'content') {
    petCat(s);
    if (p.mood === 'overjoyed') {
      if (!s.catCare.treats) buyTreat(s);
      if (!s.catCare.yarn) buyYarn(s);
      feedTreat(s);
      playedWithCat(s);
    }
  }
  morningGift(s);
  takeGift(s);
}

// ---------- at sea ----------

function fish({ s, p, rng, opt }: Run): void {
  const perks = moodPerks(s), comfort = luckyTier(s.rodLevel), seconds = dayLength(s.day);
  const can = (tier: FishTier) => s.rodLevel >= TIER_ACCESS[tier].rod;
  const stock = new FishStock(s.cravings, { tier: comfort, extra: perks.extraFish });
  for (const t of FISH_TIERS) for (let i = 0; i < (s.sea.extraFish[t] ?? 0); i++) stock.grow(t);
  const pull = FISH_TIERS.map((t) => (!can(t) ? 0 : (t > comfort ? SIM.aim.deeper : SIM.aim.shallower[comfort - t]) * (stock.size(t) / FISH[t].perBand)));
  const all = pull.reduce((a, b) => a + b, 0);
  const bite = (): string => {
    let r = rng() * all;
    return rollSpecies(FISH_TIERS.find((t) => (r -= pull[t - 1]) < 0) ?? comfort, perks.rareWeight, rng).id;
  };
  const land = (species: string, bonus?: 'fog') => { s.addCatch(species, bonus); recordCatch(species); };

  const regular = opt.regulars === false ? null : nextRegular(s, rng);
  const wanted = [trendingTonight(s), regular && regularById(regular).fish].filter((id): id is string => !!id && can(speciesById(id).tier));
  const hit = p.hits !== null && wanted.length > 0 && rng() < p.hits ? wanted[Math.floor(rng() * wanted.length)] : null;
  const event = weatherForDay(s.day), def = event && weatherById(event.id), fog = def?.fogCatch ? def.duration / seconds : 0;
  const rate = (p.fishPer90 * seconds) / 90 * (1 + (rng() * 2 - 1) * SIM.catchSwing);
  const count = Math.floor(rate) + (rng() < rate % 1 ? 1 : 0);
  for (let i = 0; i < count; i++) {
    let species = bite();
    // Someone who goes looking for those fish on some nights has none of them on the others.
    if (p.hits !== null) for (let k = 0; k < 8 && wanted.includes(species); k++) species = bite();
    land(i === 0 && hit ? hit : species, rng() < fog ? 'fog' : undefined);
  }
  if (can(5) && legendaryToday(s.day, perks.legendary, rng) && rng() < p.legendary) land(LEGENDARIES[Math.floor(rng() * LEGENDARIES.length)].id);
  if (opt.festivals !== false) for (const id of festivalFishFor(s.day)) if (can(speciesById(id).tier) && rng() < p.festivalFish) land(id);

  const race = raceOnDay(s.day);
  if (race !== null) {
    const { catchEvery, tiers: [lo, hi] } = RIVAL_BOATS[race];
    let theirs = 0;
    for (let i = Math.floor(seconds / catchEvery); i > 0; i--) theirs += rollSpecies((lo + Math.floor(rng() * (hi - lo + 1))) as FishTier, 1, rng).price;
    settleRace(s, race, catchValue(s.caught), theirs);
  }
}

/** What a fish is worth tonight, for choosing what to bring. */
function worth(s: GameState, f: CaughtFish): number {
  const at = s.nightScene, factor = at === 'FoodTruck' ? TRUCK.fishPriceFactor : at === 'Sushi' && f.tier >= SUSHI.minTier ? SUSHI.priceFactor : 1;
  return speciesById(f.species).price * factor * (s.craves(f) ? CRAVING_MULTIPLIER : 1);
}

/** The most valuable fish per ice tile first, until nothing else fits. What stays behind is let go. */
function pack({ s, p, rng }: Run): void {
  const hot = trendingTonight(s), regular = nextRegular(s, rng), favorite = regular && regularById(regular).fish;
  const wish = (f: CaughtFish) => (p.hits !== null && (f.species === hot || f.species === favorite) ? 1 : 0);
  const rank = s.caught.map((f) => ({ f, wish: wish(f), density: worth(s, f) / FISH[f.tier].slots }));
  rank.sort((a, b) => b.wish - a.wish || b.density - a.density);
  let free = s.capacity;
  s.cooler = [];
  for (const { f } of rank) if (FISH[f.tier].slots <= free) { s.cooler.push(f); free -= FISH[f.tier].slots; }
  s.tightPack = free === 0 && rng() < p.packs;
}

// ---------- at night ----------

/** Tonight's accuracy, inside what one plate can score. */
function tonightsAccuracy({ s, p, rng }: Run): number {
  const { from, to, byDay } = p.accuracy, k = byDay > 1 ? Math.min(1, (s.day - 1) / (byDay - 1)) : 1;
  return Math.min(1, from + (to - from) * k + (rng() * 2 - 1) * SIM.nightSwing);
}

/** How often each detail has to be right for plates to average `acc`, when getting every one wrong still scores `floor`. */
const detailChance = (acc: number, floor: number): number => Math.max(0, Math.min(1, (acc - floor) / (1 - floor)));
const other = <T>(items: readonly T[], not: T): T => (items[0] === not ? items[1] : items[0]);

const RIGHT: Order = { tier: 1, species: '', doneness: 'Medium', seasoning: 'Plain', topping: 'None' };
const WRONG: Order = { ...RIGHT, doneness: 'Light Sear', seasoning: 'Salt & Pepper', topping: 'Soy Sauce' };

/** True for a guest this player leaves waiting: the regular, or a regular's. */
const skipsGuest = (run: Run, g: { regular?: RegularId }): boolean => run.opt.regulars === false && !!g.regular;
const finishes = (run: Run): boolean => run.opt.festivals !== false;

interface GrillTable extends TableGuest<CaughtFish> { name: string; regular?: RegularId; }

function serveGrill(run: Run): void {
  const { s, p, rng, opt } = run, right = detailChance(tonightsAccuracy(run), accuracy(WRONG, RIGHT)), ok = () => rng() < right;
  const line = planTables(s.cooler, !!festivalOn(s.day), rng).map((fish): GrillTable => ({ name: '', ...seatTable(fish, (f) => f, () => null) }));
  seatRegular(s, line, (g) => tableOrders(g).map((f) => f.species), rng);
  let streak = 0;
  for (const g of line) {
    if (skipsGuest(run, g)) continue;
    const whole = !g.platter || finishes(run);
    for (let more = true; more && (whole || g.platter!.left > 1);) {
      const f = g.order, craving = s.craves(f), list = speciesById(f.species).price;
      const acc = accuracy({ ...RIGHT, doneness: ok() ? RIGHT.doneness : WRONG.doneness, seasoning: ok() ? RIGHT.seasoning : WRONG.seasoning, topping: ok() ? RIGHT.topping : WRONG.topping }, RIGHT);
      const perfect = acc >= PERFECT_ACCURACY;
      streak = perfect ? streak + 1 : 0;
      const facts: PlateFacts = { species: f.species, acc, craving, doneness: RIGHT.doneness, streak, tightPack: s.tightPack, crispy: rng() < p.crispy };
      const { pay } = platePay(facts);
      opt.onPlate?.(facts, pay, 'grill');
      const juice = s.hasJuicer ? JUICE_TIP.min + Math.floor(rng() * (JUICE_TIP.max - JUICE_TIP.min + 1)) : 0;
      const flat = juice + (f.bonus === 'fog' ? fogTip(list, pay) : 0) + catTip(s, pay, s.served.length) + trendingPay(s, pay, [{ species: f.species, list }], acc);
      const plate = plateDish(g, acc, 1);
      more = plate.more;
      const visit = countPlate(s, g, { species: [f.species], fruits: [], drink: null, perfect, burnt: false, pay }, more, rng);
      run.today.drinks += juice;
      s.served.push({ tier: f.tier, species: f.species, accuracy: acc, payout: pay + flat + plate.bonus + (visit?.tip ?? 0), craving, doneness: RIGHT.doneness, targetDoneness: RIGHT.doneness, streak });
      recordPlate(pay, perfect, f.species);
    }
  }
}

function serveTruck(run: Run): void {
  const { s, p, rng, opt } = run, night = new FoodTruckNight(s, rng), bread = batchFor(p.bake).tip;
  const right = detailChance(tonightsAccuracy(run), TRUCK_ACCURACY.roll), ok = () => rng() < right;
  for (let g = night.seatNext(0); g; g = night.seatNext(0)) {
    if (skipsGuest(run, g)) { night.seats[0] = null; continue; }
    const whole = !g.platter || finishes(run);
    while (night.seats[0] && (whole || g.platter!.left > 1)) {
      const { sauce, garnish } = g.order;
      night.fill(0);
      night.sauce(0, ok() ? sauce : other(SAUCES, sauce));
      night.garnish(0, ok() ? garnish : other(GARNISHES, garnish));
      const plate = night.serve(0, { tightPack: s.tightPack, smoothie: s.hasSmoothieStation, bread, rng });
      if (!plate) break;
      const { species, streak } = s.served[s.served.length - 1];
      opt.onPlate?.({ species, acc: plate.acc, craving: plate.craving, streak, tightPack: s.tightPack, crispy: false }, plate.pay, 'truck');
      run.today.drinks += plate.smoothie;
      recordPlate(plate.pay, plate.perfect, species);
    }
    night.seats[0] = null;
  }
}

function serveSushi(run: Run): void {
  const { s, p, rng, opt } = run, night = new SushiNight(s, rng);
  const right = detailChance(tonightsAccuracy(run), SUSHI_ACCURACY.slices * SIM.sloppyCut), ok = () => rng() < right;
  for (let g = night.seatNext(0); g; g = night.seatNext(0)) {
    if (skipsGuest(run, g)) { night.seats[0] = null; continue; }
    const whole = !g.platter || finishes(run), drink = night.drinks[0];
    if (drink) { drink.scores.push(...drink.parts.map(() => p.pour)); drink.mixed = 1; drink.garnished = true; }
    while (night.seats[0] && (whole || g.platter!.left > 1)) {
      const { order } = g, made = night.plates[0];
      if (order.kind === 'sushi') {
        const score = ok() ? 1 : SIM.sloppyCut;
        made.slices = made.slices.map(() => ({ at: 0, tilt: 0, score }));
        made.style = ok() ? order.style : other(STYLES, order.style);
        made.parts = STYLE_PARTS[made.style].length;
        made.finish = ok() ? order.finish : other(FINISHES, order.finish);
      }
      const plate = night.serve(0, { tightPack: s.tightPack });
      if (!plate) break;
      const { species, streak } = s.served[s.served.length - 1];
      opt.onPlate?.({ species, acc: plate.acc, craving: plate.craving, streak, tightPack: s.tightPack, crispy: false }, plate.pay, 'sushi');
      run.today.drinks += plate.drink;
      recordPlate(plate.pay, plate.perfect, order.kind === 'sushi' ? species : undefined);
    }
    night.seats[0] = null;
  }
}

const SERVE: Record<NightLocation, (run: Run) => void> = { grill: serveGrill, truck: serveTruck, sushi: serveSushi };

// ---------- side games ----------

/** A side game the player can spend the day's go on. */
export interface SideGame {
  id: string;
  /** Whether it can pay today. */
  open(s: GameState): boolean;
  /** Always picked over the others on days it's open. */
  event?: boolean;
  /** Plays it and returns the cash. */
  play(s: GameState, p: SimPlayer, rng: Rng): number;
}

/** A deck of games worked out once: what is buried or grows somewhere is the same roll for everyone, and slow to lay out. */
const DECK = 64;
const deck = <T>(roll: (rng: Rng) => T): ((rng: Rng) => T) => {
  let cards: T[] | null = null;
  return (rng) => (cards ??= Array.from({ length: DECK }, (_, i) => roll(seeded(i + 1))))[Math.floor(rng() * DECK)];
};
const beach = deck((rng) => buryTargets(rng).reduce((sum, t) => sum + t.cash, 0));
const reef = deck((rng) => new ReefDive(rng).items.reduce((sum, i) => sum + i.cash, 0));

/** One match: whether this player wins it, and its stars. Losing earns none. */
function volley(p: SimPlayer, skill: SkillId, rng: Rng): Stars {
  if (rng() >= p.volleyball.wins[skill]) return 0;
  return rng() >= p.volleyball.clear ? 1 : rng() >= p.volleyball.perfects ? 2 : 3;
}

/** One entry a game. */
export const SIDE_GAMES: readonly SideGame[] = [
  { id: 'detector', open: () => isUnlocked('detector'), play: (_, p, rng) => Math.round(beach(rng) * p.finds) },
  { id: 'reef', open: () => isUnlocked('reef'), play: (_, p, rng) => Math.round(reef(rng) * p.reef) },
  { id: 'surfboard', open: () => isUnlocked('surfboard'), play: (s, p) => {
    const wish = rollBoardWish(s.day);
    return sellBoard(wish, wish.shape, p.readsWish ? wish.fins : other(['single', 'twin'] as const, wish.fins), true).total;
  } },
  { id: 'derby', event: true, open: (s) => s.day >= unlockDay('derby') && s.day % DERBY_EVERY === 0, play: (_, p) => medalFor(p.derbyScore).cash },
  { id: 'volleyball', open: () => isUnlocked('volleyball'), play: (s, p, rng) => cashFor('paid', volley(p, teamForDay(s.day).skill, rng)) },
  { id: 'cup', event: true, open: (s) => isUnlocked('volleyball') && isCupDay(s.day), play: (s, p, rng) => {
    const lost = opponentsFor(s.day).findIndex((t) => volley(p, t.skill, rng) === 0);
    return CUP_PRIZES[lost < 0 ? CUP.rounds : lost];
  } },
  { id: 'traps', open: (s) => isUnlocked('traps') && s.crabTraps.owned > 0, play: (s, p, rng) => {
    let cash = 0;
    for (let i = 0; i < s.crabTraps.owned; i++) {
      const loot = rollLoot(p.potSpot, rng);
      cash += lootValue(loot) + cleanBonus(loot, p.potClean);
      stockShrimp(s, loot.shrimp);
    }
    return cash;
  } },
  // The board pays when the catch is in: see handInOrders().
  { id: 'orders', open: () => isUnlocked('orders'), play: () => 0 },
];

function playSideGame(run: Run): void {
  const { s, p, rng, opt } = run;
  if ((s.day + run.phase) % p.sideGames.outOf >= p.sideGames.days) return;
  const open = (opt.games ?? SIDE_GAMES).filter((g) => g.open(s)), events = open.filter((g) => g.event), pool = events.length ? events : open;
  if (!pool.length) return;
  const game = pool[Math.floor(rng() * pool.length)], cash = game.play(s, p, rng);
  run.board = game.id === 'orders';
  s.money += cash;
  run.today.side += cash;
}

/** Hand in whatever of today's catch the board asks for, when it pays more than the plate would. */
function handInOrders(run: Run): void {
  const { s, rng } = run;
  s.specialOrders = { day: 0, orders: [] };
  for (const o of ensureOrders(rng)) {
    const tonight = s.caught.find((f) => f.species === o.speciesId);
    if (!tonight || worth(s, tonight) > speciesById(o.speciesId).price * ORDER_PAY.max) continue;
    const count = matchCount(o, 'day'), cash = orderPay(o, count);
    for (let i = 0; i < count; i++) s.caught.splice(s.caught.findIndex((f) => f.species === o.speciesId), 1);
    o.delivered += count;
    s.money += cash;
    run.today.side += cash;
  }
}

// ---------- the Harbor ----------

interface Offer { id: string; cost: number; location?: boolean; /** Crab pots: bought like anything else, but not an upgrade. */ extra?: boolean; buy(): boolean; }

/** Everything the player could buy today if they had the money. */
function forSale({ s }: Run): Offer[] {
  const offers: Offer[] = [];
  for (const kind of GEAR_KINDS) {
    const next = nextGear(s, kind);
    if (next) offers.push({ id: kind, cost: next.cost, buy: () => buyGear(s, kind) });
  }
  if (!s.truckOwned) offers.push({ id: 'truck', cost: TRUCK.cost, location: true, buy: () => buyTruck(s) });
  else if (!s.hasSmoothieStation) offers.push({ id: 'smoothie', cost: SMOOTHIE_STATION.cost, buy: () => buySmoothieStation(s) });
  const need = sushiNeeds(s);
  if (!s.sushiOwned && (!need || need === 'money')) offers.push({ id: 'sushi', cost: SUSHI.cost, location: true, buy: () => buySushi(s) });
  if (s.sushiOwned && !s.hasFullBar) offers.push({ id: 'bar', cost: FULL_BAR.cost, buy: () => buyFullBar(s) });
  const pot = nextTrapCost();
  if (pot !== null && isUnlocked('traps')) offers.push({ id: 'pot', cost: pot, extra: true, buy: () => { s.money -= pot; s.crabTraps.owned += 1; return true; } });
  return offers;
}

/** Whatever is cheapest, over and over, until it's too much for today. A location within reach comes first. */
function shop(run: Run): void {
  const { s, out } = run, last = out.income.slice(-SIM.saveNights);
  const nightly = last.reduce((sum, d) => sum + d.total, 0) / last.length;
  for (;;) {
    const offers = forSale(run).sort((a, b) => a.cost - b.cost);
    const pick = offers.find((o) => o.location && o.cost < SIM.saveNights * nightly) ?? offers[0];
    if (!pick || s.money < pick.cost || !pick.buy()) return;
    run.spent += pick.cost;
    if (!pick.extra) out.purchases.push({ id: pick.id, day: s.day, cost: pick.cost });
  }
}
