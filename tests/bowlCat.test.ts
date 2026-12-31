// The cat's bowl on the packing screen (docs/specs/09c-interactive-cat-companion.md): which fish he takes.
import { beforeEach, describe, expect, it } from 'vitest';
import { state } from '../src/state/GameState';
import { feedFish } from '../src/systems/CatCare';
import { offer, REFUSAL } from '../src/ui/cat/bowlCat';

describe('the bowl beside the cooler', () => {
  beforeEach(() => { state.caught = []; state.cooler = []; state.catCare.today = { day: 0, food: false, play: false, pet: false }; });

  it('takes a small fish from today’s catch, and says no to a bigger one', () => {
    const small = state.addCatch('sardine'), big = state.addCatch('sea-bream');
    expect([offer(state, small), offer(state, big)]).toEqual(['eat', 'big']);
  });

  it('is done after one meal, for every size of fish', () => {
    const first = state.addCatch('sardine'), second = state.addCatch('anchovy'), big = state.addCatch('sea-bream');
    expect(feedFish(state, first.id)).not.toBeNull();
    expect(state.caught).toEqual([second, big]);
    expect([offer(state, second), offer(state, big)]).toEqual(['full', 'big']);
  });

  it('never tells the player off', () => {
    for (const line of Object.values(REFUSAL)) expect(line).not.toMatch(/hungry|sad|no!|bad/i);
  });
});
