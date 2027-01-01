// One lane and one queue for everything that pops up by itself: awards, trophies, unlocks and plain notes. Toasts show one at a time,
// on the scene's clock, where nothing they cover can be pressed or has to be read (src/config/toastData.ts). With no such place, or
// with a sheet open, they wait.
import Phaser from 'phaser';
import { GAME_WIDTH } from '../../config/gameConfig';
import { ANY_SCENE, type Band, LANES, NEVER_COVER, RATHER_NOT, TOAST } from '../../config/toastData';
import { h, mountSceneUi, uiRoot } from './UiOverlay';
import './toastLane.css';

export interface Toast {
  el: HTMLElement;
  holdMs: number;
  /** Runs as it comes up: its sound, and marking it as seen. */
  shown?(): void;
}
interface Entry extends Toast { note: boolean; waited: number }
interface Box { left: number; top: number; right: number; bottom: number }
/** `hung`: from the band's upper edge, not in its middle. */
type Spot = Band & { hung?: boolean };
interface InTheWay { never: Box[]; rather: Box[] }

const lanes = new WeakMap<Phaser.Scene, ToastLane>();
const visible = (el: Element) => el.checkVisibility({ opacityProperty: true, visibilityProperty: true });
/** A sheet is open from its first frame, though its layer is still fading in and can't be seen yet. */
const open = (el: Element) => el.checkVisibility({ visibilityProperty: true });
const meet = (a: Box, b: Box) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
/** Two boxes that only touch, or meet by a rounding error, don't cover each other. */
const TOUCH = 0.5;

class ToastLane {
  private layer: HTMLElement;
  private queue: Entry[] = [];
  private up: Entry | null = null;
  private timer: Phaser.Time.TimerEvent | null = null;
  private look: Phaser.Time.TimerEvent;
  private plan;
  private leaving = false;
  /** Which of the places to stand is in use. */
  private at = 0;

  constructor(private scene: Phaser.Scene) {
    this.plan = LANES[scene.scene.key] ?? ANY_SCENE;
    this.layer = mountSceneUi(scene, this.plan.theme, 'toast-lane');
    this.look = scene.time.addEvent({ delay: TOAST.lookMs, loop: true, callback: () => this.tick() });
    scene.events.on(Phaser.Scenes.Events.POST_UPDATE, this.settle, this);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      scene.events.off(Phaser.Scenes.Events.POST_UPDATE, this.settle, this);
      this.queue.length = 0;
      this.look.remove();
      this.timer?.remove();
      this.layer.remove();
      lanes.delete(scene);
    });
  }

  add(t: Toast, note = false): void {
    const entry: Entry = { el: t.el, holdMs: t.holdMs, shown: () => t.shown?.(), note, waited: 0 };
    if (!note) this.queue.push(entry);
    else {
      this.queue = this.queue.filter((q) => !q.note);
      this.queue.unshift(entry);
      if (this.up?.note) this.drop();
    }
    this.next();
  }

  /** Take down the plain line, up or waiting: what it said no longer holds. */
  hush(): void {
    this.queue = this.queue.filter((q) => !q.note);
    if (this.up?.note) { this.drop(); this.next(); }
  }

  private next(): void {
    const t = this.queue[0];
    if (this.up || !t || this.scene.sys.settings.status !== Phaser.Scenes.RUNNING || this.scene.cameras.main.fadeEffect.isRunning) return;
    this.layer.append(t.el);
    if (!this.place(t.el)) { t.el.remove(); return; }
    this.queue.shift();
    this.up = t;
    this.leaving = false;
    this.timer = this.scene.time.delayedCall(t.holdMs, () => {
      this.leaving = true;
      t.el.classList.add('is-leaving');
      this.timer = this.scene.time.delayedCall(TOAST.leaveMs, () => { this.drop(); this.next(); });
    });
    t.shown?.();
  }

  private drop(): void {
    this.timer?.remove();
    this.timer = null;
    this.up?.el.remove();
    this.up = null;
  }

  private tick(): void {
    const t = this.queue[0];
    if (this.up || !t) return;
    if (t.note && (t.waited += TOAST.lookMs) > TOAST.noteStaleMs) this.queue.shift();
    this.next();
  }

  /**
   * Every frame, move the toast that's up out of the way of anything new, or hide it and stop its clock until there's room. After the
   * scene's own update: the cat's button walks with him, and the window and the UI Scale can change in a frame no time passes in.
   */
  private settle(): void {
    if (!this.up || this.leaving) return;
    const room = this.place(this.up.el);
    this.up.el.classList.toggle('is-waiting', !room);
    if (this.timer) this.timer.paused = !room;
  }

  /** Stand `el` where it covers nothing. False when there is no such place. A toast already standing somewhere good stays there. */
  private place(el: HTMLElement): boolean {
    const root = uiRoot();
    if ([...root.querySelectorAll('[role="dialog"], [role="alertdialog"]')].some(open)) return false;
    const slot = [...root.querySelectorAll('.toast-slot')].find(visible) ?? null;
    const boxes = (selector: string) => [...root.querySelectorAll(selector)]
      .filter((o) => !this.layer.contains(o) && !o.contains(slot) && visible(o)).map((o) => o.getBoundingClientRect()).filter((r) => r.width > 1 && r.height > 1);
    const never = boxes(NEVER_COVER), way: InTheWay = { never, rather: [...never, ...boxes(RATHER_NOT)] };
    const spots = [...this.slotSpots(slot), ...this.plan.bands];
    if (this.up && this.at < spots.length && this.stands(el, spots[this.at], way.never)) return true;
    for (const avoid of [way.rather, way.never]) {
      for (const [i, spot] of spots.entries()) if (this.stands(el, spot, avoid)) { this.at = i; return true; }
    }
    return false;
  }

  /** The Harbor keeps a gap open for toasts in its header. One that is too tall for it may hang out under it. */
  private slotSpots(slot: Element | null): Spot[] {
    const frame = uiRoot().getBoundingClientRect(), k = frame.width / GAME_WIDTH, s = slot?.getBoundingClientRect();
    if (!s || s.width < 1) return [];
    const spot = { x: ((s.left + s.right) / 2 - frame.left) / k, y: ((s.top + s.bottom) / 2 - frame.top) / k, w: s.width / k, h: s.height / k };
    return [spot, { ...spot, y: spot.y + TOAST.slotDrop / 2, h: spot.h + TOAST.slotDrop, hung: true }];
  }

  /** True when `el` stands on `s` whole and covers nothing in `avoid`. */
  private stands(el: HTMLElement, s: Spot, avoid: Box[]): boolean {
    const frame = uiRoot().getBoundingClientRect(), k = frame.width / GAME_WIDTH, top = s.y - s.h / 2;
    if (!this.fits(el, s, k)) return false;
    const w = el.offsetWidth / 2 - TOUCH, high = el.offsetHeight / 2 - TOUCH;
    const x = frame.left + s.x * k, y = frame.top + (s.hung ? top * k + el.offsetHeight / 2 : s.y * k);
    return !avoid.some((o) => meet({ left: x - w, right: x + w, top: y - high, bottom: y + high }, o));
  }

  private last = { el: null as HTMLElement | null, key: '', fits: false };
  /** Put `el` on `s` in the largest type that fits there. World units, so CSS keeps it in place. Measured once for each spot and size, as this is asked every frame. */
  private fits(el: HTMLElement, s: Spot, k: number): boolean {
    const key = [s.x, s.y, s.w, s.h, s.hung, k, uiRoot().style.getPropertyValue('--ui-scale')].join();
    if (this.last.el === el && this.last.key === key) return this.last.fits;
    const { style, classList } = this.layer;
    style.setProperty('--x', s.x.toFixed(2));
    style.setProperty('--y', (s.hung ? s.y - s.h / 2 : s.y).toFixed(2));
    style.setProperty('--w', s.w.toFixed(2));
    classList.toggle('is-hung', Boolean(s.hung));
    const fits = TOAST.fits.some(([fit, label]) => {
      style.setProperty('--fit', String(fit));
      classList.toggle('is-brief', !label);
      return el.offsetHeight <= s.h * k + TOUCH && el.offsetWidth <= s.w * k + TOUCH && el.scrollWidth <= el.clientWidth;
    });
    this.last = { el, key, fits };
    return fits;
  }
}

function laneOf(scene: Phaser.Scene): ToastLane {
  let lane = lanes.get(scene);
  if (!lane) lanes.set(scene, lane = new ToastLane(scene));
  return lane;
}

export function queueToast(scene: Phaser.Scene, t: Toast): void {
  // A scene still inside create() isn't running yet, and may ask all the same.
  if (scene.sys.settings.status < Phaser.Scenes.SHUTDOWN) laneOf(scene).add(t);
}

/** 'warn' for a mistake, 'good' for a small win. */
export type Tone = 'info' | 'warn' | 'good';
export const lineToast = (tone: Tone, ...words: (Node | string)[]): HTMLElement => h('p', { class: 'toast lane-note', role: 'status', 'data-tone': tone }, ...words);

/** One plain line, such as "Saved". It goes ahead of what's waiting, and replaces a plain line still up. */
export function laneNote(scene: Phaser.Scene, words: string, holdMs: number = TOAST.noteMs, tone: Tone = 'info'): void {
  if (scene.sys.settings.status < Phaser.Scenes.SHUTDOWN) laneOf(scene).add({ el: lineToast(tone, words), holdMs }, true);
}

export function hushNote(scene: Phaser.Scene): void { lanes.get(scene)?.hush(); }
