// Beach volleyball and its tournaments (spec 09b): teams, timing, chances, prizes and ball designs. The rules are in
// systems/Volleyball.ts and VolleyballCup.ts. GameState imports this file, so it must stay free of game imports.
import type { RegularId } from './regularsData';

/** The court, in world pixels from the net. Your half is negative, theirs positive. */
export const COURT = {
  /** How far each half runs from the net. */
  half: 140,
  /** Where balls come down, from the net. */
  land: { near: 14, far: 134 },
  /** Where you can walk, from the net. */
  walk: { near: 8, far: 150 },
  /** A ball landing closer to the net than this is Nico's, or the front local's. */
  front: 64,
  /** Where the partners wait, from the net. */
  home: { front: 40, back: 104 },
  /** Where a serve is hit from. */
  serve: 144,
  /** Where the second touch goes, and where a spike is hit. */
  set: 46,
  spike: 24,
  /** Where a dig that didn't hold comes down. */
  lost: 196,
  /** Aimed balls land inside these. */
  aim: { near: [16, 56], far: [92, 132] },
} as const;

/** Seconds either side of the ring closing, and pixels from the shadow. */
export const HIT = { perfect: 0.08, good: 0.18, loose: 0.32, reach: 28, /** A press this soon after the ball left a hand is ignored, so a double press never costs a point. */ guard: 0.25 } as const;

export const SPEED = { you: 150, nico: 140 } as const;

/** Seconds a ball is in the air. */
export const AIR = { serve: 1.1, dig: 1.2, set: 1.3, spike: 0.85, /** A Loose hit is high and slow. */ loose: { dig: 1.5, set: 1.6, spike: 1.35 }, min: 0.8 } as const;
/** How high the ball is over the sand when it is hit, and how high each shot climbs over the line between its ends. */
export const HEIGHT = { hit: { serve: 58, dig: 24, set: 54, spike: 84 }, rise: { serve: 58, dig: 72, set: 62, spike: 6, loose: 40 } } as const;

/** How often a dig off a spike stays in play. Digs off a serve, and sets, always do. */
export const HOLD = { perfect: 0.95, good: 0.85, loose: 0.6 } as const;
/** What the grade of your spike does to the locals' chance of returning it. */
export const SPIKE_SWING = { perfect: -0.2, good: 0, loose: 0.1 } as const;

export const MATCH = { points: 7, lead: 2, most: 9, /** Seconds between a point and the next serve. */ pause: 1.4 } as const;

export type SkillId = 'easy' | 'medium' | 'hard';
export const SKILLS: Record<SkillId, { name: string; speed: number; returns: number }> = {
  easy: { name: 'Easy', speed: 110, returns: 0.72 },
  medium: { name: 'Medium', speed: 130, returns: 0.8 },
  hard: { name: 'Hard', speed: 145, returns: 0.86 },
};

export type TeamId = 'moonElder' | 'soraHaneul' | 'udo' | 'boraBaek' | 'seongsan' | 'halla' | 'kim';
export interface TeamDef {
  id: TeamId;
  name: string;
  /** For the bracket and the score. */
  short: string;
  skill: SkillId;
  /** Two regulars, or the crew of a rival restaurant. */
  players: readonly [RegularId, RegularId] | null;
  color: number;
}
export const TEAMS: readonly TeamDef[] = [
  { id: 'moonElder', name: 'Captain Moon and Elder Go', short: 'Moon & Go', skill: 'easy', players: ['moon', 'elder'], color: 0x6fa8dc },
  { id: 'soraHaneul', name: 'Sora and Ha-neul', short: 'Sora & Ha-neul', skill: 'easy', players: ['sora', 'haneul'], color: 0xc79af0 },
  { id: 'udo', name: 'Udo Peanut Fish Shack', short: 'Udo Peanut', skill: 'easy', players: null, color: 0xffcf7a },
  { id: 'boraBaek', name: 'Bo-ra and Baek', short: 'Bo-ra & Baek', skill: 'medium', players: ['bora', 'baek'], color: 0x6fd6c4 },
  { id: 'seongsan', name: 'Seongsan Sunrise Grill', short: 'Seongsan', skill: 'medium', players: null, color: 0xff9a7a },
  { id: 'halla', name: 'Halla Hoe Hut', short: 'Halla Hoe', skill: 'hard', players: null, color: 0x8ee0b0 },
  { id: 'kim', name: 'Grandma Kim Haenyeo Kitchen', short: 'Grandma Kim', skill: 'hard', players: null, color: 0xb0c0ff },
];
export const teamById = (id: TeamId): TeamDef => TEAMS.find((t) => t.id === id)!;
export const OUR_TEAM = { short: 'You & Nico', color: 0xff6f61 } as const;

export const VOLLEYBALL_DAY = 10;
/** The first few days' opponents are Easy, so the first matches are kind. */
export const GENTLE_DAYS = 3;

export type Stars = 0 | 1 | 2 | 3;
/** What a day's match pays, by its stars. */
export const MATCH_PAY: Record<Stars, number> = { 0: 10, 1: 25, 2: 35, 3: 45 };
/** Points clear for two stars, and Perfect hits on top of that for three. */
export const STAR_RULES = { clear: 3, perfects: 5 } as const;

export const CUP = { firstDay: 15, /** Days between tournaments, at least. */ rest: 5, rounds: 3 } as const;
/** Prize by rounds won: out in the quarter-final, out in the semi-final, runner-up, champion. */
export const CUP_PRIZES = [20, 50, 100, 200] as const;
export const CUP_FINISH = ['Quarter-finalists', 'Semi-finalists', 'Runners-up', 'Champions'] as const;
export const ROUND_NAMES = ['Quarter-final', 'Semi-final', 'Final'] as const;

/** Ball designs. The first is everyone's; each title brings the next. */
export interface BallDef { name: string; a: number; b: number; c: number }
export const BALLS: readonly BallDef[] = [
  { name: 'Classic', a: 0xfff4dc, b: 0xffc84a, c: 0x3f8fd0 },
  { name: 'Tangerine', a: 0xff9a3c, b: 0xffc070, c: 0x4f9a4a },
  { name: 'Camellia', a: 0xe8486a, b: 0xffd0d8, c: 0xffe08a },
  { name: 'Haenyeo', a: 0x24304c, b: 0xff7a5c, c: 0xf4ecd8 },
  { name: 'Canola', a: 0xffe04a, b: 0xfff6b8, c: 0x6fae4a },
  { name: 'Moonlit', a: 0x5a4aa8, b: 0xc8b8ff, c: 0xfff2b0 },
];
