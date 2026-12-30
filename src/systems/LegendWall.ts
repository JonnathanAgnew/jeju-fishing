// The trophy wall at the Pier Sunset Restaurant: which Legendaries hang there, and what their brass plates say. Each mount
// shows the heaviest one landed. An empty mount is null and nothing else, so no screen can name what is missing.
import { LEGENDARIES } from '../config/fishData';
import type { LegendRecord } from '../state/GameState';

/** One mounted fish, in words ready to show. */
export interface LegendMount { id: string; name: string; weight: string; day: string; }

type Records = Record<string, LegendRecord>;

/** A landed fish's weight and day. Only one heavier than the record changes the wall; true when it did. */
export function recordLegend(records: Records, species: string, weightKg: number | undefined, day: number): boolean {
  if (!weightKg || !LEGENDARIES.some((l) => l.id === species) || weightKg <= (records[species]?.weight ?? 0)) return false;
  records[species] = { weight: weightKg, day };
  return true;
}

/** The four mounts in hanging order, null for a bare board. */
export function legendMounts(records: Records): (LegendMount | null)[] {
  return LEGENDARIES.map(({ id, name }) => {
    const r = records[id];
    return r ? { id, name, weight: `${Math.round(r.weight * 10) / 10} kg`, day: r.day === null ? 'Before the wall' : `Day ${r.day}` } : null;
  });
}

/** What a mount says up close and to a screen reader. */
export const mountWords = (m: LegendMount | null): { title: string; lines: string[] } =>
  (m ? { title: m.name, lines: [m.weight, m.day] } : { title: 'Bare board', lines: ['Nothing hangs here yet.'] });
