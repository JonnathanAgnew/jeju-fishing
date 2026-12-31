// What the gamepad needs from the whole game: a pause when it's unplugged, and sound from its first press.
import type Phaser from 'phaser';
import { audio } from '../systems/AudioManager';
import { device, initActions, openSheet } from './actions';
import { h, uiRoot } from './dom/UiOverlay';
import { freezeGame } from './photo/freeze';
import './dom/gamepad.css';

/** One small line, once, when the browser won't start sound from a pad press. It never takes a click or a button. */
export class SoundLine {
  private tried = false;
  constructor(private readonly unlock: () => Promise<boolean>) {}

  async press(): Promise<void> {
    if (this.tried) return;
    this.tried = true;
    if (await this.unlock()) return;
    const line = h('div', { class: 'glass glass-pill sound-line', role: 'status' }, 'Tap the screen once for sound');
    uiRoot().append(line);
    const off = () => { line.remove(); window.removeEventListener('pointerdown', off, true); window.removeEventListener('keydown', off, true); };
    window.addEventListener('pointerdown', off, true);
    window.addEventListener('keydown', off, true);
  }
}

/** Freeze the game and say the pad is gone. Any button on any pad carries on, and so does a key or a click. */
export function padLost(freeze: () => (() => void) | null): void {
  const thaw = freeze();
  // Between two scenes there is nothing to stop yet.
  if (!thaw) { requestAnimationFrame(() => padLost(freeze)); return; }
  const veil = h('div', { class: 'ui-layer theme-nautical pad-lost is-in ui-interactive', role: 'alertdialog', 'aria-label': 'Controller unplugged' },
    h('div', { class: 'glass pad-lost__card' }, h('h2', {}, 'Controller unplugged'), h('p', {}, 'The game is paused. Plug it back in and press any button, or press a key to carry on.')));
  audio.hold(true);
  uiRoot().append(veil);
  const resume = () => { giveBack(); veil.remove(); window.removeEventListener('keydown', key, true); audio.hold(false); thaw(); };
  const key = (e: KeyboardEvent) => { e.preventDefault(); e.stopImmediatePropagation(); device.key(); resume(); };
  const giveBack = openSheet({ step: 'pad.lost', el: veil, on: (e) => { if (e.down) resume(); } });
  veil.addEventListener('click', resume);
  window.addEventListener('keydown', key, true);
}

/** Call once, before the first scene starts. */
export function initGamepad(game: Phaser.Game): void {
  const line = new SoundLine(() => audio.unlock());
  initActions({ padLost: () => padLost(() => freezeGame(game)), padPressed: () => { void line.press(); } });
}
