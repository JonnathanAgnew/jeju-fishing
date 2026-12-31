// The album is full: pick the photo a new one replaces, or keep them all. Nothing goes until both have been pressed.
import type { Photo } from '../../state/PhotoStore';
import { device } from '../actions';
import { padBadge } from '../dom/padHints';
import { glassButton, h } from '../dom/UiOverlay';
import { photoCard } from './polaroid';

/** Resolves to the photo that makes room, or null to keep every one. `el` goes on screen; cancel() is Escape or B. */
export function askReplace(photos: readonly Photo[]): { el: HTMLElement; cancel(): void; answer: Promise<Photo | null> } {
  let settle!: (p: Photo | null) => void, picked: Photo | null = null;
  const answer = new Promise<Photo | null>((ok) => { settle = ok; });
  const cards = photos.map((p) => photoCard(p));
  const swap = glassButton('Replace this photo', () => settle(picked), { variant: 'primary' });
  swap.disabled = true;
  const tiles = photos.map((p, i) => {
    const b = h('button', { type: 'button', class: 'ph-pick', 'aria-pressed': 'false', 'aria-label': p.caption || `Day ${p.day}` }, cards[i].el);
    b.addEventListener('click', () => { picked = p; swap.disabled = false; tiles.forEach((t) => t.setAttribute('aria-pressed', String(t === b))); if (device.now === 'pad') swap.focus(); });
    return b;
  });
  const el = h('div', { class: 'glass ph-replace', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Your album is full' },
    h('h2', {}, 'Your album is full'),
    h('p', {}, 'Which photo should the new one replace?'),
    h('div', { class: 'ph-replace__grid' }, ...tiles),
    h('div', { class: 'ph-replace__foot' }, glassButton([`Keep all ${photos.length}`, padBadge('sheet.open/back')], () => settle(null), { ariaLabel: `Keep all ${photos.length}` }), swap));
  void answer.then(() => cards.forEach((c) => c.free()));
  return { el, cancel: () => settle(null), answer };
}
