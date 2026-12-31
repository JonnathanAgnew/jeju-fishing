// Spec 11, Part 1: the gamepad.
import { describe, expect, it } from 'vitest';
import { MINIGAME } from '../src/config/fishData';
import { RODS } from '../src/config/upgradeData';
import { stepNeedle, type NeedleInput } from '../src/systems/FightNeedle';

describe('the needle on a stick', () => {
  const LONG = 1e6; // a bar with no end in reach, so only the steering is measured
  const key = (dir: number): NeedleInput => ({ left: dir < 0, right: dir > 0, target: null });
  const stick = (s: number): NeedleInput => ({ left: false, right: false, target: null, stick: s });
  /** Speed after each frame, from the middle of the bar at speed `v`. */
  const speeds = (input: NeedleInput, rod: number, fps: number, v = 0, kick = 0) => {
    const n = { x: LONG / 2, v };
    return Array.from({ length: fps }, () => { stepNeedle(n, input, 1 / fps, rod, kick, LONG); return n.v; });
  };

  it.each(RODS.map((r) => [r.level, r.fightSpeed] as const))('at full tilt on rod Lv.%i equals a held key, at any frame rate and through a shake', (_, rod) => {
    for (const fps of [30, 60, 144]) for (const dir of [-1, 1]) for (const v of [0, 150, -150]) for (const kick of [0, 200]) {
      expect(speeds(stick(dir), rod, fps, v, kick)).toEqual(speeds(key(dir), rod, fps, v, kick));
    }
  });

  it.each(RODS.map((r) => [r.level, r.fightSpeed] as const))('never beats the keys\' top speed or acceleration on rod Lv.%i', (_, rod) => {
    const gain = (v: number[], from: number) => v.map((x, i) => x - (i ? v[i - 1] : from));
    for (const fps of [30, 60, 144]) {
      const keys = speeds(key(1), rod, fps), turn = gain(speeds(key(1), rod, fps, -MINIGAME.needleMaxSpeed), -MINIGAME.needleMaxSpeed);
      for (const s of [0.1, 0.4, 0.75, 1, 3]) {
        const run = speeds(stick(s), rod, fps);
        run.forEach((v, i) => expect(v).toBeLessThanOrEqual(keys[i] + 1e-9));
        expect(Math.max(...gain(run, 0))).toBeLessThanOrEqual(Math.max(...gain(keys, 0)) + 1e-9);
        // Turning around is the hardest pull there is.
        expect(gain(speeds(stick(s), rod, fps, -MINIGAME.needleMaxSpeed), -MINIGAME.needleMaxSpeed)[0]).toBeLessThanOrEqual(turn[0] + 1e-9);
      }
    }
  });

  it('a gentler push is a slower needle, and a resting stick leaves it to the mouse', () => {
    const top = [0.2, 0.5, 0.8, 1].map((s) => speeds(stick(s), 1, 60).at(-1)!);
    expect(top.every((v, i) => !i || v > top[i - 1])).toBe(true);
    const mouse: NeedleInput = { left: false, right: false, target: LONG };
    expect(speeds({ ...mouse, stick: 0 }, 1, 60)).toEqual(speeds(mouse, 1, 60));
  });
});
