// Photo Mode: sizes, limits, the four looks and what a photo of each place is called.
import { COPY } from './copy';

/** The picture itself, and the PNG with its white border round it. */
export const PICTURE = { w: 960, h: 540 };
export const PRINT = { w: 1040, h: 700, edge: 40 };
export const ZOOMS = [1, 2, 3] as const;
/** Degrees the 3D camera swings to either side of where the game had it. */
export const SWING_MAX = 12;
export const SWING_STEP = 2;
/** Picture pixels one press of an arrow key moves the frame at 1x. */
export const NUDGE = 48;
/** Full stick on a gamepad: picture pixels per second the frame moves at 1x, and degrees per second the camera swings. */
export const STICK_PAN = 560;
export const STICK_SWING = 14;
/** A press that moves less than this many CSS pixels is a click, which takes the photo. */
export const CLICK_SLOP = 5;

export const CAPTION_MAX = 40;
export const ALBUM = { max: 60, perPage: 6 };
export const DEVELOP_SEC = 2.6;

/** Scenes without Photo Mode. Everything else in main.ts has it. */
export const NO_PHOTOS: readonly string[] = ['Boot'];

/** What the caption calls each scene. One that isn't listed reads as ELSEWHERE. */
export const PLACE_NAMES: Readonly<Record<string, string>> = {
  Title: 'Lake at dusk',
  Fishing: 'Out at sea',
  CoolerSelect: 'Packing the cooler',
  Cooking: 'Beach Grill',
  FoodTruck: 'Food Truck',
  Sushi: 'Pier Sunset Restaurant',
  NightSummary: 'After closing',
  UpgradeShop: 'Harbor',
  AvatarCustomize: 'New look',
  BoatCustomize: 'Boat Look',
  Transition: 'On the way',
  FishJournal: COPY.journal,
  CatCustomize: 'Cat on the dock',
  SpecialOrders: 'Order board',
  TrapHaul: 'Crab pots',
  MetalDetector: 'Beach walk',
  SurfboardShop: 'Surf shack',
  ReefDive: 'Haenyeo reef',
  CastingDerby: 'Casting Derby',
  Volleyball: 'Beach volleyball',
  TruckStudio: 'Paint studio',
  Cutscene: 'Story time',
};
export const ELSEWHERE = 'At sea';

export type LookId = 'plain' | 'warm' | 'faded' | 'moonlight';
export interface Look {
  id: LookId;
  name: string;
  /** 0 is gray, 1 leaves the color alone. */
  sat: number;
  /** Spread round mid gray. */
  contrast: number;
  /** Per channel: multiplied, then added (0-255). */
  gain: readonly [number, number, number];
  lift: readonly [number, number, number];
  /** How dark the corners get, 0-1. */
  corners: number;
}
export const LOOKS: readonly Look[] = [
  { id: 'plain', name: 'Plain', sat: 1, contrast: 1, gain: [1, 1, 1], lift: [0, 0, 0], corners: 0 },
  { id: 'warm', name: 'Warm', sat: 1.08, contrast: 1.02, gain: [1.1, 1, 0.8], lift: [10, 4, -2], corners: 0.16 },
  { id: 'faded', name: 'Faded', sat: 0.62, contrast: 0.7, gain: [1.02, 0.99, 0.94], lift: [26, 22, 26], corners: 0.08 },
  { id: 'moonlight', name: 'Moonlight', sat: 0.3, contrast: 1.12, gain: [0.6, 0.76, 1.1], lift: [0, 6, 22], corners: 0.34 },
];
