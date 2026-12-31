// Festival platters at all three locations, and the fireworks after them (docs/specs/08).
import { beforeEach, describe, expect, it } from 'vitest';
import { BOATS } from '../src/config/upgradeData';
import { FIREWORKS, PLATTER } from '../src/config/festivalData';
import { FISH, FISH_TIERS, SPECIES, speciesById } from '../src/config/fishData';
import { GAME_HEIGHT, GAME_WIDTH } from '../src/config/gameConfig';
import { regularById, VISIT_POINTS } from '../src/config/regularsData';
import { FILLET, STYLE_PARTS } from '../src/config/sushiData';
import { GameState, state, type CaughtFish } from '../src/state/GameState';
import { FireworkSky } from '../src/systems/Fireworks';
import { FoodTruckNight } from '../src/systems/FoodTruck';
import { fishWanted, planGrillGuests, turnToFish } from '../src/systems/GrillLine';
import { GrillMinigame } from '../src/systems/GrillMinigame';
import { planTables, plateDish, Platter, tableOrders, unfed } from '../src/systems/Platters';
import { platePay } from '../src/systems/RatingSystem';
import { SushiNight, guideLines } from '../src/systems/SushiCounter';
import { slotForSeat } from '../src/systems/TicketLink';
import { seeded } from '../src/systems/Weather';

const FESTIVAL_DAY = 12, ORDINARY_DAY = 13;
let id = 1;
const fish = (species: string): CaughtFish => ({ id: id++, species, tier: speciesById(species).tier });
const run = (day: number, cooler: CaughtFish[]): GameState => {
  const s = new GameState();
  s.day = day;
  s.cooler = cooler;
  return s;
};
const pair = () => [fish('sea-bream'), fish('jeju-mackerel')];
beforeEach(() => { state.newGame(); });

describe('planning', () => {
  it('makes every platter from the cooler and promises no fish twice, for 1,000 coolers', () => {
    const sizes = new Set<number>();
    for (let n = 0; n < 1000; n++) {
      const rng = seeded(n), cooler = Array.from({ length: Math.floor(rng() * 14) }, () => fish(SPECIES[Math.floor(rng() * SPECIES.length)].id));
      const tables = planTables(cooler, true, rng), platters = tables.filter((t) => t.length > 1);
      expect(tables.flat().map((f) => f.id).sort()).toEqual(cooler.map((f) => f.id).sort());
      expect(platters.length).toBeLessThanOrEqual(PLATTER.perNight);
      expect(platters.length > 0).toBe(cooler.length > 1);
      for (const p of platters) { expect(p.length).toBeLessThanOrEqual(3); sizes.add(p.length); }

      const truck = new FoodTruckNight(run(FESTIVAL_DAY, cooler), rng), sushi = new SushiNight(run(FESTIVAL_DAY, cooler), rng);
      for (const night of [truck, sushi]) expect(night.leftovers().map((f) => f.id).sort()).toEqual(cooler.map((f) => f.id).sort());
    }
    expect([...sizes].sort()).toEqual([2, 3]);
  });

  it('an ordinary night has none anywhere', () => {
    const cooler = Array.from({ length: 9 }, () => fish('yellowtail'));
    expect(planTables(cooler, false, Math.random).every((t) => t.length === 1)).toBe(true);
    for (const night of [new FoodTruckNight(run(ORDINARY_DAY, cooler)), new SushiNight(run(ORDINARY_DAY, cooler))]) expect(night.queue.some((g) => g.platter)).toBe(false);
  });
});

// ---------- playing a night ----------

/** Accuracy of one dish: 1 is perfect, below that something is wrong with it. */
type Skill = () => 'perfect' | 'off';
const always: Skill = () => 'perfect';

function truckNight(s: GameState, skill: Skill, rng = Math.random): FoodTruckNight {
  const night = new FoodTruckNight(s, rng);
  while (!night.done) {
    const g = night.seatNext(0)!, { sauce, garnish } = g.order;
    night.fill(0);
    night.sauce(0, sauce);
    night.garnish(0, skill() === 'perfect' ? garnish : garnish === 'Slaw' ? 'Pickles' : 'Slaw');
    expect(night.serve(0, { tightPack: false, smoothie: false })).not.toBeNull();
  }
  return night;
}

function sushiDish(night: SushiNight, skill: Skill): void {
  const { order } = night.seats[0]!;
  if (order.kind === 'small') return;
  const off = skill() === 'perfect' ? 0 : 6;
  for (const l of guideLines(order.cut)) night.cut(0, { at: Math.min(FILLET.x + FILLET.w, l.at + off), tilt: l.tilt });
  night.setStyle(0, order.style);
  for (const p of STYLE_PARTS[order.style]) night.addPart(0, p);
  night.setFinish(0, order.finish);
}
function sushiNight(s: GameState, skill: Skill, rng = Math.random): SushiNight {
  const night = new SushiNight(s, rng);
  while (!night.done) {
    night.seatNext(0);
    sushiDish(night, skill);
    expect(night.serve(0, { tightPack: false })).not.toBeNull();
  }
  return night;
}

/** The grill's rules without its scene: each order cooked in turn on one slot. */
function grillNight(s: GameState, skill: Skill, rng = Math.random): { earnings: number; dishes: number; bonus: number } {
  const out = { earnings: 0, dishes: 0, bonus: 0 };
  let streak = 0;
  for (const g of planGrillGuests(s.cooler, s.day === FESTIVAL_DAY, rng)) {
    for (let more = true; more;) {
      const acc = skill() === 'perfect' ? 1 : 0.75, { order } = g;
      streak = acc === 1 ? streak + 1 : 0;
      out.earnings += platePay({ species: order.species, acc, craving: s.craves(order), doneness: order.doneness, streak, tightPack: false, crispy: false }).pay;
      out.dishes += speciesById(order.species).price;
      const plated = plateDish(g, acc, 1);
      out.bonus += plated.bonus;
      more = plated.more;
    }
  }
  out.earnings += out.bonus;
  return out;
}

describe('pay', () => {
  it('a perfect $55 and $8 pair at the grill is $63 of dishes and $50 on the platter line, or $38 with one dish at 50%', () => {
    expect(grillNight(run(FESTIVAL_DAY, pair()), always)).toMatchObject({ dishes: 63, bonus: 50 });
    const [guest] = planGrillGuests(pair(), true);
    expect(plateDish(guest, 0.5, 1)).toEqual({ bonus: 0, more: true });
    expect(plateDish(guest, 1, 1)).toEqual({ bonus: 38, more: false });
  });

  it('the same perfect pair adds $60 at the truck and $81 at the restaurant, on its own receipt line', () => {
    for (const [play, bonus] of [[truckNight, 60], [sushiNight, 81]] as const) {
      const s = run(FESTIVAL_DAY, pair()), night = play(s, always);
      expect(s.ledger.platters).toEqual({ count: 1, tipEarned: bonus });
      expect(s.served).toHaveLength(2);
      const L = s.ledger;
      const lines = L.fishSold.reduce((n, f) => n + f.baseEarned, 0) + L.accuracyAdjust + L.cravingBonus + L.perfectTips.reduce((n, t) => n + t.tipEarned, 0) + L.platters.tipEarned;
      expect(lines).toBe(night.earnings);
      expect(s.served.reduce((n, p) => n + p.payout, 0)).toBe(night.earnings);
    }
  });

  it('three dishes pay 120%, and a Burnt one counts as 0 and still completes the platter', () => {
    const cooler = [fish('sea-bream'), fish('sea-bream'), fish('sea-bream')];
    const p = new Platter(cooler.map((f) => ({ fish: f, order: 0, work: null, acc: null as number | null })));
    p.finish(1); p.finish(0);
    expect([p.complete, p.bonus(1)]).toEqual([false, 0]);
    p.finish(1);
    expect([p.complete, p.bonus(1)]).toEqual([true, Math.round(165 * 1.2 * (2 / 3))]);
  });

  it('comes from list prices alone, so a craving and a streak never raise it', () => {
    for (const [play, bonus] of [[truckNight, 60], [sushiNight, 81]] as const) {
      const s = run(FESTIVAL_DAY, pair());
      s.cravings = [1, 3];
      play(s, always);
      expect(s.ledger.cravingBonus).toBeGreaterThan(0);
      expect(s.ledger.platters.tipEarned).toBe(bonus);
    }
  });

  it('closing early keeps every finished dish and pays no bonus', () => {
    const truck = run(FESTIVAL_DAY, pair()), t = new FoodTruckNight(truck), g = t.seatNext(0)!;
    t.fill(0); t.sauce(0, g.order.sauce); t.garnish(0, g.order.garnish);
    const first = t.serve(0, { tightPack: false, smoothie: false })!;
    expect([first.more, first.platter, t.earnings]).toEqual([true, 0, first.pay]);
    expect([truck.ledger.platters.count, t.hungry, t.leftovers().length, t.done]).toEqual([0, 0, 1, false]);

    const sushi = run(FESTIVAL_DAY, pair()), n = new SushiNight(sushi);
    n.seatNext(0); sushiDish(n, always);
    const plate = n.serve(0, { tightPack: false })!;
    expect([plate.more, plate.platter, n.earnings]).toEqual([true, 0, plate.pay]);
    expect([sushi.ledger.platters.count, n.hungry, n.leftovers().length]).toEqual([0, 0, 1]);

    const [guest] = planGrillGuests(pair(), true);
    expect(unfed(guest)).toBe(true);
    plateDish(guest, 1, 1);
    expect([unfed(guest), fishWanted(guest).length]).toEqual([false, 1]);
  });
});

describe('a typical night', () => {
  /** A day's catch that fills this boat's cooler, mostly mid-water and shallower. */
  function catchFor(rng: () => number, boat: number): CaughtFish[] {
    const cooler: CaughtFish[] = [];
    for (let left = BOATS[boat - 1].capacity; left > 0;) {
      const weights = [28, 30, 26, 12, 4], tiers = FISH_TIERS.filter((t) => FISH[t].slots <= left);
      let r = rng() * tiers.reduce((n, t) => n + weights[t - 1], 0);
      const tier = tiers.find((t) => (r -= weights[t - 1]) < 0) ?? 1, pool = SPECIES.filter((s) => s.tier === tier);
      cooler.push(fish(pool[Math.floor(rng() * pool.length)].id));
      left -= FISH[tier].slots;
    }
    return cooler;
  }
  /** The same catch with one festival fish in place of what it pushes out. */
  function withFestivalFish(cooler: CaughtFish[], n: number): CaughtFish[] {
    const guest = fish(n % 2 ? 'lantern-squid' : 'moonlit-filefish'), out = [...cooler].sort((a, b) => a.tier - b.tier);
    let free = 0;
    while (free < FISH[guest.tier].slots) free += FISH[out.shift()!.tier].slots;
    return [...out, guest];
  }
  const median = (list: number[]) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];

  // The boat a typical player has by the festivals they serve there (systems/EconomySim.ts).
  it.each([['grill', grillNight, 3], ['truck', truckNight, 4], ['restaurant', sushiNight, 5]] as const)('festival nights at the %s earn 1.4 to 2 times a normal one', (_place, play, boat) => {
    const normal: number[] = [], festival: number[] = [];
    for (let n = 0; n < 1000; n++) {
      const rng = seeded(n), cooler = catchFor(rng, boat), skill: Skill = () => (rng() < 0.6 ? 'perfect' : 'off');
      const nights: [number, CaughtFish[], number[]][] = [[ORDINARY_DAY, cooler, normal], [FESTIVAL_DAY, withFestivalFish(cooler, n), festival]];
      const tiers = [1 + Math.floor(rng() * 3), 1 + Math.floor(rng() * 5)];
      for (const [day, catches, into] of nights) {
        const s = run(day, catches);
        s.cravings = FISH_TIERS.filter((t) => tiers.includes(t));
        into.push(play(s, skill, rng).earnings);
      }
    }
    const ratio = median(festival) / median(normal);
    expect(ratio).toBeGreaterThanOrEqual(1.4);
    expect(ratio).toBeLessThanOrEqual(2);
  });
});

describe('a regular with a platter', () => {
  it('counts one visit with their last dish: every favorite on it, one tip, and perfect only when every dish is', () => {
    const { fish: favorite } = regularById('sora');
    for (const slip of [false, true]) {
      const s = run(FESTIVAL_DAY, [fish(favorite), fish('sardine')]);
      s.regularRound = ['sora', 'moon'];
      s.regulars = { sora: { points: 9, found: [] } };
      const night = new FoodTruckNight(s);
      const visits = [0, 1].map((n) => {
        const { order } = night.seatNext(0)!;
        night.fill(0); night.sauce(0, order.sauce);
        night.garnish(0, slip && !n ? (order.garnish === 'Slaw' ? 'Pickles' : 'Slaw') : order.garnish);
        return night.serve(0, { tightPack: false, smoothie: false })!;
      });
      expect(visits[0]).toMatchObject({ visit: null, regular: 0 });
      expect(visits[1].visit).toMatchObject({ id: 'sora', points: VISIT_POINTS.served + VISIT_POINTS.fish + (slip ? 0 : VISIT_POINTS.perfect), found: ['fish'] });
      expect(s.ledger.regularTips).toEqual({ count: 1, tipEarned: visits[1].regular });
      expect(night.earnings).toBe(visits[0].total + visits[1].total);
    }
  });

  it('is seated at the table that has their favorite fish, on any of its dishes', () => {
    const { fish: favorite } = regularById('sora');
    for (let n = 0; n < 50; n++) {
      const rng = seeded(n), s = run(FESTIVAL_DAY, [fish(favorite), ...Array.from({ length: 5 }, () => fish('sardine'))]);
      s.regularRound = ['sora', 'moon'];
      const vip = new FoodTruckNight(s, rng).queue.find((g) => g.regular)!;
      expect(tableOrders(vip).some((o) => o.filling.kind === 'fish' && o.filling.fish.species === favorite)).toBe(true);
    }
  });
});

describe('making one', () => {
  it('ten minutes change no finished dish, guest or order', () => {
    const cooler = Array.from({ length: 8 }, () => fish('yellowtail'));
    const truck = new FoodTruckNight(run(FESTIVAL_DAY, cooler)), sushi = new SushiNight(run(FESTIVAL_DAY, cooler));
    for (const night of [truck, sushi]) for (let i = 0; i < 3; i++) night.seatNext(i);
    const at = truck.seats.findIndex((g) => g?.platter);
    if (at >= 0) { const o = truck.seats[at]!.order; truck.fill(at); truck.sauce(at, o.sauce); truck.garnish(at, o.garnish); truck.serve(at, { tightPack: false, smoothie: false }); }
    const stool = sushi.seats.findIndex((g) => g?.platter);
    expect(at >= 0 && stool >= 0).toBe(true);
    const seen = () => JSON.stringify([truck, sushi].map((n) => [n.seats, n.queue, n.earnings]));
    const before = seen();
    for (let i = 0; i < 12000; i++) { truck.update(0.05); sushi.update(0.05); }
    expect(seen()).toBe(before);
    expect(truck.seats[at]!.platter!.dishes.filter((d) => d.acc === 1)).toHaveLength(1);
  });

  it('works on a Lv.1 grill with its one slot', () => {
    const grill = new GrillMinigame(1), [guest] = planGrillGuests([fish('sardine'), fish('yellowtail'), fish('grouper')], true, () => 0.1);
    expect(guest.platter!.dishes).toHaveLength(3);
    for (const id of guest.platter!.dishes.map((d) => d.fish.id).reverse()) {
      turnToFish(guest, id);
      expect(guest.fish.id).toBe(id);
      expect(guest.order.species).toBe(guest.fish.species);
      expect(slotForSeat(grill.slots, 0, id)).toBe(-1);
      grill.place(guest.fish, 0);
      expect(slotForSeat(grill.slots, 0, id)).toBe(0);
      grill.take(0);
      plateDish(guest, 1, 1);
    }
    expect(guest.platter!.complete).toBe(true);
  });

  it('dishes can be made in any order at the truck and the counter, and each keeps its own work', () => {
    const t = new FoodTruckNight(run(FESTIVAL_DAY, pair())), g = t.seatNext(0)!;
    t.fill(0);
    expect(t.pickDish(0, 1)).toBe(true);
    expect([t.boards[0].filled, g.order]).toEqual([false, g.platter!.dishes[1].order]);
    t.fill(0); t.sauce(0, g.order.sauce); t.garnish(0, g.order.garnish);
    expect(t.serve(0, { tightPack: false, smoothie: false })!.more).toBe(true);
    expect([g.platter!.current, t.boards[0].filled, t.pickDish(0, 1)]).toEqual([0, true, false]);

    const n = new SushiNight(run(FESTIVAL_DAY, [fish('sea-bream'), fish('yellowtail')])), s = n.seatNext(0)!, order = s.order;
    if (order.kind !== 'sushi') throw new Error('expected a sliced dish');
    n.cut(0, guideLines(order.cut)[0]);
    n.pickDish(0, 1);
    expect(n.plates[0].slices.some(Boolean)).toBe(false);
    n.pickDish(0, 0);
    expect(n.plates[0].slices[0]?.score).toBe(1);
    n.wipe(0);
    expect(s.platter!.dishes[0].work).toMatchObject({ wiped: true, slices: guideLines(order.cut).map(() => null) });
  });

  it('a guest with dishes still to come counts once among the guests left', () => {
    for (const night of [new FoodTruckNight(run(FESTIVAL_DAY, pair())), new SushiNight(run(FESTIVAL_DAY, pair()))]) {
      expect([night.guestsLeft, night.total]).toEqual([1, 2]);
      night.seatNext(0);
      expect(night.guestsLeft).toBe(1);
    }
  });

  it('a drink at the restaurant is asked for once, with the last dish', () => {
    const s = run(FESTIVAL_DAY, pair());
    s.hasFullBar = true;
    const n = new SushiNight(s, () => 0.1), g = n.seatNext(0)!;
    expect([!!g.platter, !!n.drinks[0]]).toEqual([true, true]);
    sushiDish(n, always);
    expect(n.serve(0, { tightPack: false })).toMatchObject({ more: true, drink: 0 });
    sushiDish(n, always);
    expect(n.step(0)).toBe('drink');
  });
});

describe('fireworks', () => {
  const area = { x: 20, y: 20, w: 400, h: 60 };
  const played = (calm: boolean) => {
    const sky = new FireworkSky(area, calm, seeded(7));
    sky.launch(); sky.launch();
    for (let t = 0; t < 3; t += 0.05) sky.update(0.05);
    sky.launch();
    return sky.bursts;
  };

  it('never flash more than three times in any second, or over a quarter of the screen, however many shows go up', () => {
    const bursts = played(false);
    expect(bursts).toHaveLength(FIREWORKS.perShow * 3);
    for (const b of bursts) {
      expect(bursts.filter((o) => o.flash && o.at >= b.at && o.at <= b.at + 1).length).toBeLessThanOrEqual(3);
      expect(Math.PI * b.r * b.r).toBeLessThanOrEqual((GAME_WIDTH * GAME_HEIGHT) / 4);
    }
  });

  it('don\'t flash at all with reduced motion on', () => {
    expect(played(true).some((b) => b.flash)).toBe(false);
  });
});

