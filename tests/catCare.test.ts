// Spec 09c: caring for the cat, the bond, and what a happy cat is worth. Skipping him never costs anything.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import saveBefore from './fixtures/save-v15.json';
import { BOND_RANKS, CARE_POINTS, GIFT, LUCKY_TIER, MOODS, SHELLS, TREAT, YARN, type CatMood } from '../src/config/catCareData';
import { DEFAULT_CAT, EXPRESSIONS } from '../src/config/catCosmeticsData';
import { FISH_TIERS, LEGENDARY, rollSpecies, speciesOfTier } from '../src/config/fishData';
import { SAVE_KEY } from '../src/config/gameConfig';
import { state } from '../src/state/GameState';
import { SaveSystem } from '../src/state/SaveSystem';
import {
  admired, buyTreat, buyYarn, careToday, catTip, collarOn, feedFish, feedTreat, leansOnYou, legendaryToday, luckyTier, mealFor, mood, moodPerks, morningGift, petCat,
  playedWithCat, rank, setCollar, snackFish, takeGift, trotsOver,
} from '../src/systems/CatCare';
import { FoodTruckNight } from '../src/systems/FoodTruck';
import { FishStock } from '../src/systems/FishStock';
import { platePay, receiptPieces } from '../src/systems/RatingSystem';
import { seeded } from '../src/systems/Weather';

const reload = () => { SaveSystem.save(); state.newGame(); expect(SaveSystem.load()).toBe(true); };
const load = (save: unknown) => { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); expect(SaveSystem.load()).toBe(true); };
/** Look after him until today's mood is `m`. */
const cheer = (m: CatMood) => {
  if (m === 'content') return;
  state.catCare.treats = 9;
  feedTreat(state);
  if (m === 'overjoyed') playedWithCat(state);
};
const PERKED: CatMood[] = ['content', 'happy', 'overjoyed'];

beforeEach(() => { localStorage.clear(); state.newGame(); state.money = 500; });

describe('treats and fish', () => {
  it('a treat costs $3, and the 10th is neither sold nor charged for', () => {
    expect(state.catCare.treats).toBe(TREAT.start);
    for (let have = 4; have <= 9; have++) { expect(buyTreat(state)).toBe(true); expect(state.catCare.treats).toBe(have); }
    expect(state.money).toBe(500 - 6 * 3);
    expect(buyTreat(state)).toBe(false);
    expect([state.catCare.treats, state.money]).toEqual([9, 500 - 6 * 3]);
  });

  it('a treat needs $3', () => {
    state.money = 2;
    expect(buyTreat(state)).toBe(false);
    expect([state.catCare.treats, state.money]).toEqual([3, 2]);
  });

  it('a Tier 1 fish in the bowl leaves the catch and gives 3 points; a Tier 2 fish is refused', () => {
    const small = state.addCatch('sardine'), big = state.addCatch('red-tilefish');
    expect(snackFish(state)).toEqual([small]);
    expect(feedFish(state, big.id)).toBeNull();
    expect([state.caught, state.catCare.bond]).toEqual([[small, big], 0]);
    expect(feedFish(state, small.id)).toBeTruthy();
    expect([state.caught, state.catCare.bond]).toEqual([[big], 3]);
  });

  it('fish promised to tonight\'s guests are refused, and leftovers after closing are not', () => {
    const f = state.addCatch('sardine');
    state.cooler = [f];
    expect(snackFish(state)).toEqual([]);
    expect(feedFish(state, f.id)).toBeNull();
    expect(state.cooler).toEqual([f]);
    state.caught = []; // closing up
    expect(snackFish(state)).toEqual([f]);
    expect(feedFish(state, f.id)).toBeTruthy();
    expect([state.cooler, state.catCare.bond]).toEqual([[], 3]);
  });

  it('a second meal, play or petting on the same day uses nothing up and adds no points', () => {
    const f = state.addCatch('sardine');
    feedTreat(state); playedWithCat(state); petCat(state);
    const after = [state.catCare.treats, state.catCare.bond];
    expect(after).toEqual([2, CARE_POINTS.treat + CARE_POINTS.play + CARE_POINTS.pet]);
    expect(feedTreat(state)).toBeNull();
    expect(feedFish(state, f.id)).toBeNull();
    playedWithCat(state); petCat(state);
    expect([state.catCare.treats, state.catCare.bond]).toEqual(after);
    expect(state.caught).toEqual([f]);
    reload();
    expect(feedTreat(state)).toBeNull();
    expect(state.catCare.bond).toBe(after[1]);
  });

  it('every meal asks for hearts and one purr, whoever serves it', () => {
    const meals = [];
    meals.push(feedTreat(state));
    state.day += 1;
    meals.push(feedFish(state, state.addCatch('sardine').id));
    state.day += 1; state.caught = []; state.cooler = [{ id: 900, tier: 1, species: 'anchovy' }];
    meals.push(feedFish(state, 900));
    for (const m of meals) expect(m).toMatchObject({ hearts: true, purrs: 1 });
  });

  it.each(EXPRESSIONS.map((e, i) => [e.name, i] as const))('eating shows Big Eyes, then Happy, then %s again', (_, expression) => {
    const look = { ...DEFAULT_CAT, expression }, faces: number[] = [];
    for (let t = 0; t < 8; t += 0.1) { const f = mealFor(look, t).expression; if (faces.at(-1) !== f) faces.push(f); }
    const big = EXPRESSIONS.findIndex((e) => e.id === 'big-eyes'), happy = EXPRESSIONS.findIndex((e) => e.id === 'happy');
    expect(faces).toEqual(expression === happy ? [big, happy] : [big, happy, expression]);
    let happyFor = 0;
    for (let t = 0; t < 12; t += 0.01) if (mealFor({ ...look, expression: 0 }, t).expression === happy) happyFor += 0.01;
    expect(happyFor).toBeCloseTo(4, 1);
  });
});

describe('mood', () => {
  it('food makes him Happy, food and play Overjoyed, petting with play only Happy', () => {
    expect(mood(state)).toBe('content');
    petCat(state); expect(mood(state)).toBe('happy');
    playedWithCat(state); expect(mood(state)).toBe('happy');
    feedTreat(state); expect(mood(state)).toBe('overjoyed');
    state.day += 1;
    feedTreat(state); expect(mood(state)).toBe('happy');
  });

  it('holds through the next night and a reload, then is Content again at the Harbor', () => {
    cheer('overjoyed');
    reload();
    expect(mood(state)).toBe('overjoyed');
    state.startDay();
    state.resetNightLedger();
    expect(mood(state)).toBe('overjoyed');
    state.advanceDay();
    expect(mood(state)).toBe('content');
    expect(careToday(state)).toEqual({ day: state.day, food: false, play: false, pet: false });
  });
});

describe('bond', () => {
  it('ranks start at exactly 0, 8, 25, 50 and 90 points', () => {
    const at = (bond: number) => { state.catCare.bond = bond; return rank(state); };
    expect([0, 7, 8, 24, 25, 49, 50, 89, 90, 9999].map(at)).toEqual([1, 1, 2, 2, 3, 3, 4, 4, 5, 5]);
    expect(BOND_RANKS.map((r) => r.name)).toEqual(['Curious', 'Friendly', 'Close', 'Best friends', 'Family']);
  });

  it('200 days without care never lower it', () => {
    state.catCare.bond = 57;
    for (let i = 0; i < 200; i++) { morningGift(state); state.startDay(); state.advanceDay(); expect(state.catCare.bond).toBe(57); }
  });

  it('the collar comes at Family, and its switch survives a reload', () => {
    state.catCare.bond = 89;
    expect(collarOn(state)).toBe(false);
    setCollar(state, true);
    expect(collarOn(state)).toBe(false);
    state.catCare.bond = 90;
    expect(collarOn(state)).toBe(true);
    setCollar(state, false);
    reload();
    expect([collarOn(state), rank(state)]).toEqual([false, 5]);
    setCollar(state, true);
    reload();
    expect(collarOn(state)).toBe(true);
  });
});

describe('what a rank brings', () => {
  it('trots over from Friendly and leans from Best friends', () => {
    const at = (bond: number) => { state.catCare.bond = bond; return [trotsOver(state), leansOnYou(state)]; };
    expect([at(7), at(8), at(49), at(50)]).toEqual([[false, false], [true, false], [true, false], [true, true]]);
  });
});

describe('without any care', () => {
  it('30 seeded days have the same fish, Legendaries, guests and pay as a game without him', () => {
    const plainRoll = (tier: (typeof FISH_TIERS)[number], rng: () => number) => {
      const pool = speciesOfTier(tier);
      let r = rng() * pool.reduce((a, s) => a + s.weight, 0);
      return pool.find((s) => (r -= s.weight) <= 0)?.id ?? pool[pool.length - 1].id;
    };
    const run = (withCat: boolean) => {
      state.newGame();
      const rng = seeded(4242), log: unknown[] = [];
      for (let i = 0; i < 30; i++) {
        if (withCat) { const gift = morningGift(state); expect(gift).toBeNull(); expect(takeGift(state)).toBeNull(); }
        const perks = moodPerks(state), stock = withCat ? new FishStock([1, 3], { tier: luckyTier(state.rodLevel), extra: perks.extraFish }) : new FishStock([1, 3]);
        for (const t of FISH_TIERS) for (let n = 0; n < stock.size(t); n++) log.push(withCat ? rollSpecies(t, perks.rareWeight, rng).id : plainRoll(t, rng));
        log.push(withCat ? legendaryToday(state.day, perks.legendary, rng) : state.day >= LEGENDARY.minDay && rng() < LEGENDARY.chance);
        state.cooler = FISH_TIERS.slice(0, 4).map((t) => state.addCatch(rollSpecies(t, 1, rng).id));
        state.served = [];
        const night = new FoodTruckNight(state, rng);
        for (let g = night.seatNext(0); g; g = night.seatNext(0)) {
          night.fill(0); night.sauce(0, g.order.sauce); night.garnish(0, rng() < 0.5 ? g.order.garnish : 'None');
          const p = night.serve(0, { tightPack: false, smoothie: rng() < 0.5, rng })!;
          log.push(g.name, g.order.sauce, withCat ? p.total : p.pay + p.smoothie + p.bread + p.fog + p.platter + p.trending + p.regular);
        }
        state.day += 1;
      }
      return log;
    };
    expect(run(true)).toEqual(run(false));
    expect(state.money).toBe(new (state.constructor as new () => typeof state)().money);
  });
});

describe('lucky charm', () => {
  it('adds exactly 0, 1 or 2 fish of the tier each rod lands in comfort', () => {
    expect([1, 2, 3, 4, 5, 6].map(luckyTier)).toEqual([2, 3, 3, 4, 4, 5]);
    expect(LUCKY_TIER).toHaveLength(6);
    const plain = new FishStock([2]);
    for (const [i, m] of PERKED.entries()) for (let rod = 1; rod <= 6; rod++) {
      const stock = new FishStock([2], { tier: luckyTier(rod), extra: MOODS[m].extraFish });
      expect(FISH_TIERS.map((t) => stock.size(t) - plain.size(t))).toEqual(FISH_TIERS.map((t) => (t === luckyTier(rod) ? i : 0)));
    }
  });

  it('Legendaries come at 15%, 17% and 20%, in Golden Retirement at 30%, 32% and 35%, and never before Day 10', () => {
    const rng = seeded(99);
    for (const [m, share, retired] of [['content', 15, 30], ['happy', 17, 32], ['overjoyed', 20, 35]] as const) {
      for (const [base, want] of [[undefined, share], [0.3, retired]] as const) {
        let n = 0;
        for (let i = 0; i < 100_000; i++) if (legendaryToday(10, MOODS[m].legendary, rng, base)) n++;
        expect(Math.abs(n / 1000 - want)).toBeLessThan(0.5);
      }
      for (let i = 0; i < 2000; i++) expect(legendaryToday(9, MOODS[m].legendary, rng)).toBe(false);
    }
  });

  it('each tier\'s rarest species, ties included, get 1.15 and 1.3 times their weight, and the others keep theirs', () => {
    for (const tier of FISH_TIERS) for (const charm of [1, 1.15, 1.3]) {
      const pool = speciesOfTier(tier), low = Math.min(...pool.map((s) => s.weight)), weights = pool.map((s) => s.weight * (s.weight === low ? charm : 1));
      if (tier === 5) expect(pool.filter((s) => s.weight === low)).toHaveLength(2);
      const total = weights.reduce((a, b) => a + b, 0), N = 5000, seen = new Map<string, number>();
      for (let i = 0; i < N; i++) { const id = rollSpecies(tier, charm, () => (i + 0.5) / N).id; seen.set(id, (seen.get(id) ?? 0) + 1); }
      pool.forEach((s, i) => expect(Math.abs((seen.get(s.id) ?? 0) / N - weights[i] / total)).toBeLessThan(0.001));
    }
  });
});

describe('Cat Charm', () => {
  const admirer = () => { for (let n = 0; n < 200; n++) if (admired(state, n)) return n; throw new Error('nobody admired him'); };

  it('an admirer tips $2 at Curious and $6 at Family, and nothing on an unpaid plate', () => {
    cheer('overjoyed');
    const n = admirer();
    state.catCare.bond = 4;
    expect(catTip(state, 50, n)).toBe(2);
    state.catCare.bond = 90;
    expect(catTip(state, 50, n)).toBe(6);
    expect(catTip(state, 0, n)).toBe(0);
  });

  it('comes after every multiplier: a $132 plate totals $138 at Family, and the receipt adds up', () => {
    cheer('overjoyed');
    state.catCare.bond = 90;
    const plate = { list: 60, acc: 1, burnt: false, tightPack: false }, { base, pay, streakBonus, flipTip } = platePay({ species: 'grouper', listPrice: 60, acc: 1, craving: true, streak: 2, tightPack: false, crispy: false });
    expect(pay).toBe(132);
    const cat = catTip(state, pay, admirer());
    expect(pay + cat).toBe(138);
    state.resetNightLedger();
    state.ledgerPlate({ species: 'grouper', ...receiptPieces({ ...plate, base, pay, streakBonus, flipTip }), cat, perfect: true, missed: false });
    const L = state.ledger;
    expect(L.catTips).toEqual({ count: 1, tipEarned: 6 });
    expect(L.fishSold[0].baseEarned + L.accuracyAdjust + L.cravingBonus + L.perfectTips[0].tipEarned + L.tightPackBonus + L.catTips.tipEarned).toBe(138);
  });

  it('1 in 4 paid guests admires a Happy cat, 1 in 2 an Overjoyed one, none a Content one, and a reload changes nobody', () => {
    for (const [m, want] of [['content', 0], ['happy', 25], ['overjoyed', 50]] as const) {
      let n = 0;
      for (let day = 1; day <= 10_000; day++) {
        state.day = day;
        state.catCare.today = { day, food: m !== 'content', play: m === 'overjoyed', pet: false };
        for (let g = 0; g < 5; g++) if (admired(state, g)) n++;
      }
      expect(Math.abs(n / 500 - want)).toBeLessThan(want ? 2 : 0.0001);
    }
    const seen = Array.from({ length: 30 }, (_, g) => admired(state, g));
    reload();
    expect(Array.from({ length: 30 }, (_, g) => admired(state, g))).toEqual(seen);
  });
});

describe('morning gifts', () => {
  /** One morning in mood `m`. */
  const morning = (day: number, m: CatMood) => {
    state.day = day;
    state.catCare.today = { day, food: m !== 'content', play: m === 'overjoyed', pet: false };
    return morningGift(state);
  };

  it('come 15% and 35% of the time, and never when Content', () => {
    for (const [m, want] of [['content', 0], ['happy', 15], ['overjoyed', 35]] as const) {
      let n = 0;
      for (let day = 1; day <= 10_000; day++) { state.catCare.dry = 0; if (morning(day, m)) n++; }
      expect(Math.abs(n / 100 - want)).toBeLessThan(want ? 2 : 0.0001);
    }
  });

  it('the fifth Overjoyed morning after four empty ones always has one', () => {
    let owed = 0;
    for (let day = 1; day <= 3000; day++) {
      const due = state.catCare.dry >= GIFT.owedAfter, g = morning(day, 'overjoyed');
      if (due) { owed++; expect(g).not.toBeNull(); }
      if (g) expect(state.catCare.dry).toBe(0);
    }
    expect(owed).toBeGreaterThan(50);
    state.catCare.dry = 4;
    morning(4000, 'happy');
    expect(state.catCare.dry).toBe(0);
  });

  it('comes as a shell, a treat or cash, 50, 30 and 20% of the time', () => {
    const seen = { shell: 0, treat: 0, cash: 0 };
    let n = 0;
    for (let day = 1; n < 5000; day++) { const g = morning(day, 'overjoyed'); if (g) { seen[g.kind]++; n++; } }
    for (const [k, share] of Object.entries(GIFT.odds)) expect(Math.abs(seen[k as keyof typeof seen] / n - share)).toBeLessThan(0.03);
  });

  /** The first morning that brings `kind`. */
  const until = (kind: string) => { for (let day = state.day + 1; ; day++) { const g = morning(day, 'overjoyed'); if (g?.kind === kind) return g; } };

  it('is given once, even after a reload or a skipped scene', () => {
    const g = until('cash'), was = state.money;
    expect(takeGift(state)).toEqual(g);
    expect(state.money).toBe(was + g.cash);
    expect(takeGift(state)).toBeNull();
    reload();
    expect(morningGift(state)).toMatchObject({ kind: 'cash', given: true });
    expect(takeGift(state)).toBeNull();
    expect(state.money).toBe(was + g.cash);
  });

  it('a gift not yet opened survives a reload unchanged', () => {
    const g = { ...until('shell') };
    reload();
    expect(morningGift(state)).toEqual(g);
    takeGift(state);
    expect(state.catCare.shells).toEqual([g.shell]);
  });

  it('a repeat shell pays $5, and a treat with a full jar $3', () => {
    state.catCare.shells = SHELLS.map((_, i) => i);
    let g = until('shell'), was = state.money;
    takeGift(state);
    expect([g.cash, state.money - was, state.catCare.shells.length]).toEqual([5, 5, 8]);
    state.catCare.treats = 9;
    g = until('treat'); was = state.money;
    takeGift(state);
    expect([g.cash, state.money - was, state.catCare.treats]).toEqual([3, 3, 9]);
    state.catCare.treats = 8;
    g = until('treat'); was = state.money;
    takeGift(state);
    expect([state.money - was, state.catCare.treats]).toEqual([0, 9]);
  });

  it('cash is $5 to $10, doubled from Close', () => {
    const amounts = (bond: number) => { state.catCare.bond = bond; return Array.from({ length: 300 }, () => until('cash').cash); };
    const plain = amounts(24), close = amounts(25);
    expect([Math.min(...plain), Math.max(...plain)]).toEqual([5, 10]);
    expect([Math.min(...close), Math.max(...close)]).toEqual([10, 20]);
    expect(close.every((c) => c % 2 === 0)).toBe(true);
  });
});

describe('the yarn ball', () => {
  it('costs $15 once and is still owned after a reload', () => {
    expect(buyYarn(state)).toBe(true);
    expect(buyYarn(state)).toBe(false);
    expect(state.money).toBe(500 - YARN.cost);
    reload();
    expect(state.catCare.yarn).toBe(true);
    expect(buyYarn(state)).toBe(false);
  });
});

describe('saves', () => {
  it('a save from the version before keeps its progress and cat, with 0 points and 3 treats', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    load(saveBefore);
    expect([state.day, state.money, state.boatLevel, state.rodLevel, state.grillLevel]).toEqual([saveBefore.day, saveBefore.money, saveBefore.boatLevel, saveBefore.rodLevel, saveBefore.grillLevel]);
    expect(state.catCosmetics).toEqual(saveBefore.catCosmetics);
    expect(state.truckLook).toEqual(saveBefore.truckLook);
    expect(state.regulars).toEqual(saveBefore.regulars);
    expect(state.catCare).toMatchObject({ bond: 0, treats: 3, yarn: false, shells: [], gift: null });
    vi.restoreAllMocks();
  });

  it('broken values are clamped, and never lose the rest of the save', () => {
    const base = JSON.parse(JSON.stringify(state.toSave()));
    for (const bad of [null, 'junk', [], 7]) { load({ ...base, catCare: bad }); expect([state.catCare.bond, state.catCare.treats, state.money]).toEqual([0, 3, 500]); }
    load({ ...base, day: 5, catCare: { bond: -4, treats: 99, yarn: 'yes', collar: 'no', today: { day: 5, food: 1, play: true, pet: null }, dry: -3, shells: [2, 2, 40, 'x', 5], gift: { day: 5, kind: 'boat', cash: 9e9 } } });
    expect(state.catCare).toEqual({ bond: 0, treats: 9, yarn: false, collar: true, today: { day: 5, food: false, play: true, pet: false }, dry: 0, rolledDay: 0, shells: [2, 5], gift: null });
    load({ ...base, day: 5, catCare: { ...base.catCare, gift: { day: 5, kind: 'cash', cash: 9e9, given: false } } });
    expect(state.catCare.gift!.cash).toBeLessThanOrEqual(20);
  });
});
