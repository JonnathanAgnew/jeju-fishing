// UI Scale setting (Pause menu): Mini 50%, Normal 100%, Large 120%, Extra large 150%.
// The percentages are relative to Normal; uiScale() returns the raw layout factor (Normal = 0.85).
// Persisted in localStorage and applied live: scenes subscribe with onUiScale() and re-lay out
// their HUD groups. Where a group would run off screen or into the play area at the chosen size,
// it is capped at the largest size that still fits (see fitScale).
import Phaser from 'phaser';

// v3 (v0.8): the old Compact 85% is the new Normal 100%, and Mini 50% was added. Both keys store an index.
const KEY = 'jeju-fishing-ui-scale-v3';
const KEY_V2 = 'jeju-fishing-ui-scale-v2';
/** v2 index (Compact, Normal, Large, Extra large) to v3 index. */
const FROM_V2 = [1, 2, 2, 3];

export const UI_SCALES = [
  { label: 'Mini', value: 0.425 },
  { label: 'Normal', value: 0.85 },
  { label: 'Large', value: 1.02 },
  { label: 'Extra large', value: 1.275 },
] as const;

const events = new Phaser.Events.EventEmitter();
const NORMAL = 1;
let index = NORMAL;
try {
  const raw = localStorage.getItem(KEY);
  const old = localStorage.getItem(KEY_V2);
  const v = raw !== null ? Number(raw) : old !== null ? FROM_V2[Number(old)] : NORMAL;
  if (UI_SCALES[v]) index = v;
} catch { /* default */ }

export function uiScaleIndex(): number { return index; }
export function uiScale(): number { return UI_SCALES[index].value; }
export function uiScaleLabel(): string { return `${UI_SCALES[index].label} ${Math.round((uiScale() / UI_SCALES[NORMAL].value) * 100)}%`; }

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

/** Global listener (not tied to a scene), e.g. the HTML overlay's --ui-scale. Returns an unsubscribe. */
export function onUiScaleChange(fn: (s: number) => void): () => void {
  events.on('change', fn);
  return () => { events.off('change', fn); };
}
