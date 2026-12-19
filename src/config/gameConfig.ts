// Global tuning: resolution, day length, save key, colors.
export const GAME_WIDTH = 480;
export const GAME_HEIGHT = 270;

export const DAY_LENGTH_SECONDS = 90;
export const SAVE_KEY = 'jeju-fishing-save-v1';
export const STARTING_MONEY = 0;
export const STARTING_RATING = 3.0;

// Palette drawn from Jeju itself (see frontend-design plan in README):
// basalt rock, Hallabong tangerine, Seongsan turquoise, canola yellow, abyss indigo, sea foam.
export const PALETTE = {
  basalt: 0x2a2630,
  basaltLight: 0x4a4352,
  basaltDark: 0x17141c,
  tangerine: 0xf39a2b,
  tangerineDark: 0xb8631a,
  turquoise: 0x3fc6c0,
  canola: 0xf5d94a,
  indigo: 0x1d1b4a,
  foam: 0xeaf4ef,
};

export const COLORS = {
  text: PALETTE.foam,
  dim: 0x9d97a8,
  gold: PALETTE.canola,
  accent: PALETTE.tangerine,
  green: 0x7fdc6a,
  red: 0xff6b57,
  cyan: PALETTE.turquoise,
};
