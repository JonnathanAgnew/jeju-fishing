// Where things sit in the Food Truck, in world px (480x270), and what the scene tells its 3D set. The 2D Lite art
// (ui/truck/), the scene's gameplay sprites and the 3D set (render3d/TruckBackdrop3D.ts) all place themselves
// from these, so the three line up in both graphics modes.
//
// The view is from inside the truck's kitchen, looking out through the serving window: guests stand outside at
// the top, the window ledge runs under them, and the oven, prep boards and smoothie station are inside below it.
import type { CatCosmetics } from '../../config/catCosmeticsData';
import type { FruitId } from '../../config/fruitStandData';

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
/** The oven, bottom left: two racks behind one glass door. */
export const OVEN = { x: 14, y: 176, w: 118, h: 72, rackY: [196, 224] as const };
/** The glass in the oven door, over the cavity: rolls and crust bars show through it. */
export const OVEN_GLASS = { x: OVEN.x + 10, y: OVEN.y + 14, w: OVEN.w - 20, h: 48 };
/** The Smoothie Station, bottom right, when owned. */
export const SMOOTHIE_AT = { x: 392, y: 172, w: 74, h: 76 };

/** What the 3D set builds from. Changes come through the backdrop handle's sync(). */
export interface TruckSetState {
  /** False on an empty night: the oven stays cold. */
  lit: boolean;
  /** The oven door when the set appears (it must not swing on a graphics switch). */
  doorOpen: boolean;
  cat: CatCosmetics;
  /** The Smoothie Station's jug, or null without the station. `level` is 0-1. */
  smoothie: { fruit: FruitId; mix: FruitId | null; level: number } | null;
}

/** What the scene hands the 3D set every frame, through TruckBackdrop3D.setLive(). */
export interface TruckLive {
  doorOpen: boolean;
  /** Oven glow 0-1: how hot the window looks. Never the exact crust. */
  glow: number;
  /** How visible the guest at each seat is, 0..1. */
  guests: number[];
}
