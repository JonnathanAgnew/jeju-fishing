// Spec 02 (docs/specs/02-weather-and-rivals.md): rival boats racing you for the same school.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import v9Save from './fixtures/save-v9.json';
import { FISH, FISH_TIERS, LEGENDARIES, speciesOfTier, type FishTier } from '../src/config/fishData';
import { DAY_LENGTH_SECONDS, SAVE_KEY } from '../src/config/gameConfig';
import { RIVAL_BOATS, RIVAL_RACE } from '../src/config/rivalBoatData';
import { RIVALS } from '../src/config/rivalData';
import { state } from '../src/state/GameState';
import { SaveSystem } from '../src/state/SaveSystem';
import { leaderboardIndex, raceOnDay, RivalBoat, settleRace, type FishView } from '../src/systems/RivalBoat';
import { seeded } from '../src/systems/Weather';

const DT = 1 / 30;
const BEST = RIVAL_BOATS.length - 1;

/** A full sea at the start of a day, by band, with ids. */
function sea(withLegendary = false): FishView[] {
  let id = 1;
  const out: FishView[] = [];
  for (const tier of FISH_TIERS) {
    const kinds = speciesOfTier(tier);
    for (let i = 0; i < FISH[tier].perBand; i++) out.push({ id: id++, tier, species: kinds[i % kinds.length].id, hooked: false, legendary: false });
  }
  if (withLegendary) out.push({ id: id++, tier: 5, species: LEGENDARIES[0].id, hooked: false, legendary: true });
  return out;
}
/** Fish the player could still catch, by band: not hooked and not a Legendary. */
const bandCounts = (fish: FishView[]) => FISH_TIERS.map((t) => fish.filter((f) => f.tier === t && !f.hooked && !f.legendary).length);

beforeEach(() => { localStorage.clear(); state.newGame(); });
afterEach(() => { vi.restoreAllMocks(); });

describe('race days', () => {
  it('rivals come on Days 8, 11, 14 and 17 in the listed order, and never on other days', () => {
    expect([8, 11, 14, 17].map(raceOnDay)).toEqual([0, 1, 2, 3]);
    expect(RIVAL_BOATS.map((r) => r.name)).toEqual(['Udo Peanut Fish Shack', 'Seongsan Sunrise Grill', 'Halla Hoe Hut', 'Grandma Kim Haenyeo Kitchen']);
    expect(raceOnDay(20)).toBe(0);
    for (let d = 1; d <= 60; d++) {
      const race = d >= 8 && (d - 8) % 3 === 0;
      expect(raceOnDay(d) !== null).toBe(race);
    }
    for (let i = 0; i < RIVAL_BOATS.length; i++) expect(RIVALS[leaderboardIndex(i)].name).toBe(RIVAL_BOATS[i].name);
  });
});

describe('fishing against a rival', () => {
  it('catches on its own clock, only in the tiers it can handle', () => {
    RIVAL_BOATS.forEach((def, race) => {
      const rival = new RivalBoat(race, seeded(race + 1));
      let fish = sea(), catches = 0;
      for (let t = 0; t < DAY_LENGTH_SECONDS; t += DT) {
        const id = rival.update(DT, fish);
        if (id === null) continue;
        const f = fish.find((o) => o.id === id)!;
        expect(f.tier).toBeGreaterThanOrEqual(def.tiers[0]);
        expect(f.tier).toBeLessThanOrEqual(def.tiers[1]);
        fish = fish.filter((o) => o !== f);
        fish.push({ ...f, id: f.id + 1000 * (catches + 1) }); // a new one swims in, as in the scene
        catches += 1;
      }
      // One every catchEvery seconds; the last can fall a frame past the end of the day.
      const most = Math.floor(DAY_LENGTH_SECONDS / def.catchEvery);
      expect(catches).toBeGreaterThanOrEqual(most - 1);
      expect(catches).toBeLessThanOrEqual(most);
    });
  });

  it('never catches a fish hooked by the player, or a Legendary, across 1,000 seeded days', () => {
    for (let day = 1; day <= 1000; day++) {
      const roll = seeded(day * 7919);
      const rival = RivalBoat.forDay(day, day % RIVAL_BOATS.length);
      let fish = sea(true);
      for (let t = 0; t < DAY_LENGTH_SECONDS; t += 0.25) {
        // The player hooks and lets go of fish at random, often the very one the rival is after.
        for (const f of fish) if (roll() < 0.03 || (f.id === rival.target && roll() < 0.2)) f.hooked = !f.hooked;
        const id = rival.update(0.25, fish);
        if (id === null) continue;
        const f = fish.find((o) => o.id === id)!;
        expect(f.hooked).toBe(false);
        expect(f.legendary).toBe(false);
        fish = fish.filter((o) => o !== f);
      }
    }
  });

  it('every band keeps at least 2 fish after a full 90 seconds with the best rival', () => {
    const rival = new RivalBoat(BEST, seeded(5));
    let fish = sea(true);
    // One fish in each of its bands is on the player's line all day: it doesn't count toward what must be left.
    for (const t of [3, 4, 5]) fish.find((f) => f.tier === t && !f.legendary)!.hooked = true;
    for (let t = 0; t < DAY_LENGTH_SECONDS; t += DT) {
      const id = rival.update(DT, fish);
      if (id !== null) fish = fish.filter((o) => o.id !== id);
      for (const n of bandCounts(fish)) expect(n).toBeGreaterThanOrEqual(RIVAL_RACE.minPerBand);
    }
    expect(rival.landed.length).toBeGreaterThan(0);
  });

  it('only lands a fish it has been after for its whole catch time, so the marker always shows it first', () => {
    for (let race = 0; race < RIVAL_BOATS.length; race++) {
      const rival = new RivalBoat(race, seeded(race + 11));
      let fish = sea().filter((f) => f.tier > RIVAL_BOATS[race].tiers[1]); // nothing it may take
      for (let t = 0; t < 30; t += DT) expect(rival.update(DT, fish)).toBeNull();
      fish = sea(); // now its bands fill up
      let since = 0, last: number | null = null;
      for (let t = 0; t < DAY_LENGTH_SECONDS; t += DT) {
        const id = rival.update(DT, fish);
        if (rival.target !== last && id === null) { last = rival.target; since = 0; }
        since += DT;
        if (id === null) continue;
        expect(id).toBe(last);
        expect(since).toBeGreaterThanOrEqual(RIVAL_BOATS[race].catchEvery - DT);
        fish = fish.filter((o) => o.id !== id);
        last = null;
      }
    }
  });

  it('counts what it landed at list price', () => {
    const rival = new RivalBoat(0, () => 0);
    const fish: FishView[] = [{ id: 1, tier: 1, species: 'sardine', hooked: false, legendary: false }, ...sea().slice(0, 6).map((f) => ({ ...f, id: f.id + 10 }))];
    let got: number | null = null;
    for (let t = 0; t <= RIVAL_BOATS[0].catchEvery + DT && got === null; t += DT) got = rival.update(DT, fish);
    expect(got).not.toBeNull();
    expect(rival.value).toBeGreaterThan(0);
  });
});

describe('the race result', () => {
  it('a win pays once, even if the day\'s end runs twice', () => {
    state.day = 14;
    const money = state.money;
    const first = settleRace(state, 2, 200, 120);
    const again = settleRace(state, 2, 200, 120);
    expect(first).toEqual({ won: true, prize: RIVAL_BOATS[2].prize });
    expect(again.prize).toBe(0);
    expect(state.money).toBe(money + RIVAL_BOATS[2].prize);
    expect(state.rivalRaces.wins).toEqual([0, 0, 1, 0]);
    expect(state.ledger.milestoneBounties.filter((b) => b.cash === RIVAL_BOATS[2].prize)).toHaveLength(1);
  });

  it('a loss changes neither money nor rating', () => {
    state.day = 11;
    const before = JSON.stringify([state.money, state.totalEarned, state.rating, state.rivalRatings, state.rivalRaces, state.ledger]);
    expect(settleRace(state, 1, 50, 50)).toEqual({ won: false, prize: 0 });
    expect(settleRace(state, 1, 10, 90)).toEqual({ won: false, prize: 0 });
    expect(JSON.stringify([state.money, state.totalEarned, state.rating, state.rivalRatings, state.rivalRaces, state.ledger])).toBe(before);
  });

  it('a win stops that rival\'s rating rising that night', () => {
    state.day = 17;
    settleRace(state, 3, 400, 100);
    const beaten = leaderboardIndex(3);
    const before = [...state.rivalRatings];
    vi.spyOn(Math, 'random').mockReturnValue(0.999); // every rival would drift up
    state.advanceDay();
    state.rivalRatings.forEach((r, i) => (i === beaten ? expect(r).toBeLessThanOrEqual(before[i]) : expect(r).toBeGreaterThan(before[i])));
  });
});

describe('saves', () => {
  it('a save from the version before loads with its progress intact and no races won', () => {
    localStorage.setItem(SAVE_KEY, JSON.stringify(v9Save));
    expect(SaveSystem.load()).toBe(true);
    expect([state.day, state.money, state.boatLevel, state.rodLevel, state.grillLevel]).toEqual([v9Save.day, v9Save.money, v9Save.boatLevel, v9Save.rodLevel, v9Save.grillLevel]);
    expect([state.truckOwned, state.tonightLocation, state.shrimpStock, state.hasSmoothieStation]).toEqual([true, 'truck', 4, true]);
    expect(state.rivalRaces).toEqual({ wins: [0, 0, 0, 0], lastDay: 0 });
  });

  it('race wins survive a save and load, and broken values are clamped', () => {
    state.day = 20;
    settleRace(state, 0, 100, 10);
    SaveSystem.save();
    state.newGame();
    expect(SaveSystem.load()).toBe(true);
    expect(state.rivalRaces).toEqual({ wins: [1, 0, 0, 0], lastDay: 20 });
    localStorage.setItem(SAVE_KEY, JSON.stringify({ ...v9Save, version: 10, rivalRaces: { wins: [-3, 'x', 2.7], lastDay: 9999 } }));
    expect(SaveSystem.load()).toBe(true);
    expect(state.rivalRaces).toEqual({ wins: [0, 0, 2, 0], lastDay: v9Save.day });
  });
});

describe('fish tiers used above', () => {
  it('has fish in every band the rivals fish', () => {
    for (const def of RIVAL_BOATS) for (let t = def.tiers[0]; t <= def.tiers[1]; t++) expect(FISH[t as FishTier].perBand).toBeGreaterThan(RIVAL_RACE.minPerBand);
  });
});
