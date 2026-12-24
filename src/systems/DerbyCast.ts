// Harbor Casting Derby rules, free of Phaser: wind, drifting rings, the flight of a cast, and the round: three rings,
// up to three casts each, best cast per ring. The day and the round's number seed everything random in a scored round.
// Flights are closed-form in time, so the landing spot never depends on the frame rate.
import { CAST, DERBY, PURSES, RINGS, WIND, type Medal, type RingDef, type Zone } from '../config/derbyData';
import { daySeed, seeded } from './Weather';

export interface Vec { x: number; y: number; z: number; }
export interface Wind { knots: number; angle: number; } // angle 0 blows straight out to sea, PI back at the pier
export interface CastResult {
  zone: Zone; points: number;
  best: boolean; // the best cast at its ring so far
  gain: number; // what it added to the score
  ring: number; // ring hit, or the one aimed at
  x: number; z: number;
  long: number; // metres past (+) or short of (-) the aimed ring's centre
  wide: number; // metres to the side of it (+ = away from the viewer)
  drift: number; // metres the wind moved it along the line
  skipped: boolean;
}

interface Flight { vx: number; vy: number; vz: number; ax: number; az: number; t: number; land: number; skip: boolean; dirX: number; dirZ: number; ring: number; }

export const tri = (t: number) => { const u = ((t % 2) + 2) % 2; return u < 1 ? u : 2 - u; };
export const arcAt = (u: number) => CAST.arcMin + (CAST.arcMax - CAST.arcMin) * u;
const tailOf = (w: Wind) => Math.cos(w.angle) * w.knots;
export const zoneOf = (d: number, r: RingDef['r']): Zone => (d <= r.gold ? 'gold' : d <= r.inner ? 'inner' : d <= r.outer ? 'outer' : 'miss');
const reach = (power: number) => CAST.reachMin + (CAST.reachMax - CAST.reachMin) * Math.max(0, Math.min(1, power));

/** Launch speed for a power, set so a calm 45 degree cast lands exactly at reach(power). */
function speedFor(power: number): number {
  const r = reach(power), g = CAST.gravity;
  return Math.sqrt((g * r * r) / (r + CAST.tip));
}
export function airtime(power: number, arcDeg: number): number {
  const vy = speedFor(power) * Math.sin((arcDeg * Math.PI) / 180), g = CAST.gravity;
  return (vy + Math.sqrt(vy * vy + 2 * g * CAST.tip)) / g;
}
/** Cast power for a bar filled to `fill` (0-1). */
export const powerAt = (fill: number): number => Math.max(0, Math.min(1, fill)) ** CAST.powerCurve;
/** Where the bar stands after holding for `held` seconds. */
export const fillAfter = (held: number): number => tri(held / CAST.powerSweep);
/** Bar fill that gives a power. */
export const fillFor = (power: number): number => Math.max(0, Math.min(1, power)) ** (1 / CAST.powerCurve);
/** Calm-wind power that reaches a distance at a middle arc. The bar's tick sits at fillFor() of it. */
export const calmPower = (dist: number) => Math.max(0, Math.min(1, (dist - CAST.reachMin) / (CAST.reachMax - CAST.reachMin)));

export function medalFor(score: number): { medal: Medal; cash: number } {
  const p = PURSES.find((q) => score >= q.score);
  return p ? { medal: p.medal, cash: p.cash } : { medal: 'none', cash: 0 };
}
/** The next purse above this score, or null at the top. */
export const nextPurse = (score: number) => [...PURSES].reverse().find((p) => score < p.score) ?? null;

export class DerbyRing {
  home: number;
  private goal: number;
  constructor(readonly def: RingDef, private phase: number, home: number) { this.home = this.goal = home; }
  at(clock: number): { x: number; z: number } {
    const w = (Math.PI * 2) / this.def.period;
    return { x: this.home + Math.sin(clock * w + this.phase) * this.def.driftX, z: this.def.z + Math.sin(clock * w * 0.7 + this.phase * 2) * this.def.driftZ };
  }
  moveTo(home: number): void { this.goal = home; }
  update(dt: number): void { this.home += (this.goal - this.home) * Math.min(1, dt * 1.6); }
}

export type DerbyMode = 'best3' | 'practice';

export class DerbyRound {
  clock = 0;
  rings: DerbyRing[] = [];
  winds: Wind[] = []; // one per ring
  casts = 0;
  hits = 0;
  /** Casts made at the current ring. */
  here = 0;
  /** The best cast at each ring, null before the first one there. */
  best: (CastResult | null)[] = RINGS.map(() => null);
  aim = 0; // index of the ring the angler faces; in a scored round, the ring being played
  over = false;
  flight: Flight | null = null;
  /** Set once the score is saved and the purse paid. */
  paidOut = false;

  constructor(readonly mode: DerbyMode, private rand: () => number = Math.random) {
    this.clock = this.rand() * 40;
    this.rings = RINGS.map((d) => new DerbyRing(d, this.rand() * Math.PI * 2, this.span(d.x)));
    let last: Wind | null = null;
    // The first ring gets a gentle wind to read.
    this.winds = RINGS.map((_, i) => (last = i ? this.rollWind(last!) : { knots: 3 + this.rand() * 3, angle: this.heading(0.25) }));
  }

  /** The scored round `n` (0, 1, ...) of a day. */
  static forDay(day: number, n: number): DerbyRound { return new DerbyRound('best3', seeded(daySeed(day, 100 + n))); }

  private span([a, b]: [number, number]): number { return a + this.rand() * (b - a); }
  private heading(swing: number): number { return (this.rand() < 0.5 ? 0 : Math.PI) + (this.rand() - 0.5) * 2 * swing; }
  private rollWind(was: Wind): Wind {
    let w = was;
    for (let i = 0; i < 30; i++) {
      w = { knots: WIND.min + this.rand() * (WIND.max - WIND.min), angle: this.heading(WIND.swing) };
      if (Math.abs(tailOf(w) - tailOf(was)) >= WIND.minChange) break;
    }
    return w;
  }

  get wind(): Wind { return this.winds[this.aim]; }
  get score(): number { return this.best.reduce((s, r) => s + (r?.points ?? 0), 0); }
  /** Casts left at the current ring (practice has no limit). */
  get left(): number { return this.mode === 'practice' ? Infinity : DERBY.chances - this.here; }
  /** Wind along the casting line in knots: positive carries, negative holds back. */
  get tail(): number { return tailOf(this.wind); }

  update(dt: number): void {
    this.clock += dt;
    if (!this.flight) for (const r of this.rings) r.update(dt);
  }

  /** The current ring is finished: a gold, or no casts left. */
  get ringDone(): boolean { return this.mode === 'best3' && (this.best[this.aim]?.zone === 'gold' || this.left <= 0); }

  /** Get ready for the next cast, once the last one has landed. Says whether it's at the same ring, a new one, or over. */
  next(): 'same' | 'ring' | 'over' {
    if (this.over) return 'over';
    if (!this.ringDone) return 'same';
    if (this.aim >= this.rings.length - 1) { this.over = true; return 'over'; }
    this.aim += 1;
    this.here = 0;
    return 'ring';
  }

  /** Practice: face another ring. */
  face(i: number): void { if (this.mode === 'practice' && !this.flight) this.aim = i; }

  /** Practice: a fresh wind at the ring you face. */
  freshWind(): void { if (this.mode === 'practice') this.winds[this.aim] = this.rollWind(this.wind); }

  distanceTo(i = this.aim): number { const p = this.rings[i].at(this.clock); return Math.hypot(p.x, p.z); }

  launch(power: number, arcDeg: number): void {
    if (this.flight || this.over || this.left <= 0 || this.ringDone) return;
    const T = airtime(power, arcDeg), ring = this.rings[this.aim];
    const now = ring.at(this.clock), then = ring.at(this.clock + T);
    const d = Math.hypot(now.x, then.z); // the angler leads the ring sideways; distance is up to you
    const dirX = now.x / d, dirZ = then.z / d;
    const v = speedFor(power), a = (arcDeg * Math.PI) / 180, vh = v * Math.cos(a);
    const push = CAST.windPush * this.wind.knots;
    this.flight = {
      vx: vh * dirX, vz: vh * dirZ, vy: v * Math.sin(a),
      ax: Math.cos(this.wind.angle) * push, az: Math.sin(this.wind.angle) * push,
      t: 0, land: T, skip: arcDeg < CAST.skipBelow, dirX, dirZ, ring: this.aim,
    };
  }

  private raw(f: Flight, t: number): Vec {
    return { x: Math.max(2.5, f.vx * t + 0.5 * f.ax * t * t), y: CAST.tip + f.vy * t - 0.5 * CAST.gravity * t * t, z: f.vz * t + 0.5 * f.az * t * t };
  }
  /** Where the bobber is t seconds after launch (default: now). */
  bobber(t = this.flight?.t ?? 0): Vec {
    const f = this.flight!;
    if (t <= f.land) return this.raw(f, t);
    const p = this.raw(f, f.land), k = f.skip ? Math.min(1, (t - f.land) / CAST.skipTime) : 0;
    return { x: p.x + f.dirX * CAST.skip * k, y: Math.sin(k * Math.PI) * 1.3, z: p.z + f.dirZ * CAST.skip * k };
  }
  get flightEnd(): number { const f = this.flight!; return f.land + (f.skip ? CAST.skipTime : 0); }

  /** What a landing at (x, z) hits. In a scored round only the ring being played counts. */
  zoneAt(x: number, z: number, clock = this.clock): { zone: Zone; ring: number } {
    for (let i = 0; i < this.rings.length; i++) {
      if (this.mode === 'best3' && i !== this.aim) continue;
      const p = this.rings[i].at(clock), d = Math.hypot(x - p.x, z - p.z), r = this.rings[i].def.r;
      if (d <= r.outer) return { zone: zoneOf(d, r), ring: i };
    }
    return { zone: 'miss', ring: -1 };
  }

  /** Is this cast on its way to the gold? (Only used for a slow-motion finish.) */
  goldBound(): boolean {
    const f = this.flight;
    if (!f) return false;
    const p = this.bobber(this.flightEnd);
    return this.zoneAt(p.x, p.z, this.clock + this.flightEnd - f.t).zone === 'gold';
  }

  /** Advance the flight. Returns events: 'skip' on first touch of a flat cast, or the final result. */
  fly(dt: number): 'skip' | CastResult | null {
    const f = this.flight;
    if (!f) return null;
    const was = f.t, end = this.flightEnd;
    f.t = Math.min(end, f.t + dt);
    this.clock += f.t - was; // rings drift on the same clock, to the exact landing moment
    if (f.t < end) return f.skip && was < f.land && f.t >= f.land ? 'skip' : null;
    const p = this.bobber(end);
    const { zone, ring } = this.zoneAt(p.x, p.z);
    const c = this.rings[f.ring].at(this.clock), dx = p.x - c.x, dz = p.z - c.z;
    const points = zone === 'miss' ? 0 : DERBY.points[zone] + DERBY.reach[RINGS[ring].id] + (f.skip ? DERBY.skip : 0);
    const res: CastResult = {
      zone, points, best: false, gain: 0, ring: ring < 0 ? f.ring : ring, x: p.x, z: p.z,
      long: dx * f.dirX + dz * f.dirZ, wide: dz * f.dirX - dx * f.dirZ,
      drift: 0.5 * (f.ax * f.dirX + f.az * f.dirZ) * f.land * f.land, skipped: f.skip,
    };
    this.casts++;
    if (points) this.hits++;
    this.here++;
    if (this.mode === 'best3') {
      const was = this.best[this.aim];
      if (!was || points > was.points) {
        this.best[this.aim] = res;
        res.best = points > 0;
        res.gain = points - (was?.points ?? 0);
      }
    }
    this.flight = null;
    return res;
  }

  /** Land a bobber that is still in the air right now (leaving mid-flight). */
  settle(): void { let guard = 0; while (this.flight && guard++ < 200) this.fly(1); }

  /** Practice: a ring that was hit glides to a new spot in its stretch of the bay. */
  shuffle(i: number): void {
    const r = this.rings[i], [a, b] = r.def.x;
    r.moveTo(r.home > (a + b) / 2 ? a + this.rand() * (b - a) * 0.4 : b - this.rand() * (b - a) * 0.4);
  }
}
