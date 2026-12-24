// One quiet line of text over the dock that fades by itself.
import type Phaser from 'phaser';
import { h, mountSceneUi } from './UiOverlay';
import './dockLine.css';

const shown = new WeakMap<Phaser.Scene, { layer: HTMLElement; timer: Phaser.Time.TimerEvent }>();

export function showLine(scene: Phaser.Scene, text: string, sec: number): void {
  const old = shown.get(scene);
  if (old) { old.timer.remove(); old.layer.remove(); }
  const layer = mountSceneUi(scene, 'boathouse', 'dock-line-ui');
  layer.append(h('p', { class: 'dock-line', role: 'status' }, text));
  const timer = scene.time.delayedCall(sec * 1000, () => { layer.remove(); shown.delete(scene); });
  shown.set(scene, { layer, timer });
}
