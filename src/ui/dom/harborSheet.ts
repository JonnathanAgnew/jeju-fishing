// The glass sheet the Harbor opens over itself: a title, a list that scrolls when it has to, and the shared footer, which never does.
import type Phaser from 'phaser';
import { audio } from '../../systems/AudioManager';
import { openSheet } from '../actions';
import { padBadge } from './padHints';
import { sheetFoot } from './sheetFoot';
import { glassButton, h } from './UiOverlay';
import './harborSheet.css';

export interface HarborSheet { readonly isOpen: boolean; open(): void; /** Returns true if it was open. */ close(): boolean; refresh(): void; }

export interface HarborSheetOptions {
  title: string;
  className?: string;
  /** The button that opens it, which has the focus again when it closes. */
  opener(): HTMLElement;
  rows(): HTMLElement[];
  /** The main action, at the bottom right. */
  main?(): HTMLElement | null;
}

/** Rebuilt on every refresh; keyboard focus stays on the same control. */
export function harborSheet(scene: Phaser.Scene, layer: HTMLElement, o: HarborSheetOptions): HarborSheet {
  const body = h('div', { class: 'pier-list' }), foot = h('div', { class: 'pier-foot' });
  const card = h('section', { class: `glass pier-sheet ${o.className ?? ''}`.trim(), role: 'dialog', 'aria-modal': 'true', 'aria-label': o.title, tabindex: '-1' }, h('h2', {}, o.title), body, foot);
  const scrim = h('div', { class: 'pier-scrim ui-interactive', hidden: true }, card);
  scrim.addEventListener('click', (e) => { if (e.target === scrim) close(); });
  layer.append(scrim);
  let giveBack: (() => void) | null = null;

  const refresh = () => {
    if (scrim.hidden) return;
    const controls = () => [...card.querySelectorAll<HTMLButtonElement>('button')];
    const at = controls().indexOf(document.activeElement as HTMLButtonElement);
    body.replaceChildren(...o.rows());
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
  const open = () => {
    if (!scrim.hidden) return;
    scrim.hidden = false;
    giveBack = openSheet({ step: 'sheet.open', el: scrim, scene, on: (e) => { if (e.id === 'back' && e.down) close(); } });
    refresh();
    card.focus({ preventScroll: true });
  };
  return { get isOpen() { return !scrim.hidden; }, open, close, refresh };
}
