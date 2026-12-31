// The words of the Jeju Harbor Gazette: headlines, forecast, rumors and Trending Fish. Its shape is in gazetteData.ts.
import type { Headline, NewsKind } from './gazetteData';
import type { RegularId } from './regularsData';

const lines = (when: NewsKind, pairs: [string, string][]): Headline[] =>
  pairs.map(([text, buzz], i) => ({ id: `${when}-${i + 1}`, when, text, buzz }));

export const HEADLINES: Headline[] = [
  ...lines('any', [
    ['Seagull elected to nothing, takes office anyway', 'Its first act was a long stare at your kitchen. {rival} got the second one.'],
    ['Tangerine seller insists these are the sweet ones', 'Our newest cook is advised to nod politely. So is {rival}.'],
    ['Harbor cats call meeting about fish supply', 'Minutes show one item, one nap, and close interest in your kitchen.'],
    ['Wind takes three hats, returns one', 'Owners may claim it at the pier. Cooks, hold on to your aprons.'],
    ['{rival} polishes sign again', 'Very shiny. Over in your kitchen, the pans are getting the same treatment.'],
    ['Old stone statue declines interview', 'He has seen many new cooks and {rival} too, and is saying nothing about either.'],
    ['Pier bench declared best seat on Jeju', 'The judges sat on it all afternoon. Takeout from anywhere was welcome.'],
    ['Secret sauce remains secret', 'Ours is better, says {rival}. Ours is secreter, says nobody in particular.'],
    ['Local crab walks sideways into history', 'Witnesses could not say where it was headed. Possibly toward your kitchen.'],
    ['Haenyeo divers report water still wet', 'They also report that cooks should eat breakfast. All cooks. You too.'],
    ['Newest cook spotted owning an apron', 'Sources call it a serious sign. {rival} has been seen with two.'],
    ['Weather man consults knee, predicts weather', 'The knee has been right before. The man, less often.'],
    ['Neighbors agree something smells good', 'They cannot agree where from. {rival} has a theory. So does your kitchen.'],
    ['Lost sandal found, still waiting on partner', 'It is resting by the pier. Kindly do not serve it.'],
    ['Lemon or tangerine? Harbor debate rages on', '{rival} has taken a side. Wise cooks are staying out of it.'],
    ['Wobbly stool survives another day', 'Engineers are baffled. Diners are careful.'],
    ['Lighthouse keeps quiet about everything', 'It has seen {rival} practicing a chef pose. It has seen yours as well.'],
    ['Grandmother declares all cooks too thin', 'The ruling covers our newest cook and the whole staff of {rival}.'],
    ['Fish seen laughing near breakwater', 'Experts say it was bubbles. The fish declined to comment.'],
    ['Harbor nap hour observed with great success', 'Every business took part, though {rival} claims to have napped hardest.'],
    ['Chalkboard spelling war enters new week', 'At stake: how many r\'s are in "scrumptious". Your kitchen is neutral.'],
    ['Visitor asks for directions, stays for years', 'It happens. Ask around. Ask at {rival}. Ask in your own kitchen.'],
    ['Cloud shaped like a mackerel draws crowd', 'By the time {rival} brought chairs, it was shaped like a sock.'],
    ['Ferry horn honks on the dot, mostly', 'Set your clock by it, then add a little for island time.'],
    ['Umbrella sales brisk, umbrellas brief', 'The wind sends its thanks. Indoor cooks remain cheerful.'],
    ['Pebble tower by the pier grows one stone', 'Nobody knows who builds it. {rival} denies it. So, we assume, do you.'],
  ]),
  ...lines('great', [
    ['{stars} stars! Pier smells smug', 'Last night was a treat. {rival} was seen sniffing the air and taking notes.'],
    ['Plates licked clean across the harbor', 'A {stars}-star night. The seagulls filed a complaint about leftovers.'],
    ['Newest cook has a very good night', '{stars} stars. {rival} says it was not peeking, only stretching its neck.'],
    ['Diners waddle home happy', 'They left {stars} stars and very little else. Waistbands were loosened.'],
    ['Standing ovation from one seated man', '{stars} stars last night. He could not get up. He was too full.'],
  ]),
  ...lines('good', [
    ['A tidy night at the newest kitchen', '{stars} stars. Solid as a harbor wall, and tastier.'],
    ['Happy customers, only mild bragging', 'Last night earned {stars} stars. {rival} raised one polite eyebrow.'],
    ['Supper was good, says practically everyone', '{stars} stars. The one holdout was a cat who wanted it raw.'],
    ['Smoke signals: things are going well', '{stars} stars last night. Keep that pan warm.'],
    ['Seconds requested, thirds considered', 'A {stars}-star evening. Nobody went home hungry or quiet.'],
  ]),
  ...lines('rough', [
    ['Every cook has a smoky night', '{stars} stars, and a whole new day. Even {rival} once burnt the rice.'],
    ['Harbor still rooting for the newest cook', '{stars} stars last night. Neighbors say the next plate looks promising.'],
    ['Practice makes supper', 'A {stars}-star night is a lesson with sauce. The pier will be back.'],
    ['Chin up, pan down', '{stars} stars. Grandma Kim says her first week was mostly smoke.'],
  ]),
  ...lines('quiet', [
    ['A very peaceful evening by the pier', 'No plates went out. The pans are rested and ready. So is the harbor.'],
    ['Crickets book entire sitting', 'Nobody was served last night. Tonight is wide open, and people get hungry.'],
    ['Cook enjoys rare night of calm', 'No plates last night. {rival} calls it unusual. We call it a fresh start.'],
  ]),
  ...lines('passed', [
    ['Newest cook slips past {name}', 'The leaderboard has shuffled. {name} is said to be sharpening knives, nicely.'],
    ['Move over, {name}!', 'A new rating sits higher. Both kitchens are pretending not to check.'],
    ['{name} looks twice', 'Yes, it moved. Congratulations upstairs, and warm broth for downstairs.'],
    ['{name} takes it well', 'Only a little pouting. The newest cook is only a little smug.'],
  ]),
  ...lines('legendary', [
    ['{name} landed! Pier gasps', 'Witnesses say it was huge. By lunch it will be twice as huge.'],
    ['Legend no more a rumor: {name}', 'The old-timers who doubted it now say they never did.'],
    ['{name} comes ashore', '{rival} claims to have nearly caught one once. Nearly is doing a lot of work.'],
    ['Harbor agog over {name}', 'Children are drawing it. The drawings have teeth. So many teeth.'],
  ]),
  ...lines('truck', [
    ['Wheels! Supper is now on the move', 'A food truck has opened. {rival} is checking whether buildings can roll.'],
    ['New food truck honks hello', 'It has a window, a grill and big plans. The seagulls have bigger ones.'],
    ['Kitchen grows four tires', 'The new truck is open. Parking advice is pouring in from all sides.'],
  ]),
  ...lines('restaurant', [
    ['Doors open on a brand new restaurant', 'Real walls, real chairs. {rival} sent a plant and a long, thoughtful look.'],
    ['Newest cook now has a roof', 'The restaurant has opened. The harbor has already picked favorite seats.'],
    ['Ribbon cut, rice on', 'A new restaurant joins the row. Neighbors on both sides are fluffing napkins.'],
  ]),
  ...lines('repainted', [
    ['Food truck debuts a new coat', 'Heads turned. One head belonged to {rival}, who is now eyeing paint.'],
    ['Fresh paint! Do not lean', 'The food truck has a new look. A cat has already tested it.'],
    ['Truck changes color, stays delicious', 'Reviews of the new paint are in. Everyone is suddenly an art critic.'],
    ['Is that a new truck? No, new paint', 'The old friend looks sharp. {rival} says it liked it before it was cool.'],
  ]),
  ...lines('family', [
    ['{name} is practically family now', 'A spare stool has been claimed for good. Nobody is arguing.'],
    ['Harbor gains one new relative: {name}', 'No paperwork needed. Supper settled it.'],
    ['{name} calls your kitchen home', '{rival} asks how it is done. Feeding people and remembering them, we hear.'],
  ]),
];

export const FORECAST: { sea: Record<string, string>; weather: Record<string, string>; clear: string } = {
  sea: {
    calm: 'Calm seas: glassy water, and fish will fight a little softer.',
    current: 'Strong current: fish dart faster and your hook will drift.',
    tuna: 'Tuna run: extra bluefin are schooling down in the abyss.',
    clear: 'Clear waters: deep shadows show from afar, and aiming is easier.',
  },
  weather: {
    squall: 'A rain squall is due today: faster fish, and more rising to feed.',
    fog: 'Sea fog is due today: far fish fade, but fog catches sell for more.',
    swell: 'A whale swell is due today: your hook drifts and deep fish rise.',
    sunbreak: 'A sunbreak is due today: easy spotting and calmer fights.',
  },
  clear: 'No weather surprises today. The sky means to behave.',
};

export const RUMORS: Record<RegularId, string[]> = {
  moon: [
    'Someone who still walks like the deck is rolling may want supper tonight.',
    'A certain old hand of the ferries was seen checking the tide, then the menu.',
  ],
  bora: [
    'Sandy footprints are heading your way. Somebody has been in the water all day.',
    'A certain wave chaser was overheard saying "starving" at least four times.',
  ],
  baek: [
    'A sharp pencil of a diner was seen practicing a frown near the pier.',
    'Someone who "never goes back twice" has been asking when you light the fire.',
  ],
  haneul: [
    'A guitar case was spotted strolling toward the harbor. Expect a late guest.',
    'Someone has been humming about supper. It may not happen until late.',
  ],
  sora: [
    'Somebody with paint on both sleeves keeps looking at the evening sky, and at you.',
    'A sketchbook was left on the bench, open to a drawing of a very tasty fish.',
  ],
  elder: [
    'The one who remembers when the pier was new says tonight feels like a fish night.',
    'A very slow walker set off this morning. Should arrive by suppertime.',
  ],
};

export const TRENDING_LINES: string[] = [
  'A poem about {fish} went round the pier. Now all want one.',
  'Grandma Kim says {fish} is good for knees. Knees are lining up.',
  'The ferry crowd woke up craving {fish}. Nobody can say why.',
  'A visitor raved about {fish} all morning, and it caught on.',
  '{fish} is on every chalkboard. The harbor has decided.',
];
