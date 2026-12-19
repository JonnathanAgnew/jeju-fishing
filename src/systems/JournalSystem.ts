// Fish Journal bookkeeping: lifetime catch/plate stats, one-time milestone badges, rival milestones.
// Side effects are limited to `state` (journal, rivalsPassed, money). Saving is left to the caller.
import { FISH_TIERS, type FishTier } from '../config/fishData';
import {
  BEST_PLATE_GOALS, PERFECT_GOALS, RIVAL_BADGES, SPECIES_THRESHOLDS, TOTAL_CATCH_GOAL,
  badgeById, discoverId, speciesId,
} from '../config/journalData';
import { RIVALS } from '../config/rivalData';
import { state } from '../state/GameState';

export interface Award {
  id: string;
  title: string;
  detail: string;
  cash: number;
  sticker?: number; // RIVALS index for rival milestones
}

/** Award a journal badge once: records the id, pays its cash, returns the Award (or null if already held). */
function grant(id: string, out: Award[]): void {
  const j = state.journal;
  if (j.badges.includes(id)) return;
  const def = badgeById(id);
  if (!def) return;
  j.badges.push(id);
  state.money += def.cash;
  out.push({ id, title: def.title, detail: def.detail, cash: def.cash });
}

export const totalCaught = (): number => FISH_TIERS.reduce((s, t) => s + state.journal.caught[t], 0);

/** Next species threshold not yet reached for a tier (null when gold is done). */
export function nextSpeciesGoal(tier: FishTier): { goal: number; rank: number } | null {
  const n = state.journal.caught[tier];
  const rank = SPECIES_THRESHOLDS.findIndex((g) => n < g);
  return rank < 0 ? null : { goal: SPECIES_THRESHOLDS[rank], rank };
}

/** Call once per fish landed (before cooler selection, so released fish still count). */
export function recordCatch(tier: FishTier): Award[] {
  const out: Award[] = [];
  const j = state.journal;
  j.caught[tier] = (j.caught[tier] ?? 0) + 1;
  const n = j.caught[tier];
  if (n >= 1) grant(discoverId(tier), out);
  SPECIES_THRESHOLDS.forEach((g, r) => { if (n >= g) grant(speciesId(tier, r), out); });
  if (FISH_TIERS.every((t) => j.caught[t] > 0)) grant('all-species', out);
  if (totalCaught() >= TOTAL_CATCH_GOAL) grant(`total-${TOTAL_CATCH_GOAL}`, out);
  return out;
}

/** Call once per plate served, with its final payout and whether it was a perfect plate. */
export function recordPlate(payout: number, perfect: boolean): Award[] {
  const out: Award[] = [];
  const j = state.journal;
  if (payout > j.bestPlate) j.bestPlate = Math.round(payout);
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
    state.money += def.cash;
    out.push({ id: def.id, title: def.title, detail: def.detail, cash: def.cash, sticker: i });
  });
  return out;
}
