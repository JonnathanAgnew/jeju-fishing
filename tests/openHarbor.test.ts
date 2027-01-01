// Spec 14: an open Harbor. What is on the screen by itself, what is behind each of the dock's buttons, and how a sheet closes.
// Layout, the world's own doors and the share of open view are measured by the smoke run (scripts/smoke/harbor.mjs).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PIER_UNLOCKS } from '../src/systems/PierActivities';
import { HARBOR_WEEK } from '../src/config/harborData';
import { state } from '../src/state/GameState';
import type { HarborSheet } from '../src/ui/dom/harborSheet';
import { type Harbor, harbor, nameOf } from './harborUi';

let hb: Harbor;
const all = (selector: string) => [...document.querySelectorAll<HTMLElement>(selector)];
const dock = (name: string) => all('.shop-dock button').find((b) => nameOf(b) === name) as HTMLButtonElement;
const press = (el: Element, type: string) => el.dispatchEvent(new MouseEvent(type, { bubbles: true }));
const shownSheet = () => all('.pier-scrim').find((s) => !s.hidden)?.querySelector<HTMLElement>('[role="dialog"]') ?? null;
const remake = () => { hb.leave(); hb = harbor(); };

beforeEach(() => { state.newGame(); hb = harbor(); });
afterEach(() => { hb.leave(); });

describe('the open view', () => {
  it('has a header, a dock and the cat\'s toys over it, and no card', () => {
    expect(all('.shop-ui > :not([hidden])').map((e) => e.className.split(' ').at(-1)), 'ROOT CAUSE: something stands over the Harbor by itself. FIX: put it in a sheet behind the dock.')
      .toEqual(['shop-head', 'above-dock', 'shop-dock']);
    expect(all('.shop-ui .card, .shop-ui .loc')).toHaveLength(0);
  });
  it('keeps the dock to five buttons and one way out, with Customize between Upgrades and Locations', () => {
    expect(all('.shop-dock button').map((b) => nameOf(b).replace('→', ''))).toEqual(['Upgrades', 'Customize', 'Locations', 'Mini-Games', 'Fish Journal', 'Head out for Day 1']);
    expect(all('.shop-head .g-btn--primary, .above-dock .g-btn--primary, .shop-dock .g-btn--primary').map((b) => b.className)).toEqual([expect.stringContaining('head-out')]);
  });
  it('leaves the title to the pause menu', () => {
    expect(all('.shop-ui button').filter((b) => /title/i.test(nameOf(b)))).toEqual([]);
  });
  it('names the day, and has the money, hide, camera and pause at the other end, with a gap for toasts between', () => {
    expect(document.querySelector('.shop-head h1')!.textContent).toBe('Harbor · Day 1');
    expect(all('.head-tool').map(nameOf)).toEqual(['Hide the buttons', 'Photo Mode']);
    expect([...document.querySelector('.shop-head')!.children].map((e) => e.className.split(' ').at(-1))).toEqual(['head-pill--name', 'toast-slot', 'head-pill--end']);
    expect(hb.ui.pauseSlot.parentElement!.lastElementChild).toBe(hb.ui.pauseSlot);
  });
  it('can be hidden, and brought back by one button', () => {
    hb.ui.hide(true);
    expect([hb.ui.hidden, ...all('.shop-head, .cat-bar, .shop-dock').map((e) => e.inert)]).toEqual([true, true, true, true]);
    all('.hud-back')[0].click();
    expect([hb.ui.hidden, ...all('.shop-head, .cat-bar, .shop-dock').map((e) => e.inert)]).toEqual([false, false, false, false]);
  });
});

describe('the dock\'s badges', () => {
  const lit = () => all('.dock-btn.has-news').map(nameOf);
  it('light Upgrades while something new can be paid for', () => {
    state.money = 0; hb.ui.refresh();
    expect(lit()).not.toContain('Upgrades');
    state.money = 100_000; hb.ui.refresh();
    expect(lit()).toContain('Upgrades');
  });
  it('light Mini-Games when the pots are ready, and say why', () => {
    state.day = 9; state.crabTraps = { ...state.crabTraps, owned: 1, deployed: true, deployedDay: 8 };
    hb.ui.refresh();
    expect(lit()).toContain('Mini-Games');
    expect(dock('Mini-Games').title).toContain('Your pots are ready to haul');
  });
  it('name tonight\'s place under Locations', () => {
    expect(dock('Locations').querySelector('.dock-sub')!.textContent).toBe('Beach Grill');
    Object.assign(state, { truckOwned: true, sushiOwned: true, tonightLocation: 'sushi' });
    hb.ui.refresh();
    expect(dock('Locations').querySelector('.dock-sub')!.textContent).toBe('Pier Sunset');
  });
});

describe('the sheets', () => {
  const SHEETS: [string, string, (ui: Harbor['ui']) => HarborSheet][] = [['Upgrades', 'Upgrades', (ui) => ui.gear], ['Customize', 'Customize', (ui) => ui.customize], ['Locations', 'Locations', (ui) => ui.places], ['Mini-Games', 'Activities & Calendar', (ui) => ui.games]];
  it.each(SHEETS)('%s closes by Close, by a click outside, and not by a press that slipped off it', (button, title, of) => {
    const sheet = of(hb.ui), scrim = () => shownSheet()!.parentElement!;
    dock(button).click();
    expect([sheet.isOpen, hb.ui.sheetOpen, shownSheet()!.getAttribute('aria-label')]).toEqual([true, true, title]);
    press(shownSheet()!, 'pointerdown'); press(scrim(), 'click');
    expect(sheet.isOpen, 'ROOT CAUSE: a click ends where the mouse is let go. FIX: close only when the press began outside too.').toBe(true);
    press(shownSheet()!, 'pointerdown'); press(shownSheet()!, 'click');
    expect(sheet.isOpen).toBe(true);
    press(scrim(), 'pointerdown'); press(scrim(), 'click');
    expect([sheet.isOpen, document.activeElement]).toEqual([false, dock(button)]);

    dock(button).click();
    const foot = shownSheet()!.querySelector('footer')!;
    expect([shownSheet()!.lastElementChild!.contains(foot), nameOf(foot.firstElementChild!)]).toEqual([true, 'Close']);
    (foot.firstElementChild as HTMLButtonElement).click();
    expect([sheet.isOpen, document.activeElement]).toEqual([false, dock(button)]);
  });
  it('Upgrades sells all the gear, the kitchens, the drink stations and the pots, on one page without tabs', () => {
    hb.ui.gear.open('boat');
    expect(all('.pier-sheet--gear article').map(nameOf)).toEqual(['Boat & Cooler', 'Fishing Rod', 'Beach Grill', 'Kitchens', 'Drink Stations', 'Crab & Shrimp Pots']);
    expect(all('.offer h4').map((e) => e.firstChild!.textContent)).toEqual(['Food Truck', 'Pier Sunset Restaurant', 'Fruit Juicer Stand', 'Smoothie Station', 'Full Bar']);
    expect(all('.is-called').map(nameOf)).toEqual(['Boat & Cooler']);
    expect(all('[role="tab"], .cz-tile')).toEqual([]);
  });
  it('the boat\'s card goes on to its paint', () => {
    hb.ui.gear.open('boat');
    (document.querySelector('[data-part="boat"] .card__more') as HTMLButtonElement).click();
    expect([hb.act.boatLook.mock.calls.length, hb.ui.gear.isOpen]).toEqual([1, false]);
  });
  it('never takes money for what is out of reach', () => {
    Object.assign(state, { money: 50, truckOwned: false });
    hb.ui.gear.open();
    expect(all('.cta, .offer__buy').filter((b) => !(b as HTMLButtonElement).disabled).map(nameOf)).toEqual([]);
    expect(nameOf(all('.offer__buy')[0])).toBe('Buy Food Truck $1,800');
  });
  it('Locations picks tonight\'s kitchen, sells the next one and goes on into the truck\'s studio', () => {
    Object.assign(state, { truckOwned: true, money: 0 });
    remake();
    hb.ui.places.open();
    expect(all('.loc-pick').map((b) => [nameOf(b), b.getAttribute('aria-pressed')])).toEqual([['Serve tonight at Beach Grill', 'true'], ['Serve tonight at Food Truck', 'false'], ['Buy Pier Sunset Restaurant $7,000', null]]);
    all('.loc-pick')[1].click();
    expect(hb.act.pickLocation).toHaveBeenCalledWith('truck');
    all('.loc-door').find((b) => nameOf(b) === 'Paint studio')!.click();
    expect([hb.act.paintTruck.mock.calls.length, hb.ui.places.isOpen]).toEqual([1, false]);
  });
  it('Locations goes on to the grill in Upgrades', () => {
    hb.ui.places.open();
    all('.loc-door')[0].click();
    expect([hb.ui.places.isOpen, hb.ui.gear.isOpen, all('.is-called').map(nameOf)]).toEqual([false, true, ['Beach Grill']]);
  });
  it('Activities has the week ahead, Special Orders, the pots and every side game', () => {
    hb.ui.games.open();
    expect(all('.pier-day')).toHaveLength(HARBOR_WEEK);
    expect(all('.pier-row h3').map((e) => e.textContent)).toEqual(['Special Orders', 'Crab & Shrimp Pots', ...PIER_UNLOCKS.filter((u) => u.id !== 'orders' && u.id !== 'traps').map((u) => u.name)]);
  });
});

describe('the cat\'s toys', () => {
  const toy = (name: string) => all('.cat-bar > button').find((b) => b.dataset.tip === name) as HTMLButtonElement;
  const play = () => hb.act.catPlay as unknown as Record<'press' | 'letGo' | 'treat' | 'toggleYarn', ReturnType<typeof vi.fn>>;
  const offer = () => document.querySelector<HTMLElement>('.cat-offer')!;

  it('each has a name to show under the mouse, and the browser adds none of its own', () => {
    Object.assign(state.catCare, { treats: 3, yarn: true });
    hb.ui.refreshCat();
    for (const name of ['Pet', 'Give treat', 'Laser', 'Roll yarn']) expect(toy(name), name).toBeTruthy();
    expect(all('.cat-bar [title]')).toEqual([]);
  });
  it('the heart pets him and the yarn is taken out to throw', () => {
    state.catCare.yarn = true;
    hb.ui.refreshCat();
    toy('Pet').click();
    toy('Roll yarn').click();
    expect([play().press, play().letGo, play().toggleYarn].map((f) => f.mock.calls.length)).toEqual([1, 1, 1]);
  });
  it('an empty jar offers a treat for $3, and buys one', () => {
    Object.assign(state, { money: 10 });
    state.catCare.treats = 0;
    hb.ui.refreshCat();
    toy('Give treat').click();
    expect([offer().hidden, hb.ui.sheetOpen, offer().querySelector('button')!.textContent]).toEqual([false, true, 'Buy a treat for $3']);
    expect(play().treat).not.toHaveBeenCalled();
    offer().querySelector('button')!.click();
    expect([state.money, state.catCare.treats, offer().hidden, hb.ui.sheetOpen]).toEqual([7, 1, true, false]);
    hb.ui.refreshCat();
    toy('Give treat').click();
    expect(play().treat).toHaveBeenCalledTimes(1);
  });
  it('the offer goes away by a click outside or on the jar, and never sells what you can\'t pay', () => {
    Object.assign(state, { money: 2 });
    state.catCare.treats = 0;
    hb.ui.refreshCat();
    toy('Give treat').click();
    expect(offer().querySelector('button')!.disabled).toBe(true);
    toy('Give treat').click();
    expect(offer().hidden).toBe(true);
    toy('Give treat').click();
    press(document.querySelector<HTMLElement>('.shop-head')!, 'pointerdown');
    expect([offer().hidden, state.money, state.catCare.treats]).toEqual([true, 2, 0]);
  });
});
