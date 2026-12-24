// Spec 02b, Part 2: longer days, more small fish, and today's favorites always out there.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import v10Save from './fixtures/save-v10.json';
import { FAVORITES, FISH, FISH_TIERS, RESPAWN_DELAY, type FishTier } from '../src/config/fishData';
import { DAY_LENGTHS, GAME_WIDTH, SAVE_KEY } from '../src/config/gameConfig';
import { RIVAL_BOATS } from '../src/config/rivalBoatData';
import { BOATS, RODS } from '../src/config/upgradeData';
import { WEATHER } from '../src/config/weatherData';
import { CRAVINGS_UNLOCK_DAY, state } from '../src/state/GameState';
import { SaveSystem } from '../src/state/SaveSystem';
import { dayLength, longerDayNews } from '../src/systems/DayClock';
import { fadeInSpot, FishStock, hookable, offSide, swimAlong } from '../src/systems/FishStock';
import { RivalBoat, type FishView } from '../src/systems/RivalBoat';
import { seeded, WeatherDay, weatherForDay, type Rng } from '../src/systems/Weather';

beforeEach(() => { localStorage.clear(); state.newGame(); });
afterEach(() => { vi.restoreAllMocks(); });

describe('the day grows with you', () => {
  it('Days 1-5 last 90 seconds, 6-10 last 120, and 11 on last 150', () => {
    expect([1, 5, 6, 10, 11, 500].map(dayLength)).toEqual([90, 90, 120, 120, 150, 150]);
  });

  it('only the mornings of Days 6 and 11 announce a longer day', () => {
    const told = Array.from({ length: 500 }, (_, i) => i + 1).filter((d) => longerDayNews(d) !== null);
    expect(told).toEqual([6, 11]);
    expect(longerDayNews(6)).toContain('120');
    expect(longerDayNews(11)).toContain('150');
  });

  it.each(DAY_LENGTHS.map((d) => d.seconds))('on a %i second day, weather starts with 60 to 30 seconds left', (seconds) => {
    let seen = 0;
    for (let day = WEATHER.firstDay; day < 400; day++) {
      const plan = weatherForDay(day);
      if (!plan) continue;
      seen += 1;
      const weather = new WeatherDay(plan);
      let started: number | null = null;
      for (let left = seconds; left > 0; left -= 0.1) if (weather.update(0.1, left, false) === 'started') started = left;
      expect(started).toBeLessThanOrEqual(60);
      expect(started).toBeGreaterThanOrEqual(30 - 0.1);
    }
    expect(seen).toBeGreaterThan(100);
  });
});

describe('how many fish', () => {
  it('Tiers 1 and 2 start with 9 and 7 and refill in 3 seconds; the others are as before', () => {
    const plain = new FishStock([]);
    expect(FISH_TIERS.map((t) => plain.size(t))).toEqual([9, 7, 5, 4, 3]);
    expect(FISH_TIERS.map((t) => RESPAWN_DELAY[t])).toEqual([3, 3, 4, 4, 4]);
  });

  it('a favorite tier starts with 2 more and refills in 2 seconds', () => {
    const stock = new FishStock([2, 5]);
    expect(FISH_TIERS.map((t) => stock.size(t))).toEqual([9, 9, 5, 4, 5]);
    const band: FishView[] = Array.from({ length: 8 }, (_, i) => ({ id: i, tier: 2, species: 'flying-fish', hooked: false, legendary: false }));
    const deep: FishView[] = Array.from({ length: 5 }, (_, i) => ({ id: 20 + i, tier: 5, species: 'bluefin-tuna', hooked: false, legendary: false }));
    stock.taken(2);
    expect(stock.update(1.9, [...band, ...deep])).toEqual([]);
    expect(stock.update(0.11, [...band, ...deep])).toEqual([{ tier: 2, how: 'swim' }]);
  });

  it('Days 1-5 have no favorites and nothing extra', () => {
    for (let day = 1; day < CRAVINGS_UNLOCK_DAY; day++) {
      state.day = day;
      state.rollCravings();
      const stock = new FishStock(state.cravings);
      expect(state.cravings).toEqual([]);
      for (const t of FISH_TIERS) { expect(stock.isFavorite(t)).toBe(false); expect(stock.size(t)).toBe(FISH[t].perBand); }
      expect(stock.update(1, [])).toEqual([]);
    }
  });
});

interface Swimmer extends FishView { x: number; dir: 1 | -1; speed: number; freeAt: number; }

/**
 * A whole day at sea on the scene's own rules, a tenth of a second at a time: the best rival boat fishing, and a player who
 * fights a favorite for 5 seconds and then lands it or snaps the line, over and over. Calls `check` after every step.
 */
function fishDay(day: number, favorites: FishTier[], roll: Rng, check: (fish: Swimmer[], t: number) => void): void {
  const DT = 0.1, stock = new FishStock(favorites), rival = new RivalBoat(day % 2 ? RIVAL_BOATS.length - 1 : day % RIVAL_BOATS.length, roll);
  let id = 1, now = 0, fish: Swimmer[] = [];
  const add = (tier: FishTier, x: number) => fish.push({ id: id++, tier, species: 'sardine', hooked: false, legendary: false, away: offSide(x), x, dir: roll() < 0.5 ? 1 : -1, speed: 14 + roll() * 28, freeAt: 0 });
  for (const t of FISH_TIERS) for (let i = 0; i < stock.size(t); i++) add(t, 20 + roll() * (GAME_WIDTH - 40));
  fish.push({ ...fish[0], id: id++, tier: 5, legendary: true });
  check(fish, 0);
  // A better rod gets the hook down sooner, so there's less time between fights.
  const between = 60 / RODS[day % RODS.length].dropSpeed;
  let line: Swimmer | null = null, until = between;
  for (now = DT; now < dayLength(day); now += DT) {
    for (const f of fish) if (!f.hooked) { swimAlong(f, f.speed * DT, stock.isFavorite(f.tier) && !f.legendary); f.away = offSide(f.x) || f.freeAt > now; }
    if (now >= until) {
      if (line) {
        const caught = line, landed = roll() < 0.5 && state.capacity > 0;
        if (landed) { fish = fish.filter((f) => f !== caught); stock.taken(caught.tier); } else { caught.hooked = false; caught.freeAt = now + 2.5; caught.away = true; }
        line = null;
        until = now + between;
      } else {
        const want = favorites[Math.floor(roll() * favorites.length)];
        line = fish.find((f) => f.tier === want && hookable(f)) ?? null;
        if (line) line.hooked = true;
        until = now + 5;
      }
    }
    const taken = rival.update(DT, fish, favorites);
    if (taken !== null) { const f = fish.find((o) => o.id === taken)!; expect(f.hooked || f.legendary).toBe(false); fish = fish.filter((o) => o !== f); stock.taken(f.tier); }
    for (const a of stock.update(DT, fish)) add(a.tier, a.how === 'fade' ? fadeInSpot({ top: 100, bottom: 300 }, { top: 0, bottom: 270 }, { x: 240, y: 150 }, roll).x : roll() < 0.5 ? -30 : GAME_WIDTH + 30);
    check(fish, now);
  }
}

describe('today\'s favorites never run out', () => {
  it('on 1,000 seeded days, at every rod and boat level, each favorite tier always has 3 to hook', () => {
    const levels = new Set<string>();
    for (let day = 1; day <= 1000; day++) {
      const roll = seeded(day * 6151);
      state.boatLevel = (Math.floor(day / RODS.length) % BOATS.length) + 1;
      state.rodLevel = (day % RODS.length) + 1;
      levels.add(`${state.rodLevel}/${state.boatLevel}`);
      vi.spyOn(Math, 'random').mockImplementation(roll);
      state.day = Math.max(CRAVINGS_UNLOCK_DAY, day);
      state.rollCravings();
      let least = Infinity, most = 0;
      fishDay(state.day, [...state.cravings], roll, (fish) => {
        for (const t of state.cravings) {
          let n = 0, all = 0;
          for (const f of fish) if (f.tier === t && !f.legendary) { all += 1; if (hookable(f)) n += 1; }
          least = Math.min(least, n);
          most = Math.max(most, all - FISH[t].perBand);
        }
      });
      expect(least, `day ${day}`).toBeGreaterThanOrEqual(FAVORITES.min);
      expect(most, `day ${day}: the band overfills`).toBeLessThanOrEqual(FAVORITES.extra + 2);
    }
    expect(levels.size).toBe(RODS.length * BOATS.length);
  }, 60_000);

  it('a fish on the line, one that just broke free, one off to the side and a Legendary don\'t count toward the 3', () => {
    const f = (o: Partial<FishView>): FishView => ({ id: 1, tier: 5, species: 'bluefin-tuna', hooked: false, legendary: false, ...o });
    const stock = new FishStock([1, 5]);
    const shallow = Array.from({ length: 3 }, () => f({ tier: 1 }));
    expect(stock.update(0.01, [...shallow, f({}), f({}), f({})])).toEqual([]);
    for (const out of [{ hooked: true }, { away: true }, { legendary: true }]) {
      expect(new FishStock([1, 5]).update(0.01, [...shallow, f({}), f({}), f(out)])).toEqual([{ tier: 5, how: 'fade' }]);
    }
  });

  it('a new favorite fades in on screen, inside its band, at least 80 px from the hook', () => {
    const roll = seeded(9);
    for (let i = 0; i < 5000; i++) {
      const hook = { x: roll() * GAME_WIDTH, y: 70 + roll() * 1200 }, view = { top: Math.max(0, hook.y - 110), bottom: hook.y + 160 };
      const band = { top: 340, bottom: 540 };
      const p = fadeInSpot(band, view, hook, roll);
      expect(Math.hypot(p.x - hook.x, p.y - hook.y)).toBeGreaterThanOrEqual(80);
      expect(offSide(p.x)).toBe(false);
      expect(p.y).toBeGreaterThanOrEqual(band.top);
      expect(p.y).toBeLessThanOrEqual(band.bottom);
    }
  });

  it('a rival leaves 3 of each favorite tier', () => {
    const rival = new RivalBoat(0, () => 0);
    let fish: FishView[] = Array.from({ length: 9 }, (_, i) => ({ id: i + 1, tier: 1, species: 'sardine', hooked: false, legendary: false }));
    for (let t = 0; t < 600; t += 0.5) { const id = rival.update(0.5, fish, [1]); fish = fish.filter((f) => f.id !== id); }
    expect(fish).toHaveLength(3);
  });
});

describe('one favorite is always easy to reach', () => {
  it('on 1,000 rolls, at least one is Tier 1-3', () => {
    vi.spyOn(Math, 'random').mockImplementation(seeded(77));
    state.day = 20;
    for (let i = 0; i < 1000; i++) {
      state.rollCravings();
      expect(new Set(state.cravings).size).toBe(2);
      expect(Math.min(...state.cravings)).toBeLessThanOrEqual(3);
    }
  });

  it('a saved day with Tiers 4 and 5 keeps the first and rerolls the second, the same way each time it loads', () => {
    const load = () => { localStorage.setItem(SAVE_KEY, JSON.stringify({ ...v10Save, cravings: [4, 5] })); expect(SaveSystem.load()).toBe(true); return [...state.cravings]; };
    const first = load();
    expect(first).toHaveLength(2);
    expect(first).toContain(4);
    expect(first[0]).toBeLessThanOrEqual(3);
    expect(load()).toEqual(first);
  });
});
