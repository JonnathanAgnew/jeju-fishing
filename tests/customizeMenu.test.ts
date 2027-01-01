// The Customize tab of the Harbor's Upgrades sheet: a door to everything whose look can be changed.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { state } from '../src/state/GameState';
import { type Harbor, harbor, nameOf } from './harborUi';

const LOOKS = ['Your Fisher', 'Your Cat', 'Surfboards', 'Boat Look'];
const DOORS = { 'Your Fisher': 'fisher', 'Your Cat': 'cat', Surfboards: 'surfboards', 'Boat Look': 'boatLook', 'Paint the Food Truck': 'paintTruck' } as const;

let hb: Harbor;
beforeEach(() => { state.newGame(); hb = harbor(); });
afterEach(() => { hb.leave(); });
const tiles = () => [...document.querySelectorAll('.pier-sheet--gear .pier-list button')];

describe('the Customize tab', () => {
  it('has a tile for you, the cat, the boards and the boat, and for the truck once it is yours', () => {
    for (const owned of [false, true]) {
      state.truckOwned = owned;
      hb.ui.gear.open('customize');
      expect(tiles().map(nameOf)).toEqual(owned ? [...LOOKS, 'Paint the Food Truck'] : LOOKS);
      hb.ui.gear.close();
    }
  });
  it.each(Object.entries(DOORS))('%s closes the sheet and goes there', (name, id) => {
    state.truckOwned = true;
    hb.ui.gear.open('customize');
    (tiles().find((b) => nameOf(b) === name) as HTMLButtonElement).click();
    expect(hb.ui.gear.isOpen).toBe(false);
    expect(hb.act[id]).toHaveBeenCalledTimes(1);
  });
});
