// "Hold to skip" for the crossing and the credits. It shows up only when you touch something, so a quiet minute stays
// quiet, and one stray press never costs you the scene.
import type Phaser from 'phaser';
import { SKIP_HINT_SEC } from '../../config/endingData';
import { HoldToSkip } from '../../systems/Voyage';
import { h, mountSceneUi } from '../dom/UiOverlay';
import { onKey, onKeyUp } from '../widgets';
import './ending.css';

/** The keys that press a button, and that skip when held. */
export const PRESS_KEYS: ReadonlySet<string> = new Set(['Space', 'Enter', 'NumpadEnter']);

export class SkipHint {
  private hold = new HoldToSkip();
  private keys = new Set<string>();
  private pressed = false;
  private seen = 0;
  private layer: HTMLElement;

  constructor(scene: Phaser.Scene, private live: () => boolean) {
    this.layer = mountSceneUi(scene, 'nautical', 'skip-ui');
    this.layer.append(h('div', { class: 'skip-hint', 'aria-hidden': 'true' }, h('span', { class: 'skip-bar' }), h('span', {}, 'Hold to skip')));
    // A key or button already down when the scene opens doesn't count until it's pressed again.
    onKey(scene, (e) => { if (e.code !== 'Escape' && e.code !== 'KeyP') this.seen = SKIP_HINT_SEC; if (PRESS_KEYS.has(e.code)) this.keys.add(e.code); });
    onKeyUp(scene, (e) => { this.keys.delete(e.code); });
    scene.input.on('pointerdown', () => { this.pressed = true; this.seen = SKIP_HINT_SEC; });
    scene.input.on('pointerup', () => { this.pressed = false; });
    scene.input.on('pointerupoutside', () => { this.pressed = false; });
    const drop = () => { this.keys.clear(); this.pressed = false; };
    window.addEventListener('blur', drop);
    scene.events.once('shutdown', () => window.removeEventListener('blur', drop));
  }

  /** Every frame. True once, when the hold is complete. */
  update(dt: number): boolean {
    const live = this.live(), down = live && (this.pressed || this.keys.size > 0), done = this.hold.step(dt, down);
    if (!live) { this.keys.clear(); this.pressed = false; }
    this.seen = down ? SKIP_HINT_SEC : this.seen - dt;
    this.layer.classList.toggle('is-shown', live && this.seen > 0);
    this.layer.style.setProperty('--held', this.hold.progress.toFixed(3));
    return done;
  }
}
