// One haenyeo dive, free of Phaser: the reef's rock, swimming, air and the clock, prying and jellyfish.
// ReefDiveScene feeds it a stroke and the pry button and draws what comes back.
import { BANDS, BREATH, DIVE, JELLY, LOOT, PEARL_CHANCE, PEARL_LEAN, PRY, REEF, SPACING, STEP_LIFT, STEP_UP, SWIM, type ReefKind } from '../config/reefData';

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const hash = (n: number) => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };

/** Outline of the reef before the columns jitter it. */
export function floorLine(x: number): number {
  const f = REEF.floor;
  for (let i = 1; i < f.length; i++) if (x <= f[i][0]) { const [x0, y0] = f[i - 1], [x1, y1] = f[i]; return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0); }
  return f[f.length - 1][1];
}
/** Top of every basalt column. The same reef every day, so it can be learned; what grows on it changes. */
export const COLUMNS: number[] = Array.from({ length: Math.ceil(REEF.width / REEF.column) }, (_, i) => Math.round(floorLine((i + 0.5) * REEF.column) + (hash(i) - 0.5) * 2 * REEF.jitter));
export const topAt = (x: number): number => COLUMNS[clamp(Math.floor(x / REEF.column), 0, COLUMNS.length - 1)];

export interface ReefItem { kind: ReefKind; x: number; y: number; nx: number; ny: number; cash: number; progress: number; taken: boolean; shake: number; }
export interface Jelly { x: number; y: number; cx: number; cy: number; rx: number; ry: number; w: number; ph: number; }
export type DiveEvent = { type: 'clean' | 'slip' | 'tap' | 'free' | 'latch'; item: ReefItem } | { type: 'sting'; jelly: Jelly } | { type: 'breath' | 'timeup' | 'blackout' };

export class ReefDive {
  x = REEF.startX; y = REEF.water + 4; vx = 0; vy = 0;
  breath = BREATH.seconds;
  left = DIVE.seconds; // on the session clock
  t = 0;
  items: ReefItem[] = [];
  jellies: Jelly[] = [];
  haul: ReefItem[] = [];
  latched: ReefItem | null = null;
  sweep = 0; // 0-1 round the ring while the button is down
  holding = false;
  immune = 0;
  over: 'safe' | 'blackout' | null = null;
  homing = false; // swimming straight up by itself
  top = false; // head above water
  breathing = false; // filling up; the next dive starts when the bar is full
  stings = 0;
  private side = 1;
  private idle = 0;
  private daze = 0;
  private blocked = false; // the button has to come up before the next go
  private refill = 0; // seconds of air drawn in per second

  constructor(private rnd: () => number = Math.random) { this.grow(); this.vy = 60; }

  private grow(): void {
    const C = REEF.column, tops: ReefItem[] = [], walls: ReefItem[] = [];
    const mk = (x: number, y: number, nx: number, ny: number): ReefItem => ({ kind: 'uni', x, y, nx, ny, cash: 0, progress: 0, taken: false, shake: 0 });
    COLUMNS.forEach((y, i) => {
      if (i < 5 || i > COLUMNS.length - 3) return;
      const x = (i + 0.5) * C;
      // On a flat top nothing much higher stands right beside; on a wall there is a clear drop.
      if (Math.min(COLUMNS[i - 1], COLUMNS[i + 1]) > y - 9) tops.push(mk(x, y - 3, 0, -1));
      for (const s of [-1, 1]) { const drop = COLUMNS[i + s] - y; if (drop > 30) walls.push(mk((i + (s > 0 ? 1 : 0)) * C + s * 3, y + 10 + this.rnd() * Math.min(60, drop - 26), s, 0)); }
    });
    const place = (kind: ReefKind, n: number, from: number, to: number, pool: ReefItem[]) => {
      for (let k = 0; k < n; k++) {
        const free = pool.filter((p) => p.y >= from && p.y < to && this.items.every((o) => Math.hypot(o.x - p.x, o.y - p.y) >= SPACING));
        if (!free.length) return;
        const p = free[Math.floor(this.rnd() * free.length)], [lo, hi] = LOOT[kind].cash;
        this.items.push({ ...p, kind, cash: Math.round(lo + (hi - lo) * this.rnd() ** PEARL_LEAN) });
      }
    };
    if (this.rnd() < PEARL_CHANCE) place('pearl', 1, 470, 540, tops);
    for (const b of BANDS) { place('abalone', b.abalone, b.from, b.to, [...walls, ...walls, ...tops]); place('uni', b.uni, b.from, b.to, tops); }
    for (const [cx, cy, rx, ry, secs] of JELLY.paths) this.jellies.push({ x: cx, y: cy, cx, cy, rx, ry, w: (Math.PI * 2) / (secs * (0.9 + this.rnd() * 0.2)), ph: this.rnd() * Math.PI * 2 });
    this.moveJellies();
  }

  private moveJellies(): void {
    for (const j of this.jellies) {
      const a = j.ph + this.t * j.w;
      j.x = j.cx + Math.sin(a) * j.rx + Math.sin(a * 5) * (j.rx > j.ry ? 2 : 1);
      j.y = j.cy + (j.ry > j.rx ? Math.sin(a) : Math.sin(a * 3)) * j.ry;
    }
  }

  get depth(): number { return Math.max(0, this.y - REEF.water); }
  /** Seconds of air it takes to swim straight up from here. */
  get need(): number { return this.depth / (SWIM.speed * SWIM.up * 0.94) + BREATH.margin; }
  /** Would the swim up from here work out? */
  get canMakeIt(): boolean { return this.breath >= this.need - BREATH.margin; }
  /** The clock runs out before the air does, so there is no need to go up again. */
  get safeToStay(): boolean { return this.left < this.breath; }

  /** Call it a day at the surface: the net is kept. */
  finish(): void { if (this.top && !this.over) this.over = 'safe'; }

  /** The nearest thing in reach, and not through the rock it grows on. */
  near(): ReefItem | null {
    let best: ReefItem | null = null, d0 = PRY.reach;
    for (const i of this.items) { const d = Math.hypot(i.x - this.x, i.y - this.y), open = i.nx ? (this.x - i.x) * i.nx > -4 : this.y < i.y + 8; if (open && !i.taken && d < d0) { d0 = d; best = i; } }
    return best;
  }

  /**
   * One step. (sx, sy) is the stroke, length 0-1; insist = it comes from the keys, so it can pull the
   * diver off a rock; press = the pry button is down.
   */
  step(dt: number, sx: number, sy: number, insist: boolean, press: boolean): DiveEvent[] {
    const ev: DiveEvent[] = [];
    if (this.over) return ev;
    this.t += dt;
    this.left = Math.max(0, this.left - dt);
    if (this.left <= 0) { this.over = 'safe'; this.unlatch(); ev.push({ type: 'timeup' }); return ev; }
    this.immune = Math.max(0, this.immune - dt);
    this.daze = Math.max(0, this.daze - dt);
    this.moveJellies();
    if (this.t < BREATH.duck) { sx = 0; sy = 1; press = false; }
    if (this.homing) { sx = 0; sy = -1; press = false; }
    if (this.daze > 0) { sx = sy = 0; press = false; }
    if (this.breathing) { sy = 0; press = false; }
    if (this.top && sy > 0.3) this.vy = Math.max(this.vy, BREATH.plunge);
    this.pry(dt, press, insist && Math.hypot(sx, sy) > 0.3, ev);

    if (this.latched) {
      // Settle beside it, on whichever side the diver came from.
      const i = this.latched, tx = i.x + (i.nx || this.side * 0.72) * PRY.stand, ty = i.y + (i.nx ? -0.25 : -0.72) * PRY.stand, k = Math.min(1, dt * 9);
      this.vx = (tx - this.x) * 4; this.vy = (ty - this.y) * 4;
      this.x += (tx - this.x) * k; this.y += (ty - this.y) * k;
    } else {
      const m = Math.hypot(sx, sy), push = m > 0.05;
      if (m > 1) { sx /= m; sy /= m; }
      const k = 1 - Math.exp(-dt * (push ? SWIM.accel : SWIM.glide));
      this.vx += (sx * SWIM.speed - this.vx) * k;
      this.vy += (sy * SWIM.speed * (sy < 0 ? SWIM.up : SWIM.down) - (push ? 0 : SWIM.lift * Math.max(0, 1 - this.depth / SWIM.liftFade)) - this.vy) * k;
      this.x += this.vx * dt; this.y += this.vy * dt;
    }
    const wall = this.collide();
    // Swimming into the side of a low step lifts the diver over it instead of stopping them dead.
    if (wall && !this.latched && sx * wall > 0.2) this.vy = Math.min(this.vy, -STEP_LIFT);

    for (const j of this.jellies) {
      const dx = this.x - j.x, dy = this.y - j.y, d = Math.hypot(dx, dy) || 1;
      if (this.immune > 0 || d > JELLY.radius + SWIM.radius) continue;
      this.stings++;
      this.breath -= JELLY.cost;
      this.immune = JELLY.immune; this.daze = JELLY.daze;
      this.vx = (dx / d) * JELLY.knock; this.vy = (dy / d) * JELLY.knock;
      this.unlatch();
      ev.push({ type: 'sting', jelly: j });
    }

    this.surface(dt, ev);
    if (this.breath <= 0) { this.breath = 0; this.over = 'blackout'; this.unlatch(); ev.push({ type: 'blackout' }); }
    return ev;
  }

  /** Air: spent under water, drawn back in with the head above it. */
  private surface(dt: number, ev: DiveEvent[]): void {
    const line = REEF.water + 5, missing = 1 - this.breath / BREATH.seconds;
    this.top = this.t > BREATH.duck && this.y <= line;
    if (!this.top) { this.breathing = false; this.breath -= dt; return; }
    this.y = line; this.vy = Math.max(0, this.vy); this.homing = false;
    if (this.breathing) {
      this.breath = Math.min(BREATH.seconds, this.breath + this.refill * dt);
      this.breathing = this.breath < BREATH.seconds;
    } else if (missing > BREATH.sip) {
      const [a, b] = BREATH.refill;
      this.breathing = true; this.refill = (missing * BREATH.seconds) / (a + (b - a) * missing);
      ev.push({ type: 'breath' });
    } else this.breath = BREATH.seconds;
  }

  private pry(dt: number, press: boolean, pull: boolean, ev: DiveEvent[]): void {
    for (const i of this.items) i.shake = Math.max(0, i.shake - dt * 4);
    if (!press) this.blocked = false;
    if (press && !this.holding && !this.blocked) {
      const i = this.latched ?? this.near();
      if (i) {
        if (this.latched !== i) { this.side = this.x < i.x ? -1 : 1; if (!i.nx && this.walled(i)) this.side *= -1; this.latched = i; ev.push({ type: 'latch', item: i }); }
        this.holding = true; this.sweep = 0; this.idle = 0;
      }
    }
    const i = this.latched;
    if (!i) { this.holding = false; return; }
    if (this.holding && press) {
      this.sweep += dt / PRY.sweep;
      if (this.sweep >= 1) { this.sweep -= 1; this.lever(i, LOOT[i.kind].slip, 'slip', ev); }
    } else if (this.holding) {
      this.holding = false;
      const s = this.sweep, [a, b] = PRY.gold, slip = LOOT[i.kind].slip;
      if (s >= a && s <= b) this.lever(i, 1 / LOOT[i.kind].clean + 0.001, 'clean', ev);
      else if (s < PRY.tapUnder) this.lever(i, slip * PRY.tapShare, 'tap', ev);
      else this.lever(i, slip * Math.max(PRY.tapShare, s * 0.9), 'slip', ev);
      this.sweep = 0; this.idle = 0;
    } else { this.idle += dt; if (this.idle > PRY.linger || pull) this.unlatch(); }
  }

  /** The settling spot on this side is inside a taller column. */
  private walled(i: ReefItem): boolean { return topAt(i.x + this.side * PRY.stand * 0.72) < i.y - 12; }

  private lever(i: ReefItem, share: number, type: 'clean' | 'slip' | 'tap', ev: DiveEvent[]): void {
    i.progress += share; i.shake = 1;
    ev.push({ type, item: i });
    if (i.progress < 1) return;
    i.taken = true;
    this.haul.push(i);
    this.blocked = true;
    this.unlatch();
    ev.push({ type: 'free', item: i });
  }
  unlatch(): void { this.latched = null; this.holding = false; this.sweep = 0; this.idle = 0; }

  /** Push the diver's circle out of the columns. Returns the side (-1 / 1) of a low step it ran into, or 0. */
  private collide(): number {
    let wall = 0;
    const r = SWIM.radius, C = REEF.column;
    this.x = clamp(this.x, r + 2, REEF.width - r - 2);
    for (let i = Math.floor((this.x - r) / C); i <= Math.floor((this.x + r) / C); i++) {
      const top = COLUMNS[i];
      if (top === undefined) continue;
      const qx = clamp(this.x, i * C, i * C + C), qy = Math.max(this.y, top), dx = this.x - qx, dy = this.y - qy, d = Math.hypot(dx, dy);
      if (d >= r) continue;
      if (d < 0.001) { this.y = top - r; if (this.vy > 0) this.vy = 0; continue; } // centre inside the rock
      const nx = dx / d, ny = dy / d, vn = this.vx * nx + this.vy * ny;
      this.x = qx + nx * r; this.y = qy + ny * r;
      if (Math.abs(nx) > 0.5 && this.y - top < STEP_UP) wall = nx > 0 ? -1 : 1;
      if (vn < 0) { this.vx -= vn * nx; this.vy -= vn * ny; }
    }
    return wall;
  }
}
