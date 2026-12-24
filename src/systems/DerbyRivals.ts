// The three anglers who cast beside you in a scored derby round. They play the same rings by the same rules in the same
// wind. Every throw is worked out when the round starts, so your pace never changes a score; this then plays them back
// as quick-casts while you aim. They never touch the purse.
import { CAST, DERBY, DERBY_RIVALS, QUICK_CAST, RINGS, type DerbyRivalDef, type Zone } from '../config/derbyData';
import { airtime, calmPower, zoneOf, type DerbyRound } from './DerbyCast';
import { daySeed, seeded, type Rng } from './Weather';

/** One throw: where it lands against the ring's center, and what it's worth. */
export interface RivalCast { dx: number; dz: number; zone: Zone; points: number; }
export interface RivalEvent { kind: 'throw' | 'splash'; rival: number; ring: number; cast: RivalCast; }
interface Queued { at: number; thrown: boolean; rival: number; ring: number; cast: RivalCast; }

export interface Standing { name: string; color: number; score: number; place: number; you: boolean; }

const MIDDLE_ARC = (CAST.arcMin + CAST.arcMax) / 2;

function bell(rng: Rng): number { return Math.sqrt(-2 * Math.log(1 - rng())) * Math.cos(Math.PI * 2 * rng()); }

/** A rival's casts at one ring: up to three, stopping at a gold. It reads the wind better with every cast. */
function castsAt(def: DerbyRivalDef, round: DerbyRound, ring: number, moment: number, rng: Rng): RivalCast[] {
  const at = round.rings[ring].at(moment), wind = round.winds[ring];
  const t = airtime(calmPower(Math.hypot(at.x, at.z)), MIDDLE_ARC), push = 0.5 * CAST.windPush * wind.knots * t * t;
  const out: RivalCast[] = [];
  while (out.length < DERBY.chances && out[out.length - 1]?.zone !== 'gold') {
    const misread = def.misread / (out.length + 1);
    const dx = bell(rng) * def.stray + Math.cos(wind.angle) * push * misread, dz = bell(rng) * def.stray * 0.6 + Math.sin(wind.angle) * push * misread;
    const zone = zoneOf(Math.hypot(dx, dz), RINGS[ring].r);
    out.push({ dx, dz, zone, points: zone === 'miss' ? 0 : DERBY.points[zone] + DERBY.reach[RINGS[ring].id] });
  }
  return out;
}

export class DerbyRivals {
  /** casts[rival][ring]: the whole round, settled before the first cast. */
  readonly casts: RivalCast[][][];
  private shown: number[][] = DERBY_RIVALS.map(() => RINGS.map(() => 0)); // best points splashed so far, by rival and ring
  private queue: Queued[] = [];
  private clock = 0;

  constructor(round: DerbyRound, rng: Rng) {
    const moment = round.clock;
    this.casts = DERBY_RIVALS.map((def) => RINGS.map((_, ring) => castsAt(def, round, ring, moment, rng)));
  }

  static forDay(round: DerbyRound, day: number, n: number): DerbyRivals { return new DerbyRivals(round, seeded(daySeed(day, 500 + n))); }

  /** You start on a ring: the rivals start on it too, one quick-cast after another. */
  startRing(ring: number): void {
    for (let c = 0; c < DERBY.chances; c++) {
      this.casts.forEach((rings, rival) => {
        const cast = rings[ring][c];
        if (cast) this.queue.push({ at: this.clock + QUICK_CAST.first + (c * this.casts.length + rival) * QUICK_CAST.gap, thrown: false, rival, ring, cast });
      });
    }
  }

  /** You finished your ring: every cast still to come goes out now, and has splashed down within a second. */
  finishRing(): void {
    const waiting = this.queue.filter((q) => !q.thrown);
    waiting.forEach((q, i) => { q.at = Math.min(q.at, this.clock + (i / waiting.length) * QUICK_CAST.rush); });
  }

  /** Advance the show by one frame and return what happened in it, in order. */
  update(dt: number): RivalEvent[] {
    this.clock += dt;
    const out: RivalEvent[] = [];
    for (const q of this.queue) {
      const { rival, ring, cast } = q;
      if (!q.thrown && this.clock >= q.at) { q.thrown = true; out.push({ kind: 'throw', rival, ring, cast }); }
      if (this.clock >= q.at + QUICK_CAST.flight) {
        this.shown[rival][ring] = Math.max(this.shown[rival][ring], cast.points);
        out.push({ kind: 'splash', rival, ring, cast });
      }
    }
    this.queue = this.queue.filter((q) => this.clock < q.at + QUICK_CAST.flight);
    return out;
  }

  /** No cast is waiting or in the air. */
  get idle(): boolean { return !this.queue.length; }

  /** What rival `i` finishes the round with. */
  total(i: number): number { return this.casts[i].reduce((s, ring) => s + Math.max(...ring.map((c) => c.points)), 0); }
  /** What the board shows for rival `i` now. */
  score(i: number): number { return this.shown[i].reduce((a, b) => a + b, 0); }

  /** All four, best first; a tie goes to you. `final` uses the rivals' whole round. */
  standings(yours: number, final = false): Standing[] {
    const rows = [{ name: 'You', color: 0xffffff, score: yours, you: true }, ...DERBY_RIVALS.map((d, i) => ({ name: d.name, color: d.color, score: final ? this.total(i) : this.score(i), you: false }))];
    return rows.sort((a, b) => b.score - a.score || Number(b.you) - Number(a.you)).map((r, i) => ({ ...r, place: i + 1 }));
  }
}
