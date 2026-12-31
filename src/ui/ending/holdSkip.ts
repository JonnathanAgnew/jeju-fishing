// "Hold to skip" for the crossing and the credits. It shows up only when you touch something, so a quiet minute stays
// quiet, and one stray press never costs you the scene.
import type Phaser from 'phaser';
import { SKIP_HINT_SEC } from '../../config/endingData';
import { HoldToSkip } from '../../systems/Voyage';
import { h, mountSceneUi } from '../dom/UiOverlay';
import { onAction } from '../actions';
import { prompt, swap } from '../dom/prompts';
import './ending.css';

export class SkipHint {
  private hold = new HoldToSkip();
  /** The key or button of `skip` is down. */
  private held = false;
  private was = false;
  private pressed = false;
  private seen = 0;
  private layer: HTMLElement;

  constructor(scene: Phaser.Scene, private live: () => boolean) {
    this.layer = mountSceneUi(scene, 'nautical', 'skip-ui');
    this.layer.append(h('div', { class: 'skip-hint', 'aria-hidden': 'true' }, h('span', { class: 'skip-bar' }), swap(['Hold to skip'], ['Hold', prompt('far.crossing/skip', { key: '' }), 'to skip'])));
    // A key or button already down when the scene opens doesn't count until it's pressed again.
    onAction(scene, (e) => { if (e.id !== 'skip') return; this.held = e.down; this.seen = SKIP_HINT_SEC; });
    // Any other key shows how it's done, too.
    const touch = () => { this.seen = SKIP_HINT_SEC; };
    window.addEventListener('keydown', touch);
    scene.input.on('pointerdown', () => { this.pressed = true; this.seen = SKIP_HINT_SEC; });
    scene.input.on('pointerup', () => { this.pressed = false; });
    scene.input.on('pointerupoutside', () => { this.pressed = false; });
    const drop = () => { this.held = this.pressed = false; };
    window.addEventListener('blur', drop);
    scene.events.once('shutdown', () => { window.removeEventListener('blur', drop); window.removeEventListener('keydown', touch); });
  }

  /** Every frame. True once, when the hold is complete. */
  update(dt: number): boolean {
    const live = this.live(), down = live && (this.pressed || this.held), done = this.hold.step(dt, down);
    if (!live) this.held = this.pressed = false;
    // The key that paused the scene, or carried on, wasn't asking.
    this.seen = down ? SKIP_HINT_SEC : live && this.was ? this.seen - dt : 0;
    this.was = live;
    this.layer.classList.toggle('is-shown', live && this.seen > 0);
    this.layer.style.setProperty('--held', this.hold.progress.toFixed(3));
    return done;
  }
}
