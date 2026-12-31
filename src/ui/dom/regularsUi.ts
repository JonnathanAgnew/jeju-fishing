// What the regulars say and leave behind: a speech bubble beside a guest at night, and the reader for what hangs on the
// wall. Both draw only what they are handed.
import { bubbleSpan, type Seat } from '../regulars/bubbleSpot';
import { loadPenFont } from './penFont';
import type Phaser from 'phaser';
import { openSheet } from '../actions';
import { sheetFoot } from './sheetFoot';
import { glassButton, h } from './UiOverlay';
import './regularsUi.css';

const SAY_MS = 7000, NEWS_MS = 3200;

export class RegularBubble {
  private readonly host = h('div', { class: 'regular-bubble', role: 'status' });
  private timer = 0;

  constructor(layer: HTMLElement) { layer.append(this.host); }

  /** Whose bubble is up, or null. */
  get seat(): Seat | null { return this.host.childElementCount ? Number(this.host.dataset.seat) as Seat : null; }

  say(v: { seat: Seat; name: string; portrait: string; text: string; rank: string | null; ms?: number }): void {
    window.clearTimeout(this.timer);
    const [left, right] = bubbleSpan(v.seat);
    this.host.dataset.seat = String(v.seat);
    this.host.style.setProperty('--left', String(left));
    this.host.style.setProperty('--wide', String(right - left));
    this.host.classList.remove('is-leaving');
    this.host.replaceChildren(h('div', { class: 'rb-card' },
      h('img', { class: 'rb-portrait', src: v.portrait, alt: '' }),
      h('p', { class: 'rb-who' }, h('b', {}, v.name), v.rank && h('span', {}, v.rank)),
      h('p', { class: 'rb-text' }, v.text)));
    this.timer = window.setTimeout(() => {
      this.host.classList.add('is-leaving');
      this.timer = window.setTimeout(() => this.hide(), 300);
    }, v.ms ?? SAY_MS);
  }

  hide(): void {
    window.clearTimeout(this.timer);
    this.host.replaceChildren();
  }
}

/** Tells the player that something new hangs on the wall, placed so it never covers the wall itself. */
export class WallNews {
  private readonly host: HTMLElement;
  private timer = 0;

  constructor(layer: HTMLElement, place: 'grill' | 'truck' | 'sushi') {
    this.host = h('div', { class: `glass glass-pill wall-news at-${place}`, role: 'status', hidden: true });
    layer.append(this.host);
  }

  show(...msg: (Node | string)[]): void {
    window.clearTimeout(this.timer);
    this.host.replaceChildren(...msg);
    this.host.hidden = false;
    this.timer = window.setTimeout(() => this.hide(), NEWS_MS);
  }

  hide(): void {
    window.clearTimeout(this.timer);
    this.host.hidden = true;
  }
}

export interface WallCard { kind: 'note' | 'polaroid' | 'keepsake'; name: string; who: string; image: string | null; title: string; text: string }

export class WallReader {
  private readonly stage = h('div', { class: 'wr-stage' });
  private readonly count = h('span', { class: 'wr-count', 'aria-live': 'polite' });
  private readonly prevBtn = glassButton('Previous', () => this.step(-1));
  private readonly nextBtn = glassButton('Next', () => this.next(), { variant: 'primary' });
  private readonly closeBtn = glassButton('Close', () => this.close());
  private readonly dialog = h('div', { class: 'wr-dialog', role: 'dialog', 'aria-modal': 'true' },
    this.stage, sheetFoot(this.closeBtn, this.nextBtn, this.prevBtn, this.count));
  private readonly scrim = h('div', { class: 'wall-reader ui-interactive' }, this.dialog);
  private cards: WallCard[] = [];
  private at = 0;
  private giveBack: (() => void) | null = null;

  constructor(private readonly scene: Phaser.Scene, private readonly layer: HTMLElement, private readonly on: { opened(): void; closed(): void }) { loadPenFont(); }

  get open(): boolean { return this.scrim.isConnected; }

  show(cards: WallCard[], at = 0): void {
    const wasOpen = this.open;
    this.cards = cards;
    this.at = Math.max(0, Math.min(at, cards.length - 1));
    if (!wasOpen) {
      this.layer.append(this.scrim);
      this.giveBack = openSheet({
        step: 'wall.notes', el: this.scrim, scene: this.scene,
        on: (e) => { if (!e.down) return; if (e.id === 'left') this.step(-1); else if (e.id === 'right') this.next(); else if (e.id === 'back') this.close(); },
      });
    }
    this.draw();
    if (!wasOpen) this.on.opened();
  }

  /** The next card, or close after the last one. */
  next(): void {
    if (!this.open) return;
    if (this.at >= this.cards.length - 1) this.close();
    else this.step(1);
  }

  close(): void {
    if (!this.open) return;
    // Focus left on a removed button would swallow the next Space meant for the kitchen.
    if (this.scrim.contains(document.activeElement)) (document.activeElement as HTMLElement).blur();
    this.scrim.remove();
    this.giveBack?.(); this.giveBack = null;
    this.on.closed();
  }

  private step(by: number): void {
    const to = this.at + by;
    if (to < 0 || to >= this.cards.length) return;
    this.at = to;
    this.draw();
  }

  private draw(): void {
    const card = this.cards[this.at];
    const last = this.at >= this.cards.length - 1;
    this.stage.replaceChildren(card ? wallCard(card) : emptyCard());
    this.dialog.setAttribute('aria-label', card ? `${card.title}, from ${card.name}` : 'Your wall');
    this.count.textContent = card ? `${this.at + 1} of ${this.cards.length}` : '';
    this.count.hidden = !card;
    this.prevBtn.hidden = this.cards.length < 2;
    this.prevBtn.disabled = this.at === 0;
    // Out of sight but still in its place, so the others don't move on the last card.
    this.nextBtn.style.visibility = last ? 'hidden' : '';
    (last ? this.closeBtn : this.nextBtn).focus({ preventScroll: true });
  }
}

const from = (c: WallCard) => h('p', { class: 'wr-from' }, h('b', {}, c.name), h('span', {}, c.who));

function wallCard(c: WallCard): HTMLElement {
  const picture = c.image && h('img', { class: 'wr-image', src: c.image, alt: '' });
  if (c.kind === 'polaroid') {
    return h('div', { class: 'wr-card wr-polaroid' },
      h('figure', { class: 'wr-photo' }, h('div', { class: 'wr-print' }, picture), h('figcaption', {}, c.title)),
      h('div', { class: 'wr-paper wr-story' }, h('p', { class: 'wr-text' }, c.text), from(c)));
  }
  if (c.kind === 'keepsake') {
    return h('div', { class: 'wr-card wr-keepsake' },
      h('div', { class: 'wr-shelf' }, picture),
      h('div', { class: 'wr-paper wr-story' }, h('h2', {}, c.title), h('p', { class: 'wr-text' }, c.text), from(c)));
  }
  return h('div', { class: 'wr-card wr-paper wr-note' },
    h('h2', {}, c.title), h('p', { class: 'wr-text' }, c.text), h('div', { class: 'wr-sign' }, from(c), picture));
}

const emptyCard = () => h('div', { class: 'wr-card wr-paper wr-note wr-note--empty' },
  h('h2', {}, 'Nothing on the wall yet'), h('p', { class: 'wr-text' }, 'Serve a regular twice and they will leave you a note.'));
