// The Harbor's bottom row and its Customize sheet: what is one press away, what is two, and where the way out is.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { state } from '../src/state/GameState';
import { mountShopOverlay, type ShopActions, type ShopOverlay } from '../src/ui/dom/shopOverlay';
import { fakeScene } from './fakeScene';

vi.mock('../src/ui/shop/harborArt', async (real) => ({ ...await real<object>(), snapshotBoat: () => undefined, snapshotRod: () => undefined }));
vi.mock('../src/ui/shop/grillPreview', () => ({ snapshotGrill: () => undefined }));

const LOOKS = ['Your Fisher', 'Your Cat', 'Surfboards', 'Boat Look'];
const DOORS = { 'Your Fisher': 'fisher', 'Your Cat': 'cat', Surfboards: 'surfboards', 'Boat Look': 'boatLook', 'Paint the Food Truck': 'paintTruck' } as const;
const nameOf = (b: Element) => b.getAttribute('aria-label') ?? b.textContent!;

let ui: ShopOverlay, act: Record<keyof ShopActions, ReturnType<typeof vi.fn>>, left: () => void;
function harbor(): void {
  const { scene } = fakeScene();
  const leaving: (() => void)[] = [];
  left = () => { for (const f of leaving) f(); };
  Object.assign(scene, { scene: { key: 'UpgradeShop' }, game: { canvas: document.createElement('canvas') } });
  scene.events.once = ((_: string, f: () => void) => { leaving.push(f); return scene.events; }) as never;
  act = new Proxy({}, { get: (o: Record<string, unknown>, k: string) => (o[k] ??= vi.fn(() => true)) }) as typeof act;
  ui = mountShopOverlay(scene, act as unknown as ShopActions);
}
const bar = () => [...document.querySelectorAll('.shop-nav button')];
const sheet = () => document.querySelector<HTMLElement>('[role="dialog"][aria-label="Customize"]')!;
const opener = () => bar().find((b) => nameOf(b) === 'Customize') as HTMLButtonElement;

beforeEach(() => {
  Object.defineProperty(document, 'fonts', { configurable: true, value: { ready: new Promise(() => undefined) } });
  state.newGame();
  harbor();
});
afterEach(() => { left(); document.body.replaceChildren(...document.querySelectorAll('#ui-root')); document.getElementById('ui-root')?.replaceChildren(); });

describe('the bottom row', () => {
  it('holds the title, Customize, the Fish Journal and the way out, with a lane for toasts between them', () => {
    expect(bar().map((b) => nameOf(b).replace('→', '')), 'ROOT CAUSE: a new button on the Harbor\'s bottom row takes the toasts\' room. FIX: put it in customizeSheet.ts.')
      .toEqual(['Title', 'Customize', 'Fish Journal', 'Head out for Day 1']);
    const row = [...document.querySelector('.shop-nav')!.children].map((e) => e.className.split(' ').at(-1));
    expect(row).toEqual(['shop-nav__left', 'toast-slot', 'head-out']);
    expect(document.querySelector('.toast-slot')!.childNodes).toHaveLength(0);
  });
  it('has one primary button, and none on the boardwalk above it', () => {
    expect([...document.querySelectorAll('.shop-nav .g-btn--primary, .boardwalk .g-btn--primary')].map((b) => b.className)).toEqual([expect.stringContaining('head-out')]);
  });
});

describe('the Customize sheet', () => {
  it('has a tile for you, the cat, the boards and the boat, and for the truck once it is yours', () => {
    for (const owned of [false, true]) {
      state.truckOwned = owned;
      ui.customize.open();
      const tiles = [...sheet().querySelectorAll('.pier-list button')].map(nameOf);
      expect(tiles).toEqual(owned ? [...LOOKS, 'Paint the Food Truck'] : LOOKS);
      ui.customize.close();
    }
  });
  it.each(Object.entries(DOORS))('%s closes the sheet and goes there', (name, id) => {
    state.truckOwned = true;
    opener().click();
    expect(ui.customize.isOpen).toBe(true);
    ([...sheet().querySelectorAll('button')].find((b) => nameOf(b) === name)!).click();
    expect(ui.customize.isOpen).toBe(false);
    expect(act[id]).toHaveBeenCalledTimes(1);
  });
  it('closes at the bottom left and gives the focus back to its button', () => {
    opener().click();
    const foot = sheet().querySelector('footer')!;
    expect(sheet().lastElementChild!.contains(foot)).toBe(true);
    expect(nameOf(foot.firstElementChild!)).toBe('Close');
    (foot.firstElementChild as HTMLButtonElement).click();
    expect(ui.customize.isOpen).toBe(false);
    expect(document.activeElement).toBe(opener());
  });
});

describe('the pier sheets', () => {
  it('close at the bottom left, and the pots go over the side from the bottom right', () => {
    state.crabTraps = { ...state.crabTraps, owned: 1 };
    ui.pier.pots.open();
    const foot = document.querySelector('.pier-sheet--pots footer')!;
    expect([...foot.children].map(nameOf)).toEqual(['Close', 'Drop pots']);
  });
});
