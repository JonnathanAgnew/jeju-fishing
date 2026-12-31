// Spec 02b, Part 6: one Batch Bake opens the truck's night.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import v10Save from './fixtures/save-v10.json';
import { REVIEWS } from '../src/config/rivalData';
import { BAKE, BATCHES, SHRIMP, type BakeGrade } from '../src/config/truckData';
import { SAVE_KEY } from '../src/config/gameConfig';
import { state, type CaughtFish, type ServedPlate } from '../src/state/GameState';
import { SaveSystem } from '../src/state/SaveSystem';
import { BatchBake, bakeScore, batchFor, gradeCrust, gradeTiming, quickBakeOffered, settleBake } from '../src/systems/BatchBake';
import { FoodTruckNight } from '../src/systems/FoodTruck';
import { writeReviews } from '../src/systems/RatingSystem';
import truckScene from '../src/scenes/FoodTruckScene.ts?raw';
import nightSummary from '../src/scenes/NightSummaryScene.ts?raw';
import receipt from '../src/systems/Receipt.ts?raw';

const bream = (id: number): CaughtFish => ({ id, tier: 3, species: 'sea-bream' });
beforeEach(() => { localStorage.clear(); state.newGame(); });

const press = (b: BatchBake) => b.press();
const wait = (b: BatchBake, s: number, fps = 120) => { for (let i = 0; i < Math.round(s * fps); i++) b.update(1 / fps); };
/** Seconds after a glide starts that its marker is `late` seconds past the mark. */
const timing = (b: BatchBake, late = 0) => b.mark * BAKE.cross + late;

/** Play a whole bake with every glide pressed `late` seconds off its mark and the tray pulled at `crust`. */
function bakeAll(b: BatchBake, late: number, crust: number, fps = 120): BatchBake {
  for (const step of ['knead', 'score'] as const) {
    press(b);
    while (b.step === step) { wait(b, timing(b, late), fps); press(b); }
  }
  press(b);
  wait(b, BAKE.butterTime + 0.1, fps);
  b.release();
  press(b);
  wait(b, (crust / 100) * BAKE.time, fps);
  if (!b.done) press(b);
  return b;
}

describe('grading', () => {
  it('all Perfect scores 6, all Good 3 and all Rough 0', () => {
    const all = (g: BakeGrade) => bakeScore([[g, g, g, g], [g, g, g], [g]]);
    expect([all('perfect'), all('good'), all('rough')]).toEqual([6, 3, 0]);
  });

  it('exactly 4.5 is a Golden Batch and exactly 2.5 a Warm one', () => {
    expect([6, 4.5, 4.49, 2.5, 2.49, 0].map((s) => batchFor(s).name)).toEqual(['Golden Batch', 'Golden Batch', 'Warm Batch', 'Warm Batch', 'Homemade Batch', 'Homemade Batch']);
  });

  it('0.08 s off is Perfect, 0.18 Good and 0.19 Rough, early or late', () => {
    for (const side of [-1, 1]) expect([0, 0.08, 0.09, 0.18, 0.19].map((s) => gradeTiming(s * side))).toEqual(['perfect', 'perfect', 'good', 'good', 'rough']);
    for (const [late, grade] of [[0.08, 'perfect'], [-0.08, 'perfect'], [0.18, 'good'], [-0.18, 'good'], [0.19, 'rough'], [-0.19, 'rough']] as const) {
      const b = new BatchBake();
      press(b);
      b.update(timing(b, late));
      expect(press(b), `${late} s`).toBe(grade);
    }
  });

  it('a tray pulled at 62 and 72 is Perfect, at 52 and 82 Good, at 51 and 83 Rough', () => {
    expect([62, 72, 52, 82, 51, 83].map(gradeCrust)).toEqual(['perfect', 'perfect', 'good', 'good', 'rough', 'rough']);
  });

  it('a whole bake played on the marks is a Golden Batch', () => {
    const b = bakeAll(new BatchBake(), 0, 67);
    expect([b.folds.length, b.cuts.length, b.pulls.length, b.batch?.name]).toEqual([4, 3, 1, 'Golden Batch']);
    expect(bakeAll(new BatchBake(), 0.15, 78).batch?.name).toBe('Warm Batch');
    expect(bakeAll(new BatchBake(), 0.4, 20).batch?.name).toBe('Homemade Batch');
  });

  it('the same presses earn the same grades at 30, 60 and 144 frames a second', () => {
    // Press at fixed clock times, between frames, as a keyboard does.
    const play = (fps: number) => {
      const b = new BatchBake(), dt = 1 / fps;
      const presses = [0.2, 0.67, 1.3, 1.95, 2.45, 3.1, 3.73, 4.05, 4.6, 5.0, 8.0, 12.55];
      let frame = 0, i = 0;
      for (let n = 1; n <= 15 * fps; n++) {
        while (i < presses.length && presses[i] < n * dt) { b.press(presses[i] - frame); i++; }
        b.update(dt);
        frame = n * dt;
        if (b.step === 'bake' && !b.running) b.release();
      }
      return [b.folds, b.cuts, b.pulls, b.done];
    };
    expect(play(30)).toEqual(play(144));
    expect(play(60)).toEqual(play(144));
    expect(play(60)[3]).toBe(true);
  });
});

describe('the bake comes first', () => {
  const startNight = () => {
    state.cooler = [bream(1), bream(2), bream(3), bream(4)];
    state.shrimpStock = 9;
    return new FoodTruckNight(state, () => 0.5);
  };

  it('no order, fish or smoothie can be started before it is done, and nothing asks for bread after', () => {
    const night = startNight(), bake = night.startBake();
    expect(night.open).toBe(false);
    expect(night.seatNext(0)).toBeNull();
    expect([night.fill(0), night.sauce(0, 'Remoulade'), night.garnish(0, 'Slaw'), night.ready(0)]).toEqual([false, false, false, false]);
    bake.skip();
    expect(night.open).toBe(true);
    const guest = night.seatNext(0)!;
    expect(night.fill(0)).toBe(true);
    night.sauce(0, guest.order.sauce);
    night.garnish(0, guest.order.garnish);
    expect(night.ready(0)).toBe(true);
    expect(truckScene).toMatch(/startBake\(\)/);
    expect(truckScene).toMatch(/night\.open/);
  });

  it('the worst bake still serves a full cooler plus every shrimp order', () => {
    state.cooler = Array.from({ length: 40 }, (_, i) => bream(i + 1));
    state.shrimpStock = SHRIMP.stockMax;
    const night = new FoodTruckNight(state, () => 0);
    bakeAll(night.startBake(), 0.5, 5);
    expect(night.bake!.score).toBe(0);
    expect(night.total).toBe(50);
    let served = 0;
    while (!night.done) {
      const g = night.seatNext(0)!;
      night.fill(0); night.sauce(0, g.order.sauce); night.garnish(0, g.order.garnish);
      expect(night.serve(0, { tightPack: false, smoothie: false, bread: night.bake!.batch!.tip })?.perfect).toBe(true);
      served += 1;
    }
    expect(served).toBe(50);
  });

  it('ten minutes at any step before a press changes no guest, order or score, and a forgotten tray ends as Rough', () => {
    const night = startNight(), bake = night.startBake();
    const seen = () => JSON.stringify([night.queue, night.seats, bake.step, bake.score, bake.folds, bake.cuts, bake.pulls]);
    const idle = () => { const before = seen(); for (let i = 0; i < 12000; i++) night.update(0.05); expect(seen()).toBe(before); };
    idle();
    press(bake); idle();
    while (bake.step === 'knead') press(bake);
    idle();
    press(bake); idle();
    while (bake.step === 'score') press(bake);
    expect(bake.step).toBe('butter');
    idle();
    press(bake); wait(bake, BAKE.butterTime + 0.1); bake.release();
    expect(bake.step).toBe('bake');
    idle();
    press(bake);
    for (let i = 0; i < 12000; i++) night.update(0.05);
    expect([bake.done, bake.pulls]).toEqual([true, ['rough']]);
    expect(night.queue).toHaveLength(night.total);
  });

  it('letting go while brushing keeps the butter on', () => {
    const b = new BatchBake();
    press(b); while (b.step !== 'butter') press(b);
    press(b); wait(b, BAKE.butterTime / 2); b.release();
    const half = b.butter;
    wait(b, 5);
    expect(b.butter).toBe(half);
    press(b); wait(b, BAKE.butterTime / 2 + 0.1);
    expect(b.step).toBe('bake');
  });
});

describe('the fresh-bread tip', () => {
  const serveOne = (bread: number, tamper?: (n: FoodTruckNight) => void) => {
    state.cooler = [bream(1)];
    state.shrimpStock = 0;
    const night = new FoodTruckNight(state, () => 0.5), g = night.seatNext(0)!;
    tamper?.(night);
    night.fill(0); night.sauce(0, g.order.sauce); night.garnish(0, g.order.garnish);
    return night.serve(0, { tightPack: false, smoothie: true, bread, rng: () => 0.2 })!;
  };

  it('is $8, $5 or $2, after every multiplier: $132 with a $10 smoothie and a Golden Batch totals $150', () => {
    expect(BATCHES.map((b) => b.tip)).toEqual([8, 5, 2]);
    state.cravings = [3];
    const plate = serveOne(8);
    expect([plate.pay, plate.smoothie, plate.bread, plate.total]).toEqual([132, 10, 8, 150]);
    expect(state.ledger.breadTips).toEqual({ count: 1, tipEarned: 8 });
  });

  it('an unpaid plate gets $0', () => {
    const plate = serveOne(8, () => vi.spyOn(Math, 'round').mockReturnValue(0));
    vi.restoreAllMocks();
    expect([plate.pay, plate.bread]).toEqual([0, 0]);
  });

  it('has its own line on the receipt, and the lines add up to what guests paid', () => {
    state.cravings = [3];
    serveOne(5);
    const L = state.ledger;
    expect(L.fishSold[0].baseEarned + L.accuracyAdjust + L.cravingBonus + L.perfectTips.reduce((a, t) => a + t.tipEarned, 0) + L.smoothieTips.tipEarned + L.breadTips.tipEarned)
      .toBe(state.served[0].payout);
    expect(receipt).toMatch(/L\.breadTips\.tipEarned/);
  });
});

describe('Quick bake', () => {
  it('gives a Homemade Batch', () => {
    const b = new BatchBake();
    press(b); b.update(0.55); press(b);
    b.skip();
    expect([b.done, b.score, b.batch?.name]).toEqual([true, 0, 'Homemade Batch']);
  });

  it('is offered only after a truck night with a bake was paid out, not after a restart', () => {
    expect(quickBakeOffered(state)).toBe(false);
    state.batchTonight = 'golden'; // baked, then the night is started over before it pays out
    SaveSystem.save();
    state.newGame();
    SaveSystem.load();
    state.startDay();
    expect(quickBakeOffered(state)).toBe(false);
    settleBake(state); // a night at the grill
    expect(quickBakeOffered(state)).toBe(false);
    state.batchTonight = 'homemade';
    settleBake(state);
    expect(quickBakeOffered(state)).toBe(true);
    expect(nightSummary).toMatch(/settleBake\(state\)/);
  });

  it('is remembered by the save, and off for a save from the version before', () => {
    state.bakedBefore = true;
    SaveSystem.save();
    state.newGame();
    expect(state.bakedBefore).toBe(false);
    SaveSystem.load();
    expect(state.bakedBefore).toBe(true);
    localStorage.setItem(SAVE_KEY, JSON.stringify(v10Save));
    SaveSystem.load();
    expect(state.bakedBefore).toBe(false);
  });
});

describe('reviews', () => {
  const plates: ServedPlate[] = [{ tier: 3, species: 'sea-bream', accuracy: 1, payout: 66, craving: false, doneness: 'Golden', targetDoneness: 'Golden', streak: 1 }];
  const mentions = (batch: Parameters<typeof writeReviews>[2]) => Array.from({ length: 200 }, () => writeReviews(plates, 1, batch)).flat().filter((r) => REVIEWS.bread.includes(r.text)).length;
  it('can mention the bread after a Golden Batch, and never after another', () => {
    expect(mentions('golden')).toBeGreaterThan(0);
    for (const other of ['warm', 'homemade', null] as const) expect(mentions(other)).toBe(0);
    expect(nightSummary).toMatch(/writeReviews\([^)]*batchTonight/);
  });
});
