// Harbor Casting Derby rules, free of Phaser: wind, drifting rings, the flight of a cast, and the
// best-three score. Flights are closed-form in time, so the landing spot never depends on the frame rate.
import { CAST, DERBY, PURSES, RINGS, WIND, type Medal, type RingDef, type Zone } from '../config/derbyData';

export interface Vec { x: number; y: number; z: number; }
export interface Wind { knots: number; angle: number; } // angle 0 blows straight out to sea, PI back at the pier
export interface CastResult {
  zone: Zone; points: number;
  rank: number; // place among the best casts when it landed (1 = best), 0 = not one of them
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
/** Calm-wind power that reaches a distance at a middle arc: the tick on the power bar. */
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

export class DerbyRound {
  clock = 0;
  rings: DerbyRing[] = [];
  wind: Wind = { knots: 0, angle: 0 };
  casts = 0;
  hits = 0;
  best: CastResult[] = []; // the casts that count, best first
  aim = 0; // index of the ring the angler faces
  flight: Flight | null = null;

  constructor(private rand: () => number = Math.random) { this.reset(); }

  reset(): void {
    this.clock = this.rand() * 40;
    this.rings = RINGS.map((d) => new DerbyRing(d, this.rand() * Math.PI * 2, this.span(d.x)));
    this.casts = this.hits = 0; this.best = []; this.flight = null; this.aim = 0;
    this.wind = { knots: 3 + this.rand() * 3, angle: (this.rand() < 0.5 ? 0 : Math.PI) + (this.rand() - 0.5) * 0.5 }; // a gentle first read
  }

  private span([a, b]: [number, number]): number { return a + this.rand() * (b - a); }
  get score(): number { return this.best.reduce((s, r) => s + r.points, 0); }
  /** Points the next cast has to beat to count (0 while a place is still free). */
  get toBeat(): number { return this.best.length < DERBY.best ? 0 : this.best[DERBY.best - 1].points; }
  /** Wind along the casting line in knots: positive carries, negative holds back. */
  get tail(): number { return Math.cos(this.wind.angle) * this.wind.knots; }

  update(dt: number): void {
    this.clock += dt;
    if (!this.flight) for (const r of this.rings) r.update(dt);
  }

  newWind(): void {
    const was = this.tail;
    for (let i = 0; i < 30; i++) {
      this.wind = { knots: WIND.min + this.rand() * (WIND.max - WIND.min), angle: (this.rand() < 0.5 ? 0 : Math.PI) + (this.rand() - 0.5) * 2 * WIND.swing };
      if (Math.abs(this.tail - was) >= WIND.minChange) break;
    }
  }

  distanceTo(i = this.aim): number { const p = this.rings[i].at(this.clock); return Math.hypot(p.x, p.z); }

  launch(power: number, arcDeg: number): void {
    if (this.flight) return;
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

  zoneAt(x: number, z: number, clock = this.clock): { zone: Zone; ring: number } {
    for (let i = 0; i < this.rings.length; i++) {
      const p = this.rings[i].at(clock), d = Math.hypot(x - p.x, z - p.z), r = this.rings[i].def.r;
      if (d <= r.outer) return { zone: d <= r.gold ? 'gold' : d <= r.inner ? 'inner' : 'outer', ring: i };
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
      zone, points, rank: 0, gain: 0, ring: ring < 0 ? f.ring : ring, x: p.x, z: p.z,
      long: dx * f.dirX + dz * f.dirZ, wide: dz * f.dirX - dx * f.dirZ,
      drift: 0.5 * (f.ax * f.dirX + f.az * f.dirZ) * f.land * f.land, skipped: f.skip,
    };
    this.casts++;
    if (points) this.hits++;
    if (points > this.toBeat) {
      const was = this.score, at = this.best.findIndex((b) => points > b.points);
      this.best.splice(at < 0 ? this.best.length : at, 0, res);
      this.best.length = Math.min(this.best.length, DERBY.best);
      res.rank = this.best.indexOf(res) + 1;
      res.gain = this.score - was;
    }
    this.flight = null;
    return res;
  }

  /** Land a bobber that is still in the air right now (leaving mid-flight). */
  settle(): void { let guard = 0; while (this.flight && guard++ < 200) this.fly(1); }

  /** A ring that was hit glides to a new spot in its stretch of the bay. */
  shuffle(i: number): void {
    const r = this.rings[i], [a, b] = r.def.x;
    r.moveTo(r.home > (a + b) / 2 ? a + this.rand() * (b - a) * 0.4 : b - this.rand() * (b - a) * 0.4);
  }
}
