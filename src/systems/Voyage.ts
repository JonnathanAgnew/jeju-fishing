// The crossing as a clock: which shot is up, how far through it, and how dark the cut is. Both the 2D stage and
// the 3D set read it, so they always tell the same story.
import { SKIP_HOLD_SEC, VOYAGE_FADE, VOYAGE_SHOTS, type VoyageShot } from '../config/endingData';

export const VOYAGE_SEC = VOYAGE_SHOTS.reduce((s, v) => s + v.sec, 0);

export interface VoyageMoment {
  shot: VoyageShot;
  /** Seconds into the shot, and the same as 0..1. */
  t: number;
  k: number;
  /** How dark the picture is, 0..1. */
  veil: number;
  /** The light: dusk turning to night, 0..1, then night turning to dawn, 0..1. */
  night: number;
  dawn: number;
  done: boolean;
}

/** Night and dawn at the start and the end of each shot. */
const LIGHT: Record<VoyageShot, [night: [number, number], dawn: [number, number]]> = {
  leaving: [[0, 0.5], [0, 0]], window: [[0.6, 1], [0, 0]], night: [[1, 1], [0, 0.06]], dawn: [[1, 1], [0.2, 1]],
};

export function voyageAt(clock: number): VoyageMoment {
  let from = 0, i = 0;
  while (i < VOYAGE_SHOTS.length - 1 && clock >= from + VOYAGE_SHOTS[i].sec) { from += VOYAGE_SHOTS[i].sec; i++; }
  const { id, sec } = VOYAGE_SHOTS[i], t = Math.min(sec, Math.max(0, clock - from));
  const fadeIn = i === 0 ? VOYAGE_FADE.ends : VOYAGE_FADE.cut, fadeOut = i === VOYAGE_SHOTS.length - 1 ? VOYAGE_FADE.ends : VOYAGE_FADE.cut;
  const k = t / sec, [night, dawn] = LIGHT[id].map(([a, b]) => a + (b - a) * k);
  return { shot: id, t, k, night, dawn, veil: Math.max(0, 1 - t / fadeIn, 1 - (sec - t) / fadeOut), done: clock >= VOYAGE_SEC };
}

/** Counts an unbroken hold. Letting go starts over. */
export class HoldToSkip {
  private held = 0;
  /** 0..1 of the hold. */
  get progress(): number { return Math.min(1, this.held / SKIP_HOLD_SEC); }
  /** True once, on the step that completes the hold. */
  step(dt: number, down: boolean): boolean {
    const before = this.held;
    this.held = down ? this.held + dt : 0;
    return before < SKIP_HOLD_SEC && this.held >= SKIP_HOLD_SEC;
  }
}
