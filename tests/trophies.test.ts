// Spec 10, part 2 (docs/specs/10-progression-economy-and-achievements.md): the Fish Journal's trophy shelf.
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import v17Save from './fixtures/save-v17.json';
import v19Save from './fixtures/save-v19.json';
import { secretsIn, stringsIn } from './secretWords';
import { LEGENDARIES, SPECIES } from '../src/config/fishData';
import { REGULARS } from '../src/config/regularsData';
import { TROPHIES, TROPHY_GROUPS, type TrophyId } from '../src/config/trophyData';
import { WEATHER_EVENTS } from '../src/config/weatherData';
import { GameState, emptyActivityDays, state, type SaveData, type ServedPlate } from '../src/state/GameState';
import { SaveSystem, migrate } from '../src/state/SaveSystem';
import { petCat } from '../src/systems/CatCare';
import { recordCatch } from '../src/systems/JournalSystem';
import { pierActivities } from '../src/systems/PierActivities';
import { beginPaidMatch } from '../src/systems/Volleyball';
import { enterCup } from '../src/systems/VolleyballCup';
import { BEFORE_SHELF, checkTrophies, countPet, countToward, countWeather, emptyTrophyCounts, nextTrophy, settleTrophyNight, trophyLine } from '../src/systems/Trophies';

const plate = (accuracy = 1): ServedPlate => ({ tier: 1, species: 'sardine', accuracy, payout: 7, craving: false, doneness: 'Medium', targetDoneness: 'Medium', streak: 0 });
const plates = (n: number, accuracy = 1) => Array.from({ length: n }, () => plate(accuracy));
/** Serve and close one night, the way the Night Summary does. */
function night(s: GameState, n: number, stars: number, accuracy = 0.96): void {
  s.served = plates(n, accuracy);
  settleTrophyNight(s, stars);
  s.advanceDay();
  s.startDay();
}
const nights = (s: GameState, times: number, n = 3, stars = 5) => { for (let i = 0; i < times; i++) night(s, n, stars); };
const land = (s: GameState, ids: string[], n = 1) => { for (const id of ids) s.journal.species[id] = n; };
const load = (d: object): GameState => { const s = new GameState(); s.fromSave(migrate(JSON.parse(JSON.stringify(d)))); return s; };
const packed = (s: GameState, n: number) => { for (let i = 0; i < n; i++) { s.tightPack = true; night(s, 3, 3); } };
const baked = (s: GameState, n: number) => { for (let i = 0; i < n; i++) { s.batchTonight = 'golden'; night(s, 1, 3); } };
const starAt = (s: GameState, at: GameState['tonightLocation'][]) => { for (const loc of at) { s.tonightLocation = loc; night(s, 3, 5); } };
const trending = (s: GameState, count: number) => { s.ledger.trendingTips.count = count; night(s, 3, 3); };
const platterOn = (s: GameState, days: number[]) => { for (const day of days) { s.day = day; s.ledger.platters.count = 1; night(s, 3, 3); } };
const pets = (s: GameState, n: number) => { for (let i = 0; i < n; i++) { s.day = 20 + i; countPet(s); countPet(s); } };

type Play = (s: GameState) => void;
/** What wins each trophy, and what falls one short of it. */
const CASES: Record<TrophyId, [earns: Play, misses: Play]> = {
  'opening-night': [(s) => night(s, 1, 2), (s) => night(s, 0, 2)],
  'clean-plates': [(s) => night(s, 5, 5, 1), (s) => { night(s, 4, 5, 1); s.served = [...plates(4), plate(0.96)]; settleTrophyNight(s, 5); }],
  'five-star': [(s) => night(s, 3, 4.8), (s) => { night(s, 3, 4.7); night(s, 2, 5); }],
  'hat-trick': [(s) => nights(s, 3), (s) => nights(s, 2)],
  'seven-straight': [(s) => nights(s, 7), (s) => { nights(s, 6); night(s, 3, 4.7); nights(s, 6); }],
  'crispy-business': [(s) => { for (let i = 0; i < 25; i++) countToward(s, 'flips'); }, (s) => { for (let i = 0; i < 24; i++) countToward(s, 'flips'); }],
  'packed-tight': [(s) => packed(s, 10), (s) => { packed(s, 9); s.tightPack = true; night(s, 0, 2); nights(s, 3); }],
  'first-keeper': [(s) => land(s, ['sardine']), () => undefined],
  'deep-end': [(s) => { s.journal.caught[5] = 1; }, (s) => { s.journal.caught[4] = 9; }],
  'a-legend': [(s) => land(s, [LEGENDARIES[2].id]), (s) => land(s, ['bluefin-tuna'], 40)],
  'four-legends': [(s) => land(s, LEGENDARIES.map((l) => l.id)), (s) => land(s, LEGENDARIES.slice(1).map((l) => l.id), 5)],
  'golden-tide': [(s) => land(s, SPECIES.slice(0, 5).map((f) => f.id), 30), (s) => { land(s, SPECIES.slice(0, 4).map((f) => f.id), 90); land(s, [SPECIES[4].id], 29); }],
  'rain-or-shine': [(s) => { for (const w of WEATHER_EVENTS) countWeather(s, w.id); }, (s) => { for (const w of WEATHER_EVENTS.slice(1)) { countWeather(s, w.id); countWeather(s, w.id); } }],
  'fair-race': [(s) => { s.rivalRaces.wins = [1, 1, 2, 1]; }, (s) => { s.rivalRaces.wins = [4, 0, 2, 1]; }],
  'on-the-road': [(s) => { s.truckOwned = true; }, (s) => { s.money = 99999; }],
  'golden-hour': [(s) => { s.sushiOwned = true; }, (s) => { s.truckOwned = true; }],
  'three-kitchens': [(s) => starAt(s, ['grill', 'truck', 'sushi']), (s) => starAt(s, ['grill', 'truck', 'truck'])],
  baker: [(s) => baked(s, 10), (s) => { baked(s, 9); s.batchTonight = 'warm'; night(s, 3, 3); }],
  bartender: [(s) => { for (let i = 0; i < 25; i++) countToward(s, 'pours'); }, (s) => { for (let i = 0; i < 24; i++) countToward(s, 'pours'); }],
  'top-of-the-island': [(s) => { s.rivalsPassed = [2, 0, 1, 3]; }, (s) => { s.rivalsPassed = [2, 0, 1]; }],
  'full-set': [(s) => { s.boatLevel = 6; s.rodLevel = 6; s.grillLevel = 3; }, (s) => { s.boatLevel = 6; s.rodLevel = 6; s.grillLevel = 2; }],
  'odd-jobs': [(s) => { for (const k of Object.keys(s.sideActivityDays) as (keyof typeof s.sideActivityDays)[]) s.sideActivityDays[k] = 9; }, (s) => { for (const k of Object.keys(s.sideActivityDays).slice(1) as (keyof typeof s.sideActivityDays)[]) s.sideActivityDays[k] = 9; }],
  'derby-gold': [(s) => { s.derbyBestScore = 1400; }, (s) => { s.derbyBestScore = 1399; }],
  'old-friend': [(s) => pets(s, 10), (s) => pets(s, 9)],
  'family-table': [(s) => { for (const r of REGULARS) s.regulars[r.id] = { points: 18, found: [] }; }, (s) => { REGULARS.forEach((r, i) => { s.regulars[r.id] = { points: i ? 40 : 17, found: [] }; }); }],
  'front-page': [(s) => { trending(s, 4); trending(s, 6); }, (s) => { trending(s, 4); trending(s, 5); }],
  // The first two festivals: the night market on Day 12, the surf festival on Day 20.
  'festival-season': [(s) => platterOn(s, [12, 20]), (s) => { platterOn(s, [12, 12, 13]); s.day = 20; night(s, 5, 3); }],
  'say-cheese': [(s) => { for (let i = 0; i < 10; i++) countToward(s, 'photos'); }, (s) => { for (let i = 0; i < 9; i++) countToward(s, 'photos'); }],
};

let s: GameState;
beforeEach(() => { s = new GameState(); });

describe('the 28 trophies', () => {
  it('are exactly 28, in five groups, with unique ids and names', () => {
    expect(TROPHIES).toHaveLength(28);
    expect(new Set(TROPHIES.map((t) => t.id)).size).toBe(28);
    expect(new Set(TROPHIES.map((t) => t.name)).size).toBe(28);
    expect(TROPHY_GROUPS.map((g) => TROPHIES.filter((t) => t.group === g.id).length)).toEqual([7, 7, 6, 4, 4]);
  });
  it.each(TROPHIES.map((t) => [t.name, t.id] as const))('%s is won when earned, and not one short of it', (_, id) => {
    const [earns, misses] = CASES[id];
    misses(s); checkTrophies(s);
    expect(s.trophies[id], 'one short').toBeUndefined();
    s = new GameState();
    earns(s); checkTrophies(s);
    expect(s.trophies[id], 'earned').toBeGreaterThan(0);
  });
  it('count a fish landed by the Fish Journal, and the cat once a day', () => {
    state.newGame();
    recordCatch('bluefin-tuna', { weightKg: 90 });
    checkTrophies(state);
    expect(Object.keys(state.trophies)).toEqual(['first-keeper', 'deep-end']);
    expect(petCat(state)).toBeGreaterThan(0);
    expect(petCat(state)).toBe(0);
  });
  it('are given once, keep their first day and pay nothing', () => {
    s.day = 9; s.truckOwned = true;
    const money = s.money, earned = s.totalEarned;
    expect(checkTrophies(s).map((t) => t.id)).toEqual(['on-the-road']);
    s.day = 14;
    expect(checkTrophies(s)).toEqual([]);
    expect(s.trophies).toEqual({ 'on-the-road': 9 });
    for (const [earns] of Object.values(CASES)) { const run = new GameState(); earns(run); checkTrophies(run); expect(run.money).toBe(new GameState().money); }
    expect([s.money, s.totalEarned, s.ledger.milestoneBounties]).toEqual([money, earned, []]);
  });
  it('stay won when their streak ends', () => {
    nights(s, 3); night(s, 3, 2); checkTrophies(s);
    expect([s.starStreak, s.bestStarStreak, s.trophies['hat-trick']]).toEqual([0, 3, 3]);
  });
  it('say nothing about what else the game holds', () => {
    const text = [...stringsIn(TROPHIES), ...stringsIn(TROPHY_GROUPS), ...TROPHIES.map((t) => trophyLine(s, t)), BEFORE_SHELF, ...stringsIn(emptyTrophyCounts())].join('\n');
    expect(secretsIn(text)).toEqual([]);
    expect(text).not.toMatch(/golden years|secret|hidden|\bending\b|\?\?\?/i);
  });
  it('"Odd jobs" covers exactly the Pier Activities sheet', () => {
    // ROOT CAUSE when this fails: a side game is on the sheet without its last day in SideActivityDays, or the other way round.
    // FIX: give the game a day in SideActivityDays, stamp it with beginDaily(), and name it in its pierActivities() entry.
    expect(pierActivities().map((a) => a.game).sort()).toEqual(Object.keys(emptyActivityDays()).sort());
  });
});

describe('a go at volleyball', () => {
  it('counts for "Odd jobs", as a match or as a tournament', () => {
    const match = new GameState(), cup = new GameState();
    match.day = 11;
    cup.day = 15;
    expect([beginPaidMatch(match), !!enterCup(cup)]).toEqual([true, true]);
    expect([match.sideActivityDays.volleyballDay, cup.sideActivityDays.volleyballDay]).toEqual([11, 15]);
  });
});

describe('five-star nights', () => {
  it('count from 4.8 with 3 plates, reset below it, and skip a night of fewer than 3', () => {
    night(s, 3, 4.8); expect(s.starStreak).toBe(1);
    night(s, 2, 5); expect(s.starStreak).toBe(1);
    night(s, 2, 1.5); expect(s.starStreak).toBe(1);
    night(s, 0, 2); expect(s.starStreak).toBe(1);
    night(s, 8, 5); expect(s.starStreak).toBe(2);
    night(s, 3, 4.7); expect(s.starStreak).toBe(0);
    expect(s.bestStarStreak).toBe(2);
  });
  it('go by the stars on the screen', () => {
    night(s, 3, 4.76); expect(s.starStreak).toBe(1);
    night(s, 3, 4.74); expect(s.starStreak).toBe(0);
  });
  it('need 3 plates to star a location', () => {
    night(s, 2, 5); expect(s.trophyCounts.starred).toEqual([]);
    night(s, 3, 5); night(s, 3, 5); expect(s.trophyCounts.starred).toEqual(['grill']);
  });
});

describe('what a plaque says', () => {
  const line = (id: TrophyId) => trophyLine(s, TROPHIES.find((t) => t.id === id)!);
  it('is progress on bare wood and the day on brass', () => {
    nights(s, 3); checkTrophies(s);
    expect(line('seven-straight')).toBe('3 of 7');
    expect(line('hat-trick')).toBe('Day 3');
    expect(line('derby-gold')).toBe('Not yet');
    s.trophies['derby-gold'] = 0;
    expect(line('derby-gold')).toBe('Before the shelf');
  });
  it('never counts past the goal, even for a trophy about to be won', () => {
    s.trophyCounts.flips = 400;
    expect(line('crispy-business')).toBe('25 of 25');
  });
});

describe('notes', () => {
  it('won during a fight or a flip wait for the Night Summary, then come one at a time', () => {
    recordInto(s); countToward(s, 'flips');
    for (let i = 0; i < 24; i++) countToward(s, 'flips');
    checkTrophies(s);
    expect(s.trophyCounts.waiting).toEqual(['crispy-business', 'first-keeper']);
    night(s, 3, 5);
    expect([nextTrophy(s)?.id, nextTrophy(s)?.id, nextTrophy(s)?.id, nextTrophy(s)?.id, nextTrophy(s)]).toEqual(['crispy-business', 'first-keeper', 'opening-night', 'five-star', null]);
  });
  it('are only ever shown from the Night Summary', () => {
    for (const scene of ['Fishing', 'Cooking', 'FoodTruck', 'Sushi', 'UpgradeShop', 'FishJournal']) expect(readFileSync(`src/scenes/${scene}Scene.ts`, 'utf8'), scene).not.toContain('showTrophies(');
    expect(readFileSync('src/scenes/NightSummaryScene.ts', 'utf8')).toContain('showTrophies(this)');
  });
  it('still waiting when the game is closed are kept by the save', () => {
    s.truckOwned = true; checkTrophies(s);
    expect(nextTrophy(load(s.toSave()))?.id).toBe('on-the-road');
  });
});
const recordInto = (g: GameState) => land(g, ['sardine']);

describe('saves', () => {
  it('from before the shelf get what they prove, in one note, on the first load only', () => {
    const old = { ...v17Save, rivalsPassed: [0, 1, 2, 3] }, first = load(old);
    expect(Object.keys(first.trophies).sort()).toEqual(['a-legend', 'derby-gold', 'first-keeper', 'golden-hour', 'on-the-road', 'opening-night', 'top-of-the-island']);
    expect(Object.values(first.trophies).every((d) => d === 0)).toBe(true);
    expect([first.trophyNote, first.trophyCounts.waiting, first.money, first.day]).toEqual([7, [], v17Save.money, v17Save.day]);
    const second = load(first.toSave());
    expect([second.trophyNote, second.trophies]).toEqual([0, first.trophies]);
    expect(checkTrophies(second)).toEqual([]);
  });
  it('v19 keeps its progress and its volleyball, which counts toward "Odd jobs"', () => {
    expect(v19Save.version).toBe(19);
    s = load(v19Save);
    for (const k of ['day', 'money', 'boatLevel', 'rodLevel', 'grillLevel', 'rating', 'totalEarned', 'volleyball'] as const) expect(s[k], k).toEqual(v19Save[k]);
    expect(s.sideActivityDays).toEqual({ ...v19Save.sideActivityDays, volleyballDay: 15 });
  });
  it('with nothing to prove say nothing', () => {
    expect(load({ version: 12, day: 1, money: 60, boatLevel: 1, rodLevel: 1 }).trophyNote).toBe(0);
    state.newGame();
    expect([state.trophyNote, state.trophies]).toEqual([0, {}]);
  });
  it('looked at from the title leave the running game alone', () => {
    localStorage.clear();
    s = load(v17Save);
    expect(SaveSystem.peek()).toBeNull();
  });
  it('round trip', () => {
    s.day = 40; s.trophies = { baker: 12, 'first-keeper': 0 }; s.starStreak = 2; s.bestStarStreak = 5;
    s.trophyCounts = { flips: 9, packedNights: 4, goldenBatches: 10, cleanNights: 1, pours: 3, petDays: 6, lastPetDay: 39, weather: ['fog', 'squall'], starred: ['grill', 'sushi'], trending: 8, platters: { market: 2, surf: 0 }, photos: 7, waiting: ['baker'] };
    const back = load(s.toSave());
    expect([back.trophies, back.trophyCounts, back.starStreak, back.bestStarStreak]).toEqual([s.trophies, s.trophyCounts, 2, 5]);
  });
  it('with broken values load clamped', () => {
    const bad = {
      ...v17Save, version: 20, trophies: { baker: 'x', bartender: -4, 'odd-jobs': 900, 'say-cheese': 7.8, nonsense: 3 }, starStreak: 1e9, bestStarStreak: -3,
      trophyCounts: { flips: -2, packedNights: 1e9, goldenBatches: 'many', pours: 2.9, petDays: NaN, lastPetDay: 999, weather: ['fog', 'fog', 'locusts', 4], starred: 'grill', trending: 1e300, platters: null, photos: '6', waiting: ['baker', 'baker', 'on-the-road', 'nonsense'] },
    } as unknown as SaveData;
    const g = load(bad);
    expect(g.trophies).toEqual({ baker: 0, bartender: 0, 'odd-jobs': 41, 'say-cheese': 7 });
    expect(g.trophyCounts).toEqual({ ...emptyTrophyCounts(), packedNights: 41, pours: 2, lastPetDay: 41, weather: ['fog'], trending: Number.MAX_SAFE_INTEGER, photos: 6, waiting: ['baker'] });
    expect([g.starStreak, g.bestStarStreak]).toEqual([41, 41]);
    for (const junk of [null, 'x', [], 5]) {
      const h = load({ ...v17Save, version: 20, trophies: junk, trophyCounts: junk, starStreak: junk, bestStarStreak: junk });
      expect(h.trophyCounts).toEqual(emptyTrophyCounts());
      expect(h.trophyNote).toBeGreaterThan(0);
    }
  });
});
