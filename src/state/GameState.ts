// Runtime game state: persistent progress + the current day's catch/cooler/night results.
import { ALL_FISH, CLASSIC_SPECIES, CRAVINGS_PER_DAY, CRAVING_WEIGHTS, FAVORITES, FISH, FISH_TIERS, LEGENDARIES, SPECIES, isFestivalFish, speciesById, type FishTier } from '../config/fishData';
import { STARTING_MONEY, STARTING_RATING } from '../config/gameConfig';
import { BOATS, GRILL_UPGRADES, RODS, type GrillLevel } from '../config/upgradeData';
import { RIVALS, RIVAL_RANGE } from '../config/rivalData';
import { SEA_CONDITIONS, seaById } from '../config/seaData';
import { CLOTH_COLORS, HAIR_COLORS, HAIRSTYLES, OUTFITS, SKIN_TONES, type BodyType } from '../config/avatarData';
import { DECALS, DECAL_COLORS, PAINTS } from '../config/boatCosmeticsData';
import { TRAP_COSTS } from '../config/trapData';
import { DEFAULT_FRUIT, isFruit } from '../config/fruitStandData';
import { DEFAULT_CAT, sanitizeCat, type CatCosmetics } from '../config/catCosmeticsData';
import type { FestivalId } from '../config/festivalData';
import { SHRIMP, type BatchId, type NightLocation } from '../config/truckData';
import { RIVAL_BOATS } from '../config/rivalBoatData';
import { daySeed, seeded, type Rng } from '../systems/Weather';
import { CUTSCENE_ORDER, type CutsceneId } from '../config/storyData';
import { newCatCare, sanitizeCatCare, type CatCareState } from '../systems/CatCare';
import { sanitizeTruckLook, type TruckLook } from '../systems/TruckLook';
import { creditOldSave, emptyTrophyCounts, sanitizeStreak, sanitizeTrophies, sanitizeTrophyCounts, type TrophyCounts } from '../systems/Trophies';
import { emptyKeepsakes, emptyPostcards, sanitizeQuiet, type Keepsakes, type PostcardState } from '../systems/GoldenRetirement';
import { sanitizeBoatArt, sanitizeFlag } from '../systems/BoatPaint';
import { emptyGazette, GAZETTE, NEWS_KINDS, type GazetteState, type News } from '../config/gazetteData';
import { CUP, MATCH, type Stars } from '../config/volleyballData';
import { newVolleyball, winnerOf, type VolleyballState } from '../systems/Volleyball';
import { ballsOwned, closeCup, type Bracket } from '../systems/VolleyballCup';
import { FAVORITE_KINDS, isRegular, REGULARS, type Friendship, type RegularId } from '../config/regularsData';

/** Save format version. v0.3 saves have none (treated as 3); v0.4 added Lv.1 starter gear;
 *  v5 (v0.5 Pass 2) added the dock cat's look and per-species logbook records;
 *  v6 (v0.6 Pass 1) added the pier side activities;
 *  v7 (v0.7 Pass 1) added the Beach Grill tier;
 *  v8 (v0.8 Pass 1) added the Fruit Juicer Stand, three saved surfboards and the pier unlock ladder;
 *  v9 added the Food Truck, tonight's location, the shrimp pantry and the Smoothie Station;
 *  v10 added rival boat races;
 *  v11 added the cat's expression and Quick bake, and moved the derby to one best cast per ring;
 *  v12 added the Pier Sunset Restaurant and its Full Bar;
 *  v13 added `oldBox`, and 'shore' to `resumeAt`;
 *  v14 added the story scenes seen, the Food Truck's paint, and 'newFisher' to `resumeAt`;
 *  v15 added the regulars' friendships, who is left in this round of visits, and the Gazette;
 *  v16 added `catCare`;
 *  v17 added the heaviest Legendaries, painted hulls and the cabin flag;
 *  v18 added the festivals played;
 *  v19 added `volleyball`;
 *  v20 added the trophies and their counts, the star streak, `slowTide`, `postcards` and `keepsakes`. */
export const SAVE_VERSION = 20;
/** A gold with a skip in each of the three rings (derbyData.ts). */
export const DERBY_MAX_SCORE = 1800;
/** Taste of the Day (2× cravings) unlocks on this day; Days before it have no cravings. */
export const CRAVINGS_UNLOCK_DAY = 6;

// ---------- v0.2 shared types (locked: other modules build on these) ----------

/** Player avatar. Every number is an index into the matching table in config/avatarData.ts. */
export interface AvatarSettings {
  body: BodyType;
  hair: number; // index into HAIRSTYLES[body] (0-9)
  hairColor: number; // HAIR_COLORS
  skin: number; // SKIN_TONES
  outfit: number; // OUTFITS (0-4)
  top: number; // CLOTH_COLORS
  bottom: number; // CLOTH_COLORS
}

export const DEFAULT_AVATAR: AvatarSettings = { body: 'male', hair: 1, hairColor: 0, skin: 3, outfit: 0, top: 0, bottom: 4 };

/** Per-boat decal state for upgraded boats (levels 3-6). */
export interface DecalState {
  owned: number[]; // indices into DECALS[level] that have been bought
  active: number; // index into DECALS[level], or -1 for none
  color: number; // index into DECAL_COLORS
}

/** Boat cosmetics. Hull paints apply to every boat (owned once, usable on all); decals to boats 3-6. */
export interface BoatCosmetics {
  ownedPaints: number[]; // indices into PAINTS (shared by every boat)
  paints: Record<number, number>; // active PAINTS index per boat level 1-6, missing / -1 = factory finish
  decals: Record<number, DecalState>; // keyed by boat level 3-6
}

/** v0.5 Pass 2 logbook records for one species. 0 = not recorded yet. */
export interface SpeciesStats {
  count: number; // lifetime catches (mirrors JournalData.species)
  maxWeightKg: number; // heaviest catch
  fastestCatchSec: number; // quickest fight from bite to landing
  bestPlatePayout: number; // best single plate cooked from this species ($)
}

export const emptyStats = (): SpeciesStats => ({ count: 0, maxWeightKg: 0, fastestCatchSec: 0, bestPlatePayout: 0 });

/** Fish Journal collection stats. */
export interface JournalData {
  caught: Record<FishTier, number>; // lifetime catches per tier
  species: Record<string, number>; // lifetime catches per species id (v0.3)
  stats: Record<string, SpeciesStats>; // v0.5 Pass 2: per-species records (missing = none yet)
  bestPlate: number; // best single-plate payout ($)
  perfectPlates: number; // lifetime 100% plates
  badges: string[]; // ids of journal milestones already awarded (see JournalSystem)
}

export const emptyJournal = (): JournalData => ({ caught: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }, species: {}, stats: {}, bestPlate: 0, perfectPlates: 0, badges: [] });
export const defaultCosmetics = (): BoatCosmetics => ({ ownedPaints: [], paints: {}, decals: {} });

// ---------- v0.6 pier side activities ----------

export interface SpecialOrder {
  id: string;
  client: string;
  speciesId: string;
  needed: number;
  delivered: number;
  reward: number; // $ for the whole order; each fish handed in pays its share
  completed: boolean;
}
/** Today's bounties on the pier corkboard. `day` is the day they were rolled for (0 = never). */
export interface SpecialOrdersState { day: number; orders: SpecialOrder[]; }

export interface CrabTrapsState {
  owned: number; // 0-3 pots
  deployed: boolean; // soaking on the seabed right now
  lastHaulDay: number; // last day the pots were winched up (0 = never)
  deployedDay: number; // day they were dropped: they're ready from the next morning on
  shrimpLogged: number; // lifetime Jeju Shrimp hauled (the usable ones are in GameState.shrimpStock)
  /** v0.8: how good a seabed spot each soaking pot was dropped on, in pot order. Missing = 'good'. */
  spots: TrapSpot[];
}
export type TrapSpot = 'low' | 'good' | 'perfect';

/** Last day each side activity was played (0 = never). */
export interface SideActivityDays {
  metalDetectorDay: number; surfboardDay: number; reefDiveDay: number; derbyDay: number; volleyballDay: number;
}
export interface ReefToppings { abalone: number; uni: number; }
/** The last custom board you built (v0.6 Pass 2). Ids and CSS hex colors, see config/surfboardData.ts. */
export interface SurfboardDesign {
  shape: string;
  baseColor: string;
  stripeColor: string;
  decal: string; // 'stripe' (racing stripe) or 'sunset'
  fins: string;
  /** v0.8: a compact snapshot of freehand paint (encodeBoardArt in ui/surf/boardArt.ts). Replaces the base color and decal. */
  art?: string;
}
/** v0.8: a board kept on one of the three rack slots. Rules live in systems/SurfboardRack.ts. */
export interface CustomSurfboardData {
  name: string;
  design: SurfboardDesign;
  day: number; // the day it was put on the rack
}
export const RACK_SLOTS = 3;
export const BOARD_NAME_MAX = 18;
const emptyRack = (): (CustomSurfboardData | null)[] => Array(RACK_SLOTS).fill(null);

export const emptyOrders = (): SpecialOrdersState => ({ day: 0, orders: [] });
export const emptyTraps = (): CrabTrapsState => ({ owned: 0, deployed: false, lastHaulDay: 0, deployedDay: 0, shrimpLogged: 0, spots: [] });
export const emptyActivityDays = (): SideActivityDays => ({ metalDetectorDay: 0, surfboardDay: 0, reefDiveDay: 0, derbyDay: 0, volleyballDay: 0 });

/** `bonus: 'fog'` marks a sea fog catch, which earns a flat tip when it's served (systems/Weather.ts fogTip). */
export interface CaughtFish { id: number; tier: FishTier; species: string; bonus?: 'fog'; }

/** Rival boat races (systems/RivalBoat.ts). `wins` counts wins per RIVAL_BOATS entry; `lastDay` is the last day one was won. */
export interface RivalRaces { wins: number[]; lastDay: number; }
export const emptyRaces = (): RivalRaces => ({ wins: RIVAL_BOATS.map(() => 0), lastDay: 0 });

export interface ServedPlate {
  tier: FishTier;
  species: string;
  accuracy: number; // 0-1
  payout: number;
  craving: boolean;
  doneness: string;
  targetDoneness: string;
  streak: number; // consecutive perfect plates including this one (0 if imperfect)
}

/** v0.5 itemized receipt: where every dollar of tonight's take came from. Not saved. */
export interface LedgerFish { speciesId: string; name: string; count: number; baseEarned: number; }
export interface LedgerTip { speciesId: string; name: string; count: number; tipEarned: number; }
export interface NightLedger {
  /** Plates served, by species: list price × count (Burnt plates are listed with $0). */
  fishSold: LedgerFish[];
  /** Change from missed order details (doneness / seasoning / topping) and Burnt plates. Zero or negative. */
  accuracyAdjust: number;
  /** Plates that were not 100% (or were Burnt), for the accuracy line. */
  missedPlates: number;
  /** Taste of the Day 2× bonus cash. */
  cravingBonus: number;
  /** Perfect plates by species, with the perfect-streak bonus earned on them. */
  perfectTips: LedgerTip[];
  /** Crispy Flip sear tips (v0.5). */
  flipTips: { count: number; tipEarned: number };
  /** Fresh-Packed (+10%) tight-pack tips. */
  tightPackBonus: number;
  /** Fresh juice from the Fruit Squeezing Stand's jug (v0.8): glasses and the tips they earned. */
  juiceTips: { count: number; tipEarned: number };
  /** Smoothies from the Food Truck's Smoothie Station jug: plates that went out with one and their tips. */
  smoothieTips: { count: number; tipEarned: number };
  /** The truck's Batch Bake: Po'Boys that earned a fresh-bread tip and the tips. */
  breadTips: { count: number; tipEarned: number };
  /** The restaurant's Full Bar: drinks that went out with a plate and their tips. */
  drinkTips: { count: number; tipEarned: number };
  /** Sea fog catches: plates made from them and the flat tips they earned. */
  fogTips: { count: number; tipEarned: number };
  /** Cat Charm: guests who stopped to admire the cat and their flat tips. */
  catTips: { count: number; tipEarned: number };
  /** Flat tips from regulars who know you well. */
  regularTips: { count: number; tipEarned: number };
  /** Trending Fish: plates that had one and what it added. */
  trendingTips: { count: number; tipEarned: number };
  /** Luxury Reef Garnish (+25%, v0.6): plates dressed with abalone or uni and what it added. */
  reefGarnish: { count: number; tipEarned: number };
  /** Festival platters finished and their flat bonuses. */
  platters: { count: number; tipEarned: number };
  /** Journal / rival bounties paid since this morning. */
  milestoneBounties: { title: string; cash: number }[];
}
export const emptyLedger = (): NightLedger => ({
  fishSold: [], accuracyAdjust: 0, missedPlates: 0, cravingBonus: 0, perfectTips: [], flipTips: { count: 0, tipEarned: 0 },
  tightPackBonus: 0, juiceTips: { count: 0, tipEarned: 0 }, smoothieTips: { count: 0, tipEarned: 0 }, breadTips: { count: 0, tipEarned: 0 }, drinkTips: { count: 0, tipEarned: 0 }, fogTips: { count: 0, tipEarned: 0 }, catTips: { count: 0, tipEarned: 0 }, reefGarnish: { count: 0, tipEarned: 0 }, regularTips: { count: 0, tipEarned: 0 }, trendingTips: { count: 0, tipEarned: 0 }, platters: { count: 0, tipEarned: 0 }, milestoneBounties: [],
});

/** The heaviest catch of one Legendary. `day` is null when it was landed before days were kept. */
export interface LegendRecord { weight: number; day: number | null }

/** Where the old box by the dock stands. Players can read their save, so these names stay plain. */
export type OldBox = 'shut' | 'open' | 'sailed';
/** Where Continue picks up. */
export type ResumeAt = 'newFisher' | 'morning' | 'harbor' | 'shore';

export interface SaveData {
  version?: number; // SAVE_VERSION; missing on v0.3 and older saves
  day: number;
  money: number;
  boatLevel: number;
  rodLevel: number;
  rating: number;
  totalEarned: number;
  cravings: FishTier[];
  sea?: string;
  rivalRatings: number[];
  avatar?: AvatarSettings;
  boatCosmetics?: BoatCosmetics;
  journal?: JournalData;
  rivalsPassed?: number[];
  resumeAt?: ResumeAt;
  autoPackOnArrival?: boolean; // v0.4: Cooler packing runs Auto-Pack as soon as it opens (Boat Lv.3+)
  catCosmetics?: CatCosmetics; // v5: the dock cat's breed, size, pattern and colors
  // v6 pier side activities
  specialOrders?: SpecialOrdersState;
  crabTraps?: CrabTrapsState;
  sideActivityDays?: SideActivityDays;
  reefLuxuryToppings?: ReefToppings;
  lastSurfboard?: SurfboardDesign | null;
  derbyBestScore?: number;
  grillLevel?: GrillLevel; // v7: Beach Grill tier (GRILL_UPGRADES)
  // v8
  hasJuicer?: boolean;
  savedSurfboards?: (CustomSurfboardData | null)[];
  selectedFruitId?: string;
  unlocksSeenDay?: number;
  // v9
  truckOwned?: boolean;
  tonightLocation?: NightLocation;
  shrimpStock?: number;
  hasSmoothieStation?: boolean;
  // v10
  rivalRaces?: RivalRaces;
  // v11
  bakedBefore?: boolean;
  // v12
  sushiOwned?: boolean;
  hasFullBar?: boolean;
  // v13
  oldBox?: OldBox;
  scenesSeen?: CutsceneId[];
  truckLook?: TruckLook | null;
  // v15
  regulars?: Partial<Record<RegularId, Friendship>>;
  regularRound?: RegularId[];
  gazette?: GazetteState;
  // v16
  catCare?: CatCareState;
  // v17
  legendRecords?: Record<string, LegendRecord>;
  boatArt?: Record<number, string>;
  flag?: string | null;
  // v18
  festivals?: FestivalNights;
  // v19
  volleyball?: VolleyballState;
  // v20
  trophies?: Record<string, number>;
  trophyCounts?: TrophyCounts;
  starStreak?: number;
  bestStarStreak?: number;
  slowTide?: boolean;
  postcards?: PostcardState;
  keepsakes?: Keepsakes;
}

/** Festival nights played, by festival (config/festivalData.ts). */
export type FestivalNights = Record<FestivalId, number>;
export const emptyFestivals = (): FestivalNights => ({ market: 0, surf: 0 });

let nextFishId = 1;

export class GameState {
  day = 1;
  money = STARTING_MONEY;
  boatLevel = 1;
  rodLevel = 1;
  /** v0.7 Beach Grill tier: 1 camping grill, 2 kettle, 3 full station. */
  grillLevel: GrillLevel = 1;
  rating = STARTING_RATING;
  totalEarned = 0;
  cravings: FishTier[] = [];
  seaId = SEA_CONDITIONS[0].id;
  rivalRatings: number[] = RIVALS.map((r) => r.rating);
  avatar: AvatarSettings = { ...DEFAULT_AVATAR };
  boatCosmetics: BoatCosmetics = defaultCosmetics();
  journal: JournalData = emptyJournal();
  /** v0.5 Pass 2: the player's customized dock cat (free to change at the Harbor). */
  catCosmetics: CatCosmetics = { ...DEFAULT_CAT };
  resumeAt: ResumeAt = 'morning';
  rivalsPassed: number[] = []; // RIVALS indices whose rating you've passed (one-time milestone + cooler sticker)

  // v0.6 pier side activities (saved). Rules live in systems/PierActivities.ts.
  specialOrders: SpecialOrdersState = emptyOrders();
  crabTraps: CrabTrapsState = emptyTraps();
  sideActivityDays: SideActivityDays = emptyActivityDays();
  reefLuxuryToppings: ReefToppings = { abalone: 0, uni: 0 };
  lastSurfboard: SurfboardDesign | null = null;
  derbyBestScore = 0;

  // v0.8 (saved)
  /** Owns the Fruit Juicer Stand (JUICER in upgradeData), which adds the squeezing stand to the Beach Grill. */
  hasJuicer = false;
  /** Boards on the Harbor rack. */
  savedSurfboards: (CustomSurfboardData | null)[] = emptyRack();
  /** The fruit last picked at the squeezing stand (FRUITS in fruitStandData). */
  selectedFruitId: string = DEFAULT_FRUIT;
  /** Last day whose pier unlock was announced, so its toast shows once. */
  unlocksSeenDay = 0;

  // Food Truck (saved). Rules live in systems/FoodTruck.ts, numbers in config/truckData.ts.
  truckOwned = false;
  /** Where the next night is served. Always a location you own. */
  tonightLocation: NightLocation = 'grill';
  /** Shrimp kept for Shrimp Po'Boys, up to SHRIMP.stockMax. */
  shrimpStock = 0;
  /** The truck's Smoothie Station. Only while the truck is owned. */
  hasSmoothieStation = false;
  // Pier Sunset Restaurant (saved). Rules live in systems/SushiCounter.ts, numbers in config/sushiData.ts and barData.ts.
  sushiOwned = false;
  /** The restaurant's Full Bar. Only while the restaurant is owned. */
  hasFullBar = false;

  /** Rival boat races won (saved). */
  rivalRaces: RivalRaces = emptyRaces();

  /** A truck night with a Batch Bake has been paid out, so Quick bake is offered (saved). */
  bakedBefore = false;

  /** Rules live in systems/TackleBox.ts (saved). */
  oldBox: OldBox = 'shut';
  /** Story scenes that have had their one showing this run. */
  scenesSeen: CutsceneId[] = [];
  /** The Food Truck's paint. Null means weathered, as bought. */
  truckLook: TruckLook | null = null;
  /** Rules live in systems/CatCare.ts (saved). */
  catCare: CatCareState = newCatCare();
  festivals: FestivalNights = emptyFestivals();

  // VIP regulars and the Gazette (saved). Rules live in systems/Regulars.ts and Gazette.ts.
  regulars: Partial<Record<RegularId, Friendship>> = {};
  /** Who is still to visit in this round, in order. */
  regularRound: RegularId[] = [];
  gazette: GazetteState = emptyGazette();

  /** The restaurant's trophy wall, by species id. Rules live in systems/LegendWall.ts (saved). */
  legendRecords: Record<string, LegendRecord> = {};
  /** Hand-painted hulls by boat level, and the flag every boat flies. Pictures from systems/BoatPaint.ts (saved). */
  boatArt: Record<number, string> = {};
  flag: string | null = null;

  /** Beach volleyball: the paid match, titles and today's bracket. Rules live in systems/Volleyball.ts and VolleyballCup.ts (saved). */
  volleyball: VolleyballState = newVolleyball();
  /** Trophies won, by id (config/trophyData.ts), with the day, 0 for one an older save had already earned. Rules live in systems/Trophies.ts (saved). */
  trophies: Record<string, number> = {};
  trophyCounts: TrophyCounts = emptyTrophyCounts();
  /** Five-star nights in a row, now and at best (saved). */
  starStreak = 0;
  bestStarStreak = 0;
  /** Rules live in systems/GoldenRetirement.ts (saved). */
  slowTide = false;
  postcards: PostcardState = emptyPostcards();
  keepsakes: Keepsakes = emptyKeepsakes();

  /** Trophies this load gave an older save, until their one note is shown. Not saved. */
  trophyNote = 0;

  // Per-day, not saved.
  /** The batch baked at the truck tonight, or null. */
  batchTonight: BatchId | null = null;
  caught: CaughtFish[] = [];
  cooler: CaughtFish[] = [];
  served: ServedPlate[] = [];
  unserved = 0;
  /** The regular who came tonight, and whether they got a plate. */
  regularTonight: { id: RegularId; served: boolean } | null = null;
  /** v0.4 Fresh-Packed: every usable ice tile was filled tonight, so plates earn the tight-pack tip. Reset each morning. */
  tightPack = false;
  /** v0.4 setting: run Auto-Pack as soon as the cooler opens (offered from Boat Lv.3). Saved. */
  autoPackOnArrival = false;
  lastNight = { earnings: 0, stars: 0, prevRating: STARTING_RATING };
  /** Scored derby rounds begun today. With the day, it seeds the next one (systems/DerbyCast.ts). */
  derbyRounds = 0;
  /** RIVALS index of the rival beaten at sea today, which doesn't climb tonight; -1 for none. */
  rivalBeatenTonight = -1;
  /** v0.5 itemized receipt. Bounties collect from the morning (catch discoveries count), plates from the night. */
  ledger: NightLedger = emptyLedger();

  get boat() { return BOATS[this.boatLevel - 1]; }
  get rod() { return RODS[this.rodLevel - 1]; }
  get grill() { return GRILL_UPGRADES[this.grillLevel - 1]; }
  get capacity() { return this.boat.capacity; }
  get sea() { return seaById(this.seaId); }
  /** The scene that serves tonight's night. */
  get nightScene(): 'Cooking' | 'FoodTruck' | 'Sushi' {
    if (this.sushiOwned && this.tonightLocation === 'sushi') return 'Sushi';
    return this.truckOwned && this.tonightLocation === 'truck' ? 'FoodTruck' : 'Cooking';
  }

  /** Starts a fresh run. The avatar is kept so the customize screen can start from the last look. */
  newGame(rng: Rng = Math.random): void {
    const avatar = { ...this.avatar };
    Object.assign(this, new GameState());
    this.avatar = avatar;
    this.rollCravings(rng);
    this.rollSea(rng);
  }

  startDay(): void {
    this.caught = [];
    this.cooler = [];
    this.served = [];
    this.unserved = 0;
    this.regularTonight = null;
    this.tightPack = false;
    this.batchTonight = null;
    this.rivalBeatenTonight = -1;
    this.ledger = emptyLedger();
    if (this.cravings.length !== this.cravingsWanted) this.rollCravings();
  }

  /** How many cravings today should have (0 before the unlock day). */
  get cravingsWanted(): number { return this.cravingsUnlocked ? CRAVINGS_PER_DAY : 0; }

  /** True once Taste of the Day (2× cravings) is unlocked. */
  get cravingsUnlocked(): boolean { return this.day >= CRAVINGS_UNLOCK_DAY; }

  rollCravings(rng: Rng = Math.random): void {
    // v0.4: new in town. No Taste of the Day until regulars spread the word on Day 6.
    if (this.day < CRAVINGS_UNLOCK_DAY) { this.cravings = []; return; }
    const pool = [...FISH_TIERS];
    const picks: FishTier[] = [];
    while (picks.length < CRAVINGS_PER_DAY && pool.length) {
      const total = pool.reduce((s, t) => s + CRAVING_WEIGHTS[t], 0);
      let r = rng() * total;
      let idx = 0;
      for (; idx < pool.length; idx++) {
        r -= CRAVING_WEIGHTS[pool[idx]];
        if (r <= 0) break;
      }
      idx = Math.min(idx, pool.length - 1);
      picks.push(pool[idx]);
      pool.splice(idx, 1);
    }
    this.cravings = withReachable(picks, rng);
  }

  rollSea(rng: Rng = Math.random): void {
    const total = SEA_CONDITIONS.reduce((s, c) => s + c.weight, 0);
    let r = rng() * total;
    for (const c of SEA_CONDITIONS) { r -= c.weight; if (r <= 0) { this.seaId = c.id; return; } }
    this.seaId = SEA_CONDITIONS[SEA_CONDITIONS.length - 1].id;
  }

  /** Active hull paint for a boat level (-1 = factory finish). */
  paintFor(level: number): number { return this.boatCosmetics.paints[level] ?? -1; }

  /** Decal state for a boat level, created on first use. */
  decalsFor(level: number): DecalState {
    if (!this.boatCosmetics.decals[level]) this.boatCosmetics.decals[level] = { owned: [], active: -1, color: 0 };
    return this.boatCosmetics.decals[level];
  }

  isCraving(tier: FishTier): boolean { return this.cravings.includes(tier); }

  /** Taste of the Day doubles this fish. Festival fish are in a tier but never a favorite. */
  craves(fish: { tier: FishTier; species: string }): boolean { return this.isCraving(fish.tier) && !isFestivalFish(fish.species); }

  addCatch(speciesId: string, bonus?: 'fog'): CaughtFish {
    const sp = speciesById(speciesId);
    const f: CaughtFish = { id: nextFishId++, tier: sp.tier, species: sp.id };
    if (bonus) f.bonus = bonus;
    this.caught.push(f);
    return f;
  }

  /** Start the night's plate lines (bounties already earned today stay on the receipt). */
  resetNightLedger(): void {
    this.ledger = { ...emptyLedger(), milestoneBounties: this.ledger.milestoneBounties };
  }

  /** Add one served plate's pieces to the receipt. The pieces always sum to the plate's payout. */
  ledgerPlate(p: { species: string; name?: string; listPrice: number; accuracyAdjust: number; craving: number; streak: number; flip: number; tight: number; juice?: number; smoothie?: number; bread?: number; drink?: number; fog?: number; cat?: number; regular?: number; trending?: number; garnish?: number; platter?: number; perfect: boolean; missed: boolean }): void {
    const L = this.ledger;
    const name = p.name ?? speciesById(p.species).name;
    let sold = L.fishSold.find((f) => f.speciesId === p.species);
    if (!sold) L.fishSold.push(sold = { speciesId: p.species, name, count: 0, baseEarned: 0 });
    sold.count += 1;
    sold.baseEarned += p.listPrice;
    L.accuracyAdjust += p.accuracyAdjust;
    if (p.missed) L.missedPlates += 1;
    L.cravingBonus += p.craving;
    if (p.perfect) {
      let tip = L.perfectTips.find((t) => t.speciesId === p.species);
      if (!tip) L.perfectTips.push(tip = { speciesId: p.species, name, count: 0, tipEarned: 0 });
      tip.count += 1;
      tip.tipEarned += p.streak;
    }
    if (p.flip > 0) { L.flipTips.count += 1; L.flipTips.tipEarned += p.flip; }
    L.tightPackBonus += p.tight;
    if (p.juice) { L.juiceTips.count += 1; L.juiceTips.tipEarned += p.juice; }
    if (p.smoothie) { L.smoothieTips.count += 1; L.smoothieTips.tipEarned += p.smoothie; }
    if (p.bread) { L.breadTips.count += 1; L.breadTips.tipEarned += p.bread; }
    if (p.drink) { L.drinkTips.count += 1; L.drinkTips.tipEarned += p.drink; }
    if (p.fog) { L.fogTips.count += 1; L.fogTips.tipEarned += p.fog; }
    if (p.platter) { L.platters.count += 1; L.platters.tipEarned += p.platter; }
    if (p.cat) { L.catTips.count += 1; L.catTips.tipEarned += p.cat; }
    if (p.regular) { L.regularTips.count += 1; L.regularTips.tipEarned += p.regular; }
    if (p.trending) { L.trendingTips.count += 1; L.trendingTips.tipEarned += p.trending; }
    if (p.garnish) { L.reefGarnish.count += 1; L.reefGarnish.tipEarned += p.garnish; }
  }

  static slotsOf(list: CaughtFish[]): number {
    return list.reduce((s, f) => s + FISH[f.tier].slots, 0);
  }

  advanceDay(rng: Rng = Math.random): void {
    const beaten = this.rivalBeatenTonight;
    this.rivalBeatenTonight = -1;
    this.derbyRounds = 0;
    closeCup(this);
    this.day += 1;
    this.rollCravings(rng);
    this.rollSea(rng);
    // Rivals drift a little each day, but never far from where they started.
    this.rivalRatings = this.rivalRatings.map((r, i) => {
      const roll = (rng() * 2 - 1) * RIVALS[i].drift;
      // A rival you out-fished today doesn't climb tonight.
      const d = i === beaten ? Math.min(0, roll) : roll;
      return rivalInRange(i, r + d);
    });
  }

  toSave(): SaveData {
    return {
      version: SAVE_VERSION, day: this.day, money: this.money, boatLevel: this.boatLevel, rodLevel: this.rodLevel, grillLevel: this.grillLevel,
      rating: this.rating, totalEarned: this.totalEarned, cravings: this.cravings, sea: this.seaId, rivalRatings: this.rivalRatings,
      avatar: this.avatar, boatCosmetics: this.boatCosmetics, journal: this.journal, rivalsPassed: this.rivalsPassed,
      resumeAt: this.resumeAt, autoPackOnArrival: this.autoPackOnArrival, catCosmetics: this.catCosmetics,
      specialOrders: this.specialOrders, crabTraps: this.crabTraps, sideActivityDays: this.sideActivityDays,
      reefLuxuryToppings: this.reefLuxuryToppings,
      lastSurfboard: this.lastSurfboard, derbyBestScore: this.derbyBestScore,
      hasJuicer: this.hasJuicer, savedSurfboards: this.savedSurfboards, selectedFruitId: this.selectedFruitId, unlocksSeenDay: this.unlocksSeenDay,
      truckOwned: this.truckOwned, tonightLocation: this.tonightLocation, shrimpStock: this.shrimpStock, hasSmoothieStation: this.hasSmoothieStation,
      rivalRaces: this.rivalRaces, bakedBefore: this.bakedBefore,
      sushiOwned: this.sushiOwned, hasFullBar: this.hasFullBar, oldBox: this.oldBox, scenesSeen: this.scenesSeen, truckLook: this.truckLook,
      festivals: this.festivals,
      regulars: this.regulars, regularRound: this.regularRound, gazette: this.gazette,
      catCare: this.catCare,
      legendRecords: this.legendRecords, boatArt: this.boatArt, flag: this.flag,
      volleyball: this.volleyball,
      trophies: this.trophies, trophyCounts: this.trophyCounts, starStreak: this.starStreak, bestStarStreak: this.bestStarStreak,
      slowTide: this.slowTide, postcards: this.postcards, keepsakes: this.keepsakes,
    };
  }

  fromSave(d: SaveData): void {
    // Older save formats are upgraded by SaveSystem.migrate() before they get here; this only clamps.
    const lvl = (v: unknown, max: number) => Math.min(max, Math.max(1, Math.floor(Number(v)) || 1));
    this.day = d.day ?? 1;
    this.money = d.money ?? 0;
    this.boatLevel = lvl(d.boatLevel, BOATS.length);
    this.rodLevel = lvl(d.rodLevel, RODS.length);
    this.grillLevel = lvl(d.grillLevel, GRILL_UPGRADES.length) as GrillLevel;
    this.rating = d.rating ?? STARTING_RATING;
    this.totalEarned = d.totalEarned ?? 0;
    this.cravings = Array.isArray(d.cravings) ? FISH_TIERS.filter((t) => d.cravings.includes(t)) : [];
    this.derbyRounds = 0;
    const theirs = Array.isArray(d.rivalRatings) && d.rivalRatings.length === RIVALS.length ? d.rivalRatings : [];
    this.rivalRatings = RIVALS.map((_, i) => rivalInRange(i, theirs[i]));
    if (this.cravings.length !== this.cravingsWanted) this.rollCravings();
    else this.cravings = withReachable(this.cravings, seeded(daySeed(this.day, 3)));
    this.avatar = sanitizeAvatar(d.avatar);
    this.boatCosmetics = sanitizeCosmetics(d.boatCosmetics);
    this.journal = sanitizeJournal(d.journal);
    this.rivalsPassed = Array.isArray(d.rivalsPassed) ? d.rivalsPassed.filter((i) => Number.isInteger(i) && i >= 0 && i < RIVALS.length) : [];
    this.oldBox = d.oldBox === 'open' || d.oldBox === 'sailed' ? d.oldBox : 'shut';
    Object.assign(this, sanitizeQuiet(d, this.oldBox === 'sailed', this.day));
    this.scenesSeen = Array.isArray(d.scenesSeen) ? CUTSCENE_ORDER.filter((id) => d.scenesSeen!.includes(id)) : [];
    this.truckLook = sanitizeTruckLook(d.truckLook);
    this.festivals = { market: whole(d.festivals?.market), surf: whole(d.festivals?.surf) };
    this.regulars = sanitizeRegulars(d.regulars);
    this.regularRound = Array.isArray(d.regularRound) ? [...new Set(d.regularRound.filter(isRegular))] : [];
    this.gazette = sanitizeGazette(d.gazette, this.day, this.cravings);
    this.catCare = sanitizeCatCare(d.catCare);
    this.volleyball = sanitizeVolleyball(d.volleyball, this.day);
    this.legendRecords = sanitizeLegends(d.legendRecords, this.day);
    this.boatArt = sanitizeBoatArt(d.boatArt, BOATS.length);
    this.flag = sanitizeFlag(d.flag);
    this.resumeAt = d.resumeAt === 'harbor' || d.resumeAt === 'newFisher' || (d.resumeAt === 'shore' && this.oldBox === 'sailed') ? d.resumeAt : 'morning';
    this.autoPackOnArrival = d.autoPackOnArrival === true;
    this.catCosmetics = sanitizeCat(d.catCosmetics);
    this.specialOrders = sanitizeOrders(d.specialOrders);
    this.crabTraps = sanitizeTraps(d.crabTraps);
    const days = emptyActivityDays();
    for (const k of Object.keys(days) as (keyof SideActivityDays)[]) days[k] = whole(d.sideActivityDays?.[k]);
    this.sideActivityDays = days;
    this.reefLuxuryToppings = { abalone: whole(d.reefLuxuryToppings?.abalone), uni: whole(d.reefLuxuryToppings?.uni) };
    this.lastSurfboard = sanitizeBoard(d.lastSurfboard);
    this.derbyBestScore = whole(d.derbyBestScore, DERBY_MAX_SCORE);
    this.hasJuicer = d.hasJuicer === true;
    const rack = Array.isArray(d.savedSurfboards) ? d.savedSurfboards : [];
    this.savedSurfboards = emptyRack().map((_, i) => sanitizeRackBoard(rack[i]));
    this.selectedFruitId = isFruit(d.selectedFruitId) ? d.selectedFruitId : DEFAULT_FRUIT;
    this.unlocksSeenDay = whole(d.unlocksSeenDay);
    this.truckOwned = d.truckOwned === true;
    this.sushiOwned = this.truckOwned && d.sushiOwned === true;
    this.hasFullBar = this.sushiOwned && d.hasFullBar === true;
    this.tonightLocation = this.sushiOwned && d.tonightLocation === 'sushi' ? 'sushi' : this.truckOwned && d.tonightLocation === 'truck' ? 'truck' : 'grill';
    this.shrimpStock = whole(d.shrimpStock, SHRIMP.stockMax);
    this.hasSmoothieStation = this.truckOwned && d.hasSmoothieStation === true;
    this.bakedBefore = d.bakedBefore === true;
    const races = d.rivalRaces;
    this.rivalRaces = { wins: RIVAL_BOATS.map((_, i) => whole(Array.isArray(races?.wins) ? races.wins[i] : 0)), lastDay: whole(races?.lastDay, this.day) };
    const won = sanitizeTrophies(d.trophies, this.day);
    this.trophies = won ?? {};
    this.trophyCounts = sanitizeTrophyCounts(d.trophyCounts, this.day, this.trophies);
    [this.starStreak, this.bestStarStreak] = sanitizeStreak(d.starStreak, d.bestStarStreak, this.day);
    this.trophyNote = won ? 0 : creditOldSave(this);
    if (typeof d.sea === 'string' && SEA_CONDITIONS.some((c) => c.id === d.sea)) this.seaId = d.sea;
    else this.rollSea();
  }
}

/** A rival's rating to one decimal, inside its limits (RIVAL_RANGE). Anything that isn't a number becomes its starting rating. */
function rivalInRange(i: number, rating: unknown): number {
  const start = RIVALS[i].rating, r = typeof rating === 'number' && Number.isFinite(rating) ? rating : start;
  const lo = start - RIVAL_RANGE.wander, hi = Math.min(RIVAL_RANGE.max, start + RIVAL_RANGE.wander);
  return Math.round(Math.max(lo, Math.min(hi, r)) * 10) / 10;
}

/** Favorites with at least one in easy reach: two deep ones keep the first, and the second is picked again from the shallower tiers. */
function withReachable(picks: FishTier[], rng: () => number): FishTier[] {
  let out = picks;
  if (picks.length > 1 && picks.every((t) => t > FAVORITES.reachTier)) {
    const pool = FISH_TIERS.filter((t) => t <= FAVORITES.reachTier);
    let r = rng() * pool.reduce((s, t) => s + CRAVING_WEIGHTS[t], 0);
    out = [picks[0], pool.find((t) => (r -= CRAVING_WEIGHTS[t]) < 0) ?? pool[0]];
  }
  return [...out].sort((a, b) => a - b);
}

const idx = (v: unknown, len: number, fallback: number) => (Number.isInteger(v) && (v as number) >= 0 && (v as number) < len ? (v as number) : fallback);
/** A non-negative whole number (0 for anything else). */
const whole = (v: unknown, max = Number.MAX_SAFE_INTEGER) => { const n = Math.floor(Number(v)); return n > 0 ? Math.min(max, n) : 0; };

function sanitizeRegulars(all: SaveData['regulars'] | null): Partial<Record<RegularId, Friendship>> {
  const out: Partial<Record<RegularId, Friendship>> = {};
  for (const { id } of REGULARS) {
    const f = all?.[id];
    if (f && typeof f === 'object') out[id] = { points: whole(f.points), found: FAVORITE_KINDS.filter((k) => Array.isArray(f.found) && f.found.includes(k)) };
  }
  return out;
}

function sanitizeGazette(g: Partial<GazetteState> | null | undefined, today: number, cravings: FishTier[]): GazetteState {
  const day = whole(g?.day), list = <T,>(v: T[] | undefined): T[] => (Array.isArray(v) ? v : []);
  if (!g || day > today) return emptyGazette();
  const news = list<News>(g.news).filter((n) => n && NEWS_KINDS.includes(n.kind)).map((n) => ({
    kind: n.kind, ...(typeof n.name === 'string' ? { name: n.name } : {}), ...(Number.isFinite(n.stars) ? { stars: n.stars } : {}),
  }));
  // A paper with no headline prints again.
  if (typeof g.headline !== 'string' || typeof g.buzz !== 'string' || !day) return { ...emptyGazette(), news };
  const fish = SPECIES.find((s) => s.id === g.trending && !s.isLegendary && !(day === today && cravings.includes(s.tier)));
  return { day, headline: g.headline, buzz: g.buzz, trending: fish?.id ?? null, recent: list(g.recent).filter((id) => typeof id === 'string').slice(0, GAZETTE.restDays), news };
}

function sanitizeOrders(o: Partial<SpecialOrdersState> | undefined): SpecialOrdersState {
  if (!o || typeof o !== 'object' || !Array.isArray(o.orders)) return emptyOrders();
  const orders = o.orders
    .filter((x) => x && typeof x === 'object' && typeof x.id === 'string' && SPECIES.some((s) => s.id === x.speciesId))
    .map((x) => {
      const needed = Math.max(1, whole(x.needed));
      const delivered = whole(x.delivered, needed);
      return { id: x.id, client: String(x.client ?? ''), speciesId: x.speciesId, needed, delivered, reward: whole(x.reward), completed: delivered >= needed };
    });
  // A board with no usable orders re-rolls (day 0).
  return orders.length ? { day: whole(o.day), orders } : emptyOrders();
}

function sanitizeBoard(b: Partial<SurfboardDesign> | null | undefined): SurfboardDesign | null {
  if (!b || ![b.shape, b.baseColor, b.stripeColor].every((v) => typeof v === 'string')) return null;
  const out: SurfboardDesign = {
    shape: b.shape!, baseColor: b.baseColor!, stripeColor: b.stripeColor!,
    decal: typeof b.decal === 'string' ? b.decal : 'stripe', fins: typeof b.fins === 'string' ? b.fins : 'thruster',
  };
  if (typeof b.art === 'string' && b.art) out.art = b.art;
  return out;
}

function sanitizeRackBoard(c: Partial<CustomSurfboardData> | null | undefined): CustomSurfboardData | null {
  const design = c && typeof c === 'object' ? sanitizeBoard(c.design) : null;
  if (!c || !design) return null;
  const name = typeof c.name === 'string' ? c.name.trim().slice(0, BOARD_NAME_MAX) : '';
  return { name: name || 'My board', design, day: whole(c.day) };
}

function sanitizeTraps(t: Partial<CrabTrapsState> | undefined): CrabTrapsState {
  if (!t || typeof t !== 'object') return emptyTraps();
  const owned = whole(t.owned, TRAP_COSTS.length);
  return { owned, deployed: owned > 0 && t.deployed === true, lastHaulDay: whole(t.lastHaulDay), deployedDay: whole(t.deployedDay), shrimpLogged: whole(t.shrimpLogged),
    spots: Array.isArray(t.spots) ? t.spots.slice(0, owned).map((s) => (s === 'low' || s === 'perfect' ? s : 'good')) : [] };
}

function sanitizeAvatar(a: Partial<AvatarSettings> | undefined): AvatarSettings {
  const d = DEFAULT_AVATAR;
  if (!a || typeof a !== 'object') return { ...d };
  const body: BodyType = a.body === 'female' ? 'female' : 'male';
  return {
    body,
    hair: idx(a.hair, HAIRSTYLES[body].length, 0),
    hairColor: idx(a.hairColor, HAIR_COLORS.length, d.hairColor),
    skin: idx(a.skin, SKIN_TONES.length, d.skin),
    outfit: idx(a.outfit, OUTFITS.length, d.outfit),
    top: idx(a.top, CLOTH_COLORS.length, d.top),
    bottom: idx(a.bottom, CLOTH_COLORS.length, d.bottom),
  };
}

function sanitizeCosmetics(c: Partial<BoatCosmetics> | undefined): BoatCosmetics {
  const out = defaultCosmetics();
  if (!c || typeof c !== 'object') return out;
  out.ownedPaints = Array.isArray(c.ownedPaints) ? [...new Set(c.ownedPaints.filter((i) => idx(i, PAINTS.length, -1) >= 0))] : [];
  const paints: Record<number, unknown> = c.paints && typeof c.paints === 'object' ? c.paints : {};
  for (let lvl = 1; lvl <= BOATS.length; lvl++) {
    const p = paints[lvl];
    if (typeof p === 'number' && out.ownedPaints.includes(p)) out.paints[lvl] = p;
  }
  for (const lvl of Object.keys(DECALS).map(Number)) {
    const ds = c.decals?.[lvl];
    if (!ds) continue;
    const n = DECALS[lvl].length;
    const owned = Array.isArray(ds.owned) ? ds.owned.filter((i) => idx(i, n, -1) >= 0) : [];
    out.decals[lvl] = { owned, active: owned.includes(ds.active) ? ds.active : -1, color: idx(ds.color, DECAL_COLORS.length, 0) };
  }
  return out;
}

/** A bracket left from an earlier day was paid when that day ended, so only today's is kept. */
function sanitizeVolleyball(raw: SaveData['volleyball'], today: number): VolleyballState {
  const n = (v: unknown, max: number) => Math.max(0, Math.min(max, Math.floor(Number(v)) || 0));
  const titles = n(raw?.titles, Number.MAX_SAFE_INTEGER), c = raw?.cup;
  const scores = Array.isArray(c?.scores) ? c.scores.filter((s) => Array.isArray(s) && s.length === 2).map((s): [number, number] => [n(s[0], MATCH.most), n(s[1], MATCH.most)]).filter((s) => winnerOf(...s)).slice(0, CUP.rounds) : [];
  const lost = scores.findIndex((s) => winnerOf(...s) === 'them'), played = lost < 0 ? scores : scores.slice(0, lost + 1), won = lost < 0 ? played.length : lost;
  const cup: Bracket | null = c?.day === today ? { day: today, won, out: lost >= 0 || won === CUP.rounds || c.out === true, scores: played } : null;
  return { paidDay: n(raw?.paidDay, today), bestStars: n(raw?.bestStars, 3) as Stars, titles, ball: n(raw?.ball, ballsOwned(titles) - 1), cup };
}
function sanitizeLegends(raw: SaveData['legendRecords'], today: number): Record<string, LegendRecord> {
  const out: Record<string, LegendRecord> = {};
  for (const { id } of LEGENDARIES) {
    const weight = Number(raw?.[id]?.weight), day = whole(raw?.[id]?.day, today);
    if (weight > 0 && Number.isFinite(weight)) out[id] = { weight, day: day || null };
  }
  return out;
}

function sanitizeJournal(j: Partial<JournalData> | undefined): JournalData {
  const out = emptyJournal();
  if (!j || typeof j !== 'object') return out;
  for (const t of FISH_TIERS) out.caught[t] = Math.max(0, Math.floor(Number(j.caught?.[t]) || 0));
  out.bestPlate = Math.max(0, Number(j.bestPlate) || 0);
  out.perfectPlates = Math.max(0, Math.floor(Number(j.perfectPlates) || 0));
  const badges = Array.isArray(j.badges) ? j.badges.filter((b) => typeof b === 'string') : [];
  if (j.species && typeof j.species === 'object') {
    for (const sp of ALL_FISH) {
      const n = Math.max(0, Math.floor(Number(j.species[sp.id]) || 0));
      if (n) out.species[sp.id] = n;
    }
  } else {
    // v0.2 save: one species per tier. Credit those catches to the tier's classic species.
    for (const t of FISH_TIERS) if (out.caught[t]) out.species[CLASSIC_SPECIES[t]] = out.caught[t];
  }
  // v0.2 badge ids were per tier (discover-3, species-3-15); v0.3 ids are per species.
  out.badges = [...new Set(badges.map((b) => b
    .replace(/^discover-([1-5])$/, (_, t) => `discover-${CLASSIC_SPECIES[Number(t) as FishTier]}`)
    .replace(/^species-([1-5])-(\d+)$/, (_, t, n) => `species-${CLASSIC_SPECIES[Number(t) as FishTier]}-${n}`)))];
  // v5 records: keep valid numbers; v0.4 saves get a count from their species tally and blank records.
  const num = (v: unknown) => Math.max(0, Number(v) || 0);
  const rawStats: Record<string, Partial<SpeciesStats>> = j.stats && typeof j.stats === 'object' ? j.stats : {};
  for (const sp of ALL_FISH) {
    const r = rawStats[sp.id];
    const count = out.species[sp.id] ?? 0;
    if (!count && !r) continue;
    out.stats[sp.id] = {
      count,
      maxWeightKg: num(r?.maxWeightKg),
      fastestCatchSec: num(r?.fastestCatchSec),
      bestPlatePayout: Math.round(num(r?.bestPlatePayout)),
    };
  }
  return out;
}

export const state = new GameState();
