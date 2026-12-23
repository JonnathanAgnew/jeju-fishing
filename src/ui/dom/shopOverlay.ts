// Harbor Shop DOM overlay (v0.3 Pass 4): "Boathouse Lantern Glass" (.theme-boathouse).
//
// Layout (flex column, always inside the viewport from Compact 85% to Extra Large 130%):
//   header bar (Harbor Shop + brass wallet) / glass gear cards (Boat over Beach Grill on the left, Rod
//   on the right) with a canvas-anchored clear column between them for the dock art / Locations
//   boardwalk strip / bottom nav row.
// The Rod card shrinks its own font-size with container units when the frame is short; the stacked left
// column is measured and fitted by fitColumn(), so nothing clips.
// Gear previews are pixel-art snapshots shown at an integer multiple of their pixel size.
import Phaser from 'phaser';
import { BOATS, GRILL_UPGRADES, LOCKED_LOCATIONS, RODS } from '../../config/upgradeData';
import { state } from '../../state/GameState';
import { currentBoatLook } from '../boatArt';
import { PREVIEW_H, PREVIEW_W, snapshotBoat, snapshotRod } from '../shop/harborArt';
import { snapshotGrill } from '../shop/grillPreview';
import { money } from '../widgets';
import { glassButton, h, mountSceneUi } from './UiOverlay';
import { createPierHub, type PierHub } from './pierHub';
import './shopOverlay.css';

export interface ShopActions {
  buyBoat(): void;
  buyRod(): void;
  buyGrill(): void;
  title(): void;
  fisher(): void;
  boatLook(): void;
  cat(): void;
  surfboards(): void;
  journal(): void;
  headOut(): void;
  /** Open a Pier Activities scene. */
  play(scene: string): void;
}

export interface ShopOverlay {
  /** Re-read state (wallet, cards, day) after a purchase. */
  refresh(): void;
  /** Wallet shimmer after a purchase. */
  celebrate(): void;
  /** Pier Activities sheet (v0.6). close() returns true if it was open. */
  pier: Pick<PierHub, 'open' | 'close'>;
}

/** Smallest text size the left column may use for bigger previews, as a share of the canvas width. */
const MIN_COL_TEXT = 0.0106;

interface StatRow { label: string; cur: number; next: number | null; max: number; fmt: (v: number) => string; }

const NS = 'http://www.w3.org/2000/svg';
function svg(viewBox: string, paths: string[], fill = 'currentColor'): SVGSVGElement {
  const s = document.createElementNS(NS, 'svg');
  s.setAttribute('viewBox', viewBox);
  s.setAttribute('aria-hidden', 'true');
  for (const d of paths) {
    const p = document.createElementNS(NS, 'path');
    p.setAttribute('d', d);
    p.setAttribute('fill', fill);
    s.append(p);
  }
  return s;
}
const lockIcon = () => svg('0 0 16 16', ['M4.5 7V5.2a3.5 3.5 0 0 1 7 0V7h.6c.6 0 1 .4 1 1v5.5c0 .6-.4 1-1 1H3.9c-.6 0-1-.4-1-1V8c0-.6.4-1 1-1h.6Zm1.6 0h3.8V5.2a1.9 1.9 0 0 0-3.8 0V7Z']);
const coinIcon = () => svg('0 0 16 16', ['M8 1.5a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13Zm0 2a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9Zm.7 1.6v.8c.8.1 1.4.6 1.6 1.3l-1.2.4c-.1-.4-.5-.6-1-.6-.6 0-.9.3-.9.6 0 .4.4.5 1.2.7 1.1.3 2 .7 2 1.8 0 .9-.6 1.5-1.7 1.7v.8H7.4v-.8c-.9-.2-1.6-.7-1.8-1.6l1.3-.4c.1.5.6.9 1.2.9.6 0 1-.3 1-.7 0-.4-.4-.5-1.2-.7-1-.3-1.9-.6-1.9-1.8 0-.8.6-1.4 1.5-1.6v-.8h1.2Z']);
const checkIcon = () => svg('0 0 16 16', ['M6.4 11.6 2.8 8l1.1-1.1 2.5 2.5 5.7-5.7 1.1 1.1-6.8 6.8Z']);

/**
 * A crisp pixel-art preview: the image is sized to the largest integer multiple of its pixels that fits.
 * Without `observers` the size comes from the column's --pv-w / --pv-h instead (see fitColumn).
 */
function pixelPreview(observers: ResizeObserver[] | null, render: (cb: (img: HTMLImageElement) => void) => void, tone: 'now' | 'next' | 'yours', caption: string): HTMLElement {
  const img = h('img', { class: 'pv-img', alt: caption, draggable: 'false' });
  const frame = h('div', { class: 'pv-frame' }, img, h('span', { class: `pv-chip pv-chip--${tone}` }, tone === 'now' ? 'Now' : tone === 'next' ? 'Next' : 'Yours'));
  const slot = h('figure', { class: 'pv-slot' }, frame, h('figcaption', { class: 'pv-cap' }, caption));
  render((src) => { img.src = src.src; });
  if (!observers) return slot;
  const fit = () => {
    const w = slot.clientWidth;
    if (!w) return;
    const em = parseFloat(getComputedStyle(slot).fontSize) || 16;
    const dpr = window.devicePixelRatio || 1;
    const maxH = em * 4.9;
    const n = Math.max(1, Math.floor(Math.min((w * dpr) / PREVIEW_W, (maxH * dpr) / PREVIEW_H)));
    img.style.width = `${(n * PREVIEW_W) / dpr}px`;
    img.style.height = `${(n * PREVIEW_H) / dpr}px`;
  };
  const ro = new ResizeObserver(fit);
  ro.observe(slot);
  observers.push(ro);
  return slot;
}

/**
 * Fit the stacked Boat + Beach Grill cards into the space between the header and the boardwalk: the
 * largest pixel multiple for the previews that still leaves readable text, then the largest text size.
 */
function fitColumn(area: HTMLElement, col: HTMLElement): void {
  const H = area.clientHeight, W = col.clientWidth;
  if (!H || !W) return;
  const dpr = window.devicePixelRatio || 1;
  const base = parseFloat(getComputedStyle(area).fontSize) || 16; // 1em at the chosen UI Scale
  const readable = Math.min(base, area.clientWidth * MIN_COL_TEXT);
  const previews = col.children.length;
  const set = (n: number, em: number) => {
    col.style.setProperty('--pv-w', `${(n * PREVIEW_W) / dpr}px`);
    col.style.setProperty('--pv-h', `${(n * PREVIEW_H) / dpr}px`);
    col.style.fontSize = `${em}px`;
  };
  for (let n = Math.max(1, Math.floor((W * 0.44 * dpr) / PREVIEW_W)); n >= 1; n--) {
    let em = base;
    for (let i = 0; i < 6; i++) {
      set(n, em);
      const over = col.offsetHeight - H;
      if (over <= 0) break;
      const art = (previews * n * PREVIEW_H) / dpr;
      em = Math.max(4, Math.floor(Math.min(em - 0.1, (em * (H - art)) / (H + over - art)) * 10) / 10);
    }
    if (n === 1 || (em >= readable && col.offsetHeight <= H)) return;
  }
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

export function mountShopOverlay(scene: Phaser.Scene, act: ShopActions): ShopOverlay {
  const layer = mountSceneUi(scene, 'boathouse', 'shop-ui');
  const observers: ResizeObserver[] = [];
  const dropObservers = () => { observers.forEach((o) => o.disconnect()); observers.length = 0; };
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, dropObservers);

  // ---- Header ----
  const walletText = h('span', { class: 'wallet__amt' });
  const wallet = h('div', { class: 'wallet', role: 'status', 'aria-live': 'polite' }, h('span', { class: 'wallet__coin' }, coinIcon()), walletText);
  const head = h('header', { class: 'glass shop-head' }, h('h1', { class: 'shop-title' }, 'Harbor Shop'), wallet);

  // ---- Cards ----
  const row = h('div', { class: 'cards-row' });
  const cards = h('main', { class: 'shop-cards' }, row);
  let column: HTMLElement | null = null;
  const fit = () => { if (column?.isConnected) fitColumn(cards, column); };
  const cardsRo = new ResizeObserver(fit);
  cardsRo.observe(cards);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => cardsRo.disconnect());
  void document.fonts.ready.then(fit);

  // ---- Pier Activities (v0.6): button on the boardwalk, sheet over the whole screen ----
  const pier = createPierHub(layer, { play: act.play, bought: () => { refresh(); celebrate(); } });

  // ---- Locations boardwalk ----
  const locs = [
    { name: 'Beach Grill', dish: 'Grilled catch', open: true },
    ...LOCKED_LOCATIONS.map((l) => ({ name: l.name, dish: l.dish, open: false })),
  ];
  const strip = h('section', { class: 'glass boardwalk', 'aria-label': 'Locations' },
    h('h2', { class: 'boardwalk__title' }, 'Locations'),
    ...locs.map((l) => h('div', { class: `loc ${l.open ? 'loc--open' : 'loc--soon'}` },
      l.open ? h('span', { class: 'loc__dot', 'aria-hidden': 'true' }) : h('span', { class: 'loc__lock' }, lockIcon()),
      h('span', { class: 'loc__text' },
        h('span', { class: 'loc__name' }, l.open ? l.name : `${l.name} · ${l.dish}`),
        h('span', { class: 'loc__status' }, l.open ? 'Open now' : 'Coming soon')))),
    pier.button);

  // ---- Bottom nav ----
  const headOut = glassButton('', act.headOut, { variant: 'primary', class: 'head-out' });
  const nav = h('nav', { class: 'shop-nav', 'aria-label': 'Harbor' },
    h('div', { class: 'shop-nav__left' },
      glassButton('Title', act.title),
      glassButton('Your Fisher', act.fisher),
      glassButton('Boat Look', act.boatLook),
      glassButton('Your Cat', act.cat),
      glassButton('Surfboards', act.surfboards),
      glassButton('Journal', act.journal)),
    headOut);

  layer.append(head, cards, strip, nav);

  const boatCard = (): HTMLElement => {
    const lvl = state.boatLevel;
    const cur = state.boat;
    const next = lvl < BOATS.length ? BOATS[lvl] : null;
    const look = currentBoatLook();
    const max = BOATS[BOATS.length - 1].capacity;
    const previews = next
      ? h('div', { class: 'pv-row' },
        pixelPreview(null, (cb) => snapshotBoat(scene, look, cb), 'now', cur.name),
        h('span', { class: 'pv-arrow', 'aria-hidden': 'true' }, '→'),
        pixelPreview(null, (cb) => snapshotBoat(scene, { ...look, level: lvl + 1 }, cb), 'next', next.name))
      : h('div', { class: 'pv-row pv-row--solo' }, pixelPreview(null, (cb) => snapshotBoat(scene, look, cb), 'yours', cur.name));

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
      h('span', { class: 'slot-info__vals' },
        h('b', { class: 'ink-now' }, `${cur.capacity}`),
        next ? h('span', { class: 'slot-info__to' }, ' → ') : null,
        next ? h('b', { class: 'ink-next' }, `${next.capacity}`) : null,
        h('span', { class: 'slot-info__max' }, ` of ${max} slots`)));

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
        pixelPreview(null, (cb) => snapshotGrill(scene, lvl, cb), 'now', cur.name),
        h('span', { class: 'pv-arrow', 'aria-hidden': 'true' }, '→'),
        pixelPreview(null, (cb) => snapshotGrill(scene, next.level, cb), 'next', next.name))
      : h('div', { class: 'pv-row pv-row--solo' }, pixelPreview(null, (cb) => snapshotGrill(scene, lvl, cb), 'yours', cur.name));

    // 1 slot → 2 slots → 3 slots, today's highlighted.
    const steps = h('div', { class: 'g-steps', role: 'list', 'aria-label': 'Grill slots' });
    GRILL_UPGRADES.forEach((t, i) => {
      if (i) steps.append(h('span', { class: 'slot-info__to', 'aria-hidden': 'true' }, '→'));
      const at = t.level === lvl ? 'now' : t.level === next?.level ? 'next' : 'rest';
      const step = h('span', { class: `g-step g-step--${at}`, role: 'listitem' }, `${t.slots} ${t.slots === 1 ? 'slot' : 'slots'}`);
      if (at === 'now') step.setAttribute('aria-current', 'step');
      steps.append(step);
    });

    return h('article', { class: 'glass card card--grill', 'aria-label': 'Beach Grill' },
      h('div', { class: 'card__head' }, h('h2', { class: 'card__title' }, 'Beach Grill'), steps, pips(lvl, GRILL_UPGRADES.length)),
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
        pixelPreview(observers, (cb) => snapshotRod(scene, lvl, cb), 'now', rod.name),
        h('span', { class: 'pv-arrow', 'aria-hidden': 'true' }, '→'),
        pixelPreview(observers, (cb) => snapshotRod(scene, lvl + 1, cb), 'next', next.name))
      : h('div', { class: 'pv-row pv-row--solo' }, pixelPreview(observers, (cb) => snapshotRod(scene, lvl, cb), 'yours', rod.name));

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
      h('p', { class: 'card__sub' }, `${rod.name} · level ${rod.level}`),
      previews,
      h('div', { class: 'card__body' }, grid),
      cta(next, act.buyRod));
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
    dropObservers();
    column = h('div', { class: 'cards-col' }, boatCard(), grillCard());
    row.replaceChildren(column, rodCard());
    fit();
    pier.refresh();
  };
  const celebrate = () => {
    wallet.classList.remove('is-spent');
    void wallet.offsetWidth; // restart the animation
    wallet.classList.add('is-spent');
  };
  refresh();

  return { refresh, celebrate, pier };
}
