// Spec 10, Part 1: how long the climb takes. Three players, 200 seeded runs each, through systems/EconomySim.ts.
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { FULL_BAR } from '../src/config/barData';
import type { PlayerId } from '../src/config/economySimData';
import { SPECIES } from '../src/config/fishData';
import { SAVE_KEY } from '../src/config/gameConfig';
import { RIVALS, RIVAL_RANGE } from '../src/config/rivalData';
import { SUSHI } from '../src/config/sushiData';
import { TRUCK, type NightLocation } from '../src/config/truckData';
import { BOATS, GRILL_UPGRADES, RODS } from '../src/config/upgradeData';
import { state, type ServedPlate } from '../src/state/GameState';
import { SaveSystem } from '../src/state/SaveSystem';
import { median, milestones, oneNight, simulate, simulateMany, type Gear, type SimOptions, type SimRun } from '../src/systems/EconomySim';
import { festivalOn } from '../src/systems/Festivals';
import { benefitOf, PURCHASE_IDS } from '../src/systems/HarborShop';
import { potsActivity } from '../src/systems/PierActivities';
import { platePay, scoreNight, type PlateFacts } from '../src/systems/RatingSystem';
import { seeded } from '../src/systems/Weather';
import shopOverlay from '../src/ui/dom/shopOverlay.ts?raw';

const RUNS = 200;
const PLAYERS: PlayerId[] = ['casual', 'typical', 'skilled'];
const LOCATIONS: NightLocation[] = ['grill', 'truck', 'sushi'];
type Target = Record<keyof typeof milestones, [from: number, to: number]>;
const TARGETS: Record<PlayerId, Target> = {
  casual: { first: [1, 3], truck: [14, 20], sushi: [28, 36], ending: [1, 45], longestWait: [0, 5] },
  typical: { first: [2, 2], truck: [11, 15], sushi: [22, 28], ending: [30, 38], longestWait: [0, 4] },
  skilled: { first: [2, 2], truck: [8, 12], sushi: [17, 22], ending: [24, Infinity], longestWait: [0, 3] },
};
const SKIPS: SimOptions = { festivals: false, regulars: false };

let runs: Record<PlayerId, SimRun[]>, noCat: SimRun[], skipper: SimRun[];
beforeAll(() => {
  runs = { casual: simulateMany('casual', RUNS), typical: simulateMany('typical', RUNS), skilled: simulateMany('skilled', RUNS) };
  noCat = simulateMany('typical', RUNS, { catCare: false });
  skipper = simulateMany('typical', RUNS, SKIPS);
});

function meets(list: SimRun[], target: Target): void {
  for (const key of Object.keys(milestones) as (keyof typeof milestones)[]) {
    const day = median(list.map(milestones[key])), [from, to] = target[key];
    expect(day, key).toBeGreaterThanOrEqual(from);
    expect(day, key).toBeLessThanOrEqual(to);
  }
  const patient = list.filter((r) => milestones.longestWait(r) <= target.longestWait[1] + 2).length;
  expect(patient / list.length, 'runs within 2 days of the longest wait').toBeGreaterThanOrEqual(0.9);
}

/** The highest share of income this made in any ten days in a row, over every run. */
const highestShare = (list: SimRun[], part: 'side' | 'drinks'): number => Math.max(...list.flatMap(({ income }) =>
  Array.from({ length: Math.max(1, income.length - 9) }, (_, from) => {
    const ten = income.slice(from, from + 10);
    return ten.reduce((n, d) => n + d[part], 0) / ten.reduce((n, d) => n + d.total, 0);
  })));

describe('the climb', () => {
  it.each(PLAYERS)('the %s player meets every target, and 90% of runs wait at most 2 days longer', (p) => meets(runs[p], TARGETS[p]));

  it('a typical player who never cares for the cat meets them too', () => meets(noCat, TARGETS.typical));

  it('a typical player who skips festivals and regulars has everything for the ending by Day 42', () => {
    expect(median(skipper.map(milestones.ending))).toBeLessThanOrEqual(42);
    const tips = simulate('typical', 1, SKIPS);
    expect(tips.nights.some((n) => n.festivalFish)).toBe(false);
    expect(state.festivals).toEqual({ market: 0, surf: 0 });
    expect(state.regulars).toEqual({});
  });

  it('side games never earn over 40% of a typical player\'s income in any ten days, nor drink tips over 25%', () => {
    expect(highestShare(runs.typical, 'side')).toBeLessThanOrEqual(0.4);
    expect(highestShare(runs.typical, 'drinks')).toBeLessThanOrEqual(0.25);
    // Both really are being earned.
    expect(highestShare(runs.typical, 'side')).toBeGreaterThan(0.05);
    expect(highestShare(runs.typical, 'drinks')).toBeGreaterThan(0.05);
  });

  /** What a player owns halfway through their nights at a location. At the grill it's the last night, the nearest to the first festival. */
  function gearAt(p: PlayerId, at: NightLocation): Gear {
    const nights = runs[p].flatMap((r) => r.nights.filter((n) => n.at === at).slice(at === 'grill' ? -1 : 0)).sort((a, b) => a.day - b.day);
    return nights[nights.length >> 1].gear;
  }
  it.each(LOCATIONS)('at the %s a festival night with a festival fish earns 1.4 to 2 times a normal one', (at) => {
    const days = Array.from({ length: 60 }, (_, i) => i + 12), festivals = days.filter(festivalOn), normal = days.filter((d) => !festivalOn(d));
    for (const p of PLAYERS) {
      const gear = gearAt(p, at), play = (on: number[]) => Array.from({ length: 400 }, (_, i) => oneNight(p, i + 1, on[i % on.length], gear));
      const ratio = median(play(festivals).filter((n) => n.festivalFish).map((n) => n.earned)) / median(play(normal).map((n) => n.earned));
      expect(ratio, p).toBeGreaterThanOrEqual(1.4);
      expect(ratio, p).toBeLessThanOrEqual(2);
    }
  });
});

describe('the simulator', () => {
  it('plays the same run from the same seed', () => {
    expect(simulate('typical', 7)).toEqual(simulate('typical', 7));
    expect(simulate('typical', 7)).not.toEqual(simulate('typical', 8));
  });

  it('pays each plate what platePay() pays for it, at every location', () => {
    const factor: Record<NightLocation, number> = { grill: 1, truck: TRUCK.fishPriceFactor, sushi: SUSHI.priceFactor }, seen = new Set<NightLocation>();
    const check = (facts: PlateFacts, pay: number, at: NightLocation) => {
      const sp = SPECIES.find((s) => s.id === facts.species);
      if (!sp) return;
      seen.add(at);
      expect(pay).toBe(platePay({ ...facts, listPrice: sp.price * factor[at] }).pay);
    };
    simulate('typical', 3, { onPlate: check });
    expect([...seen].sort()).toEqual([...LOCATIONS].sort());
  });

  it.each<[string, { cost: number }, (r: SimRun) => number]>([
    ['the Food Truck', TRUCK, milestones.truck],
    ['the restaurant', SUSHI, milestones.sushi],
    ['the last boat', BOATS[BOATS.length - 1], (r) => Math.max(...r.purchases.filter((b) => b.id === 'boat').map((b) => b.day))],
    ['the Full Bar', FULL_BAR, (r) => r.purchases.find((b) => b.id === 'bar')!.day],
  ])('doubling the price of %s delays it', (_name, item, day) => {
    const { cost } = item, some = runs.typical.slice(0, 40);
    try {
      item.cost = cost * 2;
      expect(median(simulateMany('typical', some.length).map(day))).toBeGreaterThan(median(some.map(day)));
    } finally { item.cost = cost; }
  });

  it('stays out of the shipped game', () => {
    const files = import.meta.glob<string>('../src/**/*.ts', { query: '?raw', import: 'default', eager: true });
    for (const [file, source] of Object.entries(files)) if (!file.endsWith('/EconomySim.ts')) expect(source, file).not.toMatch(/from '[^']*(EconomySim|economySimData)'/);
  });
});

describe('every purchase shows', () => {
  beforeEach(() => { localStorage.clear(); state.newGame(); });

  it('has one line that says what gets better, at every level', () => {
    for (const [levels, set] of [[BOATS, 'boatLevel'], [RODS, 'rodLevel'], [GRILL_UPGRADES, 'grillLevel']] as const) {
      const id = set === 'boatLevel' ? 'boat' : set === 'rodLevel' ? 'rod' : 'grill';
      for (let level = 1; level < levels.length; level++) {
        (state[set] as number) = level;
        expect(benefitOf(state, id), `${id} ${level}`).toMatch(/^\S.*\d.*\.$/);
      }
      (state[set] as number) = levels.length;
      expect(benefitOf(state, id)).toBeNull();
    }
    for (const id of PURCHASE_IDS.slice(4)) expect(benefitOf(state, id), id).toMatch(/^\S.*\d.*$/);
    for (const id of PURCHASE_IDS) expect(benefitOf(state, id) ?? '').not.toContain('\n');
  });

  it('says it on its Harbor card', () => {
    for (const id of ['boat', 'rod', 'grill']) expect(shopOverlay).toContain(`gain('${id}'`);
    expect(shopOverlay).toContain("benefitOf(state, 'juicer')");
    expect(shopOverlay).toMatch(/perk = benefitOf\(state, key\)/);
    for (const key of ['truck', 'smoothie', 'sushi', 'bar']) expect(shopOverlay).toMatch(new RegExp(`buyTile\\(.*'${key}'`));
    state.day = 12;
    expect(potsActivity().note).toContain(benefitOf(state, 'pot'));
  });
});

describe('rivals stay beatable', () => {
  beforeEach(() => { localStorage.clear(); state.newGame(); });
  const inRange = () => state.rivalRatings.forEach((r, i) => {
    expect(r).toBeLessThanOrEqual(4.7);
    expect(Math.abs(r - RIVALS[i].rating)).toBeLessThanOrEqual(0.2 + 1e-9);
  });

  it('after 1,000 days none is over 4.7 or more than 0.2 from where it started, and they do move', () => {
    const rng = seeded(5), seen = RIVALS.map(() => new Set<number>());
    for (let i = 0; i < 1000; i++) { state.advanceDay(rng); inRange(); state.rivalRatings.forEach((r, k) => seen[k].add(r)); }
    for (const ratings of seen) expect(ratings.size).toBeGreaterThan(2);
  });

  it('three 5.0-star nights in a row from 4.0 beat a rival at the limit', () => {
    const perfect = [{ accuracy: 1, payout: 10 } as ServedPlate];
    let rating = 4;
    for (let i = 0; i < 3; i++) rating = scoreNight(perfect, rating).newRating;
    expect(rating).toBeGreaterThan(RIVAL_RANGE.max);
  });

  it('an older save with rivals who drifted off comes back in range, and keeps the ones already passed', () => {
    const load = (rivalRatings: unknown) => {
      localStorage.setItem(SAVE_KEY, JSON.stringify({ ...state.toSave(), version: 18, rivalRatings, rivalsPassed: [2] }));
      expect(SaveSystem.load()).toBe(true);
    };
    load([5, 1, 5, 3.3]);
    expect(state.rivalRatings).toEqual([4.5, 3.6, 4.7, 3.3]);
    expect(state.rivalsPassed).toEqual([2]);
    load(['x', null, 4.6, 3.2]);
    expect(state.rivalRatings).toEqual([4.3, 3.8, 4.6, 3.2]);
  });
});

it('prices never fall on the way up a ladder', () => {
  for (const ladder of [BOATS, RODS, GRILL_UPGRADES]) ladder.reduce((below, step) => { expect(step.cost).toBeGreaterThan(below.cost); return step; });
});
