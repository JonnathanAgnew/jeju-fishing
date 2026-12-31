// One lane and one queue for everything that pops up by itself. Toasts show one at a time, on the scene's clock.
import type Phaser from 'phaser';
import { h, mountSceneUi } from './UiOverlay';

export interface Toast {
  el: HTMLElement;
  holdMs: number;
  /** Runs as it comes up: its sound, and marking it as seen. */
  shown?(): void;
}

export function queueToast(scene: Phaser.Scene, t: Toast): void {
  const layer = mountSceneUi(scene, 'boathouse', 'toast-lane');
  layer.append(t.el);
  t.shown?.();
  scene.time.delayedCall(t.holdMs, () => layer.remove());
}

/** One plain line, such as "Saved". A new one replaces a plain line still up. */
export function laneNote(scene: Phaser.Scene, words: string): void {
  queueToast(scene, { el: h('div', { class: 'glass lane-note', role: 'status' }, words), holdMs: 2000 });
}
