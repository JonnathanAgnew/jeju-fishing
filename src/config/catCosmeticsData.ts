// Harbor cat customizer (v0.5 Pass 2): breeds, sizes, fur patterns and colors for the orange dock tom.
// Every option is an index into one of these tables (saved in GameState.catCosmetics). The
// sprites are painted from these by src/ui/cat/paintCat.ts.

/** Ear shapes. */
export type EarStyle = 'pointed' | 'folded' | 'tufted' | 'big' | 'small' | 'round';
/** Tail thickness / fluff. */
export type TailStyle = 'normal' | 'plume' | 'thin';
/** Shape of the head and muzzle. */
export type FaceStyle = 'normal' | 'flat' | 'round' | 'wedge' | 'wrinkle';

export interface BreedDef {
  id: string;
  name: string;
  blurb: string;
  ears: EarStyle;
  tail: TailStyle;
  face: FaceStyle;
  eye: number; // eye color
  /** Coat fluff: 0 sleek, 1 soft fringe, 2 long-hair fringe (adds to the size's own fluff). */
  fluff: number;
  /** Suggested look when the breed is picked (the player can still change everything). */
  suggest: { coat: number; pattern: number; patternColor: number };
  /** Sphynx: no fur, so the coat reads as warm skin. */
  hairless?: boolean;
}

export interface SizeDef { id: string; name: string; blurb: string;
  /** Whole cat against full size, and how much rounder than normal the body is. */
  scale: number; wide: number;
  head: number; // head size against the body
  fluff: number;
}
export interface PatternDef { id: string; name: string; }
export interface ColorDef { name: string; color: number; }

/** 7 base coat colors for the cat itself. */
export const COAT_COLORS: ColorDef[] = [
  { name: 'Ginger Orange', color: 0xe8903a },
  { name: 'Snow White', color: 0xf2efe8 },
  { name: 'Tuxedo Black', color: 0x2e2a36 },
  { name: 'Russian Gray', color: 0x7f8a98 },
  { name: 'Warm Cream', color: 0xeed2a2 },
  { name: 'Chocolate Brown', color: 0x6a4230 },
  { name: 'Cinnamon Caramel', color: 0xb8743e },
];

/** 7 colors for the fur pattern. */
export const PATTERN_COLORS: ColorDef[] = [
  { name: 'Cream', color: 0xf6e6c4 },
  { name: 'Charcoal', color: 0x3a3742 },
  { name: 'Ginger', color: 0xd8782a },
  { name: 'Cocoa', color: 0x5a3a2a },
  { name: 'Silver', color: 0xc4ccd6 },
  { name: 'Cinnamon', color: 0xa85a26 },
  { name: 'Midnight', color: 0x1c1a2a },
];

export const PATTERNS: PatternDef[] = [
  { id: 'solid', name: 'Solid' },
  { id: 'stripes', name: 'Tabby Stripes' },
  { id: 'bib', name: 'Tuxedo Bib' },
  { id: 'patches', name: 'Calico Patches' },
  { id: 'spots', name: 'Spotted' },
  { id: 'point', name: 'Colorpoint' },
];
export type PatternId = 'solid' | 'stripes' | 'bib' | 'patches' | 'spots' | 'point';

export const SIZES: SizeDef[] = [
  { id: 'small', name: 'Small', blurb: 'Petite and kittenish', scale: 0.8, wide: 0.94, head: 1.1, fluff: 0 },
  { id: 'medium', name: 'Medium', blurb: 'The classic dock cat', scale: 0.92, wide: 1, head: 1, fluff: 0 },
  { id: 'fluffy', name: 'Fluffy', blurb: 'Plush from ear to tail', scale: 0.95, wide: 1.08, head: 1, fluff: 2 },
  { id: 'chonk', name: 'Chonk', blurb: 'A gloriously wide round unit', scale: 1, wide: 1.3, head: 1, fluff: 1 },
];

// Indices used by suggestions.
const C = { ginger: 0, white: 1, black: 2, gray: 3, cream: 4, choc: 5, cinnamon: 6 };
const P = { solid: 0, stripes: 1, bib: 2, patches: 3, spots: 4, point: 5 };
const PC = { cream: 0, charcoal: 1, ginger: 2, cocoa: 3, silver: 4, cinnamon: 5, midnight: 6 };

export const BREEDS: BreedDef[] = [
  { id: 'tabby', name: 'Tabby', blurb: 'Striped, streetwise, always first to the sardines.', ears: 'pointed', tail: 'normal', face: 'normal', eye: 0x7ad05a, fluff: 0,
    suggest: { coat: C.ginger, pattern: P.stripes, patternColor: PC.cinnamon } },
  { id: 'tuxedo', name: 'Tuxedo', blurb: 'Dressed for dinner at all times.', ears: 'pointed', tail: 'normal', face: 'normal', eye: 0xe8c040, fluff: 0,
    suggest: { coat: C.black, pattern: P.bib, patternColor: PC.cream } },
  { id: 'calico', name: 'Calico', blurb: 'Three colors, zero patience.', ears: 'pointed', tail: 'normal', face: 'round', eye: 0xd8a040, fluff: 0,
    suggest: { coat: C.white, pattern: P.patches, patternColor: PC.ginger } },
  { id: 'siamese', name: 'Siamese', blurb: 'Talks back. Sapphire eyes, dark points.', ears: 'big', tail: 'thin', face: 'wedge', eye: 0x58a8f0, fluff: 0,
    suggest: { coat: C.cream, pattern: P.point, patternColor: PC.cocoa } },
  { id: 'maine-coon', name: 'Maine Coon', blurb: 'Lynx-tufted ears and a plume of a tail.', ears: 'tufted', tail: 'plume', face: 'normal', eye: 0xd8b040, fluff: 2,
    suggest: { coat: C.cinnamon, pattern: P.stripes, patternColor: PC.cocoa } },
  { id: 'scottish-fold', name: 'Scottish Fold', blurb: 'Folded ears, owl face, permanent surprise.', ears: 'folded', tail: 'normal', face: 'round', eye: 0xe8a030, fluff: 0,
    suggest: { coat: C.gray, pattern: P.solid, patternColor: PC.silver } },
  { id: 'sphynx', name: 'Sphynx', blurb: 'Hairless, warm as a pocket heater.', ears: 'big', tail: 'thin', face: 'wrinkle', eye: 0x8ad8a0, fluff: 0, hairless: true,
    suggest: { coat: C.cream, pattern: P.spots, patternColor: PC.cocoa } },
  { id: 'ragdoll', name: 'Ragdoll', blurb: 'Goes limp when you pick him up. Blue eyes.', ears: 'small', tail: 'plume', face: 'round', eye: 0x5aa0f0, fluff: 1,
    suggest: { coat: C.white, pattern: P.point, patternColor: PC.charcoal } },
  { id: 'persian', name: 'Persian', blurb: 'Flat-faced royalty with a cloud for a coat.', ears: 'small', tail: 'plume', face: 'flat', eye: 0xe89030, fluff: 2,
    suggest: { coat: C.cream, pattern: P.solid, patternColor: PC.cream } },
  { id: 'british-shorthair', name: 'British Shorthair', blurb: 'Round cheeks, copper eyes, plush blue coat.', ears: 'round', tail: 'normal', face: 'round', eye: 0xe88a28, fluff: 1,
    suggest: { coat: C.gray, pattern: P.solid, patternColor: PC.silver } },
];

/** The cat's resting face. The index is what's saved. */
export const EXPRESSIONS: { id: ExpressionId; name: string }[] = [
  { id: 'normal', name: 'Normal' },
  { id: 'happy', name: 'Happy' },
  { id: 'angry', name: 'Angry' },
  { id: 'grumpy', name: 'Grumpy' },
  { id: 'big-eyes', name: 'Big Eyes' },
];
export type ExpressionId = 'normal' | 'happy' | 'angry' | 'grumpy' | 'big-eyes';

export interface CatCosmetics {
  breed: number; // BREEDS
  size: number; // SIZES
  coat: number; // COAT_COLORS
  pattern: number; // PATTERNS
  patternColor: number; // PATTERN_COLORS
  expression: number; // EXPRESSIONS
}

/** The orange striped tom the game started with. */
export const DEFAULT_CAT: CatCosmetics = { breed: 0, size: 1, coat: 0, pattern: 1, patternColor: 5, expression: 0 };

const idx = (v: unknown, len: number, fb: number) => (Number.isInteger(v) && (v as number) >= 0 && (v as number) < len ? (v as number) : fb);
export function sanitizeCat(c: Partial<CatCosmetics> | undefined): CatCosmetics {
  const d = DEFAULT_CAT;
  if (!c || typeof c !== 'object') return { ...d };
  return {
    breed: idx(c.breed, BREEDS.length, d.breed),
    size: idx(c.size, SIZES.length, d.size),
    coat: idx(c.coat, COAT_COLORS.length, d.coat),
    pattern: idx(c.pattern, PATTERNS.length, d.pattern),
    patternColor: idx(c.patternColor, PATTERN_COLORS.length, d.patternColor),
    expression: idx(c.expression, EXPRESSIONS.length, d.expression),
  };
}
