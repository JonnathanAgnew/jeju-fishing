// UI Scale setting (Pause menu): Compact 85%, Normal 100%, Large 115%, Extra Large 130%.
// Persisted in localStorage and applied live: scenes subscribe with onUiScale() and re-lay out
// their HUD groups. Where a group would run off screen or into the play area at the chosen size,
// it is capped at the largest size that still fits (see fitScale).
import Phaser from 'phaser';

const KEY = 'jeju-fishing-ui-scale-v1';

export const UI_SCALES = [
  { label: 'Compact', value: 0.85 },
  { label: 'Normal', value: 1 },
  { label: 'Large', value: 1.15 },
  { label: 'Extra large', value: 1.3 },
] as const;

const events = new Phaser.Events.EventEmitter();
let index = 1;
try {
  const raw = localStorage.getItem(KEY);
  const v = raw === null ? NaN : Number(raw);
  if (Number.isInteger(v) && v >= 0 && v < UI_SCALES.length) index = v;
} catch { /* default */ }

export function uiScaleIndex(): number { return index; }
export function uiScale(): number { return UI_SCALES[index].value; }
export function uiScaleLabel(): string { return `${UI_SCALES[index].label} ${Math.round(uiScale() * 100)}%`; }

export function setUiScaleIndex(i: number): void {
  index = ((i % UI_SCALES.length) + UI_SCALES.length) % UI_SCALES.length;
  try { localStorage.setItem(KEY, String(index)); } catch { /* ignore */ }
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
