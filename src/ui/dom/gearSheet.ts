// The Harbor's Upgrades sheet. Its first tab sells everything that makes you better at fishing and cooking: boat, rod, grill, the
// kitchens, the drink stations and the pots. Its second is the doors to how everything looks (customizeTiles.ts).
import type Phaser from 'phaser';
import { FULL_BAR } from '../../config/barData';
import { SUSHI } from '../../config/sushiData';
import { SMOOTHIE_STATION, TRUCK } from '../../config/truckData';
import { BOATS, GRILL_UPGRADES, JUICER, RODS, rodPerk, type GrillLevel } from '../../config/upgradeData';
import { state } from '../../state/GameState';
import { benefitOf, type PurchaseId } from '../../systems/HarborShop';
import { potsActivity } from '../../systems/PierActivities';
import { sushiNeeds } from '../../systems/SushiCounter';
import { boatLookOf, currentBoatLook } from '../boatArt';
import { snapshotGrill } from '../shop/grillPreview';
import { snapshotBoat, snapshotRod } from '../shop/harborArt';
import { money } from '../widgets';
import { customizeTiles, type CustomizeActions } from './customizeTiles';
import { harborSheet, type HarborSheet } from './harborSheet';
import { checkIcon } from './icons';
import { potTools } from './pierHub';
import { glassButton, h } from './UiOverlay';
import './gearSheet.css';

export interface GearActions extends CustomizeActions {
  buyBoat(): void;
  buyRod(): void;
  buyGrill(): void;
  buyJuicer(): void;
  buyTruck(): void;
  buySmoothie(): void;
  buySushi(): void;
  buyFullBar(): void;
}
export type GearTab = 'upgrades' | 'customize';
/** What a shortcut may ask to see first. */
export type GearPart = 'boat' | 'rod' | 'grill' | 'kitchens' | 'drinks' | 'pots';

interface StatRow { label: string; cur: number; next: number | null; max: number; fmt: (v: number) => string; }

/** A picture of what the money buys, or of what you have once there is nothing left to buy, with its name and what it brings. */
function picture(render: (cb: (img: HTMLImageElement) => void) => void, next: boolean, caption: (Node | string)[], brings: HTMLElement): HTMLElement {
  const img = h('img', { class: 'pv-img', alt: '', draggable: 'false' });
  render((src) => { img.src = src.src; });
  return h('figure', { class: 'pv-slot' }, h('div', { class: 'pv-frame' }, img, h('span', { class: `pv-chip pv-chip--${next ? 'next' : 'yours'}` }, next ? 'Next' : 'Yours')), h('figcaption', { class: 'pv-cap' }, h('p', { class: 'pv-names' }, ...caption), brings));
}
const fromTo = (now: string, next?: string): (Node | string)[] => (next
  ? [h('span', { class: 'ink-now' }, now), h('span', { class: 'pv-arrow', 'aria-label': 'to' }, '→'), h('span', { class: 'ink-next' }, next)]
  : [h('span', { class: 'ink-now' }, now)]);

function bar(frac: number, tone: 'now' | 'next'): HTMLElement {
  const fill = h('i', { class: `bar__fill bar__fill--${tone}` });
  fill.style.width = `${Math.round(Math.max(0, Math.min(1, frac)) * 100)}%`;
  return h('span', { class: 'bar' }, fill);
}

function pips(level: number, max: number): HTMLElement {
  const el = h('span', { class: 'pips', role: 'img', 'aria-label': `Level ${level} of ${max}` });
  for (let i = 0; i < max; i++) el.append(h('i', { class: i < level ? 'on' : '' }));
  return el;
}

/** The line beside a picture: what the next one brings, or `owned` when there is no next one. */
const gain = (id: PurchaseId, owned: string): HTMLElement => h('p', { class: 'card__sub' }, benefitOf(state, id) ?? owned);

const done = (words: string): HTMLElement => h('div', { class: 'cta-max' }, h('span', { class: 'cta-max__icon' }, checkIcon()), words);
const need = (cost: number): string => `need ${money(cost - state.money)} more`;

function cta(next: { name: string; cost: number } | null, buy: () => void): HTMLElement {
  if (!next) return done('Fully upgraded');
  const can = state.money >= next.cost;
  const b = glassButton([h('span', {}, can ? `Buy ${next.name}` : next.name), h('span', { class: can ? 'cta-price' : 'cta-need' }, can ? money(next.cost) : need(next.cost))], buy,
    { variant: can ? 'primary' : 'glass', class: `cta ${can ? '' : 'cta--locked'}`.trim() });
  b.disabled = !can;
  return b;
}

const card = (part: GearPart, title: string, head: HTMLElement | null, ...inside: (HTMLElement | null)[]): HTMLElement =>
  h('article', { class: `card card--${part}`, 'data-part': part, 'aria-label': title }, h('div', { class: 'card__head' }, h('h3', { class: 'card__title' }, title), head), ...inside);

/** One line of a list card: a name, what it brings, and its price, its lock or its tick. */
function offer(name: string, id: PurchaseId, cost: number, owned: boolean, buy: () => void, missing: string | null = null): HTMLElement {
  const perk = benefitOf(state, id)!, locked = missing ?? (cost > state.money ? need(cost) : null);
  let end: HTMLElement;
  if (owned) end = h('span', { class: 'offer__own' }, checkIcon(), 'Owned');
  else {
    const b = glassButton(locked ?? `Buy ${money(cost)}`, buy, { variant: locked ? 'glass' : 'primary', class: `offer__buy ${locked ? 'is-locked' : ''}`.trim(), ariaLabel: `Buy ${name} ${money(cost)}` });
    b.disabled = locked !== null;
    end = b;
  }
  return h('div', { class: 'offer' }, h('div', { class: 'offer__text' }, h('h4', {}, name, !owned && locked ? h('span', { class: 'offer__cost' }, money(cost)) : null), h('p', {}, perk)), end);
}

/** What the restaurant still waits for, other than money. */
export function sushiMissing(): string | null {
  const needs = sushiNeeds(state);
  return needs === 'truck' ? 'needs the truck' : needs === 'rating' ? `needs a ${SUSHI.minRating.toFixed(1)} rating` : null;
}

export function gearSheet(scene: Phaser.Scene, layer: HTMLElement, o: { opener: () => HTMLElement; act: GearActions; potsChanged: (bought: boolean) => void; /** Put into the Customize tab once it holds something. */ more: HTMLElement }): HarborSheet<GearTab> {
  const { act } = o;

  const boatCard = (): HTMLElement => {
    const lvl = state.boatLevel, cur = state.boat, next = BOATS[lvl] as (typeof BOATS)[number] | undefined, max = BOATS[BOATS.length - 1].capacity;
    const track = h('div', { class: 'slots' }), part = (cls: string, from: number, to: number) => {
      const i = h('i', { class: cls });
      i.style.left = `${(from / max) * 100}%`; i.style.width = `${((to - from) / max) * 100}%`;
      track.append(i);
    };
    part('slots__now', 0, cur.capacity);
    if (next) part('slots__next', cur.capacity, next.capacity);
    return card('boat', 'Boat & Cooler', pips(lvl, BOATS.length),
      picture((cb) => snapshotBoat(scene, next ? boatLookOf(state, lvl + 1) : currentBoatLook(), cb), !!next, fromTo(cur.name, next?.name), gain('boat', `Holds ${cur.capacity} slots, the most there is.`)),
      h('div', { class: 'card__body' }, h('p', { class: 'cooler-line' }, ...fromTo(cur.cooler, next?.cooler)), track),
      h('div', { class: 'card__acts' }, cta(next ?? null, act.buyBoat), glassButton('Repaint', () => { sheet.close(); act.boatLook(); }, { class: 'card__more', ariaLabel: 'Change your boat’s look' })));
  };

  const rodCard = (): HTMLElement => {
    const lvl = state.rodLevel, rod = state.rod, next = RODS[lvl] as (typeof RODS)[number] | undefined, base = RODS[0], top = RODS[RODS.length - 1];
    const row = (label: string, of: (r: typeof base) => number): StatRow => ({ label, cur: of(rod), next: next ? of(next) : null, max: of(top), fmt: (v) => `${Math.round((v / of(base)) * 100)}%` });
    const rows = [
      row('Drop speed', (r) => r.dropSpeed), row('Reel-up speed', (r) => r.reelSpeed), row('Reel power', (r) => r.reelMult), row('Line strength', (r) => r.tensionMult),
      // How much the rod calms a fish's darting and shake.
      row('Steadiness', (r) => 1 / r.chaosMult),
    ];
    const grid = h('div', { class: `stats ${next ? '' : 'stats--max'}`.trim() });
    for (const r of rows) {
      grid.append(h('span', { class: 'stats__label' }, r.label), h('span', { class: 'stats__cell' }, bar(r.cur / r.max, 'now'), h('b', { class: 'ink-now' }, r.fmt(r.cur))));
      if (r.next !== null) grid.append(h('span', { class: 'stats__cell' }, bar(r.next / r.max, 'next'), h('b', { class: 'ink-next' }, r.fmt(r.next))));
    }
    return card('rod', 'Fishing Rod', pips(lvl, RODS.length),
      picture((cb) => snapshotRod(scene, next ? lvl + 1 : lvl, cb), !!next, fromTo(rod.name, next?.name), gain('rod', rodPerk(rod))),
      h('div', { class: 'card__body' }, grid), cta(next ?? null, act.buyRod));
  };

  const grillCard = (): HTMLElement => {
    const lvl = state.grillLevel, cur = state.grill, next = GRILL_UPGRADES[lvl] as (typeof GRILL_UPGRADES)[number] | undefined, level: GrillLevel = next?.level ?? lvl;
    return card('grill', 'Beach Grill', pips(lvl, GRILL_UPGRADES.length),
      picture((cb) => snapshotGrill(scene, level, cb), !!next, fromTo(cur.name, next?.name), gain('grill', `Cooks ${cur.slots} fish at once.`)),
      h('div', { class: 'card__body' }, h('p', { class: 'card__blurb' }, (next ?? cur).blurb)), cta(next ?? null, act.buyGrill));
  };

  const kitchensCard = (): HTMLElement => card('kitchens', 'Kitchens', null,
    offer('Food Truck', 'truck', TRUCK.cost, state.truckOwned, act.buyTruck),
    offer(SUSHI.name, 'sushi', SUSHI.cost, state.sushiOwned, act.buySushi, sushiMissing()));

  const drinksCard = (): HTMLElement => card('drinks', 'Drink Stations', null,
    offer(JUICER.name, 'juicer', JUICER.cost, state.hasJuicer, act.buyJuicer),
    offer(SMOOTHIE_STATION.name, 'smoothie', SMOOTHIE_STATION.cost, state.hasSmoothieStation, act.buySmoothie, state.truckOwned ? null : 'needs the truck'),
    offer(FULL_BAR.name, 'bar', FULL_BAR.cost, state.hasFullBar, act.buyFullBar, state.sushiOwned ? null : 'needs the restaurant'));

  const potsCard = (): HTMLElement => {
    const a = potsActivity();
    return card('pots', 'Crab & Shrimp Pots', h('span', { class: `pier-pill pier-pill--${a.tone}` }, a.status), h('p', { class: 'card__blurb' }, a.note ?? a.blurb), a.tone === 'locked' ? null : potTools(o.potsChanged));
  };

  const sheet: HarborSheet<GearTab> = harborSheet<GearTab>(scene, layer, {
    title: 'Upgrades', className: 'pier-sheet--gear', opener: o.opener, tabs: [{ id: 'upgrades', name: 'Upgrades' }, { id: 'customize', name: 'Customize' }],
    rows: (tab) => (tab === 'upgrades' ? [boatCard(), rodCard(), grillCard(), kitchensCard(), drinksCard(), potsCard()]
      : [...customizeTiles(act, (to) => { sheet.close(); to(); }), ...(o.more.childElementCount ? [o.more] : [])]),
  });
  // What it opens covers the Harbor, not this sheet. Capture closes this one before that one opens.
  o.more.addEventListener('click', () => sheet.close(), true);
  return sheet;
}
