// The Pier Sunset Restaurant in 2D Lite.
import Phaser from 'phaser';
import type { SushiLive } from './layout';

/** The 2D Lite set. Built inside the scene's captureArt() so the 3D set can take over all of it. */
export class SushiCounterArt {
  constructor(_scene: Phaser.Scene, _opts: { fullBar: boolean }) {}
  /** Sea, sun and lanterns move with dt. */
  update(_dt: number, _live: SushiLive): void {}
}
