// The glass sheet the Harbor opens over itself: a title beside the money, a list that scrolls when it has to, and the shared
// footer, which never does. The Harbor behind it is dimmed and blurred, and a click out there closes the sheet.
import type Phaser from 'phaser';
import { state } from '../../state/GameState';
import { audio } from '../../systems/AudioManager';
import { device, openSheet } from '../actions';
import { money } from '../widgets';
import { padBadge } from './padHints';
import { sheetFoot } from './sheetFoot';
import { glassButton, h } from './UiOverlay';
import './harborSheet.css';

export interface HarborSheet {
  readonly isOpen: boolean;
  /** `part` is the `data-part` of something in the list to bring into view. */
  open(part?: string): void;
  /** Returns true if it was open. */
  close(): boolean;
  refresh(): void;
}

export interface HarborSheetOptions {
  title: string;
  className?: string;
  /** The button that opens it, which has the focus again when it closes. */
  opener(): HTMLElement;
  rows(): HTMLElement[];
  /** The main action, at the bottom right. */
  main?(): HTMLElement | null;
}

/** How long the part a shortcut asked for stays lit, in ms. */
const CALLED_MS = 1400;

/** Rebuilt on every refresh; keyboard focus stays on the same control. */
export function harborSheet(scene: Phaser.Scene, layer: HTMLElement, o: HarborSheetOptions): HarborSheet {
  const body = h('div', { class: 'pier-list' }), foot = h('div', { class: 'pier-foot' }), purse = h('p', { class: 'pier-purse' });
  const card = h('section', { class: `glass pier-sheet ${o.className ?? ''}`.trim(), role: 'dialog', 'aria-modal': 'true', 'aria-label': o.title, tabindex: '-1' }, h('div', { class: 'pier-head' }, h('h2', {}, o.title), purse), body, foot);
  const scrim = h('div', { class: 'pier-scrim ui-interactive', hidden: true }, card);
  // A press that starts on the sheet and ends outside, such as a slipped drag, doesn't count.
  let out = false;
  scrim.addEventListener('pointerdown', (e) => { out = e.target === scrim; });
  scrim.addEventListener('click', (e) => { if (out && e.target === scrim) close(); });
  layer.append(scrim);
  let giveBack: (() => void) | null = null;

  const refresh = () => {
    if (scrim.hidden) return;
    const controls = () => [...card.querySelectorAll<HTMLButtonElement>('button')];
    const at = controls().indexOf(document.activeElement as HTMLButtonElement), scrolled = body.scrollTop;
    purse.textContent = money(state.money);
    body.replaceChildren(...o.rows());
    body.scrollTop = scrolled;
    foot.replaceChildren(sheetFoot(glassButton(['Close', padBadge('sheet.open/back')], () => { audio.click(); close(); }, { class: 'pier-close', ariaLabel: 'Close' }), o.main?.() ?? null));
    if (at >= 0) (controls()[at] ?? controls()[0])?.focus();
  };
  const close = () => {
    if (scrim.hidden) return false;
    if (scrim.contains(document.activeElement)) (document.activeElement as HTMLElement).blur();
    scrim.hidden = true;
    giveBack?.(); giveBack = null;
    o.opener().focus({ preventScroll: true });
    return true;
  };
  const open = (part?: string) => {
    if (!scrim.hidden) return;
    scrim.hidden = false;
    body.scrollTop = 0;
    giveBack = openSheet({ step: 'sheet.open', el: scrim, scene, on: (e) => { if (e.down && e.id === 'back') close(); } });
    refresh();
    const called = part ? body.querySelector<HTMLElement>(`[data-part="${part}"]`) : null;
    // Only the pad starts on a button: with a mouse, the next Space would press it.
    ((device.now === 'pad' && called?.querySelector<HTMLElement>('button:not(:disabled)')) || card).focus({ preventScroll: true });
    if (!called) return;
    called.scrollIntoView?.({ block: 'nearest' });
    called.classList.add('is-called');
    setTimeout(() => called.classList.remove('is-called'), CALLED_MS);
  };
  return { get isOpen() { return !scrim.hidden; }, open, close, refresh };
}
