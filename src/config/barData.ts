// The Full Bar at the Pier Sunset Restaurant: its price, drinks, pouring and tips. Rules live in src/systems/Bar.ts.

export const FULL_BAR = {
  name: 'Full Bar',
  blurb: 'Some guests order a drink with their plate and tip for it.',
  cost: 1200,
  /** Share of sushi guests who order a drink. */
  orderShare: 0.45,
  /** Share of drinks ordered zero-proof. */
  zeroProofShare: 0.5,
};

/** Levels are shares of the glass, 0-1. */
export const POUR = {
  /** Glass filled per second while the button is held. */
  rate: 0.32,
  /** Full marks this close to the line. */
  full: 0.04,
  /** No marks from this far off. Letting go further short than this keeps the pour open. */
  none: 0.2,
};
/** Seconds of shaking or stirring. */
export const MIX_TIME = 0.9;
/** Flat tip for a drink by pour score, after every multiplier. */
export const DRINK_TIP = { min: 12, max: 20 };

export const MIX_METHODS = ['Shake', 'Stir'] as const;
export type MixMethod = (typeof MIX_METHODS)[number];
export const BAR_GARNISHES = ['Hallabong slice', 'Mint sprig', 'Seaweed crisp', 'Lime wheel'] as const;
export type BarGarnish = (typeof BAR_GARNISHES)[number];

/** One pour. `line` is how full the glass is once it's in, so lines only climb. */
export interface DrinkPart { name: string; color: number; line: number; }
export type DrinkId = 'highball' | 'spritz' | 'sour' | 'mule';
export interface DrinkDef {
  id: DrinkId;
  name: string;
  glass: 'tall' | 'wine' | 'coupe' | 'mug';
  parts: DrinkPart[];
  /** What replaces the first part in the zero-proof version. The steps and lines stay the same. */
  zeroProof: { name: string; color: number };
  method: MixMethod;
  garnish: BarGarnish;
}

export const DRINKS: DrinkDef[] = [
  {
    id: 'highball', name: 'Hallabong Highball', glass: 'tall', method: 'Stir', garnish: 'Hallabong slice',
    parts: [{ name: 'Whisky', color: 0xc87a2a, line: 0.25 }, { name: 'Hallabong juice', color: 0xffa02e, line: 0.55 }, { name: 'Soda', color: 0xffe0a0, line: 0.85 }],
    zeroProof: { name: 'Barley tea', color: 0xa8662e },
  },
  {
    id: 'spritz', name: 'Omija Spritz', glass: 'wine', method: 'Stir', garnish: 'Mint sprig',
    parts: [{ name: 'Sparkling wine', color: 0xf4dc9a, line: 0.4 }, { name: 'Omija syrup', color: 0xe0405a, line: 0.6 }, { name: 'Soda', color: 0xffb0b4, line: 0.82 }],
    zeroProof: { name: 'Sparkling grape', color: 0xe4e8a0 },
  },
  {
    id: 'sour', name: 'Haenyeo Sour', glass: 'coupe', method: 'Shake', garnish: 'Seaweed crisp',
    parts: [{ name: 'Citrus soju', color: 0xcfe8d8, line: 0.35 }, { name: 'Lemon juice', color: 0xf8e060, line: 0.6 }, { name: 'Honey', color: 0xf0b040, line: 0.78 }],
    zeroProof: { name: 'Pear juice', color: 0xe8eab8 },
  },
  {
    id: 'mule', name: 'Sunset Soju Mule', glass: 'mug', method: 'Shake', garnish: 'Lime wheel',
    parts: [{ name: 'Soju', color: 0xdcecf0, line: 0.3 }, { name: 'Lime juice', color: 0xb8dc58, line: 0.5 }, { name: 'Ginger fizz', color: 0xffc070, line: 0.86 }],
    zeroProof: { name: 'Coconut water', color: 0xf0f4ec },
  },
];
