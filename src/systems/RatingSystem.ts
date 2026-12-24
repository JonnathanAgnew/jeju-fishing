// Order accuracy, payouts, nightly stars, reviews and the rival leaderboard.
import Phaser from 'phaser';
import {
  ACCURACY_WEIGHTS, BURNT_PAYS_ZERO, CRISPY_FLIP_TIP, DONENESS, DONENESS_ADJACENT_CREDIT, MIN_PAYOUT_FRACTION, STREAK_BONUS_PER_PLATE, TIGHT_PACK_TIP, type Doneness, type Seasoning, type Topping,
} from '../config/cookingData';
import { CRAVING_MULTIPLIER, speciesById, type FishTier } from '../config/fishData';
import { RATING, REVIEWER_NAMES, REVIEWS, RIVALS } from '../config/rivalData';
import type { BatchId } from '../config/truckData';
import type { GameState, ServedPlate } from '../state/GameState';

export interface Order { tier: FishTier; species: string; doneness: Doneness; seasoning: Seasoning; topping: Topping; }
export interface Plate { tier: FishTier; species: string; doneness: Doneness; seasoning: Seasoning; topping: Topping; }

export function donenessScore(got: Doneness, want: Doneness): number {
  if (got === 'Raw' || got === 'Burnt') return 0;
  const diff = Math.abs(DONENESS.indexOf(got) - DONENESS.indexOf(want));
  return diff === 0 ? 1 : diff === 1 ? DONENESS_ADJACENT_CREDIT : 0;
}

export function accuracy(plate: Plate, order: Order): number {
  // A burnt plate is inedible: no credit for seasoning or topping, and it counts as 0% satisfaction.
  if (plate.doneness === 'Burnt') return 0;
  return ACCURACY_WEIGHTS.doneness * donenessScore(plate.doneness, order.doneness)
    + ACCURACY_WEIGHTS.seasoning * (plate.seasoning === order.seasoning ? 1 : 0)
    + ACCURACY_WEIGHTS.topping * (plate.topping === order.topping ? 1 : 0);
}

/**
 * Plate payout. Burnt fish pay nothing; any other plate keeps the tip-jar minimum. `listPrice` replaces the
 * species' own price for dishes that sell for something else (the Food Truck's Po'Boys).
 */
export function payout(species: string, acc: number, craving: boolean, doneness?: Doneness, listPrice?: number): number {
  if (doneness === 'Burnt' && BURNT_PAYS_ZERO) return 0;
  const price = listPrice ?? speciesById(species).price;
  return Math.round(price * (craving ? CRAVING_MULTIPLIER : 1) * Math.max(MIN_PAYOUT_FRACTION, acc));
}

export interface PlateFacts {
  species: string; acc: number; craving: boolean;
  /** Grill doneness. A Food Truck plate has none. */
  doneness?: Doneness;
  /** See payout(). */
  listPrice?: number;
  /** Consecutive perfect plates including this one, 0 when it isn't perfect. */
  streak: number;
  tightPack: boolean; crispy: boolean;
}

/** What a plate earns before flat tips (juice, reef garnish). Bonuses add up, then multiply the base once. */
export function platePay(p: PlateFacts): { base: number; pay: number; streakBonus: number; flipTip: number } {
  const base = payout(p.species, p.acc, p.craving, p.doneness, p.listPrice);
  const streakBonus = p.streak > 0 ? (p.streak - 1) * STREAK_BONUS_PER_PLATE : 0;
  const flipTip = p.crispy && p.doneness !== 'Burnt' ? CRISPY_FLIP_TIP : 0;
  const tight = p.tightPack ? TIGHT_PACK_TIP : 0;
  return { base, pay: Math.round(base * (1 + streakBonus + tight + flipTip)), streakBonus, flipTip };
}

/** One plate's lines on the Night Receipt. They always add up to the plate's pay. */
export interface ReceiptPieces { listPrice: number; accuracyAdjust: number; craving: number; streak: number; flip: number; tight: number; }

/** Split what platePay() returned into receipt lines. `list` is the price the dish lists for before craving and accuracy. */
export function receiptPieces(r: { list: number; acc: number; burnt: boolean; base: number; pay: number; streakBonus: number; flipTip: number; tightPack: boolean }): ReceiptPieces {
  const listPrice = Math.round(r.list);
  const atAccuracy = r.burnt ? 0 : Math.round(r.list * Math.max(MIN_PAYOUT_FRACTION, r.acc));
  let streak = Math.round(r.base * r.streakBonus);
  let flip = Math.round(r.base * r.flipTip);
  let tight = r.pay - r.base - streak - flip;
  if (!r.tightPack && tight !== 0) {
    // Rounding residue without a tight-pack tip: fold it into whichever tip earned it.
    if (r.streakBonus > 0) streak += tight; else flip += tight;
    tight = 0;
  }
  return { listPrice, accuracyAdjust: atAccuracy - listPrice, craving: r.base - atAccuracy, streak, flip, tight };
}

export interface NightResult { earnings: number; avgSatisfaction: number; stars: number; newRating: number; }

export function scoreNight(served: ServedPlate[], prevRating: number): NightResult {
  const earnings = served.reduce((s, p) => s + p.payout, 0);
  const avg = served.length ? served.reduce((s, p) => s + p.accuracy, 0) / served.length : 0;
  const stars = served.length ? 1 + 4 * avg : RATING.emptyNightStars;
  const newRating = Phaser.Math.Clamp(prevRating * (1 - RATING.blendNew) + stars * RATING.blendNew, 1, 5);
  return { earnings, avgSatisfaction: avg, stars, newRating: Math.round(newRating * 10) / 10 };
}

export interface Review { author: string; stars: number; text: string; }

export function writeReviews(served: ServedPlate[], avg: number, batch: BatchId | null = null): Review[] {
  const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];
  const names = Phaser.Utils.Array.Shuffle([...REVIEWER_NAMES]);
  if (!served.length) return [{ author: names[0], stars: 1, text: REVIEWS.empty }];
  const band = avg >= 0.85 ? 'great' : avg >= 0.65 ? 'good' : avg >= 0.4 ? 'meh' : 'bad';
  const bandStars = { great: 5, good: 4, meh: 3, bad: 2 }[band];
  const out: Review[] = [{ author: names[0], stars: bandStars, text: pick(REVIEWS[band]) }];
  const burnt = served.some((p) => p.doneness === 'Burnt');
  const raw = served.some((p) => p.doneness === 'Raw');
  const happyCraving = served.some((p) => p.craving && p.accuracy >= 0.7);
  if (burnt) out.push({ author: names[1], stars: 1, text: REVIEWS.burnt });
  else if (raw) out.push({ author: names[1], stars: 1, text: REVIEWS.raw });
  else {
    const treats = [...(happyCraving ? [REVIEWS.craving] : []), ...(batch === 'golden' ? REVIEWS.bread : [])];
    if (treats.length) out.push({ author: names[1], stars: 5, text: pick(treats) });
  }
  return out;
}

export interface BoardRow { name: string; rating: number; you: boolean; }

export function leaderboard(state: GameState): BoardRow[] {
  const rows: BoardRow[] = RIVALS.map((r, i) => ({ name: r.name, rating: state.rivalRatings[i], you: false }));
  rows.push({ name: 'Your Beach Grill', rating: state.rating, you: true });
  return rows.sort((a, b) => b.rating - a.rating || (a.you ? -1 : 1));
}
