// Boat paints (starter kayak) and decals (upgraded boats). Save-format note: exported names, PAINTS
// length (10), and 3 decals per upgraded boat are part of the save format. Values may be retuned.

export const PAINT_COST = 100;
export const DECAL_COST = 150;

// 10 buyable kayak paints. The kayak starts in its free factory finish (paint index -1).
export const PAINTS: { name: string; hull: number }[] = [
  { name: 'Sunrise Violet', hull: 0x7a56b0 },
  { name: 'Hallabong Tangerine', hull: 0xf3a63a },
  { name: 'Seongsan Turquoise', hull: 0x3fc6c0 },
  { name: 'Canola Yellow', hull: 0xf5d94a },
  { name: 'Coral Red', hull: 0xe0503a },
  { name: 'Deep Navy', hull: 0x2c3a6a },
  { name: 'Kelp Green', hull: 0x3a8a4e },
  { name: 'Basalt Black', hull: 0x2a2630 },
  { name: 'Sea Foam', hull: 0xcfeee4 },
  { name: 'Camellia Pink', hull: 0xe87aa0 },
];
export const FACTORY_KAYAK_HULL = 0xd86a2a;

// 3 decals per upgraded boat, keyed by boat level (2-5). Each matches that boat's personality.
export const DECALS: Record<number, { name: string }[]> = {
  2: [{ name: 'Wave Stripes' }, { name: 'Shark Teeth' }, { name: 'Lucky Mackerel' }],
  3: [{ name: 'Tangerine Crest' }, { name: 'Racing Flame' }, { name: 'Dol Hareubang' }],
  4: [{ name: 'Haenyeo Diver' }, { name: 'Anchor & Rope' }, { name: 'Harbor Crest' }],
  5: [{ name: 'Hallasan Peak' }, { name: 'Golden Tuna' }, { name: 'Jeju Compass Rose' }],
};

// Decal colors (free to swap once a decal is owned).
export const DECAL_COLORS: { name: string; color: number }[] = [
  { name: 'Foam White', color: 0xeaf4ef },
  { name: 'Canola', color: 0xf5d94a },
  { name: 'Tangerine', color: 0xf39a2b },
  { name: 'Turquoise', color: 0x3fc6c0 },
  { name: 'Coral', color: 0xe0503a },
  { name: 'Basalt', color: 0x2a2630 },
  { name: 'Navy', color: 0x2c3a6a },
  { name: 'Gold', color: 0xd4a83a },
];
