// One vocabulary for every control. Scenes say which step of controlsData.ts they are in and hear actions ('cast', 'lid'), never
// keys or buttons. Sheets that open over a scene take the controls for themselves with openSheet() until they close.
import type Phaser from 'phaser';
import { RUMBLE, STEPS, type ActionId, type PadStick, type Rumble, type StepId } from '../config/controlsData';
import { ActiveDevice, type Device } from '../systems/ActiveDevice';
import { PadReader, PadRouter, readPads, vibrate, type Vec } from '../systems/GamepadInput';
import { focusDir, FocusRing } from './dom/focus';
import { rumbleOn } from './padPrefs';

export interface ActionEvent {
  id: ActionId;
  down: boolean;
  device: Device;
  /** Which of an `indexed` action's keys it was, from 0. */
  index: number;
  /** Ctrl, Cmd or Alt was down too, so the press may be meant for the browser. */
  mod?: boolean;
  /** Held down long enough to press again. Only actions marked `repeat` do. */
  repeat: boolean;
  /** Shift was down with the key. */
  shift?: boolean;
  /** When it happened, on the performance.now() clock in ms. */
  stamp: number;
  /** Keep the browser from acting on the key as well, such as clicking the focused button. */
  prevent(): void;
}
type Heard = (e: ActionEvent) => void;

interface SceneControls { step: () => StepId | null; heard: Set<Heard>; held: Set<ActionId> }
export interface SheetOptions {
  step: StepId | (() => StepId);
  /** Where the focus ring stays while the sheet is open. */
  el: HTMLElement;
  on: Heard;
  /** Nothing else on the page hears a key while it's open, not even plain listeners. */
  exclusive?: boolean;
  /** The scene it belongs to. While that one is paused for another on top of it, such as the Fish Journal, the sheet is out of play. */
  scene?: Phaser.Scene;
}
interface Sheet extends SheetOptions {
  from: HTMLElement | null;
  /** What the frozen game let go of while an exclusive sheet was open, for when it closes. */
  late: (() => void)[];
}

const scenes = new Map<Phaser.Scene, SceneControls>();
const sheets: Sheet[] = [];
/** Runs ahead of the step's own actions; true uses the action up. */
const firsts = new Set<(e: ActionEvent) => boolean>();
export const device = new ActiveDevice();
const reader = new PadReader();
const router = new PadRouter<StepId>(STEPS);
const ring = new FocusRing();
/** Where each held key or button was sent, so its release goes to the same place. */
const heldKeys = new Map<string, { id: ActionId; to: Heard }>();
/** Every key that is physically down, bound to something or not. */
const keysDown = new Set<string>();
const heldPad = new Map<ActionId, Heard>();
let lost: (() => void) | null = null;
let pressed: (() => void) | null = null;
let ringScene: Phaser.Scene | null = null;

function controlsOf(scene: Phaser.Scene): SceneControls {
  let c = scenes.get(scene);
  if (!c) {
    scenes.set(scene, (c = { step: () => null, heard: new Set(), held: new Set() }));
    scene.events.once('shutdown', () => { scenes.delete(scene); if (ringScene === scene) ringScene = null; });
  }
  return c;
}

/** Say which step the scene is in. Asked again at every press, so it can depend on anything. Null while it takes no input. */
export function setSteps(scene: Phaser.Scene, step: () => StepId | null): void { controlsOf(scene).step = step; }

/** Hear the scene's actions, pressed and let go, for as long as it runs. */
export function onAction(scene: Phaser.Scene, fn: Heard): void { controlsOf(scene).heard.add(fn); }

/** Is this action's key or button down right now? */
export const isHeld = (scene: Phaser.Scene, id: ActionId): boolean => scenes.get(scene)?.held.has(id) ?? false;

/** The step a scene is in, whatever sheets are open over it. */
export const stepOf = (scene: Phaser.Scene): StepId | null => scenes.get(scene)?.step() ?? null;

/** Is any key at all down? For a button that takes focus by itself: a key still down would repeat and press it. */
export const anyKeyDown = (): boolean => keysDown.size > 0;

const binds = (step: StepId | null, input: PadStick | 'RT' | 'LT'): boolean => !!step && STEPS[step].actions.some((a) => a.pad?.includes(input));
const NONE: Vec = { x: 0, y: 0 };

/** A stick of the pad, 0 while the scene's step doesn't use it or a sheet is open. Sheets pass null to read it for themselves. */
export function padStick(scene: Phaser.Scene | null, s: PadStick): Vec {
  if (device.now !== 'pad') return NONE;
  if (!scene) return binds(topStep(), s) ? reader.stick(s) : NONE;
  return !topSheet() && scene.sys.isActive() && binds(stepOf(scene), s) ? reader.stick(s) : NONE;
}
/** How far a trigger is pulled, 0 to 1. */
export const padTrigger = (t: 'LT' | 'RT'): number => (device.now === 'pad' ? reader.trigger(t) : 0);

/** Shake the pad in the player's hands, if they are holding one and left rumble on. */
export function rumble(kind: Rumble): void { if (device.now === 'pad' && reader.active !== null && rumbleOn()) vibrate(reader.active, RUMBLE[kind]); }

/** Take the controls for a sheet, on top of any other. Returns the function that gives them back and puts the focus ring where it was. */
export function openSheet(o: SheetOptions): () => void {
  const at = document.activeElement, sheet: Sheet = { ...o, from: at instanceof HTMLElement && at !== document.body ? at : null, late: [] };
  sheets.push(sheet);
  ring.forget();
  return () => {
    const i = sheets.indexOf(sheet);
    if (i < 0) return;
    sheets.splice(i, 1);
    ring.forget();
    if (device.now === 'pad' && sheet.from?.isConnected) ring.to(sheet.from);
    for (const up of sheet.late) up();
  };
}
const topSheet = (): Sheet | undefined => sheets.filter((s) => !s.scene || s.scene.sys.isActive()).pop();
export const sheetOpen = (): boolean => !!topSheet();
const topStep = (): StepId | null => { const s = topSheet(); return s ? (typeof s.step === 'function' ? s.step() : s.step) : null; };

/** Hear every action before anyone else, such as Photo Mode's. Return true to use it up. */
export function beforeActions(fn: (e: ActionEvent) => boolean): () => void { firsts.add(fn); return () => { firsts.delete(fn); }; }

/** Where a press goes now: the open sheet, or each running scene. */
function targets(): { step: StepId; to: Heard; within: () => HTMLElement | null; scene: Phaser.Scene | null }[] {
  const sheet = topSheet();
  if (sheet) return [{ step: topStep()!, to: sheet.on, within: () => sheet.el, scene: null }];
  return [...scenes].flatMap(([scene, c]) => {
    const step = scene.sys.isActive() ? c.step() : null;
    if (!step) return [];
    const to = (e: ActionEvent) => {
      if (e.down) c.held.add(e.id); else c.held.delete(e.id);
      for (const fn of [...c.heard]) fn(e);
    };
    return [{ step, to, within: () => document.getElementById('ui-root'), scene }];
  });
}

/** What the keys and buttons do at this moment, and where the focus ring may go. For scripts/verify-parity.mjs. */
export function controlsNow(): { step: StepId; ring: boolean; within: HTMLElement | null } | null {
  const [t] = targets();
  return t ? { step: t.step, ring: !!STEPS[t.step].focus, within: t.within() } : null;
}

/** Is this key press meant for a text field? */
export const isTyping = (t: EventTarget | null): boolean => t instanceof HTMLTextAreaElement || (t instanceof HTMLInputElement && !/^(range|checkbox|radio|button)$/.test(t.type)) || (t instanceof HTMLElement && t.isContentEditable);

// ---------- keyboard ----------

function keyDown(e: KeyboardEvent): void {
  device.key();
  keysDown.add(e.code);
  if (isTyping(e.target)) return;
  const all = targets();
  if (!e.repeat && all.length && e.code === 'Space') e.preventDefault();
  const plain = !e.ctrlKey && !e.metaKey && !e.altKey;
  for (const { step, to } of all) {
    const at = document.activeElement;
    const acts = STEPS[step].actions, b = acts.find((a) => a.chars?.includes(e.key)) ?? acts.find((a) => a.keys?.includes(e.code));
    if (e.repeat && !(b?.repeat && heldKeys.get(e.code)?.id === b.id)) continue;
    // preventDefault() above takes Space away from the focused button, so a menu gives it back.
    if ((!b || b.alias === 'choose') && e.code === 'Space' && STEPS[step].focus && at instanceof HTMLButtonElement) {
      if (!first({ id: 'choose', down: true, device: 'keys', index: 0, repeat: false, stamp: e.timeStamp, prevent: () => e.preventDefault() })) at.click();
      continue;
    }
    if (!b || (b.id === 'photo' && !plain)) continue;
    const id = b.id as ActionId;
    const ev: ActionEvent = { id, down: true, device: 'keys', index: Math.max(0, b.keys?.indexOf(e.code) ?? 0), mod: !plain, repeat: e.repeat, shift: e.shiftKey, stamp: e.timeStamp, prevent: () => e.preventDefault() };
    if (e.repeat) { to(ev); continue; }
    if (first(ev)) return;
    heldKeys.set(e.code, { id, to });
    to(ev);
  }
}

function keyUp(e: KeyboardEvent): void {
  const h = heldKeys.get(e.code);
  keysDown.delete(e.code);
  heldKeys.delete(e.code);
  // Another key for the same thing is still down.
  if (h && ![...heldKeys.values()].some((o) => o.id === h.id && o.to === h.to)) letGo(h.to, { id: h.id, down: false, device: 'keys', index: 0, repeat: false, stamp: e.timeStamp, prevent: () => e.preventDefault() });
}

const first = (e: ActionEvent): boolean => [...firsts].some((fn) => fn(e));

/** A release goes where its press went. The game under an exclusive sheet hears it once the sheet is closed. */
function letGo(to: Heard, e: ActionEvent): void {
  const i = sheets.findIndex((s) => s.exclusive);
  if (i >= 0 && !sheets.slice(i).some((s) => s.on === to)) sheets[i].late.push(() => to(e));
  else to(e);
}

/** Let go of everything, as when the window loses the keyboard or the pad is unplugged. */
function releaseAll(which: Device): void {
  const up = (id: ActionId, to: Heard) => letGo(to, { id, down: false, device: which, index: 0, repeat: false, stamp: performance.now(), prevent: () => undefined });
  if (which === 'keys') { const was = [...heldKeys.values()]; heldKeys.clear(); for (const h of was) up(h.id, h.to); return; }
  router.releaseAll();
  const was = [...heldPad]; heldPad.clear();
  for (const [id, to] of was) up(id, to);
}

// ---------- gamepad ----------

/** One look at the pads. `now` is in ms. */
export function pollPads(now = performance.now(), pads = readPads()): void {
  const mine = device.now === 'pad', f = reader.poll(pads, now / 1000);
  if (f.lost && mine) { releaseAll('pad'); lost?.(); return; }
  if (f.touched) device.pad();
  if (f.edges.some((e) => e.down && !e.repeat)) pressed?.();
  const say = (list: ReturnType<typeof router.tick>) => { for (const a of list) send(a, now); };
  for (const e of f.edges) say(router.edge(e, targets()[0]?.step ?? 'pad.lost', now / 1000));
  const step = targets()[0]?.step;
  if (step) say(router.tick(step, now / 1000));
  if (device.now === 'pad') keepRing();
}

function send(a: { id: ActionId; step: StepId; down: boolean; repeat: boolean }, now: number): void {
  const ev: ActionEvent = { ...a, device: 'pad', index: 0, stamp: now, prevent: () => undefined };
  if (!a.down) { const to = heldPad.get(a.id); heldPad.delete(a.id); if (to) letGo(to, ev); return; }
  if (first(ev)) return;
  const [t] = targets();
  if (!t || t.step !== a.step) return;
  const dir = focusDir(a.id), within = t.within();
  if (dir) { if (within) ring.move(within, dir); return; }
  if (a.id === 'choose') { if (within) ring.settle(within)?.click(); return; }
  heldPad.set(a.id, t.to);
  t.to(ev);
}

/** In a menu, the pad always has a control to press. */
function keepRing(): void {
  const [t] = targets();
  if (!t || !STEPS[t.step].focus) return;
  if (t.scene && t.scene !== ringScene) { ringScene = t.scene; ring.forget(); }
  const within = t.within();
  if (within) ring.settle(within);
}

/** Listen to the keyboard, the mouse and every gamepad. Call once, before the first scene starts. */
export function initActions(on: { padLost(): void; padPressed(): void }): void {
  ({ padLost: lost, padPressed: pressed } = on);
  const alone = (hear: (e: KeyboardEvent) => void) => (e: KeyboardEvent) => {
    const sheet = topSheet();
    // A box being typed in inside the sheet hears its own keys.
    if (!sheet?.exclusive || (isTyping(e.target) && sheet.el.contains(e.target as Node))) return;
    hear(e);
    e.stopImmediatePropagation();
  };
  window.addEventListener('keydown', alone(keyDown), true);
  window.addEventListener('keyup', alone(keyUp), true);
  window.addEventListener('keydown', keyDown);
  window.addEventListener('keyup', keyUp);
  // Scenes that hold something decide for themselves what losing the window means, so no release is sent.
  window.addEventListener('blur', () => { heldKeys.clear(); keysDown.clear(); for (const c of scenes.values()) c.held.clear(); });
  /** The hand moved to the mouse. A ring left behind would take the next Space or Enter. */
  const toMouse = (swap: () => void) => {
    const was = device.now, at = document.activeElement;
    swap();
    if (was === 'pad' && device.now === 'keys' && at instanceof HTMLButtonElement) at.blur();
  };
  window.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') toMouse(() => device.mouse(e.movementX, e.movementY)); }, true);
  window.addEventListener('pointerdown', () => toMouse(() => device.key()), true);
  device.onChange((d) => document.documentElement.classList.toggle('pad-mode', d === 'pad'));
  const loop = () => { pollPads(); requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
}
