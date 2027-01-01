// What the Harbor puts over its view: a slim header, a glass dock along the bottom and the cat's toys on top of it. The middle stays
// open. Everything to buy, pick or play is in a sheet behind one of the dock's buttons, and hide() takes the rest away too.
import type Phaser from 'phaser';
import { COPY } from '../../config/copy';
import type { NightLocation } from '../../config/truckData';
import { state } from '../../state/GameState';
import { audio } from '../../systems/AudioManager';
import { festivalNews } from '../../systems/Festivals';
import { inReach, pierCalls, tonightSpot } from '../../systems/HarborCalls';
import { cupNews, isCupDay } from '../../systems/VolleyballCup';
import type { CatPlay } from '../cat/catPlay';
import { festivalBadge } from '../festival/badge';
import { openPhotoMode } from '../photo/photoMode';
import { ballIcon } from '../volleyball/ballArt';
import { money } from '../widgets';
import { mountCatBar } from './catBar';
import { customizeSheet } from './customizeSheet';
import { controlsIn } from './focus';
import { type GearActions, gearSheet } from './gearSheet';
import type { HarborSheet } from './harborSheet';
import { cameraIcon, coinIcon, eyeIcon } from './icons';
import { PadBar, type Hint } from './padHints';
import { pierHub } from './pierHub';
import { placesSheet } from './placesSheet';
import { glassButton, h, mountSceneUi } from './UiOverlay';
import './shopOverlay.css';

export interface ShopActions extends GearActions {
  /** Serve tonight at an owned location. */
  pickLocation(loc: NightLocation): void;
  journal(): void;
  headOut(): void;
  catPlay: CatPlay;
  /** Whether the Harbor takes input now. */
  catLive(): boolean;
  /** After a small buy for the cat. */
  spent(): void;
  /** Open a pier scene (side game, Special Orders, pot haul). */
  play(scene: string): void;
}

export interface ShopOverlay {
  /** Re-read state (wallet, badges, open sheets) after a purchase. */
  refresh(): void;
  /** Re-read the cat's toys alone. */
  refreshCat(): void;
  /** Whether the ring is on the cat, where the pad has buttons of its own for him. */
  nearCat(on: boolean): void;
  /** Wallet shimmer after a purchase. */
  celebrate(): void;
  gear: HarborSheet;
  customize: HarborSheet;
  places: HarborSheet;
  games: HarborSheet;
  readonly sheetOpen: boolean;
  /** The button that takes the cat's yarn out. */
  yarnButton: HTMLElement;
  /** Hide everything over the view, or bring it back. */
  hide(on: boolean): void;
  readonly hidden: boolean;
  /** Move the focus ring to the next or the previous part of the screen. */
  jump(by: 1 | -1): void;
  /** What the gamepad's buttons do now. */
  keys(hints: readonly Hint[]): void;
  /** Where the header keeps its pause button. */
  pauseSlot: HTMLElement;
  /** The end of the Customize sheet. Empty unless something is put there. */
  more: HTMLElement;
}

/** Today's tournament, tonight's festival, or the news of the next one. Null on a quiet day. */
function daySign(): HTMLElement | null {
  if (isCupDay(state.day)) return h('p', { class: 'fest-sign fest-sign--tonight fest-sign--cup' }, ballIcon(0), h('span', {}, cupNews(state.day)));
  const news = festivalNews(state.day);
  if (!news) return null;
  const { def, season } = news.festival;
  return h('p', { class: `fest-sign ${news.inDays ? '' : 'fest-sign--tonight'}`.trim() }, festivalBadge(def.id, season), h('span', {}, news.text));
}

export function mountShopOverlay(scene: Phaser.Scene, act: ShopActions): ShopOverlay {
  const layer = mountSceneUi(scene, 'boathouse', 'shop-ui');

  // ---- Header ----
  const walletText = h('span', { class: 'wallet__amt' });
  const wallet = h('div', { class: 'wallet', role: 'status', 'aria-live': 'polite', 'aria-label': 'Money' }, h('span', { class: 'wallet__coin' }, coinIcon()), walletText);
  const pauseSlot = h('span', { class: 'pause-slot' });
  const tool = (icon: SVGSVGElement, name: string, key: string, run: () => void) => {
    const b = glassButton(icon, run, { variant: 'icon', class: 'head-tool', ariaLabel: name });
    b.title = `${name} (${key})`;
    return b;
  };
  const sign = daySign();
  const head = h('header', { class: 'shop-head' },
    h('div', { class: 'glass head-pill head-pill--name' }, h('h1', { class: 'shop-title' }, `Harbor · Day ${state.day}`), sign),
    // toastLane.ts measures this to place itself.
    h('div', { class: 'toast-slot', 'aria-hidden': 'true' }),
    h('div', { class: 'glass head-pill head-pill--end' }, wallet,
      tool(eyeIcon(), 'Hide the buttons', 'H', () => { audio.click(); hide(true); }),
      tool(cameraIcon(), 'Photo Mode', 'C', () => { audio.click(); openPhotoMode(); }), pauseSlot));

  // ---- Dock ----
  const dockButton = (name: string, run: () => void, sub: HTMLElement | null = null) => {
    const b = glassButton([h('span', { class: 'dock-name' }, name), sub, h('span', { class: 'dock-dot', 'aria-hidden': 'true' })], run, { class: 'dock-btn', ariaLabel: name });
    return b;
  };
  const opens = (sheet: () => HarborSheet) => () => { audio.click(); sheet().open(); };
  const spot = h('span', { class: 'dock-sub' });
  const gearBtn = dockButton('Upgrades', opens(() => gear));
  const looksBtn = dockButton('Customize', opens(() => looks));
  const placesBtn = dockButton('Locations', opens(() => places), spot);
  const gamesBtn = dockButton('Mini-Games', opens(() => games));
  const headOut = glassButton([h('span', {}, `Head out for Day ${state.day}`), h('span', { class: 'head-out__arrow', 'aria-hidden': 'true' }, '→')], act.headOut, { variant: 'primary', class: 'head-out' });
  const dock = h('nav', { class: 'glass shop-dock', 'aria-label': 'Harbor' }, h('div', { class: 'dock-row' }, gearBtn, looksBtn, placesBtn, gamesBtn, dockButton(COPY.journal, act.journal)), headOut);

  // ---- The cat's toys, and the pad's buttons beside them ----
  const padKeys = new PadBar('shop-keys');
  const cat = mountCatBar(scene, layer, { play: act.catPlay, live: act.catLive, spent: act.spent });
  const back = glassButton([eyeIcon(), h('span', {}, 'Show')], () => { audio.click(); hide(false); }, { class: 'hud-back', ariaLabel: 'Show the buttons' });
  back.hidden = true;
  layer.append(head, h('div', { class: 'above-dock' }, cat.el, padKeys.el), dock, back);

  // ---- Sheets ----
  const more = h('div', { class: 'cz-more' });
  const potsChanged = (bought: boolean) => { if (bought) act.spent(); else refresh(); };
  const gear = gearSheet(scene, layer, { opener: () => gearBtn, act, potsChanged });
  const looks = customizeSheet(scene, layer, { opener: () => looksBtn, act, more });
  const places = placesSheet(scene, layer, { opener: () => placesBtn, act, toGear: (part) => gear.open(part) });
  const games = pierHub(scene, layer, { opener: () => gamesBtn, play: act.play, potsChanged });
  const sheets = [gear, looks, places, games, cat.sheet];

  const badge = (b: HTMLElement, reasons: readonly string[]) => {
    b.classList.toggle('has-news', reasons.length > 0);
    b.title = reasons.join('. ');
  };
  function refresh(): void {
    walletText.textContent = money(state.money);
    spot.textContent = tonightSpot();
    badge(gearBtn, inReach().length ? ['You can afford an upgrade'] : []);
    badge(gamesBtn, pierCalls());
    cat.refresh();
    for (const s of [gear, looks, places, games]) s.refresh();
  }
  const celebrate = () => {
    wallet.classList.remove('is-spent');
    void wallet.offsetWidth; // restart the animation
    wallet.classList.add('is-spent');
  };
  const parts = [dock, cat.el, head];
  const hide = (on: boolean) => {
    layer.classList.toggle('is-bare', on);
    for (const p of parts) p.inert = on;
    back.hidden = !on;
  };
  const jump = (by: 1 | -1) => {
    const n = parts.length, at = parts.findIndex((p) => p.contains(document.activeElement)), from = at < 0 && by < 0 ? 0 : at;
    for (let i = 1; i <= n; i++) {
      const first = controlsIn(parts[(from + by * i + n * 2) % n])[0];
      if (first) { first.focus({ preventScroll: true }); return; }
    }
  };
  refresh();

  return {
    refresh, refreshCat: cat.refresh, nearCat: cat.near, yarnButton: cat.yarn, celebrate, gear, customize: looks, places, games, jump, hide, pauseSlot, more,
    get sheetOpen() { return cat.offering || sheets.some((s) => s.isOpen); },
    get hidden() { return !back.hidden; },
    keys: (hints) => padKeys.show(hints),
  };
}
