// Beach metal detector: hunt tuning, loot table and copy. World units are 480x270 px, times seconds.

export type FindKind = 'coins' | 'watch' | 'ring' | 'cap' | 'relic';
export type RelicKind = 'hareubang' | 'celadon';

/** The beach seen from above at an angle: storefronts and boardwalk at the top, surf at the bottom. */
export const BEACH = {
  width: 1440, // 3 screens
  height: 640, // about 2.4 screens
  street: 146, // the storefronts stand on this line
  deckTo: 194, // front edge of the boardwalk
  shore: 508, // where the water rests
  minX: 18, maxX: 1422, minY: 154, maxY: 512, // how far the walker's feet can go
  start: { x: 474, y: 300 },
  sand: { x0: 44, x1: 1396, y0: 246, y1: 492 }, // things are buried inside this
};

export const HUNT = {
  targets: [6, 8] as [number, number],
  spacing: 150, // least distance between two targets
  battery: 48, // seconds of sweeping; it doesn't drain while you dig
  lowBattery: 10,
  emptyDigCost: 4, // battery seconds lost to a hole with nothing in it
  range: 78, // the detector hears a target this far off
  clean: 10, // dig this close and it comes straight up
  near: 24, // this close loosens it; a second scoop gets it
  signalCurve: 1.4,
  commitAfter: 2, // seconds of sweeping that use up today's go (the first dig does too)
  speed: 100,
  accel: 420,
  brake: 700,
  reach: 23, // coil distance from the walker
  tilt: 0.74, // up and down the reach is shorter, because the view is tilted
  backstep: 34, // walk straight backwards this far before turning round (less for smaller turns), so an overshoot is easy to correct
  swing: 9, // how fast the detector swings round, radians a second
  poolChance: 0.45, // one of the finds lies in a tide pool
};

export type PropKind = 'palm' | 'bush' | 'umbrella' | 'towel' | 'tower' | 'net' | 'castle' | 'rocks' | 'kayak' | 'cart' | 'boards' | 'lamp' | 'bench' | 'planter';
/** Ground each prop stands on (half sizes; the walker goes round it) and how much sand its art hides behind it. */
export const FOOT: Record<PropKind, { rx: number; ry: number; w: number; tall: number }> = {
  palm: { rx: 5, ry: 3, w: 10, tall: 40 },
  bush: { rx: 17, ry: 5, w: 20, tall: 18 },
  umbrella: { rx: 3, ry: 2, w: 25, tall: 44 },
  towel: { rx: 17, ry: 5, w: 20, tall: 10 },
  tower: { rx: 34, ry: 11, w: 42, tall: 92 },
  net: { rx: 58, ry: 2, w: 60, tall: 30 },
  castle: { rx: 12, ry: 5, w: 14, tall: 20 },
  rocks: { rx: 36, ry: 7, w: 40, tall: 24 },
  kayak: { rx: 28, ry: 5, w: 32, tall: 14 },
  cart: { rx: 23, ry: 6, w: 28, tall: 52 },
  boards: { rx: 17, ry: 4, w: 20, tall: 42 },
  lamp: { rx: 2, ry: 2, w: 5, tall: 46 },
  bench: { rx: 13, ry: 3, w: 15, tall: 14 },
  planter: { rx: 9, ry: 3, w: 11, tall: 22 },
};

export interface Prop { kind: PropKind; x: number; y: number; v: number; }
const put = (kind: PropKind, spots: [x: number, y: number, v?: number][]): Prop[] => spots.map(([x, y, v], i) => ({ kind, x, y, v: v ?? i }));
const UMBRELLAS: [number, number, number][] = [[128, 306, 0], [238, 382, 1], [352, 300, 2], [410, 414, 3], [700, 284, 1], [768, 396, 0], [852, 316, 4], [1140, 396, 2], [1196, 300, 3], [1372, 306, 0]];
export const PROPS: Prop[] = [
  ...put('palm', [[64, 212], [206, 206], [378, 214], [538, 204], [712, 212], [872, 205], [1040, 213], [1204, 206], [1362, 212]]),
  ...put('bush', [[122, 222], [300, 216], [452, 224], [628, 218], [792, 224], [956, 217], [1122, 224], [1284, 218]]),
  ...put('umbrella', UMBRELLAS),
  ...put('towel', UMBRELLAS.map(([x, y, v]) => [x + (v % 2 ? -27 : 27), y + 5, v] as [number, number, number])),
  ...put('tower', [[572, 360, 0], [1270, 404, 1]]),
  ...put('net', [[1004, 326]]),
  ...put('castle', [[306, 446], [912, 452]]),
  ...put('rocks', [[172, 462], [664, 464], [1092, 460]]),
  ...put('kayak', [[1366, 446]]),
  ...put('cart', [[250, 276]]),
  ...put('boards', [[80, 388]]),
  ...put('lamp', [[150, 189], [440, 189], [660, 189], [900, 189], [1150, 189], [1320, 189]]),
  ...put('bench', [[98, 189], [500, 189], [838, 189], [1240, 189]]),
  ...put('planter', [[262, 189], [604, 189], [980, 189], [1390, 189]]),
];

/** Shallow pools in the wet sand, in front of the rocks. You can wade in and sweep them. */
export const POOLS = [{ x: 176, y: 480, rx: 40, ry: 11 }, { x: 660, y: 482, rx: 46, ry: 12 }, { x: 1098, y: 478, rx: 38, ry: 11 }];
/** The volleyball court: raked and busy, so nothing is buried there. */
export const COURT = { x0: 936, x1: 1072, y0: 278, y1: 376 };

export interface FindDef { name: string; cash: [number, number]; weight: number; note: string; }

/** Weights are per target. A target averages about $12, and a good session is around $60. */
export const FINDS: Record<FindKind, FindDef> = {
  coins: { name: 'Lost coins', cash: [8, 20], weight: 56, note: 'Somebody\u2019s ferry fare.' },
  cap: { name: 'Bottle cap', cash: [1, 1], weight: 33, note: 'One less to step on.' },
  ring: { name: 'Brass ring', cash: [35, 35], weight: 7.6, note: 'Polishes up nicely.' },
  watch: { name: 'Vintage watch', cash: [45, 45], weight: 3.7, note: 'Still ticking, just about.' },
  relic: { name: 'Rare Jeju relic', cash: [85, 120], weight: 1.8, note: '' },
};
export const FIND_KINDS: FindKind[] = ['relic', 'watch', 'ring', 'coins', 'cap'];

/** At most this many of a kind in one session; extras turn into lost coins. */
export const MAX_PER_SESSION: Partial<Record<FindKind, number>> = { cap: 3, relic: 1 };

export const RELICS: Record<RelicKind, { name: string; note: string }> = {
  hareubang: { name: 'Dol hareubang charm', note: 'A pocket-sized stone grandfather.' },
  celadon: { name: 'Celadon shard', note: 'A crane, still flying after 800 years.' },
};

/** What people on the beach say now and then. */
export const CHATTER = {
  volley: ['Mine! No, yours!', 'That was in!', 'Best of 47?', 'Sand in my eye!', 'Nice dig! No, theirs.', 'Who has the score?'],
  stroll: ['Ice cream first.', 'My phone says rain.', 'Shoes off, always.', 'Are those my keys?', 'I parked far away.', 'Smell that cafecito.'],
  dog: ['Churro, heel!', 'He digs for free.', 'Churro found a crab.'],
  skate: ['On your left!', 'Coming through!', 'No brakes!'],
  sun: ['Five more minutes.', 'Did I burn?', 'Flip me at noon.', 'Zzz...', 'This is my office.', 'SPF one million.'],
  guard: ['No running!', 'Walk, please!', 'Hydrate, folks!', 'Water is lovely.'],
  vendor: ['Cold coconuts!', 'Coco frio!', 'One left! Again.'],
  float: ['I live here now.', 'Is that shore moving?'],
  cheer: ['Ooh, nice find!', 'Is that gold?', 'Finders keepers!', 'Lucky!'],
  dud: ['Nice hole!', 'Deeper!', 'My kid does that.'],
};
export type Voice = keyof typeof CHATTER;
