// Beach grill simulation: lid-driven temperature, per-slot cook progress, seasonings and toppings.
import Phaser from 'phaser';
import { DONENESS, DONENESS_THRESHOLDS, FAN, FLIP, GRILL, type Doneness, type Seasoning, type Topping } from '../config/cookingData';
import type { CaughtFish } from '../state/GameState';

export interface GrillSlot {
  fish: CaughtFish | null;
  seat: number; // which customer seat this fish is for
  cook: number; // 0-100
  seasoning: Seasoning;
  topping: Topping;
  /** v0.5 spatula flip: null until flipped, then how well it landed. */
  flip: FlipGrade | null;
}

export type FlipGrade = 'crispy' | 'nice';
const emptySlot = (): GrillSlot => ({ fish: null, seat: -1, cook: 0, seasoning: 'Plain', topping: 'None', flip: null });

export function donenessOf(cook: number): Doneness {
  let d: Doneness = 'Raw';
  for (const stage of DONENESS) if (cook >= DONENESS_THRESHOLDS[stage]) d = stage;
  return d;
}

export class GrillMinigame {
  temp = GRILL.tempStart;
  lidClosed = false;
  readonly slots: GrillSlot[];

  /** `slotCount` comes from the owned grill (state.grill.slots). It is the only thing a grill tier changes. */
  constructor(slotCount: number) {
    this.slots = Array.from({ length: slotCount }, emptySlot);
  }

  /** 0-100 grill temperature that shows as `c` degrees on the thermometer. */
  static tempForC(c: number): number {
    const [lo, hi] = GRILL.displayTempC;
    return GRILL.tempMin + ((c - lo) / (hi - lo)) * (GRILL.tempMax - GRILL.tempMin);
  }

  /** Closed-lid heating rate at a temperature: fast warm-up, then an asymptotic taper toward max. */
  static riseRate(temp: number): number {
    const start = GrillMinigame.tempForC(GRILL.taperStartC);
    const blendEnd = GrillMinigame.tempForC(GRILL.taperStartC + GRILL.taperBlendC);
    if (temp <= start) return GRILL.lidClosedRise;
    const taper = Math.pow(Math.max(0, (GRILL.tempMax - temp) / (GRILL.tempMax - start)), GRILL.taperExponent);
    const blend = Phaser.Math.Clamp((temp - start) / (blendEnd - start), 0, 1);
    const k = blend * blend * (3 - 2 * blend); // smoothstep
    return GRILL.lidClosedRise * Phaser.Math.Linear(1, taper, k);
  }

  update(dt: number): void {
    if (this.lidClosed) this.temp = Math.min(GRILL.tempMax, this.temp + GrillMinigame.riseRate(this.temp) * dt);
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
    this.slots[i] = { ...emptySlot(), fish, seat };
    return i;
  }

  take(i: number): GrillSlot {
    const s = this.slots[i];
    this.slots[i] = emptySlot();
    return s;
  }

  /** Flip ring state for a slot: 0..1 ring closing toward the sweet spot (1 = closed), or null when no ring shows. */
  flipRing(i: number): number | null {
    const s = this.slots[i];
    if (!s.fish || s.flip || this.lidClosed) return null;
    if (s.cook < FLIP.ringFrom || s.cook > FLIP.ringUntil) return null;
    return Phaser.Math.Clamp((s.cook - FLIP.ringFrom) / (FLIP.sweet - FLIP.ringFrom), 0, 1);
  }

  /** Flip slot i if its ring is showing. Returns the grade, or null when there is nothing to flip. */
  flip(i: number): FlipGrade | null {
    if (this.flipRing(i) === null) return null;
    const s = this.slots[i];
    s.flip = Math.abs(s.cook - FLIP.sweet) <= FLIP.sweetWindow ? 'crispy' : 'nice';
    return s.flip;
  }

  /** One wave of the bamboo fan: a heat burst of FAN.heatC degrees on the thermometer. */
  fan(): void {
    const [lo, hi] = GRILL.displayTempC;
    this.temp = Math.min(GRILL.tempMax, this.temp + (FAN.heatC / (hi - lo)) * (GRILL.tempMax - GRILL.tempMin));
  }
}
