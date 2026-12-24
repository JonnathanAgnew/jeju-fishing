// Spec 01 (docs/specs/01-location2-food-truck.md): the Coastal Food Truck's rules.
import { beforeEach, describe, expect, it } from 'vitest';
import v8Save from './fixtures/save-v8.json';
import { SAVE_KEY } from '../src/config/gameConfig';
import { SHRIMP, SMOOTHIE_STATION, TRUCK, type Crust } from '../src/config/truckData';
import { LOCKED_LOCATIONS } from '../src/config/upgradeData';
import { state, type CaughtFish } from '../src/state/GameState';
import { SaveSystem } from '../src/state/SaveSystem';
import {
  buySmoothieStation, buyTruck, chooseLocation, crustOf, FoodTruckNight, planGuests, servable, stockShrimp, TruckOven, type TruckGuest,
} from '../src/systems/FoodTruck';
import { sellHaul } from '../src/systems/PierActivities';

function loadSave(save: unknown): boolean {
  localStorage.setItem(SAVE_KEY, JSON.stringify(save));
  return SaveSystem.load();
}
const bream = (): CaughtFish => ({ id: 1, tier: 3, species: 'sea-bream' });
/** A night whose line is exactly these guests, in this order. */
function nightWith(guests: TruckGuest[]): FoodTruckNight {
  const night = new FoodTruckNight(state, () => 0.5);
  night.queue.splice(0, night.queue.length, ...guests);
  for (let i = 0; i < night.seats.length; i++) night.seatNext(i);
  return night;
}
/** Bake a roll to `crust` with the door open and put it on seat 0's board. */
function bakeFor(night: FoodTruckNight, crust: number, seat = 0): Crust | null {
  const rack = night.oven.insert();
  night.oven.rolls[rack] = crust;
  return night.pull(rack, seat);
}
const perfectFish: TruckGuest = { name: 'Mina', order: { filling: { kind: 'fish', fish: bream() }, crust: 'Golden', sauce: 'Remoulade', garnish: 'Slaw' } };
const perfectShrimp: TruckGuest = { name: 'Jun', order: { filling: { kind: 'shrimp' }, crust: 'Crunchy', sauce: 'Plain', garnish: 'None' } };

beforeEach(() => { localStorage.clear(); state.newGame(); });

describe('crust bands', () => {
  it('49 is Soft, 50 is Golden, 70 is Crunchy, 85 is Burnt, and 29 can\'t be served', () => {
    expect([crustOf(49), crustOf(50), crustOf(70), crustOf(85)]).toEqual(['Soft', 'Golden', 'Crunchy', 'Burnt']);
    expect(crustOf(29)).toBe('Doughy');
    expect(servable(crustOf(29))).toBe(false);
    expect(servable(crustOf(85))).toBe(false);
    const oven = new TruckOven();
    oven.insert();
    oven.rolls[0] = 29;
    expect(oven.pull(0)).toBeNull();
    expect(oven.rolls[0]).toBe(29);
  });

  it.each([16, 50])('a closed oven bakes 0 to 50 in 6.25 s stepped at %i ms', (ms) => {
    const oven = new TruckOven();
    oven.insert();
    let t = 0;
    while (oven.rolls[0]! < 50) { oven.update(ms / 1000); t += ms / 1000; }
    expect(t).toBeGreaterThanOrEqual(6.25 - 1e-9);
    expect(t).toBeLessThan(6.25 + ms / 1000);
  });

  it('an open door bakes slower', () => {
    const oven = new TruckOven();
    oven.insert();
    oven.doorOpen = true;
    oven.update(1);
    expect(oven.rolls[0]).toBe(3);
  });
});

describe('Po\'Boy pay', () => {
  const serve = (night: FoodTruckNight, guest: TruckGuest, sauce = guest.order.sauce) => {
    bakeFor(night, { Soft: 40, Golden: 60, Crunchy: 75 }[guest.order.crust as 'Soft' | 'Golden' | 'Crunchy']);
    night.fill(0);
    night.sauce(0, sauce);
    night.garnish(0, guest.order.garnish);
    return night.serve(0, { tightPack: false, smoothie: false });
  };

  it('a perfect Red Sea Bream Po\'Boy ($55) pays $66, $132 as a craving, and $46 with the wrong sauce', () => {
    expect(serve(nightWith([perfectFish]), perfectFish)?.total).toBe(66);
    state.cravings = [3];
    expect(serve(nightWith([perfectFish]), perfectFish)?.total).toBe(132);
    state.cravings = [];
    expect(serve(nightWith([perfectFish]), perfectFish, 'Gochujang Mayo')?.total).toBe(46);
  });

  it('a perfect Shrimp Po\'Boy pays $24 and uses exactly 3 shrimp', () => {
    state.shrimpStock = 9;
    const plate = serve(nightWith([perfectShrimp]), perfectShrimp);
    expect(plate?.total).toBe(24);
    expect(plate?.perfect).toBe(true);
    expect(state.shrimpStock).toBe(6);
  });

  it('nobody orders shrimp with 2 in stock, and one guest can with 3', () => {
    const cooler = [bream(), { ...bream(), id: 2 }, { ...bream(), id: 3 }];
    const shrimpOrders = (stock: number) => planGuests(cooler, stock, () => 0).filter((g) => g.order.filling.kind === 'shrimp').length;
    expect(shrimpOrders(2)).toBe(0);
    expect(shrimpOrders(3)).toBe(1);
    expect(shrimpOrders(SHRIMP.stockMax)).toBe(3);
  });

  it('a shrimp Po\'Boy can\'t go out once the pantry is below 3', () => {
    state.shrimpStock = 2;
    expect(serve(nightWith([perfectShrimp]), perfectShrimp)).toBeNull();
    expect(state.shrimpStock).toBe(2);
  });

  it('the smoothie tip is added after the multipliers: a $132 plate with a $10 smoothie totals $142', () => {
    state.cravings = [3];
    const night = nightWith([perfectFish]);
    bakeFor(night, 60);
    night.fill(0); night.sauce(0, 'Remoulade'); night.garnish(0, 'Slaw');
    const plate = night.serve(0, { tightPack: false, smoothie: true, rng: () => 0.2 });
    expect([plate?.pay, plate?.smoothie, plate?.total]).toEqual([132, 10, 142]);
    expect(SMOOTHIE_STATION.tip).toEqual({ min: 9, max: 14 });
    expect(state.ledger.smoothieTips).toEqual({ count: 1, tipEarned: 10 });
  });

  it('the receipt pieces add up to what the guest paid', () => {
    state.cravings = [3];
    const night = nightWith([perfectFish]);
    bakeFor(night, 60);
    night.fill(0); night.sauce(0, 'Remoulade'); night.garnish(0, 'Slaw');
    night.serve(0, { tightPack: true, smoothie: true, rng: () => 0.99 });
    const L = state.ledger;
    const sum = L.fishSold[0].baseEarned + L.accuracyAdjust + L.cravingBonus + L.perfectTips.reduce((a, t) => a + t.tipEarned, 0)
      + L.tightPackBonus + L.smoothieTips.tipEarned;
    expect(sum).toBe(state.served[0].payout);
    expect(L.fishSold[0].name).toBe("Red Sea Bream Po'Boy");
  });
});

describe('nothing is lost at the truck', () => {
  it('a Burnt roll changes neither the cooler, the shrimp, the queue nor the money', () => {
    state.cooler = [bream(), { ...bream(), id: 2 }, { ...bream(), id: 3 }, { ...bream(), id: 4 }];
    state.shrimpStock = 9;
    const night = new FoodTruckNight(state, () => 0.1);
    for (let i = 0; i < night.seats.length; i++) night.seatNext(i);
    const seen = () => JSON.stringify([state.cooler, state.shrimpStock, state.money, night.queue, night.seats, night.boards, state.served]);
    const before = seen();
    const rack = night.oven.insert();
    night.oven.rolls[rack] = 90;
    expect(night.pull(rack, 0)).toBe('Burnt');
    expect(night.oven.rolls[rack]).toBe(0);
    expect(seen()).toBe(before);
  });

  it('ten minutes of game time with three guests waiting changes no guest and no order', () => {
    state.cooler = [bream(), { ...bream(), id: 2 }, { ...bream(), id: 3 }, { ...bream(), id: 4 }];
    const night = new FoodTruckNight(state, () => 0.3);
    for (let i = 0; i < night.seats.length; i++) night.seatNext(i);
    expect(night.seats.every(Boolean)).toBe(true);
    const seen = () => JSON.stringify([night.seats, night.queue, night.boards]);
    const before = seen();
    for (let i = 0; i < 12000; i++) night.update(0.05);
    expect(seen()).toBe(before);
  });
});

describe('saves and the Harbor', () => {
  it('a v8 save loads with its progress, no truck, tonight at the Beach Grill, and 6 logged shrimp in stock', () => {
    expect(loadSave(v8Save)).toBe(true);
    expect({ day: state.day, money: state.money, boatLevel: state.boatLevel, rodLevel: state.rodLevel, grillLevel: state.grillLevel, hasJuicer: state.hasJuicer })
      .toEqual({ day: 14, money: 1912, boatLevel: 4, rodLevel: 3, grillLevel: 2, hasJuicer: true });
    expect([state.truckOwned, state.tonightLocation, state.nightScene, state.shrimpStock, state.hasSmoothieStation]).toEqual([false, 'grill', 'Cooking', 6, false]);
  });

  it('logged shrimp past the pantry size stock it to the top', () => {
    expect(loadSave({ ...v8Save, crabTraps: { ...v8Save.crabTraps, shrimpLogged: 75 } })).toBe(true);
    expect(state.shrimpStock).toBe(SHRIMP.stockMax);
  });

  it('a save that names the truck as tonight\'s location without owning it opens at the Beach Grill', () => {
    expect(loadSave({ ...v8Save, version: 9, truckOwned: false, tonightLocation: 'truck', hasSmoothieStation: true })).toBe(true);
    expect([state.tonightLocation, state.nightScene, state.hasSmoothieStation]).toEqual(['grill', 'Cooking', false]);
  });

  it('the truck and the station save and load', () => {
    loadSave(v8Save);
    expect(buyTruck(state)).toBe(true);
    expect(buySmoothieStation(state)).toBe(true);
    expect(state.money).toBe(1912 - TRUCK.cost - SMOOTHIE_STATION.cost);
    SaveSystem.save();
    state.newGame();
    expect(SaveSystem.load()).toBe(true);
    expect([state.truckOwned, state.tonightLocation, state.nightScene, state.hasSmoothieStation]).toEqual([true, 'truck', 'FoodTruck', true]);
    expect(chooseLocation(state, 'grill')).toBe(true);
    expect(state.nightScene).toBe('Cooking');
  });

  it('the truck can\'t be bought twice or without the money, and the station needs the truck', () => {
    state.money = TRUCK.cost - 1;
    expect(buyTruck(state)).toBe(false);
    state.money = 5000;
    expect(buySmoothieStation(state)).toBe(false);
    expect(chooseLocation(state, 'truck')).toBe(false);
    expect(buyTruck(state)).toBe(true);
    expect(buyTruck(state)).toBe(false);
    expect(state.money).toBe(5000 - TRUCK.cost);
  });

  it('hauled shrimp still sell and also stock the pantry, up to 30', () => {
    state.money = 0;
    sellHaul(12, 4);
    expect([state.money, state.shrimpStock, state.crabTraps.shrimpLogged]).toEqual([12, 4, 4]);
    stockShrimp(state, 100);
    expect(state.shrimpStock).toBe(SHRIMP.stockMax);
  });

  it('only the Pier Sunset Restaurant is still locked', () => {
    expect(LOCKED_LOCATIONS.map((l) => l.name)).toEqual(['Pier Sunset Restaurant']);
  });
});
