// The Fish Journal's trophy shelf: what has been counted toward it, what has been won, and the notes still to show.
// checkTrophies() is the one way a trophy is won. Trophies pay nothing, and every note waits for the Night Summary.
import { PERFECT_ACCURACY } from '../config/cookingData';
import { LEGENDARIES, SPECIES } from '../config/fishData';
import { SPECIES_THRESHOLDS } from '../config/journalData';
import { RANKS, REGULARS } from '../config/regularsData';
import { CLEAN_PLATES, DERBY_GOLD, FIVE_STAR, TROPHIES, type TrophyDef, type TrophyId } from '../config/trophyData';
import type { NightLocation } from '../config/truckData';
import { BOATS, GRILL_UPGRADES, RODS } from '../config/upgradeData';
import { WEATHER_EVENTS } from '../config/weatherData';
import type { GameState } from '../state/GameState';
import { festivalOn } from './Festivals';

/** Lifetime tallies the rest of the save doesn't already keep. */
export interface TrophyCounts {
  flips: number;
  packedNights: number;
  goldenBatches: number;
  /** Nights of CLEAN_PLATES or more, all perfect. */
  cleanNights: number;
  pours: number;
  petDays: number;
  /** The last day counted in `petDays`. */
  lastPetDay: number;
  /** Weather events with a catch in them. */
  weather: string[];
  /** Locations with a five-star night. */
  starred: NightLocation[];
  trending: number;
  platters: { market: number; surf: number };
  photos: number;
  /** Trophies won whose note hasn't been shown yet, oldest first. */
  waiting: string[];
}
export const emptyTrophyCounts = (): TrophyCounts => ({
  flips: 0, packedNights: 0, goldenBatches: 0, cleanNights: 0, pours: 0, petDays: 0, lastPetDay: 0, weather: [], starred: [], trending: 0,
  platters: { market: 0, surf: 0 }, photos: 0, waiting: [],
});

const LOCATIONS: NightLocation[] = ['grill', 'truck', 'sushi'];
/** The day of a trophy an older save had already earned. */
const NO_DAY = 0;
export const BEFORE_SHELF = 'Before the shelf';

// ---------- counting ----------

export function countToward(s: GameState, what: 'flips' | 'pours' | 'photos'): void { s.trophyCounts[what] += 1; }

export function countPet(s: GameState): void {
  const c = s.trophyCounts;
  if (c.lastPetDay === s.day) return;
  c.lastPetDay = s.day;
  c.petDays += 1;
}

export function countWeather(s: GameState, id: string): void {
  if (!s.trophyCounts.weather.includes(id)) s.trophyCounts.weather.push(id);
}

/** Count tonight, before the day moves on. `stars` is the night's own rating, and it counts as the screen shows it, to one decimal. */
export function settleTrophyNight(s: GameState, stars: number): void {
  const c = s.trophyCounts, plates = s.served.length, festival = festivalOn(s.day);
  if (s.tightPack && plates) c.packedNights += 1;
  if (s.batchTonight === 'golden') c.goldenBatches += 1;
  if (plates >= CLEAN_PLATES && s.served.every((p) => p.accuracy >= PERFECT_ACCURACY)) c.cleanNights += 1;
  c.trending += s.ledger.trendingTips.count;
  if (festival) c.platters[festival.def.id] += s.ledger.platters.count;
  if (plates >= FIVE_STAR.plates) {
    const starred = Number(stars.toFixed(1)) >= FIVE_STAR.stars;
    s.starStreak = starred ? s.starStreak + 1 : 0;
    s.bestStarStreak = Math.max(s.bestStarStreak, s.starStreak);
    if (starred && !c.starred.includes(s.tonightLocation)) c.starred.push(s.tonightLocation);
  }
  checkTrophies(s);
}

// ---------- winning ----------

const count = (all: unknown[]): number => all.filter(Boolean).length;
const landed = (s: GameState, id: string): number => s.journal.species[id] ?? 0;

/** How far along each one is. */
const HAVE: Record<TrophyId, (s: GameState) => number> = {
  // A save from before the shelf kept no plate count, but any paid plate left a mark in the journal.
  'opening-night': (s) => s.served.length + s.journal.perfectPlates + s.journal.bestPlate,
  'clean-plates': (s) => s.trophyCounts.cleanNights,
  'five-star': (s) => s.bestStarStreak,
  'hat-trick': (s) => s.starStreak,
  'seven-straight': (s) => s.starStreak,
  'crispy-business': (s) => s.trophyCounts.flips,
  'packed-tight': (s) => s.trophyCounts.packedNights,
  'first-keeper': (s) => count(Object.values(s.journal.species)),
  'deep-end': (s) => s.journal.caught[5],
  'a-legend': (s) => count(LEGENDARIES.map((l) => landed(s, l.id))),
  'four-legends': (s) => count(LEGENDARIES.map((l) => landed(s, l.id))),
  'golden-tide': (s) => count(SPECIES.map((f) => landed(s, f.id) >= SPECIES_THRESHOLDS[2])),
  'rain-or-shine': (s) => s.trophyCounts.weather.length,
  'fair-race': (s) => count(s.rivalRaces.wins),
  'on-the-road': (s) => Number(s.truckOwned),
  'golden-hour': (s) => Number(s.sushiOwned),
  'three-kitchens': (s) => s.trophyCounts.starred.length,
  baker: (s) => s.trophyCounts.goldenBatches,
  bartender: (s) => s.trophyCounts.pours,
  'top-of-the-island': (s) => s.rivalsPassed.length,
  'full-set': (s) => count([s.boatLevel >= BOATS.length, s.rodLevel >= RODS.length, s.grillLevel >= GRILL_UPGRADES.length]),
  'odd-jobs': (s) => count(Object.values(s.sideActivityDays)),
  'derby-gold': (s) => Number(s.derbyBestScore >= DERBY_GOLD),
  'old-friend': (s) => s.trophyCounts.petDays,
  'family-table': (s) => count(REGULARS.map((r) => (s.regulars[r.id]?.points ?? 0) >= RANKS[RANKS.length - 1].points)),
  'front-page': (s) => s.trophyCounts.trending,
  'festival-season': (s) => count(Object.values(s.trophyCounts.platters)),
  'say-cheese': (s) => s.trophyCounts.photos,
};

type Trophy = TrophyDef<TrophyId>;
const goalOf = (s: GameState, t: Trophy): number => t.goal ?? Object.keys(s.sideActivityDays).length;
export const isWon = (s: GameState, id: string): boolean => Object.hasOwn(s.trophies, id);

function give(s: GameState, day: number): Trophy[] {
  const won = TROPHIES.filter((t) => !isWon(s, t.id) && HAVE[t.id](s) >= goalOf(s, t));
  for (const t of won) s.trophies[t.id] = day;
  return won;
}

/** Give every trophy the run has now earned, once, dated today. Its note waits for the Night Summary. Safe to call at any time. */
export function checkTrophies(s: GameState): Trophy[] {
  const won = give(s, s.day);
  s.trophyCounts.waiting.push(...won.map((t) => t.id));
  return won;
}

/** Give a save from before the shelf everything it proves, with no day and no notes of their own. Returns how many. */
export const creditOldSave = (s: GameState): number => give(s, NO_DAY).length;

/** The next trophy to show, taken off the waiting list. */
export function nextTrophy(s: GameState): Trophy | null {
  const id = s.trophyCounts.waiting.shift();
  return TROPHIES.find((t) => t.id === id) ?? null;
}

/** The second line of a plaque: its day once won, else how far along it is. */
export function trophyLine(s: GameState, t: Trophy): string {
  if (isWon(s, t.id)) return s.trophies[t.id] === NO_DAY ? BEFORE_SHELF : `Day ${s.trophies[t.id]}`;
  const goal = goalOf(s, t);
  return goal > 1 ? `${Math.min(goal, HAVE[t.id](s))} of ${goal}` : 'Not yet';
}

// ---------- saves ----------

const whole = (v: unknown, max = Number.MAX_SAFE_INTEGER) => { const n = Math.floor(Number(v)); return n > 0 ? Math.min(max, n) : 0; };
const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** The trophies won, or null for a save that has no shelf yet. A day that can't be read counts as none. */
export function sanitizeTrophies(raw: unknown, today: number): Record<string, number> | null {
  if (!isRecord(raw)) return null;
  return Object.fromEntries(TROPHIES.filter((t) => Object.hasOwn(raw, t.id)).map((t) => [t.id, whole(raw[t.id], today)]));
}

export function sanitizeTrophyCounts(raw: unknown, today: number, trophies: Record<string, number>): TrophyCounts {
  const c = isRecord(raw) ? raw : {}, platters = isRecord(c.platters) ? c.platters : {};
  const known = (v: unknown, ids: string[]) => (Array.isArray(v) ? [...new Set(v.filter((id): id is string => ids.includes(id)))] : []);
  return {
    flips: whole(c.flips), packedNights: whole(c.packedNights, today), goldenBatches: whole(c.goldenBatches, today), cleanNights: whole(c.cleanNights, today),
    pours: whole(c.pours), petDays: whole(c.petDays, today), lastPetDay: whole(c.lastPetDay, today),
    weather: known(c.weather, WEATHER_EVENTS.map((w) => w.id)), starred: known(c.starred, LOCATIONS) as NightLocation[],
    trending: whole(c.trending), platters: { market: whole(platters.market), surf: whole(platters.surf) }, photos: whole(c.photos),
    waiting: known(c.waiting, Object.keys(trophies)),
  };
}

/** The star streak, now and at best. */
export function sanitizeStreak(now: unknown, best: unknown, today: number): [now: number, best: number] {
  const streak = whole(now, today);
  return [streak, Math.max(streak, whole(best, today))];
}
