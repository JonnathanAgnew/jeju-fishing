// Photo Mode is one key away in nearly every scene and nothing on screen says so, so one line does, once on each device.
import type Phaser from 'phaser';
import { readPref, writePref } from '../../state/SaveSystem';
import { allowsPhotos } from '../../systems/PhotoFrame';
import { sheetOpen } from '../actions';
import { prompt } from '../dom/prompts';
import { queueToast } from '../dom/toastLane';
import { h } from '../dom/UiOverlay';
import { isChanging } from '../widgets';
import './photoHint.css';

const KEY = 'jeju-fishing-photo-hint';
const HOLD_MS = 5000;

/** The player knows about Photo Mode: they were told, or have opened it. */
export const photosKnown = (): void => { if (!readPref(KEY)) writePref(KEY, 'known'); };

/** Say it, unless this device has heard it. Call it at a calm moment; it stays quiet where Photo Mode can't open. */
export function photoHint(scene: Phaser.Scene): void {
  if (readPref(KEY) || !scene.sys.isActive() || !allowsPhotos(scene.scene.key) || isChanging(scene) || sheetOpen()) return;
  queueToast(scene, {
    el: h('div', { class: 'toast lane-note photo-hint', role: 'status' }, 'Photo Mode opens almost anywhere: ', prompt('fishing.sea/photo', { read: true })),
    holdMs: HOLD_MS, shown: photosKnown,
  });
}
