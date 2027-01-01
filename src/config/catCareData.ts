// Caring for the dock cat: what he eats, how the bond grows, what a happy cat is worth, and how he moves when he plays.
// Rules live in systems/CatCare.ts and systems/CatChase.ts.
import type { FishTier } from './fishData';

export const TREAT = { cost: 3, start: 3, max: 9 };
export const YARN = { cost: 15 };

/** Bond points for each kind of care, once a day each. */
export const CARE_POINTS = { treat: 2, fish: 3, play: 2, pet: 1 };
/** The biggest fish he can finish in one sitting. */
export const MEAL_TIER: FishTier = 1;

export interface BondRank { name: string; at: number; /** What the rank brings, for the Harbor's cat card. */ perk: string; }
export const BOND_RANKS: readonly BondRank[] = [
  { name: 'Curious', at: 0, perk: 'He knows your smell.' },
  { name: 'Friendly', at: 8, perk: 'Trots over when you arrive.' },
  { name: 'Close', at: 25, perk: 'Brings twice the cash.' },
  { name: 'Best friends', at: 50, perk: 'Leans on your leg at dawn.' },
  { name: 'Family', at: 90, perk: 'Wears a red collar with a bell.' },
];
/** Rank numbers (1-5) that bring something. */
export const RANK = { trots: 2, richGifts: 3, leans: 4, collar: 5 };

export type CatMood = 'content' | 'happy' | 'overjoyed';
export interface MoodPerks {
  name: string;
  /** More fish of the rod's lucky tier. */
  extraFish: number;
  /** Weight multiplier for each tier's rarest species. */
  rareWeight: number;
  /** Added to the day's Legendary chance. */
  legendary: number;
  /** Share of paid guests who stop to admire him. */
  admirers: number;
  /** Chance of a gift in the morning. */
  gift: number;
}
export const MOODS: Record<CatMood, MoodPerks> = {
  content: { name: 'Content', extraFish: 0, rareWeight: 1, legendary: 0, admirers: 0, gift: 0 },
  happy: { name: 'Happy', extraFish: 1, rareWeight: 1.15, legendary: 0.02, admirers: 0.25, gift: 0.15 },
  overjoyed: { name: 'Overjoyed', extraFish: 2, rareWeight: 1.3, legendary: 0.05, admirers: 0.5, gift: 0.35 },
};

/** The deepest tier a rod lands in comfort, by rod level from 1. The lucky fish swim there. */
export const LUCKY_TIER: readonly FishTier[] = [2, 3, 3, 4, 4, 5];

/** An admirer's flat tip: this much at Curious, and `perRank` more for each rank after it. */
export const CAT_TIP = { base: 2, perRank: 1 };

export type GiftKind = 'shell' | 'treat' | 'cash';
export const GIFT = {
  odds: { shell: 0.5, treat: 0.3, cash: 0.2 } as Record<GiftKind, number>,
  cash: [5, 10] as [number, number],
  repeatShell: 5,
  fullJar: 3,
  /** Overjoyed mornings in a row without a gift before one is certain. */
  owedAfter: 4,
  /** Seconds a morning with a gift runs longer. */
  extraSec: 1.5,
};
export const SHELLS = ['Scallop', 'Moon snail', 'Cowrie', 'Top shell', 'Sand dollar', 'Cone', 'Angel wing', 'Baby conch'] as const;

/** How he moves, in world px and seconds. */
export const CHASE = {
  topSpeed: 95,
  /** On a long strip he runs faster: this share of its length a second, so a dot at the far end is still caught within 3 seconds. */
  longStrip: 0.67,
  /** Seconds from standing to top speed. */
  ramp: 0.5,
  /** He starts to crouch once the dot has stayed this close, for this long. */
  crouchRange: 24,
  crouchAfter: 0.5,
  /** He stops this far short of the dot, a comfortable leap away. */
  stalk: 16,
  /** Seconds of wiggling before he leaps. */
  wiggle: 0.35,
  pounceSec: 0.35,
  pounceHeight: 10,
  catchRange: 8,
  proudSec: 0.9,
  skidSec: 0.3,
  /** Speed at which turning around becomes a skid. */
  skidFrom: 45,
  /** Pounces that count as today's play. */
  pouncesForPlay: 3,
  trotSpeed: 45,
  zoomSpeed: 130,
  /** Seconds after the last bit of attention before he goes back to his day. */
  settleSec: 4,
};
/** Fetch with the yarn ball at the Harbor: how it flies, and how he brings it back. */
export const FETCH = {
  gravity: 300,
  /** Share of its speed it keeps: upward from the planks, sideways at each bounce, and back from the pier's ends. */
  bounce: 0.58,
  grip: 0.8,
  edge: 0.6,
  /** A hop slower than this is a roll. */
  lowHop: 22,
  /** What rolling takes off its speed in a second. */
  drag: 42,
  /** Half its width. */
  radius: 3.25,
  /** The fastest flick, and the highest it may fly: the 3D set's picture of the cats ends above that. */
  topSpeed: 300,
  ceiling: 46,
  /** A click's lob: seconds in the air from the shortest to the longest, and px it covers for each second more. */
  lobSec: [0.5, 1] as [number, number],
  lobPace: 360,
  /** He leaps once it has bounced and is this near, and this low. */
  reach: 20,
  low: 10,
  leapSec: 0.26,
  leapHeight: 8,
  carrySpeed: 85,
  /** He puts it down this far from his paws. */
  dropGap: 13,
  dropSec: 1.1,
  /** Seconds he waits for a throw before the ball is put away. */
  stowSec: 30,
  /** Where you stand, in from the pier's end. */
  you: 16,
};
export const CUDDLE = { holdSec: 0.5, bellySec: 1.8, loafSec: 3, dashes: 2, petSec: 2.2 };
/** Eating: Big Eyes, then a Happy face, then his own. */
export const MEAL = { eyesSec: 0.9, crunchSec: 0.8, happySec: 4, /** A polite sniff when he's full. */ sniffSec: 1.2 };

/** The stretch he plays on, in world px: at the Harbor from the finger dock far down the pier, at night a ledge between two guests. */
export const HARBOR_STRIP = { x0: 200, x1: 440 };
/** The same in the Harbor's 3D set, where the open pier sits elsewhere. `mirrored` is for days he fishes off its other side. */
export const HARBOR_STRIP_3D = { plain: { x0: 240, x1: 400 }, mirrored: { x0: 162, x1: 322 } };
/** Where he joins and leaves it, for each of his four daily routines. */
export const HARBOR_HOMES: readonly number[] = [280, 277, 281, 281];
export const NIGHT_STRIP = { x0: 276, x1: 360 };
/** Where he naps at night, between the guests' tickets. */
export const NIGHT_HOME = 318;
/** The black cat's seat by the grill, clear of the cook and the middle guest. */
export const NIGHT_QUEEN_X = 198;
