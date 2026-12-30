// HTML/CSS "Liquid Glass" UI layer drawn over the Phaser canvas at the display's native DPI.
//
// #ui-root is kept exactly on top of the canvas (same CSS rect), whatever the window size, aspect
// ratio or OS display scaling. Inside it:
//   --k         canvas CSS width / 960 (so 1em tracks the canvas the way world units do)
//   --ui-scale  the UI Scale setting's factor (0.425 / 0.85 / 1.02 / 1.275), updated live
// and the root font-size is 16px × --k × --ui-scale, so every DOM control sized in em scales crisply
// (with a small floor so Mini stays readable, see glass.css).
//
// The root ignores the pointer; only cards and buttons take clicks, so canvas play passes through.
// Scenes mount their DOM with mountSceneUi(): it is removed on the scene's shutdown/destroy, hidden
// while the scene is paused or asleep (e.g. under the Fish Journal overlay), and fades with the camera.
import Phaser from 'phaser';
import { onUiScaleChange, uiScale } from '../uiScale';
import './glass.css';

export type GlassTheme = 'lake-dusk' | 'nautical' | 'boathouse' | 'ember';

const CANVAS_W = 960;
let root: HTMLElement | null = null;

/** The overlay root; created on first use. */
export function uiRoot(): HTMLElement {
  if (root) return root;
  root = document.getElementById('ui-root') ?? Object.assign(document.createElement('div'), { id: 'ui-root' });
  if (!root.isConnected) document.body.appendChild(root);
  root.style.setProperty('--ui-scale', String(uiScale()));
  onUiScaleChange((s) => root?.style.setProperty('--ui-scale', String(s)));
  // Phaser also listens on the window, so a press on a card or the pause scrim would reach the canvas
  // objects underneath it (e.g. pet a cat behind the menu). Releases still pass, so holds always end.
  for (const type of ['mousedown', 'touchstart']) root.addEventListener(type, (e) => e.stopPropagation(), { passive: true });
  return root;
}

/** Keep #ui-root glued to the game canvas. Call once after the game is created. */
export function initUiOverlay(game: Phaser.Game): void {
  const el = uiRoot();
  const sync = () => {
    const canvas = game.canvas;
    if (!canvas) return;
    const r = canvas.getBoundingClientRect();
    el.style.left = `${r.left}px`;
    el.style.top = `${r.top}px`;
    el.style.width = `${r.width}px`;
    el.style.height = `${r.height}px`;
    el.style.setProperty('--k', (r.width / CANVAS_W).toFixed(4));
  };
  const later = () => requestAnimationFrame(sync);
  const attach = () => {
    sync();
    new ResizeObserver(sync).observe(game.canvas);
    game.scale.on(Phaser.Scale.Events.RESIZE, later);
    window.addEventListener('resize', later);
    // Display scaling changes (e.g. dragging the window to a 150% monitor) move the canvas too.
    window.visualViewport?.addEventListener('resize', later);
  };
  if (game.isBooted) attach();
  else game.events.once(Phaser.Core.Events.READY, attach);
}

/**
 * Mount a scene's DOM layer. Returns the layer element; build into it freely.
 * The layer is removed automatically when the scene shuts down or is destroyed.
 */
export function mountSceneUi(scene: Phaser.Scene, theme: GlassTheme, className = ''): HTMLElement {
  const layer = document.createElement('div');
  layer.className = `ui-layer theme-${theme} ${className}`.trim();
  layer.dataset.scene = scene.scene.key;
  uiRoot().appendChild(layer);
  requestAnimationFrame(() => requestAnimationFrame(() => layer.classList.add('is-in')));

  const ev = Phaser.Scenes.Events;
  const hide = () => layer.classList.add('is-hidden');
  const show = () => layer.classList.remove('is-hidden');
  const fadeOut = () => layer.classList.add('is-out');
  const cam = scene.cameras.main;
  cam.on(Phaser.Cameras.Scene2D.Events.FADE_OUT_START, fadeOut);
  scene.events.on(ev.PAUSE, hide);
  scene.events.on(ev.SLEEP, hide);
  scene.events.on(ev.RESUME, show);
  scene.events.on(ev.WAKE, show);
  const unmount = () => {
    cam.off(Phaser.Cameras.Scene2D.Events.FADE_OUT_START, fadeOut);
    scene.events.off(ev.PAUSE, hide);
    scene.events.off(ev.SLEEP, hide);
    scene.events.off(ev.RESUME, show);
    scene.events.off(ev.WAKE, show);
    scene.events.off(ev.SHUTDOWN, unmount);
    scene.events.off(ev.DESTROY, unmount);
    // Never leave keyboard focus on a removed control (Enter would otherwise go nowhere useful).
    if (layer.contains(document.activeElement)) (document.activeElement as HTMLElement).blur();
    layer.remove();
  };
  scene.events.once(ev.SHUTDOWN, unmount);
  scene.events.once(ev.DESTROY, unmount);
  return layer;
}

type Child = Node | string | null | undefined | false;

/** Tiny element builder: h('div', { class: 'x' }, child, 'text'). Text is always set as text, never HTML. */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Record<string, string | boolean | undefined> = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === false) continue;
    if (k === 'class') el.className = String(v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children) if (c) el.append(c);
  return el;
}

/**
 * A glass button. Mouse clicks drop focus afterwards, so a later Space/Enter meant for the game
 * (drop the hook, serve a plate) never re-presses a DOM button; keyboard users keep their focus ring.
 */
export function glassButton(label: Child | Child[], onClick: () => void, opts: { variant?: 'primary' | 'glass' | 'danger' | 'icon'; class?: string; ariaLabel?: string } = {}): HTMLButtonElement {
  const variant = opts.variant ?? 'glass';
  const b = h('button', { type: 'button', class: `g-btn g-btn--${variant} ${opts.class ?? ''}`.trim(), 'aria-label': opts.ariaLabel });
  (Array.isArray(label) ? label : [label]).forEach((c) => { if (c) b.append(c); });
  b.addEventListener('click', (e) => {
    if (e.detail > 0) b.blur();
    onClick();
  });
  return b;
}

/** An on/off switch row (role="switch"). */
export function glassSwitch(label: string, get: () => boolean, set: (v: boolean) => void): HTMLButtonElement {
  const knob = h('span', { class: 'g-switch__track' }, h('span', { class: 'g-switch__knob' }));
  const b = h('button', { type: 'button', role: 'switch', class: 'g-switch' }, h('span', { class: 'g-switch__label' }, label), knob);
  const paint = () => b.setAttribute('aria-checked', String(get()));
  paint();
  b.addEventListener('click', (e) => {
    if (e.detail > 0) b.blur();
    set(!get());
    paint();
  });
  return b;
}

/** Keys a slider answers itself. Scenes use the arrows too, so they must not hear them. */
const SLIDER_KEYS = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'PageUp', 'PageDown'];

/** A row with a 0-100 slider and its number. `done` runs when the player lets go. */
export function glassSlider(label: string, value: number, step: number, set: (v: number) => void, done?: () => void): HTMLElement {
  const input = h('input', { type: 'range', class: 'g-slider__input ui-interactive', min: '0', max: '100', step: String(step), value: String(value), 'aria-label': label });
  const number = h('span', { class: 'g-slider__value', 'aria-hidden': 'true' });
  const paint = () => { number.textContent = input.value; input.style.setProperty('--at', `${input.value}%`); };
  paint();
  input.addEventListener('input', () => { set(Number(input.value)); paint(); });
  input.addEventListener('change', () => done?.());
  input.addEventListener('pointerup', () => input.blur());
  input.addEventListener('keydown', (e) => { if (SLIDER_KEYS.includes(e.code)) e.stopPropagation(); });
  return h('div', { class: 'g-row g-slider' }, h('span', { class: 'g-row__label' }, label), input, number);
}
