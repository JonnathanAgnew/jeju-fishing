// Spec 02b, Part 3: three rings, up to three casts each, and three rivals beside you.
import { beforeEach, describe, expect, it } from 'vitest';
import v10Save from './fixtures/save-v10.json';
import { CAST, DERBY, DERBY_RIVALS, PURSES, QUICK_CAST, RINGS } from '../src/config/derbyData';
import { SAVE_KEY } from '../src/config/gameConfig';
import { state } from '../src/state/GameState';
import { SaveSystem } from '../src/state/SaveSystem';
import { calmPower, DerbyRound, fillAfter, fillFor, medalFor, powerAt, type CastResult } from '../src/systems/DerbyCast';
import { DerbyRivals } from '../src/systems/DerbyRivals';
import { settleDerby } from '../src/systems/PierActivities';

const MIDDLE = 45;
beforeEach(() => { localStorage.clear(); state.newGame(); });

/** Cast so the bobber comes down `off` metres past the center of ring `target` (the one being played by default). */
function castAt(round: DerbyRound, off = 0, target = round.aim): CastResult {
  round.launch(0.5, MIDDLE);
  const f = round.flight!;
  expect(f).toBeTruthy();
  // Bend the flight onto the spot: where the ring will be when it lands, plus the offset.
  const at = round.rings[target].at(round.clock + f.land);
  f.ax = f.az = 0;
  f.vx = (at.x + off) / f.land;
  f.vz = at.z / f.land;
  let r: ReturnType<DerbyRound['fly']> = null;
  while (r === null || r === 'skip') r = round.fly(1 / 60);
  return r;
}
const gold = (r: DerbyRound) => castAt(r);
const inner = (r: DerbyRound) => castAt(r, 1.6);
const miss = (r: DerbyRound) => castAt(r, 9);

describe('three casts at a ring', () => {
  it('keep the best one', () => {
    const r = DerbyRound.forDay(7, 0);
    expect(miss(r).points).toBe(0);
    expect(r.next()).toBe('same');
    expect(inner(r).zone).toBe('inner');
    expect(r.next()).toBe('same');
    expect(miss(r).best).toBe(false);
    expect(r.score).toBe(DERBY.points.inner);
    expect(r.next()).toBe('ring');
    expect([r.aim, r.here, r.score]).toEqual([1, 0, DERBY.points.inner]);
  });

  it('a gold moves on at once, on the first cast and on the second', () => {
    const first = DerbyRound.forDay(7, 0);
    expect(gold(first).zone).toBe('gold');
    expect(first.next()).toBe('ring');
    const second = DerbyRound.forDay(7, 1);
    miss(second);
    expect(second.next()).toBe('same');
    gold(second);
    expect(second.next()).toBe('ring');
  });

  it('make a round of 3 to 9 casts', () => {
    for (const [shot, casts] of [[gold, 3], [miss, 9]] as const) {
      const r = DerbyRound.forDay(14, 0);
      let state: string;
      do { shot(r); state = r.next(); } while (state !== 'over');
      expect(r.casts).toBe(casts);
      r.launch(0.5, MIDDLE);
      expect(r.flight).toBeNull();
    }
  });

  it('landing in another ring scores 0', () => {
    const r = DerbyRound.forDay(7, 0);
    expect(castAt(r, 0, 2)).toMatchObject({ zone: 'miss', points: 0 });
    expect(r.score).toBe(0);
  });

  it('feel the same wind until the next ring', () => {
    for (let day = 1; day <= 50; day++) {
      const r = DerbyRound.forDay(day, 0);
      for (let ring = 0; ring < 3; ring++) {
        const wind = { ...r.wind };
        miss(r); r.next(); expect(r.wind).toEqual(wind);
        miss(r); r.next(); expect(r.wind).toEqual(wind);
        miss(r); r.next();
        if (ring < 2) expect(r.wind).not.toEqual(wind);
      }
    }
  });
});

describe('the power bar', () => {
  /** Seconds of holding that land on a distance in calm air at a middle angle. */
  const holdFor = (dist: number) => fillFor(calmPower(dist)) * CAST.powerSweep;
  /** Every distance a ring's center can float at. */
  const distances = (ring: number) => {
    const { x, z, driftX, driftZ } = RINGS[ring], out: number[] = [];
    for (const home of x) for (const dx of [-driftX, 0, driftX]) for (const dz of [-driftZ, 0, driftZ]) out.push(Math.hypot(home + dx, z + dz));
    return out;
  };
  /** Where a calm cast comes down after a hold. */
  const calmLanding = (held: number) => {
    const r = new DerbyRound('practice', () => 0.5);
    r.winds = r.winds.map(() => ({ knots: 0, angle: 0 }));
    r.launch(powerAt(fillAfter(held)), MIDDLE);
    const p = r.bobber(r.flightEnd);
    return Math.hypot(p.x, p.z);
  };

  it('reaches the near ring\'s center after 1.7 to 2.3 seconds wherever it floats, and the others later', () => {
    for (const d of distances(0)) {
      expect(holdFor(d)).toBeGreaterThanOrEqual(1.7);
      expect(holdFor(d)).toBeLessThanOrEqual(2.3);
      expect(calmLanding(holdFor(d))).toBeCloseTo(d, 1);
    }
    expect(Math.min(...distances(1).map(holdFor))).toBeGreaterThan(Math.max(...distances(0).map(holdFor)));
    expect(Math.min(...distances(2).map(holdFor))).toBeGreaterThan(Math.max(...distances(1).map(holdFor)));
    expect(holdFor(CAST.reachMax)).toBeCloseTo(4.2);
  });

  it('never scores at the near ring on a hold under 1.1 seconds', () => {
    const edge = Math.min(...distances(0)) - RINGS[0].r.outer;
    for (let held = 0.1; held < 1.1; held += 0.02) expect(calmLanding(held)).toBeLessThan(edge);
  });
});

describe('the rivals', () => {
  it('play by the same limits: up to 3 casts a ring, stopping at a gold', () => {
    for (let day = 1; day <= 200; day++) {
      for (const rival of DerbyRivals.forDay(DerbyRound.forDay(day, 0), day, 0).casts) for (const casts of rival) {
        expect(casts.length).toBeGreaterThanOrEqual(1);
        expect(casts.length).toBeLessThanOrEqual(DERBY.chances);
        casts.forEach((c, i) => { if (c.zone === 'gold') expect(i).toBe(casts.length - 1); });
        if (casts.length < DERBY.chances) expect(casts[casts.length - 1].zone).toBe('gold');
      }
    }
  });

  /** Play a day's round, spending `seconds` in all. Returns the rivals' final board, and how late they ever finished a ring. */
  function playOut(day: number, seconds: number) {
    const round = DerbyRound.forDay(day, 0), rivals = DerbyRivals.forDay(round, day, 0);
    let late = 0;
    for (let ring = 0; ring < 3; ring++) {
      rivals.startRing(ring);
      for (let t = 0; t < seconds / 3; t += 1 / 30) { round.update(1 / 30); rivals.update(1 / 30); }
      rivals.finishRing();
      let after = 0;
      while (!rivals.idle) { rivals.update(1 / 60); after += 1 / 60; }
      late = Math.max(late, after);
    }
    return { board: DERBY_RIVALS.map((_, i) => rivals.score(i)), totals: DERBY_RIVALS.map((_, i) => rivals.total(i)), late };
  }

  it('score the same whether you take 20 seconds or 5 minutes, and finish each ring within a second of you', () => {
    for (let day = 7; day <= 70; day += 7) {
      const quick = playOut(day, 20), slow = playOut(day, 300);
      expect(quick.board).toEqual(slow.board);
      expect(quick.board).toEqual(quick.totals);
      expect(Math.max(quick.late, slow.late)).toBeLessThanOrEqual(1);
    }
    expect(playOut(7, 0).late).toBeLessThanOrEqual(1);
    expect(QUICK_CAST.rush + QUICK_CAST.flight).toBeLessThan(1);
  });

  it('have medians near 550, 850 and 1,150 over 1,000 days, in that order', () => {
    const scores: number[][] = DERBY_RIVALS.map(() => []);
    for (let day = 1; day <= 1000; day++) {
      const rivals = DerbyRivals.forDay(DerbyRound.forDay(day, 0), day, 0);
      scores.forEach((s, i) => s.push(rivals.total(i)));
    }
    const median = scores.map((s) => s.sort((a, b) => a - b)[500]);
    expect(DERBY_RIVALS.map((r) => [r.name, r.median])).toEqual([['Kwame', 550], ['Layla', 850], ['Kenji', 1150]]);
    expect(median[0]).toBeLessThan(median[1]);
    expect(median[1]).toBeLessThan(median[2]);
    median.forEach((m, i) => expect(Math.abs(m - DERBY_RIVALS[i].median), `${DERBY_RIVALS[i].name}: ${m}`).toBeLessThanOrEqual(100));
  });

  it('the board puts the best first and gives you the tie', () => {
    const rivals = DerbyRivals.forDay(DerbyRound.forDay(7, 0), 7, 0);
    const rows = rivals.standings(rivals.total(2), true);
    expect(rows.map((r) => r.place)).toEqual([1, 2, 3, 4]);
    expect(rows.findIndex((r) => r.you)).toBeLessThan(rows.findIndex((r) => r.name === 'Kenji'));
  });
});

describe('the purse', () => {
  it('pays $75, $160 and $300 at 450, 900 and 1,400', () => {
    expect([449, 450, 899, 900, 1399, 1400, 1800].map((s) => medalFor(s).cash)).toEqual([0, 75, 75, 160, 160, 300, 300]);
    expect(PURSES.map((p) => p.medal)).toEqual(['gold', 'silver', 'bronze']);
  });

  it('leaving early pays for the rings already scored, once, and saves the best score', () => {
    const r = DerbyRound.forDay(7, 0);
    gold(r);
    r.next();
    miss(r);
    const before = state.money;
    expect(settleDerby(r, true)).toBe(75);
    expect(settleDerby(r, true)).toBe(0);
    expect(state.money).toBe(before + 75);
    expect(state.derbyBestScore).toBe(500);
  });

  it('a round without a purse still records the best score', () => {
    const r = DerbyRound.forDay(8, 0);
    gold(r);
    const before = state.money;
    expect(settleDerby(r, false)).toBe(0);
    expect([state.money, state.derbyBestScore]).toEqual([before, 500]);
  });
});

describe('best scores from before', () => {
  it.each([[10, 1750, 1400], [10, 1950, 1560], [11, 1700, 1700], [11, 9999, 1800]])('a v%i best of %i loads as %i', (version, was, now) => {
    localStorage.setItem(SAVE_KEY, JSON.stringify({ ...v10Save, version, derbyBestScore: was }));
    expect(SaveSystem.load()).toBe(true);
    expect(state.derbyBestScore).toBe(now);
  });
});

describe('practice', () => {
  it('allows 20 casts at any ring, scores nothing and saves nothing', () => {
    const r = new DerbyRound('practice'), before = JSON.stringify(state.toSave());
    for (let i = 0; i < 20; i++) {
      r.face(i % 3);
      expect(r.aim).toBe(i % 3);
      gold(r);
      expect(r.next()).toBe('same');
    }
    expect([r.casts, r.score, r.over]).toEqual([20, 0, false]);
    expect(settleDerby(r, true)).toBe(0);
    expect(JSON.stringify(state.toSave())).toBe(before);
  });
});
