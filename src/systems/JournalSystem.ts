// Fish Journal bookkeeping: lifetime catch/plate stats, one-time milestone badges, rival milestones.
// Side effects are limited to `state` (journal, legendRecords, rivalsPassed, money). Saving is left to the caller.
import { FISH_TIERS, SPECIES, speciesById } from '../config/fishData';
import {
  ALL_SPECIES_ID, BEST_PLATE_GOALS, PERFECT_GOALS, RIVAL_BADGES, SPECIES_THRESHOLDS, TOTAL_CATCH_GOAL,
  badgeById, discoverId, legendId, speciesId,
} from '../config/journalData';
import type { RegularId } from '../config/regularsData';
import type { TrophyGroup } from '../config/trophyData';
import { RIVALS } from '../config/rivalData';
import { emptyStats, state, type SpeciesStats } from '../state/GameState';
import { recordLegend } from './LegendWall';
import { noteNews } from './News';

export interface Award {
  id: string;
  title: string;
  detail: string;
  cash: number;
  sticker?: number; // RIVALS index for rival milestones
  regular?: RegularId; // whose new friendship rank this is
  /** A trophy's note: the emblem on it, the line over its name, and whether it comes up without a sound. */
  trophy?: { group: TrophyGroup; label: string; quiet?: boolean };
  /** Called as the toast comes up. */
  shown?: () => void;
}

/** Award a journal badge once: records the id, pays its cash, returns the Award (or null if already held). */
function grant(id: string, out: Award[]): void {
  const j = state.journal;
  if (j.badges.includes(id)) return;
  const def = badgeById(id);
  if (!def) return;
  j.badges.push(id);
  state.money += def.cash;
  if (def.cash) state.ledger.milestoneBounties.push({ title: def.title, cash: def.cash });
  out.push({ id, title: def.title, detail: def.detail, cash: def.cash });
}

export const totalCaught = (): number => FISH_TIERS.reduce((s, t) => s + state.journal.caught[t], 0);

/** Lifetime catches of one species. */
export const caughtOf = (species: string): number => state.journal.species[species] ?? 0;

/** Next medal threshold not yet reached for a species (null when gold is done). */
export function nextSpeciesGoal(species: string): { goal: number; rank: number } | null {
  const n = caughtOf(species);
  const rank = SPECIES_THRESHOLDS.findIndex((g) => n < g);
  return rank < 0 ? null : { goal: SPECIES_THRESHOLDS[rank], rank };
}

/** A species' logbook records (blank if never caught). */
export const statsOf = (species: string): SpeciesStats => state.journal.stats[species] ?? emptyStats();

function statsFor(species: string): SpeciesStats {
  const j = state.journal;
  return (j.stats[species] ??= emptyStats());
}

/** What happened on this catch, for the logbook records (v0.5 Pass 2). */
export interface CatchInfo { weightKg?: number; catchSec?: number; }

/** Call once per fish landed (before cooler selection, so released fish still count). */
export function recordCatch(species: string, info: CatchInfo = {}): Award[] {
  const out: Award[] = [];
  const j = state.journal;
  const sp = speciesById(species);
  j.caught[sp.tier] = (j.caught[sp.tier] ?? 0) + 1;
  j.species[sp.id] = (j.species[sp.id] ?? 0) + 1;
  const n = j.species[sp.id];
  const st = statsFor(sp.id);
  st.count = n;
  if (info.weightKg && info.weightKg > st.maxWeightKg) st.maxWeightKg = info.weightKg;
  if (info.catchSec && info.catchSec > 0 && (!st.fastestCatchSec || info.catchSec < st.fastestCatchSec)) st.fastestCatchSec = Math.round(info.catchSec * 10) / 10;
  if (sp.isLegendary) {
    recordLegend(state.legendRecords, sp.id, info.weightKg, state.day);
    noteNews(state, { kind: 'legendary', name: sp.name });
    grant(legendId(sp.id), out);
    if (totalCaught() >= TOTAL_CATCH_GOAL) grant(`total-${TOTAL_CATCH_GOAL}`, out);
    return out;
  }
  if (n >= 1) grant(discoverId(sp.id), out);
  SPECIES_THRESHOLDS.forEach((g, r) => { if (n >= g) grant(speciesId(sp.id, r), out); });
  if (SPECIES.every((s) => (j.species[s.id] ?? 0) > 0)) grant(ALL_SPECIES_ID, out);
  if (totalCaught() >= TOTAL_CATCH_GOAL) grant(`total-${TOTAL_CATCH_GOAL}`, out);
  return out;
}

/** Call once per plate served, with its final payout, whether it was perfect, and its species. */
export function recordPlate(payout: number, perfect: boolean, species?: string): Award[] {
  const out: Award[] = [];
  const j = state.journal;
  if (payout > j.bestPlate) j.bestPlate = Math.round(payout);
  if (species) {
    const st = statsFor(speciesById(species).id);
    if (payout > st.bestPlatePayout) st.bestPlatePayout = Math.round(payout);
  }
  if (perfect) j.perfectPlates += 1;
  for (const [n] of PERFECT_GOALS) if (j.perfectPlates >= n) grant(`perfect-${n}`, out);
  for (const [n] of BEST_PLATE_GOALS) if (j.bestPlate > n) grant(`plate-${n}`, out);
  return out;
}

/** Call after state.rating is updated: one-time award for each rival whose rating you now beat. */
export function checkRivalMilestones(): Award[] {
  const out: Award[] = [];
  RIVALS.forEach((r, i) => {
    if (state.rivalsPassed.includes(i)) return;
    const theirs = state.rivalRatings[i] ?? r.rating;
    if (state.rating <= theirs) return;
    const def = RIVAL_BADGES[i];
    state.rivalsPassed.push(i);
    noteNews(state, { kind: 'passed', name: r.name });
    state.money += def.cash;
    if (def.cash) state.ledger.milestoneBounties.push({ title: def.title, cash: def.cash });
    out.push({ id: def.id, title: def.title, detail: def.detail, cash: def.cash, sticker: i });
  });
  return out;
}
