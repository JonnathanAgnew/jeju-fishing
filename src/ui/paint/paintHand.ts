// The hand that paints, at the Surfboard Shop and the truck's studio: it turns the pointer, the arrow keys and the space
// bar into strokes, and lays them on whatever is being painted. What the strokes do there is the target's business.
import Phaser from 'phaser';
import { SPRAY } from '../../config/surfboardData';
import { RENDER_ZOOM } from '../../config/gameConfig';
import { onKeyUp } from '../widgets';

export interface Pt { x: number; y: number }
/** What is being painted. Every point is in its own pixels. */
export interface PaintTarget {
  local(x: number, y: number): Pt;
  over(p: Pt): boolean;
  begin(): void;
  drag(ax: number, ay: number, bx: number, by: number, r: number): void;
  mist(ax: number, ay: number, bx: number, by: number, r: number, n: number): void;
}
export interface HandOptions {
  target: PaintTarget;
  /** Where the keyboard's hand starts, and how far it may go. */
  home: Pt;
  bounds: { x0: number; x1: number; y0: number; y1: number };
  live(): boolean;
  /** Something else at this point takes the press. */
  taken?(p: Pt): boolean;
}
/** What is in the hand. `press` replaces dragging, for stamps. */
export interface Held { r: number; spray: boolean; press: ((p: Pt) => void) | null }

const DIRS: Record<string, [number, number]> = {
  ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1], ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0],
};
const KEY_SPEED = 120; // world px per second for the keyboard brush

export class PaintHand {
  at: Pt;
  down = false;
  /** The pointer is over the canvas and not over a button. */
  hover = false;
  /** The keyboard moved the hand last. */
  keys = false;
  private held = new Set<string>();
  private space = false;
  private queue: (Pt & { lift?: boolean })[] = [];
  private prev: Pt | null = null;

  constructor(scene: Phaser.Scene, private o: HandOptions) {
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
      this.queue.push({ ...p, lift: true });
    };
    const move = (e: PointerEvent) => {
      this.hover = e.target === canvas || this.down;
      if (this.keys && !this.down && !(e.movementX || e.movementY)) return;
      this.keys = false;
      this.at = pos(e);
      if (this.down) this.queue.push(this.at);
    };
    canvas.addEventListener('pointerdown', downOn);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', release);
    window.addEventListener('pointercancel', release);
    window.addEventListener('blur', letGo);
    document.addEventListener('visibilitychange', letGo);
    onKeyUp(scene, (e) => { this.held.delete(e.code); if (e.code === 'Space') { this.space = false; e.preventDefault(); } });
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

  get pressed(): boolean { return this.down || this.space; }
  dropKeys(): void { this.held.clear(); this.space = false; }
  /** Lift the hand. Whatever it had already drawn is still waiting for work(). */
  lift(): void { this.down = this.space = false; }

  /** Arrow keys, WASD and Space. True when the key was one of the hand's. */
  key(e: KeyboardEvent): boolean {
    if (!DIRS[e.code] && e.code !== 'Space') return false;
    e.preventDefault();
    if (!this.keys) { this.keys = true; if (!this.o.target.over(this.at)) this.at = { ...this.o.home }; }
    if (e.code !== 'Space') this.held.add(e.code);
    else if (!this.down) { this.space = true; this.queue.push({ ...this.at, lift: true }); }
    return true;
  }

  /** Move the keyboard's hand. */
  step(dt: number): void {
    if (!this.keys || this.down) return;
    let dx = 0, dy = 0;
    for (const code of this.held) { dx += DIRS[code][0]; dy += DIRS[code][1]; }
    const d = Math.hypot(dx, dy), b = this.o.bounds;
    if (!d) return;
    this.at = { x: Phaser.Math.Clamp(this.at.x + (dx / d) * KEY_SPEED * dt, b.x0, b.x1), y: Phaser.Math.Clamp(this.at.y + (dy / d) * KEY_SPEED * dt, b.y0, b.y1) };
    if (this.space) this.queue.push(this.at);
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
      if (tool.press) { if (p.lift) tool.press(p); } else stroke(p.lift ? p : this.prev ?? p, p);
      this.prev = p;
    }
    return moved;
  }
}
