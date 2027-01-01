// Global tuning: resolution, day length, save key, colors.
// The game world is laid out in 480x270 units. It renders on a 960x540 canvas: every scene's main
// camera is zoomed RENDER_ZOOM (2x, integer) from the top-left, so pixel art stays crisp and text,
// drawn as hi-res vector type, stays sharp at every UI Scale. See src/main.ts.
import { version } from '../../package.json';

/** The badge on the title screen. */
export const VERSION_BADGE = `v${version}`;
export const GAME_WIDTH = 480;
export const GAME_HEIGHT = 270;
export const RENDER_ZOOM = 2;

/** How long a fishing day lasts (seconds), from each of these days on. */
export const DAY_LENGTHS: { fromDay: number; seconds: number }[] = [
  { fromDay: 1, seconds: 90 },
  { fromDay: 6, seconds: 120 },
  { fromDay: 11, seconds: 150 },
];
/** The shortest day. Ask dayLength() in systems/DayClock.ts for a given day's. */
export const DAY_LENGTH_SECONDS = DAY_LENGTHS[0].seconds;
/** A scene whose code is still downloading says so once the wait is this long (ms). */
export const SLOW_AFTER_MS = 700;
export const SAVE_KEY = 'jeju-fishing-save-v1';
export const STARTING_MONEY = 0;
// v0.5: a new Beach Grill is an unknown local shack; it takes several good nights to pass the rivals.
export const STARTING_RATING = 1.5;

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
  text: 0x0c2a44, // v0.3: navy type on frosted glass (GLASS.navy)
  dim: 0x3c5d78, // v0.3: soft navy (GLASS.navySoft)
  gold: PALETTE.canola,
  accent: PALETTE.tangerine,
  green: 0x7fdc6a,
  red: 0xff6b57,
  cyan: PALETTE.turquoise,
};

// v0.3 "Liquid Glass" ocean UI theme: frosted sky-blue / ice glass, navy type, teal/ice/coral buttons.
export const GLASS = {
  navy: 0x0c2a44, // primary text on glass
  navySoft: 0x3c5d78, // secondary text on glass
  white: 0xffffff,
  ice: 0xeef8ff, // frosted ice surface
  sky: 0xbfe6fb, // sky-blue surface
  deep: 0x1d5f8a, // deep ocean surface (white text on it)
  shadow: 0x0a3a66, // soft ocean-blue drop shadow
  edge: 0x7cc0e4, // lower rim of a glass card
  teal: 0x14a3b8, // primary button
  tealHi: 0x3cc8d8,
  coral: 0xff6f61, // danger button
  coralHi: 0xff8f84,
  gold: 0xf2b632, // money / highlight that still reads on light glass
  green: 0x1f9d6b, // success on light glass
  red: 0xd8463a, // error on light glass
  // v0.4 dark glass (matches the HTML Liquid Glass overlay): surface + type that reads on it.
  night: 0x0e1c2e,
  ink: 0xf2f8ff, // primary text on dark glass
  inkSoft: 0xa6c2d8, // secondary text on dark glass
  mint: 0x5ee8a6, // success on dark glass
  rose: 0xff8a7e, // error on dark glass
  amber: 0xffcd5a, // money / highlight on dark glass
};
