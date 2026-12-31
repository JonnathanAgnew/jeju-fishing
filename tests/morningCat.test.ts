// The cat in the morning scene (docs/specs/09c-interactive-cat-companion.md): how long it runs, and what he brings.
import { describe, expect, it } from 'vitest';
import { GIFT, SHELLS } from '../src/config/catCareData';
import { DEFAULT_CAT } from '../src/config/catCosmeticsData';
import type { CatGift } from '../src/systems/CatCare';
import { catAt, fisherClock, giftLine, giftOpen, morningLength, WALK } from '../src/ui/cat/morningCat';

const gift = (over: Partial<CatGift> = {}): CatGift => ({ day: 3, kind: 'shell', shell: 1, cash: 0, given: true, ...over });
const fisherX = (g: CatGift | null, t: number) => WALK.x0 + (WALK.x1 - WALK.x0) * Math.min(1, fisherClock(g, t) / WALK.sec);
const CASES = [false, true].flatMap((lean) => [null, gift()].map((g) => ({ gift: g, lean, look: DEFAULT_CAT, collar: false })));

describe('the morning scene', () => {
  it('runs 1.5 seconds longer with a gift, and the fisher sets off that much later', () => {
    expect(morningLength(gift()) - morningLength(null)).toBeCloseTo(GIFT.extraSec);
    expect(fisherClock(null, 0.4)).toBe(0.4);
    expect(fisherClock(gift(), 0.4)).toBe(0);
    expect(fisherClock(gift(), 2)).toBeCloseTo(0.5);
    expect(giftOpen(GIFT.extraSec)).toBe(true);
  });

  it('keeps him on the dock, and leans only from best friends', () => {
    for (const m of CASES) {
      const leans: number[] = [];
      for (let t = 0; t < morningLength(m.gift); t += 1 / 60) {
        const c = catAt(m, t, fisherX(m.gift, t));
        expect(c.x).toBeGreaterThanOrEqual(12);
        expect(c.x).toBeLessThanOrEqual(84);
        leans.push(Math.abs(c.lean));
      }
      expect(Math.max(...leans) > 0).toBe(m.lean);
    }
  });

  it('never jumps him from one spot to another', () => {
    for (const m of CASES) for (let t = 1 / 60; t < morningLength(m.gift); t += 1 / 60) {
      const at = (s: number) => catAt(m, s, fisherX(m.gift, s)).x;
      expect(Math.abs(at(t) - at(t - 1 / 60)), `${t.toFixed(2)} s`).toBeLessThan(2);
    }
  });

  it('says what the gift was, and the money when there is some', () => {
    SHELLS.forEach((name, shell) => expect(giftLine(gift({ shell }))).toContain(name.toLowerCase()));
    expect(giftLine(gift({ cash: 5 }))).toContain('+$5');
    expect(giftLine(gift({ kind: 'treat', cash: 3 }))).toContain('+$3');
    expect(giftLine(gift({ kind: 'treat' }))).not.toContain('$');
    expect(giftLine(gift({ kind: 'cash', cash: 16 }))).toContain('$16');
  });
});
