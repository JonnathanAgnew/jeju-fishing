// The small name tag over a control that shows only a picture. It comes up under the mouse, on keyboard focus and with the
// gamepad's highlight, whichever is on such a control, and it never takes a click from what it hangs over.
import { device } from '../actions';
import { h } from './UiOverlay';
import './tip.css';

const caps = new WeakMap<HTMLElement, HTMLElement>();

/** Give a control its words, and the key that does the same. */
export function tipped<T extends HTMLElement>(el: T, words: string, key?: HTMLElement): T {
  el.dataset.tip = words;
  if (el.getAttribute('aria-label') !== words) el.setAttribute('aria-description', words);
  if (key) caps.set(el, key);
  return el;
}

export class Tip {
  private readonly el = h('div', { class: 'glass tip', 'aria-hidden': 'true', hidden: true });
  private under: HTMLElement | null = null;
  private lit: HTMLElement | null = null;
  private readonly sized: ResizeObserver;
  private readonly off: () => void;

  /** Watches everything in `host`; the tag itself lives on `layer`, where nothing cuts it off. */
  constructor(private readonly layer: HTMLElement, private readonly host: HTMLElement) {
    layer.append(this.el);
    host.addEventListener('pointerover', (e) => { if (e.pointerType !== 'touch') { this.under = this.owner(e.target); this.update(); } });
    host.addEventListener('pointerleave', () => { this.under = null; this.update(); });
    host.addEventListener('focusin', () => this.update());
    host.addEventListener('focusout', () => requestAnimationFrame(() => this.update()));
    this.sized = new ResizeObserver(() => this.update());
    this.sized.observe(layer);
    this.sized.observe(host);
    this.sized.observe(this.el);
    this.off = device.onChange(() => this.update());
  }
  stop(): void { this.sized.disconnect(); this.off(); }

  /** The gamepad's highlight is on this. */
  light(el: HTMLElement): void { this.lit = el; this.update(); }

  update(): void {
    const at = document.activeElement, focused = at instanceof HTMLElement && this.host.contains(at) && (device.now === 'pad' || at.matches(':focus-visible')) ? at : null;
    const on = [this.under, this.owner(focused), device.now === 'pad' ? this.owner(this.lit) : null].find((el) => el?.isConnected && el.checkVisibility() && !el.closest('[inert]'));
    this.el.hidden = !on;
    if (!on) return;
    const key = caps.get(on);
    this.el.replaceChildren(on.dataset.tip!, ...(key ? [key] : []));
    const view = this.layer.getBoundingClientRect(), box = on.getBoundingClientRect(), { offsetWidth: w, offsetHeight: tall } = this.el, gap = 6;
    const x = Math.max(gap, Math.min(view.width - w - gap, box.left - view.left + (box.width - w) / 2)), above = box.top - view.top - tall - gap;
    Object.assign(this.el.style, { left: `${x}px`, top: `${above >= gap ? above : box.bottom - view.top + gap}px` });
  }

  private owner(el: EventTarget | null): HTMLElement | null { return el instanceof Element ? el.closest<HTMLElement>('[data-tip]') : null; }
}
