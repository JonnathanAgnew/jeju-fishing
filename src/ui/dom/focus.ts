// The focus ring: where a D-pad press takes it, and which controls it may land on.
import type { ActionId } from '../../config/controlsData';

export interface Box { left: number; top: number; right: number; bottom: number }
/** A control on the page. `layer` is how high it sits; a sheet covers whatever is below its own layer. */
export interface Spot { box: Box; layer: number }
export interface Sheet { box: Box; layer: number }
export type Dir = 'up' | 'down' | 'left' | 'right';

const mid = (b: Box) => ({ x: (b.left + b.right) / 2, y: (b.top + b.bottom) / 2 });
const covered = (s: Spot, sheets: readonly Sheet[]): boolean => {
  const c = mid(s.box);
  return sheets.some((o) => o.layer > s.layer && c.x >= o.box.left && c.x <= o.box.right && c.y >= o.box.top && c.y <= o.box.bottom);
};
/** Empty space between two spans, 0 when they overlap. */
const gap = (a0: number, a1: number, b0: number, b1: number) => Math.max(0, b0 - a1, a0 - b1);

/** The index of the nearest control in a direction, or -1. Controls straight ahead win over ones off to the side. */
export function nextSpot(from: Box, spots: readonly Spot[], dir: Dir, sheets: readonly Sheet[] = []): number {
  const c = mid(from), across = dir === 'up' || dir === 'down';
  let best = -1, least = Infinity;
  spots.forEach((s, i) => {
    if (covered(s, sheets)) return;
    const b = s.box, m = mid(b);
    const ahead = dir === 'up' ? c.y - m.y : dir === 'down' ? m.y - c.y : dir === 'left' ? c.x - m.x : m.x - c.x;
    if (ahead <= 1) return;
    const along = across ? gap(from.top, from.bottom, b.top, b.bottom) : gap(from.left, from.right, b.left, b.right);
    const off = across ? gap(from.left, from.right, b.left, b.right) : gap(from.top, from.bottom, b.top, b.bottom);
    const slant = Math.abs(across ? m.x - c.x : m.y - c.y);
    // Overlapping in the direction of travel means it isn't really ahead.
    if (along === 0 && off > 0 && ahead < slant) return;
    const cost = along + off * 2.5 + slant * 0.15 + ahead * 0.05;
    if (cost < least) { least = cost; best = i; }
  });
  return best;
}

/** The control closest to where the ring was, for when that one is gone. */
export function closestSpot(from: Box, spots: readonly Spot[]): number {
  const c = mid(from);
  let best = -1, least = Infinity;
  spots.forEach((s, i) => { const m = mid(s.box), d = Math.hypot(m.x - c.x, m.y - c.y); if (d < least) { least = d; best = i; } });
  return best;
}

/** Everything the ring can stand on. */
export const CONTROLS = 'button, [role="button"], [role="switch"], a[href], input, select, textarea, [data-focus]';
const DIRS: Partial<Record<ActionId, Dir>> = { focusUp: 'up', focusDown: 'down', focusLeft: 'left', focusRight: 'right' };
export const focusDir = (id: ActionId): Dir | undefined => DIRS[id];

const boxOf = (el: Element): Box => el.getBoundingClientRect();

/** Everything in `within` the ring may land on: shown, enabled, and not under something else. */
export function controlsIn(within: HTMLElement): HTMLElement[] {
  const sheets = [...within.querySelectorAll<HTMLElement>('[aria-modal="true"]')].filter((s) => s.checkVisibility() && !s.closest('[inert]'));
  const root = sheets.length ? sheets[sheets.length - 1] : within;
  return [...root.querySelectorAll<HTMLElement>(CONTROLS)].filter((el) => {
    if (el.matches(':disabled, [aria-disabled="true"], [data-no-focus]') || el.closest('[inert], .is-hidden, .is-out') || !el.checkVisibility({ visibilityProperty: true })) return false;
    const b = boxOf(el);
    if (b.right - b.left < 2 || b.bottom - b.top < 2) return false;
    const c = mid(b), top = document.elementFromPoint(c.x, c.y);
    // Scrolled out of sight is fine: focusing it scrolls it back.
    return !top || top.tagName === 'CANVAS' || el.contains(top) || top.contains(el) || !within.contains(top) || scrolledAway(el, c);
  });
}

function scrolledAway(el: HTMLElement, c: { x: number; y: number }): boolean {
  for (let p = el.parentElement; p; p = p.parentElement) {
    if (p.scrollHeight <= p.clientHeight + 1 && p.scrollWidth <= p.clientWidth + 1) continue;
    const { overflowX, overflowY } = getComputedStyle(p);
    if (!/auto|scroll/.test(overflowX + overflowY)) continue;
    const b = boxOf(p);
    if (c.x < b.left || c.x > b.right || c.y < b.top || c.y > b.bottom) return true;
  }
  return false;
}

/** The ring itself. It is the browser's own focus, so a screen reader and the Enter key follow it too. */
export class FocusRing {
  private last: Box | null = null;

  /** Put the ring somewhere sensible if it isn't on a control in `within`. */
  settle(within: HTMLElement): HTMLElement | null {
    const at = document.activeElement;
    if (at instanceof HTMLElement && at !== document.body && within.contains(at) && at.matches(CONTROLS) && at.checkVisibility() && !at.closest('[inert]') && !at.matches(':disabled')) { this.last = boxOf(at); return at; }
    const all = controlsIn(within);
    if (!all.length) return null;
    const near = this.last && !all.some((el) => el.matches('[data-focus-first]')) ? all[closestSpot(this.last, all.map((el) => ({ box: boxOf(el), layer: 0 })))] : null;
    const to = near ?? all.find((el) => el.matches('[data-focus-first]')) ?? all.find((el) => el.matches('.g-btn--primary')) ?? all[0];
    this.to(to);
    return to;
  }

  move(within: HTMLElement, dir: Dir): void {
    const was = document.activeElement, at = this.settle(within);
    // The first press only shows where the ring is.
    if (!at || at !== was) return;
    if (at instanceof HTMLInputElement && at.type === 'range' && (dir === 'left' || dir === 'right')) {
      if (dir === 'left') at.stepDown(); else at.stepUp();
      at.dispatchEvent(new Event('input', { bubbles: true })); at.dispatchEvent(new Event('change', { bubbles: true }));
      return;
    }
    const all = controlsIn(within).filter((el) => el !== at), to = all[nextSpot(boxOf(at), all.map((el) => ({ box: boxOf(el), layer: 0 })), dir)];
    if (to) this.to(to);
  }

  to(el: HTMLElement): void {
    el.focus({ preventScroll: true });
    el.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    this.last = boxOf(el);
  }

  /** A new screen starts from its own first control, not from where the last one's ring was. */
  forget(): void { this.last = null; }
}
