// The Pier Sunset Restaurant's HUD in HTML, drawn over the counter: an indigo rail with cypress order tags.
//
// Layout (canvas-anchored, so the guests' faces, their plates and the fillet stay clear):
//   rail     Night n, Pier Sunset, star rating, $ earned, guests left, streak, Close up, Pause
//   tags     one hanging from the rail over each guest (clicking a tag = clicking that guest)
//   tray     bottom: what the picked plate needs next, then Fresh fillet, Make drink and Serve
// Everything else lets clicks fall through to the canvas, where the knife is.
import Phaser from 'phaser';
import { FINISHES, FINISH_COLORS, PARTS, STYLES, type Finish, type SushiPart, type SushiStyle } from '../../config/sushiData';
import { onUiScale } from '../uiScale';
import { glassButton, h, mountSceneUi } from './UiOverlay';
import { platterChips } from './platterChips';
import { prompt, swap, type Prompt } from './prompts';
import { sheetFoot } from './sheetFoot';
import type { PlatterChip } from '../festival/festivalNight';
import './sushiOverlay.css';

export interface SushiHandlers {
  closeUp(): void;
  ticket(seat: number): void;
  dish(seat: number, i: number): void;
  wipe(): void;
  style(s: SushiStyle): void;
  part(p: SushiPart): void;
  finish(f: Finish): void;
  drink(): void;
  serve(): void;
}

/** One request on a tag and how the plate is doing on it. */
export interface TagFact { text: string; state: 'todo' | 'done' | 'off'; swatch?: string; }

export interface SushiTicketView {
  guest: string;
  /** The whole order in words, for screen readers. */
  order: string;
  /** Short fish name, or the small plate's. */
  dish: string;
  icons: string[];
  craving: boolean;
  /** Style, cut and finish. Empty for a small plate. */
  facts: TagFact[];
  drink: { icon: string; name: string; zeroProof: boolean; done: boolean } | null;
  ready: boolean;
  selected: boolean;
  /** A festival platter's dishes, or null for a single order. */
  platter: PlatterChip[] | null;
}

export interface SushiTopView { night: number; rating: number; earned: string; left: number; streak: number; streakPct: number; }

export interface SushiTrayView {
  mode: 'none' | 'small' | 'slice' | 'build' | 'finish';
  say: string;
  /** The gamepad's words in place of `say`, or null when they are the same. */
  pad: PadSay | null;
  /** With a gamepad guests and dishes are picked first, then their plate. What A does then, or null once at the plate. */
  counter: { start: string | null } | null;
  /** Slices in line order: null until cut, true for a clean one. */
  cuts: (boolean | null)[];
  /** The guide lines' lean, for the slice marks. */
  tilt: number;
  /** Null hides the button. */
  canWipe: boolean | null;
  style: SushiStyle | null;
  /** The parts already on the plate. */
  laid: SushiPart[];
  /** Colours the fish part. */
  species: string;
  finish: Finish | null;
  drink: 'none' | 'todo' | 'done';
  ready: boolean;
}

/** A gamepad button and what it does. Neighbors without words share the next one's. */
type PadHint = readonly [Prompt, string?];
const PAD_SAY = {
  slice: [['sushi.slice/stick', 'Move'], ['sushi.slice/tilt', 'Turn'], ['sushi.slice/cut', 'Cut'], ['sushi.slice/done', 'Done']],
  build: [['sushi.build/partPrev'], ['sushi.build/partNext', 'Pick'], ['sushi.build/part', 'Add'], ['sushi.build/back', 'Back']],
  finish: [['sushi.build/finishPrev'], ['sushi.build/finishNext', 'Finish'], ['sushi.build/back', 'Back']],
} satisfies Record<string, readonly PadHint[]>;
export type PadSay = keyof typeof PAD_SAY;
const padHints = (hints: readonly PadHint[]): Node[] => hints.map(([p, words]) => h('span', { class: `sushi-hint${words ? '' : ' is-paired'}` }, prompt(p, { key: '', read: true }), words ?? null));

const hexCss = (c: number): string => `#${c.toString(16).padStart(6, '0')}`;
const swatch = (color: string) => h('span', { class: 'sushi-swatch', style: `--sw:${color}` });

/** True the first time and whenever the key differs from the last one: only touch the DOM on a change. */
function keyed() {
  let last: string | null = null;
  return (key: string) => { if (key === last) return false; last = key; return true; };
}
function textSlot(el: HTMLElement) {
  const changed = keyed();
  return (s: string) => { if (changed(s)) el.textContent = s; };
}

/** Shrink a one-line row until it holds its text. How wide the text runs depends on the player's fonts. */
function fitRow(row: HTMLElement): void {
  row.style.fontSize = '';
  if (row.scrollWidth <= row.clientWidth) return;
  const size = parseFloat(getComputedStyle(row).fontSize);
  for (let k = 0.97; k > 0.45 && row.scrollWidth > row.clientWidth; k -= 0.03) row.style.fontSize = `${size * k}px`;
}

export class SushiOverlay {
  readonly layer: HTMLElement;
  /** PauseMenu puts its own button here, in the rail. */
  readonly pauseHost: HTMLElement;
  private setNight: (s: string) => void;
  private setRating: (s: string) => void;
  private setEarned: (s: string) => void;
  private setLeft: (s: string) => void;
  private setStreak: (s: string) => void;
  private setClose: (s: string) => void;
  private streak: HTMLElement;
  private rail: HTMLElement;
  /** The cat's treat and laser buttons go here. */
  readonly catHost = h('div', { class: 'sushi-cat' });
  private closeBtn: HTMLButtonElement;
  private tags: { root: HTMLElement; changed: (k: string) => boolean }[] = [];
  private tray: HTMLElement;
  private say = h('div', { class: 'sushi-say' });
  private acts: HTMLElement;
  /** What the gamepad does while picking a guest, over the work it can't reach yet. */
  private counter = h('div', { class: 'sushi-counter' });
  private marks: HTMLElement;
  private groups: Record<'slice' | 'build' | 'finish' | 'parts', HTMLElement>;
  private styleBtns: HTMLButtonElement[];
  private partBtns: HTMLButtonElement[];
  private finishBtns: HTMLButtonElement[];
  private wipeBtn: HTMLButtonElement;
  private drinkBtn: HTMLButtonElement;
  private drinkDone: HTMLElement;
  private serveBtn: HTMLButtonElement;
  private trayChanged = keyed();
  private fishIcon = keyed();
  private toast: HTMLElement;
  private toastTimer = 0;

  constructor(scene: Phaser.Scene, private on: SushiHandlers, private partIcon: (p: SushiPart, species: string) => string) {
    this.layer = mountSceneUi(scene, 'ember', 'sushi-ui');

    // ---------- rail ----------
    const num = () => h('b', { class: 'sushi-num' });
    const night = h('span', { class: 'sushi-night' }), rating = num(), earned = num(), left = num();
    this.streak = h('span', { class: 'sushi-streak' });
    this.setNight = textSlot(night);
    this.setRating = textSlot(rating);
    this.setEarned = textSlot(earned);
    this.setLeft = textSlot(left);
    this.setStreak = textSlot(this.streak);
    this.closeBtn = glassButton('Close up', () => this.on.closeUp(), { class: 'sushi-close' });
    this.setClose = textSlot(this.closeBtn);
    this.pauseHost = h('div', { class: 'sushi-pause' });
    this.rail = h('div', { class: 'sushi-rail' },
      h('div', { class: 'sushi-rail__facts' },
        h('span', { class: 'sushi-stat' }, night, h('span', { class: 'sushi-soft' }, 'Pier Sunset')),
        h('span', { class: 'sushi-stat', title: 'Your star rating' }, h('span', { class: 'sushi-star', 'aria-hidden': 'true' }, '★'), rating),
        h('span', { class: 'sushi-stat' }, earned, h('span', { class: 'sushi-soft' }, 'earned')),
        h('span', { class: 'sushi-stat' }, left, h('span', { class: 'sushi-soft' }, 'guests left')),
        this.streak),
      h('div', { class: 'sushi-rail__end' }, this.catHost, this.closeBtn, this.pauseHost));

    // ---------- order tags ----------
    const line = h('div', { class: 'sushi-line' });
    for (let i = 0; i < 3; i++) {
      const root = h('div', { class: `sushi-tag ui-interactive seat-${i}`, role: 'button', tabindex: '-1', hidden: true });
      root.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        this.on.ticket(i);
      });
      line.append(root);
      this.tags.push({ root, changed: keyed() });
    }

    // ---------- tray ----------
    const chip = (name: string, content: Node[], fn: () => void, cls: string) => {
      const b = glassButton([...content, h('span', {}, name)], fn, { class: cls, ariaLabel: name });
      b.setAttribute('aria-pressed', 'false');
      return b;
    };
    this.marks = h('span', { class: 'sushi-marks' });
    this.styleBtns = STYLES.map((s) => chip(s, [], () => this.on.style(s), 'sushi-chip'));
    this.finishBtns = FINISHES.map((f) => chip(f, [swatch(hexCss(FINISH_COLORS[f]))], () => this.on.finish(f), 'sushi-chip'));
    this.partBtns = PARTS.map((p) => {
      const img = h('img', { src: this.partIcon(p, ''), alt: '', draggable: 'false' });
      const b = glassButton([img, h('span', {}, p)], () => this.on.part(p), { class: 'sushi-part', ariaLabel: p });
      b.addEventListener('animationend', () => b.classList.remove('is-wrong'));
      return b;
    });
    this.groups = {
      slice: h('div', { class: 'sushi-row' }, this.marks),
      build: h('div', { class: 'sushi-row', role: 'group', 'aria-label': 'Style' }, ...this.styleBtns),
      finish: h('div', { class: 'sushi-row', role: 'group', 'aria-label': 'Finish' }, ...this.finishBtns),
      parts: h('div', { class: 'sushi-parts', role: 'group', 'aria-label': 'Parts' }, ...this.partBtns),
    };
    this.wipeBtn = glassButton([h('span', {}, 'Fresh fillet'), prompt('sushi.slice/wipe')], () => this.on.wipe(), { class: 'sushi-act', ariaLabel: 'Fresh fillet' });
    this.drinkBtn = glassButton([h('span', {}, 'Make drink'), prompt('sushi.counter/bar')], () => this.on.drink(), { class: 'sushi-act', ariaLabel: 'Make drink' });
    this.drinkDone = h('span', { class: 'sushi-poured' }, 'Drink ready');
    this.serveBtn = glassButton([h('span', {}, 'Serve'), prompt('sushi.counter/serve')], () => this.on.serve(), { variant: 'primary', class: 'sushi-serve', ariaLabel: 'Serve' });
    this.acts = h('div', { class: 'sushi-acts' }, h('div', { class: 'sushi-acts__side' }, this.wipeBtn, this.drinkBtn, this.drinkDone), this.serveBtn);
    this.tray = h('div', { class: 'sushi-tray' },
      h('div', { class: 'sushi-work' }, this.say, this.groups.slice, this.groups.build, this.groups.finish),
      this.groups.parts, this.acts, this.counter);

    this.toast = h('div', { class: 'sushi-toast', role: 'status', 'aria-live': 'polite' });
    this.layer.append(this.rail, line, this.tray, this.toast);

    // Fit the text again when the window, UI Scale or the loaded fonts change how wide it runs.
    const resized = new ResizeObserver(() => this.refit());
    resized.observe(this.layer);
    onUiScale(scene, () => this.refit());
    void document.fonts.ready.then(() => this.refit());
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => { resized.disconnect(); window.clearTimeout(this.toastTimer); });
  }

  private refit(): void {
    for (const row of this.layer.querySelectorAll<HTMLElement>('.sushi-fit')) fitRow(row);
    fitRow(this.rail);
    this.fitTray();
  }

  private fitTray(): void {
    fitRow(this.tray);
    this.tray.style.setProperty('--acts', `${this.acts.offsetWidth}px`);
    for (const row of this.counter.children) fitRow(row as HTMLElement);
  }

  setTop(v: SushiTopView): void {
    this.setNight(`Night ${v.night}`);
    this.setRating(v.rating.toFixed(1));
    this.setEarned(v.earned);
    this.setLeft(String(v.left));
    this.streak.hidden = v.streak < 1;
    this.setStreak(v.streak >= 2 ? `Streak ×${v.streak}, +${v.streakPct}%` : 'Streak ×1');
  }

  setCloseLabel(s: string): void { this.setClose(s); }
  setCloseEnabled(on: boolean): void { this.closeBtn.disabled = !on; }
  /** While the bar is open, the HUD steps back and stops taking input. */
  setBusy(on: boolean): void {
    this.layer.classList.toggle('is-busy', on);
    this.layer.toggleAttribute('inert', on);
  }

  setTicket(i: number, t: SushiTicketView | null): void {
    const { root, changed } = this.tags[i];
    if (!changed(t ? JSON.stringify(t) : '')) return;
    root.hidden = !t;
    if (!t) { root.replaceChildren(); return; }
    root.classList.toggle('is-selected', t.selected);
    root.classList.toggle('is-ready', t.ready);
    root.setAttribute('aria-label', t.order);
    const mark = (state: TagFact['state']) => h('span', { class: `sushi-mark is-${state}`, 'aria-hidden': 'true' }, state === 'done' ? '✓' : state === 'off' ? '✕' : null);
    const rows = [
      h('div', { class: 'sushi-tag__dish sushi-fit' },
        ...t.icons.map((src) => h('img', { src, alt: '', draggable: 'false' })),
        h('span', {}, t.dish),
        t.craving && h('span', { class: 'sushi-tag__crave', title: 'Taste of the Day pays double' }, '×2')),
      t.facts.length > 0 && h('div', { class: 'sushi-tag__facts sushi-fit' },
        ...t.facts.map((f) => h('span', { class: `sushi-fact is-${f.state}` }, mark(f.state), f.swatch && swatch(f.swatch), f.text))),
      t.drink && h('div', { class: 'sushi-tag__drink sushi-fit' },
        mark(t.drink.done ? 'done' : 'todo'), h('img', { src: t.drink.icon, alt: '', draggable: 'false' }), h('span', {}, t.drink.name),
        t.drink.zeroProof && h('span', { class: 'sushi-tag__zero' }, 'Zero-proof')),
    ].filter((r): r is HTMLDivElement => !!r);
    root.replaceChildren(
      h('div', { class: 'sushi-tag__head' }, h('span', { class: 'sushi-tag__key', 'aria-hidden': 'true' }, String(i + 1)), h('span', {}, t.guest),
        t.platter && platterChips(t.platter, (d) => this.on.dish(i, d)),
        t.ready && h('span', { class: 'sushi-tag__ready' }, 'Ready')),
      ...rows);
    for (const r of rows) fitRow(r);
  }

  setTray(v: SushiTrayView): void {
    if (!this.trayChanged(JSON.stringify(v))) return;
    const { groups } = this;
    this.say.replaceChildren(v.pad ? swap([v.say], padHints(PAD_SAY[v.pad])) : v.say);
    this.tray.classList.toggle('is-counter', !!v.counter);
    this.tray.classList.toggle('is-slicing', v.mode === 'slice' && !v.counter);
    const start: PadHint[] = v.counter?.start ? [['sushi.counter/start', v.counter.start]] : [];
    this.counter.replaceChildren(
      h('div', {}, ...padHints(v.mode === 'none' ? [] : [['sushi.counter/guestPrev'], ['sushi.counter/guestNext', 'Pick a guest'], ...start]), v.counter && !start.length ? h('span', {}, v.say) : null),
      h('div', {}, ...padHints([['sushi.counter/wall', 'Your wall'], ['sushi.counter/trophies', 'Trophy Wall'], ['sushi.counter/closeUp', 'Close up']])));
    groups.slice.hidden = v.mode !== 'slice';
    groups.build.hidden = groups.parts.hidden = v.mode !== 'build';
    groups.finish.hidden = v.mode !== 'finish';
    if (v.mode === 'slice') {
      this.marks.style.setProperty('--tilt', `${v.tilt}deg`);
      this.marks.replaceChildren(
        ...v.cuts.map((c) => h('i', { class: c === null ? '' : c ? 'is-clean' : 'is-cut', 'aria-hidden': 'true' })),
        h('span', {}, `${v.cuts.filter((c) => c !== null).length} of ${v.cuts.length}`));
    }
    this.styleBtns.forEach((b, i) => b.setAttribute('aria-pressed', String(STYLES[i] === v.style)));
    this.finishBtns.forEach((b, i) => b.setAttribute('aria-pressed', String(FINISHES[i] === v.finish)));
    this.partBtns.forEach((b, i) => b.classList.toggle('is-laid', v.laid.includes(PARTS[i])));
    if (v.species && this.fishIcon(v.species)) this.partBtns.forEach((b, i) => { b.querySelector('img')!.src = this.partIcon(PARTS[i], v.species); });
    this.wipeBtn.hidden = v.canWipe === null;
    this.wipeBtn.disabled = !v.canWipe;
    this.drinkBtn.hidden = v.drink !== 'todo';
    this.drinkDone.hidden = v.drink !== 'done';
    this.serveBtn.disabled = v.mode === 'none';
    this.serveBtn.classList.toggle('is-ready', v.ready);
    this.fitTray();
  }

  /** The wrong part hops out and drops back in its tray. */
  shakePart(p: SushiPart): void {
    const b = this.partBtns[PARTS.indexOf(p)];
    b.classList.remove('is-wrong');
    void b.offsetWidth; // restart the animation
    b.classList.add('is-wrong');
  }

  /** The rail or tray button with the keyboard's focus, if any. */
  get focused(): HTMLButtonElement | null {
    const el = document.activeElement;
    return el instanceof HTMLButtonElement && (this.tray.contains(el) || this.rail.contains(el)) ? el : null;
  }

  /** Put the keyboard on the next thing to do. */
  focusNext(): void {
    const on = [this.groups.build, this.groups.finish].find((g) => !g.hidden);
    const first = this.serveBtn.classList.contains('is-ready') ? this.serveBtn
      : on && !on.querySelector('[aria-pressed="true"]') ? on.querySelector('button')
        : !this.groups.parts.hidden ? this.partBtns[0] : this.drinkBtn.hidden ? this.serveBtn : this.drinkBtn;
    first?.focus({ preventScroll: true });
  }

  /** Walk the keyboard's focus along the tray. */
  moveFocus(dir: number): void {
    const all = [...this.tray.querySelectorAll('button')].filter((b) => !b.disabled && b.offsetParent);
    const at = this.focused ? all.indexOf(this.focused) : -1;
    if (at < 0) this.focusNext();
    else all[(at + dir + all.length) % all.length].focus({ preventScroll: true });
  }

  /** The styles and parts, or the finishes: what the gamepad's ring walks over. Its other buttons do the rest of the tray. */
  private get choices(): HTMLButtonElement[] {
    const { build, finish, parts } = this.groups;
    return !finish.hidden ? this.finishBtns : build.hidden || parts.hidden ? [] : [...this.styleBtns, ...this.partBtns];
  }

  /** Put the gamepad's ring on the plate's next choice, unless it is already on one. With `fresh`, wherever it is. */
  focusChoice(fresh = false): void {
    const all = this.choices, { focused } = this;
    if (!all.length || (!fresh && focused && all.includes(focused))) return;
    const styled = !this.groups.build.hidden && this.styleBtns.some((b) => b.getAttribute('aria-pressed') === 'true');
    (styled ? this.partBtns[0] : all.find((b) => b.getAttribute('aria-pressed') === 'true') ?? all[0]).focus({ preventScroll: true });
  }

  moveChoice(dir: number): void {
    this.focusChoice();
    const all = this.choices, at = this.focused ? all.indexOf(this.focused) : -1;
    if (at >= 0) all[(at + dir + all.length) % all.length].focus({ preventScroll: true });
  }

  /** Short message under the guests; 'warn' for mistakes, 'info' for guidance. */
  flash(msg: string, tone: 'warn' | 'info' | 'good' = 'info', ms = 1800): void {
    this.toast.textContent = msg;
    this.toast.dataset.tone = tone;
    this.toast.classList.remove('is-on');
    void this.toast.offsetWidth; // restart the pop animation
    this.toast.classList.add('is-on');
    window.clearTimeout(this.toastTimer);
    if (ms > 0) this.toastTimer = window.setTimeout(() => this.hush(), ms);
  }

  hush(): void { this.toast.classList.remove('is-on'); }
}

/** Empty-cooler night: one card that closes up and goes to the reviews. */
export function mountSushiEmptyNight(scene: Phaser.Scene, onClose: () => void): HTMLElement {
  const layer = mountSceneUi(scene, 'ember', 'sushi-ui');
  const btn = glassButton('Close up', onClose, { variant: 'primary' });
  layer.append(h('div', { class: 'sushi-empty', role: 'dialog', 'aria-label': 'The cooler is empty' },
    h('h2', {}, 'The cooler is empty'),
    h('p', {}, 'No fish to slice tonight. The guests watch the sunset and head home. Catch more tomorrow and they will be back.'),
    sheetFoot(null, btn)));
  requestAnimationFrame(() => btn.focus({ preventScroll: true }));
  return layer;
}
