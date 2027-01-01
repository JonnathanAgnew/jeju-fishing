// What the pier side games share for the gamepad: hints that read differently on it, button marks beside corner buttons,
// the corner button that leaves, and the card that asks before B does.
import type Phaser from 'phaser';
import { openSheet, sheetOpen, beforeActions } from '../actions';
import { prompt, swap, type Prompt } from './prompts';
import { sheetFoot } from './sheetFoot';
import { glassButton, h } from './UiOverlay';
import './pierPad.css';

export type Words = (Node | string)[];

/** Only the key cap, for sentences about the keyboard. */
export const keyCap = (p: Prompt, key?: string): HTMLElement => prompt(p, { key }).querySelector('kbd')!;
/** Only the pad's button, for sentences about the gamepad. */
export const padCap = (p: Prompt): HTMLElement => prompt(p).querySelector<HTMLElement>('.pad-glyph')!;

/** Put a hint in its box. `pad` is what it says with a gamepad in hand, when that differs. */
export function sayIn(box: HTMLElement, text: string, pad?: Words): void {
  if (!pad) { box.textContent = text; return; }
  const both = swap([text], pad);
  both.classList.add('pier-say');
  box.replaceChildren(both);
}

/** The two versions of a line in a how-to-play list. */
export function howTo(keys: Words, pad: Words): HTMLElement {
  const both = swap(keys, pad);
  both.classList.add('how-swap');
  return both;
}

/** The pad's button beside a button. It takes no room, so the button keeps its size. */
export function sideBadge(p: Prompt): HTMLElement {
  const b = prompt(p, { key: '' });
  b.classList.add('side-badge');
  return b;
}
/** A button whose words can change without losing its badge. `side` is the edge of the screen it stands at. */
export function badgedButton(b: HTMLButtonElement, p: Prompt, side: 'left' | 'right'): { say(text: string): void; badge(p: Prompt): void } {
  const words = h('span', {}, ...b.childNodes);
  let mark = sideBadge(p);
  b.classList.add('has-badge', `is-${side}`);
  b.replaceChildren(words, mark);
  return {
    say: (text) => { words.textContent = text; },
    badge: (next) => { const was = mark; mark = sideBadge(next); was.replaceWith(mark); },
  };
}

/** The way out while a game runs: at the bottom left, where every card and studio has it too. */
export function cornerLeave(label: string, onLeave: () => void, p: Prompt): { el: HTMLButtonElement } & ReturnType<typeof badgedButton> {
  const el = glassButton(label, onLeave, { class: 'pier-leave' });
  el.dataset.foot = 'back';
  return { el, ...badgedButton(el, p, 'left') };
}

/** A card ignores Space and A for the short moment `young` is true, so a press meant for the game can't take its button. */
export function guardCard(scene: Phaser.Scene, young: () => boolean): void {
  const off = beforeActions((e) => e.down && (e.id === 'choose' || e.id === 'main') && scene.sys.isActive() && !sheetOpen() && young());
  scene.events.once('shutdown', off);
}

export interface LeaveWords { title: string; text: string; stay: string; leave: string }

/** The question B asks. The scene stands still while it's open. */
export class LeaveCard {
  private el: HTMLElement | null = null;
  private giveBack: (() => void) | null = null;

  constructor(private readonly scene: Phaser.Scene) { scene.events.once('shutdown', () => this.close()); }

  get open(): boolean { return this.el !== null; }

  ask(w: LeaveWords, onLeave: () => void): void {
    if (this.open) return;
    const layer = document.querySelector(`#ui-root .ui-layer[data-scene="${this.scene.scene.key}"]`);
    if (!layer) return;
    const stay = glassButton(w.stay, () => this.close());
    this.el = h('div', { class: 'leave-ask ui-interactive' }, h('section', { class: 'glass leave-ask__card', role: 'dialog', 'aria-modal': 'true', 'aria-label': w.title },
      h('h2', {}, w.title), h('p', {}, w.text),
      sheetFoot(stay, glassButton(w.leave, () => { this.close(); onLeave(); }, { variant: 'primary' }))));
    layer.append(this.el);
    this.giveBack = openSheet({ step: 'sheet.open', el: this.el, scene: this.scene, on: (e) => { if (e.down && e.id === 'back') this.close(); } });
    stay.focus({ preventScroll: true });
  }

  close(): void {
    if (!this.el) return;
    // Focus left on a removed button would swallow the next Space meant for the game.
    if (this.el.contains(document.activeElement)) (document.activeElement as HTMLElement).blur();
    this.el.remove(); this.el = null;
    this.giveBack?.(); this.giveBack = null;
  }
}
