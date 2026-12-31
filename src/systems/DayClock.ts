// How long each fishing day lasts, the clock that runs it, and the mornings that announce a longer one.
import { DAY_LENGTHS } from '../config/gameConfig';
import { WEATHER } from '../config/weatherData';

const stepFor = (day: number) => [...DAY_LENGTHS].reverse().find((s) => day >= s.fromDay) ?? DAY_LENGTHS[0];

export const dayLength = (day: number): number => stepFor(day).seconds;

/** One day at sea. An `open` day has no clock and ends when the player says so. */
export class SeaDay {
  /** Seconds at sea so far. */
  atSea = 0;
  /** Seconds left on the clock. An open day never uses any up. */
  left: number;
  /** How long this day usually lasts. */
  readonly usual: number;

  constructor(day: number, readonly open = false) { this.left = this.usual = dayLength(day); }

  step(dt: number): void {
    this.atSea += dt;
    if (!this.open) this.left = Math.max(0, this.left - dt);
  }

  /** Time is up. */
  get over(): boolean { return !this.open && this.left <= 0; }

  /**
   * The countdown that weather runs on. Events start with 30 to 60 seconds of it left, so on an open day it counts down
   * from the two added together: the same event then starts 30 to 60 seconds in.
   */
  get weatherLeft(): number { return this.open ? WEATHER.startLeft[0] + WEATHER.startLeft[1] - this.atSea : this.left; }

  /** Rival boats have gone home, on a day that carries on without them. */
  get rivalsGone(): boolean { return this.open && this.atSea >= this.usual; }
}

/** The morning line on the first day of each longer length, or null on every other day. */
export function longerDayNews(day: number): string | null {
  const step = stepFor(day), before = DAY_LENGTHS[DAY_LENGTHS.indexOf(step) - 1];
  if (!before || step.fromDay !== day) return null;
  return `The days are getting longer: ${step.seconds} seconds at sea from today, ${step.seconds - before.seconds} more than before.`;
}
