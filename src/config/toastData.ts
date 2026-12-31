// Where toasts may stand, scene by scene, and how long they stay. The lane itself is src/ui/dom/toastLane.ts.

/** A stretch of the 480x270 screen a toast may use, by its middle and its size. */
export interface Band { x: number; y: number; w: number; h: number }
export type ToastTheme = 'nautical' | 'boathouse' | 'ember';
export interface LanePlan { theme: ToastTheme; /** In the order they're tried. */ bands: readonly Band[] }

const band = (x: number, y: number, w: number, h: number): Band => ({ x, y, w, h });

/** Between two of the three guests, who stand at x 84, 240 and 396: under their tickets, over the counter. */
const LEFT_GAP = band(162, 92, 118, 27), RIGHT_GAP = band(318, 92, 118, 27);

export const LANES: Readonly<Record<string, LanePlan>> = {
  // Its bottom bar keeps a gap open for toasts (.toast-slot), which the lane tries first in every scene. When that's too small there is
  // the header, between the name and the money, which is lower at Mini. The picture won't do: the cat walks about in it, and he can be clicked.
  UpgradeShop: { theme: 'boathouse', bands: [band(222, 15, 196, 20), band(222, 11.5, 196, 17)] },
  // The sky between the two boats, then beside the callout for a catch. Both are above the hook, which the camera holds mid-screen.
  Fishing: { theme: 'nautical', bands: [band(332, 45, 94, 38), band(88, 90, 126, 34)] },
  // The front of the grill, clear of the cooking gauges.
  Cooking: { theme: 'ember', bands: [RIGHT_GAP, LEFT_GAP, band(245, 188, 200, 20)] },
  // The painted truck behind the right gap is a button, so the oven door is next.
  FoodTruck: { theme: 'nautical', bands: [LEFT_GAP, band(108, 238, 184, 30), RIGHT_GAP] },
  Sushi: { theme: 'nautical', bands: [RIGHT_GAP, LEFT_GAP] },
  // The clear strip between the receipt and the stars. night.css keeps its two columns out of it.
  NightSummary: { theme: 'ember', bands: [band(240, 64, 111, 112)] },
  AvatarCustomize: { theme: 'boathouse', bands: [band(222, 15, 190, 20)] },
};
/** Every other scene: over the picture of a studio, then down the middle. */
export const ANY_SCENE: LanePlan = { theme: 'boathouse', bands: [band(140, 62, 220, 28), band(140, 76, 220, 28), band(240, 40, 220, 28), band(240, 92, 200, 28), band(240, 200, 200, 28), band(240, 246, 200, 28)] };

/** What a toast may never cover, whatever else is on the screen. */
export const NEVER_COVER = [
  'button', '[role="button"]', '[role="tab"]', '[role="switch"]', 'a[href]', 'input', 'select', 'h1', 'h2', 'h3', '.card__title', '.cat-card',
  '.cook-ticket', '.truck-ticket', '.sushi-tag', '.cook-tray', '.truck-tray', '.sushi-tray', '.regular-bubble .rb-card', '.nt-card', '.fh-toast',
].join();
/** What it keeps off while another band is free. */
export const RATHER_NOT = '.glass, [role="status"]';

export const TOAST = {
  awardMs: 1900,
  unlockMs: 4200,
  noteMs: 2000,
  /** The slide out, as long as award-out in awards.css. */
  leaveMs: 240,
  /** How often the lane looks for room while something waits. */
  lookMs: 100,
  /** A plain note says what just happened, so one with no room for this long is dropped. Everything else waits. */
  noteStaleMs: 4000,
  /** Tried in turn until a toast fits its band: a share of its usual type size, and whether it keeps the small line over its title. */
  fits: [[1, true], [0.86, true], [1, false], [0.86, false], [0.74, false], [0.64, false], [0.54, false]],
  /** How far a toast may stand out over the top of the Harbor's slot, in world px, where nothing is above it. */
  slotRise: 8,
} as const;
