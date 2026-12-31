// Harbor Shop DOM overlay (v0.3 Pass 4): "Boathouse Lantern Glass" (.theme-boathouse).
//
// Layout (flex column, always inside the viewport from Mini 50% to Extra large 150%):
//   header bar (Harbor Shop + brass wallet + pause) / glass gear cards (Boat over Beach Grill on the
//   left, Rod over the Fruit Juicer Stand on the right) with a canvas-anchored clear column between them
//   for the dock art, under a small cat card (catCard.ts) / boardwalk strip (where to cook tonight, then the pier buttons) /
//   bottom row: Title, Customize (customizeSheet.ts) and the Fish Journal, an empty lane for toasts, and the way out to sea.
// Locations: the Beach Grill, the Food Truck (buy it, then its Smoothie Station) and the Pier Sunset Restaurant
// (buy it, then its Full Bar). Every owned location is a toggle that picks where tonight is served, and names its add-on.
// Both card columns follow UI Scale in width too, so Mini opens the view up. Each one is measured and
// fitted by fitColumn(), so nothing clips. The strip stays on one row: fitStrip() shrinks its type when the
// tiles would otherwise run past the edge or cut a name short.
// Gear previews are pixel-art snapshots shown at an integer multiple of their pixel size.
import Phaser from 'phaser';
import { FULL_BAR } from '../../config/barData';
import { COPY } from '../../config/copy';
import { SUSHI } from '../../config/sushiData';
import { SMOOTHIE_STATION, TRUCK, type NightLocation } from '../../config/truckData';
import { BOATS, GRILL_UPGRADES, JUICER, RODS, rodPerk } from '../../config/upgradeData';
import { state } from '../../state/GameState';
import { audio } from '../../systems/AudioManager';
import { cupNews, isCupDay } from '../../systems/VolleyballCup';
import { ballIcon } from '../volleyball/ballArt';
import { festivalNews } from '../../systems/Festivals';
import { benefitOf, type PurchaseId } from '../../systems/HarborShop';
import { sushiNeeds } from '../../systems/SushiCounter';
import { boatLookOf, currentBoatLook } from '../boatArt';
import { PREVIEW_H, PREVIEW_W, snapshotBoat, snapshotRod } from '../shop/harborArt';
import { snapshotGrill } from '../shop/grillPreview';
import { JUICER_H, JUICER_W, juicerPreview } from '../shop/juicerPreview';
import { onUiScale } from '../uiScale';
import { money } from '../widgets';
import { checkIcon, coinIcon, lockIcon } from './icons';
import { festivalBadge } from '../festival/badge';
import { mountCatCard } from './catCard';
import { glassButton, h, mountSceneUi } from './UiOverlay';
import type { CatPlay } from '../cat/catPlay';
import { customizeSheet } from './customizeSheet';
import type { HarborSheet } from './harborSheet';
import { createPierHub, type PierHub } from './pierHub';
import { controlsIn } from './focus';
import { PadBar, type Hint } from './padHints';
import './shopOverlay.css';

export interface ShopActions {
  buyBoat(): void;
  buyRod(): void;
  buyGrill(): void;
  buyJuicer(): void;
  buyTruck(): void;
  paintTruck(): void;
  buySmoothie(): void;
  buySushi(): void;
  buyFullBar(): void;
  /** Serve tonight at an owned location. */
  pickLocation(loc: NightLocation): void;
  title(): void;
  fisher(): void;
  boatLook(): void;
  cat(): void;
  surfboards(): void;
  journal(): void;
  headOut(): void;
  catPlay: CatPlay;
  /** Whether the Harbor takes input now. */
  catLive(): boolean;
  /** After a small buy on the cat card. */
  spent(): void;
  /** Open a pier scene (side game, Special Orders, pot haul). */
  play(scene: string): void;
}

export interface ShopOverlay {
  /** Re-read state (wallet, cards, day) after a purchase. */
  refresh(): void;
  /** Re-read the cat card alone. */
  refreshCat(): void;
  /** Whether the ring is on the cat, where the pad has buttons of its own for him. */
  nearCat(on: boolean): void;
  /** Wallet shimmer after a purchase. */
  celebrate(): void;
  /** The pier sheets. */
  pier: Pick<PierHub, 'activities' | 'pots'>;
  /** The sheet with everything whose look can be changed. */
  customize: HarborSheet;
  /** Move the focus ring to the next or the previous group of cards. */
  jump(by: 1 | -1): void;
  /** What the gamepad's buttons do now, along the bottom. */
  keys(hints: readonly Hint[]): void;
  /** Where the header keeps its pause button. */
  pauseSlot: HTMLElement;
  /** The row of buttons along the bottom, left of the way out. */
  nav: HTMLElement;
}

/** Smallest text a card column may use for bigger previews, as a share of its area's width: just under Normal,
 *  so Large and Extra large spend their room on text. */
const MIN_COL_TEXT = 0.014;

interface StatRow { label: string; cur: number; next: number | null; max: number; fmt: (v: number) => string; }

/** A crisp pixel-art preview. Its size comes from the column's --pv-w / --pv-h (see fitColumn). */
function pixelPreview(render: (cb: (img: HTMLImageElement) => void) => void, tone: 'now' | 'next' | 'yours', caption: string): HTMLElement {
  const img = h('img', { class: 'pv-img', alt: caption, draggable: 'false' });
  const frame = h('div', { class: 'pv-frame' }, img, h('span', { class: `pv-chip pv-chip--${tone}` }, tone === 'now' ? 'Now' : tone === 'next' ? 'Next' : 'Yours'));
  render((src) => { img.src = src.src; });
  return h('figure', { class: 'pv-slot' }, frame, h('figcaption', { class: 'pv-cap' }, caption));
}

/**
 * Fit a column of stacked cards into the space between the header and the boardwalk: the largest pixel
 * multiple for the previews, up to `most`, that still leaves readable text, then the largest text size.
 * Returns the multiple.
 */
function fitColumn(area: HTMLElement, col: HTMLElement, most = Infinity): number {
  const H = area.clientHeight, W = col.clientWidth;
  if (!H || !W) return 0;
  const dpr = window.devicePixelRatio || 1;
  // 1em at the chosen UI Scale, capped so the widest title row still fits.
  const base = Math.min(parseFloat(getComputedStyle(area).fontSize) || 16, W / 24);
  const readable = Math.min(base, area.clientWidth * MIN_COL_TEXT);
  const n2 = Math.max(1, Math.floor((W * 0.21 * dpr) / JUICER_W));
  col.style.setProperty('--stand-w', `${(n2 * JUICER_W) / dpr}px`);
  col.style.setProperty('--stand-h', `${(n2 * JUICER_H) / dpr}px`);
  const set = (n: number, em: number) => {
    col.style.setProperty('--pv-w', `${(n * PREVIEW_W) / dpr}px`);
    col.style.setProperty('--pv-h', `${(n * PREVIEW_H) / dpr}px`);
    col.style.fontSize = `${em}px`;
  };
  const fits = (n: number, em: number) => { set(n, em); return col.offsetHeight <= H; };
  for (let n = Math.max(1, Math.min(most, Math.floor((W * 0.44 * dpr) / PREVIEW_W))); ; n--) {
    if (fits(n, base)) return n;
    let lo = 4, hi = base;
    for (let i = 0; i < 7; i++) { const mid = (lo + hi) / 2; if (fits(n, mid)) lo = mid; else hi = mid; }
    if (n === 1 || lo >= readable) { set(n, lo); return n; }
  }
}

/** Shrink the boardwalk's type until its tiles fit on one row with every name in full. */
function fitStrip(strip: HTMLElement): void {
  strip.style.fontSize = '';
  if (!strip.clientWidth) return;
  const names = [...strip.querySelectorAll<HTMLElement>('.loc__name')];
  // The last tile's edge, not scrollWidth: tiles can run into the strip's end padding without counting as overflow.
  // 1px of slack: names' widths are rounded to whole pixels.
  const fits = () => strip.lastElementChild!.getBoundingClientRect().right
    <= strip.getBoundingClientRect().right - parseFloat(getComputedStyle(strip).paddingRight) + 1 && names.every((n) => n.scrollWidth <= n.clientWidth + 1);
  if (fits()) return;
  let lo = 4, hi = parseFloat(getComputedStyle(strip).fontSize);
  for (let i = 0; i < 7; i++) {
    const mid = (lo + hi) / 2;
    strip.style.fontSize = `${mid}px`;
    if (fits()) lo = mid; else hi = mid;
  }
  strip.style.fontSize = `${lo}px`;
}

function bar(frac: number, tone: 'now' | 'next'): HTMLElement {
  const fill = h('i', { class: `bar__fill bar__fill--${tone}` });
  fill.style.width = `${Math.round(Math.max(0, Math.min(1, frac)) * 100)}%`;
  return h('span', { class: 'bar' }, fill);
}

function pips(level: number, max: number): HTMLElement {
  const el = h('span', { class: 'pips', 'aria-label': `Level ${level} of ${max}` });
  for (let i = 0; i < max; i++) el.append(h('i', { class: i < level ? 'on' : '' }));
  return el;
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
  const wallet = h('div', { class: 'wallet', role: 'status', 'aria-live': 'polite' }, h('span', { class: 'wallet__coin' }, coinIcon()), walletText);
  const pauseSlot = h('span', { class: 'pause-slot' });
  const head = h('header', { class: 'glass shop-head' }, h('h1', { class: 'shop-title' }, 'Harbor Shop'), daySign(), h('div', { class: 'shop-head__end' }, wallet, pauseSlot));

  // ---- Cards ----
  const row = h('div', { class: 'cards-row' });
  const cards = h('main', { class: 'shop-cards' }, row);
  /** Both columns show their gear at the same size, the one the fuller column has room for. */
  const fit = () => {
    const cols = [...row.children] as HTMLElement[], sizes = cols.map((col) => fitColumn(cards, col)), least = Math.min(...sizes);
    cols.forEach((col, i) => { if (sizes[i] > least) fitColumn(cards, col, least); });
  };
  const cardsRo = new ResizeObserver(fit);
  cardsRo.observe(cards);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => cardsRo.disconnect());
  void document.fonts.ready.then(fit);

  // ---- Pier: buttons on the boardwalk, sheets over the whole screen ----
  const pier = createPierHub(scene, layer, { play: act.play, bought: () => { refresh(); celebrate(); } });

  // ---- Locations boardwalk ----
  const locs = h('div', { class: 'locs' });
  const places = h('section', { class: 'boardwalk__part boardwalk__part--cook', 'aria-label': 'Cook tonight at' }, h('h2', { class: 'boardwalk__title' }, 'Cook tonight at'), locs);
  const pierPart = h('section', { class: 'boardwalk__part', 'aria-label': 'Pier' }, h('h2', { class: 'boardwalk__title' }, 'Pier'), h('div', { class: 'pier-buttons' }, ...pier.buttons));
  const strip = h('div', { class: 'glass boardwalk' }, places, pierPart);
  const fitBoardwalk = () => fitStrip(strip);
  const stripRo = new ResizeObserver(fitBoardwalk);
  stripRo.observe(layer);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => stripRo.disconnect());
  // The layer keeps its size when UI Scale changes, so the observer alone would miss it.
  onUiScale(scene, fitBoardwalk);
  void document.fonts.ready.then(fitBoardwalk);

  // ---- Bottom nav ----
  const headOut = glassButton('', act.headOut, { variant: 'primary', class: 'head-out' });
  const customizeBtn = glassButton('Customize', () => { audio.click(); customize.open(); }, { class: 'nav-customize' });
  const customize = customizeSheet(scene, layer, { opener: () => customizeBtn, act });
  const nav = h('nav', { class: 'shop-nav', 'aria-label': 'Harbor' },
    h('div', { class: 'shop-nav__left' },
      glassButton('Title', act.title),
      customizeBtn,
      glassButton(COPY.journal, act.journal)),
    // toastLane.ts measures this to place itself.
    h('div', { class: 'toast-slot', 'aria-hidden': 'true' }),
    headOut);

  const padKeys = new PadBar('shop-keys');
  layer.append(head, cards, strip, nav, padKeys.el);
  const catCard = mountCatCard(scene, cards, { play: act.catPlay, live: act.catLive, spent: act.spent });

  const locText = (name: string, status: (HTMLElement | null)[], perk: string | null = null) => h('span', { class: 'loc__text' },
    h('span', { class: 'loc__name' }, name), perk ? h('span', { class: 'loc__perk' }, perk) : null, h('span', { class: 'loc__status' }, ...status));

  /** An owned location: a toggle, pressed on tonight's pick. `extra` is its add-on, once that is owned. */
  const pickTile = (loc: NightLocation, name: string, extra: string | false = false): HTMLElement => {
    const tonight = state.tonightLocation === loc;
    const status = [h('span', {}, tonight ? 'Tonight' : 'Open'), extra ? h('span', { class: 'loc__extra' }, checkIcon(), extra) : null];
    const b = glassButton([h('span', { class: 'loc__dot', 'aria-hidden': 'true' }), locText(name, status)],
      () => act.pickLocation(loc), { class: `loc ${tonight ? 'loc--tonight' : 'loc--open'}`, ariaLabel: `Serve tonight at ${name}` });
    b.setAttribute('aria-pressed', String(tonight));
    b.dataset.loc = loc;
    return b;
  };

  /** Something for sale on the strip: its price, or the one thing still missing, which also disables it. */
  const buyTile = (name: string, cost: number, buy: () => void, cls: string, key: PurchaseId, needs?: string | null): HTMLElement => {
    const short = cost - state.money, missing = needs ?? (short > 0 ? `need ${money(short)} more` : null);
    const status = missing ? h('span', { class: 'loc__need' }, missing) : h('span', { class: 'loc__price' }, money(cost));
    const perk = benefitOf(state, key);
    const b = glassButton(locText(name, [status], perk), buy, { class: `${cls} ${missing ? 'is-locked' : ''}`.trim(), ariaLabel: `Buy ${name} ${money(cost)}` });
    if (perk) b.title = perk;
    b.disabled = !!missing;
    b.dataset.loc = key;
    return b;
  };

  const truckRow = (): HTMLElement => {
    if (!state.truckOwned) return buyTile('Food Truck', TRUCK.cost, act.buyTruck, 'loc loc--buy', 'truck');
    return h('div', { class: 'loc-row' }, pickTile('truck', 'Food Truck', state.hasSmoothieStation && 'Smoothies'),
      state.hasSmoothieStation ? null : buyTile(SMOOTHIE_STATION.name, SMOOTHIE_STATION.cost, act.buySmoothie, 'loc-add', 'smoothie'));
  };

  const sushiRow = (): HTMLElement => {
    if (!state.sushiOwned) {
      const need = sushiNeeds(state);
      const missing = need === 'truck' ? 'needs the Food Truck' : need === 'rating' ? `needs a ${SUSHI.minRating.toFixed(1)} rating` : null;
      return buyTile(SUSHI.name, SUSHI.cost, act.buySushi, 'loc loc--buy', 'sushi', missing);
    }
    return h('div', { class: 'loc-row' }, pickTile('sushi', 'Pier Sunset', state.hasFullBar && FULL_BAR.name),
      state.hasFullBar ? null : buyTile(FULL_BAR.name, FULL_BAR.cost, act.buyFullBar, 'loc-add', 'bar'));
  };

  /** Rebuild the strip after a buy or a pick. Keyboard focus stays on the same location. */
  const paintLocations = () => {
    const at = locs.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.loc : undefined;
    locs.replaceChildren(
      pickTile('grill', 'Beach Grill'),
      truckRow(),
      sushiRow());
    // A bought add-on becomes part of the tile of the location it belongs to, so focus goes there.
    const home = at === 'bar' ? 'sushi' : at === 'smoothie' ? 'truck' : at;
    if (at) (locs.querySelector<HTMLElement>(`[data-loc="${at}"]:not(:disabled)`) ?? locs.querySelector<HTMLElement>(`[data-loc="${home}"]`))?.focus();
    fitBoardwalk();
  };

  /** The line under a card's title: what the next one brings, or `owned` when there is no next one. */
  const gain = (id: PurchaseId, owned: string | null = null): HTMLElement | null => {
    const line = benefitOf(state, id) ?? owned;
    return line === null ? null : h('p', { class: 'card__sub' }, line);
  };

  const boatCard = (): HTMLElement => {
    const lvl = state.boatLevel;
    const cur = state.boat;
    const next = lvl < BOATS.length ? BOATS[lvl] : null;
    const look = currentBoatLook();
    const max = BOATS[BOATS.length - 1].capacity;
    const previews = next
      ? h('div', { class: 'pv-row' },
        pixelPreview((cb) => snapshotBoat(scene, look, cb), 'now', cur.name),
        h('span', { class: 'pv-arrow', 'aria-hidden': 'true' }, '→'),
        pixelPreview((cb) => snapshotBoat(scene, boatLookOf(state, lvl + 1), cb), 'next', next.name))
      : h('div', { class: 'pv-row pv-row--solo' }, pixelPreview((cb) => snapshotBoat(scene, look, cb), 'yours', cur.name));

    // Cooler slot bar: yellow is what you carry now, emerald what the next boat adds.
    const track = h('div', { class: 'slots' });
    const nowFill = h('i', { class: 'slots__now' });
    nowFill.style.width = `${(cur.capacity / max) * 100}%`;
    track.append(nowFill);
    if (next) {
      const add = h('i', { class: 'slots__next' });
      add.style.left = `${(cur.capacity / max) * 100}%`;
      add.style.width = `${((next.capacity - cur.capacity) / max) * 100}%`;
      track.append(add);
    }
    const cooler = h('span', { class: 'cooler-line' },
      h('span', { class: 'ink-now' }, cur.cooler),
      next ? h('span', { class: 'slot-info__to' }, ' → ') : null,
      next ? h('span', { class: 'ink-next' }, next.cooler) : null);
    const slotInfo = h('div', { class: 'slot-info' },
      cooler,
      gain('boat', `Holds ${cur.capacity} slots, the most there is.`));

    return h('article', { class: 'glass card card--boat', 'aria-label': 'Boat and Cooler' },
      h('div', { class: 'card__head' }, h('h2', { class: 'card__title' }, 'Boat & Cooler'), pips(lvl, BOATS.length)),
      previews,
      h('div', { class: 'card__body' }, slotInfo, track),
      cta(next, act.buyBoat));
  };

  const grillCard = (): HTMLElement => {
    const lvl = state.grillLevel;
    const cur = state.grill;
    const next = lvl < GRILL_UPGRADES.length ? GRILL_UPGRADES[lvl] : null;
    const previews = next
      ? h('div', { class: 'pv-row' },
        pixelPreview((cb) => snapshotGrill(scene, lvl, cb), 'now', cur.name),
        h('span', { class: 'pv-arrow', 'aria-hidden': 'true' }, '→'),
        pixelPreview((cb) => snapshotGrill(scene, next.level, cb), 'next', next.name))
      : h('div', { class: 'pv-row pv-row--solo' }, pixelPreview((cb) => snapshotGrill(scene, lvl, cb), 'yours', cur.name));

    return h('article', { class: 'glass card card--grill', 'aria-label': 'Beach Grill' },
      h('div', { class: 'card__head' }, h('h2', { class: 'card__title' }, 'Beach Grill'), gain('grill', `Cooks ${cur.slots} fish at once.`), pips(lvl, GRILL_UPGRADES.length)),
      previews,
      cta(next, act.buyGrill));
  };

  const rodCard = (): HTMLElement => {
    const lvl = state.rodLevel;
    const rod = state.rod;
    const next = lvl < RODS.length ? RODS[lvl] : null;
    const base = RODS[0];
    const top = RODS[RODS.length - 1];
    const pct = (v: number, b: number) => `${Math.round((v / b) * 100)}%`;
    const rows: StatRow[] = [
      { label: 'Drop speed', cur: rod.dropSpeed, next: next?.dropSpeed ?? null, max: top.dropSpeed, fmt: (v) => pct(v, base.dropSpeed) },
      { label: 'Reel-up speed', cur: rod.reelSpeed, next: next?.reelSpeed ?? null, max: top.reelSpeed, fmt: (v) => pct(v, base.reelSpeed) },
      { label: 'Reel power', cur: rod.reelMult, next: next?.reelMult ?? null, max: top.reelMult, fmt: (v) => pct(v, base.reelMult) },
      { label: 'Line strength', cur: rod.tensionMult, next: next?.tensionMult ?? null, max: top.tensionMult, fmt: (v) => pct(v, base.tensionMult) },
      // Steadiness: how much the rod calms a fish's darting and shake (inverse of chaosMult).
      { label: 'Steadiness', cur: 1 / rod.chaosMult, next: next ? 1 / next.chaosMult : null, max: 1 / top.chaosMult, fmt: (v) => pct(v, 1 / base.chaosMult) },
    ];
    const previews = next
      ? h('div', { class: 'pv-row' },
        pixelPreview((cb) => snapshotRod(scene, lvl, cb), 'now', rod.name),
        h('span', { class: 'pv-arrow', 'aria-hidden': 'true' }, '→'),
        pixelPreview((cb) => snapshotRod(scene, lvl + 1, cb), 'next', next.name))
      : h('div', { class: 'pv-row pv-row--solo' }, pixelPreview((cb) => snapshotRod(scene, lvl, cb), 'yours', rod.name));

    const grid = h('div', { class: `stats ${next ? '' : 'stats--max'}`.trim(), role: 'table', 'aria-label': 'Rod stats' },
      h('span', { class: 'stats__h' }),
      h('span', { class: 'stats__h ink-now' }, 'Now'),
      next ? h('span', { class: 'stats__h ink-next' }, 'Upgrade') : null);
    for (const r of rows) {
      grid.append(h('span', { class: 'stats__label' }, r.label),
        h('span', { class: 'stats__cell' }, bar(r.cur / r.max, 'now'), h('b', { class: 'ink-now' }, r.fmt(r.cur))));
      if (r.next !== null) grid.append(h('span', { class: 'stats__cell' }, bar(r.next / r.max, 'next'), h('b', { class: 'ink-next' }, r.fmt(r.next))));
    }

    return h('article', { class: 'glass card card--rod', 'aria-label': 'Fishing Rod' },
      h('div', { class: 'card__head' }, h('h2', { class: 'card__title' }, 'Fishing Rod'), pips(lvl, RODS.length)),
      gain('rod', rodPerk(rod)),
      previews,
      h('div', { class: 'card__body' }, grid),
      cta(next, act.buyRod));
  };

  /** One compact row: the bare spot beside the grill, then the stand you get for it. */
  const juicerCard = (): HTMLElement => {
    const art = (locked: boolean, alt: string) => h('div', { class: `pv-frame ${locked ? 'stand-pv--locked' : ''}`.trim() },
      h('img', { class: 'stand-img', src: juicerPreview(locked), alt, draggable: 'false' }),
      locked ? h('span', { class: 'stand-lock' }, lockIcon()) : null);
    return h('article', { class: 'glass card card--juicer', 'aria-label': JUICER.name },
      state.hasJuicer ? null : art(true, 'Not built yet'),
      state.hasJuicer ? null : h('span', { class: 'pv-arrow', 'aria-hidden': 'true' }, '→'),
      art(false, JUICER.name),
      h('div', { class: 'card__body' },
        h('h2', { class: 'card__title' }, JUICER.name),
        h('p', { class: 'card__blurb' }, state.hasJuicer ? 'Open beside the Beach Grill at night.' : benefitOf(state, 'juicer')!),
        state.hasJuicer
          ? h('div', { class: 'cta-max' }, h('span', { class: 'cta-max__icon' }, checkIcon()), 'Owned')
          : cta({ name: 'Stand', cost: JUICER.cost }, act.buyJuicer)));
  };

  function cta(next: { name: string; cost: number } | null, buy: () => void): HTMLElement {
    if (!next) return h('div', { class: 'cta-max' }, h('span', { class: 'cta-max__icon' }, checkIcon()), 'Fully upgraded');
    if (state.money >= next.cost) {
      return glassButton([h('span', {}, `Buy ${next.name}`), h('span', { class: 'cta-price' }, money(next.cost))], buy, { variant: 'primary', class: 'cta' });
    }
    const b = glassButton([h('span', {}, next.name), h('span', { class: 'cta-need' }, `need ${money(next.cost - state.money)} more`)], () => {}, { class: 'cta cta--locked' });
    b.disabled = true;
    return b;
  }

  const refresh = () => {
    walletText.textContent = `${money(state.money)} to spend`;
    headOut.replaceChildren(h('span', {}, `Head out for Day ${state.day}`), h('span', { class: 'head-out__arrow', 'aria-hidden': 'true' }, '→'));
    if (row.contains(document.activeElement)) (document.activeElement as HTMLElement).blur();
    paintLocations();
    row.replaceChildren(h('div', { class: 'cards-col' }, boatCard(), grillCard()), h('div', { class: 'cards-col' }, rodCard(), juicerCard()));
    fit();
    catCard.refresh();
    pier.refresh();
    customize.refresh();
  };
  const celebrate = () => {
    wallet.classList.remove('is-spent');
    void wallet.offsetWidth; // restart the animation
    wallet.classList.add('is-spent');
  };
  const jump = (by: 1 | -1) => {
    const [left, right] = row.children, parts = [left, cards.querySelector('.cat-card')!, right, places, pierPart, nav] as HTMLElement[], n = parts.length;
    const at = parts.findIndex((p) => p.contains(document.activeElement)), from = at < 0 && by < 0 ? 0 : at;
    for (let i = 1; i <= n; i++) {
      const first = controlsIn(parts[(from + by * i + n * 2) % n])[0];
      if (first) { first.focus({ preventScroll: true }); return; }
    }
  };
  refresh();

  return { refresh, refreshCat: catCard.refresh, nearCat: catCard.near, celebrate, jump, keys: (hints) => padKeys.show(hints), pier, customize, pauseSlot, nav: nav.querySelector<HTMLElement>('.shop-nav__left')! };
}
