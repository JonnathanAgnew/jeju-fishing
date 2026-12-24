// Location 2: the Coastal Food Truck. Oven, crust bands, Po'Boy menu, scoring weights, the shrimp pantry and the
// Smoothie Station. Rules live in src/systems/FoodTruck.ts. GameState imports this file, so it must stay free of
// game imports.

/** Where tonight's service happens. */
export type NightLocation = 'grill' | 'truck';

export const TRUCK = {
  name: 'Coastal Food Truck',
  dish: "Fish & Shrimp Po'Boys",
  blurb: "Bake the roll, build the Po'Boy, hand it through the window.",
  cost: 1500,
  /** A fish Po'Boy sells for the fish's list price times this, before craving and accuracy. */
  fishPriceFactor: 1.2,
};

export const OVEN = {
  rolls: 2,
  /** Crust gained per second with the door closed and open. */
  closedRate: 8,
  openRate: 3,
  maxCrust: 100,
};

export const CRUSTS = ['Doughy', 'Soft', 'Golden', 'Crunchy', 'Burnt'] as const;
export type Crust = (typeof CRUSTS)[number];
export const ORDERABLE_CRUSTS: Crust[] = ['Soft', 'Golden', 'Crunchy'];
/** A crust band starts at its threshold. Under Soft is Doughy and can't be served; Burnt rolls are thrown away. */
export const CRUST_THRESHOLDS: Record<Crust, number> = { Doughy: 0, Soft: 30, Golden: 50, Crunchy: 70, Burnt: 85 };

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

/** Accuracy = weighted sum. A crust one band off earns CRUST_ADJACENT_CREDIT of its share. */
export const TRUCK_ACCURACY = { crust: 0.4, sauce: 0.3, garnish: 0.3 };
export const CRUST_ADJACENT_CREDIT = 0.45;

export const GUEST_NAMES = ['Mina', 'Jun', 'Soo-ah', 'Dae-ho', 'Hana', 'Kai', 'Lena', 'Omar', 'Yuki', 'Marco', 'Bo-ra', 'Tae', 'Priya', 'Sam',
  'Ji-woo', 'Rosa', 'Eun-ji', 'Theo', 'Ana', 'Min-jun', 'Grace', 'Haru', 'Nia', 'Seo-yeon'];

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
