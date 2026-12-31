// Hull paints (every boat) and decals (upgraded boats). Save-format note: exported names, PAINTS
// length (10), and 3 decals per upgraded boat are part of the save format. Values may be retuned.
// v0.4: paints work on all 6 boats (a paint you own is yours on every boat); decals moved up one
// level with the boat ladder (Fishing Dinghy is now level 3).

/** What you paint on a hull, in picture pixels. One picture pixel is one hull pixel, and every hull fits inside. */
export const HULL_PIC = { w: 96, h: 24 };
export const FLAG_PIC = { w: 24, h: 16 };
/** What a flag is sewn from: pixels nobody painted show it. */
export const FLAG_CLOTH = 0xf4ead2;
/** The most six hulls and a flag may add to the save, in bytes. */
export const BOAT_ART_SAVE_MAX = 40 * 1024;

export const PAINT_COST = 100;
export const DECAL_COST = 150;

// 10 buyable hull paints. Each boat starts in its own free factory finish (paint index -1).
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

/** First boat level that takes decals (the raft and kayak have no room for one). */
export const FIRST_DECAL_LEVEL = 3;

// 3 decals per upgraded boat, keyed by boat level (3-6). Each matches that boat's personality.
export const DECALS: Record<number, { name: string }[]> = {
  3: [{ name: 'Wave Stripes' }, { name: 'Shark Teeth' }, { name: 'Lucky Mackerel' }],
  4: [{ name: 'Tangerine Crest' }, { name: 'Racing Flame' }, { name: 'Dol Hareubang' }],
  5: [{ name: 'Haenyeo Diver' }, { name: 'Anchor & Rope' }, { name: 'Harbor Crest' }],
  6: [{ name: 'Hallasan Peak' }, { name: 'Golden Tuna' }, { name: 'Jeju Compass Rose' }],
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
