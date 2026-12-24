// Spec 03 (docs/specs/03-location3-sushi-bar.md): the Full Bar's rules.
import { beforeEach, describe, expect, it } from 'vitest';
import { DRINKS, POUR } from '../src/config/barData';
import { STYLE_PARTS } from '../src/config/sushiData';
import { state } from '../src/state/GameState';
import { DrinkMix, drinkParts, drinkTip, pourScore, rollDrink, type DrinkOrder } from '../src/systems/Bar';
import { guideLines, SushiNight, type SushiGuest } from '../src/systems/SushiCounter';

const STEP = 0.01;
/** Pour every part to `off` of a glass past its line, then mix and garnish. */
function make(order: DrinkOrder, off = 0): DrinkMix {
  const d = new DrinkMix(order);
  while (d.step === 'pour') {
    const { line } = d.part!;
    d.pour();
    while (d.level < line + off - 1e-9 && d.pouring) d.update(Math.min(STEP, (line + off - d.level) / POUR.rate));
    d.stop();
  }
  d.mix(d.def.method);
  while (d.mixing) d.update(STEP);
  d.garnish(d.def.garnish);
  return d;
}

beforeEach(() => { localStorage.clear(); state.newGame(); });

describe('pouring', () => {
  it('scores 1 within 4% of the line and 0 from 20% off', () => {
    for (const side of [-1, 1]) {
      expect(pourScore(0.04 * side)).toBe(1);
      expect(pourScore(0.12 * side)).toBeCloseTo(0.5);
      expect(pourScore(0.2 * side)).toBe(0);
      expect(pourScore(0.6 * side)).toBe(0);
    }
  });

  it('tips a whole number from $12 to $20', () => {
    for (let s = -0.5; s <= 1.5; s += 0.01) {
      const tip = drinkTip(s);
      expect(Number.isInteger(tip)).toBe(true);
      expect(tip).toBeGreaterThanOrEqual(12);
      expect(tip).toBeLessThanOrEqual(20);
    }
    expect([drinkTip(0), drinkTip(1)]).toEqual([12, 20]);
  });

  it('a tap that barely pours can carry on, and a bad pour never spoils the next one', () => {
    const d = new DrinkMix({ id: 'spritz', zeroProof: false });
    d.pour(); d.update(0.1);
    expect(d.stop()).toBeNull();
    expect(d.scores).toHaveLength(0);
    d.pour(); d.update(5); // brims over and stops by itself
    expect([d.pouring, d.scores, d.level]).toEqual([false, [0], d.parts[0].line]);
  });

  it('the wrong mix or garnish costs nothing', () => {
    const d = new DrinkMix({ id: 'sour', zeroProof: true });
    expect([d.mix('Shake'), d.garnish('Seaweed crisp')]).toEqual([false, false]); // too early
    while (d.step === 'pour') { const { line } = d.part!; d.pour(); d.update((line - d.level) / POUR.rate); d.stop(); }
    expect(d.mix('Stir')).toBe(false);
    expect(d.mix('Shake')).toBe(true);
    d.update(2);
    expect(d.garnish('Lime wheel')).toBe(false);
    expect(d.garnish('Seaweed crisp')).toBe(true);
    expect([d.done, d.tip]).toEqual([true, 20]);
  });
});

describe('the menu', () => {
  it('every drink has a zero-proof version with the same steps and tip', () => {
    expect(DRINKS.map((d) => d.name)).toEqual(['Hallabong Highball', 'Omija Spritz', 'Haenyeo Sour', 'Sunset Soju Mule']);
    for (const { id, parts } of DRINKS) {
      const [full, zero] = [false, true].map((zeroProof) => drinkParts({ id, zeroProof }));
      expect(zero.map((p) => p.line)).toEqual(full.map((p) => p.line));
      expect(zero[0].name).not.toBe(parts[0].name);
      for (const off of [0, 0.1]) {
        const [a, b] = [false, true].map((zeroProof) => make({ id, zeroProof }, off));
        expect([a.done, b.done]).toEqual([true, true]);
        expect(b.tip).toBe(a.tip);
        expect([b.def.method, b.def.garnish]).toEqual([a.def.method, a.def.garnish]);
      }
    }
  });

  it('guests order every drink, both ways, and some order none', () => {
    let seed = 7;
    const rng = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    const seen = new Set(Array.from({ length: 400 }, () => { const d = rollDrink(rng); return d ? `${d.id} ${d.zeroProof}` : 'none'; }));
    expect(seen.size).toBe(DRINKS.length * 2 + 1);
  });
});

describe('drinks at the counter', () => {
  const guest = (drink: DrinkOrder | null): SushiGuest => ({
    name: 'Mina', drink, order: { kind: 'sushi', fish: { id: 1, tier: 4, species: 'grouper' }, style: 'Nigiri', cut: 'Thick', finish: 'Soy' },
  });
  const nightWith = (...guests: SushiGuest[]) => {
    const night = new SushiNight(state, () => 0.5);
    night.queue.push(...guests);
    for (let i = 0; i < 3; i++) night.seatNext(i);
    return night;
  };

  it('the tip comes after the multipliers: a $358 plate with a $15 drink totals $373', () => {
    state.cravings = [4];
    const night = nightWith(guest({ id: 'highball', zeroProof: false }));
    for (const l of guideLines('Thick')) night.cut(0, l);
    night.setStyle(0, 'Nigiri');
    for (const p of STYLE_PARTS.Nigiri) night.addPart(0, p);
    night.setFinish(0, 'Soy');
    expect([night.step(0), night.serve(0, { tightPack: false })]).toEqual(['drink', null]);
    // 14% off is a pour score of 0.375, which tips $15.
    night.drinks[0] = make({ id: 'highball', zeroProof: false }, 0.14);
    expect(night.serve(0, { tightPack: false })).toMatchObject({ pay: 358, drink: 15, total: 373 });
    expect(state.ledger.drinkTips).toEqual({ count: 1, tipEarned: 15 });
    expect(state.served[0].payout).toBe(373);
  });

  it('ten minutes of game time with three guests waiting changes no guest and no order', () => {
    const night = nightWith(guest({ id: 'mule', zeroProof: true }), guest(null), guest({ id: 'sour', zeroProof: false }), guest(null));
    night.cut(0, guideLines('Thick')[0]);
    const seen = () => JSON.stringify([night.seats, night.queue, night.plates, night.drinks, night.earnings]);
    const before = seen();
    for (let i = 0; i < 12000; i++) night.update(0.05);
    expect(seen()).toBe(before);
  });
});
