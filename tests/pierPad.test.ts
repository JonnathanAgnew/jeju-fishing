// The gamepad in the pier side games: a tilted stick never outruns a held key.
import { describe, expect, it } from 'vitest';
import { TEAMS } from '../src/config/volleyballData';
import { DetectorHunt } from '../src/systems/DetectorHunt';
import { seeded } from '../src/systems/Weather';
import { VolleyMatch } from '../src/systems/Volleyball';

describe('walking with the stick', () => {
  const walked = (x: number, y = 0) => {
    const h = new DetectorHunt(seeded(4)), from = { x: h.x, y: h.y };
    for (let i = 0; i < 30; i++) h.walkKeys(1 / 60, x, y);
    return Math.hypot(h.x - from.x, h.y - from.y);
  };
  it('on the beach a half tilt walks slower than a key, and a full diagonal no faster', () => {
    expect(walked(0.5)).toBeGreaterThan(0);
    expect(walked(0.5)).toBeLessThan(walked(1) * 0.75);
    expect(walked(1, 1)).toBeLessThanOrEqual(walked(1) + 1e-6);
  });

  const ran = (dir: number) => {
    const m = new VolleyMatch(TEAMS[0], seeded(4));
    m.hit();
    const from = m.players.you.x;
    m.steer(dir);
    for (let i = 0; i < 10; i++) m.update(1 / 60);
    return m.players.you.x - from;
  };
  it('on the court a half tilt runs at half the pace, and nothing beats a full one', () => {
    expect(ran(1)).toBeGreaterThan(0);
    expect(ran(0.5)).toBeCloseTo(ran(1) / 2, 5);
    expect(ran(3)).toBeCloseTo(ran(1), 5);
  });
});
