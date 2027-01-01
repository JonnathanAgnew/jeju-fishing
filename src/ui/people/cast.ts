// Everyone you meet: the six regulars, the night's guests, the derby rivals, the volleyball crews and the people in a crowd.
import type { RegularId } from '../../config/regularsData';
import type { SurferLook } from '../../config/surfboardData';
import type { TeamId } from '../../config/volleyballData';
import type { Held, HeldKind } from './extras';
import type { Person } from './person';

const WHITE = 0xf6f2e6, DENIM = 0x3f5a8a, INKY = 0x2c2a3a, GOLD = 0xffd04a;
const SKIN = { porcelain: 0xf6dcc8, fair: 0xf0c8a4, light: 0xe2b088, golden: 0xd29a6a, tan: 0xb97d52, bronze: 0x97623e, brown: 0x75472c, deep: 0x523222 };
const HAIR = { black: 0x26222e, espresso: 0x3c2620, brown: 0x5c3824, chestnut: 0x7e4828, auburn: 0xa0402a, copper: 0xc4602e, honey: 0xcc9450, blonde: 0xeccb7c, silver: 0xaeb2be, white: 0xf2f2ee, teal: 0x2aa6a0, pink: 0xe07aa4, plum: 0x6a3a6a };

export const REGULAR_PEOPLE: Record<RegularId, Person> = {
  moon: {
    body: 'male', build: 1.1, skin: SKIN.light, hair: { style: 'receding', color: HAIR.white }, eyes: 0x4a7a9a, brows: 0xf4f4f0, old: true, mood: 'happy',
    hat: { kind: 'captain', color: 0xf8f6ec, band: 0x24407c }, beard: { kind: 'full', color: 0xf6f6f2 }, top: { kind: 'coat', color: 0x2c4a86, trim: GOLD }, bottom: { kind: 'trousers', color: 0xe8e0cc }, shoes: { kind: 'leather', color: 0x2a2634 },
  },
  bora: {
    body: 'female', skin: SKIN.tan, hair: { style: 'wavy', color: 0xf2c56a }, eyes: 0x2f9a8a, brows: 0x8a5a30, mood: 'happy', freckles: true,
    top: { kind: 'wetsuit', color: 0x1f6a86, trim: 0x3fd8c8 }, bottom: { kind: 'legs', color: 0x1f6a86, trim: 0xff7a9a }, shoes: { kind: 'bare', color: 0 }, necklace: 0xfff4d8, hat: { kind: 'flower', color: 0xff7a9a, band: 0xffe070 },
    held: [{ kind: 'surfboard', color: 0xfff0c8, trim: 0xff7a5a }],
  },
  baek: {
    body: 'male', build: 0.94, skin: SKIN.fair, hair: { style: 'sidePart', color: HAIR.espresso }, eyes: 0x5a4030, mood: 'grumpy',
    hat: { kind: 'beret', color: 0xb03a5c, band: 0x7a2444 }, glasses: { kind: 'round', color: 0xe8c460 }, beard: { kind: 'moustache', color: HAIR.espresso }, scarf: 0xf0b83a, top: { kind: 'suit', color: 0x46445a, trim: 0xb03a5c }, bottom: { kind: 'trousers', color: 0x2e2c3c }, shoes: { kind: 'leather', color: 0x5a2e28 },
  },
  haneul: {
    body: 'female', skin: SKIN.fair, hair: { style: 'long', color: 0x4a2c3a }, eyes: 0x7a5ac0, mood: 'calm',
    hat: { kind: 'knit', color: 0x8a68d0, band: 0x6a4ab0 }, top: { kind: 'striped', color: 0x3f7a68, trim: 0x9accb4, sleeve: 'long' }, bottom: { kind: 'trousers', color: 0x3c4674 }, shoes: { kind: 'boot', color: 0x6a4434 }, held: [{ kind: 'guitar', color: 0xd88a42, trim: 0x8a5030 }],
  },
  sora: {
    body: 'female', skin: SKIN.porcelain, hair: { style: 'highBun', color: 0xb44e2c }, eyes: 0x3a8a6a, freckles: true, mood: 'cheer', earrings: 0x4ad0c8,
    hat: { kind: 'brushes', color: 0xf0d09a, band: 0x4ad0c8 }, top: { kind: 'apron', color: 0x5a6ea8, trim: 0xf8f0dc, sleeve: 'long' }, bottom: { kind: 'skirt', color: 0x54628c, trim: 0xf39a2b }, shoes: { kind: 'sneaker', color: 0xe86a5a },
  },
  elder: {
    body: 'male', build: 0.96, skin: SKIN.light, hair: { style: 'crown', color: HAIR.white }, brows: 0xfafaf4, old: true, mood: 'happy', beard: { kind: 'goatee', color: 0xfafaf4 },
    top: { kind: 'hanbok', color: 0x3f9a6a, trim: 0xe0507a }, bottom: { kind: 'trousers', color: 0xf0e6d0 }, shoes: { kind: 'leather', color: 0x8a6a50 }, held: [{ kind: 'cane', color: 0xa86a38 }],
  },
};

/** The counter's everyday guests. Nobody repeats a hairstyle, hat and outfit together, so a full row never has a double. */
export const GUEST_PEOPLE: Person[] = [
  { body: 'male', skin: SKIN.brown, hair: { style: 'curlyTop', color: HAIR.black }, top: { kind: 'print', color: 0x2fae8e, trim: 0xffe08a }, bottom: { kind: 'shorts', color: 0xe8d8b0 }, shoes: { kind: 'sandal', color: 0x3a4a8a }, glasses: { kind: 'shades', color: 0x2a2634 } },
  { body: 'female', skin: SKIN.fair, hair: { style: 'bob', color: HAIR.black }, top: { kind: 'knit', color: 0xe86a8a, trim: 0xffe4ec }, bottom: { kind: 'skirt', color: 0x4a4a7a, trim: 0xf0c060 }, shoes: { kind: 'boot', color: 0x6a3a30 }, earrings: GOLD },
  { body: 'male', build: 1.12, skin: SKIN.light, hair: { style: 'sidePart', color: HAIR.auburn }, beard: { kind: 'short', color: HAIR.auburn }, top: { kind: 'shirt', color: 0xc8503a }, bottom: { kind: 'trousers', color: DENIM }, shoes: { kind: 'boot', color: 0x8a5a34 } },
  { body: 'female', skin: SKIN.deep, hair: { style: 'curls', color: HAIR.black }, top: { kind: 'jacket', color: 0xf0b43a, trim: 0x8a4a2a, under: 0xfff4e0 }, bottom: { kind: 'trousers', color: 0x3c6a8a }, shoes: { kind: 'sneaker', color: WHITE }, earrings: GOLD },
  { body: 'male', skin: SKIN.golden, hair: { style: 'bowl', color: HAIR.black }, glasses: { kind: 'round', color: 0x3a3440 }, top: { kind: 'hoodie', color: 0x6a5ac0, trim: WHITE }, bottom: { kind: 'trousers', color: 0x3a3644 }, shoes: { kind: 'sneaker', color: 0xf0603a } },
  { body: 'female', skin: SKIN.porcelain, hair: { style: 'braid', color: HAIR.copper }, freckles: true, hat: { kind: 'straw', color: 0xf0d48a, band: 0x3a8a8a }, top: { kind: 'striped', color: WHITE, trim: 0x3a6ab0 }, bottom: { kind: 'overalls', color: 0x4a70a8 }, shoes: { kind: 'rubber', color: 0xe8b030 } },
  { body: 'male', skin: SKIN.tan, hair: { style: 'surfer', color: HAIR.honey }, top: { kind: 'tank', color: 0xff8a5a, trim: 0xfff0d0 }, bottom: { kind: 'board', color: 0x2f9ac0, trim: 0xfff0d0 }, shoes: { kind: 'sandal', color: 0x2a6a4a }, necklace: 0xf6ecd0 },
  { body: 'female', old: true, skin: SKIN.light, hair: { style: 'lowBun', color: HAIR.silver }, glasses: { kind: 'square', color: 0x9a3a5a }, top: { kind: 'hanbok', color: 0xf4c8d0, trim: 0x7a4a9a }, bottom: { kind: 'long-skirt', color: 0x6a5aa8, trim: 0xf4d890 }, shoes: { kind: 'leather', color: WHITE } },
  { body: 'male', skin: SKIN.bronze, hair: { style: 'buzz', color: HAIR.black }, beard: { kind: 'goatee', color: HAIR.black }, top: { kind: 'suit', color: 0x3a4a7a, trim: 0xe0a030 }, bottom: { kind: 'trousers', color: 0x2c3a62 }, shoes: { kind: 'leather', color: 0x4a2a20 } },
  { body: 'female', skin: SKIN.golden, hair: { style: 'ponytail', color: HAIR.espresso }, hat: { kind: 'visor', color: WHITE, band: 0x3fb0b8 }, top: { kind: 'tee', color: 0x3fb0b8 }, bottom: { kind: 'shorts', color: 0xf4f0e0 }, shoes: { kind: 'sneaker', color: 0xf07a8a } },
  { body: 'male', build: 1.08, old: true, skin: SKIN.fair, hair: { style: 'receding', color: HAIR.silver }, beard: { kind: 'moustache', color: HAIR.silver }, hat: { kind: 'bucket', color: 0xb8a874, band: 0x5a6a3a }, top: { kind: 'vest', color: 0x7a8a4a, under: 0xf0e8d0 }, bottom: { kind: 'cargo', color: 0xa8946a }, shoes: { kind: 'boot', color: 0x5a4434 } },
  { body: 'female', skin: SKIN.brown, hair: { style: 'twinBuns', color: HAIR.plum }, top: { kind: 'hoodie', color: 0xffc83a, trim: 0x8a4a9a }, bottom: { kind: 'skirt', color: 0x8a4a9a, trim: 0xffc83a }, shoes: { kind: 'boot', color: 0x3a3040 } },
  { body: 'male', skin: SKIN.porcelain, hair: { style: 'undercut', color: HAIR.blonde }, top: { kind: 'jacket', color: 0x3a3a48, trim: 0xc8ccd8, under: 0xe05a5a }, bottom: { kind: 'trousers', color: 0x2c3040 }, shoes: { kind: 'boot', color: 0x2a2630 }, earrings: 0xd8dce8 },
  { body: 'female', skin: SKIN.tan, hair: { style: 'long', color: HAIR.black }, hat: { kind: 'flower', color: 0xfff4f0, band: 0xffc83a }, top: { kind: 'print', color: 0xe0507a, trim: 0xfff0d8 }, bottom: { kind: 'long-skirt', color: 0x2c8a8a, trim: 0xffe0a0 }, shoes: { kind: 'sandal', color: 0xc88a3a }, necklace: 0xffe8b0 },
  { body: 'male', skin: SKIN.light, hair: { style: 'quiff', color: HAIR.black }, top: { kind: 'shirt', color: 0xf6f0e0, sleeve: 'long' }, bottom: { kind: 'trousers', color: 0x8a5a44 }, shoes: { kind: 'leather', color: 0x3a2420 }, glasses: { kind: 'square', color: 0x2a2634 } },
  { body: 'female', skin: SKIN.fair, hair: { style: 'pixie', color: HAIR.pink }, top: { kind: 'jacket', color: 0x5a8ac8, trim: 0xe8eef8, under: INKY }, bottom: { kind: 'trousers', color: 0x2e2e40 }, shoes: { kind: 'sneaker', color: 0xffffff }, earrings: 0xd8dce8 },
  { body: 'male', build: 1.1, skin: SKIN.deep, hair: { style: 'afro', color: HAIR.black }, top: { kind: 'striped', color: 0xf08a3c, trim: 0xfff0d8 }, bottom: { kind: 'trousers', color: 0x5a6a4a }, shoes: { kind: 'sneaker', color: 0x3a6ab0 } },
  { body: 'female', skin: SKIN.light, hair: { style: 'pigtails', color: HAIR.chestnut }, hat: { kind: 'beret', color: 0x3a6a5a, band: 0x28483e }, top: { kind: 'sailor', color: WHITE, trim: 0xe06a5a }, bottom: { kind: 'skirt', color: 0xc8503a, trim: WHITE }, shoes: { kind: 'leather', color: 0x4a2c28 } },
  { body: 'male', skin: SKIN.golden, hair: { style: 'manBun', color: HAIR.espresso }, beard: { kind: 'full', color: HAIR.espresso }, top: { kind: 'knit', color: 0x3a6a7a, trim: 0xd8e8e0 }, bottom: { kind: 'trousers', color: 0x6a5444 }, shoes: { kind: 'boot', color: 0x3a2a24 } },
  { body: 'female', build: 1.1, skin: SKIN.bronze, hair: { style: 'wrap', color: HAIR.black }, top: { kind: 'apron', color: 0x8a5ab8, trim: 0xf4e4b8 }, bottom: { kind: 'long-skirt', color: 0xb8502e, trim: 0xf4c860 }, shoes: { kind: 'sandal', color: 0x6a4a30 }, earrings: GOLD },
];

/** The three who turn up at every derby, in the order of DERBY_RIVALS, each in their own color. */
export const rivalPerson = (i: number, color: number): Person => ([
  { body: 'male', skin: SKIN.deep, hair: { style: 'afro', color: HAIR.black }, beard: { kind: 'goatee', color: HAIR.black }, glasses: { kind: 'shades', color: 0x2c2a38 }, top: { kind: 'print', color, trim: 0xfff2c8 }, bottom: { kind: 'board', color: 0xd8c49a, trim: 0xfff8e8 }, shoes: { kind: 'sandal', color: 0xe04a4a } },
  { body: 'female', skin: SKIN.bronze, hair: { style: 'braid', color: HAIR.brown }, top: { kind: 'wetsuit', color, trim: 0x3a3640 }, bottom: { kind: 'legs', color: 0x3a3640, trim: color }, shoes: { kind: 'rubber', color: 0x34343f }, hat: { kind: 'goggles', color: 0x2c2a38 }, earrings: GOLD },
  { body: 'male', skin: SKIN.light, hair: { style: 'manBun', color: HAIR.silver }, beard: { kind: 'short', color: HAIR.silver }, top: { kind: 'slicker', color }, bottom: { kind: 'waders', color: 0x3a3640 }, shoes: { kind: 'rubber', color: 0x2c2a34 } },
] as Person[])[i];

const beach = (o: Omit<Person, 'shoes'>): Person => ({ ...o, shoes: { kind: 'bare', color: 0 } });
export const NICO: Person = beach({ body: 'male', build: 1.12, skin: SKIN.golden, hair: { style: 'surfer', color: HAIR.blonde }, eyes: 0x3a8ab0, top: { kind: 'bare', color: 0 }, bottom: { kind: 'board', color: 0xf0525a, trim: 0xfff4e4 }, hat: { kind: 'visor', color: 0xf0525a, band: 0xb02a3c }, necklace: 0xffd04a });

/** What the regulars wear to play: their own faces and hats, without anything they would drop in the sand. */
export const VOLLEY_REGULARS: Record<RegularId, Person> = {
  moon: beach({ ...REGULAR_PEOPLE.moon, top: { kind: 'striped', color: WHITE, trim: 0x2c4a86 }, bottom: { kind: 'shorts', color: 0x2c4a86 } }),
  bora: beach({ ...REGULAR_PEOPLE.bora, held: undefined }),
  baek: beach({ ...REGULAR_PEOPLE.baek, scarf: undefined, top: { kind: 'shirt', color: 0xf0b83a }, bottom: { kind: 'shorts', color: 0x46445a } }),
  haneul: beach({ ...REGULAR_PEOPLE.haneul, held: undefined, hat: { kind: 'headband', color: 0x9a78e0 }, top: { kind: 'tee', color: 0x5a9080 }, bottom: { kind: 'shorts', color: 0x3c4674 } }),
  sora: beach({ ...REGULAR_PEOPLE.sora, top: { kind: 'tank', color: 0xf6efdc, trim: 0xf39a2b }, bottom: { kind: 'shorts', color: 0x54628c } }),
  elder: beach({ ...REGULAR_PEOPLE.elder, held: undefined, hat: { kind: 'headband', color: 0xe0507a }, top: { kind: 'tank', color: 0x3f9a6a, trim: 0xf6eccc }, bottom: { kind: 'shorts', color: 0xf0e6d0 } }),
};

/** The two from each rival restaurant wear its color. */
const crew = (color: number, o: Omit<Person, 'shoes' | 'top' | 'bottom'>, bottom: number, kind: 'tee' | 'tank' = 'tee'): Person => beach({ ...o, hat: { kind: 'headband', color }, top: { kind, color, trim: WHITE }, bottom: { kind: 'shorts', color: bottom } });
export const crewOf = (team: TeamId, color: number): [Person, Person] => ({
  udo: [crew(color, { body: 'male', skin: SKIN.tan, hair: { style: 'curlyTop', color: HAIR.espresso } }, 0x2c3a6a, 'tank'), crew(color, { body: 'female', skin: SKIN.light, hair: { style: 'ponytail', color: HAIR.black } }, 0x2c3a6a)],
  seongsan: [crew(color, { body: 'female', skin: SKIN.golden, hair: { style: 'sideSwept', color: HAIR.chestnut } }, 0x3a3640, 'tank'), crew(color, { body: 'male', skin: SKIN.bronze, hair: { style: 'spiky', color: HAIR.black } }, 0x3a3640)],
  halla: [crew(color, { body: 'male', build: 1.12, skin: SKIN.golden, hair: { style: 'mohawk', color: HAIR.black }, beard: { kind: 'short', color: HAIR.black } }, 0x2c3a6a, 'tank'), crew(color, { body: 'male', skin: SKIN.light, hair: { style: 'manBun', color: HAIR.silver }, beard: { kind: 'goatee', color: HAIR.silver } }, 0x2c3a6a)],
  kim: [crew(color, { body: 'female', old: true, skin: SKIN.light, hair: { style: 'lowBun', color: HAIR.silver } }, 0x2c3a6a), crew(color, { body: 'female', skin: SKIN.tan, hair: { style: 'braid', color: HAIR.black } }, 0x2c3a6a, 'tank')],
} as Partial<Record<TeamId, [Person, Person]>>)[team]!;

/** Swimwear and summer clothes, for everybody the sand is shared with. */
const swim = (kind: 'bikini' | 'onepiece' | 'bare', color: number, trim: number): Pick<Person, 'top' | 'bottom'> => (kind === 'bare' ? { top: { kind, color: 0 }, bottom: { kind: 'board', color, trim } } : { top: { kind, color, trim }, bottom: { kind: 'swim', color } });
export const BEACH_PEOPLE = {
  volley: [
    beach({ body: 'male', skin: SKIN.golden, hair: { style: 'surfer', color: HAIR.honey }, ...swim('bare', 0x2c6aa8, 0xfff0d0) }),
    beach({ body: 'female', skin: SKIN.brown, hair: { style: 'ponytail', color: HAIR.espresso }, hat: { kind: 'visor', color: WHITE, band: 0xff7a5a }, ...swim('bikini', 0xff7a5a, 0xffe0a0) }),
    beach({ body: 'male', build: 1.1, skin: SKIN.deep, hair: { style: 'buzz', color: HAIR.black }, glasses: { kind: 'shades', color: 0x2c2a38 }, ...swim('bare', 0xf0a830, 0x8a3a5a) }),
    beach({ body: 'female', skin: SKIN.fair, hair: { style: 'twinBuns', color: HAIR.pink }, ...swim('bikini', 0x3a4a8a, 0x8ae0e0) }),
  ],
  guard: [
    beach({ body: 'female', skin: SKIN.tan, hair: { style: 'highBun', color: HAIR.auburn }, glasses: { kind: 'shades', color: 0x2c2a38 }, ...swim('onepiece', 0xe0383a, 0xfff0d8) }),
    beach({ body: 'male', build: 1.1, skin: SKIN.bronze, hair: { style: 'undercut', color: HAIR.black }, hat: { kind: 'cap', color: 0xe84a4a, band: WHITE }, top: { kind: 'tank', color: 0xe84a4a, trim: WHITE }, bottom: { kind: 'board', color: 0xe84a4a, trim: WHITE } }),
  ],
  vendor: { body: 'male', build: 1.08, old: true, skin: SKIN.light, hair: { style: 'receding', color: HAIR.silver }, beard: { kind: 'moustache', color: HAIR.silver }, hat: { kind: 'straw', color: 0xf0d48a, band: 0x2f9a6a }, top: { kind: 'apron', color: 0x3f9a78, trim: 0xfff0c8 }, bottom: { kind: 'shorts', color: 0x8a6a48 }, shoes: { kind: 'sandal', color: 0x6a4630 } } as Person,
  strollers: [
    { body: 'female', skin: SKIN.light, hair: { style: 'wavy', color: HAIR.chestnut }, hat: { kind: 'sun', color: 0xf6d490, band: 0xe0507a }, top: { kind: 'print', color: 0xf6efe0, trim: 0xf08aa8, sleeve: 'none' }, bottom: { kind: 'long-skirt', color: 0xf08aa8, trim: 0xfff4e0 }, shoes: { kind: 'sandal', color: 0xb07a40 } },
    { body: 'male', old: true, skin: SKIN.fair, hair: { style: 'sidePart', color: HAIR.silver }, glasses: { kind: 'square', color: 0x4a3a34 }, top: { kind: 'shirt', color: 0x6ab0d8 }, bottom: { kind: 'shorts', color: 0xe4d4ac }, shoes: { kind: 'leather', color: 0x8a5a38 } },
    { body: 'female', skin: SKIN.deep, hair: { style: 'afro', color: HAIR.black }, earrings: GOLD, top: { kind: 'tank', color: 0xffc83a, trim: 0xfff0d0 }, bottom: { kind: 'skirt', color: 0x3a9a8a, trim: 0xffe08a }, shoes: { kind: 'sandal', color: 0xd8503a } },
    { body: 'male', skin: SKIN.tan, hair: { style: 'curlyTop', color: HAIR.teal }, hat: { kind: 'headphones', color: 0x3a3648, band: 0xff6a8a }, top: { kind: 'hoodie', color: 0xf0643c, trim: WHITE }, bottom: { kind: 'cargo', color: 0x4a5a6a }, shoes: { kind: 'sneaker', color: 0xf4f0e6 } },
    beach({ body: 'female', skin: SKIN.bronze, hair: { style: 'braid', color: HAIR.black }, ...swim('onepiece', 0x2f9a8a, 0xffe08a) }),
    beach({ body: 'male', skin: SKIN.light, hair: { style: 'quiff', color: HAIR.brown }, beard: { kind: 'short', color: HAIR.brown }, ...swim('bare', 0x7a4ac0, 0xf6e0ff) }),
    { body: 'female', skin: SKIN.porcelain, hair: { style: 'bob', color: HAIR.copper }, freckles: true, hat: { kind: 'sun', color: 0xfff0e4, band: 0xff9fbc }, top: { kind: 'striped', color: WHITE, trim: 0x3a5aa0 }, bottom: { kind: 'trousers', color: 0x8ab0d8 }, shoes: { kind: 'bare', color: 0 } },
    { body: 'male', skin: SKIN.brown, hair: { style: 'undercut', color: HAIR.black }, hat: { kind: 'headband', color: 0xf4f0e6 }, top: { kind: 'bare', color: 0 }, bottom: { kind: 'shorts', color: 0x2f4a8a, trim: 0xffffff }, shoes: { kind: 'sneaker', color: 0x8ae04a } },
  ] as Person[],
  swimmers: [
    beach({ body: 'male', skin: SKIN.golden, hair: { style: 'bowl', color: HAIR.black }, hat: { kind: 'goggles', color: 0x2f9ac0 }, ...swim('bare', 0x2f9ac0, WHITE) }),
    beach({ body: 'female', skin: SKIN.fair, hair: { style: 'pigtails', color: HAIR.blonde }, ...swim('bikini', 0xe0507a, 0xffe08a) }),
    beach({ body: 'male', skin: SKIN.deep, hair: { style: 'curlyTop', color: HAIR.black }, ...swim('bare', 0xf0a020, WHITE) }),
  ],
  sunbathers: [
    beach({ body: 'female', skin: SKIN.light, hair: { style: 'long', color: HAIR.brown }, glasses: { kind: 'shades', color: 0x2c2a38 }, ...swim('bikini', 0xe04a6a, 0xfff0d8) }),
    beach({ body: 'male', skin: SKIN.brown, hair: { style: 'buzz', color: HAIR.black }, glasses: { kind: 'shades', color: 0x2c2a38 }, ...swim('bare', 0x2c6aa8, 0xfff0d8) }),
    beach({ body: 'female', skin: SKIN.golden, hair: { style: 'curls', color: HAIR.honey }, glasses: { kind: 'shades', color: 0x8a3a6a }, ...swim('onepiece', 0x2aa58c, 0xffe08a) }),
    beach({ body: 'male', build: 1.1, skin: SKIN.deep, hair: { style: 'bowl', color: HAIR.black }, glasses: { kind: 'shades', color: 0x2c2a38 }, ...swim('bare', 0xf0a020, 0x8a3a2a) }),
    beach({ body: 'female', skin: SKIN.porcelain, hair: { style: 'bob', color: HAIR.auburn }, glasses: { kind: 'shades', color: 0x2c2a38 }, ...swim('onepiece', 0x7a4ac0, 0xffd0f0) }),
  ],
  dozer: beach({ body: 'male', build: 1.08, skin: SKIN.tan, hair: { style: 'surfer', color: HAIR.espresso }, glasses: { kind: 'shades', color: 0x2c2a38 }, ...swim('bare', 0xffdf7a, 0xe0507a) }),
  fans: [
    beach({ body: 'female', skin: SKIN.bronze, hair: { style: 'ponytail', color: HAIR.auburn }, ...swim('onepiece', 0x3a8ad0, 0xfff0d8) }),
    beach({ body: 'male', skin: SKIN.brown, hair: { style: 'buzz', color: HAIR.black }, beard: { kind: 'goatee', color: HAIR.black }, top: { kind: 'print', color: 0xf0643c, trim: 0xffe08a }, bottom: { kind: 'board', color: 0x2c4a7a, trim: 0xfff0d8 } }),
    beach({ body: 'female', skin: SKIN.fair, hair: { style: 'long', color: HAIR.brown }, hat: { kind: 'sun', color: 0xffd98a, band: 0xe0507a }, top: { kind: 'tee', color: 0x6ab8a8 }, bottom: { kind: 'skirt', color: 0xf6efe0, trim: 0x6ab8a8 } }),
    beach({ body: 'male', skin: SKIN.light, hair: { style: 'bowl', color: HAIR.chestnut }, top: { kind: 'striped', color: WHITE, trim: 0xd8503a }, bottom: { kind: 'shorts', color: DENIM } }),
    beach({ body: 'female', skin: SKIN.golden, hair: { style: 'twinBuns', color: HAIR.black }, ...swim('bikini', 0xffc83a, 0xe0507a) }),
    beach({ body: 'male', skin: SKIN.porcelain, hair: { style: 'sidePart', color: HAIR.copper }, hat: { kind: 'cap', color: 0x3fc6c0, band: WHITE }, top: { kind: 'tee', color: 0x3a4a8a }, bottom: { kind: 'shorts', color: 0xe4d4ac } }),
    beach({ body: 'female', skin: SKIN.deep, hair: { style: 'afro', color: HAIR.black }, hat: { kind: 'flower', color: 0xff8ab0, band: 0xffe08a }, top: { kind: 'tank', color: 0x8a5ad0, trim: 0xfff0d8 }, bottom: { kind: 'shorts', color: WHITE } }),
  ],
};

/** Four cooks, four kitchens: a raw-fish hut, a sunrise grill, a diver's kitchen and a peanut shack. The second forgot to take the apron off. */
const cook = (o: Omit<Person, 'bottom' | 'shoes'>): Person => ({ ...o, bottom: { kind: 'trousers', color: 0x3a3450 }, shoes: { kind: 'leather', color: 0x2a2434 } });
export const CHEFS: Person[] = [
  cook({ body: 'male', skin: SKIN.light, hair: { style: 'undercut', color: HAIR.black }, hat: { kind: 'headband', color: 0xf4f4fa, band: 0xe05a4a }, top: { kind: 'happi', color: 0x2f5a9a, trim: 0xf4f4fa, sleeve: 'long' } }),
  cook({ body: 'male', build: 1.1, skin: SKIN.tan, hair: { style: 'sidePart', color: HAIR.chestnut }, beard: { kind: 'moustache', color: HAIR.chestnut }, hat: { kind: 'toque', color: 0xfffaf0 }, top: { kind: 'apron', color: 0xc8483c, trim: 0xf4e4c0, sleeve: 'long' } }),
  cook({ body: 'female', old: true, skin: SKIN.fair, hair: { style: 'lowBun', color: HAIR.silver }, hat: { kind: 'wrap', color: 0xe87a90 }, top: { kind: 'chef', color: 0x3c4c5c } }),
  cook({ body: 'female', skin: SKIN.bronze, hair: { style: 'ponytail', color: HAIR.black }, hat: { kind: 'cap', color: 0x6a4226, band: 0xe0b45a }, top: { kind: 'chef', color: 0xe0b45a } }),
];

/** Somebody at a festival. `child` is two heads shorter. */
export interface Goer { p: Person; child?: boolean }
const goer = (p: Person, kind?: HeldKind, color = 0xfff0c8, trim?: number, child?: boolean): Goer => ({ p: { ...p, held: kind ? [{ kind, color, trim } as Held] : undefined }, child });
const G = GUEST_PEOPLE, B = BEACH_PEOPLE;
export const FESTIVAL_GOERS: Record<'market' | 'surf', Goer[]> = {
  market: [
    goer(G[1], 'skewer', 0xd8703a), goer(G[3]), goer(G[7], 'lantern'), goer(G[10], 'fan', 0xe0503a, 0xfff0d0), goer(G[4], 'ice', 0xff9ab0, 0xfff4e0, true), goer(G[8], 'skewer', 0xc8502a),
    goer(G[13], 'lantern'), goer(G[17], 'balloon', 0xff6a8a, undefined, true), goer(G[18]), goer(G[19], 'cup', 0xf0b43a), goer(G[16], 'skewer', 0xe08a3a), goer(G[15], 'fan', 0x3a8ad0, 0xfff0d0),
  ],
  surf: [
    goer(B.strollers[4], 'surfboard', 0xfff0c8, 0xff7a5a), goer(B.strollers[0]), goer(B.strollers[7], 'ice', 0xffe08a, 0xff9ab0), goer(B.fans[5]), goer(B.swimmers[1], 'balloon', 0x3fc6c0, undefined, true), goer(B.volley[0], 'surfboard', 0xf4ecd8, 0x3a8ad0),
    goer(B.strollers[6], 'cup', 0xff8a5a), goer(B.fans[6], 'ice', 0xc8a0f0, 0xfff4e0), goer(B.fans[3], 'ice', 0x8ae0d0, 0xffe08a, true), goer(B.strollers[3]), goer(B.strollers[2], 'cup', 0x5ac08a), goer(B.fans[1]),
  ],
};
/** Who stands behind the counters. No place has more than four stalls. */
export const FESTIVAL_SELLERS: Record<'market' | 'surf', Person[]> = {
  market: [
    cook({ body: 'male', skin: SKIN.light, hair: { style: 'buzz', color: HAIR.black }, hat: { kind: 'headband', color: 0xfff4e0, band: 0xc84a4a }, top: { kind: 'happi', color: 0xc84a4a, trim: 0xfff4e0, sleeve: 'long' } }),
    cook({ body: 'female', skin: SKIN.tan, hair: { style: 'highBun', color: HAIR.espresso }, hat: { kind: 'headband', color: 0xfff4e0, band: 0x3a8a84 }, top: { kind: 'apron', color: 0x3a8a84, trim: 0xfff0c8, sleeve: 'long' } }),
    cook({ body: 'female', old: true, skin: SKIN.fair, hair: { style: 'lowBun', color: HAIR.silver }, hat: { kind: 'wrap', color: 0xd8a03a }, top: { kind: 'chef', color: 0x7a5a9a } }),
    cook({ body: 'male', build: 1.08, skin: SKIN.deep, hair: { style: 'buzz', color: HAIR.black }, beard: { kind: 'full', color: HAIR.black }, hat: { kind: 'cap', color: 0x2f5a9a, band: 0xfff4e0 }, top: { kind: 'striped', color: 0xfff4e0, trim: 0x2f5a9a } }),
  ],
  surf: [
    cook({ body: 'female', skin: SKIN.bronze, hair: { style: 'long', color: HAIR.black }, hat: { kind: 'straw', color: 0xf4e2b0, band: 0xff7a5a }, top: { kind: 'print', color: 0x2a7a8a, trim: 0xfff0d0 } }),
    cook({ body: 'male', skin: SKIN.brown, hair: { style: 'curlyTop', color: HAIR.black }, hat: { kind: 'visor', color: 0xffc83a, band: 0xfff4e0 }, top: { kind: 'tank', color: 0xf0784a, trim: 0xfff4e0 } }),
    cook({ body: 'male', old: true, skin: SKIN.golden, hair: { style: 'receding', color: HAIR.silver }, beard: { kind: 'moustache', color: HAIR.silver }, hat: { kind: 'bucket', color: 0x5ac0b0, band: 0xfff4e0 }, top: { kind: 'print', color: 0xffc83a, trim: 0xe0507a } }),
    cook({ body: 'female', skin: SKIN.light, hair: { style: 'twinBuns', color: HAIR.pink }, top: { kind: 'striped', color: 0xfff4e0, trim: 0xe0507a } }),
  ],
};
/** White hanbok, red headband and a stick in each fist. */
export const DRUMMER: Person = {
  body: 'male', build: 1.06, skin: SKIN.light, hair: { style: 'manBun', color: HAIR.black }, beard: { kind: 'goatee', color: HAIR.black }, hat: { kind: 'headband', color: 0xe04a4a }, mood: 'cheer',
  top: { kind: 'hanbok', color: 0xf4ecdc, trim: 0x3a6ac0 }, bottom: { kind: 'trousers', color: 0xe4d8cc }, shoes: { kind: 'leather', color: 0x3a2a30 }, held: [{ kind: 'sticks', color: 0xd8b078, side: 0 }, { kind: 'sticks', color: 0xd8b078, side: 1 }],
};

/** Who comes to the board shack's window. */
export const SURFER_PEOPLE: Record<SurferLook, Person> = {
  bora: { ...REGULAR_PEOPLE.bora, held: undefined },
  dol: beach({ body: 'male', build: 1.08, old: true, skin: SKIN.tan, hair: { style: 'receding', color: HAIR.white }, beard: { kind: 'moustache', color: HAIR.white }, hat: { kind: 'bucket', color: 0x4f8f86, band: 0xfff4da }, top: { kind: 'print', color: 0xf2a83c, trim: 0xfff4da }, bottom: { kind: 'shorts', color: 0xe4d4ac } }),
  jun: beach({ body: 'male', skin: SKIN.golden, hair: { style: 'surfer', color: HAIR.black }, top: { kind: 'striped', color: 0xe8efe8, trim: 0x2fa89e }, bottom: { kind: 'board', color: 0x2fa89e, trim: 0xf07a66 }, necklace: 0xfff4da }),
};

/** Out early in the boats on the title's lake, the farthest one first. */
const angler = (o: Omit<Person, 'bottom' | 'shoes'>): Person => ({ ...o, bottom: { kind: 'cargo', color: 0x5a5a48 }, shoes: { kind: 'boot', color: 0x6a4630 } });
export const LAKE_PEOPLE: Person[] = [
  angler({ body: 'male', skin: SKIN.light, hair: { style: 'buzz', color: HAIR.brown }, hat: { kind: 'bucket', color: 0xe8dcc0 }, top: { kind: 'shirt', color: 0xd86a50, sleeve: 'long' } }),
  angler({ body: 'female', skin: SKIN.brown, hair: { style: 'ponytail', color: HAIR.black }, hat: { kind: 'cap', color: 0x3a6a5a, band: WHITE }, top: { kind: 'shirt', color: 0xf2c84a, sleeve: 'long' } }),
  angler({ body: 'male', skin: SKIN.tan, hair: { style: 'sidePart', color: HAIR.espresso }, hat: { kind: 'cap', color: 0xc84a3a, band: WHITE }, top: { kind: 'vest', color: 0x8a9a5a, under: 0xf4f0e6 } }),
  angler({ body: 'female', skin: SKIN.fair, hair: { style: 'braid', color: HAIR.copper }, hat: { kind: 'straw', color: 0xf0d48a, band: 0x14a3b8 }, top: { kind: 'vest', color: 0x14a3b8, under: 0xfff0d8 } }),
  angler({ body: 'male', old: true, skin: SKIN.bronze, hair: { style: 'receding', color: HAIR.silver }, beard: { kind: 'full', color: HAIR.silver }, hat: { kind: 'bucket', color: 0x2a4a6a, band: 0xf2b632 }, top: { kind: 'slicker', color: 0xf2b632 } }),
];
