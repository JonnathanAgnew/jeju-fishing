// The glass sheet the Harbor opens over itself: a title or tabs beside the money, a list that scrolls when it has to, and the shared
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

export interface HarborSheet<T extends string = string> {
  readonly isOpen: boolean;
  /** On `tab`, or the first one. `part` is the `data-part` of something in the list to bring into view. */
  open(tab?: T, part?: string): void;
  /** Returns true if it was open. */
  close(): boolean;
  refresh(): void;
}

export interface HarborSheetOptions<T extends string> {
  title: string;
  className?: string;
  tabs?: readonly { id: T; name: string }[];
  /** The button that opens it, which has the focus again when it closes. */
  opener(): HTMLElement;
  rows(tab: T): HTMLElement[];
  /** The main action, at the bottom right. */
  main?(): HTMLElement | null;
}

/** How long the part a shortcut asked for stays lit, in ms. */
const CALLED_MS = 1400;

/** Rebuilt on every refresh; keyboard focus stays on the same control. */
export function harborSheet<T extends string = string>(scene: Phaser.Scene, layer: HTMLElement, o: HarborSheetOptions<T>): HarborSheet<T> {
  let tab = (o.tabs?.[0].id ?? '') as T;
  const body = h('div', { class: 'pier-list' }), foot = h('div', { class: 'pier-foot' }), purse = h('p', { class: 'pier-purse' });
  const tabs = (o.tabs ?? []).map((t, i, all) => {
    const b = glassButton([t.name, i === 0 ? padBadge('sheet.tabs/tabPrev') : i === all.length - 1 ? padBadge('sheet.tabs/tabNext', 'pad-badge--right') : null], () => { audio.click(); turn(t.id); }, { class: 'pier-tab', ariaLabel: t.name });
    b.setAttribute('role', 'tab');
    return b;
  });
  const head = tabs.length ? h('div', { class: 'pier-tabs', role: 'tablist', 'aria-label': o.title }, ...tabs) : h('h2', {}, o.title);
  if (tabs.length) body.setAttribute('role', 'tabpanel');
  const card = h('section', { class: `glass pier-sheet ${o.className ?? ''}`.trim(), role: 'dialog', 'aria-modal': 'true', 'aria-label': o.title, tabindex: '-1' }, h('div', { class: 'pier-head' }, head, purse), body, foot);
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
    card.dataset.tab = tab;
    o.tabs?.forEach((t, i) => { tabs[i].setAttribute('aria-selected', String(t.id === tab)); tabs[i].classList.toggle('is-on', t.id === tab); });
    body.replaceChildren(...o.rows(tab));
    body.scrollTop = scrolled;
    foot.replaceChildren(sheetFoot(glassButton(['Close', padBadge('sheet.open/back')], () => { audio.click(); close(); }, { class: 'pier-close', ariaLabel: 'Close' }), o.main?.() ?? null));
    if (at >= 0) (controls()[at] ?? controls()[0])?.focus();
  };
  const turn = (to: T) => {
    tab = to;
    body.scrollTop = 0;
    refresh();
  };
  const step = (by: number) => {
    const all = o.tabs!, onTab = tabs.includes(document.activeElement as HTMLButtonElement);
    const to = (all.findIndex((t) => t.id === tab) + by + all.length) % all.length;
    audio.click();
    turn(all[to].id);
    if (onTab) tabs[to].focus();
  };
  const close = () => {
    if (scrim.hidden) return false;
    if (scrim.contains(document.activeElement)) (document.activeElement as HTMLElement).blur();
    scrim.hidden = true;
    giveBack?.(); giveBack = null;
    o.opener().focus({ preventScroll: true });
    return true;
  };
  const open = (to?: T, part?: string) => {
    if (!scrim.hidden) return;
    scrim.hidden = false;
    tab = to ?? (o.tabs?.[0].id ?? '') as T;
    body.scrollTop = 0;
    giveBack = openSheet({
      step: tabs.length ? 'sheet.tabs' : 'sheet.open', el: scrim, scene, on: (e) => {
        if (!e.down) return;
        if (e.id === 'back') close();
        else if (e.id === 'tabPrev') step(-1);
        else if (e.id === 'tabNext') step(1);
      },
    });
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
