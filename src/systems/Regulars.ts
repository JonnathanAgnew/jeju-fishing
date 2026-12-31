// The six VIP regulars: whose turn it is, where they sit in line, friendship, and which line they say. Nothing here
// draws and nothing here ever takes friendship away. Who they are is in config/regularsData.ts, their words in regularsText.ts.
import type { DrinkId } from '../config/barData';
import { PAINTS } from '../config/boatCosmeticsData';
import { BREEDS } from '../config/catCosmeticsData';
import type { FruitId } from '../config/fruitStandData';
import {
  FAVORITE_KINDS, HINT_CHANCE, PAINT_FAMILIES, RANKS, REGULARS, REGULAR_VISITS, regularById, RUSTY_SHARE, VISIT_POINTS, WALL_ITEMS,
  type FavoriteKind, type PaintFamily, type RegularId, type WallItem,
} from '../config/regularsData';
import { REGULAR_WORDS } from '../config/regularsText';
import type { GameState } from '../state/GameState';
import type { Award } from './JournalSystem';
import { noteNews } from './News';
import { PAINTABLE, unpackLook, type TruckLook } from './TruckLook';

type Rng = () => number;
const pick = <T,>(items: readonly T[], rng: Rng): T => items[Math.min(items.length - 1, Math.floor(rng() * items.length))];

// ---------- whose night it is ----------

/** A new round of all six. Whoever came last doesn't open it. */
function newRound(rng: Rng, last: RegularId | null): RegularId[] {
  const round = REGULARS.map((r) => r.id);
  for (let i = round.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [round[i], round[j]] = [round[j], round[i]]; }
  if (round[0] === last) round.push(round.shift()!);
  return round;
}

/** Tonight's regular, or null before they start coming. The same one until they have visited. */
export function nextRegular(s: GameState, rng: Rng = Math.random): RegularId | null {
  if (s.day < REGULAR_VISITS.firstDay) return null;
  if (!s.regularRound.length) s.regularRound = newRound(rng, null);
  return s.regularRound[0];
}

/**
 * Give one of tonight's guests to the regular whose turn it is: the one whose dish has their favorite fish if there is
 * one, else anyone. Uses up their turn. `line` keeps its length and its orders. Null when nobody visits.
 */
export function seatRegular<T extends { name: string; regular?: RegularId }>(s: GameState, line: T[], speciesOf: (guest: T) => string[], rng: Rng = Math.random): RegularId | null {
  const id = line.length ? nextRegular(s, rng) : null;
  if (!id) return null;
  const { fish, name } = regularById(id);
  const guest = line.find((g) => speciesOf(g).includes(fish)) ?? pick(line, rng);
  guest.name = name;
  guest.regular = id;
  if (id === REGULAR_VISITS.lastGuest) line.push(...line.splice(line.indexOf(guest), 1));
  s.regularTonight = { id, served: false };
  s.regularRound = s.regularRound.slice(1);
  if (!s.regularRound.length) s.regularRound = newRound(rng, id);
  return id;
}

// ---------- friendship ----------

/** 0 before the first rank, then 1 to 5. */
export const rankOf = (points: number): number => RANKS.filter((r) => points >= r.points).length;
export const rankName = (rank: number): string | null => RANKS[rank - 1]?.name ?? null;

/** What a regular was served. */
export interface VisitFacts {
  species: string[];
  /** Fruit in the juice or smoothie that went out with the plate. */
  fruits: FruitId[];
  drink: { id: DrinkId; zeroProof: boolean } | null;
  /** Never true for a small plate, which takes no skill. */
  perfect: boolean;
  burnt: boolean;
  /** What the plate paid before flat tips. */
  pay: number;
}
export interface Visit {
  id: RegularId;
  /** Friendship earned tonight. */
  points: number;
  /** Rank after this visit. */
  rank: number;
  /** The rank this visit reached, or null. */
  rankUp: number | null;
  /** Flat tip, after every multiplier. */
  tip: number;
  /** Favorites found out tonight. */
  found: FavoriteKind[];
  /** What this visit adds to the wall. */
  hung: WallItem[];
}

/** The favorites on this plate, in the order the Fish Journal lists them. */
function favoritesOn(id: RegularId, v: VisitFacts): FavoriteKind[] {
  const r = regularById(id);
  const has: Record<FavoriteKind, boolean> = {
    fish: v.species.includes(r.fish), fruit: v.fruits.includes(r.fruit), drink: v.drink?.id === r.drink.id && v.drink.zeroProof === r.drink.zeroProof,
  };
  return v.burnt ? [] : FAVORITE_KINDS.filter((k) => has[k]);
}

/** A regular has been served. Friendship only goes up. */
export function recordVisit(s: GameState, id: RegularId, v: VisitFacts): Visit {
  const wall = giftsOf(s, id).length;
  const before = s.regulars[id] ?? { points: 0, found: [] }, had = favoritesOn(id, v);
  const points = VISIT_POINTS.served + (had.includes('fish') ? VISIT_POINTS.fish : 0)
    + (had.includes('fruit') || had.includes('drink') ? VISIT_POINTS.drink : 0) + (v.perfect && !v.burnt ? VISIT_POINTS.perfect : 0);
  const found = had.filter((k) => !before.found.includes(k));
  const total = before.points + points, rank = rankOf(total), rankUp = rank > rankOf(before.points) ? rank : null;
  if (s.regularTonight?.id === id) s.regularTonight.served = true;
  s.regulars[id] = { points: total, found: [...before.found, ...found] };
  if (rankUp === RANKS.length) noteNews(s, { kind: 'family', name: regularById(id).name });
  return { id, points, rank, rankUp, tip: v.pay > 0 ? RANKS[rank - 1]?.tip ?? 0 : 0, found, hung: giftsOf(s, id).slice(wall) };
}

/** A visit, with what they say about it. */
export type SpokenVisit = Visit & { says: string };

/**
 * A plate has gone out to `guest`. A regular's visit counts once, with their last plate (`more` is false): a platter's dishes
 * are taken together, and it is perfect only when every one of them is. Null for everyone else, and until then.
 */
export function countPlate(s: GameState, guest: { regular?: RegularId; plates?: VisitFacts[] }, facts: VisitFacts, more: boolean, rng: Rng = Math.random): SpokenVisit | null {
  if (!guest.regular) return null;
  const plates = (guest.plates ??= []);
  plates.push(facts);
  if (more) return null;
  const eaten = plates.filter((p) => !p.burnt);
  const visit: VisitFacts = {
    species: eaten.flatMap((p) => p.species), fruits: eaten.flatMap((p) => p.fruits), drink: facts.drink,
    perfect: plates.every((p) => p.perfect), burnt: !eaten.length, pay: plates.reduce((sum, p) => sum + p.pay, 0),
  };
  return { ...recordVisit(s, guest.regular, visit), says: servedLine(guest.regular, visit, rng) };
}

/** The toast for a new rank. */
export function rankAward(v: Visit): Award[] {
  if (!v.rankUp) return [];
  const { name, brings } = RANKS[v.rankUp - 1];
  return [{ id: `regular-${v.id}-${v.rankUp}`, title: `${regularById(v.id).name}: ${name}`, detail: brings, cash: 0, regular: v.id }];
}

/** What one regular has given you, oldest first. */
const giftsOf = (s: GameState, id: RegularId): WallItem[] => WALL_ITEMS.filter((w) => rankOf(s.regulars[id]?.points ?? 0) >= w.rank).map(({ kind }) => ({ id, kind }));

/** Everything the regulars have given you. All three locations hang the same. */
export const wallOf = (s: GameState): WallItem[] => REGULARS.flatMap(({ id }) => giftsOf(s, id));

// ---------- what they say ----------

const channels = (c: number) => [(c >> 16) & 255, (c >> 8) & 255, c & 255];
const nearestPaint = (color: number) => {
  const [r, g, b] = channels(color);
  const off = (hull: number) => { const [x, y, z] = channels(hull); return (x - r) ** 2 + (y - g) ** 2 + (z - b) ** 2; };
  return PAINTS.reduce((best, p) => (off(p.hull) < off(best.hull) ? p : best));
};
export const paintFamily = (color: number): PaintFamily => PAINT_FAMILIES[nearestPaint(color).name];

/** The color most of the truck wears, or null while it is still rusty. */
function mainPaint(look: TruckLook | null): number | null {
  const pic = look && unpackLook(look);
  if (!pic) return null;
  const tally = new Map<number, number>();
  let area = 0, worn = 0;
  for (let i = 0; i < PAINTABLE.length; i++) {
    if (!PAINTABLE[i]) continue;
    area += 1;
    worn += pic.wear[i];
    tally.set(pic.colors[i], (tally.get(pic.colors[i]) ?? 0) + 1);
  }
  if (worn > area * RUSTY_SHARE) return null;
  return [...tally].reduce((a, b) => (b[1] > a[1] ? b : a))[0];
}

export function truckLine(id: RegularId, owned: boolean, look: TruckLook | null): string {
  const { truck } = REGULAR_WORDS[id];
  if (!owned) return truck.none;
  const color = mainPaint(look);
  return color === null ? truck.rust : truck.paint[paintFamily(color)].replace('{paint}', nearestPaint(color).name.toLowerCase());
}

export const catLine = (id: RegularId, breed: string): string => REGULAR_WORDS[id].cat[breed];

/** Sora looks at your surfboards and Captain Moon at your boat. */
function specialLine(s: GameState, id: RegularId, rng: Rng): string | null {
  const { special } = REGULAR_WORDS[id];
  if (!special.length || (id === 'sora' && !s.lastSurfboard && !s.savedSurfboards.some(Boolean))) return null;
  return pick(special, rng).replace('{boat}', s.boat.name);
}

/** What a regular says as they sit down. From the first rank they hint at what you haven't found out yet. */
export function arrivalLine(s: GameState, id: RegularId, rng: Rng = Math.random): string {
  const { points, found } = s.regulars[id] ?? { points: 0, found: [] };
  const left = FAVORITE_KINDS.filter((k) => !found.includes(k));
  if (rankOf(points) >= 1 && left.length && rng() < HINT_CHANCE) return REGULAR_WORDS[id].hints[pick(left, rng)];
  const special = specialLine(s, id, rng);
  return pick([
    pick(REGULAR_WORDS[id].hello, rng), truckLine(id, s.truckOwned, s.truckLook), catLine(id, BREEDS[s.catCosmetics.breed].id), ...(special ? [special] : []),
  ], rng);
}

/** What a regular says about the plate they just got. */
export function servedLine(id: RegularId, v: VisitFacts, rng: Rng = Math.random): string {
  const w = REGULAR_WORDS[id];
  if (v.burnt) return w.burnt;
  return pick(favoritesOn(id, v).includes('fish') ? w.favorite : v.perfect ? w.perfect : w.thanks, rng);
}
