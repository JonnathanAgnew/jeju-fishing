// Spec 02b, Part 2: better rods steer faster, in the water and in the fight.
import { describe, expect, it } from 'vitest';
import { MINIGAME } from '../src/config/fishData';
import { RODS, rodPerk } from '../src/config/upgradeData';
import { stepNeedle, type NeedleInput } from '../src/systems/FightNeedle';
import fishingScene from '../src/scenes/FishingScene.ts?raw';
import minigame from '../src/systems/CatchMinigame.ts?raw';
import upgradeScene from '../src/scenes/UpgradeShopScene.ts?raw';
import shopOverlay from '../src/ui/dom/shopOverlay.ts?raw';

const LONG = 5000; // a bar with no end in reach, so only the steering is measured
const HOLD: NeedleInput = { left: false, right: true, target: null };
const CHASE: NeedleInput = { left: false, right: false, target: LONG };
const FREE: NeedleInput = { left: false, right: false, target: null };

function run(speed: number, input: NeedleInput, seconds: number, fps = 60, n = { x: 0, v: 0 }) {
  for (let i = 0; i < Math.round(seconds * fps); i++) stepNeedle(n, input, 1 / fps, speed, 0, LONG);
  return n;
}
const inOrder = (values: number[]) => values.every((v, i) => !i || v > values[i - 1]);

describe('the hook', () => {
  it('moves faster sideways with every rod, from 70 to 110', () => {
    const speeds = RODS.map((r) => r.steerSpeed);
    expect(inOrder(speeds)).toBe(true);
    expect([speeds[0], speeds[5]]).toEqual([70, 110]);
  });
  it('steers by the rod both sinking and reeling', () => {
    expect(fishingScene.match(/state\.rod\.steerSpeed/g)?.length).toBeGreaterThanOrEqual(2);
  });
});

describe('the line in the catch fight', () => {
  it.each([['holding a key', HOLD], ['chasing the mouse', CHASE]] as const)('%s for a second, each rod gets further, and Lv.6 at least 1.4 times as far', (_, input) => {
    const reach = RODS.map((r) => run(r.fightSpeed, input, 1).x);
    expect(inOrder(reach)).toBe(true);
    expect(reach[5] / reach[0]).toBeGreaterThanOrEqual(1.4);
  });

  it('no rod slides further than Lv.1 after letting go at full speed', () => {
    const slide = (speed: number) => {
      const n = run(speed, HOLD, 3), from = n.x;
      return run(speed, FREE, 3, 60, n).x - from;
    };
    const first = slide(RODS[0].fightSpeed);
    for (const r of RODS) expect(slide(r.fightSpeed)).toBeLessThanOrEqual(first + 1);
  });

  it('Lv.1 feels as it did before rods had a speed', () => {
    // The steering this replaced: hold right for a second, then left for a second.
    let x = 130, v = 0;
    const n = { x: 130, v: 0 }, dt = 1 / 60;
    for (let i = 0; i < 120; i++) {
      const right = i < 60;
      v += (right ? MINIGAME.needleAccel : -MINIGAME.needleAccel) * dt;
      v -= v * Math.min(1, MINIGAME.needleDamping * dt);
      v = Math.max(-MINIGAME.needleMaxSpeed, Math.min(MINIGAME.needleMaxSpeed, v));
      x += v * dt;
      if (x < 0 || x > MINIGAME.barWidth) { x = Math.max(0, Math.min(MINIGAME.barWidth, x)); v = 0; }
      stepNeedle(n, { left: !right, right, target: null }, dt, RODS[0].fightSpeed);
    }
    expect(n.x).toBeCloseTo(x, 6);
  });

  it.each(RODS.map((r) => [r.level, r.fightSpeed] as const))('Lv.%i lands within 10 px at 60 and 144 frames a second', (_, speed) => {
    expect(Math.abs(run(speed, HOLD, 1, 60).x - run(speed, HOLD, 1, 144).x)).toBeLessThanOrEqual(10);
    expect(Math.abs(run(speed, CHASE, 1, 60).x - run(speed, CHASE, 1, 144).x)).toBeLessThanOrEqual(10);
  });

  it('the fight passes its rod\'s speed to the steering', () => { expect(minigame).toMatch(/stepNeedle\([^;]*this\.rod\.fightSpeed/); });
});

describe('the Harbor card', () => {
  it('every rod mentions the faster steering', () => {
    for (const r of RODS.slice(1)) expect(rodPerk(r)).toMatch(/steers? .*faster/i);
    expect(rodPerk(RODS[0])).toMatch(/steer/i);
    expect(shopOverlay + upgradeScene).toMatch(/rodPerk\(/);
  });
});
