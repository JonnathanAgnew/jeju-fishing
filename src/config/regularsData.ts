// The six VIP regulars: who they are, what they love, and what friendship brings. Their words are in regularsText.ts;
// the rules are in systems/Regulars.ts. GameState imports this file, so it must stay free of game imports.
import type { DrinkId } from './barData';
import type { FruitId } from './fruitStandData';

export type RegularId = 'moon' | 'bora' | 'baek' | 'haneul' | 'sora' | 'elder';
export interface RegularDef {
  id: RegularId;
  name: string;
  who: string;
  /** Favorite species, fruit and bar drink. */
  fish: string;
  fruit: FruitId;
  drink: { id: DrinkId; zeroProof: boolean };
}

export const REGULARS: RegularDef[] = [
  { id: 'moon', name: 'Captain Moon', who: 'Retired ferry captain', fish: 'red-tilefish', fruit: 'tangerine', drink: { id: 'highball', zeroProof: false } },
  { id: 'bora', name: 'Bo-ra', who: 'The surfer from the Surfboard Shop', fish: 'flying-fish', fruit: 'mango', drink: { id: 'mule', zeroProof: false } },
  { id: 'baek', name: 'Baek', who: 'Picky food critic', fish: 'grouper', fruit: 'lime', drink: { id: 'sour', zeroProof: false } },
  { id: 'haneul', name: 'Ha-neul', who: 'Late-night acoustic guitarist', fish: 'jeju-mackerel', fruit: 'peach', drink: { id: 'spritz', zeroProof: false } },
  { id: 'sora', name: 'Sora', who: 'Local artist', fish: 'yellowtail', fruit: 'strawberry', drink: { id: 'spritz', zeroProof: false } },
  { id: 'elder', name: 'Elder Go', who: 'Oldest person in the harbor', fish: 'croaker', fruit: 'pineapple', drink: { id: 'highball', zeroProof: true } },
];
export const regularById = (id: RegularId): RegularDef => REGULARS.find((r) => r.id === id)!;
export const isRegular = (id: unknown): id is RegularId => REGULARS.some((r) => r.id === id);

export const REGULAR_VISITS = {
  /** No regular before this day, then one a night. */
  firstDay: 5,
  /** Always the last guest of the night, and plays guitar once served. */
  lastGuest: 'haneul' as RegularId,
};

/** Friendship for one visit. Each part counts once. */
export const VISIT_POINTS = { served: 1, fish: 1, drink: 1, perfect: 1 };

/** Friendship ranks in order. `tip` is the flat tip on every paid visit from that rank on. */
export const RANKS = [
  { name: 'Familiar face', points: 2, tip: 0, brings: 'A note for your wall' },
  { name: 'Regular', points: 5, tip: 5, brings: 'Tips $5 every visit' },
  { name: 'Friend', points: 9, tip: 5, brings: 'A Polaroid and a story for your wall' },
  { name: 'Good friend', points: 13, tip: 10, brings: 'Tips $10 every visit' },
  { name: 'Family', points: 18, tip: 15, brings: 'A keepsake for your wall. Tips $15 every visit' },
];

/** What hangs on the wall and the rank (1-5) that brings it. */
export const WALL_ITEMS = [
  { kind: 'note', rank: 1 },
  { kind: 'polaroid', rank: 3 },
  { kind: 'keepsake', rank: 5 },
] as const;
export type WallKind = (typeof WALL_ITEMS)[number]['kind'];
/** One thing a regular gave you. */
export interface WallItem { id: RegularId; kind: WallKind; }

/** The things a player finds out by serving them. */
export type FavoriteKind = 'fish' | 'fruit' | 'drink';
export const FAVORITE_KINDS: FavoriteKind[] = ['fish', 'fruit', 'drink'];
/** One regular's friendship, as saved. */
export interface Friendship { points: number; found: FavoriteKind[]; }

/** Broad color of the truck's paint, for what regulars say about it. */
export type PaintFamily = 'warm' | 'sunny' | 'cool' | 'light' | 'dark';
/** The family of each hull paint in boatCosmeticsData.ts, by its name. */
export const PAINT_FAMILIES: Record<string, PaintFamily> = {
  'Sunrise Violet': 'cool', 'Hallabong Tangerine': 'warm', 'Seongsan Turquoise': 'cool', 'Canola Yellow': 'sunny', 'Coral Red': 'warm',
  'Deep Navy': 'dark', 'Kelp Green': 'cool', 'Basalt Black': 'dark', 'Sea Foam': 'light', 'Camellia Pink': 'warm',
};
/** A truck with more of its paint worn than this share still counts as rusty. */
export const RUSTY_SHARE = 0.1;
/** How often a regular with something left to find out drops a hint as they arrive. */
export const HINT_CHANCE = 0.5;
