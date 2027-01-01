// Where things sit at the Pier Sunset Restaurant, in world px (480x270), and what the scene tells its 3D set. The 2D
// Lite art (ui/sushi/), the scene's gameplay sprites and the 3D set (render3d/SushiBackdrop3D.ts) all place themselves
// from these, so the three line up in both graphics modes.
//
// The view is the chef's: guests sit across the counter with the sunset sea behind them, their plates stand on the
// raised shelf in front of them, and the cutting board, the trays and the bar are on the near side.
import type { CatStage } from '../cat/nightCat';
import type { WallItem } from '../../config/regularsData';
import type { LegendMount } from '../../systems/LegendWall';
import type { TruckLook } from '../../systems/TruckLook';
import type { FestivalDress } from '../festival/state';

/** The open front of the restaurant. The sea, the sun and the guests show through it. */
export const OPENING = { x: 0, y: 14, w: 480, h: 98 };
/** The sun's middle and the waterline under it. */
export const SUN = { x: 312, y: 56, r: 15 };
export const HORIZON_Y = 66;
/** Guest centres (same spacing as the Beach Grill and the truck, so tickets sit in the same places). */
export const SEAT_X = [84, 240, 396] as const;
/** Guests are drawn down to this line, behind the shelf. */
export const GUEST_FEET_Y = 116;
/** The raised cypress shelf the plates are handed over on. The last `edge` px of its height are its front edge. */
export const SHELF = { y: 112, h: 32, edge: 6 };
/** Middle of each guest's plate, under their stool. */
export const PLATE = { y: 127, w: 68, h: 24 };
/** The cutting board. config/sushiData.ts FILLET lies in the middle of it. */
export const BOARD = { x: 122, y: 156, w: 236, h: 66 };
/** Rice tub, nori and wasabi, left of the board. */
export const TRAYS = { x: 10, y: 156, w: 104, h: 66 };
/** The Full Bar's shelf of bottles right of the board, when it's owned. Without it, spare plates stand here. */
export const BAR_AT = { x: 366, y: 152, w: 104, h: 72 };
/** The side window's frame between the first two guests, in world px. The glass starts `frame` px in. */
export const SIDE_WINDOW = { x: 118, y: 62, w: 88, h: 50, frame: 3 };
/**
 * The low cypress wall left of the first guest, where the Legendaries hang. It starts below the lowest an order tag
 * reaches at the largest UI Scale, and ends at the shelf.
 */
export const TROPHY_WALL = { x: 8, y: 75, w: 62, h: 37 };
/** One mount's board. */
export const MOUNT = { w: 28.5, h: 16.5 };
/** Top left of mount `i`: two by two, left to right. */
export const mountAt = (i: number): { x: number; y: number; w: number; h: number } =>
  ({ x: TROPHY_WALL.x + 2 + (i % 2) * (MOUNT.w + 1), y: TROPHY_WALL.y + 2 + Math.floor(i / 2) * (MOUNT.h + 1), ...MOUNT });
/** From here down the HUD's tray covers the counter. */
export const HUD_Y = 226;

/** What the scene hands the 3D set every frame. */
export interface SushiLive { /** Tonight's service so far, 0-1: the sun sinks with it. */ dusk: number; }

/** What the 3D set builds from. Changes come through the backdrop handle's sync(). */
export interface SushiSetState { live: SushiLive; cat: CatStage; fullBar: boolean; /** The paint on the truck parked outside the side window. */ truck: TruckLook | null; /** Tonight's festival out on the pier, or null on an ordinary night. */ festival: FestivalDress | null; /** What the regulars gave you, in the order it stands. */ wall: WallItem[]; /** The trophy wall's mounts, null for a bare board. */ trophies: (LegendMount | null)[]; }
