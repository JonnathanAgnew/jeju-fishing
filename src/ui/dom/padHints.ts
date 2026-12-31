// Small signs that only show while a gamepad is in hand: a button's picture on the corner of what it presses, and a row of
// them along the edge of a screen. Neither takes any room, so nothing moves when they come and go.
import type Phaser from 'phaser';
import { h, mountSceneUi, type GlassTheme } from './UiOverlay';
import { prompt, type Prompt } from './prompts';
import './padHints.css';

const sign = (p: Prompt): HTMLElement => prompt(p, { key: '' });

/** The button for `p`, to append to the control it presses. */
export function padBadge(p: Prompt, className = ''): HTMLElement {
  const b = sign(p);
  b.classList.add('pad-badge');
  if (className) b.classList.add(className);
  return b;
}

export type Hint = [Prompt | Prompt[], string];
/** A row of buttons, each with what it does. */
export class PadBar {
  readonly el = h('div', { class: 'pad-bar', 'aria-hidden': 'true' });
  private shown = '';
  constructor(className = '') { if (className) this.el.classList.add(className); }

  show(hints: readonly Hint[]): void {
    const now = JSON.stringify(hints);
    if (now === this.shown) return;
    this.shown = now;
    this.el.replaceChildren(...hints.map(([p, label]) => h('span', { class: 'pad-bar__item' }, ...[p].flat().map(sign), label)));
  }
}

/** Badges over things Phaser draws, centered on points of the 480x270 world. Returns their layer. */
export function padSpots(scene: Phaser.Scene, theme: GlassTheme): { layer: HTMLElement; show(at: readonly [Prompt, number, number][]): void } {
  const layer = mountSceneUi(scene, theme, 'pad-spots');
  const host = h('div', {});
  layer.append(host);
  return {
    layer,
    show(at) {
      host.replaceChildren(...at.map(([p, x, y]) => {
        const b = padBadge(p, 'pad-badge--at');
        b.style.left = `${(x / 480) * 100}%`; b.style.top = `${(y / 270) * 100}%`;
        return b;
      }));
    },
  };
}
