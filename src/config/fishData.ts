// Fish tiers, prices, depth bands, and per-tier catch minigame difficulty.
export type FishTier = 1 | 2 | 3 | 4 | 5;

export interface FishDef {
  tier: FishTier;
  name: string;
  shortName: string; // fits small UI tiles
  zone: string;
  slots: number; // cooler slot size (= tier)
  price: number; // base sell price in $
  color: number; // body color for the placeholder sprite
  swimSpeed: [number, number]; // px/s range while idle in the ocean
  perBand: number; // how many swim in this depth band at once
  minigame: {
    zoneWidth: number; // green zone width as fraction of the bar (0-1)
    zoneSpeed: number; // base green-zone speed in px/s
    retarget: number; // base seconds between erratic direction changes
    rampMult: number; // chaos multiplier reached at the surface (1 = no ramp)
    shake: number; // max bar shake (px) at the surface
    reelRate: number; // progress/s while needle is in the zone (1.0 = surface)
    slipRate: number; // progress/s lost while out of the zone
    tensionDrain: number; // tension lost/s out of zone (buffer max = 1 * rod)
  };
}

export const FISH: Record<FishTier, FishDef> = {
  1: {
    tier: 1, name: 'Jeju Mackerel', shortName: 'Jeju Mackerel', zone: 'Surface', slots: 1, price: 10, color: 0x6fb6d9,
    swimSpeed: [18, 30], perBand: 6,
    minigame: { zoneWidth: 0.34, zoneSpeed: 38, retarget: 1.3, rampMult: 1.15, shake: 0, reelRate: 0.34, slipRate: 0.04, tensionDrain: 0.3 },
  },
  2: {
    tier: 2, name: 'Red Tilefish', shortName: 'Red Tilefish', zone: 'Shallows', slots: 2, price: 30, color: 0xe86a5a,
    swimSpeed: [16, 28], perBand: 5,
    minigame: { zoneWidth: 0.29, zoneSpeed: 52, retarget: 1.05, rampMult: 1.45, shake: 1, reelRate: 0.27, slipRate: 0.05, tensionDrain: 0.36 },
  },
  3: {
    tier: 3, name: 'Black Rockfish', shortName: 'Black Rockfish', zone: 'Mid-Water', slots: 3, price: 75, color: 0x5a5f6e,
    swimSpeed: [14, 24], perBand: 5,
    minigame: { zoneWidth: 0.25, zoneSpeed: 66, retarget: 0.85, rampMult: 1.85, shake: 2, reelRate: 0.21, slipRate: 0.06, tensionDrain: 0.42 },
  },
  4: {
    tier: 4, name: 'Giant Hairtail', shortName: 'Giant Hairtail', zone: 'Deep Reef', slots: 4, price: 140, color: 0xd8e0ea,
    swimSpeed: [20, 34], perBand: 4,
    minigame: { zoneWidth: 0.21, zoneSpeed: 82, retarget: 0.65, rampMult: 2.35, shake: 3.5, reelRate: 0.17, slipRate: 0.07, tensionDrain: 0.5 },
  },
  5: {
    tier: 5, name: 'Jeju Bluefin Tuna', shortName: 'Bluefin Tuna', zone: 'Abyss', slots: 5, price: 200, color: 0x2c4a8c,
    swimSpeed: [24, 40], perBand: 3,
    minigame: { zoneWidth: 0.18, zoneSpeed: 98, retarget: 0.5, rampMult: 3.0, shake: 5, reelRate: 0.14, slipRate: 0.08, tensionDrain: 0.6 },
  },
};

export const FISH_TIERS: FishTier[] = [1, 2, 3, 4, 5];

// Cravings: 2 distinct tiers per day, weighted toward 1-3.
export const CRAVING_MULTIPLIER = 2.0;
export const CRAVINGS_PER_DAY = 2;
export const CRAVING_WEIGHTS: Record<FishTier, number> = { 1: 30, 2: 30, 3: 25, 4: 9, 5: 6 };

// Ocean layout (world pixels). Surface line, then 5 equal depth bands.
export const OCEAN = {
  surfaceY: 70,
  bandHeight: 250,
  worldHeight: 70 + 250 * 5 + 40,
  hookSteerSpeed: 70, // px/s left/right while sinking
  hookBiteRadius: 9,
  surfaceSpawnGap: 64, // Tier 1 fish keep at least this far below the waterline (clear of the boat)
  bandSpawnPad: 24, // other tiers keep this far below their band's top edge
  nearHighlight: 46, // px: fish closer than this to the hook light up
  escapeImmunity: 2.5, // s a fish that snapped the line can't be re-hooked
  biteHitStop: 0.09, // s of frozen frames when a fish bites
  respawnDelay: 4, // s before a caught fish is replaced
};

// Minigame bar layout and needle physics.
export const MINIGAME = {
  barWidth: 260,
  needleAccel: 900, // px/s^2 from A/D
  needleMaxSpeed: 210,
  needleDamping: 5.5, // velocity decay per second
  pointerGain: 9, // how hard the needle chases the held mouse
  tensionRegen: 0.18, // tension regained/s while in zone
  startProgress: 0.08,
  // Real turbulence from high-tier bar shake (scaled by fish shake * rod chaos * progress^1.5):
  shakeNeedleKick: 70, // random needle force (px/s^2 per shake px)
  shakeZoneJitter: 2.4, // green-zone displacement (px per shake px)
  shakeRetarget: 0.08, // s between new turbulence directions
  visualShake: 0.35, // fraction of the shake still drawn as bar wobble
  eventTimeAfterDayEnds: true, // finish the fight even if the clock hits 0
};
