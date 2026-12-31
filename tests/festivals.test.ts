// Festivals: their dates, seasons and news, the fish they bring, and the save (docs/specs/08).
import { beforeEach, describe, expect, it } from 'vitest';
import v17Save from './fixtures/save-v17.json';
import { FESTIVAL, FESTIVAL_FISH, SEASONS } from '../src/config/festivalData';
import { SPECIES, isFestivalFish, rollSpecies, speciesById, type FishTier } from '../src/config/fishData';
import { SAVE_KEY } from '../src/config/gameConfig';
import { ALL_SPECIES_ID, JOURNAL_BADGES } from '../src/config/journalData';
import { rollOrders } from '../src/config/ordersData';
import { REGULARS } from '../src/config/regularsData';
import { state } from '../src/state/GameState';
import { SaveSystem } from '../src/state/SaveSystem';
import { festivalFishFor, festivalNews, festivalNotice, festivalOn, nextFestival } from '../src/systems/Festivals';
import { FishStock, hookable } from '../src/systems/FishStock';
import { todaysPaper } from '../src/systems/Gazette';
import { recordCatch } from '../src/systems/JournalSystem';

const DAYS = 2000;
const all = () => Array.from({ length: DAYS }, (_, i) => festivalOn(i + 1)).filter((f) => f !== null);
beforeEach(() => { localStorage.clear(); state.newGame(); });

describe('festival dates', () => {
  it('start on Day 12, come every 7 to 10 days and take turns', () => {
    const list = all();
    expect(list[0].day).toBe(12);
    const gaps = list.slice(1).map((f, i) => f.day - list[i].day);
    expect([Math.min(...gaps), Math.max(...gaps)]).toEqual([7, 10]);
    expect(new Set(gaps).size).toBe(4);
    list.forEach((f, i) => expect(f.def.id).toBe(i % 2 ? 'surf' : 'market'));
  });

  it('the same day always gives the same festival, whichever day is asked about first, and seasons go round in order', () => {
    expect(all()).toEqual(all());
    for (const f of all().reverse()) expect(festivalOn(f.day)).toEqual(f);
    all().forEach((f, i) => expect(f.season).toBe(SEASONS[i % SEASONS.length]));
  });

  it('nothing comes before Day 12, or on a day that isn\'t one', () => {
    for (const day of [-3, 0, 1, 11, 13, 12.5, NaN]) expect(festivalOn(day)).toBeNull();
    expect(nextFestival(1).day).toBe(12);
  });
});

describe('festival news', () => {
  it('announces every festival two days ahead and the day before, and never one that doesn\'t come', () => {
    for (let day = 1; day <= DAYS; day++) {
      const n = festivalNotice(day), ahead = [1, 2].find((d) => festivalOn(day + d));
      expect(n?.inDays, `day ${day}`).toBe(ahead);
      if (n) expect(n.festival).toEqual(festivalOn(day + ahead!));
    }
    expect(festivalNotice(10)!.text).toBe('The Jeju Night Market comes in 2 days');
    expect(festivalNews(12)).toMatchObject({ inDays: 0, text: 'Tonight: Jeju Night Market' });
    expect([festivalNews(9), festivalNews(11)]).toEqual([null, festivalNotice(11)]);
    expect(festivalNotice(11)!.text).toBe('The Jeju Night Market comes tomorrow');
  });
});

describe('festival fish', () => {
  it('1 to 3 of that festival\'s own fish come on its day, and none on any other', () => {
    const counts = new Set<number>();
    for (let day = 1; day <= DAYS; day++) {
      const f = festivalOn(day), fish = festivalFishFor(day);
      if (!f) { expect(fish).toEqual([]); continue; }
      counts.add(fish.length);
      for (const id of fish) expect(FESTIVAL_FISH.find((s) => s.id === id)!.festival).toBe(f.def.id);
      expect(festivalFishFor(day)).toEqual(fish);
    }
    expect([...counts].sort()).toEqual([1, 2, 3]);
    expect(FESTIVAL.fish).toEqual([1, 3]);
  });

  it('are never an everyday catch, a craving, Trending or a Special Order, on 1,000 days', () => {
    for (let day = 1; day <= 1000; day++) {
      state.day = day;
      state.rollCravings();
      for (const s of FESTIVAL_FISH) expect(state.craves({ tier: s.tier, species: s.id })).toBe(false);
      for (const o of rollOrders(day, 6, 6)) expect(isFestivalFish(o.speciesId)).toBe(false);
      expect(isFestivalFish(todaysPaper(state)?.trending ?? 'sardine')).toBe(false);
      expect(isFestivalFish(rollSpecies((1 + (day % 5)) as FishTier).id)).toBe(false);
    }
    for (const r of REGULARS) expect(isFestivalFish(r.fish)).toBe(false);
    state.cravings = [3, 4];
    expect(state.craves({ tier: 3, species: 'sea-bream' })).toBe(true);
  });

  it('don\'t count as one of today\'s favorites, so three of those are still out', () => {
    const view = (id: number, festival: boolean) => ({ id, tier: 3 as FishTier, species: 'x', hooked: false, legendary: false, festival });
    expect(hookable(view(1, true))).toBe(false);
    const arrivals = new FishStock([3]).update(0, [view(1, true), view(2, true), view(3, false)]);
    expect(arrivals).toHaveLength(2);
  });
});

describe('the Fish Journal', () => {
  it('stays complete without festival fish, and catching one changes no medal or seal', () => {
    for (const s of SPECIES) for (let i = 0; i < 30; i++) recordCatch(s.id);
    expect(state.journal.badges).toContain(ALL_SPECIES_ID);
    const before = [...state.journal.badges], money = state.money;
    for (const s of FESTIVAL_FISH) for (let i = 0; i < 30; i++) expect(recordCatch(s.id)).toEqual([]);
    expect([state.journal.badges, state.money]).toEqual([before, money]);
    expect(JOURNAL_BADGES.some((b) => FESTIVAL_FISH.some((f) => b.id.includes(f.id)))).toBe(false);
    expect(ALL_SPECIES_ID).toBe('all-species-16');
  });

  it('keeps a festival fish\'s records in the save', () => {
    recordCatch('lantern-squid', { weightKg: 9.2 });
    SaveSystem.save();
    state.newGame();
    SaveSystem.load();
    expect(state.journal.stats['lantern-squid']).toMatchObject({ count: 1, maxWeightKg: 9.2 });
    expect(speciesById('lantern-squid').name).toBe('Lantern Squid');
  });
});

describe('saves', () => {
  const load = (save: unknown) => { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); expect(SaveSystem.load()).toBe(true); };

  it('one from the version before loads with its progress and no festivals played', () => {
    expect(v17Save.version).toBe(17);
    load(v17Save);
    expect([state.money, state.day, state.boatLevel, state.rodLevel, state.grillLevel, state.sushiOwned, state.oldBox]).toEqual([18240, 41, 5, 6, 3, true, 'open']);
    expect(state.festivals).toEqual({ market: 0, surf: 0 });
    expect(state.catCare).toMatchObject({ bond: 37, treats: 5 });
    expect(state.legendRecords).toEqual({ 'goliath-grouper': { weight: 210, day: 38 } });
    expect([state.regulars.sora, state.regularRound]).toEqual([{ points: 16, found: ['fish', 'fruit'] }, ['moon', 'elder']]);
  });

  it('festivals played survive a round trip, and junk counts as none', () => {
    state.festivals = { market: 3, surf: 2 };
    SaveSystem.save();
    state.newGame();
    SaveSystem.load();
    expect(state.festivals).toEqual({ market: 3, surf: 2 });
    for (const festivals of [null, 'x', [], { market: -4, surf: 'many' }]) {
      load({ ...state.toSave(), festivals });
      expect(state.festivals).toEqual({ market: 0, surf: 0 });
    }
  });
});
