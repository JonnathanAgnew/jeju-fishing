// Food Truck HUD in HTML, drawn over the kitchen: steel glass with paper order tickets.
//
// Layout (canvas-anchored, so the window, boards and oven stay clear):
//   top bar        Night X · Food Truck, star rating, $ earned, guests left, smoothie, streak, Close up, Pause
//   ticket rail    one paper ticket over each guest at the window (clicking a ticket = clicking that guest)
//   bake card      over the workbench while tonight's bread is made (ui/truck/bakeCard.ts), then it's gone
//   batch tag      over the cooling rack: tonight's batch and its tip
//   tray           bottom middle: sauces, garnishes, add the filling, serve
//   station label  on the Smoothie Station's cart, while its jug still needs blending
// Everything else lets clicks fall through to the canvas (guests, boards, the filling in the cold rail).
import Phaser from 'phaser';
import { GARNISHES, SAUCES, SMOOTHIE_STATION, type BatchDef, type Garnish, type Sauce } from '../../config/truckData';
import { BakeCard, type BakeCardHandlers } from '../truck/bakeCard';
import { glassButton, h, mountSceneUi } from './UiOverlay';
import { platterChips } from './platterChips';
import type { PlatterChip } from '../festival/festivalNight';
import { prompt, swap } from './prompts';
import { sheetFoot } from './sheetFoot';
import './truckOverlay.css';

export interface TruckHandlers {
  closeUp(): void;
  ticket(seat: number): void;
  dish(seat: number, i: number): void;
  fill(): void;
  sauce(i: number): void;
  garnish(i: number): void;
  serve(): void;
  smoothie(): void;
}

export interface TruckTicketView {
  guest: string;
  /** Short filling name for the ticket: the fish, or Shrimp. */
  filling: string;
  /** The dish's full name, for screen readers. */
  dish: string;
  icon: string;
  craving: boolean;
  sauce: Sauce;
  garnish: Garnish;
  sauceColor: string;
  garnishColor: string;
  /** What is on this guest's board so far. */
  done: { filling: boolean; sauce: Sauce | null; garnish: Garnish | null };
  ready: boolean;
  selected: boolean;
  /** A festival platter's dishes, or null for a single order. */
  platter: PlatterChip[] | null;
}

export interface TruckTopView { night: number; rating: number; earned: string; left: number; streak: number; streakPct: number; }
export interface TrayView { selected: boolean; sauce: number; garnish: number; canDress: boolean; canFill: boolean; ready: boolean; }

export const hexCss = (c: number): string => `#${c.toString(16).padStart(6, '0')}`;

/** Cached setters: only touch the DOM when the value changes. */
function textSlot(el: HTMLElement) {
  let last: string | null = null;
  return (s: string) => { if (s !== last) { last = s; el.textContent = s; } };
}
function keyed() {
  let last = '';
  return (key: string) => { if (key === last) return false; last = key; return true; };
}

export class TruckOverlay {
  readonly layer: HTMLElement;
  /** PauseMenu puts its own button here, in the top bar. */
  readonly pauseHost: HTMLElement;
  private setNight: (s: string) => void;
  private setRating: (s: string) => void;
  private setEarned: (s: string) => void;
  private setLeft: (s: string) => void;
  private setStreak: (s: string) => void;
  private streak: HTMLElement;
  private smoothiePill: HTMLElement;
  private smoothieIcon: HTMLImageElement;
  private smoothieName: HTMLElement;
  private standBtn: HTMLButtonElement | null = null;
  /** The cat's treat and laser buttons go here. */
  readonly catHost = h('div', { class: 'truck-cat' });
  private closeBtn: HTMLButtonElement;
  private setClose: (s: string) => void;
  private tickets: { root: HTMLElement; changed: (k: string) => boolean }[] = [];
  private fillBtn: HTMLButtonElement;
  private serveBtn: HTMLButtonElement;
  private sauceBtns: HTMLButtonElement[] = [];
  private garnishBtns: HTMLButtonElement[] = [];
  private tray: HTMLElement;
  private batchTag: HTMLElement;
  private trayChanged = keyed();
  private toast: HTMLElement;
  private toastTimer = 0;

  constructor(scene: Phaser.Scene, private on: TruckHandlers, colors: { sauce: string[]; garnish: string[] }, station: boolean) {
    this.layer = mountSceneUi(scene, 'ember', 'truck-ui');

    // ---------- top bar ----------
    const night = h('span', { class: 'truck-night__n' });
    const rating = h('span', { class: 'truck-num' });
    const earned = h('span', { class: 'truck-num' });
    const left = h('span', { class: 'truck-num' });
    this.streak = h('span', { class: 'glass glass-pill truck-streak' });
    this.setNight = textSlot(night);
    this.setRating = textSlot(rating);
    this.setEarned = textSlot(earned);
    this.setLeft = textSlot(left);
    this.setStreak = textSlot(this.streak);
    this.smoothieIcon = h('img', { class: 'truck-smoothie__icon', alt: '', draggable: 'false' });
    this.smoothieName = h('span', { class: 'truck-unit' });
    this.smoothiePill = h('div', { class: 'glass glass-pill truck-stat truck-smoothie', title: 'A smoothie goes out with every paid plate', hidden: true },
      this.smoothieIcon, h('span', { class: 'truck-num' }, `+$${SMOOTHIE_STATION.tip.min}-${SMOOTHIE_STATION.tip.max}`), this.smoothieName);
    const words = [h('span'), h('span')], [setKeys, setPad] = words.map(textSlot);
    this.closeBtn = glassButton(swap([words[0]], [words[1], prompt('truck.window/closeUp', { key: '' })]), () => this.on.closeUp(), { class: 'truck-close' });
    this.setClose = (s) => { setKeys(s); setPad(s); };
    this.setClose('Close up');
    this.pauseHost = h('div', { class: 'truck-pause' });
    const top = h('div', { class: 'truck-top' },
      h('div', { class: 'truck-top__group' },
        h('div', { class: 'glass glass-pill truck-night' }, night, h('span', { class: 'truck-night__place' }, 'Food Truck')),
        h('div', { class: 'glass glass-pill truck-stat', title: 'Your star rating' }, h('span', { class: 'truck-star', 'aria-hidden': 'true' }, '★'), rating),
        h('div', { class: 'glass glass-pill truck-stat truck-stat--earned' }, earned, h('span', { class: 'truck-unit' }, 'earned')),
        h('div', { class: 'glass glass-pill truck-stat' }, left, h('span', { class: 'truck-unit' }, 'guests left')),
        this.smoothiePill, this.streak),
      h('div', { class: 'truck-top__group truck-top__group--end' }, this.catHost, this.closeBtn, this.pauseHost));

    // ---------- ticket rail ----------
    const rail = h('div', { class: 'truck-rail' });
    for (let i = 0; i < 3; i++) {
      const root = h('div', { class: `truck-ticket ui-interactive seat-${i}`, role: 'button', tabindex: '-1', hidden: true });
      root.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        this.on.ticket(i);
      });
      rail.append(root);
      this.tickets.push({ root, changed: keyed() });
    }

    // ---------- tray ----------
    const row = (label: string, button: 'sauce' | 'garnish', names: readonly string[], swatches: string[], into: HTMLButtonElement[], fn: (i: number) => void) => {
      const chips = names.map((n, i) => {
        const b = glassButton([h('span', { class: 'truck-swatch', style: `--sw:${swatches[i]}` }), h('span', {}, n)], () => fn(i), { class: 'truck-chip', ariaLabel: n });
        b.setAttribute('aria-pressed', 'false');
        into.push(b);
        return b;
      });
      return h('div', { class: 'truck-tray__row', role: 'group', 'aria-label': label }, h('span', { class: 'truck-tray__label' }, label, prompt(`truck.window/${button}`, { key: '' })), h('div', { class: 'truck-tray__chips' }, ...chips));
    };
    this.fillBtn = glassButton([h('span', {}, 'Add filling'), prompt('truck.window/fill')], () => this.on.fill(), { class: 'truck-fill', ariaLabel: 'Add filling' });
    this.serveBtn = glassButton([h('span', {}, 'Serve'), prompt('truck.window/serve')], () => this.on.serve(), { variant: 'primary', class: 'truck-serve', ariaLabel: 'Serve' });
    this.tray = h('div', { class: 'glass truck-tray' },
      row('Sauce', 'sauce', SAUCES, colors.sauce, this.sauceBtns, (i) => this.on.sauce(i)),
      row('Garnish', 'garnish', GARNISHES, colors.garnish, this.garnishBtns, (i) => this.on.garnish(i)),
      h('div', { class: 'truck-tray__actions' }, this.fillBtn, this.serveBtn));

    this.batchTag = h('div', { class: 'glass glass-pill truck-batch', hidden: true });
    this.toast = h('div', { class: 'glass glass-pill truck-toast', role: 'status', 'aria-live': 'polite' });
    if (station) this.standBtn = glassButton([h('span', {}, 'Smoothie'), prompt('truck.window/smoothies')], () => this.on.smoothie(), { class: 'truck-stand', ariaLabel: 'Smoothie' });

    this.layer.append(h('div', { class: 'truck-head' }, top, rail), this.tray, this.batchTag, ...(this.standBtn ? [this.standBtn] : []), this.toast);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => window.clearTimeout(this.toastTimer));
  }

  setTop(v: TruckTopView): void {
    this.setNight(`Night ${v.night}`);
    this.setRating(v.rating.toFixed(1));
    this.setEarned(v.earned);
    this.setLeft(String(v.left));
    this.streak.classList.toggle('is-on', v.streak >= 1);
    this.setStreak(v.streak >= 2 ? `Streak ×${v.streak} · +${v.streakPct}%` : v.streak === 1 ? 'Streak ×1' : '');
  }

  setCloseLabel(s: string): void { this.setClose(s); }
  setCloseEnabled(on: boolean): void { this.closeBtn.disabled = !on; }
  /** While the Smoothie Station is open, the HUD steps back and stops taking clicks. */
  setBusy(on: boolean): void { this.layer.classList.toggle('is-busy', on); }

  /** Bake first: the service controls stay away until the card closes. */
  openBake(on: BakeCardHandlers): BakeCard {
    const card = new BakeCard(on);
    this.layer.classList.add('is-baking');
    this.layer.append(card.root);
    return card;
  }

  /** Service opens with tonight's batch on the rack. */
  startService(batch: BatchDef): void {
    this.layer.classList.remove('is-baking');
    this.batchTag.dataset.batch = batch.id;
    this.batchTag.title = 'Fresh-bread tip on every paid Po\'Boy';
    this.batchTag.replaceChildren(batch.name, h('span', { class: 'truck-num' }, `+$${batch.tip}`));
    this.batchTag.hidden = false;
  }

  setTicket(i: number, t: TruckTicketView | null): void {
    const el = this.tickets[i];
    if (!el.changed(t ? JSON.stringify(t) : '')) return;
    const root = el.root;
    if (!t) { root.hidden = true; root.replaceChildren(); return; }
    root.hidden = false;
    root.classList.toggle('is-selected', t.selected);
    root.classList.toggle('is-ready', t.ready);
    root.setAttribute('aria-label', `${t.guest} wants a ${t.dish}: ${t.sauce}, ${t.garnish === 'None' ? 'no garnish' : t.garnish}`);
    const tick = (label: string, state: 'todo' | 'done' | 'off') =>
      h('span', { class: `truck-tick is-${state}` }, h('span', { class: 'truck-tick__mark', 'aria-hidden': 'true' }, state === 'done' ? '✓' : state === 'off' ? '✕' : '○'), label);
    const d = t.done;
    const mark = (got: string | null, want: string) => (got === null ? 'todo' : got === want ? 'done' : 'off');
    const parts: Node[] = [
      h('div', { class: 'truck-ticket__head' },
        h('span', { class: 'truck-ticket__guest' }, t.guest),
        t.platter && platterChips(t.platter, (d) => this.on.dish(i, d)),
        t.craving ? h('span', { class: 'truck-ticket__crave', title: 'Taste of the Day pays double' }, '×2') : null),
      h('div', { class: 'truck-ticket__line' },
        h('img', { class: 'truck-ticket__icon', src: t.icon, alt: '', draggable: 'false' }),
        h('span', { class: 'truck-ticket__fill' }, t.filling)),
      h('div', { class: 'truck-ticket__chips' },
        h('span', { class: 'truck-ticket__add' }, h('span', { class: 'truck-swatch', style: `--sw:${t.sauceColor}` }), t.sauce),
        h('span', { class: 'truck-ticket__add' }, h('span', { class: 'truck-swatch', style: `--sw:${t.garnishColor}` }), t.garnish === 'None' ? 'No garnish' : t.garnish)),
      h('div', { class: 'truck-ticket__ticks' },
        tick('Filling', d.filling ? 'done' : 'todo'),
        tick('Sauce', mark(d.sauce, t.sauce)),
        tick('Garnish', mark(d.garnish, t.garnish)))];
    if (t.ready) parts.push(h('div', { class: 'truck-ticket__ready' }, 'Ready to serve'));
    root.replaceChildren(...parts);
  }

  setTray(v: TrayView): void {
    if (!this.trayChanged(JSON.stringify(v))) return;
    this.tray.classList.toggle('is-idle', !v.canDress);
    this.sauceBtns.forEach((b, i) => b.setAttribute('aria-pressed', String(v.selected && i === v.sauce)));
    this.garnishBtns.forEach((b, i) => b.setAttribute('aria-pressed', String(v.selected && i === v.garnish)));
    this.fillBtn.disabled = !v.canFill;
    this.serveBtn.disabled = !v.selected;
    this.serveBtn.classList.toggle('is-ready', v.ready);
  }

  /** The smoothie jug: null while it still needs blending, or what goes out with every plate. */
  setSmoothie(flowing: { icon: string; name: string } | null): void {
    this.smoothiePill.hidden = !flowing;
    if (flowing) { this.smoothieIcon.src = flowing.icon; this.smoothieName.textContent = flowing.name; }
    if (this.standBtn) this.standBtn.hidden = !!flowing;
  }

  /** Short message over the counter; 'warn' for mistakes, 'info' for guidance. */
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

/** Empty-cooler night at the truck: one card that closes up and goes to the reviews. */
export function mountTruckEmptyNight(scene: Phaser.Scene, onClose: () => void): HTMLElement {
  const layer = mountSceneUi(scene, 'ember', 'truck-ui truck-ui--empty');
  const btn = glassButton('Close up', onClose, { variant: 'primary' });
  layer.append(h('div', { class: 'glass truck-empty', role: 'dialog', 'aria-label': 'The cooler is empty' },
    h('h2', {}, 'The cooler is empty'),
    h('p', {}, 'No fish, no Po\'Boys tonight. The oven stays cold. Catch more tomorrow and the line will be back.'),
    sheetFoot(null, btn)));
  requestAnimationFrame(() => btn.focus({ preventScroll: true }));
  return layer;
}
