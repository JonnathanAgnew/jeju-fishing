// Location 2: the Coastal Food Truck. The Batch Bake, Po'Boy menu, scoring weights, the shrimp pantry and the
// Smoothie Station. Rules live in src/systems/FoodTruck.ts. GameState imports this file, so it must stay free of
// game imports.

/** Where tonight's service happens. */
export type NightLocation = 'grill' | 'truck' | 'sushi';

export const TRUCK = {
  name: 'Coastal Food Truck',
  dish: "Fish & Shrimp Po'Boys",
  blurb: "Bake tonight's bread, build the Po'Boy, hand it through the window.",
  cost: 1500,
  /** A fish Po'Boy sells for the fish's list price times this, before craving and accuracy. */
  fishPriceFactor: 1.2,
};

export type BakeGrade = 'perfect' | 'good' | 'rough';
/** The Batch Bake at the start of a truck night (systems/BatchBake.ts). Times are seconds, crust runs 0-100. */
export const BAKE = {
  /** Time a marker takes to cross the dough or a loaf. */
  cross: 1.1,
  folds: 4,
  /** Where each loaf's dotted line sits along it, 0-1. */
  cutMarks: [0.5, 0.36, 0.64],
  /** How far from the mark, early or late, a press still earns each grade. */
  perfect: 0.08,
  good: 0.18,
  /** Holding the button this long butters the whole tray. */
  butterTime: 1.6,
  /** The crust climbs from 0 to 100 in this long, and the tray comes out by itself at 100. */
  time: 7,
  /** Crust at which pulling the tray is Perfect, and Good. */
  golden: [62, 72] as const,
  fine: [52, 82] as const,
  points: { perfect: 2, good: 1, rough: 0 } as Record<BakeGrade, number>,
};

export type BatchId = 'golden' | 'warm' | 'homemade';
export interface BatchDef {
  id: BatchId;
  name: string;
  /** The least a bake scores to earn it. */
  score: number;
  /** Flat tip on every paid Po'Boy tonight, after every multiplier. */
  tip: number;
}
/** Best first. */
export const BATCHES: BatchDef[] = [
  { id: 'golden', name: 'Golden Batch', score: 4.5, tip: 8 },
  { id: 'warm', name: 'Warm Batch', score: 2.5, tip: 5 },
  { id: 'homemade', name: 'Homemade Batch', score: 0, tip: 2 },
];

export const SAUCES = ['Remoulade', 'Gochujang Mayo', 'Hallabong Tartar', 'Plain'] as const;
export const GARNISHES = ['Slaw', 'Pickles', 'Perilla', 'None'] as const;
export type Sauce = (typeof SAUCES)[number];
export type Garnish = (typeof GARNISHES)[number];
export const SAUCE_COLORS: Record<Sauce, number> = {
  Remoulade: 0xe8b878, 'Gochujang Mayo': 0xe8603a, 'Hallabong Tartar': 0xf4d870, Plain: 0xf4ecd8,
};
export const GARNISH_COLORS: Record<Garnish, number> = { Slaw: 0xc8e0a0, Pickles: 0x6a9a3a, Perilla: 0x3e7a4a, None: 0x555555 };
/** How guests pick, index aligned with the lists above. */
export const SAUCE_WEIGHTS = [30, 30, 25, 15];
export const GARNISH_WEIGHTS = [30, 25, 30, 15];

/** Accuracy = weighted sum. The roll's share is always earned. */
export const TRUCK_ACCURACY = { roll: 0.4, sauce: 0.3, garnish: 0.3 };

/** Shrimp from the crab pots, kept for the truck. */
export const SHRIMP = {
  name: "Shrimp Po'Boy",
  price: 24,
  perPlate: 3,
  stockMax: 30,
  /** Share of guests who order shrimp while at least `perPlate` are in stock. */
  orderShare: 0.25,
};

/** One-off add-on for the truck: a blender jug of smoothie for the night. */
export const SMOOTHIE_STATION = {
  name: 'Smoothie Station',
  blurb: 'Blend two fruits into a jug. Every paid plate goes out with a smoothie and a tip.',
  cost: 250,
  fruits: 2,
  /** Flat tip per paid plate once the jug is full, after every multiplier. */
  tip: { min: 9, max: 14 },
};

/** Hold to blend, let go on the line. Short of the window you keep blending; past it the jug still fills. */
export const BLEND = {
  rate: 0.5, // blender fill per second held (0-1)
  line: 0.75,
  window: 0.06, // ± around the line that counts as a perfect stop
};
