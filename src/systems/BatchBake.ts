// The Batch Bake that opens a Food Truck night: knead, score, butter, bake. One button plays all of it. Nothing here
// draws, no step starts before its press, and no bake can fail. Numbers live in config/truckData.ts.
import { BAKE, BATCHES, type BatchDef, type BakeGrade } from '../config/truckData';
import type { GameState } from '../state/GameState';

export type BakeStep = 'knead' | 'score' | 'butter' | 'bake' | 'done';

const EDGE = 1e-6;

/** Grade a press that landed `off` seconds from its mark, early or late. */
export function gradeTiming(off: number): BakeGrade {
  const d = Math.abs(off) - EDGE;
  return d <= BAKE.perfect ? 'perfect' : d <= BAKE.good ? 'good' : 'rough';
}

/** Grade a tray pulled at a crust of 0-100. */
export function gradeCrust(crust: number): BakeGrade {
  const inside = ([lo, hi]: readonly [number, number]) => crust >= lo - EDGE && crust <= hi + EDGE;
  return inside(BAKE.golden) ? 'perfect' : inside(BAKE.fine) ? 'good' : 'rough';
}

/** A bake's score, 0-6: each step adds the average of its presses. */
export function bakeScore(steps: readonly (readonly BakeGrade[])[]): number {
  return steps.reduce((sum, s) => sum + (s.length ? s.reduce((a, g) => a + BAKE.points[g], 0) / s.length : 0), 0);
}

export const batchFor = (score: number): BatchDef => BATCHES.find((b) => score >= b.score - EDGE) ?? BATCHES[BATCHES.length - 1];

export class BatchBake {
  step: BakeStep = 'knead';
  /** The step's marker is gliding, or the tray is in the oven. */
  running = false;
  readonly folds: BakeGrade[] = [];
  readonly cuts: BakeGrade[] = [];
  readonly pulls: BakeGrade[] = [];
  /** How far the loaves are buttered, 0-1. */
  butter = 0;
  /** The bake was skipped (Quick bake). */
  quick = false;
  private t = 0;
  private holding = false;
  /** Seconds a press already played ahead of the next frame. */
  private ahead = 0;

  get done(): boolean { return this.step === 'done'; }
  get score(): number { return bakeScore([this.folds, this.cuts, this.pulls]); }
  get batch(): BatchDef | null { return this.done ? batchFor(this.score) : null; }

  /** Where the gliding marker is across the dough or loaf, 0-1. */
  get marker(): number {
    const u = (this.t / BAKE.cross) % 2;
    return u < 1 ? u : 2 - u;
  }
  /** Where the next press should land, 0-1 across. */
  get mark(): number { return this.step === 'score' ? BAKE.cutMarks[Math.min(this.cuts.length, BAKE.cutMarks.length - 1)] : 0.5; }
  /** Crust on the tray, 0-100. */
  get crust(): number { return this.step === 'bake' && this.running ? Math.min(100, (this.t / BAKE.time) * 100) : 0; }

  update(dt: number): void {
    const used = Math.min(dt, this.ahead);
    this.ahead -= used;
    this.advance(dt - used);
  }

  private advance(dt: number): void {
    if (this.step === 'butter') {
      if (this.holding) this.butter = Math.min(1, this.butter + dt / BAKE.butterTime);
      if (this.butter >= 1) this.next('bake');
      return;
    }
    if (!this.running) return;
    this.t += dt;
    if (this.step === 'bake' && this.crust >= 100) this.pull('rough');
  }

  private next(step: BakeStep): void { this.step = step; this.running = false; this.t = 0; }
  private pull(g: BakeGrade): void { this.pulls.push(g); this.next('done'); }

  /**
   * Space or a click goes down, `since` seconds after the last frame. The first press of a step starts it. Returns the
   * grade when the press earned one.
   */
  press(since = 0): BakeGrade | null {
    if (this.done) return null;
    this.advance(since);
    this.ahead += since;
    if (this.step === 'butter') { this.holding = true; return null; }
    if (this.done) return null;
    if (!this.running) { this.running = true; this.t = 0; return null; }
    if (this.step === 'bake') { const g = gradeCrust(this.crust); this.pull(g); return g; }
    const g = gradeTiming((this.marker - this.mark) * BAKE.cross), into = this.step === 'knead' ? this.folds : this.cuts;
    into.push(g);
    this.t = 0;
    if (this.step === 'knead' && this.folds.length >= BAKE.folds) this.next('score');
    else if (this.step === 'score' && this.cuts.length >= BAKE.cutMarks.length) this.next('butter');
    return g;
  }

  release(): void { this.holding = false; }

  /** Skip to a Homemade Batch. */
  skip(): void {
    if (this.done) return;
    this.quick = true;
    this.folds.length = this.cuts.length = this.pulls.length = 0;
    this.next('done');
  }
}

/** Quick bake is offered once a truck night with a bake has been paid out. */
export const quickBakeOffered = (s: GameState): boolean => s.bakedBefore;

/** Call when the night is paid out. */
export function settleBake(s: GameState): void { if (s.batchTonight) s.bakedBefore = true; }
