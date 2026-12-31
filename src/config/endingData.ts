// What is inside the old box, and everything after it. Only src/ui/ending/, the two scenes it adds and their 3D
// sets may import this at runtime, so it stays in chunks that load once the box is opened.

/** Handwritten on the photo's back. Fixed by the owner: never reworded, translated or retyped with plain quotes. */
export const INSCRIPTION = 'Let’s Retire here together… 20 Feb 2020';
/** The same words as they sit on the back: the line, then the date under it. */
export const INSCRIPTION_LINES: [string, string] = ['Let’s Retire here together…', '20 Feb 2020'];

export const SAIL_LABEL = 'Set sail';
/** Seconds the box takes to fade once its lid shuts. Longer than the gap in a double click, which must not land on the Harbor. */
export const LID_SEC = 0.45;
export const TURN_LABEL = 'Turn it over';
export const STAY_LABEL = 'Not yet';

// ---------- the crossing ----------
export type VoyageShot = 'leaving' | 'window' | 'night' | 'dawn';
/** The crossing, shot by shot, in seconds. */
export const VOYAGE_SHOTS: { id: VoyageShot; sec: number }[] = [
  { id: 'leaving', sec: 13 },
  { id: 'window', sec: 11 },
  { id: 'night', sec: 13 },
  { id: 'dawn', sec: 14 },
];
/** Seconds of dark on each side of a cut, and at the start and the end. */
export const VOYAGE_FADE = { cut: 0.9, ends: 1.8 };
/** An unbroken hold skips the crossing or the credits. */
export const SKIP_HOLD_SEC = 2;
/** Seconds the skip hint stays up after a key or a press. */
export const SKIP_HINT_SEC = 3;

// ---------- the cove, in world units (480x270) ----------
export type CoveSpot = 'boat' | 'fish' | 'cat' | 'hammock' | 'photo';
export const COVE = {
  horizon: 146,
  walk: { from: 24, to: 442, speed: 52, start: 104 },
  /** Ground height along the path: [x, y] corners, straight lines between. Jetty, sand, steps, porch. */
  path: [[0, 222], [154, 222], [164, 227], [342, 227], [356, 215], [480, 215]] as [number, number][],
  /** Where you stand to do each thing, and how close counts as being there. */
  spots: { fish: 30, boat: 84, cat: 178, hammock: 245, photo: 428 } as Record<CoveSpot, number>,
  reach: 15,
  jetty: { x0: 14, x1: 158, deck: 222 },
  boat: { x: 84, y: 213 },
  bobber: { x: 9, y: 238 },
  /** Two palms, the line their hammock hangs on, and how far it sags. */
  palms: [212, 279],
  /** Where the cat's paws are, and how tall it is asleep. */
  cat: { foot: 228, nap: 14 },
  hammock: { x0: 215, x1: 276, y: 199, sag: 12 },
  house: { x: 352, floor: 215, w: 106, door: 392, frame: { x: 409, y: 188 } },
};
/** The piece of the cove that the photo shows: the low sun between the palms, over the hammock. Nobody is in it. */
export const PHOTO = { x: 170, y: 60, w: 152, h: 152 };
/** What you see from the door with the photo held up. It stops short of the door, so you aren't in your own view. */
export const PHOTO_VIEW = { x: 60, y: 45, w: 360, h: 202.5 };

/** Looking at the photo by the door, in seconds: the camera leans in, the photo fades into the real view, a pause, back. */
export const LOOK = { lean: 2.4, hold: 1.8, melt: 2.6, rest: 2.2, back: 2.2 };

/** Fishing off the jetty: seconds before something nibbles. It waits as long as you like, and goes back in. */
export const LAZY_FISHING = { nibble: [3, 8] as [number, number], show: 2.6 };

export const COVE_ACTIONS: Record<CoveSpot, string> = {
  boat: 'Sail home', fish: 'Fish', cat: 'Pet the cat', hammock: 'Lie in the hammock', photo: 'Look at the photo',
};
/** How to walk, shown until you have. */
export const COVE_HELP = { keys: 'Arrow keys or a click to walk', pad: 'Left stick to walk' };
export const COVE_LEAVE = { sit: 'Get up', fishWait: 'Reel in', fishOn: 'Lift the rod' };

// ---------- the credits ----------
export interface CreditBlock { title?: string; lines: string[] }
export const CREDITS: CreditBlock[] = [
  { title: 'Jeju Fishing', lines: ['Fish by day, cook the catch by night'] },
  { title: 'Made by', lines: ['Jay Jay'] },
  { title: 'Built with', lines: ['Claude', 'Phaser and Three.js', 'TypeScript and Vite'] },
  { title: 'Lettering', lines: ['Plus Jakarta Sans', 'Nothing You Could Do'] },
  { title: 'With respect to', lines: ['the haenyeo of Jeju,', 'who dive the sea that started all this'] },
  { title: 'And the cat', lines: ['who was here first'] },
  { lines: ['Thank you for playing.'] },
];
/** Seconds the whole roll takes. */
export const CREDITS_SEC = 34;
export const AFTER_CREDITS = { stay: 'Stay a while', home: 'Sail home' };
