// How long each fishing day lasts, and the mornings that announce a longer one.
import { DAY_LENGTHS } from '../config/gameConfig';

const stepFor = (day: number) => [...DAY_LENGTHS].reverse().find((s) => day >= s.fromDay) ?? DAY_LENGTHS[0];

export const dayLength = (day: number): number => stepFor(day).seconds;

/** The morning line on the first day of each longer length, or null on every other day. */
export function longerDayNews(day: number): string | null {
  const step = stepFor(day), before = DAY_LENGTHS[DAY_LENGTHS.indexOf(step) - 1];
  if (!before || step.fromDay !== day) return null;
  return `The days are getting longer: ${step.seconds} seconds at sea from today, ${step.seconds - before.seconds} more than before.`;
}
