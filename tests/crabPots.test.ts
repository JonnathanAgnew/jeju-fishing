// Spec 02b, Part 5: flat-price crab pots that three Perfect spots pay back.
import { beforeEach, describe, expect, it } from 'vitest';
import v10Save from './fixtures/save-v10.json';
import { LOOT_KINDS, POT_HAULS, type SpotGrade } from '../src/config/trapData';
import { SAVE_KEY } from '../src/config/gameConfig';
import { state } from '../src/state/GameState';
import { SaveSystem } from '../src/state/SaveSystem';
import { buyTrap, nextTrapCost, potsActivity } from '../src/systems/PierActivities';
import { cleanBonus, lootValue, PotHaul, rollLoot, type Loot } from '../src/systems/TrapHaul';
import { seeded } from '../src/systems/Weather';
import gearSheet from '../src/ui/dom/gearSheet.ts?raw';

const GRADES: SpotGrade[] = ['low', 'good', 'perfect'];
const same = (a: Loot, b: Loot) => LOOT_KINDS.every((k) => a[k] === b[k]);
beforeEach(() => { localStorage.clear(); state.newGame(); state.day = 12; });

describe('the price', () => {
  it('is $150 for the first, second and third pot, and there is no fourth', () => {
    state.money = 1000;
    for (let i = 1; i <= 3; i++) {
      expect(nextTrapCost()).toBe(150);
      expect(buyTrap()).toBe(true);
      expect(state.money).toBe(1000 - 150 * i);
    }
    expect(nextTrapCost()).toBeNull();
    expect(buyTrap()).toBe(false);
    expect(state.money).toBe(550);
  });

  it('is on the Harbor card, with the three Perfect spots', () => {
    expect(potsActivity().note).toContain('$150 each. About three Perfect spots pay one back.');
    expect(gearSheet).toMatch(/potsActivity\(\)[^]*a\.note/);
  });

  it('an older save with 2 pots keeps them and its cash, and the third costs $150', () => {
    localStorage.setItem(SAVE_KEY, JSON.stringify({ ...v10Save, crabTraps: { ...v10Save.crabTraps, owned: 2 } }));
    expect(SaveSystem.load()).toBe(true);
    expect([state.crabTraps.owned, state.money, nextTrapCost()]).toEqual([2, v10Save.money, 150]);
  });
});

describe('the hauls', () => {
  it('a Perfect one is worth $45 to $55, with no clean-haul bonus and with all of it', () => {
    for (const row of POT_HAULS.perfect) for (const clean of [0, 1]) {
      const cash = lootValue(row) + cleanBonus(row, clean);
      expect(cash).toBeGreaterThanOrEqual(45);
      expect(cash).toBeLessThanOrEqual(55);
    }
  });

  it('Low ones are worth $12-18 and Good ones $27-33, and each ground only gives its own rows', () => {
    for (const row of POT_HAULS.low) { expect(lootValue(row)).toBeGreaterThanOrEqual(12); expect(lootValue(row)).toBeLessThanOrEqual(18); }
    for (const row of POT_HAULS.good) { expect(lootValue(row)).toBeGreaterThanOrEqual(27); expect(lootValue(row)).toBeLessThanOrEqual(33); }
    const rng = seeded(3);
    for (const grade of GRADES) {
      const seen = new Set<number>();
      for (let i = 0; i < 500; i++) {
        const loot = rollLoot(grade, rng), row = POT_HAULS[grade].findIndex((r) => same(r, loot));
        expect(row).toBeGreaterThanOrEqual(0);
        seen.add(row);
      }
      expect(seen.size).toBe(POT_HAULS[grade].length);
    }
  });

  it('Perfect always pays more than Good, and Good more than Low, however clean the haul', () => {
    const least = (g: SpotGrade) => Math.min(...POT_HAULS[g].map(lootValue));
    const most = (g: SpotGrade) => Math.max(...POT_HAULS[g].map((l) => lootValue(l) + cleanBonus(l, 1)));
    expect(least('good')).toBeGreaterThan(most('low'));
    expect(least('perfect')).toBeGreaterThan(most('good'));
  });

  it('rolling never changes the table', () => {
    const before = JSON.stringify(POT_HAULS);
    rollLoot('perfect', () => 0).crab += 5;
    expect(JSON.stringify(POT_HAULS)).toBe(before);
  });
});

describe('three Perfect spots pay for a pot', () => {
  const haul = (pot: number, rng: () => number) => {
    const loot = rollLoot('perfect', rng), winch = new PotHaul(pot, rng);
    Object.defineProperty(winch, 'clean', { value: 0.6 });
    return lootValue(loot) + winch.bonus(loot);
  };

  it.each([['three pots in one day', [0, 1, 2]], ['one pot over three days', [0, 0, 0]]])('%s: 10,000 sets with a 60%% clean haul average $145 to $155, all between $135 and $165', (_, pots) => {
    const rng = seeded(150);
    let sum = 0;
    for (let i = 0; i < 10_000; i++) {
      const cash = pots.reduce((s, pot) => s + haul(pot, rng), 0);
      expect(cash).toBeGreaterThanOrEqual(135);
      expect(cash).toBeLessThanOrEqual(165);
      sum += cash;
    }
    expect(sum / 10_000).toBeGreaterThanOrEqual(145);
    expect(sum / 10_000).toBeLessThanOrEqual(155);
  });
});
