// The three story scenes: how long each beat runs and every word written on a prop. What stands where in each beat is
// systems/Cutscene.ts. GameState imports this file, so it must stay free of game imports.

export type CutsceneId = 'intro' | 'truck' | 'ribbon';
export type StoryShot = 'beach' | 'letter' | 'wind' | 'sand' | 'tide' | 'room' | 'pier' | 'house';
export interface BeatDef { id: string; sec: number; shot: StoryShot }
export interface CutsceneDef { id: CutsceneId; /** Its name in the replay list. */ title: string; beats: BeatDef[] }

export const CUTSCENES: Record<CutsceneId, CutsceneDef> = {
  intro: {
    id: 'intro', title: 'The last day of work',
    beats: [
      { id: 'arrive', sec: 3, shot: 'beach' },
      { id: 'letter', sec: 2.5, shot: 'letter' },
      { id: 'let-go', sec: 2.5, shot: 'wind' },
      { id: 'set-down', sec: 1.5, shot: 'beach' },
      { id: 'stick', sec: 2, shot: 'sand' },
      { id: 'water', sec: 2.5, shot: 'tide' },
    ],
  },
  truck: {
    id: 'truck', title: 'Needs love',
    beats: [
      { id: 'scroll', sec: 3, shot: 'room' },
      { id: 'listing', sec: 4, shot: 'room' },
      { id: 'buy', sec: 2, shot: 'room' },
      { id: 'delivery', sec: 4, shot: 'pier' },
    ],
  },
  ribbon: {
    id: 'ribbon', title: 'Opening day',
    beats: [
      { id: 'walk-up', sec: 3, shot: 'house' },
      { id: 'chefs', sec: 2, shot: 'house' },
      { id: 'snip', sec: 2, shot: 'house' },
      { id: 'lamps', sec: 2, shot: 'house' },
      { id: 'parked', sec: 3, shot: 'house' },
    ],
  },
};
/** The order they happen in, and the order the replay list shows them. */
export const CUTSCENE_ORDER: readonly CutsceneId[] = ['intro', 'truck', 'ribbon'];

/** Keys and clicks this soon after a scene starts are ignored, so the press that started it can't also end it. */
export const SKIP_GRACE_SEC = 0.5;
/** Seconds the first frame takes to come up from black. */
export const FADE_IN_SEC = 0.35;

/** The resignation letter, line by line. */
export const LETTER_LINES = ['I resign,', 'effective', 'sunset.'];

/** The marketplace on the phone. It is made up, and so is everything for sale except the truck. */
export const MARKET = {
  name: 'Tidepool Marketplace',
  tagline: 'Washed up near you',
  buy: 'Buy',
  sold: 'Sold',
  /** Past these on the way down. */
  posts: [
    { title: 'Slightly haunted kayak', price: '$40', note: 'It only hums at night' },
    { title: 'Free seagull, must catch', price: 'Free', note: 'He knows you are coming' },
  ],
  /** Where the thumb stops. The price is the truck's own (listingPrice in systems/Cutscene.ts). */
  truck: { title: 'Used Coastal Food Truck — Needs Love', note: 'Runs. Coughs. Fries.' },
};
