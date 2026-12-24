// Spec 02b, Part 1: whose fish is on the grill, and everyday names for the guests.
import { describe, expect, it } from 'vitest';
import { GUEST_NAMES } from '../src/config/guestNames';
import { GRILL_UPGRADES } from '../src/config/upgradeData';
import { MAX_SEATED_CUSTOMERS } from '../src/config/cookingData';
import type { CaughtFish } from '../src/state/GameState';
import { planGuests } from '../src/systems/FoodTruck';
import { GrillMinigame } from '../src/systems/GrillMinigame';
import { guestNames } from '../src/systems/GuestLine';
import { litSeat, slotForSeat, ticketLight } from '../src/systems/TicketLink';
import cookingScene from '../src/scenes/CookingScene.ts?raw';

const bream = (id: number): CaughtFish => ({ id, tier: 3, species: 'sea-bream' });
const SEATS = Array.from({ length: MAX_SEATED_CUSTOMERS }, (_, i) => i);
const OWNER_NAMES = ['Bob', 'Layla', 'Johnny', 'Emma', 'Fatima', 'Omar', 'Tariq', 'Lee', 'Kenji', 'Mei', 'Priya', 'Kenya', 'Amara', 'Kwame', 'Sofia', 'Lucas'];

/** A grill with a fish on every slot, handed out to the seats back to front. */
function fullGrill(slots: number): GrillMinigame {
  const grill = new GrillMinigame(slots);
  grill.slots.forEach((s, i) => { s.fish = bream(i + 1); s.seat = MAX_SEATED_CUSTOMERS - 1 - i; });
  return grill;
}
const lights = (grill: GrillMinigame, selected: number) => SEATS.map((i) => ticketLight(i, litSeat(grill.slots, selected)));

describe('the selected fish lights its ticket and its guest', () => {
  it.each(GRILL_UPGRADES.map((g) => [g.name, g.slots] as const))('%s: each slot lights exactly its own seat, lid open or shut', (_, slots) => {
    const grill = fullGrill(slots);
    for (const lid of [false, true]) {
      grill.lidClosed = lid;
      for (let slot = 0; slot < slots; slot++) {
        const seat = grill.slots[slot].seat;
        expect(litSeat(grill.slots, slot)).toBe(seat);
        expect(lights(grill, slot)).toEqual(SEATS.map((i) => (i === seat ? 'lit' : 'dim')));
      }
    }
  });

  it('clicking a ticket or a guest with a fish cooking lights the same seat', () => {
    const grill = fullGrill(3);
    for (const seat of SEATS) expect(litSeat(grill.slots, slotForSeat(grill.slots, seat))).toBe(seat);
  });

  it('an empty slot or no selection lights nothing and dims nothing', () => {
    const grill = new GrillMinigame(3);
    for (const selected of [-1, 0, 2, 99]) {
      expect(litSeat(grill.slots, selected)).toBeNull();
      expect(lights(grill, selected)).toEqual(['plain', 'plain', 'plain']);
    }
    expect(slotForSeat(grill.slots, 1)).toBe(-1);
  });

  it('serving the fish clears the link', () => {
    const grill = fullGrill(3);
    grill.slots[1].fish = null;
    grill.slots[1].seat = -1;
    expect(litSeat(grill.slots, 1)).toBeNull();
    expect(lights(grill, 1)).toEqual(['plain', 'plain', 'plain']);
  });
});

describe('everyday names', () => {
  it('has 32 different names, with all 16 the owner gave', () => {
    expect(GUEST_NAMES).toHaveLength(32);
    expect(new Set(GUEST_NAMES).size).toBe(32);
    for (const n of OWNER_NAMES) expect(GUEST_NAMES).toContain(n);
  });

  it('nobody in a night shares a name until all 32 are used', () => {
    for (const roll of [0, 0.31, 0.77, 0.999]) {
      const names = guestNames(40, () => roll);
      expect(names).toHaveLength(40);
      expect(new Set(names.slice(0, 32)).size).toBe(32);
      for (const n of names) expect(GUEST_NAMES).toContain(n);
    }
  });

  it('the truck and the grill both use the list', () => {
    const line = planGuests(Array.from({ length: 40 }, (_, i) => bream(i + 1)), 0, () => 0.42).map((g) => g.name);
    expect(new Set(line.slice(0, 32))).toEqual(new Set(GUEST_NAMES));
    expect(cookingScene).toMatch(/guestNames\(/);
    expect(cookingScene).not.toMatch(/GUEST_NAMES\s*=/);
  });
});
