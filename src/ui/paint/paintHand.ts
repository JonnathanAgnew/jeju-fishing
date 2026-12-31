// The hand that paints, at the Surfboard Shop and the truck's and the boat's studios: it turns the pointer, the keys and the
// gamepad into strokes, and lays them on whatever is being painted. What the strokes do there is the target's business.
import Phaser from 'phaser';
import { PAD, type ActionId } from '../../config/controlsData';
import { HAND, LIGHT_PULL, SPRAY } from '../../config/surfboardData';
import { RENDER_ZOOM } from '../../config/gameConfig';
import { device, padStick, padTrigger, type ActionEvent } from '../actions';

export interface Pt { x: number; y: number }
/** What is being painted. Every point is in its own pixels. */
export interface PaintTarget {
  local(x: number, y: number): Pt;
  over(p: Pt): boolean;
  begin(): void;
  /** How hard the brush is pressed from here on, 0 to 1. */
  flow(k: number): void;
  drag(ax: number, ay: number, bx: number, by: number, r: number): void;
  mist(ax: number, ay: number, bx: number, by: number, r: number, n: number): void;
}
export interface HandOptions {
  target: PaintTarget;
  /** Where the hand starts when the keys or the stick move it, and how far it may go. */
  home: Pt;
  bounds: { x0: number; x1: number; y0: number; y1: number };
  live(): boolean;
  /** Something else at this point takes the press. */
  taken?(p: Pt): boolean;
}
/** What is in the hand. `press` replaces dragging, for stamps. */
export interface Held { r: number; spray: boolean; press: ((p: Pt) => void) | null }

const DIRS: Partial<Record<ActionId, [number, number]>> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

export class PaintHand {
  at: Pt;
  down = false;
  /** The pointer is over the canvas and not over a button. */
  hover = false;
  /** Something other than the pointer moves the hand. */
  keys = false;
  private held = new Set<ActionId>();
  /** The paint button is down. */
  private pressing = false;
  /** ...and it is a trigger, which can be pulled more or less. */
  private trigger = false;
  private force = 1;
  private queue: (Pt & { lift?: boolean; force: number })[] = [];
  private prev: Pt | null = null;

  constructor(private scene: Phaser.Scene, private o: HandOptions) {
    this.at = { ...o.home };
    const canvas = scene.game.canvas;
    const pos = (e: PointerEvent): Pt => {
      const r = canvas.getBoundingClientRect();
      return { x: ((e.clientX - r.left) / r.width) * (canvas.width / RENDER_ZOOM), y: ((e.clientY - r.top) / r.height) * (canvas.height / RENDER_ZOOM) };
    };
    const release = () => { this.down = false; };
    const letGo = () => { release(); this.dropKeys(); };
    const downOn = (e: PointerEvent) => {
      if (!scene.sys.isActive() || (e.pointerType === 'mouse' && e.button !== 0)) return;
      const p = pos(e);
      this.at = p; this.hover = true; this.keys = false;
      if (!o.live() || o.taken?.(p)) return;
      this.down = true;
      this.queue.push({ ...p, lift: true, force: 1 });
    };
    const move = (e: PointerEvent) => {
      this.hover = e.target === canvas || this.down;
      if (this.keys && !this.down && (device.now === 'pad' || !(e.movementX || e.movementY))) return;
      this.keys = false;
      this.at = pos(e);
      if (this.down) this.queue.push({ ...this.at, force: 1 });
    };
    canvas.addEventListener('pointerdown', downOn);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', release);
    window.addEventListener('pointercancel', release);
    window.addEventListener('blur', letGo);
    document.addEventListener('visibilitychange', letGo);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      canvas.removeEventListener('pointerdown', downOn);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', release);
      window.removeEventListener('pointercancel', release);
      window.removeEventListener('blur', letGo);
      document.removeEventListener('visibilitychange', letGo);
      canvas.style.cursor = '';
    });
  }

  get pressed(): boolean { return this.down || this.pressing; }
  dropKeys(): void { this.held.clear(); this.pressing = false; }
  /** Lift the hand. Whatever it had already drawn is still waiting for work(). */
  lift(): void { this.down = this.pressing = false; }

  /** Moving and painting. True when the action was one of the hand's. */
  action(e: ActionEvent): boolean {
    if (!DIRS[e.id] && e.id !== 'paint') return false;
    e.prevent();
    if (!e.down) { if (e.id === 'paint') this.pressing = false; else this.held.delete(e.id); return true; }
    this.wake();
    if (e.id !== 'paint') this.held.add(e.id);
    else if (!this.down) {
      this.pressing = true;
      this.trigger = e.device === 'pad';
      this.force = this.trigger ? pull() : 1;
      this.queue.push({ ...this.at, lift: true, force: this.force });
    }
    return true;
  }
  /** Press once where the hand is. */
  dab(): void { this.wake(); this.queue.push({ ...this.at, lift: true, force: 1 }); }

  private wake(): void {
    if (this.keys) return;
    this.keys = true;
    if (!this.o.target.over(this.at)) this.at = { ...this.o.home };
  }

  /** Move the hand by the keys or the stick, which moves it slower the less it is pushed. */
  step(dt: number): void {
    if (this.down) return;
    // Held in both hands, a gamepad needs its brush in sight before the first push.
    if (device.now === 'pad') this.wake();
    if (!this.keys) return;
    let dx = 0, dy = 0;
    for (const id of this.held) { dx += DIRS[id]![0]; dy += DIRS[id]![1]; }
    const d = Math.hypot(dx, dy), s = padStick(this.scene, 'L'), tilt = Math.hypot(s.x, s.y), b = this.o.bounds;
    const go = d ? { x: (dx / d) * HAND.keys, y: (dy / d) * HAND.keys } : tilt ? { x: (s.x / tilt) * tilt ** HAND.ease * HAND.stick, y: (s.y / tilt) * tilt ** HAND.ease * HAND.stick } : null;
    const was = this.force;
    if (this.pressing && this.trigger) this.force = pull();
    if (go) this.at = { x: Phaser.Math.Clamp(this.at.x + go.x * dt, b.x0, b.x1), y: Phaser.Math.Clamp(this.at.y + go.y * dt, b.y0, b.y1) };
    if (this.pressing && (go || this.force > was)) this.queue.push({ ...this.at, force: this.force });
  }

  /** Lay down everything drawn since the last call. Returns how far the hand moved, or null when it did nothing. */
  work(dt: number, tool: Held): number | null {
    const q = this.queue, t = this.o.target; this.queue = [];
    const spray = tool.spray && !tool.press;
    if (!q.length && !(spray && this.pressed && this.prev)) return null;
    // The can sprays by the clock, spread along this frame's path, so lingering builds up color.
    const mist = spray ? Math.max(1, Math.round((SPRAY.rate * dt) / Math.max(1, q.length))) : 0;
    let moved = 0;
    const stroke = (a: Pt, b: Pt) => {
      const p = t.local(a.x, a.y), n = t.local(b.x, b.y);
      moved += Math.hypot(b.x - a.x, b.y - a.y);
      if (spray) t.mist(p.x, p.y, n.x, n.y, tool.r, mist); else t.drag(p.x, p.y, n.x, n.y, tool.r);
    };
    if (!q.length) stroke(this.prev!, this.prev!);
    for (const p of q) {
      if (p.lift) t.begin();
      if (tool.press) { if (p.lift) tool.press(p); } else { t.flow(p.force); stroke(p.lift ? p : this.prev ?? p, p); }
      this.prev = p;
    }
    return moved;
  }
}

/** How thick the paint comes out: LIGHT_PULL where the trigger only just counts as pulled, 1 all the way in. */
function pull(): number {
  const k = (padTrigger('RT') - PAD.trigger.release) / (1 - PAD.trigger.release);
  return LIGHT_PULL + (1 - LIGHT_PULL) * Math.max(0, Math.min(1, k));
}
