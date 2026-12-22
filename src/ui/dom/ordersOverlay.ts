// Special Orders board, HTML half (v0.6), theme-boathouse: glass header with the wallet, the leave
// button, and the handwriting on the three pinned notes. The paper, fish and stamp are pixel art on
// the canvas (src/ui/orders/boardArt.ts); each note's words sit on it at the same spot and tilt.
//
// The scene owns all state and logic; render() redraws from a plain view model.
import type Phaser from 'phaser';
import type { NoteBox } from '../orders/boardArt';
import { money } from '../widgets';
import { glassButton, h, mountSceneUi } from './UiOverlay';
import './ordersOverlay.css';

export interface NoteView {
  client: string;
  line: string;
  ask: string; // "3 Sardines"
  reward: string; // "Pays $36" / "Paid $36"
  compare: string; // what the grill would list it at
  grillHot: boolean; // tonight's Taste of the Day: the grill may well be the better deal
  progress: string; // "1 of 3 delivered"
  have: string; // "You have 2"
  hand: { count: number; cash: number } | null; // button, when you hold a match
  missing: string; // shown in place of the button
  done: boolean;
}
export interface OrdersView { money: number; message: string; cleared: boolean; leave: string; notes: NoteView[]; }

// Handwriting for the notes: Gaegu, a Korean pen face. Loaded without blocking; Fredoka until then.
const FONT_HREF = 'https://fonts.googleapis.com/css2?family=Gaegu:wght@700&display=swap';
function loadPenFont(): void {
  if (document.querySelector(`link[href="${FONT_HREF}"]`)) return;
  document.head.append(h('link', { rel: 'stylesheet', href: FONT_HREF }));
}

/** World px to CSS, tracking the canvas size. */
const wpx = (n: number) => `calc(${(n * 2).toFixed(1)}px * var(--k, 1))`;

export class OrdersOverlay {
  private layer: HTMLElement;
  private board: HTMLElement;
  private wallet = h('span', { class: 'wallet__amt' });
  private walletBox: HTMLElement;
  private message = h('p', { class: 'od-msg', role: 'status', 'aria-live': 'polite' });
  private leave: HTMLButtonElement;
  private notes: HTMLElement[];

  constructor(scene: Phaser.Scene, boxes: NoteBox[], primaryLeave: boolean, private act: { hand(i: number): void; leave(): void }) {
    loadPenFont();
    this.layer = mountSceneUi(scene, 'boathouse', 'orders-ui');
    this.walletBox = h('div', { class: 'od-wallet', 'aria-label': 'Money' }, h('span', { class: 'od-coin', 'aria-hidden': 'true' }, '$'), this.wallet);
    const head = h('header', { class: 'glass od-head' }, h('h1', { class: 'od-title' }, 'Special Orders'), this.message, this.walletBox);
    this.leave = glassButton('', () => act.leave(), { variant: primaryLeave ? 'primary' : 'glass', class: 'od-leave' });
    this.notes = boxes.map((b, i) => {
      const el = h('article', { class: `od-note od-note--${i}` });
      Object.assign(el.style, { left: wpx(b.cx - b.w / 2), top: wpx(b.cy - b.h / 2), width: wpx(b.w), height: wpx(b.h), transform: `rotate(${b.deg}deg)` });
      return el;
    });
    this.board = h('main', { class: 'od-board' }, ...this.notes);
    this.layer.append(this.board, head, this.leave);
    // Offline the fallback face runs wider, so the notes use a smaller size until the pen font is in.
    const penReady = () => { void document.fonts.load('700 16px Gaegu').then((f) => this.layer.classList.toggle('has-pen', f.length > 0)).catch(() => undefined); };
    penReady();
    document.querySelector(`link[href="${FONT_HREF}"]`)?.addEventListener('load', penReady, { once: true });
  }

  render(v: OrdersView): void {
    this.setMoney(v.money);
    this.message.textContent = v.message;
    this.message.classList.toggle('is-cleared', v.cleared);
    this.leave.textContent = v.leave;
    v.notes.forEach((n, i) => {
      const foot = n.done ? null
        : n.hand ? glassButton([
          h('kbd', { class: 'od-key', 'aria-hidden': 'true' }, String(i + 1)),
          h('span', {}, `Hand in ${n.hand.count}`),
          h('span', { class: 'od-price' }, `+${money(n.hand.cash)}`)], () => this.act.hand(i), { variant: 'primary', class: 'od-hand' })
          : h('p', { class: 'od-missing' }, n.missing);
      this.notes[i].classList.toggle('is-done', n.done);
      this.notes[i].setAttribute('aria-label', `${n.client}: ${n.ask}${n.done ? ', filled' : ''}`);
      this.notes[i].replaceChildren(
        h('div', { class: 'od-top' }, h('h2', { class: 'od-client' }, n.client), h('p', { class: 'od-line' }, n.line)),
        h('div', { class: 'od-want' },
          h('p', { class: 'od-ask' }, n.ask),
          h('p', { class: 'od-reward' }, n.reward),
          n.done ? null : h('p', { class: `od-compare${n.grillHot ? ' is-hot' : ''}` }, n.compare)),
        ...(n.done ? [] : [h('div', { class: 'od-foot' },
          h('p', { class: 'od-progress' }, h('span', {}, n.progress), n.have ? h('b', {}, n.have) : null), foot)]));
    });
  }

  setMoney(n: number): void { this.wallet.textContent = money(n); }

  /** Wallet brightens as cash lands; `k` runs 1 to 0. */
  glow(k: number): void { this.walletBox.style.filter = k > 0 ? `brightness(${1 + k * 0.35})` : ''; }

  /** Move the words with the shaking board (world px). */
  shake(x: number, y: number): void { this.board.style.transform = x || y ? `translate(${wpx(x)}, ${wpx(y)})` : ''; }

  /** "+$24" that floats up from a note. The scene moves it with place(). */
  cash(amount: number): { place(x: number, y: number, alpha: number, scale: number): void; remove(): void } {
    const el = h('div', { class: 'od-cash', 'aria-hidden': 'true' }, `+${money(amount)}`);
    this.layer.append(el);
    return {
      place: (x, y, alpha, scale) => Object.assign(el.style, { left: wpx(x), top: wpx(y), opacity: String(alpha), transform: `translate(-50%, -50%) scale(${scale.toFixed(3)})` }),
      remove: () => el.remove(),
    };
  }
}
