// Fish tiers (depth bands), the 16 species that swim in them, prices and catch-fight tuning.
// A tier sets the depth band, cooler slot size and the base fight. Each species then scales that
// fight with its own traits: darters move the green zone fast, heavy fish drain line strength faster.
import { FESTIVAL_FISH } from './festivalData';

export type FishTier = 1 | 2 | 3 | 4 | 5;

export interface FightStats {
  zoneWidth: number; // green zone width as fraction of the bar (0-1)
  zoneSpeed: number; // base green-zone speed in px/s
  retarget: number; // base seconds between erratic direction changes
  rampMult: number; // chaos multiplier reached at the surface (1 = no ramp)
  shake: number; // max bar shake (px) at the surface
  reelRate: number; // progress/s while needle is in the zone (1.0 = surface)
  slipRate: number; // progress/s lost while out of the zone
  tensionDrain: number; // tension lost/s out of zone (buffer max = 1 * rod)
}

/** One depth band: where it is, how big its fish are, and its base fight. */
export interface FishDef {
  tier: FishTier;
  zone: string;
  group: string; // short label for the tier's fish as a whole, e.g. "Surface fish"
  slots: number; // cooler slot size (= tier)
  price: number; // reference sell price in $ for the tier (species vary around it)
  perBand: number; // how many fish swim in this depth band at once
  minigame: FightStats;
}

export const FISH: Record<FishTier, FishDef> = {
  1: {
    tier: 1, zone: 'Surface', group: 'Surface fish', slots: 1, price: 8, perBand: 9,
    minigame: { zoneWidth: 0.34, zoneSpeed: 38, retarget: 1.3, rampMult: 1.15, shake: 0, reelRate: 0.34, slipRate: 0.04, tensionDrain: 0.3 },
  },
  2: {
    tier: 2, zone: 'Shallows', group: 'Shallows fish', slots: 2, price: 20, perBand: 7,
    minigame: { zoneWidth: 0.29, zoneSpeed: 52, retarget: 1.05, rampMult: 1.45, shake: 1, reelRate: 0.27, slipRate: 0.05, tensionDrain: 0.36 },
  },
  3: {
    tier: 3, zone: 'Mid-Water', group: 'Mid-water fish', slots: 3, price: 50, perBand: 5,
    minigame: { zoneWidth: 0.25, zoneSpeed: 66, retarget: 0.85, rampMult: 1.85, shake: 2, reelRate: 0.21, slipRate: 0.06, tensionDrain: 0.42 },
  },
  4: {
    tier: 4, zone: 'Deep Reef', group: 'Deep reef fish', slots: 4, price: 105, perBand: 4,
    minigame: { zoneWidth: 0.21, zoneSpeed: 82, retarget: 0.65, rampMult: 2.35, shake: 3.5, reelRate: 0.17, slipRate: 0.07, tensionDrain: 0.5 },
  },
  5: {
    tier: 5, zone: 'Abyss', group: 'Abyss giants', slots: 5, price: 170, perBand: 3,
    minigame: { zoneWidth: 0.18, zoneSpeed: 98, retarget: 0.5, rampMult: 3.0, shake: 5, reelRate: 0.14, slipRate: 0.08, tensionDrain: 0.6 },
  },
};

/** Multipliers on the tier's base fight (1 = the tier's standard fish). */
export interface FightTraits {
  zoneSpeed?: number; // >1: darter, the green zone races around
  retarget?: number; // <1: changes direction more often
  zoneWidth?: number; // <1: narrower green zone
  tensionDrain?: number; // >1: heavy fish, line strength drains faster out of the zone
  reelRate?: number; // <1: slower to haul up
  shake?: number; // >1: violent head shakes near the surface
}

/** Which painting the species uses (FISH_SPECS in src/ui/fish/fishSpecs.ts). */
export interface FishArt { sprite: string; }

export interface SpeciesDef {
  id: string;
  tier: FishTier;
  name: string;
  shortName: string; // fits small UI tiles
  price: number; // base sell price in $
  weight: number; // spawn share within its depth band
  swimSpeed: [number, number]; // px/s range while idle in the ocean
  trait: string; // one-line fight note shown in the journal
  fight: FightTraits;
  art: FishArt;
  /** v0.5 Pass 2: Day 10+ boss fish (Tier 5+ trophy class). Not in SPECIES, so normal rolls never pick it. */
  isLegendary?: boolean;
  /** Legendary only: shimmer color of its glowing silhouette (gold or crimson). */
  aura?: number;
}

// v0.4 economy: retuned so Days 1-2 on the 5-slot Lunchbox earn about $40-85 a night. Tier bases are
// $8 / $20 / $50 / $105 / $170 (about 21x from Tier 1 to Tier 5); species vary a little around them.
export const SPECIES: SpeciesDef[] = [
  // ---- Tier 1: Surface (1 slot) ----
  { id: 'sardine', tier: 1, name: 'Sardine', shortName: 'Sardine', price: 7, weight: 3, swimSpeed: [24, 38], trait: 'Darting school fish',
    fight: { zoneSpeed: 1.25, retarget: 0.8, tensionDrain: 0.8, reelRate: 1.1 },
    art: { sprite: 'sardine' } },
  { id: 'anchovy', tier: 1, name: 'Anchovy', shortName: 'Anchovy', price: 6, weight: 3, swimSpeed: [26, 42], trait: 'Tiny and very quick',
    fight: { zoneSpeed: 1.35, retarget: 0.7, tensionDrain: 0.7, reelRate: 1.15 },
    art: { sprite: 'anchovy' } },
  { id: 'jeju-mackerel', tier: 1, name: 'Jeju Mackerel', shortName: 'Jeju Mackerel', price: 8, weight: 3, swimSpeed: [18, 30], trait: 'The steady classic',
    fight: {},
    art: { sprite: 'jeju-mackerel' } },
  { id: 'croaker', tier: 1, name: 'Yellow Croaker', shortName: 'Croaker', price: 10, weight: 2, swimSpeed: [14, 24], trait: 'Slow but heavy',
    fight: { zoneSpeed: 0.85, retarget: 1.2, tensionDrain: 1.25, reelRate: 0.9 },
    art: { sprite: 'croaker' } },
  // ---- Tier 2: Shallows (2 slots) ----
  { id: 'flying-fish', tier: 2, name: 'Flying Fish', shortName: 'Flying Fish', price: 18, weight: 3, swimSpeed: [26, 40], trait: 'Darter: skips around',
    fight: { zoneSpeed: 1.35, retarget: 0.75, zoneWidth: 0.95, tensionDrain: 0.85 },
    art: { sprite: 'flying-fish' } },
  { id: 'red-tilefish', tier: 2, name: 'Red Tilefish', shortName: 'Red Tilefish', price: 20, weight: 3, swimSpeed: [16, 28], trait: 'Even, honest fight',
    fight: {},
    art: { sprite: 'red-tilefish' } },
  { id: 'spanish-mackerel', tier: 2, name: 'Spanish Mackerel', shortName: 'Spanish Mack.', price: 23, weight: 2, swimSpeed: [24, 36], trait: 'Fast runs, sharp teeth',
    fight: { zoneSpeed: 1.25, retarget: 0.85, tensionDrain: 1.1 },
    art: { sprite: 'spanish-mackerel' } },
  // ---- Tier 3: Mid-Water (3 slots) ----
  { id: 'black-rockfish', tier: 3, name: 'Black Rockfish', shortName: 'Black Rockfish', price: 50, weight: 3, swimSpeed: [14, 24], trait: 'Stubborn reef holder',
    fight: {},
    art: { sprite: 'black-rockfish' } },
  { id: 'sea-bream', tier: 3, name: 'Red Sea Bream', shortName: 'Sea Bream', price: 55, weight: 2, swimSpeed: [14, 22], trait: 'Heavy, head-shaking',
    fight: { zoneSpeed: 0.9, tensionDrain: 1.2, reelRate: 0.9, shake: 1.15 },
    art: { sprite: 'sea-bream' } },
  { id: 'yellowtail', tier: 3, name: 'Yellowtail', shortName: 'Yellowtail', price: 46, weight: 3, swimSpeed: [22, 34], trait: 'Darter: long fast runs',
    fight: { zoneSpeed: 1.25, retarget: 0.8, tensionDrain: 1.05 },
    art: { sprite: 'yellowtail' } },
  // ---- Tier 4: Deep Reef (4 slots) ----
  { id: 'giant-hairtail', tier: 4, name: 'Giant Hairtail', shortName: 'Giant Hairtail', price: 105, weight: 3, swimSpeed: [20, 34], trait: 'Slippery ribbon',
    fight: {},
    art: { sprite: 'giant-hairtail' } },
  { id: 'amberjack', tier: 4, name: 'Amberjack', shortName: 'Amberjack', price: 98, weight: 3, swimSpeed: [22, 34], trait: 'Power runs, heavy pull',
    fight: { zoneSpeed: 1.1, tensionDrain: 1.25, reelRate: 0.9, shake: 1.1 },
    art: { sprite: 'amberjack' } },
  { id: 'grouper', tier: 4, name: 'Longtooth Grouper', shortName: 'Grouper', price: 112, weight: 2, swimSpeed: [10, 18], trait: 'Heavy: drains the line',
    fight: { zoneSpeed: 0.8, retarget: 1.25, zoneWidth: 1.05, tensionDrain: 1.4, reelRate: 0.85, shake: 1.2 },
    art: { sprite: 'grouper' } },
  // ---- Tier 5: Abyss (5 slots) ----
  { id: 'bluefin-tuna', tier: 5, name: 'Jeju Bluefin Tuna', shortName: 'Bluefin Tuna', price: 175, weight: 3, swimSpeed: [24, 40], trait: 'The king of the abyss',
    fight: {},
    art: { sprite: 'bluefin-tuna' } },
  { id: 'swordfish', tier: 5, name: 'Swordfish', shortName: 'Swordfish', price: 170, weight: 2, swimSpeed: [28, 44], trait: 'Darter: fast slashes',
    fight: { zoneSpeed: 1.25, retarget: 0.8, zoneWidth: 0.92, tensionDrain: 0.95 },
    art: { sprite: 'swordfish' } },
  { id: 'hammerhead', tier: 5, name: 'Hammerhead Shark', shortName: 'Hammerhead', price: 160, weight: 2, swimSpeed: [18, 30], trait: 'Heavy thrasher',
    fight: { zoneSpeed: 0.9, retarget: 1.1, tensionDrain: 1.35, reelRate: 0.88, shake: 1.3 },
    art: { sprite: 'hammerhead' } },
];

// v0.5 Pass 2: Legendary Abyss fish. Day 10+ only, ~15% of days, at most one a day, near the sea floor.
// They're Tier 5 for depth and cooler size, but fight in Legendary mode (stamina bar, dives, rhythm bubbles).
export const LEGENDARIES: SpeciesDef[] = [
  { id: 'goliath-grouper', tier: 5, name: 'Goliath Grouper', shortName: 'Goliath', price: 340, weight: 1, swimSpeed: [8, 14], trait: 'Legendary: bulldozes back to its cave',
    fight: { zoneSpeed: 0.8, retarget: 1.2, tensionDrain: 1.4, reelRate: 0.8, shake: 1.2 }, isLegendary: true, aura: 0xffc23a,
    art: { sprite: 'goliath-grouper' } },
  { id: 'giant-bluefin', tier: 5, name: 'Giant Bluefin Tuna', shortName: 'Giant Bluefin', price: 380, weight: 1, swimSpeed: [26, 40], trait: 'Legendary: endless deep runs',
    fight: { zoneSpeed: 1.15, retarget: 0.9, tensionDrain: 1.15, reelRate: 0.85 }, isLegendary: true, aura: 0xffd84a,
    art: { sprite: 'giant-bluefin' } },
  { id: 'super-swordfish', tier: 5, name: 'Super Swordfish', shortName: 'Super Sword', price: 410, weight: 1, swimSpeed: [30, 46], trait: 'Legendary: lightning slashes',
    fight: { zoneSpeed: 1.3, retarget: 0.75, zoneWidth: 0.92, tensionDrain: 1.05 }, isLegendary: true, aura: 0xff5a4a,
    art: { sprite: 'super-swordfish' } },
  { id: 'tiger-shark', tier: 5, name: 'Tiger Shark', shortName: 'Tiger Shark', price: 450, weight: 1, swimSpeed: [18, 30], trait: 'Legendary: the abyss apex',
    fight: { zoneSpeed: 1.0, retarget: 0.95, tensionDrain: 1.45, reelRate: 0.82, shake: 1.35 }, isLegendary: true, aura: 0xff3a3a,
    art: { sprite: 'tiger-shark' } },
];

/** Legendary spawn + fight tuning (FishingScene, CatchMinigame). */
export const LEGENDARY = {
  minDay: 10, // first day a legendary can appear
  chance: 0.15, // chance per day (max one a day)
  floorPad: 38, // px above the bottom of the Abyss band where it cruises
  pingEvery: [3.2, 4.8] as [number, number], // s between faint sonar pings while it's on screen
  pingRange: 260, // px: pings only play when the hook is within this (vertical) distance
  stamina: 1, // full stamina bar
  fightTime: [2.4, 1.6] as [number, number], // s of normal fighting before the first dive / before later dives
  maxProgressUntilTired: 0.96, // it can only be hauled out of the water while it's tired
  // Phase A: diving. Being in the green zone = reeling against it: the line drains fast.
  diveDrainPerS: 0.1, // stamina the fish burns by itself while diving (~10 s dive if you pop nothing)
  reelDrainMult: 2.0, // tension drain multiplier while you reel during a dive
  diveWarnTime: 0.7, // s at the start of a dive while that extra drain ramps up (time to let go)
  diveSlip: 0.05, // progress/s the fish pulls back down while diving
  diveRegen: 0.22, // tension regained/s while you let it run (needle out of the zone)
  // Rhythm bubbles during the dive: one at a time, anywhere along the bar.
  rhythmShrink: 1.05, // s for the approach ring to close
  rhythmGap: [0.25, 0.55] as [number, number], // s between bubbles
  rhythmHit: { good: 0.12, great: 0.17, perfect: 0.24 }, // stamina chunked off by a pop
  growlEvery: 0.9, // s between the pad's low growls while it dives
  // Phase B: tired. Calm, wide zone and a boosted reel for a few seconds.
  tiredTime: 3.8,
  tiredZoneWidth: 0.46, // fraction of the bar
  tiredReel: 1.6, // reel-rate multiplier while tired
  tiredZoneSpeed: 0.35, // zone speed multiplier while tired
  staminaRefill: [0.75, 0.9] as [number, number], // stamina it gets back for the next dive (fraction)
  weightKg: [180, 520] as [number, number], // record weights
};

/** Everything that can be landed: everyday species, Legendaries and festival fish. */
export const ALL_FISH: SpeciesDef[] = [...SPECIES, ...LEGENDARIES, ...FESTIVAL_FISH];
const BY_ID = new Map(ALL_FISH.map((s) => [s.id, s]));
/** Species by id (falls back to the tier-1 classic so bad save data can't crash a scene). */
export const speciesById = (id: string): SpeciesDef => BY_ID.get(id) ?? BY_ID.get('jeju-mackerel')!;
export const speciesOfTier = (tier: FishTier): SpeciesDef[] => SPECIES.filter((s) => s.tier === tier);
/** The original v0.2 species of each tier (used for save migration and tier icons). */
export const CLASSIC_SPECIES: Record<FishTier, string> = { 1: 'jeju-mackerel', 2: 'red-tilefish', 3: 'black-rockfish', 4: 'giant-hairtail', 5: 'bluefin-tuna' };
export const fishTexture = (speciesId: string) => `fish-${speciesId}`;
export const isFestivalFish = (speciesId: string): boolean => FESTIVAL_FISH.some((s) => s.id === speciesId);
export const isLegendary = (speciesId: string): boolean => BY_ID.get(speciesId)?.isLegendary === true;

/** Realistic weight ranges (kg) by tier, for journal records. Heavier species roll toward the top. */
export const WEIGHT_KG: Record<FishTier, [number, number]> = { 1: [0.08, 0.6], 2: [0.5, 3.2], 3: [1.5, 9], 4: [6, 38], 5: [60, 320] };
/** Roll a catch weight in kg (2 decimals under 10 kg, 1 above). */
export function rollWeightKg(speciesId: string): number {
  const s = speciesById(speciesId);
  const [lo, hi] = s.isLegendary ? LEGENDARY.weightKg : WEIGHT_KG[s.tier];
  // Bigger-priced species within a tier skew heavier; a soft bell around the middle, rare trophies.
  const peers = s.isLegendary ? LEGENDARIES : speciesOfTier(s.tier);
  const prices = peers.map((p) => p.price);
  const rank = Math.min(1, (s.price - Math.min(...prices)) / Math.max(1, Math.max(...prices) - Math.min(...prices)));
  const bell = (Math.random() + Math.random() + Math.random()) / 3;
  const k = Math.min(1, Math.max(0, bell * 0.8 + rank * 0.2 + (Math.random() < 0.05 ? 0.25 : 0)));
  const kg = lo + (hi - lo) * k;
  return kg < 10 ? Math.round(kg * 100) / 100 : Math.round(kg * 10) / 10;
}

/** A species' full catch-fight stats: its tier's base fight scaled by its traits. */
export function fightStats(speciesId: string): FightStats {
  const s = speciesById(speciesId);
  const b = FISH[s.tier].minigame;
  const t = s.fight;
  return {
    ...b,
    zoneWidth: b.zoneWidth * (t.zoneWidth ?? 1),
    zoneSpeed: b.zoneSpeed * (t.zoneSpeed ?? 1),
    retarget: b.retarget * (t.retarget ?? 1),
    tensionDrain: b.tensionDrain * (t.tensionDrain ?? 1),
    reelRate: b.reelRate * (t.reelRate ?? 1),
    shake: b.shake * (t.shake ?? 1),
  };
}

/** Pick a species for a depth band by spawn weight. A lucky charm (1 is none) multiplies the weight of the tier's rarest. */
export function rollSpecies(tier: FishTier, charm = 1, rng: () => number = Math.random): SpeciesDef {
  const pool = speciesOfTier(tier), rarest = Math.min(...pool.map((s) => s.weight));
  const weight = (s: SpeciesDef) => (s.weight === rarest ? s.weight * charm : s.weight);
  let r = rng() * pool.reduce((a, s) => a + weight(s), 0);
  for (const s of pool) { r -= weight(s); if (r <= 0) return s; }
  return pool[pool.length - 1];
}

export const FISH_TIERS: FishTier[] = [1, 2, 3, 4, 5];

// Cravings ("Taste of the Day"): 2 distinct tiers per day, weighted toward 1-3. Locked until
// CRAVINGS_UNLOCK_DAY (Day 6, see GameState): Days 1-5 have none.
export const CRAVING_MULTIPLIER = 2.0;
export const CRAVINGS_PER_DAY = 2;
export const CRAVING_WEIGHTS: Record<FishTier, number> = { 1: 30, 2: 30, 3: 25, 4: 9, 5: 6 };

/** Seconds before a caught fish in each tier is replaced. */
export const RESPAWN_DELAY: Record<FishTier, number> = { 1: 3, 2: 3, 3: 4, 4: 4, 5: 4 };
/** Today's favorites (Taste of the Day) in the water. Rules live in systems/FishStock.ts. */
export const FAVORITES = {
  extra: 2, // more fish in a favorite tier's band
  respawnDelay: 2, // s before a caught favorite is replaced
  min: 3, // hookable fish always left in a favorite tier
  fadeInGap: 80, // px between the hook and a favorite that fades in
  reachTier: 3 as FishTier, // at least one favorite is this tier or shallower
};

// Ocean layout (world pixels). Surface line, then 5 equal depth bands.
export const OCEAN = {
  surfaceY: 70,
  bandHeight: 250,
  worldHeight: 70 + 250 * 5 + 40,
  hookBiteRadius: 9,
  surfaceSpawnGap: 64, // Tier 1 fish keep at least this far below the waterline (clear of the boat)
  bandSpawnPad: 24, // other tiers keep this far below their band's top edge
  nearHighlight: 46, // px: fish closer than this to the hook light up
  escapeImmunity: 2.5, // s a fish that snapped the line can't be re-hooked
  biteHitStop: 0.09, // s of frozen frames when a fish bites
  reelLookAhead: 46, // px the camera leads upward while an empty hook reels up (fish above are easier to read)
  lookAheadRate: 3, // how fast the look-ahead eases in and out (1/s)
};

// Minigame bar layout and needle physics.
export const MINIGAME = {
  barWidth: 260,
  needleAccel: 900, // px/s^2 from A/D
  needleMaxSpeed: 210,
  needleDamping: 5.5, // velocity decay per second
  // A rod's fightSpeed multiplies both accelerations, both top speeds and the pull (systems/FightNeedle.ts).
  // The needle follows the mouse X automatically (no click needed), with inertia: it steers toward
  // the cursor at up to pointerMaxSpeed, accelerating at most pointerAccel. It never teleports.
  pointerGain: 7, // desired speed per px of distance to the cursor (1/s)
  pointerAccel: 900, // px/s^2 cap while chasing the cursor (same as keys)
  pointerMaxSpeed: 210, // px/s cap while chasing the cursor (same as keys, so tier 5 stays a skill test)
  tensionRegen: 0.18, // tension regained/s while in zone
  startProgress: 0.08,
  // Real turbulence from high-tier bar shake (scaled by fish shake * rod chaos * progress^1.5):
  shakeNeedleKick: 70, // random needle force (px/s^2 per shake px)
  shakeZoneJitter: 2.4, // green-zone displacement (px per shake px)
  shakeRetarget: 0.08, // s between new turbulence directions
  visualShake: 0.35, // fraction of the shake still drawn as bar wobble
  // v0.4 "Tug Bubble" QTE: every so often while you hold the green zone, a bubble floats above the zone.
  // A ring shrinks onto its core; pop it (Space / click) as the ring crosses outer, middle or core
  // for a Good / Great / Perfect burst. Missing or ignoring it costs nothing: it just fades out.
  bubble: {
    firstDelay: [2.2, 3.4] as [number, number], // s of fighting before the first bubble can appear
    gap: [3.6, 6.2] as [number, number], // s between bubbles
    inZoneFor: 0.5, // s you must have held the green zone before one spawns
    shrinkTime: 1.25, // s for the ring to shrink from startR to nothing
    // v0.6: twice the v0.5 size (was 21.6 / 13.5 / 8.6 / 4.3). All four scale together, so the grade
    // windows in seconds are unchanged; keep the ratios when retuning (they are the difficulty).
    startR: 43, // px, shrinking ring's starting radius
    outerR: 27, // px: ring inside this = Good
    middleR: 17, // px: Great
    coreR: 8.5, // px: Perfect
    halo: 15, // px the soft glow reaches past outerR
    // Bubble centre, px above the top of the catch bar. High enough that the target clears the panel and
    // its glow stops short of the needle; the legendary value also clears the stamina plate over the bar.
    floatY: 50,
    floatYLegend: 84,
    mult: { good: 2.0, great: 2.5, perfect: 3.0 }, // reel-rate multiplier during the burst
    burstTime: 0.9, // s the burst lasts (no slip while it runs)
    popJolt: 0.015, // instant progress on a pop, times the multiplier
    // v0.5 game feel, scaled by grade (FishingScene + CatchMinigame).
    hitStopMs: { good: 0, great: 40, perfect: 65 }, // micro impact pause
    yank: { good: 7, great: 12, perfect: 20 }, // px the hooked fish jerks upward
    camKick: { good: 0, great: 5, perfect: 7 }, // px upward camera kick
    zoomKick: { good: 0, great: 0, perfect: 0.035 }, // brief zoom punch (fraction of the 2x zoom)
  },
  eventTimeAfterDayEnds: true, // "Last Cast": nightfall waits for a hooked fish's fight to finish
};
