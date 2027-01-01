// UI Scale setting (Pause menu and title): Mini 50%, Normal 100% and Large. uiScale() returns the layout factor.
// Persisted on this device and applied live: scenes subscribe with onUiScale() and re-lay out
// their HUD groups. Where a group would run off screen or into the play area at the chosen size,
// it is capped at the largest size that still fits (see fitScale).
import Phaser from 'phaser';
import { readPref, writePref } from '../state/SaveSystem';

/** Each key stores an index into the sizes of its time. */
const KEY = 'jeju-fishing-ui-scale-v4';
/** v3 was Mini 0.425, Normal 0.85, Large 1.02, Extra large 1.275. Whoever chose a size keeps it, or the nearest there is. */
const FROM_V3 = [0, 2, 2, 2];
/** v2 (Compact 0.85, Normal, Large, Extra large) had nothing smaller than today's Large. */
const FROM_V2 = [2, 2, 2, 2];

export const UI_SCALES = [
  { label: 'Mini 50%', value: 0.425 },
  { label: 'Normal 100%', value: 0.6375 },
  { label: 'Large', value: 0.85 },
] as const;
const NORMAL = 1;

/** The size to start with: the one chosen on this device, by whichever version, or Normal. */
export function savedScale(read: (key: string) => string | null): number {
  const now = read(KEY), v3 = read('jeju-fishing-ui-scale-v3'), v2 = read('jeju-fishing-ui-scale-v2');
  const i = now !== null ? Number(now) : v3 !== null ? FROM_V3[Number(v3)] : v2 !== null ? FROM_V2[Number(v2)] : NORMAL;
  return UI_SCALES[i] ? i : NORMAL;
}

const events = new Phaser.Events.EventEmitter();
let index = savedScale(readPref);

export function uiScaleIndex(): number { return index; }
export function uiScale(): number { return UI_SCALES[index].value; }
export function uiScaleLabel(): string { return UI_SCALES[index].label; }

export function setUiScaleIndex(i: number): void {
  index = ((i % UI_SCALES.length) + UI_SCALES.length) % UI_SCALES.length;
  writePref(KEY, String(index));
  events.emit('change', uiScale());
}

/** Call fn now and whenever the setting changes, until the scene shuts down. */
export function onUiScale(scene: Phaser.Scene, fn: (s: number) => void): void {
  fn(uiScale());
  events.on('change', fn);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => events.off('change', fn));
}

/** The chosen scale, capped so a group of base size (w, h) fits in (maxW, maxH). */
export function fitScale(s: number, w: number, h: number, maxW: number, maxH = Infinity): number {
  return Math.min(s, maxW / w, maxH / h);
}

/** Global listener (not tied to a scene), e.g. the HTML overlay's --ui-scale. Returns an unsubscribe. */
export function onUiScaleChange(fn: (s: number) => void): () => void {
  events.on('change', fn);
  return () => { events.off('change', fn); };
}
