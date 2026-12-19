// Beach grill simulation: lid-driven temperature, per-slot cook progress, seasonings and toppings.
import Phaser from 'phaser';
import { DONENESS, DONENESS_THRESHOLDS, GRILL, GRILL_SLOTS, type Doneness, type Seasoning, type Topping } from '../config/cookingData';
import type { CaughtFish } from '../state/GameState';

export interface GrillSlot {
  fish: CaughtFish | null;
  seat: number; // which customer seat this fish is for
  cook: number; // 0-100
  seasoning: Seasoning;
  topping: Topping;
}

export function donenessOf(cook: number): Doneness {
  let d: Doneness = 'Raw';
  for (const stage of DONENESS) if (cook >= DONENESS_THRESHOLDS[stage]) d = stage;
  return d;
}

export class GrillMinigame {
  temp = GRILL.tempStart;
  lidClosed = false;
  slots: GrillSlot[] = Array.from({ length: GRILL_SLOTS }, () => ({ fish: null, seat: -1, cook: 0, seasoning: 'Plain', topping: 'None' }));

  update(dt: number): void {
    if (this.lidClosed) this.temp = Math.min(GRILL.tempMax, this.temp + GRILL.lidClosedRise * dt);
    else this.temp = Math.max(GRILL.tempMin, this.temp - GRILL.lidOpenFall * dt);
    const base = GRILL.cookRateAtMax * Math.pow(this.temp / 100, GRILL.cookExponent) * (this.lidClosed ? GRILL.lidClosedCookBonus : 1);
    for (const s of this.slots) {
      if (!s.fish) continue;
      s.cook = Math.min(100, s.cook + base * GRILL.tierCookMult[s.fish.tier] * dt);
    }
  }

  /** Temperature as shown on the thermometer, in Celsius. */
  get tempC(): number {
    const [lo, hi] = GRILL.displayTempC;
    return Math.round(Phaser.Math.Linear(lo, hi, (this.temp - GRILL.tempMin) / (GRILL.tempMax - GRILL.tempMin)));
  }

  place(fish: CaughtFish, seat: number): number {
    const i = this.slots.findIndex((s) => !s.fish);
    if (i < 0) return -1;
    this.slots[i] = { fish, seat, cook: 0, seasoning: 'Plain', topping: 'None' };
    return i;
  }

  take(i: number): GrillSlot {
    const s = this.slots[i];
    this.slots[i] = { fish: null, seat: -1, cook: 0, seasoning: 'Plain', topping: 'None' };
    return s;
  }
}
