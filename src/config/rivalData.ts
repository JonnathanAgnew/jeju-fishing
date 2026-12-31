// Rival Jeju restaurants for the leaderboard + review text + star rating tuning.
export interface RivalDef { name: string; rating: number; drift: number; }

export const RIVALS: RivalDef[] = [
  { name: 'Halla Hoe Hut', rating: 4.3, drift: 0.15 },
  { name: 'Seongsan Sunrise Grill', rating: 3.8, drift: 0.2 },
  { name: 'Grandma Kim Haenyeo Kitchen', rating: 4.6, drift: 0.1 },
  { name: 'Udo Peanut Fish Shack', rating: 3.2, drift: 0.25 },
];

/** How far a rival's rating may wander from its starting one, and the most it can reach: three perfect nights from 4.0 beat it. */
export const RIVAL_RANGE = { wander: 0.2, max: 4.7 };

export const RATING = {
  // Tonight's stars = 1 + 4 * avg satisfaction; blended into the running rating.
  blendNew: 0.4,
  emptyNightStars: 1.5, // stars for a night with nothing served
};

export const REVIEWER_NAMES = [
  'TangerineTom', 'HallasanHiker', 'DolHarubangFan', 'OlleTrailOlivia', 'SeogwipoSam',
  'BlackPorkBen', 'HaenyeoHyun', 'UdoUma', 'WindyWendy', 'MinjiEatsJeju',
];

export const REVIEWS = {
  great: [
    'Best fish on Jeju. I cried a little, and not from the wind.',
    'Cooked so perfectly the seagulls applauded.',
    'Ate here twice tonight. Ordered a third time in my dreams.',
    'My grandma said it was "fine." Highest praise she has ever given.',
  ],
  good: [
    'Solid grill. Would sit on a wobbly beach stool again.',
    'Tasty fish, great vibes, only a little sand in my ponzu.',
    'The chef nodded at me. The fish nodded back. Good night.',
  ],
  meh: [
    'Some plates slapped, some plates flopped. A real coin toss.',
    'It was fish. It was grilled. That is all I will say.',
    'Mixed feelings, like Jeju weather.',
  ],
  bad: [
    'My fish was either raw or a lump of charcoal. Possibly both.',
    'Ordered Medium. Got Jurassic. Two stars for the sunset.',
    'The tangerine juice was the best thing on my plate.',
  ],
  burnt: 'Asked for seared, got a hockey puck. Great for skipping stones though.',
  raw: 'My fish winked at me. It was still in the ocean, spiritually.',
  craving: 'They had exactly what I was craving tonight. Fate? Maybe.',
  /** After a Golden Batch at the Food Truck. */
  bread: [
    'Came for the fish, stayed for the bread. Still warm. Still thinking about it.',
    'That roll crackled like a campfire. I would marry the baker.',
  ],
  empty: 'Walked up to the grill. No fish. The chef just shrugged. Iconic.',
};
