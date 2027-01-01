// Playing with the dock cat (docs/specs/09c-interactive-cat-companion.md): the laser dot, the chase, the pounce and the belly rub.
import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { CHASE, CUDDLE, HARBOR_HOMES, HARBOR_STRIP, HARBOR_STRIP_3D, NIGHT_STRIP } from '../src/config/catCareData';
import { aimDot, CatChase, touchKind, type CatHooks } from '../src/systems/CatChase';
import { GrillMinigame } from '../src/systems/GrillMinigame';
import { seeded } from '../src/systems/Weather';

const STRIP = { x0: 0, x1: 90 };
const cat = (home = 20, seed = 1, hooks: CatHooks = {}, strip = STRIP) => new CatChase(strip, home, seeded(seed), hooks);
/** Run `sec` seconds, calling `each(t)` before every frame. */
function run(c: CatChase, sec: number, each: (t: number) => void = () => {}, fps = 60): void {
  for (let i = 0; i < Math.round(sec * fps); i++) { each(i / fps); c.update(1 / fps); }
}

describe('the chase', () => {
  /** Runs, stops and turns, as straight lines between points of [second, x]. */
  const POINTS = [[0, 20], [1, 80], [3, 80], [3.5, 10], [6, 10], [7, 60], [7.5, 30], [10, 34], [11, 85], [14, 85]];
  const path = (t: number) => {
    const i = Math.max(1, POINTS.findIndex(([at]) => at >= t)), [t0, a] = POINTS[i - 1], [t1, b] = POINTS[i];
    return a + ((b - a) * (t - t0)) / (t1 - t0);
  };

  it('plays the same at 30, 60 and 144 frames a second', () => {
    const [a, b, c] = [30, 60, 144].map((fps) => { const k = cat(); run(k, 14, (t) => k.setDot(path(t)), fps); return [k.pounces, k.catches]; });
    expect(a[0]).toBeGreaterThan(3);
    expect(b).toEqual(a);
    expect(c).toEqual(a);
  });

  it('pounces within 3 seconds on a dot that stops, from anywhere to anywhere', () => {
    for (const strip of [STRIP, HARBOR_STRIP, HARBOR_STRIP_3D.plain, HARBOR_STRIP_3D.mirrored, NIGHT_STRIP]) for (let i = 0; i <= 10; i++) for (let j = 0; j <= 10; j++) {
      const at = (k: number) => strip.x0 + ((strip.x1 - strip.x0) * k) / 10, k = cat(at(i), 1, {}, strip);
      run(k, 3, () => k.setDot(at(j)));
      expect(k.pounces, `${at(i)} to ${at(j)}`).toBeGreaterThan(0);
      expect(k.catches).toBeGreaterThan(0);
    }
  });

  it('skids when the dot doubles back', () => {
    const k = cat(5), acts = new Set<string>();
    run(k, 2, (t) => { k.setDot(t < 0.8 ? 85 : 5); acts.add(k.act); });
    expect(acts).toContain('skid');
    const calm = cat(5), calmActs = new Set<string>();
    run(calm, 2, () => { calm.setDot(85); calmActs.add(calm.act); });
    expect(calmActs).not.toContain('skid');
  });

  it('reaches top speed in half a second and never passes it', () => {
    const k = cat(0), speeds: number[] = [];
    run(k, 0.8, () => { k.setDot(90); speeds.push(Math.abs(k.speed)); });
    expect(Math.max(...speeds)).toBeLessThanOrEqual(CHASE.topSpeed + 1e-6);
    expect(speeds[31]).toBeCloseTo(CHASE.topSpeed, 0);
  });

  it('sits up proud on a catch, and misses a dot that slips away', () => {
    const won = cat(20), acts = new Set<string>();
    run(won, 3, () => { won.setDot(30); acts.add(won.act); });
    expect(acts).toContain('proud');
    const lost = cat(20);
    run(lost, 3, () => lost.setDot(lost.act === 'pounce' ? 80 : 30));
    expect(lost.pounces).toBeGreaterThan(0);
    expect(lost.catches).toBe(0);
  });

  it('counts three pounces as play, with or without a catch', () => {
    for (const slip of [false, true]) {
      const played = vi.fn(), k = cat(20, 1, { played });
      while (k.pounces < 2) { k.setDot(slip && k.act === 'pounce' ? 80 : 30); k.update(1 / 60); }
      expect(played).not.toHaveBeenCalled();
      while (k.pounces < 3) { k.setDot(slip && k.act === 'pounce' ? 80 : 30); k.update(1 / 60); }
      expect(played).toHaveBeenCalledTimes(1);
      expect(k.catches > 0).toBe(!slip);
    }
  });

  it('keeps him on his strip whatever happens', () => {
    const rng = seeded(7), k = cat(20);
    run(k, 240, () => {
      const r = rng();
      if (r < 0.05) k.setDot(rng() * 400 - 150);
      else if (r < 0.06) k.setDot(null);
      else if (r < 0.065) k.feed();
      else if (r < 0.07) k.press();
      else if (r < 0.08) k.release();
      else if (r < 0.085) k.rollYarn();
      expect(k.x).toBeGreaterThanOrEqual(STRIP.x0);
      expect(k.x).toBeLessThanOrEqual(STRIP.x1);
      if (k.dot !== null) { expect(k.dot).toBeGreaterThanOrEqual(STRIP.x0); expect(k.dot).toBeLessThanOrEqual(STRIP.x1); }
    });
  });
});

describe('back to his day', () => {
  it.each(HARBOR_HOMES.map((home, mode) => ({ home, mode })))('returns to routine $mode 4 seconds after the laser goes off', ({ home }) => {
    const k = cat(home, 1, {}, HARBOR_STRIP), far = home > (HARBOR_STRIP.x0 + HARBOR_STRIP.x1) / 2 ? HARBOR_STRIP.x0 : HARBOR_STRIP.x1;
    run(k, 5, () => k.setDot(far));
    k.setDot(null);
    run(k, CHASE.settleSec - 0.1);
    expect(k.busy).toBe(true);
    run(k, 0.2);
    expect(k.busy).toBe(false);
    expect(k.x).toBeCloseTo(home, 0);
  });

  it('leaves the routine alone until somebody plays', () => {
    const k = cat();
    run(k, 30);
    expect([k.act, k.x, k.busy]).toEqual(['routine', 20, false]);
  });
});

describe('the laser at night', () => {
  it('changes nothing on the grill in ten seconds', () => {
    const night = (laser: boolean) => {
      const spy = vi.spyOn(Math, 'random').mockImplementation(seeded(3));
      const grill = new GrillMinigame(3), k = cat(300, 1, {}, NIGHT_STRIP), trail: number[] = [];
      grill.slots[0].fish = { id: 1, tier: 1, species: 'jeju-mackerel' }; grill.slots[1].fish = { id: 2, tier: 3, species: 'jeju-mackerel' };
      run(k, 10, (t) => { if (laser) k.setDot(300 + Math.sin(t * 3) * 30); grill.lidClosed = t > 2 && t < 7; grill.update(1 / 60); trail.push(grill.temp, grill.slots[0].cook, grill.slots[1].cook); });
      const after = { trail, next: Math.random() };
      spy.mockRestore();
      return after;
    };
    expect(night(true)).toEqual(night(false));
  });

  it('shows the dot only on the strip, off cards and off food', () => {
    const band = { ...NIGHT_STRIP, y0: 90, y1: 125 }, food = [{ x: 300, y: 100, w: 20, h: 12 }];
    expect(aimDot({ x: 280, y: 110 }, band, food, false)).toBe(280);
    expect(aimDot({ x: band.x0 - 1, y: 110 }, band, food, false)).toBeNull();
    expect(aimDot({ x: band.x1 + 1, y: 110 }, band, food, false)).toBeNull();
    expect(aimDot({ x: 280, y: 89 }, band, food, false)).toBeNull();
    expect(aimDot({ x: 280, y: 126 }, band, food, false)).toBeNull();
    expect(aimDot({ x: 310, y: 106 }, band, food, false)).toBeNull();
    expect(aimDot({ x: 280, y: 110 }, band, food, true)).toBeNull();
  });

  it('has a key of its own', () => {
    const files = readdirSync('src', { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.ts') && !f.startsWith('demo'));
    const users = files.filter((f) => /['"]KeyV['"]|key(?:\.toLowerCase\(\))? === ['"]v['"]/.test(readFileSync(`src/${f}`, 'utf8')));
    expect(users.map((f) => f.replace(/\\/g, '/'))).toEqual(['config/controlsData.ts']);
  });
});

describe('petting', () => {
  it('tells a pet from a belly rub at half a second, for him alone', () => {
    expect(touchKind('cat', CUDDLE.holdSec - 0.01)).toBe('pet');
    expect(touchKind('cat', CUDDLE.holdSec)).toBe('belly');
    expect(touchKind('queen', 2)).toBe('pet');
  });

  it('still pets and purrs on a click', () => {
    const hooks = { petted: vi.fn(), purr: vi.fn(), hearts: vi.fn() }, k = cat(20, 1, hooks);
    k.press();
    run(k, 0.3);
    k.release();
    expect(k.act).toBe('pet');
    expect([hooks.petted, hooks.purr, hooks.hearts].map((f) => f.mock.calls.length)).toEqual([1, 1, 1]);
  });

  it('rolls over when held, then loafs or makes two mad dashes', () => {
    const ends = { loaf: 0, zoomies: 0 };
    for (let seed = 0; seed < 100; seed++) {
      const petted = vi.fn(), k = cat(20 + (seed % 60), seed, { petted }), acts: string[] = [];
      k.press();
      run(k, 0.45);
      expect(k.act).not.toBe('belly');
      run(k, 0.1);
      expect(k.act).toBe('belly');
      k.release();
      run(k, 14, () => { if (acts.at(-1) !== k.act) acts.push(k.act); expect(k.x).toBeGreaterThanOrEqual(0); expect(k.x).toBeLessThanOrEqual(90); });
      const end = acts[1] as 'loaf' | 'zoomies';
      expect(['loaf', 'zoomies']).toContain(end);
      expect(k.dashes).toBe(end === 'zoomies' ? 2 : 0);
      expect(petted).toHaveBeenCalledTimes(1);
      expect(k.busy).toBe(false);
      ends[end] += 1;
    }
    expect(ends.loaf).toBeGreaterThan(10);
    expect(ends.zoomies).toBeGreaterThan(10);
  });
});

describe('food and yarn', () => {
  it('finishes his meal whatever is pressed meanwhile', () => {
    const hooks = { crunch: vi.fn(), purr: vi.fn() }, k = cat(20, 1, hooks);
    k.feed();
    run(k, 0.4);
    k.sniff();
    expect(k.rollYarn()).toBe(false);
    run(k, 3);
    expect([hooks.crunch, hooks.purr].map((f) => f.mock.calls.length)).toEqual([1, 1]);
  });

  it('keeps a held belly rub waiting until he has swallowed', () => {
    const crunch = vi.fn(), k = cat(20, 1, { crunch });
    k.feed();
    k.press();
    run(k, 1.6);
    expect([k.act, crunch.mock.calls.length]).toEqual(['eat', 1]);
    run(k, 0.8);
    expect(k.act).toBe('belly');
  });

  it('leaves a resting ball for the dot', () => {
    const k = cat(40);
    k.rollYarn();
    run(k, 3, () => k.setDot(20));
    expect(k.yarn?.rest).toBe(true);
    run(k, 3, () => k.setDot(20));
    expect(k.pounces).toBeGreaterThan(0);
  });

  it('counts play across screens', () => {
    const played = vi.fn(), tally = { pounces: 0, rolls: 0 };
    for (let i = 0; i < 2; i++) new CatChase(STRIP, 20, seeded(1), { played }, tally).rollYarn();
    expect(played).toHaveBeenCalledTimes(1);
  });

  it('eats, crunches once, then purrs with hearts', () => {
    const hooks = { crunch: vi.fn(), purr: vi.fn(), hearts: vi.fn() }, k = cat(20, 1, hooks);
    k.feed();
    expect(k.act).toBe('eat');
    run(k, 1.8);
    expect(k.act).toBe('happy');
    run(k, 10);
    expect([hooks.crunch, hooks.purr, hooks.hearts].map((f) => f.mock.calls.length)).toEqual([1, 1, 1]);
    expect(k.busy).toBe(false);
  });

  it('bats each roll back, and tangles on the fifth hit', () => {
    const played = vi.fn(), k = cat(40, 1, { played }), acts: string[] = [];
    for (let roll = 1; roll <= 5; roll++) {
      expect(k.rollYarn()).toBe(true);
      expect(k.rollYarn()).toBe(false);
      expect(played).toHaveBeenCalledTimes(Math.floor(roll / 2));
      run(k, 3, () => acts.push(k.act));
    }
    expect(acts).toContain('bat');
    expect(acts).toContain('tangle');
    run(k, 5);
    expect([k.yarn, k.busy]).toEqual([null, false]);
  });
});
