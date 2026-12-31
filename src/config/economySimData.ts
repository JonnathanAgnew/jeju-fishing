// Who plays the economy simulator (systems/EconomySim.ts), and everything it assumes about them. The first block of each
// player is the table in docs/specs/10-progression-economy-and-achievements.md. The rest are assumptions: change one
// because players behave differently, never to make a target pass. No price or payout belongs here.
import type { CatMood } from './catCareData';
import type { SpotGrade } from './trapData';
import type { SkillId } from './volleyballData';

export type PlayerId = 'casual' | 'typical' | 'skilled';
export interface SimPlayer {
  id: PlayerId;
  /** Fish landed per 90 seconds at sea. */
  fishPer90: number;
  /** Plate accuracy on Day 1, and where it has climbed to by `byDay`. */
  accuracy: { from: number; to: number; byDay: number };
  /** Plays one side game on this many days out of every `outOf`. */
  sideGames: { days: number; outOf: number };
  /** Share of nights with a regular's favorite or the Trending Fish on the menu. Null leaves it to luck. */
  hits: number | null;
  mood: CatMood;

  /** Share of what is buried, or grows on the reef, that they come home with. */
  finds: number;
  reef: number;
  derbyScore: number;
  /** Volleyball matches won against each skill, and the share of wins that are 3 clear, then with 5 Perfect hits. */
  volleyball: { wins: Record<SkillId, number>; clear: number; perfects: number };
  /** Builds the surfboard the surfer wished for. */
  readsWish: boolean;
  /** The ground their crab pots soak on, and how much of the haul stays in the sweet band. */
  potSpot: SpotGrade;
  potClean: number;
  crispy: number;
  /** How often a cooler with no free tile left really is packed without a gap. */
  packs: number;
  /** Batch Bake score, 0-6, and the average pour at the bar, 0-1. */
  bake: number;
  pour: number;
  /** Chance to land a Legendary they could reach, and each festival fish. */
  legendary: number;
  festivalFish: number;
}

export const SIM_PLAYERS: Record<PlayerId, SimPlayer> = {
  casual: {
    id: 'casual', fishPer90: 5, accuracy: { from: 0.75, to: 0.92, byDay: 25 }, sideGames: { days: 1, outOf: 3 }, hits: null, mood: 'content',
    finds: 0.6, reef: 0.35, derbyScore: 500, volleyball: { wins: { easy: 0.75, medium: 0.5, hard: 0.25 }, clear: 0.5, perfects: 0.05 },
    readsWish: false, potSpot: 'good', potClean: 0.4, crispy: 0.15, packs: 0.3, bake: 2, pour: 0.5,
    legendary: 0.1, festivalFish: 0.5,
  },
  typical: {
    id: 'typical', fishPer90: 7, accuracy: { from: 0.87, to: 0.95, byDay: 20 }, sideGames: { days: 2, outOf: 3 }, hits: 1 / 3, mood: 'happy',
    finds: 0.75, reef: 0.5, derbyScore: 950, volleyball: { wins: { easy: 0.9, medium: 0.72, hard: 0.44 }, clear: 0.6, perfects: 0.2 },
    readsWish: true, potSpot: 'good', potClean: 0.6, crispy: 0.35, packs: 0.6, bake: 3.5, pour: 0.75,
    legendary: 0.3, festivalFish: 0.7,
  },
  skilled: {
    id: 'skilled', fishPer90: 10, accuracy: { from: 0.97, to: 0.97, byDay: 1 }, sideGames: { days: 1, outOf: 1 }, hits: 0.7, mood: 'overjoyed',
    finds: 0.95, reef: 0.75, derbyScore: 1450, volleyball: { wins: { easy: 0.99, medium: 0.96, hard: 0.92 }, clear: 0.85, perfects: 0.9 },
    readsWish: true, potSpot: 'perfect', potClean: 0.85, crispy: 0.65, packs: 0.9, bake: 5, pour: 0.95,
    legendary: 0.7, festivalFish: 0.9,
  },
};

export const SIM = {
  /** A night's accuracy lands this far either side of the player's own. */
  nightSwing: 0.08,
  /** A day's catch lands this far either side of the player's rate. */
  catchSwing: 0.15,
  /**
   * How often a player goes for each depth: 1 for the deepest their rod lands in comfort (LUCKY_TIER), less for each tier
   * above it, and seldom for one the rod can only just manage (TIER_ACCESS). Scaled by how many fish the band holds that day.
   */
  aim: { shallower: [1, 1 / 2, 1 / 3, 1 / 4, 1 / 5], deeper: 1 / 4 },
  /** Score of each slice in a fillet cut badly. A good one scores full marks. */
  sloppyCut: 0.6,
  /** They stop buying and save for the next location once it costs less than this many nights' income. */
  saveNights: 4,
  /** A run stops here even with something left to buy. */
  maxDays: 90,
};
