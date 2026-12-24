// The Full Bar up close.
import type Phaser from 'phaser';
import type { DrinkMix } from '../../systems/Bar';

export interface BarHandlers {
  /** The overlay closed, with the drink finished or not (it stays as it is). */
  closed(): void;
}

export class BarOverlay {
  open = false;
  constructor(_scene: Phaser.Scene, _on: BarHandlers) {}
  /** Open on a guest's drink. `guest` is their name. */
  show(_mix: DrinkMix, _guest: string): void { this.open = true; }
  close(): void { this.open = false; }
  /** Draw each frame. The scene runs the drink itself through SushiNight.update(). */
  update(_dt: number): void {}
  /** Keyboard, from the scene's onKey / onKeyUp. */
  key(_code: string, _down: boolean): void {}
}
