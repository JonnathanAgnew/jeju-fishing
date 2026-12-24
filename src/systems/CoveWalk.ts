// Being at the cove: walking, sitting, fishing and what is close enough to use. No clock runs out here and nothing
// is won: a fish waits on the line for as long as you like, then goes back in the water.
import { COVE, LAZY_FISHING, type CoveSpot } from '../config/endingData';

export type CoveMode = 'stand' | 'walk' | 'sit' | 'fish' | 'look';

/** Height of the path at x. */
export function groundAt(x: number): number {
  const p = COVE.path;
  for (let i = 1; i < p.length; i++) {
    const [x0, y0] = p[i - 1], [x1, y1] = p[i];
    if (x <= x1) return y0 + (y1 - y0) * Math.max(0, (x - x0) / (x1 - x0));
  }
  return p[p.length - 1][1];
}

/** The spot nearest to x, whatever the distance. */
export const spotNear = (x: number): CoveSpot =>
  (Object.keys(COVE.spots) as CoveSpot[]).reduce((a, b) => (Math.abs(COVE.spots[b] - x) < Math.abs(COVE.spots[a] - x) ? b : a));

export class CoveWalk {
  x = COVE.walk.start;
  facing: 1 | -1 = 1;
  mode: CoveMode = 'stand';
  /** Something is on the line. */
  bite = false;
  private goal: number | null = null;
  private errand: CoveSpot | null = null;
  private nibble = 0;

  constructor(private rng: () => number = Math.random) {}

  get y(): number { return groundAt(this.x); }
  /** The spot in reach, or null out on the open sand. */
  get near(): CoveSpot | null {
    const s = spotNear(this.x);
    return Math.abs(COVE.spots[s] - this.x) <= COVE.reach ? s : null;
  }

  /** Walk to a point, and use a spot on arrival if one is given. Gets you up first. */
  walkTo(x: number, errand: CoveSpot | null = null): void {
    if (this.mode === 'look') return;
    this.getUp();
    this.goal = Math.min(COVE.walk.to, Math.max(COVE.walk.from, x));
    this.errand = errand;
  }

  /** `dir` is the held direction (-1, 0, 1). Returns the spot just reached on an errand, once. */
  step(dt: number, dir: number): CoveSpot | null {
    if (this.mode === 'look') return null;
    if (this.mode === 'fish' && !this.bite && (this.nibble -= dt) <= 0) this.bite = true;
    if (dir) { this.goal = null; this.errand = null; this.getUp(); }
    else if (this.goal === null) { if (this.mode === 'walk') this.mode = 'stand'; return null; }
    const left = this.goal === null ? Infinity : this.goal - this.x, way = dir || Math.sign(left), go = COVE.walk.speed * dt;
    if (way) this.facing = way > 0 ? 1 : -1;
    if (Math.abs(left) <= go) {
      this.x = this.goal!;
      this.goal = null;
      this.mode = 'stand';
      const at = this.errand;
      this.errand = null;
      return at;
    }
    this.x = Math.min(COVE.walk.to, Math.max(COVE.walk.from, this.x + way * go));
    this.mode = 'walk';
    return null;
  }

  sit(): void { this.settle('hammock', 'sit', 1); }
  look(): void { this.settle('photo', 'look', -1); }
  cast(): void {
    this.settle('fish', 'fish', -1);
    const [a, b] = LAZY_FISHING.nibble;
    this.bite = false;
    this.nibble = a + (b - a) * this.rng();
  }
  /** Lift the rod: true when there was a fish on it. */
  reel(): boolean {
    const got = this.mode === 'fish' && this.bite;
    this.getUp();
    return got;
  }
  getUp(): void {
    if (this.mode !== 'walk') this.mode = 'stand';
    this.bite = false;
  }
  private settle(spot: CoveSpot, mode: CoveMode, facing: 1 | -1): void {
    this.x = COVE.spots[spot];
    this.goal = null;
    this.errand = null;
    this.mode = mode;
    this.facing = facing;
  }
}
