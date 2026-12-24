import { expect, it } from 'vitest';
import { hallasan, seongsan } from '../src/render3d/art/backdrops';

it('mountain outlines are finite from edge to edge', () => {
  for (const half of [9, 11, 50, 74]) for (let x = -half; x <= half; x++) {
    for (const [name, ridge] of Object.entries({ seongsan, hallasan })) {
      expect(ridge(x, 0, half, 11), `${name}(${x}) with half width ${half} is not a height. ROOT CAUSE: a fractional power of a number that rounding pushed below 0. FIX: clamp the base at 0.`).toBeGreaterThanOrEqual(0);
    }
  }
});
