// Where things sit in the Food Truck, in world px (480x270), and what the scene tells its 3D set. The 2D Lite art
// (ui/truck/), the scene's gameplay sprites and the 3D set (render3d/TruckBackdrop3D.ts) all place themselves
// from these, so the three line up in both graphics modes.
//
// The view is from inside the truck's kitchen, looking out through the serving window: guests stand outside at
// the top, the window ledge runs under them, and the oven, prep boards, workbench and smoothie station are inside below it.
import type { CatCosmetics } from '../../config/catCosmeticsData';
import type { FruitId } from '../../config/fruitStandData';
import type { WallItem } from '../../config/regularsData';
import type { TruckLook } from '../../systems/TruckLook';
import type { FestivalDress } from '../festival/state';

/** The serving window's opening. Guests and the night outside show through it. */
export const WINDOW = { x: 12, y: 16, w: 456, h: 92 };
/** Guest centres (same spacing as the Beach Grill, so tickets sit in the same places). */
export const SEAT_X = [84, 240, 396] as const;
/** Guests stand with their feet on this line, behind the ledge. */
export const GUEST_FEET_Y = 112;
/** The window ledge where finished Po'Boys are handed out. */
export const LEDGE = { y: 108, h: 12 };
/** One prep board per seat, under its guest, on the steel counter. */
export const BOARD = { y: 150, w: 70, h: 26 };
/** The deck oven, bottom left. */
export const OVEN = { x: 14, y: 176, w: 190, h: 74 };
/** Its open mouth. The loaves bake here and the rest of the batch keeps warm here all night. */
export const OVEN_MOUTH = { x: OVEN.x + 10, y: OVEN.y + 11, w: OVEN.w - 20, h: 38 };
/** The handle under the mouth. The crust bar covers it while the loaves bake. */
export const OVEN_BAR = { x: OVEN.x + 20, y: OVEN.y + 57, w: OVEN.w - 40, h: 5 };
/** Tonight's rolls on their cooling rack, at the counter's left end. */
export const BREAD_RACK = { x: 3, y: 142, w: 42, h: 34 };
/**
 * The wooden workbench rolled up to the counter for the Batch Bake, and away before service: its top from the back edge
 * to the front, then the front board. It runs off the right of the screen and hides the Smoothie Station.
 */
export const BENCH = { x: 212, y: 164, w: 268, h: 70, edge: 8 };
/** The dough and the loaves lie centred here, and the markers glide this far across them. */
export const DOUGH = { x: 343, y: 200, span: 180 };
/** Middle of each loaf's row on the bench, back to front. */
export const LOAF_Y = [181, 200, 219] as const;
/** The Smoothie Station, bottom right, when owned. */
export const SMOOTHIE_AT = { x: 392, y: 172, w: 74, h: 76 };

/** What the 3D set builds from. Changes come through the backdrop handle's sync(). */
export interface TruckSetState {
  /** The oven and bench as the set appears, so a graphics switch shows no jump. */
  live: TruckLive;
  cat: CatCosmetics;
  /** The paint that shows in the road mirror across the promenade. */
  truck: TruckLook | null;
  /** The Smoothie Station's jug, or null without the station. `level` is 0-1. */
  smoothie: { fruit: FruitId; mix: FruitId | null; level: number } | null;
  /** Tonight's festival out on the promenade, or null on an ordinary night. */
  festival: FestivalDress | null;
  /** What the regulars gave you, in the order it hangs. */
  wall: WallItem[];
}

/** What the scene hands the 3D set every frame, through TruckBackdrop3D.setLive(). */
export interface TruckLive {
  /** Oven heat, 0 (cold, on an empty night) to 1. */
  glow: number;
  /** The workbench: 1 rolled up to the counter, 0 put away. */
  bench: number;
}
