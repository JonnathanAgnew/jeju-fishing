// Beach Grill HUD in HTML "Moonlit Ember Glass" (theme-ember), drawn over the moonlit shack.
//
// Layout (canvas-anchored, so the grill grates and guests stay clear at every UI Scale):
//   top bar        Night X · Beach Grill, star rating, $ earned, fish left, streak, Close up, Pause
//   ticket rail    three diner tickets, one over each guest (clicking a ticket = clicking that guest)
//   bottom-left    ember-to-charcoal grill temperature gauge, lid toggle, Serve
//   right          label on the fruit squeezing stand, once you own it
//   bottom-right   seasoning and topping trays + the instant-serve hint (sits below the grill legs)
// Everything else lets clicks fall through to the canvas (grates, guests). No patience timers anywhere.
import Phaser from 'phaser';
import { glassButton, h, mountSceneUi } from './UiOverlay';
import { JUICE_TIP, REEF_GARNISH_TIP } from '../../config/cookingData';
import { SQUEEZE } from '../../config/fruitStandData';
import { onUiScale } from '../uiScale';
import type { TicketLight } from '../../systems/TicketLink';
import { platterChips } from './platterChips';
import type { PlatterChip } from '../festival/festivalNight';
import { prompt, swap } from './prompts';
import { sheetFoot } from './sheetFoot';
import './cookingOverlay.css';

/** Short labels for the trays and tickets; logic keeps the config names (index-aligned). */
export const SEASON_LABELS = ['Plain', 'Salt & Pepper', 'Old Bay', 'Garlic & Herb', 'Jeju Chili'] as const;
export const TOPPING_LABELS = ['None', 'Soy', 'Mayo', 'Tartar', 'Ponzu'] as const;

export interface CookingHandlers {
  pause(): void;
  closeUp(): void;
  toggleLid(): void;
  serve(): void;
  season(i: number): void;
  topping(i: number): void;
  ticket(i: number): void;
  dish(seat: number, i: number): void;
  garnish(): void;
  juicer(): void;
}

export interface TicketView {
  guest: string;
  fish: string;
  tier: number;
  craving: boolean;
  doneness: string;
  seasonIdx: number;
  toppingIdx: number;
  seasonColor: string;
  toppingColor: string;
  /** The footer while the fish cooks. It never shows exact progress under a closed lid. The other states write their own. */
  status: string;
  /** The ticket the gamepad's buttons act on. */
  picked: boolean;
  state: 'waiting' | 'cooking' | 'ready';
  light: TicketLight;
  /** A festival platter's dishes, or null for a single order. */
  platter: PlatterChip[] | null;
}

export interface TopView { night: number; rating: number; earned: string; fishLeft: number; streak: number; streakPct: number; }

const hexCss = (c: number) => `#${c.toString(16).padStart(6, '0')}`;
export { hexCss };

/** What to do next, for the hands the player is using. On a pad only the picked ticket names a button. */
function footer(t: TicketView): Node | string {
  if (t.state === 'cooking') return t.status;
  if (t.state === 'ready') return swap(['Ready · double-click to serve'], t.picked ? ['Ready · ', prompt('grill.cook/serve', { key: '', read: true }), ' to serve'] : ['Ready to serve']);
  return swap(['Click to start grilling'], t.picked ? [prompt('grill.cook/start', { key: '', read: true }), ' to start grilling'] : ['Waiting for their fish']);
}

function svgIcon(paths: string[], fill = false): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  if (fill) svg.setAttribute('fill', 'currentColor');
  else {
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '2');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
  }
  for (const d of paths) {
    const p = document.createElementNS(ns, 'path');
    p.setAttribute('d', d);
    svg.append(p);
  }
  return svg;
}
const pauseIcon = () => svgIcon(['M7 5h3.6v14H7z', 'M13.4 5H17v14h-3.6z'], true);
// Grill lid: a dome with a handle, raised a little when open.
const lidClosedIcon = () => svgIcon(['M4 16h16', 'M5.5 16a6.5 6.5 0 0 1 13 0', 'M10.5 8.6h3', 'M12 8.6V7']);
const lidOpenIcon = () => svgIcon(['M4 19h16', 'M5.5 12.5a6.5 6.5 0 0 1 13 0Z', 'M12 6V4.5', 'M8 16.5v-1M12 16.5v-1M16 16.5v-1']);

/** Cached text setter: only touches the DOM when the string changes. */
function textSlot(el: HTMLElement) {
  let last: string | null = null;
  return (s: string) => { if (s !== last) { last = s; el.textContent = s; } };
}
function classSlot(el: HTMLElement, cls: string) {
  let last: boolean | null = null;
  return (on: boolean) => { if (on !== last) { last = on; el.classList.toggle(cls, on); } };
}

interface TicketEls {
  root: HTMLElement;
  paper: HTMLElement;
  key: string;
}

/** Shrink a ticket's row of requests until every pill holds its text. How wide the text runs depends on the player's fonts. */
function fitPills(row: HTMLElement): void {
  row.style.fontSize = '';
  const pills = [...row.children], size = parseFloat(getComputedStyle(row).fontSize);
  for (let k = 0.96; k > 0.5 && pills.some((p) => p.scrollWidth > p.clientWidth); k -= 0.04) row.style.fontSize = `${size * k}px`;
}

export class CookingOverlay {
  readonly layer: HTMLElement;
  private setNight: (s: string) => void;
  private setRating: (s: string) => void;
  private setEarned: (s: string) => void;
  private setLeft: (s: string) => void;
  private setStreak: (s: string) => void;
  private streakOn: (b: boolean) => void;
  private juicePill: HTMLElement;
  private juiceIcon: HTMLImageElement;
  private juiceName: HTMLElement;
  private standBtn: HTMLButtonElement | null = null;
  /** The cat's treat and laser buttons go here. */
  readonly catHost = h('div', { class: 'cook-cat' });
  private closeBtn: HTMLButtonElement;
  private setClose: (s: string) => void;
  private tickets: TicketEls[] = [];
  private setTemp: (s: string) => void;
  private gaugeFill: HTMLElement;
  private gauge: HTMLElement;
  private lastGauge = -1;
  private lidBtn: HTMLButtonElement;
  private lastLid: boolean | null = null;
  private serveBtn: HTMLButtonElement;
  private lastServe: boolean | null = null;
  private seasonBtns: HTMLButtonElement[] = [];
  private toppingBtns: HTMLButtonElement[] = [];
  private trayKey = '';
  private garnishBtn: HTMLButtonElement | null = null;
  private garnishKey = '';
  private toast: HTMLElement;
  private toastTimer = 0;

  constructor(scene: Phaser.Scene, private on: CookingHandlers, seasonColors: string[], toppingColors: string[], reefIcons: { abalone: string; uni: string } | null, juicer: boolean) {
    this.layer = mountSceneUi(scene, 'ember', 'cook-ui');

    // ---------- top bar ----------
    const night = h('span', { class: 'cook-night__n' });
    const rating = h('span', { class: 'cook-num' });
    const earned = h('span', { class: 'cook-num' });
    const left = h('span', { class: 'cook-num' });
    const streak = h('span', { class: 'glass glass-pill cook-streak' });
    this.setNight = textSlot(night);
    this.setRating = textSlot(rating);
    this.setEarned = textSlot(earned);
    this.setLeft = textSlot(left);
    this.setStreak = textSlot(streak);
    this.streakOn = classSlot(streak, 'is-on');
    // v0.8: the jug at the squeezing stand is full, so juice goes out with every plate.
    this.juiceIcon = h('img', { class: 'cook-juice__icon', alt: '', draggable: 'false' });
    this.juiceName = h('span', { class: 'cook-unit' });
    this.juicePill = h('div', { class: 'glass glass-pill cook-stat cook-juice', title: 'Fresh juice goes out with every plate you serve', hidden: true },
      this.juiceIcon, h('span', { class: 'cook-num' }, `+$${JUICE_TIP.min}-${JUICE_TIP.max}`), this.juiceName);
    const words = [h('span'), h('span')], [setKeys, setPad] = words.map(textSlot);
    this.closeBtn = glassButton(swap([words[0]], [words[1], prompt('grill.cook/closeUp', { key: '' })]), () => this.on.closeUp(), { class: 'cook-close' });
    this.setClose = (s) => { setKeys(s); setPad(s); };
    this.setClose('Close up');
    const pauseBtn = glassButton(pauseIcon(), () => this.on.pause(), { variant: 'icon', class: 'cook-pause', ariaLabel: 'Pause (Esc or P)' });
    const top = h('div', { class: 'cook-top' },
      h('div', { class: 'cook-top__group' },
        h('div', { class: 'glass glass-pill cook-night' }, night, h('span', { class: 'cook-night__place' }, 'Beach Grill')),
        h('div', { class: 'glass glass-pill cook-stat cook-stat--rating', title: 'Your star rating' }, h('span', { class: 'cook-star', 'aria-hidden': 'true' }, '★'), rating),
        h('div', { class: 'glass glass-pill cook-stat cook-stat--earned' }, earned, h('span', { class: 'cook-unit' }, 'earned')),
        h('div', { class: 'glass glass-pill cook-stat' }, left, h('span', { class: 'cook-unit cook-unit--left' }, 'fish left')),
        this.juicePill, streak),
      h('div', { class: 'cook-top__group cook-top__group--end' }, this.catHost, this.closeBtn, pauseBtn));

    // ---------- ticket rail ----------
    const rail = h('div', { class: 'cook-rail' });
    for (let i = 0; i < 3; i++) {
      const root = h('div', { class: `cook-ticket ui-interactive seat-${i}`, role: 'button', tabindex: '-1', hidden: true });
      const paper = h('div', { class: 'cook-ticket__paper' });
      root.append(paper);
      root.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        this.on.ticket(i);
      });
      rail.append(root);
      this.tickets.push({ root, paper, key: '' });
    }
    // Fit the requests again when the window, UI Scale or the loaded fonts change how wide their text runs.
    const refit = () => { for (const row of rail.querySelectorAll<HTMLElement>('.cook-ticket__wants')) fitPills(row); };
    const resized = new ResizeObserver(refit);
    resized.observe(this.layer);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => resized.disconnect());
    onUiScale(scene, refit);
    void document.fonts.ready.then(refit);

    // ---------- bottom-left: temperature gauge + lid ----------
    this.gaugeFill = h('div', { class: 'cook-gauge__cover' });
    this.gauge = h('div', { class: 'cook-gauge', role: 'meter', 'aria-label': 'Grill temperature', 'aria-valuemin': '0', 'aria-valuemax': '100' },
      h('div', { class: 'cook-gauge__track' }), this.gaugeFill,
      h('div', { class: 'cook-gauge__ticks' }, h('i'), h('i'), h('i'), h('i')));
    const temp = h('span', { class: 'cook-temp__v' });
    this.setTemp = textSlot(temp);
    this.lidBtn = glassButton('', () => this.on.toggleLid(), { class: 'cook-lid' });
    this.serveBtn = glassButton([h('span', {}, 'Serve'), prompt('grill.cook/serve')], () => this.on.serve(), { variant: 'primary', class: 'cook-serve' });
    this.toast = h('div', { class: 'glass glass-pill cook-toast', role: 'status', 'aria-live': 'polite' });
    const panel = h('div', { class: 'glass cook-heat' },
      this.gauge,
      h('div', { class: 'cook-heat__body' },
        h('div', { class: 'cook-temp' }, h('span', { class: 'cook-temp__label' }, 'Grill temp'), temp),
        this.lidBtn, this.serveBtn),
      this.toast);

    // ---------- bottom-right: seasoning + topping trays ----------
    const row = (label: string, button: 'season' | 'topping', labels: readonly string[], colors: string[], into: HTMLButtonElement[], fn: (i: number) => void) => {
      const pills = labels.map((l, i) => {
        const b = glassButton([h('span', { class: 'cook-swatch', style: `--sw:${colors[i]}` }), h('span', {}, l)], () => fn(i), { class: 'cook-chip' });
        b.setAttribute('aria-pressed', 'false');
        into.push(b);
        return b;
      });
      return h('div', { class: 'cook-tray__row', role: 'group', 'aria-label': label }, h('span', { class: 'cook-tray__label' }, label, prompt(`grill.cook/${button}`, { key: '' })), ...pills);
    };
    // v0.6: only on nights that start with abalone or uni in the pantry.
    let reefRow: HTMLElement | null = null;
    if (reefIcons) {
      const count = (kind: 'abalone' | 'uni') => h('span', { class: 'cook-reef__n', 'data-kind': kind },
        h('img', { src: reefIcons[kind], alt: '', draggable: 'false' }), h('b', {}, '0'), ` ${kind}`);
      this.garnishBtn = glassButton([h('span', { class: 'cook-reef__switch', 'aria-hidden': 'true' }), h('span', {}, `Luxury Reef Garnish (+${Math.round(REEF_GARNISH_TIP * 100)}%)`), prompt('grill.cook/garnish')],
        () => this.on.garnish(), { class: 'cook-chip cook-reef__toggle' });
      this.garnishBtn.setAttribute('aria-pressed', 'false');
      reefRow = h('div', { class: 'cook-tray__row cook-reef' }, h('span', { class: 'cook-tray__label' }, 'Extra'), this.garnishBtn, count('abalone'), count('uni'));
    }
    const tray = h('div', { class: 'glass cook-tray' },
      row('Seasoning', 'season', SEASON_LABELS, seasonColors, this.seasonBtns, (i) => this.on.season(i)),
      row('Topping', 'topping', TOPPING_LABELS, toppingColors, this.toppingBtns, (i) => this.on.topping(i)),
      reefRow,
      h('div', { class: 'cook-tray__hint' }, swap(
        ['Double-click a fish to serve · ', prompt('grill.cook/flip', { class: 'cook-key', read: true }), ' or click flips at the gold ring · fan the coals for +25°C'],
        [prompt('grill.cook/flip', { key: '', read: true }), ' flips at the gold ring · ', prompt('grill.cook/fan', { key: '', read: true }), ' fans the coals for +25°C'])));

    // v0.8: label on the squeezing stand's front. The stand itself is a Phaser zone.
    if (juicer) this.standBtn = glassButton('', () => this.on.juicer(), { class: 'cook-stand' });

    this.layer.append(h('div', { class: 'cook-head' }, top, rail), panel, tray, ...(this.standBtn ? [this.standBtn] : []));
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => window.clearTimeout(this.toastTimer));
  }

  setTop(v: TopView): void {
    this.setNight(`Night ${v.night}`);
    this.setRating(v.rating.toFixed(1));
    this.setEarned(v.earned);
    this.setLeft(String(v.fishLeft));
    this.streakOn(v.streak >= 1);
    this.setStreak(v.streak >= 2 ? `Streak ×${v.streak} · +${v.streakPct}%` : v.streak === 1 ? 'Streak ×1' : '');
  }

  setCloseLabel(s: string): void { this.setClose(s); }

  /** While the cutting board or the juicer is up, the HUD dims, takes no clicks and keeps Tab and Enter off its buttons. */
  setPrepping(on: boolean): void {
    this.layer.classList.toggle('is-prepping', on);
    for (const el of this.layer.children) el.toggleAttribute('inert', on);
  }
  setCloseEnabled(on: boolean): void { this.closeBtn.disabled = !on; }

  setTicket(i: number, t: TicketView | null): void {
    const el = this.tickets[i];
    const key = t ? JSON.stringify(t) : '';
    if (key === el.key) return;
    el.key = key;
    if (!t) { el.root.hidden = true; el.paper.replaceChildren(); return; }
    el.root.hidden = false;
    el.root.classList.toggle('is-lit', t.light === 'lit');
    el.root.classList.toggle('is-up', t.light === 'lit' && t.state !== 'waiting');
    el.root.classList.toggle('is-dim', t.light === 'dim');
    el.root.setAttribute('aria-label', `${t.guest} wants ${t.fish}, ${t.doneness}, ${SEASON_LABELS[t.seasonIdx]}, ${TOPPING_LABELS[t.toppingIdx]}`);
    const extra = (color: string, label: string) => h('span', { class: 'cook-ticket__pill' }, h('span', { class: 'cook-swatch', style: `--sw:${color}` }), label);
    const wants = h('div', { class: 'cook-ticket__wants' },
      h('span', { class: `cook-ticket__pill cook-ticket__done done-${t.doneness.replace(/\W+/g, '').toLowerCase()}` }, t.doneness),
      extra(t.seasonColor, SEASON_LABELS[t.seasonIdx]),
      extra(t.toppingColor, TOPPING_LABELS[t.toppingIdx]));
    el.paper.replaceChildren(
      h('div', { class: 'cook-ticket__head' },
        h('span', { class: 'cook-ticket__guest' }, t.guest),
        t.platter && platterChips(t.platter, (d) => this.on.dish(i, d)),
        t.craving ? h('span', { class: 'cook-ticket__crave', title: 'Taste of the Day pays double' }, `T${t.tier} ×2`) : h('span', { class: 'cook-ticket__tier' }, `T${t.tier}`)),
      h('div', { class: 'cook-ticket__fish' }, t.fish),
      wants,
      h('div', { class: `cook-ticket__status is-${t.state}` }, footer(t)));
    fitPills(wants);
  }

  /** frac 0..1 of the grill's range; the gauge glows hotter as it fills. */
  setGauge(tempC: number, frac: number, lidClosed: boolean): void {
    this.setTemp(`${tempC}°C`);
    const q = Math.round(Phaser.Math.Clamp(frac, 0, 1) * 200) / 200;
    if (q !== this.lastGauge) {
      this.lastGauge = q;
      this.gaugeFill.style.height = `${(1 - q) * 100}%`;
      this.gauge.style.setProperty('--heat', String(q));
      this.gauge.setAttribute('aria-valuenow', String(Math.round(q * 100)));
    }
    if (lidClosed !== this.lastLid) {
      this.lastLid = lidClosed;
      this.lidBtn.replaceChildren(lidClosed ? lidOpenIcon() : lidClosedIcon(), h('span', {}, lidClosed ? 'Open Lid' : 'Close Lid'), prompt('grill.cook/lid'));
      this.lidBtn.setAttribute('aria-pressed', String(lidClosed));
      this.lidBtn.classList.toggle('is-closed', lidClosed);
    }
  }

  /** Tray state: which chips match the selected fish (-1 = no fish selected, chips dim). */
  setTray(seasonIdx: number, toppingIdx: number, hasSelection: boolean): void {
    const key = `${seasonIdx}|${toppingIdx}|${hasSelection}`;
    if (key === this.trayKey) return;
    this.trayKey = key;
    this.layer.querySelector('.cook-tray')?.classList.toggle('is-idle', !hasSelection);
    this.seasonBtns.forEach((b, i) => b.setAttribute('aria-pressed', String(hasSelection && i === seasonIdx)));
    this.toppingBtns.forEach((b, i) => b.setAttribute('aria-pressed', String(hasSelection && i === toppingIdx)));
    if (hasSelection !== this.lastServe) {
      this.lastServe = hasSelection;
      this.serveBtn.disabled = !hasSelection;
    }
  }

  /** The jug: null while it still needs squeezing (`done` fruits are in), or what flows from it. */
  setJuice(flowing: { icon: string; name: string } | null, done: number): void {
    this.juicePill.hidden = !flowing;
    if (flowing) { this.juiceIcon.src = flowing.icon; this.juiceName.textContent = flowing.name.toLowerCase(); }
    this.standBtn!.hidden = !!flowing;
    this.standBtn!.replaceChildren(h('span', {}, done ? `Squeeze juice ${done}/${SQUEEZE.fruits}` : 'Squeeze juice'), prompt('grill.cook/juicer'));
  }

  /** Luxury Reef Garnish switch and what is left in the pantry. */
  setGarnish(on: boolean, abalone: number, uni: number): void {
    const key = `${on}|${abalone}|${uni}`;
    if (!this.garnishBtn || key === this.garnishKey) return;
    this.garnishKey = key;
    this.garnishBtn.setAttribute('aria-pressed', String(on));
    this.garnishBtn.disabled = abalone + uni < 1;
    for (const [kind, n] of [['abalone', abalone], ['uni', uni]] as const) {
      const el = this.garnishBtn.parentElement!.querySelector<HTMLElement>(`[data-kind=${kind}]`)!;
      el.querySelector('b')!.textContent = String(n);
      el.classList.toggle('is-out', n < 1);
    }
  }

  /** Short message in the middle of the counter; tone 'warn' for mistakes, 'info' for guidance. */
  flash(msg: string, tone: 'warn' | 'info' | 'good' = 'info', ms = 1600): void {
    this.toast.textContent = msg;
    this.toast.dataset.tone = tone;
    this.toast.classList.remove('is-on');
    void this.toast.offsetWidth; // restart the pop animation
    this.toast.classList.add('is-on');
    window.clearTimeout(this.toastTimer);
    if (ms > 0) this.toastTimer = window.setTimeout(() => this.toast.classList.remove('is-on'), ms);
  }
}

/** Empty-cooler night: a single ember-glass card that leads to the reviews. */
export function mountEmptyNight(scene: Phaser.Scene, onContinue: () => void): HTMLElement {
  const layer = mountSceneUi(scene, 'ember', 'cook-ui cook-ui--empty');
  const btn = glassButton('See the reviews', onContinue, { variant: 'primary' });
  layer.append(h('div', { class: 'glass cook-empty', role: 'dialog', 'aria-label': 'The cooler is empty' },
    h('h2', {}, 'The cooler is empty'),
    h('p', {}, 'No fish, no grill tonight. Catch more tomorrow and the regulars will be back.'),
    sheetFoot(null, btn)));
  requestAnimationFrame(() => btn.focus({ preventScroll: true }));
  return layer;
}
