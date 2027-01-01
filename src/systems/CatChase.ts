// The dock cat at play on one straight strip: chasing a laser dot, batting yarn, eating, and being petted. World px and
// seconds, no drawing. Scenes feed it the pointer and draw what it says; care and bond live in CatCare.ts.
import { CHASE, CUDDLE, MEAL, YARN } from '../config/catCareData';
import type { Rng } from './Weather';

export interface Strip { x0: number; x1: number; }
export type CatAct =
  | 'routine' | 'sit' | 'trot' | 'greet'
  | 'chase' | 'skid' | 'crouch' | 'pounce' | 'proud'
  | 'eat' | 'happy' | 'sniff'
  | 'pet' | 'belly' | 'loaf' | 'zoomies'
  | 'wait' | 'bat' | 'tangle';
/** What the scene should play or count. */
export interface CatHooks {
  hearts?(): void;
  purr?(): void;
  crunch?(): void;
  /** Today's play is done (again after every three pounces or two rolls). */
  played?(): void;
  petted?(): void;
}
/** Pounces and rolls so far. Shared between screens, so leaving one doesn't lose them. */
export interface PlayTally { pounces: number; rolls: number; }

/** Fixed step, so the frame rate can't change a chase. */
const STEP = 1 / 120;
/** How long each act runs on its own. The others end by what happens in them. */
const LASTS: Partial<Record<CatAct, number>> = {
  skid: CHASE.skidSec, crouch: CHASE.wiggle, pounce: CHASE.pounceSec, proud: CHASE.proudSec, eat: MEAL.eyesSec + MEAL.crunchSec, happy: MEAL.happySec,
  sniff: MEAL.sniffSec, pet: CUDDLE.petSec, loaf: CUDDLE.loafSec, bat: YARN.batSec, tangle: YARN.tangleSec,
};
const RUNNING: readonly CatAct[] = ['chase', 'skid', 'crouch', 'pounce', 'proud'];

export const touchKind = (who: 'cat' | 'queen', heldSec: number): 'pet' | 'belly' => (who === 'cat' && heldSec >= CUDDLE.holdSec ? 'belly' : 'pet');

/** Where the pointer puts the dot, or null where it may not show: off the strip, over food, or `covered` by a card. */
export function aimDot(p: { x: number; y: number }, band: Strip & { y0: number; y1: number }, food: readonly { x: number; y: number; w: number; h: number }[], covered: boolean): number | null {
  if (covered || p.x < band.x0 || p.x > band.x1 || p.y < band.y0 || p.y > band.y1) return null;
  return food.some((f) => p.x >= f.x && p.x <= f.x + f.w && p.y >= f.y && p.y <= f.y + f.h) ? null : p.x;
}

export class CatChase {
  x: number;
  facing: -1 | 1 = 1;
  act: CatAct = 'routine';
  /** Seconds into the act. */
  t = 0;
  /** px/s, signed. */
  speed = 0;
  /** Height off the planks, in a pounce. */
  air = 0;
  dot: number | null = null;
  pounces = 0;
  catches = 0;
  /** Zoomies dashes finished since the last belly rub. */
  dashes = 0;
  /** Seconds since his last meal began, for mealFor(). Null before the first. */
  mealT: number | null = null;
  yarn: { x: number; v: number; hits: number; rest: boolean } | null = null;

  private idle = 0;
  private near = 0;
  private held: number | null = null;
  private lag = 0;
  private from = 0;
  private to = 0;
  private lastDot: number | null = null;
  private crunched = false;

  private readonly top: number;
  private readonly accel: number;
  constructor(readonly strip: Strip, private home: number, private readonly rng: Rng, private readonly hooks: CatHooks = {}, private readonly tally: PlayTally = { pounces: 0, rolls: 0 }) {
    this.home = this.x = this.clamp(home);
    this.top = Math.max(CHASE.topSpeed, (strip.x1 - strip.x0) * CHASE.longStrip);
    this.accel = this.top / CHASE.ramp;
  }

  /** Whether play, food or petting has him, so his daily routine waits. */
  get busy(): boolean { return this.act !== 'routine'; }

  /** Where his routine has him, or will want him back. */
  rest(x: number, facing = this.facing): void {
    this.home = this.clamp(x);
    if (this.busy) return;
    this.x = this.home;
    this.facing = facing;
  }

  setDot(x: number | null): void {
    this.dot = x === null ? null : this.clamp(x);
    if (this.dot !== null) this.stir();
  }

  press(): void { if (this.held === null) this.held = 0; }

  /** A click pets him. A longer hold was a belly rub already. */
  release(): void {
    const held = this.held;
    this.held = null;
    if (held === null || touchKind('cat', held) === 'belly') return;
    if (this.act !== 'eat') this.enter('pet');
    this.cuddle();
  }

  feed(): void {
    this.mealT = 0;
    this.crunched = false;
    this.enter('eat');
  }

  /** Full: he has a polite sniff, unless he is still chewing. */
  sniff(): void { if (this.act !== 'eat') this.enter('sniff'); }

  /** Trot over to `x` to say hello. */
  greet(x: number): void { this.to = this.clamp(x); this.enter('greet'); }

  /** Roll the ball at him. False while it is still rolling or tangled, or he is eating. */
  rollYarn(): boolean {
    if ((this.yarn && !this.yarn.rest) || this.act === 'tangle' || this.act === 'eat') return false;
    const { x0, x1 } = this.strip, start = this.yarn?.x ?? (this.x - x0 > x1 - this.x ? x0 : x1);
    this.yarn = { x: start, v: Math.sign(this.x - start || 1) * YARN.speed, hits: this.yarn?.hits ?? 0, rest: false };
    this.enter('wait');
    this.tally.rolls += 1;
    if (this.tally.rolls % YARN.rollsForPlay === 0) this.hooks.played?.();
    return true;
  }

  update(dt: number): void {
    const from = this.lastDot ?? this.dot, to = this.dot, start = this.lag;
    this.lag += dt;
    const steps = Math.floor(this.lag / STEP + 1e-6);
    this.lag = Math.max(0, this.lag - steps * STEP);
    for (let i = 1; i <= steps; i++) {
      const k = Math.min(1, Math.max(0, (i * STEP - start) / dt));
      this.step(to === null ? null : from! + (to - from!) * k);
    }
    this.lastDot = to;
  }

  // ---------- one step ----------

  private clamp(x: number): number { return Math.max(this.strip.x0, Math.min(this.strip.x1, x)); }
  private enter(act: CatAct): void {
    this.act = act;
    this.t = 0;
    this.air = 0;
    this.idle = 0;
    if (act !== 'chase' && act !== 'skid') this.speed = 0;
  }
  /** Attention wakes him from a rest, and waits for anything else to finish. */
  private stir(): void {
    this.idle = 0;
    if (this.act === 'routine' || this.act === 'sit' || this.act === 'trot' || this.act === 'greet') { this.enter('chase'); this.near = 0; }
  }
  private cuddle(): void { this.hooks.petted?.(); this.hooks.hearts?.(); this.hooks.purr?.(); }
  private face(x: number): void { if (Math.abs(x - this.x) > 1) this.facing = x < this.x ? -1 : 1; }
  /** Move toward `x`. True once there. */
  private walk(x: number, speed: number): boolean {
    const d = x - this.x, go = speed * STEP;
    this.face(x);
    if (Math.abs(d) <= go) { this.x = x; this.speed = 0; return true; }
    this.speed = Math.sign(d) * speed;
    this.x += Math.sign(d) * go;
    return false;
  }

  private step(dot: number | null): void {
    this.t += STEP;
    if (this.mealT !== null) this.mealT += STEP;
    if (this.held !== null && this.act !== 'eat') {
      const before = this.held;
      this.held += STEP;
      if (touchKind('cat', before) === 'pet' && touchKind('cat', this.held) === 'belly') { this.dashes = 0; this.enter('belly'); this.cuddle(); }
    }
    this.rollBall();
    this.near = dot !== null && Math.abs(dot - this.x) <= CHASE.crouchRange ? this.near + STEP : 0;
    const over = this.t >= (LASTS[this.act] ?? Infinity) - 1e-9;

    switch (this.act) {
      case 'routine': return;
      case 'chase': this.chase(dot); break;
      case 'skid': {
        this.speed -= Math.sign(this.speed) * Math.min(Math.abs(this.speed), (this.top / CHASE.skidSec) * STEP);
        this.x = this.clamp(this.x + this.speed * STEP);
        if (over) this.resume(dot);
        break;
      }
      case 'crouch':
        if (dot === null) this.enter('sit');
        else if (Math.abs(dot - this.x) > CHASE.crouchRange + CHASE.stalk) this.resume(dot);
        else {
          this.face(dot);
          if (over) { this.enter('pounce'); this.from = this.x; this.to = dot; this.face(dot); }
        }
        break;
      case 'pounce': {
        const k = Math.min(1, this.t / CHASE.pounceSec);
        this.x = this.from + (this.to - this.from) * k;
        this.air = Math.sin(Math.PI * k) * CHASE.pounceHeight;
        if (over) this.land(dot);
        break;
      }
      case 'eat':
        if (!this.crunched && this.t >= MEAL.eyesSec) { this.crunched = true; this.hooks.crunch?.(); }
        if (over) { this.enter('happy'); this.hooks.hearts?.(); this.hooks.purr?.(); }
        break;
      case 'belly':
        if (this.held === null && this.t >= CUDDLE.bellySec) this.rng() < 0.5 ? this.enter('loaf') : this.bolt();
        break;
      case 'zoomies':
        if (this.walk(this.to, Math.max(CHASE.zoomSpeed, this.top))) {
          this.dashes += 1;
          if (this.dashes >= CUDDLE.dashes) this.resume(dot);
          else this.to = this.to === this.strip.x0 ? this.strip.x1 : this.strip.x0;
        }
        break;
      case 'greet': if (this.walk(this.to, CHASE.trotSpeed)) this.enter('sit'); break;
      case 'wait': case 'bat': case 'tangle':
        if (this.yarn) this.face(this.yarn.x);
        if (over) {
          if (this.act === 'tangle') { this.yarn = null; this.resume(dot); } else this.act = 'wait';
        } else if (this.act === 'wait' && this.yarn?.rest) { if (dot === null) this.settle(); else this.resume(dot); }
        break;
      case 'happy': if (over || (dot !== null && this.t > STEP)) { if (dot !== null) this.resume(dot); else this.settleFrom(CHASE.settleSec); } break;
      case 'sit': case 'trot': this.settle(); break;
      default: if (over) this.resume(dot);
    }
    if (dot === null && RUNNING.includes(this.act)) this.settle();
  }

  private chase(dot: number | null): void {
    if (dot === null) { this.enter('sit'); return; }
    const d = dot - this.x, dir = Math.sign(d);
    if (this.near >= CHASE.crouchAfter - 1e-9 && Math.abs(this.speed) < CHASE.skidFrom) { this.face(dot); this.enter('crouch'); return; }
    if (this.speed * dir < 0 && Math.abs(this.speed) >= CHASE.skidFrom && Math.abs(d) > CHASE.stalk) { this.enter('skid'); return; }
    // The speed he can still stop from before the leap.
    const room = Math.max(0, Math.abs(d) - CHASE.stalk), want = dir * Math.min(this.top, Math.sqrt(2 * this.accel * 2 * room));
    const change = (Math.abs(want) < Math.abs(this.speed) || want * this.speed < 0 ? this.accel * 2 : this.accel) * STEP;
    this.speed += Math.max(-change, Math.min(change, want - this.speed));
    if (room > 0) this.face(dot);
    this.x = this.clamp(this.x + this.speed * STEP);
  }

  private land(dot: number | null): void {
    this.x = this.clamp(this.to);
    this.pounces += 1;
    this.tally.pounces += 1;
    this.near = 0;
    const caught = dot !== null && Math.abs(dot - this.x) <= CHASE.catchRange;
    if (caught) this.catches += 1;
    if (this.tally.pounces % CHASE.pouncesForPlay === 0) this.hooks.played?.();
    if (caught) this.enter('proud'); else this.resume(dot);
  }

  private bolt(): void {
    this.enter('zoomies');
    const { x0, x1 } = this.strip;
    this.to = this.x - x0 > x1 - this.x ? x0 : x1;
  }

  /** Back to the dot if there is one, or start winding down. */
  private resume(dot: number | null): void { this.enter(dot === null ? 'sit' : 'chase'); this.near = 0; }

  /** Sit a while, then trot home in time to be there `settleSec` after the last attention. */
  private settle(): void {
    this.idle += STEP;
    if (this.idle >= CHASE.settleSec - 1e-9) { this.settleFrom(CHASE.settleSec); return; }
    if (this.act === 'pounce' || this.act === 'skid') return;
    const left = CHASE.settleSec - this.idle;
    if (Math.abs(this.home - this.x) / CHASE.trotSpeed >= left - 0.1) { this.act = 'trot'; this.walk(this.home, CHASE.trotSpeed); } else if (this.act !== 'wait') { this.act = 'sit'; this.speed = 0; }
  }
  /** Home at once, or on the way there. */
  private settleFrom(idle: number): void {
    if (Math.abs(this.home - this.x) > 1) { this.act = 'trot'; this.idle = idle; this.walk(this.home, CHASE.trotSpeed); return; }
    this.enter('routine');
    this.x = this.home;
    this.yarn = null;
    this.near = 0;
  }

  private rollBall(): void {
    const y = this.yarn;
    if (!y || y.rest || this.act === 'tangle') return;
    const { x0, x1 } = this.strip, before = Math.sign(this.x - y.x);
    y.x += y.v * STEP;
    if (this.act === 'wait' && before === Math.sign(y.v) && Math.abs(this.x - y.x) <= YARN.reach) {
      y.hits += 1;
      y.v = -y.v;
      this.enter(y.hits >= YARN.tangleAt ? 'tangle' : 'bat');
    } else if (y.x <= x0 || y.x >= x1) { y.x = this.clamp(y.x); y.rest = true; }
  }
}
