// What the next Gazette can report. Anything that makes news calls noteNews(); todaysPaper() in Gazette.ts prints it.
import { STAR_NEWS, type News } from '../config/gazetteData';
import type { GameState } from '../state/GameState';

/** Keep a piece of news for the next paper. Only the latest of each kind counts. */
export function noteNews(s: GameState, news: News): void {
  s.gazette.news = [...s.gazette.news.filter((n) => n.kind !== news.kind), news];
}

/** Last night in the paper's words. */
export function nightNews(stars: number, served: number): News {
  if (!served) return { kind: 'quiet' };
  return { kind: stars >= STAR_NEWS.great ? 'great' : stars >= STAR_NEWS.good ? 'good' : 'rough', stars };
}
