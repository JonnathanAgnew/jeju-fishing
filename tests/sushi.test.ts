// Spec 03 (docs/specs/03-location3-sushi-bar.md): the Pier Sunset Restaurant's rules.
import { beforeEach, describe, expect, it } from 'vitest';
import v11Save from './fixtures/save-v11.json';
import { FULL_BAR } from '../src/config/barData';
import { SAVE_KEY } from '../src/config/gameConfig';
import { CUTS, CUT_DEFS, FILLET, PARTS, STYLES, STYLE_PARTS, SUSHI, type Finish } from '../src/config/sushiData';
import { SAVE_VERSION, state, type CaughtFish } from '../src/state/GameState';
import { SaveSystem } from '../src/state/SaveSystem';
import { chooseLocation } from '../src/systems/FoodTruck';
import {
  buyFullBar, buySushi, guideLines, planSushiGuests, slashFrom, slashX, sliceScore, sushiAccuracy, sushiNeeds, SushiNight,
  type Point, type SushiGuest, type SushiOrder,
} from '../src/systems/SushiCounter';

function loadSave(save: unknown): boolean {
  localStorage.setItem(SAVE_KEY, JSON.stringify(save));
  return SaveSystem.load();
}
const fish = (species: string, tier: CaughtFish['tier'], id = 1): CaughtFish => ({ id, tier, species });
const grouper = (order: Partial<SushiOrder> = {}): SushiGuest => ({
  name: 'Mina', drink: null, order: { kind: 'sushi', fish: fish('grouper', 4), style: 'Nigiri', cut: 'Thin', finish: 'Soy', ...order },
});
/** A night whose line is exactly these guests, in this order. */
function nightWith(...guests: SushiGuest[]): SushiNight {
  const night = new SushiNight(state, () => 0.5);
  night.queue.splice(0, night.queue.length, ...guests);
  for (let i = 0; i < night.seats.length; i++) night.seatNext(i);
  return night;
}
const orderAt = (night: SushiNight, seat: number) => night.seats[seat]!.order as SushiOrder;
function sliceAll(night: SushiNight, seat: number, offPx = 0): void {
  for (const l of guideLines(orderAt(night, seat).cut)) expect(night.cut(seat, { at: l.at + offPx, tilt: l.tilt })).not.toBeNull();
}
function build(night: SushiNight, seat: number, finish?: Finish): void {
  const o = orderAt(night, seat);
  night.setStyle(seat, o.style);
  for (const p of STYLE_PARTS[o.style]) expect(night.addPart(seat, p)).toBe(true);
  night.setFinish(seat, finish ?? o.finish);
}

beforeEach(() => { localStorage.clear(); state.newGame(); });

describe('slicing', () => {
  it('forgives 5 degrees and 2 px, then takes 0.02 a degree and 0.05 a pixel, never below 0', () => {
    expect(sliceScore(5, 2)).toBe(1);
    expect(sliceScore(-5, -2)).toBe(1);
    expect(sliceScore(15, 0)).toBe(0.8);
    expect(sliceScore(0, 12)).toBe(0.5);
    for (const [deg, px] of [[90, 0], [0, 200], [80, 80]]) expect(sliceScore(deg, px)).toBe(0);
  });

  it('scores the same drag the same at 30, 60 and 144 points a second', () => {
    // Half a second from above the fillet to below it: eased, leaning and slightly bowed, as a hand moves.
    const drag = (t: number): Point => {
      const k = t * t * (3 - 2 * t);
      return { x: 226 - 30 * k + 5 * Math.sin(Math.PI * k), y: FILLET.y - 14 + (FILLET.h + 28) * k };
    };
    const score = (rate: number) => {
      const n = Math.round(rate / 2), points = Array.from({ length: n + 1 }, (_, i) => drag(i / n));
      const night = nightWith(grouper({ cut: 'Classic' }));
      return night.cut(0, slashFrom(points))!.slice.score;
    };
    const scores = [30, 60, 144].map(score);
    expect(scores[2]).toBeGreaterThan(0.3);
    expect(scores[2]).toBeLessThan(1);
    for (const s of scores) expect(Math.abs(s - scores[2])).toBeLessThanOrEqual(0.01);
  });

  it('a drag along any guide line, up or down, scores 1', () => {
    for (const cut of CUTS) for (const l of guideLines(cut)) for (const flip of [false, true]) {
      const pts = [FILLET.y - 10, FILLET.y + FILLET.h + 10].map((y) => ({ x: slashX(l, y), y }));
      const got = slashFrom(flip ? pts.reverse() : pts)!;
      expect(got.at).toBeCloseTo(l.at);
      expect(got.tilt).toBeCloseTo(l.tilt);
    }
  });

  it('a drag that stops half way, or runs along the fillet, is no cut', () => {
    expect(slashFrom([{ x: 200, y: FILLET.y - 10 }, { x: 200, y: FILLET.y + FILLET.h / 2 }])).toBeNull();
    expect(slashFrom([{ x: 160, y: FILLET.y + 20 }, { x: 320, y: FILLET.y + 21 }])).toBeNull();
    expect(slashFrom([])).toBeNull();
  });

  it('gives 6, 4 and 3 slices, and a second cut on the same line changes nothing', () => {
    expect(CUTS.map((c) => CUT_DEFS[c].slices)).toEqual([6, 4, 3]);
    const night = nightWith(grouper({ cut: 'Thick' })), line = guideLines('Thick')[0];
    expect(night.cut(0, line)?.slice.score).toBe(1);
    expect(night.cut(0, { ...line, at: line.at + 6 })).toBeNull();
    expect(night.plates[0].slices[0]?.score).toBe(1);
  });

  it('allows one fresh fillet a plate', () => {
    const night = nightWith(grouper());
    expect(night.wipe(0)).toBe(false); // nothing cut yet
    sliceAll(night, 0, 8);
    expect(night.wipe(0)).toBe(true);
    expect(night.plates[0].slices.every((s) => s === null)).toBe(true);
    sliceAll(night, 0);
    expect(night.wipe(0)).toBe(false);
  });

  it('has no fresh fillet once the cut fish is on the plate', () => {
    const night = nightWith(grouper());
    sliceAll(night, 0);
    build(night, 0);
    expect([night.canWipe(0), night.wipe(0)]).toEqual([false, false]);
  });
});

describe('what a plate pays', () => {
  const served = (opts: { craving?: boolean; finish?: Finish } = {}) => {
    state.cravings = opts.craving ? [4] : [];
    const night = nightWith(grouper());
    sliceAll(night, 0);
    build(night, 0, opts.finish);
    return night.serve(0, { tightPack: false })!;
  };

  it('a perfect Longtooth Grouper plate pays $179, $358 as a craving, and $143 with the wrong finish', () => {
    expect(served()).toMatchObject({ acc: 1, perfect: true, pay: 179, total: 179 });
    expect(served({ craving: true }).pay).toBe(358);
    expect(served({ finish: 'Yuzu' })).toMatchObject({ perfect: false, pay: 143 });
  });

  it('six slices at 0.95 with the right style and finish are perfect, and one at 0.94 is not', () => {
    const six = Array(6).fill(0.95);
    expect(sushiAccuracy(six, true, true)).toEqual({ acc: 1, perfect: true });
    expect(sushiAccuracy([...six.slice(1), 0.94], true, true).perfect).toBe(false);
    expect(sushiAccuracy(six, false, true).perfect).toBe(false);
    expect(sushiAccuracy(six, true, false).perfect).toBe(false);
  });

  it('weighs slicing 50%, style 30% and finish 20%', () => {
    expect(sushiAccuracy([1, 0, 1, 0], false, false).acc).toBe(0.25);
    expect(sushiAccuracy([0, 0, 0], true, false).acc).toBe(0.3);
    expect(sushiAccuracy([0, 0, 0], false, true).acc).toBe(0.2);
  });

  it('streak and Fresh-Packed add up as at the grill, and the receipt adds up to the take', () => {
    state.cravings = [];
    const night = nightWith(grouper(), grouper());
    for (const seat of [0, 1]) { sliceAll(night, seat); build(night, seat); }
    expect(night.serve(0, { tightPack: true })!.pay).toBe(Math.round(179 * 1.1));
    expect(night.serve(1, { tightPack: true })!.pay).toBe(Math.round(179 * 1.2));
    const L = state.ledger;
    expect(L.fishSold[0].baseEarned + L.accuracyAdjust + L.cravingBonus + L.tightPackBonus + L.perfectTips[0].tipEarned).toBe(night.earnings);
  });

  it('Tier 1 fish go out as small plates at list price with nothing to slice, and leave the streak alone', () => {
    state.cravings = [];
    const small: SushiGuest = { name: 'Leo', drink: null, order: { kind: 'small', fish: [fish('sardine', 1), fish('croaker', 1, 2)] } };
    const night = nightWith(small);
    night.streak = 2;
    expect(night.ready(0)).toBe(true);
    expect(night.serve(0, { tightPack: false })).toMatchObject({ pay: 17, total: 17 });
    expect(night.streak).toBe(2);
  });
});

describe('building the plate', () => {
  it('a wrong part changes neither the plate nor its score', () => {
    for (const style of STYLES) {
      const night = nightWith(grouper({ style }));
      sliceAll(night, 0);
      night.setStyle(0, style);
      for (const part of STYLE_PARTS[style]) {
        const before = JSON.stringify(night.plates[0]);
        for (const wrong of PARTS.filter((p) => p !== part)) expect(night.addPart(0, wrong)).toBe(false);
        expect(JSON.stringify(night.plates[0])).toBe(before);
        expect(night.addPart(0, part)).toBe(true);
      }
      night.setFinish(0, 'Soy');
      expect(night.serve(0, { tightPack: false })!.acc).toBe(1);
    }
  });

  it('nothing goes out half made', () => {
    const night = nightWith(grouper());
    expect([night.step(0), night.setStyle(0, 'Nigiri'), night.setFinish(0, 'Soy'), night.serve(0, { tightPack: false })]).toEqual(['slice', false, false, null]);
    sliceAll(night, 0);
    expect(night.step(0)).toBe('build');
    build(night, 0);
    expect(night.step(0)).toBe('serve');
  });

  it('seats one guest per fish that can be sliced, and up to three small fish to a plate', () => {
    const cooler = [fish('grouper', 4, 1), fish('flying-fish', 2, 2), ...[3, 4, 5, 6].map((id) => fish('sardine', 1, id))];
    const guests = planSushiGuests(cooler, false, () => 0.4);
    expect(guests.map((g) => g.order.kind).sort()).toEqual(['small', 'small', 'sushi', 'sushi']);
    const ids = guests.flatMap((g) => (g.order.kind === 'small' ? g.order.fish : [g.order.fish])).map((f) => f.id);
    expect(ids.sort()).toEqual([1, 2, 3, 4, 5, 6]);
    expect(guests.every((g) => g.drink === null)).toBe(true);
  });

  it('closing early keeps every uncut fish for the Harbor', () => {
    state.cooler = [1, 2, 3, 4, 5].map((id) => fish('sea-bream', 3, id));
    const night = new SushiNight(state, () => 0.3);
    for (let i = 0; i < 3; i++) night.seatNext(i);
    const cutId = orderAt(night, 0).fish.id;
    sliceAll(night, 0);
    const uncut = [1, 2, 3, 4, 5].filter((id) => id !== cutId);
    expect(night.leftovers().map((f) => f.id).sort()).toEqual(uncut);
    night.wipe(0);
    expect(night.leftovers().map((f) => f.id).sort(), 'a fresh fillet does not make the cut one whole again').toEqual(uncut);
  });
});

describe('buying the restaurant', () => {
  it('needs the truck, a 4.0 rating and $6,000, and stays owned when the rating falls', () => {
    Object.assign(state, { money: SUSHI.cost, rating: 4, truckOwned: false });
    expect([sushiNeeds(state), buySushi(state)]).toEqual(['truck', false]);
    Object.assign(state, { truckOwned: true, rating: 3.9 });
    expect([sushiNeeds(state), buySushi(state)]).toEqual(['rating', false]);
    Object.assign(state, { rating: 4, money: 5999 });
    expect([sushiNeeds(state), buySushi(state)]).toEqual(['money', false]);
    state.money = 6000;
    expect([sushiNeeds(state), buySushi(state)]).toEqual([null, true]);
    expect([state.money, state.sushiOwned, state.nightScene]).toEqual([0, true, 'Sushi']);
    expect(buySushi(state)).toBe(false);
    state.rating = 2;
    SaveSystem.save();
    state.newGame();
    expect(SaveSystem.load()).toBe(true);
    expect([state.rating, state.sushiOwned, state.nightScene]).toEqual([2, true, 'Sushi']);
  });

  it('the Full Bar costs $1,200 and needs the restaurant', () => {
    Object.assign(state, { money: 1200, truckOwned: true });
    expect([FULL_BAR.cost, buyFullBar(state), chooseLocation(state, 'sushi')]).toEqual([1200, false, false]);
    state.sushiOwned = true;
    expect([buyFullBar(state), state.money, state.hasFullBar, buyFullBar(state)]).toEqual([true, 0, true, false]);
  });
});

describe('saves', () => {
  it('a v11 save loads with its progress intact and neither upgrade owned', () => {
    expect(v11Save.version).toBe(SAVE_VERSION - 1);
    expect(loadSave(v11Save)).toBe(true);
    for (const k of ['day', 'money', 'boatLevel', 'rodLevel', 'grillLevel', 'rating', 'truckOwned', 'tonightLocation', 'hasSmoothieStation', 'shrimpStock', 'bakedBefore', 'derbyBestScore'] as const) {
      expect(state[k], k).toBe(v11Save[k]);
    }
    expect([state.sushiOwned, state.hasFullBar]).toEqual([false, false]);
  });

  it('a save that claims the restaurant without the truck, or the bar without the restaurant, gets neither', () => {
    expect(loadSave({ ...v11Save, version: 12, truckOwned: false, sushiOwned: true, hasFullBar: true, tonightLocation: 'sushi' })).toBe(true);
    expect([state.sushiOwned, state.hasFullBar, state.tonightLocation]).toEqual([false, false, 'grill']);
    expect(loadSave({ ...v11Save, version: 12, hasFullBar: true, tonightLocation: 'sushi' })).toBe(true);
    expect([state.sushiOwned, state.hasFullBar, state.tonightLocation, state.nightScene]).toEqual([false, false, 'grill', 'Cooking']);
  });
});
