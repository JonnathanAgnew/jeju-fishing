// Avatar customization tables. Save-format note: the exported names and array lengths are part of the
// save format (GameState stores indices into these arrays). Colors and labels may be retuned.

export type BodyType = 'male' | 'female';

export const AVATAR_SIZE = { w: 24, h: 32 }; // one frame, in px

export const HAIRSTYLES: Record<BodyType, string[]> = {
  male: ['Buzz Cut', 'Side Part', 'Spiky', 'Undercut', 'Curly Top', 'Mohawk', 'Long Surfer', 'Man Bun', 'Afro', 'Bald Cap'],
  female: ['Pixie', 'Bob', 'Ponytail', 'Twin Buns', 'Long Straight', 'Braid', 'Curly', 'Side Swept', 'Haenyeo Wrap', 'Space Buns'],
};

// 8 hair colors.
export const HAIR_COLORS: { name: string; color: number }[] = [
  { name: 'Black', color: 0x24202a },
  { name: 'Dark Brown', color: 0x4a2e1e },
  { name: 'Chestnut', color: 0x7a4426 },
  { name: 'Auburn', color: 0x9a3a22 },
  { name: 'Honey', color: 0xc89048 },
  { name: 'Platinum', color: 0xe8e0c8 },
  { name: 'Silver', color: 0xa8acb8 },
  { name: 'Ocean Teal', color: 0x2aa6a0 },
];

// 8 skin tones ("Avatar Color").
export const SKIN_TONES: { name: string; color: number }[] = [
  { name: 'Porcelain', color: 0xf6dcc8 },
  { name: 'Fair', color: 0xeec4a2 },
  { name: 'Light', color: 0xe0ac84 },
  { name: 'Golden', color: 0xd09868 },
  { name: 'Tan', color: 0xb87c50 },
  { name: 'Bronze', color: 0x96603c },
  { name: 'Brown', color: 0x74462a },
  { name: 'Deep', color: 0x4e2e1e },
];

// 5 fisher-themed outfits.
export const OUTFITS: { name: string; top: string; bottom: string }[] = [
  { name: 'Beach Tee & Board Shorts', top: 'Beach Tee', bottom: 'Board Shorts' },
  { name: "Fisherman's Vest & Cargo Shorts", top: "Fisherman's Vest", bottom: 'Cargo Shorts' },
  { name: 'Striped Sailor Shirt & Overalls', top: 'Striped Sailor Shirt', bottom: 'Overalls' },
  { name: 'Harbor Rain Slicker & Waders', top: 'Harbor Rain Slicker', bottom: 'Waders' },
  { name: 'Jeju Diver Wetsuit', top: 'Wetsuit Top', bottom: 'Wetsuit Legs' },
];

// 10 clothing colors, shared by tops and bottoms.
export const CLOTH_COLORS: { name: string; color: number }[] = [
  { name: 'Tangerine', color: 0xf39a2b },
  { name: 'Turquoise', color: 0x3fc6c0 },
  { name: 'Canola', color: 0xf5d94a },
  { name: 'Coral', color: 0xe86a5a },
  { name: 'Navy', color: 0x2c3a6a },
  { name: 'Forest', color: 0x3a7a4a },
  { name: 'Slicker Yellow', color: 0xffc83a },
  { name: 'Charcoal', color: 0x3a3640 },
  { name: 'Sand', color: 0xd8c49a },
  { name: 'White', color: 0xeaf4ef },
];
