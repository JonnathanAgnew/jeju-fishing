// The Logbook's trophy shelf: what has been counted toward it and what has been won.
import type { NightLocation } from '../config/truckData';

/** Lifetime tallies the rest of the save doesn't already keep. */
export interface TrophyCounts {
  flips: number;
  packedNights: number;
  goldenBatches: number;
  pours: number;
  petDays: number;
  /** The last day counted in `petDays`. */
  lastPetDay: number;
  /** Weather events with a catch in them. */
  weather: string[];
  /** Locations with a five-star night. */
  starred: NightLocation[];
  trending: number;
  platters: { market: number; surf: number };
  photos: number;
}
export const emptyTrophyCounts = (): TrophyCounts => ({
  flips: 0, packedNights: 0, goldenBatches: 0, pours: 0, petDays: 0, lastPetDay: 0, weather: [], starred: [], trending: 0,
  platters: { market: 0, surf: 0 }, photos: 0,
});
