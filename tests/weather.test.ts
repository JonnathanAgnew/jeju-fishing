// Spec 02 (docs/specs/02-weather-and-rivals.md): weather events on the fishing day.
import { beforeEach, describe, expect, it } from 'vitest';
import { WEATHER, WEATHER_EVENTS } from '../src/config/weatherData';
import { DAY_LENGTH_SECONDS } from '../src/config/gameConfig';
import { state, type CaughtFish } from '../src/state/GameState';
import { FoodTruckNight } from '../src/systems/FoodTruck';
import { platePay } from '../src/systems/RatingSystem';
import { CALM, fogTip, weatherForDay, WeatherDay } from '../src/systems/Weather';

const DT = 1 / 60;

/** Run a day's clock from the start; `fighting(clockLeft)` says when a fish is on the line. Returns frame-by-frame phases. */
function runDay(day: WeatherDay, fighting: (left: number) => boolean = () => false) {
  const frames: { left: number; phase: string; change: string | null }[] = [];
  for (let left = DAY_LENGTH_SECONDS; left > 0; left -= DT) {
    const change = day.update(DT, left, fighting(left));
    frames.push({ left, phase: day.phase, change });
  }
  return frames;
}

beforeEach(() => { localStorage.clear(); state.newGame(); });

describe('which days get weather', () => {
  it('the same day always gives the same event and start time, and Days 1 and 2 never have one', () => {
    for (let d = 1; d <= 200; d++) expect(weatherForDay(d)).toEqual(weatherForDay(d));
    expect(weatherForDay(1)).toBeNull();
    expect(weatherForDay(2)).toBeNull();
  });

  it('over Days 3-2002, 45% of days have an event (within 3 points), none starting outside the 60 to 30 second window', () => {
    let events = 0;
    const seen = new Set<string>();
    for (let d = 3; d <= 2002; d++) {
      const plan = weatherForDay(d);
      if (!plan) continue;
      events += 1;
      seen.add(plan.id);
      expect(plan.startLeft).toBeGreaterThanOrEqual(30);
      expect(plan.startLeft).toBeLessThanOrEqual(60);
    }
    expect(Math.abs(events / 2000 - WEATHER.chance)).toBeLessThanOrEqual(0.03);
    expect([...seen].sort()).toEqual(WEATHER_EVENTS.map((w) => w.id).sort());
  });
});

describe('fair play', () => {
  it('the pill counts down 5 seconds, then the event runs its full time', () => {
    const frames = runDay(new WeatherDay({ id: 'fog', startLeft: 50 }));
    const warned = frames.find((f) => f.change === 'warning')!;
    const started = frames.find((f) => f.change === 'started')!;
    const ended = frames.find((f) => f.change === 'ended')!;
    expect(warned.left).toBeCloseTo(55, 1);
    expect(started.left).toBeCloseTo(50, 1);
    expect(started.left - ended.left).toBeCloseTo(20, 1);
  });

  it('an event due during a fight starts on the first frame after it, and still lasts its full time', () => {
    const fightEnds = 40;
    const frames = runDay(new WeatherDay({ id: 'squall', startLeft: 50 }), (left) => left <= 52 && left > fightEnds);
    const started = frames.findIndex((f) => f.change === 'started');
    expect(frames[started].left).toBeLessThanOrEqual(fightEnds);
    expect(frames[started - 1].left).toBeGreaterThan(fightEnds);
    expect(frames.filter((f) => f.left > fightEnds).every((f) => f.phase !== 'active')).toBe(true);
    const ended = frames.find((f) => f.change === 'ended')!;
    expect(frames[started].left - ended.left).toBeCloseTo(18, 1);
  });

  it('no event changes the length of the day, the line buffer, or the list of caught fish', () => {
    state.addCatch('sea-bream');
    state.addCatch('sardine', 'fog');
    const before = JSON.stringify([state.toSave(), state.caught]);
    for (const w of WEATHER_EVENTS) {
      const day = new WeatherDay({ id: w.id, startLeft: 45 });
      const frames = runDay(day);
      // The clock is the scene's: weather only reads it, so the day runs exactly as long as a clear one.
      expect(frames.map((f) => f.left)).toEqual(runDay(new WeatherDay(null)).map((f) => f.left));
      const active = frames.find((f) => f.phase === 'active');
      expect(active).toBeDefined();
      // What it may change is fish movement, sight, drift and how calm a fight is. Nothing about the line, the clock or the catch.
      day.force(w.id, 60);
      runDay(day);
      day.force(w.id, 50);
      while (day.phase !== 'active') day.update(DT, 40, false);
      expect(Object.keys(day.effects).sort()).toEqual(Object.keys(CALM).sort());
      expect(day.effects.fightChaos).toBeLessThanOrEqual(1);
    }
    expect(JSON.stringify([state.toSave(), state.caught])).toBe(before);
  });
});

describe('sea fog catches', () => {
  it('a fog catch of a $50 fish on a perfect plate adds a separate $8 line, and the plate\'s own pay is unchanged', () => {
    const facts = { species: 'black-rockfish', acc: 1, craving: false, streak: 1, tightPack: false, crispy: false };
    const plain = platePay(facts);
    expect(plain.pay).toBe(50);
    const tip = fogTip(50, plain.pay);
    expect(tip).toBe(8);
    state.resetNightLedger();
    state.ledgerPlate({ species: 'black-rockfish', listPrice: 50, accuracyAdjust: 0, craving: 0, streak: 0, flip: 0, tight: 0, fog: tip, perfect: true, missed: false });
    expect(state.ledger.fishSold[0].baseEarned).toBe(50);
    expect(state.ledger.fogTips).toEqual({ count: 1, tipEarned: 8 });
  });

  it('an unpaid plate earns no fog tip', () => { expect(fogTip(50, 0)).toBe(0); });

  it('at the truck the fog tip rides on top of the Po\'Boy\'s pay', () => {
    const fogFish: CaughtFish = { id: 1, tier: 3, species: 'black-rockfish', bonus: 'fog' };
    const plainFish: CaughtFish = { id: 2, tier: 3, species: 'black-rockfish' };
    const serveOne = (fish: CaughtFish) => {
      state.newGame();
      const night = new FoodTruckNight(state, () => 0.5);
      night.queue.splice(0, night.queue.length, { name: 'Mina', order: { filling: { kind: 'fish', fish }, crust: 'Golden', sauce: 'Remoulade', garnish: 'Slaw' } });
      night.seatNext(0);
      const rack = night.oven.insert();
      night.oven.rolls[rack] = 60;
      night.pull(rack, 0);
      night.fill(0); night.sauce(0, 'Remoulade'); night.garnish(0, 'Slaw');
      return night.serve(0, { tightPack: false, smoothie: false })!;
    };
    const fog = serveOne(fogFish), plain = serveOne(plainFish);
    expect(fog.pay).toBe(plain.pay);
    expect(fog.fog).toBeGreaterThan(0);
    expect(fog.total).toBe(plain.total + fog.fog);
    expect(plain.fog).toBe(0);
  });
});
