// Caring for the dock cat: feeding, play and petting, the bond that only ever grows, today's mood, and what a happy cat
// brings (lucky fish, admirers' tips, morning gifts). He is never worse than Content, and a Content cat changes nothing.
import { BOND_RANKS, CARE_POINTS, CAT_TIP, GIFT, LUCKY_TIER, MEAL, MEAL_TIER, MOODS, RANK, SHELLS, TREAT, YARN, type BondRank, type CatMood, type GiftKind, type MoodPerks } from '../config/catCareData';
import { EXPRESSIONS, type CatCosmetics, type ExpressionId } from '../config/catCosmeticsData';
import { LEGENDARY, type FishTier } from '../config/fishData';
import type { CaughtFish, GameState } from '../state/GameState';
import { daySeed, seeded, type Rng } from './Weather';

/** What he has had on `day`. Another day's care counts for nothing. */
export interface CareToday { day: number; food: boolean; play: boolean; pet: boolean; }
export interface CatGift {
  day: number;
  kind: GiftKind;
  /** SHELLS index, on a shell. */
  shell?: number;
  /** Money it pays: a cash gift, a repeat shell, or a treat the full jar had no room for. */
  cash: number;
  given: boolean;
}
export interface CatCareState {
  bond: number;
  treats: number;
  yarn: boolean;
  /** Wear the collar, once he's Family. */
  collar: boolean;
  today: CareToday;
  /** Overjoyed mornings in a row without a gift. */
  dry: number;
  /** The last morning a gift was rolled for. */
  rolledDay: number;
  /** SHELLS indices found, in the order they came. */
  shells: number[];
  gift: CatGift | null;
}
export const newCatCare = (): CatCareState => ({
  bond: 0, treats: TREAT.start, yarn: false, collar: true, today: { day: 0, food: false, play: false, pet: false }, dry: 0, rolledDay: 0, shells: [], gift: null,
});

type Carer = Pick<GameState, 'catCare' | 'day'>;
const SALT = { admirer: 41, gift: 42 };

// ---------- today ----------

export function careToday(s: Carer): CareToday {
  const { today } = s.catCare;
  return today.day === s.day ? today : { day: s.day, food: false, play: false, pet: false };
}

/** Count one kind of care, once a day. */
function care(s: Carer, kind: 'food' | 'play' | 'pet', points: number): number {
  const today = careToday(s);
  if (today[kind]) return 0;
  s.catCare.today = { ...today, [kind]: true };
  s.catCare.bond += points;
  return points;
}

export function mood(s: Carer): CatMood {
  const { food, play, pet } = careToday(s);
  return food && play ? 'overjoyed' : food || play || pet ? 'happy' : 'content';
}
export const moodPerks = (s: Carer): MoodPerks => MOODS[mood(s)];

// ---------- food ----------

/** What a meal sets off, wherever it was served. */
export interface Meal { points: number; hearts: true; purrs: 1; }
const served = (points: number): Meal => ({ points, hearts: true, purrs: 1 });
export const isFull = (s: Carer): boolean => careToday(s).food;

export function buyTreat(s: GameState): boolean {
  if (s.catCare.treats >= TREAT.max || s.money < TREAT.cost) return false;
  s.money -= TREAT.cost;
  s.catCare.treats += 1;
  return true;
}

/** Give him a treat from the jar. Null, with nothing used, when he's full or the jar is empty. */
export function feedTreat(s: Carer): Meal | null {
  if (isFull(s) || s.catCare.treats < 1) return null;
  s.catCare.treats -= 1;
  return served(care(s, 'food', CARE_POINTS.treat));
}

/**
 * Fish he may have: today's small catch until the cooler is packed, then what's left in it after closing. In between,
 * every fish in the cooler belongs to one of tonight's guests.
 */
export function snackFish(s: GameState): CaughtFish[] {
  const from = s.caught.length ? (s.cooler.length ? [] : s.caught) : s.cooler;
  return from.filter((f) => f.tier <= MEAL_TIER);
}

/** Give him one fish. Null, with nothing changed, when he's full or it isn't his to have. */
export function feedFish(s: GameState, id: number): Meal | null {
  if (isFull(s) || !snackFish(s).some((f) => f.id === id)) return null;
  s.caught = s.caught.filter((f) => f.id !== id);
  s.cooler = s.cooler.filter((f) => f.id !== id);
  return served(care(s, 'food', CARE_POINTS.fish));
}

/** The same cat with another face on. */
export const withFace = (look: CatCosmetics, id: ExpressionId): CatCosmetics => ({ ...look, expression: EXPRESSIONS.findIndex((e) => e.id === id) });
/** His look `t` seconds into a meal: Big Eyes, then Happy, then the face the player picked. */
export function mealFor(look: CatCosmetics, t: number): CatCosmetics {
  const eating = MEAL.eyesSec + MEAL.crunchSec;
  if (t < eating) return withFace(look, 'big-eyes');
  return t < eating + MEAL.happySec ? withFace(look, 'happy') : look;
}

// ---------- play, petting and the yarn ball ----------

export const playedWithCat = (s: Carer): number => care(s, 'play', CARE_POINTS.play);
export const petCat = (s: Carer): number => care(s, 'pet', CARE_POINTS.pet);

export function buyYarn(s: GameState): boolean {
  if (s.catCare.yarn || s.money < YARN.cost) return false;
  s.money -= YARN.cost;
  s.catCare.yarn = true;
  return true;
}

// ---------- bond ----------

/** 1 (Curious) to 5 (Family). */
export const rank = (s: Carer): number => BOND_RANKS.filter((r) => s.catCare.bond >= r.at).length;
export const rankInfo = (s: Carer): BondRank => BOND_RANKS[rank(s) - 1];
export const nextRank = (s: Carer): BondRank | null => BOND_RANKS[rank(s)] ?? null;
export const trotsOver = (s: Carer): boolean => rank(s) >= RANK.trots;
export const leansOnYou = (s: Carer): boolean => rank(s) >= RANK.leans;
export const collarEarned = (s: Carer): boolean => rank(s) >= RANK.collar;
export const collarOn = (s: Carer): boolean => collarEarned(s) && s.catCare.collar;
export function setCollar(s: Carer, on: boolean): void { if (collarEarned(s)) s.catCare.collar = on; }

// ---------- lucky charm ----------

export const luckyTier = (rodLevel: number): FishTier => LUCKY_TIER[Math.max(0, Math.min(LUCKY_TIER.length, rodLevel) - 1)];

/** The cat as every screen shows him: his own looks, and the hat if he has one. */
export const catLookOf = (s: Pick<GameState, 'catCosmetics' | 'keepsakes'>): CatCosmetics & { hat?: boolean } => (s.keepsakes.hat ? { ...s.catCosmetics, hat: true } : s.catCosmetics);

/** Whether a Legendary swims today. `charm` is added to the day's own chance. */
export function legendaryToday(day: number, charm: number, rng: Rng = Math.random, chance: number = LEGENDARY.chance): boolean {
  return day >= LEGENDARY.minDay && rng() < chance + charm;
}

// ---------- Cat Charm ----------

/** Whether tonight's `n`th guest stops to admire him. The day seeds it, so a reload changes nobody. */
export function admired(s: Carer, n: number): boolean {
  const { admirers } = moodPerks(s);
  return admirers > 0 && seeded(daySeed(s.day * 64 + n, SALT.admirer))() < admirers;
}

/** An admirer's flat tip, on top of a paid plate and never multiplied. */
export function catTip(s: Carer, pay: number, n: number): number {
  return pay > 0 && admired(s, n) ? CAT_TIP.base + CAT_TIP.perRank * (rank(s) - 1) : 0;
}

// ---------- morning gifts ----------

/** This morning's gift, rolled the first time it's asked for. Null on most mornings. */
export function morningGift(s: Carer): CatGift | null {
  const c = s.catCare;
  if (c.rolledDay === s.day) return c.gift?.day === s.day ? c.gift : null;
  c.rolledDay = s.day;
  const m = mood(s), rng = seeded(daySeed(s.day, SALT.gift)), lucky = rng() < MOODS[m].gift;
  const owed = m === 'overjoyed' && c.dry >= GIFT.owedAfter;
  if (!lucky && !owed) {
    c.dry = m === 'overjoyed' ? c.dry + 1 : 0;
    c.gift = null;
    return null;
  }
  c.dry = 0;
  return c.gift = wrap(s, rng);
}

function wrap(s: Carer, rng: Rng): CatGift {
  const c = s.catCare, r = rng(), roll = rng(), gift = { day: s.day, given: false };
  if (r < GIFT.odds.shell) {
    const shell = Math.floor(roll * SHELLS.length);
    return { ...gift, kind: 'shell', shell, cash: c.shells.includes(shell) ? GIFT.repeatShell : 0 };
  }
  if (r < GIFT.odds.shell + GIFT.odds.treat) return { ...gift, kind: 'treat', cash: c.treats >= TREAT.max ? GIFT.fullJar : 0 };
  const [lo, hi] = GIFT.cash;
  return { ...gift, kind: 'cash', cash: (lo + Math.floor(roll * (hi - lo + 1))) * (rank(s) >= RANK.richGifts ? 2 : 1) };
}

/** Open this morning's gift. Null when there is none or it has been opened. */
export function takeGift(s: GameState): CatGift | null {
  const c = s.catCare, g = c.gift;
  if (!g || g.day !== s.day || g.given) return null;
  g.given = true;
  s.money += g.cash;
  if (g.kind === 'shell' && !c.shells.includes(g.shell!)) c.shells.push(g.shell!);
  if (g.kind === 'treat' && !g.cash) c.treats = Math.min(TREAT.max, c.treats + 1);
  return g;
}

// ---------- saves ----------

const whole = (v: unknown, max = Number.MAX_SAFE_INTEGER) => { const n = Math.floor(Number(v)); return n > 0 ? Math.min(max, n) : 0; };

export function sanitizeCatCare(raw: unknown): CatCareState {
  const fresh = newCatCare();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return fresh;
  const c = raw as Partial<Record<keyof CatCareState, unknown>>, today = (c.today ?? {}) as Partial<CareToday>, g = c.gift as Partial<CatGift> | null | undefined;
  const isShell = (i: unknown): i is number => Number.isInteger(i) && (i as number) >= 0 && (i as number) < SHELLS.length;
  const shells = Array.isArray(c.shells) ? [...new Set(c.shells.filter(isShell))] : [];
  const kind = g && typeof g === 'object' && (g.kind === 'treat' || g.kind === 'cash' || (g.kind === 'shell' && isShell(g.shell))) ? g.kind : null;
  return {
    bond: whole(c.bond),
    treats: c.treats === undefined ? fresh.treats : whole(c.treats, TREAT.max),
    yarn: c.yarn === true,
    collar: c.collar !== false,
    today: { day: whole(today.day), food: today.food === true, play: today.play === true, pet: today.pet === true },
    dry: whole(c.dry, GIFT.owedAfter),
    rolledDay: whole(c.rolledDay),
    shells,
    gift: kind ? { day: whole(g!.day), kind, ...(kind === 'shell' ? { shell: g!.shell } : {}), cash: whole(g!.cash, GIFT.cash[1] * 2), given: g!.given === true } : null,
  };
}
