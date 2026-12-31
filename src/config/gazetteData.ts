// The Jeju Harbor Gazette: when it starts, Trending Fish odds, and the shape of its news. The words are in
// gazetteText.ts; the rules are in systems/Gazette.ts. GameState imports this file, so it must stay free of game imports.
import type { FishTier } from './fishData';

export const GAZETTE = {
  firstDay: 2,
  trendingFirstDay: 10,
  /** A trending plate adds this share of its list price x location factor x accuracy, on its own line. */
  trendingShare: 0.5,
  /** A headline rests this many days before it can run again. */
  restDays: 10,
};
export const TRENDING_WEIGHTS: Partial<Record<FishTier, number>> = { 1: 30, 2: 35, 3: 25, 4: 10 };

/**
 * What the paper can report. Everything but 'any' really happened since the last paper. The most newsworthy comes first.
 * - family: a regular became Family ({name})
 * - restaurant, truck: that location just opened
 * - legendary: a Legendary was landed ({name})
 * - passed: your rating passed a rival's ({name})
 * - repainted: the Food Truck has new paint
 * - great, good, rough: last night's stars ({stars}); quiet: nobody was served last night
 */
export const NEWS_KINDS = ['family', 'restaurant', 'truck', 'legendary', 'passed', 'repainted', 'great', 'good', 'rough', 'quiet', 'any'] as const;
export type NewsKind = (typeof NEWS_KINDS)[number];
export interface News { kind: NewsKind; name?: string; stars?: number; }
/** Last night's stars from which the paper calls it great, and good. */
export const STAR_NEWS = { great: 4.5, good: 3.2 };

/** `text` and `buzz` may use {name}, {stars} (from the news) and {rival} (one of the four rival restaurants, any day). */
export interface Headline { id: string; when: NewsKind; text: string; buzz: string; }

/** Today's paper and the headlines still resting, as saved. */
export interface GazetteState {
  /** The day it was printed for, 0 before the first one. */
  day: number;
  headline: string;
  buzz: string;
  /** Tonight's trending species, or null. */
  trending: string | null;
  /** The last papers' headline ids, newest first. */
  recent: string[];
  /** What has happened since that paper was printed. */
  news: News[];
}
export const emptyGazette = (): GazetteState => ({ day: 0, headline: '', buzz: '', trending: null, recent: [], news: [] });
