// Night Summary in "String-Light Ember" glass: the till receipt on the left, ratings, reviews and the rival
// table on the right, the closed-up beach shack clear between them. The scene works out every number.
import type Phaser from 'phaser';
import { PAD } from '../../config/controlsData';
import type { ReceiptRow } from '../../systems/Receipt';
import { prompt } from '../dom/prompts';
import { glassButton, h, mountSceneUi } from '../dom/UiOverlay';
import './night.css';

export interface NightView {
  title: string; rows: ReceiptRow[]; jar: string;
  tonight: number; overall: number; delta: { text: string; tone: 'up' | 'down' | 'flat' }; /** Short ones, under tonight's stars. */ counts: string[]; /** Sentences, on lines of their own. */ facts: string[]; unserved: string | null;
  reviews: { stars: number; author: string; text: string }[];
  stickers: { src: string; name: string }[];
  ranks: { name: string; rating: number; you: boolean }[];
}

export class NightOverlay {
  private facts = h('div', { class: 'nt-facts' });
  private total = h('b', { class: 'nt-total__num' }, '+$0');

  private lists: HTMLElement[];
  /** Scrolling still owed, under one px. */
  private rest = 0;

  constructor(private scene: Phaser.Scene, v: NightView, onShop: () => void) {
    const layer = mountSceneUi(scene, 'ember', 'night-ui');
    const scroll = () => prompt('night.receipt/scroll', { key: '' });
    const list = h('ul', { class: 'nt-rows', tabindex: '0', 'data-focus': '', 'aria-label': 'Receipt' }, ...v.rows.map((r) => (r.kind === 'head'
      ? h('li', { class: 'nt-head' }, r.label)
      : h('li', { class: `nt-line${r.tone ? ` is-${r.tone}` : ''}` }, h('span', {}, r.label), h('i', { 'aria-hidden': 'true' }), h('b', {}, r.amount)))));
    const reviews = h('div', { class: 'nt-reviews__list', tabindex: '0', 'data-focus': '', 'aria-label': 'Reviews' }, ...v.reviews.map((r) => h('blockquote', {}, h('header', {}, this.stars(r.stars, false), h('cite', {}, r.author)), `“${r.text}”`)));
    this.lists = [list, reviews];
    this.facts.append(...v.facts.map((f) => h('p', {}, f)));
    layer.append(
      h('section', { class: 'glass nt-card nt-receipt ui-interactive' },
        h('div', { class: 'nt-top' }, h('h1', {}, v.title), scroll()), list,
        h('div', { class: 'nt-total' }, h('span', {}, 'Night total'), this.total),
        h('div', { class: 'nt-jar' }, h('span', {}, 'Jar balance'), h('b', {}, v.jar)),
        glassButton('Visit the shop', onShop, { variant: 'primary', class: 'nt-go' })),
      h('div', { class: 'nt-side' },
        h('section', { class: 'glass nt-card nt-score' },
          h('div', {}, h('h2', {}, 'Tonight'), this.stars(v.tonight), ...v.counts.map((f) => h('p', {}, f))),
          h('div', {}, h('h2', {}, 'Overall rating'), this.stars(v.overall), h('p', { class: `nt-delta is-${v.delta.tone}` }, v.delta.text), v.unserved ? h('p', { class: 'nt-unserved' }, v.unserved) : null),
          this.facts),
        h('section', { class: 'glass nt-card nt-reviews ui-interactive' },
          h('div', { class: 'nt-top' }, h('h2', {}, 'What guests are saying'), scroll()),
          reviews,
          v.stickers.length ? h('div', { class: 'nt-stickers' }, h('span', {}, 'Cooler stickers'), ...v.stickers.map((s) => h('img', { src: s.src, alt: s.name, title: s.name }))) : null),
        h('section', { class: 'glass nt-card nt-ranks' },
          h('h2', {}, 'Jeju grill rankings'),
          h('ol', {}, ...v.ranks.map((r) => h('li', { class: r.you ? 'is-you' : '' }, h('span', { class: 'nt-name' }, r.name), this.stars(r.rating)))))));
    requestAnimationFrame(() => this.markLong());
    void document.fonts?.ready.then(() => this.markLong());
  }

  /** Only a list with more below asks for the stick. */
  private markLong(): void { for (const l of this.lists) l.parentElement!.classList.toggle('is-long', l.scrollHeight > l.clientHeight + 1); }

  /** The game's own pixel stars, with the number after them. */
  private stars(r: number, number = true): HTMLElement {
    const half = Math.round(Math.max(0, Math.min(5, r)) * 2), el = h('span', { class: 'nt-stars', role: 'img', 'aria-label': `${r.toFixed(1)} out of 5` });
    for (let i = 0; i < 5; i++) el.append(h('img', { alt: '', src: this.scene.textures.getBase64(half >= (i + 1) * 2 ? 'star-full' : half === i * 2 + 1 ? 'star-half' : 'star-empty') as string }));
    if (number) el.append(h('b', {}, r.toFixed(1)));
    return el;
  }
  /** One more line under the stars. */
  addFact(s: string): void { this.facts.append(h('p', { class: 'nt-fact' }, s)); }
  /** Move the list the focus ring is on, or the receipt while it's elsewhere. `by` is stick x seconds. */
  scroll(by: number): void {
    if (!by) return;
    const list = this.lists.find((l) => l === document.activeElement) ?? this.lists[0];
    // The browser keeps whole pixels only, so slow scrolling adds up here first.
    this.rest += by * PAD.scroll * parseFloat(getComputedStyle(list).fontSize);
    const px = Math.trunc(this.rest);
    this.rest -= px;
    list.scrollTop += px;
  }
  setTotal(s: string): void { this.total.textContent = s; }
}
