// What the Harbor's dock says without being opened, and the week ahead on the Activities sheet.
import { beforeEach, describe, expect, it } from 'vitest';
import { DERBY_EVERY } from '../src/config/derbyData';
import { HARBOR_WEEK } from '../src/config/harborData';
import { state } from '../src/state/GameState';
import { festivalOn } from '../src/systems/Festivals';
import { inReach, pierCalls, weekAhead } from '../src/systems/HarborCalls';
import { unlockDay } from '../src/systems/PierActivities';
import { isCupDay } from '../src/systems/VolleyballCup';

beforeEach(() => { state.newGame(); });

describe('what is in reach', () => {
  it('is nothing with an empty wallet, and nothing once it is all yours', () => {
    state.money = 0;
    expect(inReach()).toEqual([]);
    Object.assign(state, { money: 1e6, boatLevel: 6, rodLevel: 6, grillLevel: 3, hasJuicer: true, truckOwned: true, hasSmoothieStation: true, sushiOwned: true, hasFullBar: true, day: 30 });
    state.crabTraps = { ...state.crabTraps, owned: 3 };
    expect(inReach()).toEqual([]);
  });
  it('leaves out what still waits for something else than money', () => {
    Object.assign(state, { money: 1e6, day: 1, rating: 0, truckOwned: false });
    expect(inReach()).toContain('truck');
    for (const id of ['smoothie', 'sushi', 'bar', 'pot']) expect(inReach(), id).not.toContain(id);
  });
});

describe('what calls from the pier', () => {
  it('is quiet on Day 1, and names a festival night', () => {
    expect(pierCalls().filter((c) => !/Special Orders/.test(c))).toEqual([]);
    let day = 2;
    while (!festivalOn(day)) day++;
    state.day = day;
    expect(pierCalls().some((c) => c === `Tonight: ${festivalOn(day)!.def.name}`)).toBe(true);
  });
});

describe('the week ahead', () => {
  it('starts today and matches the calendar the game keeps', () => {
    for (const from of [1, 9, 12, 40]) {
      state.day = from;
      const week = weekAhead();
      expect(week.map((d) => d.day)).toEqual(Array.from({ length: HARBOR_WEEK }, (_, i) => from + i));
      for (const { day, events } of week) {
        const has = (kind: string) => events.some((e) => e.kind === kind);
        expect([day, has('festival'), has('cup'), has('derby')]).toEqual([day, festivalOn(day) !== null, isCupDay(day), day % DERBY_EVERY === 0 && day >= unlockDay('derby')]);
      }
    }
  });
  it('shows pots in the water on the day they can be hauled', () => {
    state.day = 10;
    state.crabTraps = { ...state.crabTraps, owned: 2, deployed: true, deployedDay: 10 };
    expect(weekAhead().filter((d) => d.events.some((e) => e.kind === 'pots')).map((d) => d.day)).toEqual([11]);
  });
});
