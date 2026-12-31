// When festivals come, which one, its season, and the fish it brings. The day alone decides, so nothing here is saved.
import { FESTIVAL, FESTIVALS, FESTIVAL_FISH, SEASONS, type FestivalDef, type Season } from '../config/festivalData';
import { daySeed, seeded } from './Weather';

const SALT = { date: 80, fish: 81 };

export interface Festival {
  day: number;
  def: FestivalDef;
  season: Season;
}

const dates: number[] = [FESTIVAL.firstDay];
/** The festivals so far reach past `day`. */
function reach(day: number): void {
  const [lo, hi] = FESTIVAL.gap;
  for (let last = dates[dates.length - 1]; last <= day; last = dates[dates.length - 1]) {
    dates.push(last + lo + Math.floor(seeded(daySeed(last, SALT.date))() * (hi - lo + 1)));
  }
}

/** The festival on `day`, or null on any other day. */
export function festivalOn(day: number): Festival | null {
  if (!Number.isFinite(day)) return null;
  reach(day);
  const i = dates.indexOf(day);
  return i < 0 ? null : { day, def: FESTIVALS[i % FESTIVALS.length], season: SEASONS[i % SEASONS.length] };
}

/** The next festival after `day`. */
export function nextFestival(day: number): Festival {
  reach(day);
  return festivalOn(dates.find((d) => d > day)!)!;
}

/** What the morning paper says about a festival still to come: two days ahead, and again the day before. Null when there's no news. */
export function festivalNotice(day: number): { festival: Festival; inDays: number; text: string } | null {
  const festival = nextFestival(day), inDays = festival.day - day;
  if (inDays > FESTIVAL.noticeDays) return null;
  return { festival, inDays, text: `The ${festival.def.name} comes ${inDays === 1 ? 'tomorrow' : `in ${inDays} days`}` };
}

/** The line for the paper and the Harbor's sign: tonight's festival, or the notice of the next one. Null when there's no news. */
export function festivalNews(day: number): ReturnType<typeof festivalNotice> {
  const festival = festivalOn(day);
  return festival ? { festival, inDays: 0, text: `Tonight: ${festival.def.name}` } : festivalNotice(day);
}

/** Festival fish in the water on `day`, as species ids. Empty on any other day. */
export function festivalFishFor(day: number): string[] {
  const f = festivalOn(day);
  if (!f) return [];
  const rng = seeded(daySeed(day, SALT.fish)), pool = FESTIVAL_FISH.filter((s) => s.festival === f.def.id), [lo, hi] = FESTIVAL.fish;
  return Array.from({ length: lo + Math.floor(rng() * (hi - lo + 1)) }, () => pool[Math.floor(rng() * pool.length)].id);
}
