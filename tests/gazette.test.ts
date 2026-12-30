// Spec 07 (docs/specs/07-vip-regulars-and-harbor-gazette.md), Part 2: the Jeju Harbor Gazette and Trending Fish.
import { beforeEach, describe, expect, it } from 'vitest';
import { secretsIn, stringsIn } from './secretWords';
import { speciesById } from '../src/config/fishData';
import { SAVE_KEY } from '../src/config/gameConfig';
import { emptyGazette, GAZETTE, NEWS_KINDS, type News, type NewsKind } from '../src/config/gazetteData';
import { FORECAST, HEADLINES, RUMORS, TRENDING_LINES } from '../src/config/gazetteText';
import { SEA_CONDITIONS } from '../src/config/seaData';
import { WEATHER_EVENTS } from '../src/config/weatherData';
import { state } from '../src/state/GameState';
import { SaveSystem } from '../src/state/SaveSystem';
import { FoodTruckNight } from '../src/systems/FoodTruck';
import { forecast, rumorFor, todaysPaper, trendingLine, trendingPay } from '../src/systems/Gazette';
import { nightNews, noteNews } from '../src/systems/News';
import { platePay } from '../src/systems/RatingSystem';
import { SushiNight } from '../src/systems/SushiCounter';
import { seeded, weatherForDay } from '../src/systems/Weather';

const NEWS: Record<NewsKind, News> = {
  family: { kind: 'family', name: 'Sora' }, restaurant: { kind: 'restaurant' }, truck: { kind: 'truck' }, legendary: { kind: 'legendary', name: 'Golden King Bream' },
  passed: { kind: 'passed', name: 'A rival' }, repainted: { kind: 'repainted' }, great: { kind: 'great', stars: 4.8 }, good: { kind: 'good', stars: 3.5 },
  rough: { kind: 'rough', stars: 2.1 }, quiet: { kind: 'quiet' }, any: { kind: 'any' },
};
const reload = () => { SaveSystem.save(); state.newGame(); expect(SaveSystem.load()).toBe(true); };
const trend = (species: string) => { state.gazette = { ...emptyGazette(), day: state.day, trending: species }; };

beforeEach(() => { localStorage.clear(); state.newGame(); });

describe('the forecast', () => {
  it('matches the sea and what the weather does that day, on 1,000 days', () => {
    for (let day = 2; day <= 1001; day++) {
      state.day = day;
      state.rollSea();
      const f = forecast(state), plan = weatherForDay(day);
      expect(f.sea, `day ${day}`).toBe(state.sea);
      expect(f.seaText).toBe(FORECAST.sea[state.sea.id]);
      expect(f.weather, `day ${day}`).toBe(plan ? FORECAST.weather[plan.id] : FORECAST.clear);
    }
  });

  it('has words for every sea and every weather event, and says no time', () => {
    for (const s of SEA_CONDITIONS) expect(FORECAST.sea[s.id], s.id).toBeTruthy();
    for (const w of WEATHER_EVENTS) expect(FORECAST.weather[w.id], w.id).toBeTruthy();
    expect(stringsIn(FORECAST.weather).filter((t) => /\d/.test(t))).toEqual([]);
  });
});

describe('Trending Fish', () => {
  it('is never a Legendary, never in a doubled tier and never yesterday\'s, on 1,000 days', () => {
    let yesterday: string | null = null;
    const seen = new Set<number>();
    for (let day = 2; day <= 1001; day++) {
      state.day = day;
      state.rollCravings();
      const { trending } = todaysPaper(state, seeded(day))!;
      if (day < GAZETTE.trendingFirstDay) { expect(trending).toBeNull(); continue; }
      const sp = speciesById(trending!);
      seen.add(sp.tier);
      expect(sp.isLegendary, `day ${day}`).toBeFalsy();
      expect(state.isCraving(sp.tier), `day ${day}`).toBe(false);
      expect(trending).not.toBe(yesterday);
      yesterday = trending;
    }
    expect([...seen].sort()).toEqual([1, 2, 3, 4]);
  });

  it('a perfect $55 Sea Bream pays $55 on its plate and $28 on the Trending line, and streaks count the $55', () => {
    trend('sea-bream');
    const plate = (streak: number) => platePay({ species: 'sea-bream', acc: 1, craving: false, doneness: 'Medium', streak, tightPack: false, crispy: false }).pay;
    expect([plate(1), trendingPay(state, plate(1), [{ species: 'sea-bream', list: 55 }], 1)]).toEqual([55, 28]);
    expect([plate(3), trendingPay(state, plate(3), [{ species: 'sea-bream', list: 55 }], 1)]).toEqual([66, 28]);
    expect(trendingPay(state, 55, [{ species: 'sea-bream', list: 55 }], 0.5)).toBe(14);
    expect(trendingPay(state, 55, [{ species: 'grouper', list: 55 }], 1)).toBe(0);
  });

  it('includes the location factor, on its own line of the Food Truck\'s receipt', () => {
    trend('sea-bream');
    const night = new FoodTruckNight(state, () => 0.5);
    night.queue.push({ name: 'Mina', order: { filling: { kind: 'fish', fish: { id: 1, tier: 3, species: 'sea-bream' } }, sauce: 'Plain', garnish: 'None' } });
    night.seatNext(0);
    night.fill(0); night.sauce(0, 'Plain'); night.garnish(0, 'None');
    const plate = night.serve(0, { tightPack: false, smoothie: false })!;
    expect([plate.pay, plate.trending, plate.total]).toEqual([66, 33, 99]);
    expect(state.ledger.trendingTips).toEqual({ count: 1, tipEarned: 33 });
    expect(state.ledger.fishSold[0].baseEarned).toBe(66);
  });

  it('a Jeju Mackerel ($8) adds $4 at the grill and $4 as a small plate at the restaurant', () => {
    trend('jeju-mackerel');
    expect(trendingPay(state, 8, [{ species: 'jeju-mackerel', list: 8 }], 1)).toBe(4);
    const night = new SushiNight(state, () => 0.5);
    night.queue.push({ name: 'Mina', drink: null, order: { kind: 'small', fish: [{ id: 1, tier: 1, species: 'jeju-mackerel' }, { id: 2, tier: 1, species: 'sardine' }] } });
    night.seatNext(0);
    expect(night.serve(0, { tightPack: false })!.trending).toBe(4);
    expect(state.ledger.trendingTips).toEqual({ count: 1, tipEarned: 4 });
  });

  it('a Burnt plate pays $0 on both lines', () => {
    trend('sea-bream');
    const { pay } = platePay({ species: 'sea-bream', acc: 0, craving: false, doneness: 'Burnt', streak: 0, tightPack: true, crispy: false });
    expect([pay, trendingPay(state, pay, [{ species: 'sea-bream', list: 55 }], 0)]).toEqual([0, 0]);
  });

  it('only counts on the day it was printed', () => {
    trend('sea-bream');
    state.day += 1;
    expect(trendingPay(state, 55, [{ species: 'sea-bream', list: 55 }], 1)).toBe(0);
  });
});

describe('headlines', () => {
  it('there are at least 40, each with its own id, and enough of the ones that fit any day', () => {
    expect(HEADLINES.length).toBeGreaterThanOrEqual(40);
    expect(new Set(HEADLINES.map((h) => h.id)).size).toBe(HEADLINES.length);
    expect(HEADLINES.filter((h) => h.when === 'any').length).toBeGreaterThan(GAZETTE.restDays);
    for (const k of NEWS_KINDS) expect(HEADLINES.some((h) => h.when === k), k).toBe(true);
  });

  it('one that names an event only runs when that event happened', () => {
    const kindOf = () => HEADLINES.find((h) => h.id === state.gazette.recent[0])!.when;
    for (const k of NEWS_KINDS) for (let i = 0; i < 40; i++) {
      state.day = 2;
      state.gazette = emptyGazette();
      if (k !== 'any') noteNews(state, NEWS[k]);
      const paper = todaysPaper(state, seeded(i))!;
      expect(kindOf()).toBe(k);
      expect(paper.headline + paper.buzz).not.toMatch(/[{}]|undefined/);
    }
    for (let i = 0; i < 300; i++) {
      state.day = 3 + i;
      const r = seeded(i), happened = NEWS_KINDS.filter((k) => k !== 'any' && r() < 0.3);
      for (const k of happened) noteNews(state, NEWS[k]);
      todaysPaper(state, r);
      expect([...happened, 'any']).toContain(kindOf());
      expect(state.gazette.news).toEqual([]);
    }
  });

  it('none repeats within 10 days over 1,000 days, with a save and load every morning', () => {
    const lastRun = new Map<string, number>();
    for (let day = 2; day <= 1001; day++) {
      state.day = day;
      noteNews(state, day % 3 ? NEWS.good : NEWS.great);
      reload();
      todaysPaper(state, seeded(day));
      const id = state.gazette.recent[0];
      expect(day - (lastRun.get(id) ?? -99), `${id} on day ${day}`).toBeGreaterThan(GAZETTE.restDays);
      lastRun.set(id, day);
    }
  });

  it('last night\'s stars pick the tone', () => {
    expect(nightNews(4.6, 5)).toEqual({ kind: 'great', stars: 4.6 });
    expect(nightNews(3.4, 5)).toEqual({ kind: 'good', stars: 3.4 });
    expect(nightNews(2, 5)).toEqual({ kind: 'rough', stars: 2 });
    expect(nightNews(1, 0)).toEqual({ kind: 'quiet' });
  });
});

describe('the paper', () => {
  it('starts on Day 2, and reloading the same morning shows the same one', () => {
    expect(todaysPaper(state, seeded(1))).toBeNull();
    state.day = 12;
    state.rollCravings();
    noteNews(state, NEWS.passed);
    const paper = structuredClone(todaysPaper(state, seeded(1))!);
    const rumor = rumorFor(state);
    expect(rumor).toBeTruthy();
    reload();
    expect(todaysPaper(state, seeded(99))).toEqual(paper);
    expect(rumorFor(state)).toEqual(rumor);
    expect(trendingLine(state)).toBe(trendingLine(state));
  });

  it('hints at tonight\'s regular from Day 5', () => {
    state.day = 4;
    expect(rumorFor(state)).toBeNull();
    state.day = 5;
    const r = rumorFor(state)!;
    expect(RUMORS[r.id]).toContain(r.text);
    expect(state.regularRound[0]).toBe(r.id);
  });

  it('a broken one in a save is repaired, and a fresh one prints', () => {
    state.day = 12;
    state.rollCravings();
    const save = state.toSave();
    for (const bad of [null, 'junk', 5, [], { day: 'x', headline: 7, buzz: {}, trending: 'ghost', recent: 'no', news: [{ kind: 'nope' }, null, { kind: 'great', stars: 'x' }] }, { day: 99 }]) {
      localStorage.setItem(SAVE_KEY, JSON.stringify({ ...save, gazette: bad }));
      expect(SaveSystem.load()).toBe(true);
      expect([state.gazette.day, state.gazette.trending, state.gazette.recent]).toEqual([0, null, []]);
      const paper = todaysPaper(state, seeded(3))!;
      expect(paper.day).toBe(12);
      expect(paper.headline + paper.buzz).not.toMatch(/[{}]|undefined|NaN/);
    }
  });

  it('no headline, rumor or line gives the secret away', () => {
    expect(stringsIn([HEADLINES, FORECAST, RUMORS, TRENDING_LINES]).flatMap(secretsIn)).toEqual([]);
  });
});
