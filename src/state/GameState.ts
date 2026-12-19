// Runtime game state: persistent progress + the current day's catch/cooler/night results.
import { CRAVINGS_PER_DAY, CRAVING_WEIGHTS, FISH, FISH_TIERS, type FishTier } from '../config/fishData';
import { STARTING_MONEY, STARTING_RATING } from '../config/gameConfig';
import { BOATS, RODS } from '../config/upgradeData';
import { RIVALS } from '../config/rivalData';

export interface CaughtFish { id: number; tier: FishTier; }

export interface ServedPlate {
  tier: FishTier;
  accuracy: number; // 0-1
  payout: number;
  craving: boolean;
  doneness: string;
  targetDoneness: string;
}

export interface SaveData {
  day: number;
  money: number;
  boatLevel: number;
  rodLevel: number;
  rating: number;
  totalEarned: number;
  cravings: FishTier[];
  rivalRatings: number[];
}

let nextFishId = 1;

export class GameState {
  day = 1;
  money = STARTING_MONEY;
  boatLevel = 1;
  rodLevel = 1;
  rating = STARTING_RATING;
  totalEarned = 0;
  cravings: FishTier[] = [];
  rivalRatings: number[] = RIVALS.map((r) => r.rating);

  // Per-day, not saved.
  caught: CaughtFish[] = [];
  cooler: CaughtFish[] = [];
  served: ServedPlate[] = [];
  unserved = 0;
  lastNight = { earnings: 0, stars: 0, prevRating: STARTING_RATING };

  get boat() { return BOATS[this.boatLevel - 1]; }
  get rod() { return RODS[this.rodLevel - 1]; }
  get capacity() { return this.boat.capacity; }

  newGame(): void {
    Object.assign(this, new GameState());
    this.rollCravings();
  }

  startDay(): void {
    this.caught = [];
    this.cooler = [];
    this.served = [];
    this.unserved = 0;
    if (this.cravings.length !== CRAVINGS_PER_DAY) this.rollCravings();
  }

  rollCravings(): void {
    const pool = [...FISH_TIERS];
    const picks: FishTier[] = [];
    while (picks.length < CRAVINGS_PER_DAY && pool.length) {
      const total = pool.reduce((s, t) => s + CRAVING_WEIGHTS[t], 0);
      let r = Math.random() * total;
      let idx = 0;
      for (; idx < pool.length; idx++) {
        r -= CRAVING_WEIGHTS[pool[idx]];
        if (r <= 0) break;
      }
      idx = Math.min(idx, pool.length - 1);
      picks.push(pool[idx]);
      pool.splice(idx, 1);
    }
    this.cravings = picks.sort((a, b) => a - b);
  }

  isCraving(tier: FishTier): boolean { return this.cravings.includes(tier); }

  addCatch(tier: FishTier): CaughtFish {
    const f = { id: nextFishId++, tier };
    this.caught.push(f);
    return f;
  }

  static slotsOf(list: CaughtFish[]): number {
    return list.reduce((s, f) => s + FISH[f.tier].slots, 0);
  }

  advanceDay(): void {
    this.day += 1;
    this.rollCravings();
    // Rivals drift a little each day.
    this.rivalRatings = this.rivalRatings.map((r, i) => {
      const d = (Math.random() * 2 - 1) * RIVALS[i].drift;
      return Math.max(1, Math.min(5, Math.round((r + d) * 10) / 10));
    });
  }

  toSave(): SaveData {
    return {
      day: this.day, money: this.money, boatLevel: this.boatLevel, rodLevel: this.rodLevel,
      rating: this.rating, totalEarned: this.totalEarned, cravings: this.cravings, rivalRatings: this.rivalRatings,
    };
  }

  fromSave(d: SaveData): void {
    this.day = d.day ?? 1;
    this.money = d.money ?? 0;
    this.boatLevel = Math.min(BOATS.length, Math.max(1, d.boatLevel ?? 1));
    this.rodLevel = Math.min(RODS.length, Math.max(1, d.rodLevel ?? 1));
    this.rating = d.rating ?? STARTING_RATING;
    this.totalEarned = d.totalEarned ?? 0;
    this.cravings = Array.isArray(d.cravings) ? d.cravings : [];
    this.rivalRatings = Array.isArray(d.rivalRatings) && d.rivalRatings.length === RIVALS.length
      ? d.rivalRatings : RIVALS.map((r) => r.rating);
    if (this.cravings.length !== CRAVINGS_PER_DAY) this.rollCravings();
  }
}

export const state = new GameState();
