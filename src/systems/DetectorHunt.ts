// Metal detector rules, free of Phaser: where things are buried, how the walker and the coil move, how
// strong the signal is and what a dig turns up. The scene draws it. Tuning: config/detectorData.ts.
import { BEACH, FINDS, FIND_KINDS, HUNT, MAX_PER_SESSION, type FindKind, type RelicKind } from '../config/detectorData';

export interface Find { kind: FindKind; cash: number; relic?: RelicKind; }
export interface Target extends Find { x: number; found: boolean; loose: boolean; }
export type DigResult = { result: 'hit' | 'near'; target: Target } | { result: 'empty' };

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

function rollKind(rnd: () => number): FindKind {
  let r = rnd() * FIND_KINDS.reduce((s, k) => s + FINDS[k].weight, 0);
  for (const k of FIND_KINDS) if ((r -= FINDS[k].weight) < 0) return k;
  return 'coins';
}

/** Bury 4 or 5 things, spread along the beach so their signals never overlap. */
export function buryTargets(rnd: () => number = Math.random): Target[] {
  const [lo, hi] = HUNT.targets;
  const n = lo + Math.floor(rnd() * (hi - lo + 1));
  const free = BEACH.targetTo - BEACH.targetFrom - (n - 1) * BEACH.spacing;
  const xs = Array.from({ length: n }, () => rnd() * free).sort((a, b) => a - b).map((v, i) => Math.round(BEACH.targetFrom + v + i * BEACH.spacing));
  const seen: Partial<Record<FindKind, number>> = {};
  return xs.map((x) => {
    let kind = rollKind(rnd);
    if ((seen[kind] ?? 0) >= (MAX_PER_SESSION[kind] ?? Infinity)) kind = 'coins';
    seen[kind] = (seen[kind] ?? 0) + 1;
    const [a, b] = FINDS[kind].cash;
    return {
      x, kind, cash: a + Math.floor(rnd() * (b - a + 1)), found: false, loose: false,
      relic: kind === 'relic' ? (rnd() < 0.5 ? 'hareubang' : 'celadon') : undefined,
    };
  });
}

export class DetectorHunt {
  targets: Target[];
  battery = HUNT.battery;
  x = BEACH.startX;
  v = 0;
  face: 1 | -1 = 1;
  /** Where the detector points, easing between -1 (left) and 1 (right). */
  aim = 1;
  private back = 0;
  private held = 0;

  constructor(rnd: () => number = Math.random) { this.targets = buryTargets(rnd); }

  get coilX(): number { return this.x + this.aim * HUNT.reach; }
  get left(): number { return this.targets.filter((t) => !t.found).length; }
  get finds(): Target[] { return this.targets.filter((t) => t.found); }
  get total(): number { return this.finds.reduce((s, t) => s + t.cash, 0); }

  private nearest(): { t: Target; d: number } | null {
    let best: { t: Target; d: number } | null = null;
    for (const t of this.targets) {
      const d = Math.abs(t.x - this.coilX);
      if (!t.found && (!best || d < best.d)) best = { t, d };
    }
    return best;
  }

  /** 0 (nothing) to 1 (right on top of it). */
  signal(): number {
    const n = this.nearest();
    if (!n || n.d >= HUNT.range) return 0;
    return clamp((HUNT.range - n.d) / (HUNT.range - HUNT.clean), 0, 1) ** HUNT.signalCurve;
  }

  /** Steer with the keys: a tap is a small step, holding builds up to a full walk. */
  walkKeys(dt: number, dir: -1 | 0 | 1): void {
    this.held = dir ? this.held + dt : 0;
    if (dir && dir !== this.face) {
      this.back += Math.abs(this.v) * dt;
      if (this.back > HUNT.backstep) { this.face = dir; this.back = 0; }
    } else if (dir) this.back = 0;
    this.move(dt, dir * Math.min(1, 0.4 + this.held * 1.8));
  }

  /** Steer toward a point on the beach: the coil ends up under it. */
  walkTo(dt: number, x: number): void {
    this.back = this.held = 0;
    if ((x - this.x) * this.face < -8) this.face = this.face === 1 ? -1 : 1;
    const d = x - (this.x + this.face * HUNT.reach);
    this.move(dt, Math.abs(d) < 1.5 ? 0 : Math.sign(d) * clamp(Math.abs(d) / 30, 0.12, 1));
  }

  private move(dt: number, want: number): void {
    const goal = want * HUNT.speed;
    const rate = (Math.abs(goal) < Math.abs(this.v) || goal * this.v < 0 ? HUNT.brake : HUNT.accel) * dt;
    this.v += clamp(goal - this.v, -rate, rate);
    const x = clamp(this.x + this.v * dt, BEACH.minX, BEACH.maxX);
    if (x !== this.x + this.v * dt) this.v = 0;
    this.x = x;
    this.aim += clamp(this.face - this.aim, -HUNT.swing * dt, HUNT.swing * dt);
  }

  stop(): void { this.v = 0; this.held = 0; }

  /** Dig under the coil. A near miss loosens the target; a miss costs battery. */
  dig(): DigResult {
    const n = this.nearest();
    if (n && n.d <= HUNT.near) {
      if (n.d <= HUNT.clean || n.t.loose) { n.t.found = true; return { result: 'hit', target: n.t }; }
      n.t.loose = true;
      return { result: 'near', target: n.t };
    }
    this.battery = Math.max(0, this.battery - HUNT.emptyDigCost);
    return { result: 'empty' };
  }
}
