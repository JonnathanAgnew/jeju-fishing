// The Harbor's Locations sheet: the three places to cook, side by side. Pick tonight's, buy the next one, or step into what belongs
// to it, such as the truck's paint studio.
import type Phaser from 'phaser';
import { FULL_BAR } from '../../config/barData';
import { SPOT_NAMES } from '../../config/harborData';
import { SUSHI } from '../../config/sushiData';
import { SMOOTHIE_STATION, TRUCK, type NightLocation } from '../../config/truckData';
import { JUICER } from '../../config/upgradeData';
import { state } from '../../state/GameState';
import { audio } from '../../systems/AudioManager';
import { benefitOf } from '../../systems/HarborShop';
import { snapshotGrill } from '../shop/grillPreview';
import { PREVIEW_H, PREVIEW_W } from '../shop/harborArt';
import { paintHouse } from '../story/houseArt';
import { money } from '../widgets';
import { PICTURES } from './customizeTiles';
import { type GearPart, sushiMissing } from './gearSheet';
import { harborSheet, type HarborSheet } from './harborSheet';
import { checkIcon } from './icons';
import { glassButton, h } from './UiOverlay';
import './placesSheet.css';

export interface PlaceActions {
  /** Serve tonight at an owned location. */
  pickLocation(loc: NightLocation): void;
  buyTruck(): void;
  buySushi(): void;
  paintTruck(): void;
}

/** The restaurant as the story paints it, lanterns lit. */
const HOUSE = { w: 256, h: 160 };
function houseArt(): HTMLCanvasElement {
  const c = h('canvas', { width: String(HOUSE.w), height: String(HOUSE.h) });
  paintHouse(c.getContext('2d')!, 1);
  return c;
}
const sized = <T extends HTMLCanvasElement | HTMLImageElement>(art: T): T => {
  art.style.setProperty('--w', String(art.width)); art.style.setProperty('--h', String(art.height));
  return art;
};

interface Place {
  loc: NightLocation;
  name: string;
  line: string;
  art: HTMLCanvasElement | HTMLImageElement;
  extra: { name: string; owned: boolean };
  /** Null once it is owned. */
  sale: { cost: number; missing: string | null; buy(): void } | null;
  /** The second button: into something that belongs to this place. */
  door: { label: string; go(): void };
}

export function placesSheet(scene: Phaser.Scene, layer: HTMLElement, o: { opener: () => HTMLElement; act: PlaceActions; toGear: (part: GearPart) => void }): HarborSheet {
  const { act } = o, leave = (to: () => void) => () => { audio.click(); sheet.close(); to(); };

  const places = (): Place[] => {
    const grill = h('img', { alt: '', width: String(PREVIEW_W), height: String(PREVIEW_H), draggable: 'false' });
    snapshotGrill(scene, state.grillLevel, (src) => {
      grill.src = src.src;
      // The same picture stretched behind it carries its sky and sand out to the card's edges.
      grill.parentElement?.style.setProperty('background-image', `url(${src.src})`);
    });
    return [
      {
        loc: 'grill', name: SPOT_NAMES.grill, line: `${state.grill.name}, ${state.grill.slots === 1 ? 'one fish' : `${state.grill.slots} fish`} at a time.`, art: grill,
        extra: { name: JUICER.name, owned: state.hasJuicer }, sale: null, door: { label: 'Upgrade the grill', go: leave(() => o.toGear('grill')) },
      },
      {
        loc: 'truck', name: SPOT_NAMES.truck, line: `${TRUCK.dish}. ${benefitOf(state, 'truck')}.`, art: PICTURES.paintTruck(),
        extra: { name: SMOOTHIE_STATION.name, owned: state.hasSmoothieStation }, sale: state.truckOwned ? null : { cost: TRUCK.cost, missing: null, buy: act.buyTruck },
        door: { label: 'Paint studio', go: leave(act.paintTruck) },
      },
      {
        loc: 'sushi', name: SUSHI.name, line: `Sliced to order at the counter. ${benefitOf(state, 'sushi')}.`, art: houseArt(),
        extra: { name: FULL_BAR.name, owned: state.hasFullBar }, sale: state.sushiOwned ? null : { cost: SUSHI.cost, missing: sushiMissing(), buy: act.buySushi },
        door: { label: 'Drinks', go: leave(() => o.toGear('drinks')) },
      },
    ];
  };

  const main = ({ loc, name, sale }: Place): HTMLElement => {
    if (!sale) {
      const tonight = state.tonightLocation === loc;
      const b = glassButton(tonight ? [checkIcon(), 'Cooking here tonight'] : 'Cook here tonight', () => act.pickLocation(loc), { class: `loc-pick ${tonight ? 'is-tonight' : ''}`.trim(), ariaLabel: `Serve tonight at ${SPOT_NAMES[loc]}` });
      b.setAttribute('aria-pressed', String(tonight));
      return b;
    }
    const locked = sale.missing ?? (sale.cost > state.money ? `need ${money(sale.cost - state.money)} more` : null);
    const b = glassButton(locked ? [money(sale.cost), h('span', { class: 'loc-need' }, locked)] : `Buy for ${money(sale.cost)}`, sale.buy, { variant: locked ? 'glass' : 'primary', class: `loc-pick ${locked ? 'is-locked' : ''}`.trim(), ariaLabel: `Buy ${name} ${money(sale.cost)}` });
    b.disabled = locked !== null;
    return b;
  };

  const sheet = harborSheet(scene, layer, {
    title: 'Locations', className: 'pier-sheet--places', opener: o.opener,
    rows: () => places().map((p) => h('article', { class: `loc ${state.tonightLocation === p.loc ? 'loc--tonight' : ''}`.trim(), 'data-part': p.loc, 'aria-label': p.name },
      h('div', { class: `loc-art loc-art--${p.loc}`, 'aria-hidden': 'true' }, sized(p.art)),
      h('div', { class: 'loc-body' },
        h('h3', {}, p.name), h('p', {}, p.line),
        h('p', { class: `loc-extra ${p.extra.owned ? 'is-owned' : ''}`.trim() }, p.extra.owned ? checkIcon() : null, p.extra.owned ? p.extra.name : `No ${p.extra.name} yet`),
        h('div', { class: 'loc-acts' }, main(p), p.sale ? null : glassButton(p.door.label, p.door.go, { class: 'loc-door' }))))),
  });
  return sheet;
}
