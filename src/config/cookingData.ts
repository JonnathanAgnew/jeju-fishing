// Grill heat, cook stages, seasonings/toppings, and payout accuracy weights.
import type { FishTier } from './fishData';

export const MAX_SEATED_CUSTOMERS = 3;

export const DONENESS = ['Raw', 'Light Sear', 'Medium', 'Well-Blackened', 'Burnt'] as const;
export type Doneness = (typeof DONENESS)[number];
export const ORDERABLE_DONENESS: Doneness[] = ['Light Sear', 'Medium', 'Well-Blackened'];

// Cook progress 0-100. Stage begins at these thresholds.
// Orderable windows shrink each step: Light Sear 28 wide, Medium 18, Well-Blackened 11.
export const DONENESS_THRESHOLDS: Record<Doneness, number> = {
  Raw: 0, 'Light Sear': 22, Medium: 50, 'Well-Blackened': 68, Burnt: 79,
};

export const SEASONINGS = ['Plain', 'Salt & Pepper', 'Old Bay Spice', 'Garlic & Herb', 'Jeju Chili Rub'] as const;
export const TOPPINGS = ['None', 'Soy Sauce', 'Mayo', 'Tartar Sauce', 'Citrus Ponzu'] as const;
export type Seasoning = (typeof SEASONINGS)[number];
export type Topping = (typeof TOPPINGS)[number];
export const SEASONING_COLORS: Record<Seasoning, number> = {
  Plain: 0xdddddd, 'Salt & Pepper': 0x8a8a8a, 'Old Bay Spice': 0xd4882a, 'Garlic & Herb': 0x7cc456, 'Jeju Chili Rub': 0xe0402a,
};
export const TOPPING_COLORS: Record<Topping, number> = {
  None: 0x555555, 'Soy Sauce': 0x5a3420, Mayo: 0xfff2c0, 'Tartar Sauce': 0xe8e8b0, 'Citrus Ponzu': 0xffb830,
};

export const GRILL = {
  tempMin: 35, // floor with the lid open (0-100 scale)
  tempMax: 100,
  tempStart: 60,
  lidClosedRise: 10, // temp/s gained with the lid closed below the taper (v0.2: halved from 20)
  // v0.3 tapered heat: full speed up to taperStartC, then the rise rate eases off asymptotically,
  // rate = lidClosedRise * ((max - t) / (max - taperStart)) ^ taperExponent, so it never rockets to max.
  // taperBlendC smooths the hand-off so there is no kink in the curve at taperStartC.
  taperStartC: 180,
  taperBlendC: 20, // the taper fades in over 180-200 C
  taperExponent: 1.6,
  lidOpenFall: 5.5, // temp/s lost with the lid open (v0.2: halved from 11)
  cookRateAtMax: 9.5, // progress/s at temp 100
  cookExponent: 1.4, // cook rate = max * (temp/100)^exp
  lidClosedCookBonus: 1.3, // extra multiplier while the lid traps heat
  tierCookMult: { 1: 1.15, 2: 1.0, 3: 0.88, 4: 0.78, 5: 0.68 } as Record<FishTier, number>,
  displayTempC: [90, 340] as [number, number], // thermometer label range in C
};

// Accuracy = weighted sum. Doneness: exact = 1, one stage off (not raw/burnt) = partial, raw/burnt = 0.
export const ACCURACY_WEIGHTS = { doneness: 0.5, seasoning: 0.25, topping: 0.25 };
export const DONENESS_ADJACENT_CREDIT = 0.45;
export const PERFECT_ACCURACY = 0.999; // at or above this a plate counts as 100% perfect
// Perfect-plate streak: each consecutive perfect plate after the first adds this much payout (x2 = +10%, x3 = +20%...).
export const STREAK_BONUS_PER_PLATE = 0.1;
/** v0.4 Fresh-Packed tip: +10% on every plate tonight when the cooler's usable ice tiles were 100% filled. */
export const TIGHT_PACK_TIP = 0.1;
export const DOUBLE_CLICK_MS = 350; // two clicks on the same fish or guest within this = instant serve
export const SERVE_FLY_MS = 320; // plate flight from the grill to the guest
export const AUTO_END_NIGHT_DELAY = 1.8; // s after the last plate before the night summary opens
export const MIN_PAYOUT_FRACTION = 0.1; // even a bad plate pays this fraction (tip jar mercy), except burnt ones
export const BURNT_PAYS_ZERO = true; // v0.3: a Burnt plate pays $0 and scores 0% satisfaction

// How customers pick orders: seasoning/topping weights (index aligned with arrays above).
export const SEASONING_WEIGHTS = [15, 25, 20, 20, 20];
export const TOPPING_WEIGHTS = [15, 25, 15, 20, 25];

// ---------- v0.5 hands-on grill ----------

/**
 * Mid-cook spatula flip. Side 1 cooks to `sweet`; a golden ring tightens over the slot from `ringFrom`
 * and closes at `sweet`. Flip inside the sweet window = CRISPY FLIP (tip below), anywhere else in the
 * ring = NICE FLIP. Never flipping, or flipping late, costs nothing and never burns the fish.
 * The ring only shows with the lid open, so it can't leak cook progress under the lid.
 */
export const FLIP = {
  ringFrom: 36, // cook % where the ring appears
  sweet: 50, // cook % where the ring closes (side 1 done)
  sweetWindow: 3.5, // ± cook % that counts as the sweet spot
  ringUntil: 64, // cook % after which the ring fades (too late, no penalty)
  arcMs: 360, // flip animation
};
/** Crisp-sear tip for a sweet-spot flip, on top of the plate (never on a Burnt plate). Shown on the receipt. */
export const CRISPY_FLIP_TIP = 0.05;

/**
 * v0.8 fresh juice: once the squeezing stand's jug is full, every paid plate goes out with a glass for the
 * rest of the night and earns a flat tip in whole dollars. It is added after every multiplier, so it never compounds.
 */
export const JUICE_TIP = { min: 7, max: 12 };

/**
 * v0.6 Luxury Reef Garnish: with the toggle on, each paid plate uses one abalone or uni kept from a reef dive
 * and earns this share of its base price on top. Added beside the other tips, so it never multiplies them.
 */
export const REEF_GARNISH_TIP = 0.25;

/** Bamboo charcoal fan: each wave adds a heat burst. */
export const FAN = {
  heatC: 25, // °C added per wave (on the thermometer's scale)
  cooldownMs: 450, // the fan's own swing time; clicks during a swing are ignored
};

/** Trophy prep on the cutting board before a big fish hits the grill. */
export const PREP = {
  minTier: 4 as FishTier, // Tier 4-5 trophies get filleted first; Tier 1-3 go straight on the grill
  cuts: 3, // dotted knife lines to slice
  knifeSpeed: 170, // world px per second with the stick or arrow keys, at full tilt
};
