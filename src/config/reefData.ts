// Haenyeo reef dive: breath, swimming, prying, jellyfish, loot and reef shape. World units are 480x270
// px a screen, times seconds. The rules that use these live in systems/ReefDive.ts.
import { REEF_GARNISH_TIP } from './cookingData';

export type ReefKind = 'uni' | 'abalone' | 'pearl';

export const REEF = {
  width: 900, // about 1.9 screens
  height: 560, // about 2.1 screens, sky included
  water: 86, // the waterline
  column: 12, // width of one basalt column
  startX: 322, // where the float waits
  /** Floor outline [x, y]: shallow shelf, middle terrace, a stack to climb over, then the gully. */
  floor: [[0, 150], [38, 168], [60, 224], [232, 238], [262, 332], [428, 346], [450, 252], [510, 234], [532, 420], [562, 500], [758, 506], [788, 404], [850, 392], [878, 252], [900, 232]] as [number, number][],
  jitter: 13, // each column stands this much higher or lower
};

export const BREATH = {
  seconds: 36,
  duck: 0.7, // the opening duck dive, before steering starts
  margin: 0.9, // spare seconds kept in the "air to get back" mark
  warn: 2.5, // heartbeat starts this long before the mark
  emptyRetry: 0.5, // back at the surface with an empty net and more air than this share: the dive goes on
};

export const SWIM = {
  speed: 80, up: 1.08, down: 0.96, // px/s, and the help of a wetsuit's lift going up
  accel: 3.4, glide: 1.5, // how fast velocity follows the stroke / fades without one (per second)
  lift: 9, liftFade: 190, // idle drift up near the surface, gone this deep
  radius: 8,
  stopAt: 9, slowAt: 44, // mouse-follow: rest this close to the cursor, ease in from here
};

/** Swimming into a step no taller than this lifts the diver over it, this fast (px/s). */
export const STEP_UP = 46;
export const STEP_LIFT = 58;

export const PRY = {
  reach: 40, // an item this close to the diver can be worked
  stand: 25, // where the diver settles while prying
  sweep: 0.9, // seconds for the marker to go once round
  gold: [0.56, 0.82] as [number, number], // let go here for a clean pry
  tapUnder: 0.3, // a release this early counts as a tap
  tapShare: 0.18, // a tap is worth this share of a full, untimed go round
  linger: 0.55, // stay on the rock this long between presses
};

/** What each kind takes and pays. clean = let-gos on gold needed; slip = share from one untimed go round. */
export const LOOT: Record<ReefKind, { name: string; clean: number; slip: number; cash: [number, number]; note: string }> = {
  uni: { name: 'Sea urchin (uni)', clean: 1, slip: 0.5, cash: [8, 8], note: '' },
  abalone: { name: 'Abalone', clean: 2, slip: 0.3, cash: [14, 14], note: '' },
  pearl: { name: 'Oyster pearl', clean: 3, slip: 0.2, cash: [55, 130], note: 'Sold to the harbor jeweler' },
};
/** One dive in three hides an oyster, always down in the gully. Above 1 leans pearls to the cheap end. */
export const PEARL_CHANCE = 0.34;
export const PEARL_LEAN = 1.6;

/** How many of each grow in each band (by rock height), and the least distance between two. */
export const BANDS: { from: number; to: number; uni: number; abalone: number }[] = [
  { from: 170, to: 270, uni: 4, abalone: 1 },
  { from: 270, to: 400, uni: 2, abalone: 3 },
  { from: 400, to: 530, uni: 1, abalone: 3 },
];
export const SPACING = 42;

export const JELLY = {
  cost: 4, // seconds of breath
  radius: 10,
  knock: 165, // px/s
  daze: 0.35, // no steering for this long
  immune: 1.8,
  /** Patrols: centre, half-width, half-height, seconds for a there and back. */
  paths: [
    [160, 168, 74, 5, 15], [352, 262, 66, 6, 13], [482, 176, 5, 34, 12],
    [650, 300, 92, 8, 16], [610, 408, 6, 46, 13], [712, 420, 7, 44, 15],
  ] as [number, number, number, number, number][],
};
/** For the copy on the sorting card; the bonus itself lives in cookingData.ts. */
export const GARNISH_PERCENT = Math.round(REEF_GARNISH_TIP * 100);
