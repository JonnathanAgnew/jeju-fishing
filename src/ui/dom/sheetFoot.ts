// The footer every studio, overlay and sheet shares, so the hand learns two corners: out at the bottom left, done at the bottom right.
import { h } from './UiOverlay';

/** `back` is also what Esc and the pad's B do. A screen with nothing to confirm leaves `main` out, and its corner stays empty. */
export function sheetFoot(back: HTMLElement | null, main: HTMLElement | null = null, ...middle: HTMLElement[]): HTMLElement {
  back?.setAttribute('data-foot', 'back');
  main?.setAttribute('data-foot', 'main');
  return h('footer', { class: 'g-foot' }, back ?? h('span', {}), middle.length ? h('div', { class: 'g-foot__mid' }, ...middle) : null, main ?? h('span', {}));
}
