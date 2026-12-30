// The Jeju Harbor Gazette: one paper a day, printed once and saved, so a reloaded morning reads the same. Also what a
// Trending Fish adds to a plate. Numbers are in config/gazetteData.ts, words in gazetteText.ts, and News.ts collects the news.
import { FISH_TIERS, speciesOfTier } from '../config/fishData';
import { GAZETTE, NEWS_KINDS, TRENDING_WEIGHTS, type GazetteState, type News } from '../config/gazetteData';
import { FORECAST, HEADLINES, RUMORS, TRENDING_LINES } from '../config/gazetteText';
import type { RegularId } from '../config/regularsData';
import { RIVALS } from '../config/rivalData';
import type { SeaCondition } from '../config/seaData';
import type { GameState } from '../state/GameState';
import { nextRegular } from './Regulars';
import { daySeed, seeded, weatherForDay } from './Weather';

type Rng = () => number;
const pick = <T,>(items: readonly T[], rng: Rng): T => items[Math.min(items.length - 1, Math.floor(rng() * items.length))];
/** The same pick all day. */
const pickToday = <T,>(items: readonly T[], day: number, salt: number): T => pick(items, seeded(daySeed(day, salt)));

/** Today's species: never a Legendary, never in a tier Taste of the Day already doubles, never yesterday's. */
function pickTrending(s: GameState, yesterday: string | null, rng: Rng): string | null {
  if (s.day < GAZETTE.trendingFirstDay) return null;
  const tiers = FISH_TIERS.filter((t) => TRENDING_WEIGHTS[t] && !s.isCraving(t));
  let r = rng() * tiers.reduce((sum, t) => sum + TRENDING_WEIGHTS[t]!, 0);
  const tier = tiers.find((t) => (r -= TRENDING_WEIGHTS[t]!) < 0) ?? tiers[0];
  return pick(speciesOfTier(tier).filter((sp) => !sp.isLegendary && sp.id !== yesterday), rng).id;
}

/** The biggest news that still has a rested headline, or a headline for any day. */
function pickHeadline(news: News[], recent: string[], rng: Rng): { id: string; headline: string; buzz: string } {
  const rested = (kind: string) => HEADLINES.filter((h) => h.when === kind && !recent.includes(h.id));
  const story: News = NEWS_KINDS.map((k) => news.find((n) => n.kind === k)).find((n) => n && rested(n.kind).length) ?? { kind: 'any' };
  const h = pick(rested(story.kind), rng), rival = pick(RIVALS.filter((r) => r.name !== story.name), rng).name;
  const fill = (t: string) => t.replace('{name}', story.name ?? '').replace('{stars}', story.stars?.toFixed(1) ?? '').replace('{rival}', rival);
  return { id: h.id, headline: fill(h.text), buzz: fill(h.buzz) };
}

/** Today's paper, printed on the first look of the day. Null before the first one. */
export function todaysPaper(s: GameState, rng: Rng = Math.random): GazetteState | null {
  if (s.day < GAZETTE.firstDay) return null;
  const last = s.gazette;
  if (last.day === s.day) return last;
  const { id, headline, buzz } = pickHeadline(last.news, last.recent, rng);
  return (s.gazette = {
    day: s.day, headline, buzz, trending: pickTrending(s, last.trending, rng), recent: [id, ...last.recent].slice(0, GAZETTE.restDays), news: [],
  });
}

export function forecast(s: GameState): { sea: SeaCondition; seaText: string; weather: string } {
  const plan = weatherForDay(s.day);
  return { sea: s.sea, seaText: FORECAST.sea[s.sea.id], weather: plan ? FORECAST.weather[plan.id] : FORECAST.clear };
}

/** Who might drop by tonight, or null before they start coming. */
export function rumorFor(s: GameState): { id: RegularId; text: string } | null {
  const id = nextRegular(s);
  return id && { id, text: pickToday(RUMORS[id], s.day, 11) };
}

/** Why today's fish is trending. {fish} is still to be filled in. */
export const trendingLine = (s: GameState): string => pickToday(TRENDING_LINES, s.day, 12);

/** Tonight's trending species, or null. */
export const trendingTonight = (s: GameState): string | null => (s.gazette.day === s.day ? s.gazette.trending : null);

/**
 * The Trending line for one plate: half of what its trending fish list for here, times accuracy. It is flat, on top of the
 * plate, and never multiplied. `parts` are the plate's fish with their price at this location.
 */
export function trendingPay(s: GameState, platePay: number, parts: { species: string; list: number }[], acc: number): number {
  const hot = trendingTonight(s);
  if (!hot || platePay <= 0) return 0;
  return Math.round(GAZETTE.trendingShare * acc * parts.reduce((sum, p) => sum + (p.species === hot ? p.list : 0), 0));
}
