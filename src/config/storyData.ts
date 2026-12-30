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
/** When things happen inside a beat, in seconds from its start. */
export const CUES = {
  /** The thumb pushing the feed up, from and to: once past each joke post. */
  flicks: [[1.15, 1.5], [2.5, 2.95]],
  /** In the let-go beat: the letter leaves the hand, and how long before the cut it reaches the sea. */
  release: 0.35, splash: 0.1,
  /** In the set-down beat: the case touches the sand, and the walk away starts. */
  caseDown: 0.3, walkOff: 0.55,
  /** In the water beat: the stick is in hand, and the walk to the sea starts. */
  pickUp: 0.4, toWater: 0.75,
  /** In the buy beat: the press, and the Sold stamp. */
  tap: 0.5, sold: 1,
  /** In the delivery beat: the truck has rolled to a stop, and the hatch drops. */
  parked: 2.6, hatch: 2.95,
  /** In the snip beat: the ribbon parts. */
  part: 0.35,
  /** In the lamps beat: seconds from one lantern to the next. */
  lampEvery: 0.4,
  /** In the parked beat: the chefs stop clapping. */
  hush: 0.6,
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
