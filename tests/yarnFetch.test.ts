// Fetch with the yarn on the open pier (docs/specs/14-open-scenic-harbor.md): how the ball flies, bounces and rolls, and how he
// runs it down, catches it and brings it back, throw after throw.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CARE_POINTS, CHASE, FETCH, HARBOR_STRIP, HARBOR_STRIP_3D } from '../src/config/catCareData';
import { state } from '../src/state/GameState';
import { playedWithCat } from '../src/systems/CatCare';
import { CatChase, type CatAct, type CatHooks } from '../src/systems/CatChase';
import { seeded } from '../src/systems/Weather';
import { type Ball, flick, lobTo, resting, stepBall } from '../src/systems/YarnBall';

const STRIP = { x0: 0, x1: 200 }, STEP = 1 / 120;
const ball = (over: Partial<Ball> = {}): Ball => ({ x: 40, h: 0, vx: 0, vh: 0, bounces: 0, turn: 0, ...over });
/** Every step of its way until it lies still. */
function fly(b: Ball, strip = STRIP): Ball[] {
  const path = [{ ...b }];
  while (!resting(b) && path.length < 5000) { stepBall(b, strip, STEP); path.push({ ...b }); }
  return path;
}

describe('the ball', () => {
  it('rises and falls in an arc, and a lob first comes down where it was aimed', () => {
    for (const to of [45, 90, 190]) {
      const from = ball({ x: 20 }), path = fly({ ...from, ...lobTo(from, to) }), down = path.find((b) => b.bounces === 1)!, top = Math.max(...path.map((b) => b.h));
      expect(Math.abs(down.x - to), `aimed at ${to}`).toBeLessThan(2);
      expect(top).toBeGreaterThan(6);
      expect(top).toBeLessThanOrEqual(FETCH.ceiling);
    }
  });

  it('bounces lower each time, then rolls to a stop', () => {
    const path = fly(ball({ vx: 90, vh: 140 })), tops: number[] = [];
    for (const b of path) tops[b.bounces] = Math.max(tops[b.bounces] ?? 0, b.h);
    const hops = tops.filter((h) => h > 0);
    expect(hops.length).toBeGreaterThanOrEqual(3);
    for (let i = 1; i < hops.length; i++) expect(hops[i]).toBeLessThan(hops[i - 1]);
    const rolling = path.filter((b) => b.h === 0 && b.vh === 0 && b.vx !== 0);
    expect(rolling.length * STEP).toBeGreaterThan(0.3);
    expect(path.at(-1)).toMatchObject({ h: 0, vx: 0, vh: 0 });
    expect(path.length * STEP).toBeLessThan(6);
  });

  it('comes back from either end of the pier and never leaves it', () => {
    for (const vx of [-300, 300]) {
      const path = fly(ball({ x: 100, vx, vh: 120 }));
      for (const b of path) { expect(b.x).toBeGreaterThanOrEqual(STRIP.x0 + FETCH.radius); expect(b.x).toBeLessThanOrEqual(STRIP.x1 - FETCH.radius); }
      expect(path.some((b) => b.vx * vx < 0), 'turned back').toBe(true);
    }
  });

  it('keeps the wildest flick in the picture', () => {
    for (const h of [0, 20, FETCH.ceiling]) {
      const path = fly(ball({ x: 100, h, ...flick({ vx: 9000, vh: 9000 }, h) }));
      expect(Math.max(...path.map((b) => b.h))).toBeLessThanOrEqual(FETCH.ceiling + 0.5);
      expect(Math.max(...path.map((b) => Math.abs(b.vx)))).toBeLessThanOrEqual(FETCH.topSpeed);
    }
  });
});

describe('catch and return', () => {
  const YOU = 16;
  const cat = (hooks: CatHooks = {}, strip = STRIP, home = 60) => { const k = new CatChase(strip, home, seeded(1), hooks); k.takeYarn(strip.x0 + YOU); return k; };
  /** Run until he has laid it at your feet again. Returns each act in the order it came. */
  function fetched(k: CatChase, fps = 60, max = 12): { acts: CatAct[]; sec: number } {
    const acts: CatAct[] = [], had = k.returns;
    let sec = 0;
    while (k.returns === had && sec < max) { if (acts.at(-1) !== k.act) acts.push(k.act); k.update(1 / fps); sec += 1 / fps; }
    return { acts, sec };
  }

  it('waits with the ball in your hand, then sprints, leaps, carries it back and drops it at your feet', () => {
    const hooks = { hearts: vi.fn(), purr: vi.fn(), returned: vi.fn(), played: vi.fn(), bounced: vi.fn() }, k = cat(hooks);
    expect([k.act, k.yarn?.where, k.facing]).toEqual(['wait', 'hand', 1]);
    k.update(0.1);
    expect(k.facing).toBe(-1);
    expect(k.lobYarn(150)).toBe(true);
    expect(k.act).toBe('fetch');
    let fastest = 0, carried = 0;
    const acts: CatAct[] = [k.act];
    while (!k.returns) {
      k.update(1 / 60);
      if (acts.at(-1) !== k.act) acts.push(k.act);
      if (k.act === 'fetch') fastest = Math.max(fastest, Math.abs(k.speed));
      if (k.act === 'carry') { carried += 1; expect(k.yarn?.where).toBe('mouth'); }
    }
    expect(acts).toEqual(['fetch', 'leap', 'carry', 'drop']);
    expect(fastest).toBeGreaterThanOrEqual(CHASE.zoomSpeed);
    expect(carried).toBeGreaterThan(20);
    expect(k.yarn).toMatchObject({ where: 'hand', x: YOU, h: 0 });
    expect(Math.abs(k.x - YOU)).toBeCloseTo(FETCH.dropGap, 0);
    expect([hooks.hearts, hooks.purr, hooks.returned, hooks.played].map((f) => f.mock.calls.length)).toEqual([1, 1, 1, 1]);
    expect(hooks.bounced).toHaveBeenCalled();
  });

  it('fetches a ball that is laid down or rolled along the planks', () => {
    for (const v of [{ vx: 0, vh: 0 }, { vx: 120, vh: 0 }, { vx: -120, vh: -40 }]) {
      const k = cat();
      k.liftYarn(120, 0);
      k.flickYarn(v);
      expect(fetched(k).sec, JSON.stringify(v)).toBeLessThan(8);
      expect(k.returns, 'ROOT CAUSE: he waits for a bounce that never comes. FIX: throwYarn() in CatChase.ts.').toBe(1);
    }
  });

  it('can be thrown again and again, the moment he lets go', () => {
    const k = cat(), rng = seeded(4);
    for (let n = 1; n <= 25; n++) {
      expect(n % 2 ? k.lobYarn(rng() * 200) : k.flickYarn({ vx: rng() * 600 - 300, vh: rng() * 300 - 100 })).toBe(true);
      expect(k.lobYarn(50), 'while he has it').toBe(false);
      expect(fetched(k).sec).toBeLessThan(8);
      expect(k.returns).toBe(n);
    }
  });

  it.each([HARBOR_STRIP, HARBOR_STRIP_3D.plain, HARBOR_STRIP_3D.mirrored])('brings it back from the far end of %o in good time', (strip) => {
    const k = cat({}, strip, strip.x0 + 60);
    k.lobYarn(strip.x1);
    expect(fetched(k).sec).toBeLessThan(6);
  });

  it('plays the same at 30 and 144 frames a second', () => {
    const at = (fps: number) => { const k = cat(); k.lobYarn(140); return fetched(k, fps).sec; };
    expect(Math.abs(at(30) - at(144))).toBeLessThan(0.05);
  });

  it('follows the hand while it is lifted, inside the pier and the picture', () => {
    const k = cat();
    k.liftYarn(900, 900);
    expect(k.yarn).toMatchObject({ x: STRIP.x1 - FETCH.radius, h: FETCH.ceiling });
    k.update(0.1);
    expect([k.act, k.facing]).toEqual(['wait', 1]);
    k.liftYarn(50, -20);
    expect(k.yarn).toMatchObject({ x: 50, h: 0 });
  });

  it('lets go for a pet or a treat, then picks it up again', () => {
    for (const stop of [(k: CatChase) => { k.press(); k.release(); }, (k: CatChase) => k.feed()]) {
      const k = cat();
      k.lobYarn(150);
      while (k.act !== 'carry') k.update(1 / 60);
      stop(k);
      expect(k.yarn?.where).toBe('loose');
      expect(fetched(k).sec).toBeLessThan(11);
      expect(k.returns).toBe(1);
    }
  });

  it('puts the yarn away when asked, or when nobody throws it, and goes back to his day', () => {
    const stowed = vi.fn(), k = cat({ stowed });
    k.lobYarn(150);
    k.update(0.2);
    k.stowYarn();
    expect([k.yarn, k.act]).toEqual([null, 'sit']);
    for (let i = 0; i < 60 * (CHASE.settleSec + 1); i++) k.update(1 / 60);
    expect(k.busy).toBe(false);
    k.takeYarn(YOU);
    for (let i = 0; i < 60 * (FETCH.stowSec + CHASE.settleSec + 1); i++) k.update(1 / 60);
    expect(stowed).toHaveBeenCalledTimes(1);
    expect([k.yarn, k.busy]).toEqual([null, false]);
  });

  it('has eyes for the yarn alone while it is out', () => {
    const k = cat();
    for (let i = 0; i < 120; i++) { k.setDot(190); k.update(1 / 60); }
    expect([k.act, k.pounces]).toEqual(['wait', 0]);
  });
});

describe('the bond', () => {
  beforeEach(() => state.newGame());
  it('grows with the first catch of the day, and no further however often he brings it back', () => {
    const k = new CatChase(STRIP, 60, seeded(1), { played: () => playedWithCat(state) });
    k.takeYarn(16);
    for (let n = 0; n < 3; n++) { k.lobYarn(120); while (k.returns === n) k.update(1 / 60); }
    expect(state.catCare).toMatchObject({ bond: CARE_POINTS.play, today: { play: true } });
  });
});
