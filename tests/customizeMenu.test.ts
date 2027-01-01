// The Harbor's Customize sheet: a door to everything whose look can be changed.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { state } from '../src/state/GameState';
import { type Harbor, harbor, nameOf } from './harborUi';

const LOOKS = ['Your Fisher', 'Your Cat', 'Surfboards', 'Boat Look'];
const DOORS = { 'Your Fisher': 'fisher', 'Your Cat': 'cat', Surfboards: 'surfboards', 'Boat Look': 'boatLook', 'Paint the Food Truck': 'paintTruck' } as const;

let hb: Harbor;
beforeEach(() => { state.newGame(); hb = harbor(); });
afterEach(() => { hb.leave(); });
const tiles = () => [...document.querySelectorAll('.pier-sheet--customize .pier-list button')];

describe('the Customize sheet', () => {
  it('has a tile for you, the cat, the boards and the boat, and for the truck once it is yours', () => {
    for (const owned of [false, true]) {
      state.truckOwned = owned;
      hb.ui.customize.open();
      expect(tiles().map(nameOf)).toEqual(owned ? [...LOOKS, 'Paint the Food Truck'] : LOOKS);
      hb.ui.customize.close();
    }
  });
  it.each(Object.entries(DOORS))('%s closes the sheet and goes there', (name, id) => {
    state.truckOwned = true;
    hb.ui.customize.open();
    (tiles().find((b) => nameOf(b) === name) as HTMLButtonElement).click();
    expect(hb.ui.customize.isOpen).toBe(false);
    expect(hb.act[id]).toHaveBeenCalledTimes(1);
  });
});
