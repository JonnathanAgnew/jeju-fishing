// Spec 13: everyone in the game is painted by the same people painter, finely shaded, whole and unlike the next person.
/// <reference types="node" />
import { describe, expect, it } from 'vitest';
import { CLOTH_COLORS, HAIR_COLORS, HAIRSTYLES, OUTFITS, SKIN_TONES, type BodyType } from '../src/config/avatarData';
import { TEAMS } from '../src/config/volleyballData';
import { HEAD_FRAME } from '../src/ui/avatarArt';
import { POSES as BEACH_POSES } from '../src/ui/detector/people';
import { farthestKind } from '../src/ui/festival/decor';
import { PLACES } from '../src/ui/festival/place';
import { SPRITE_DENSITY } from '../src/ui/hires';
import { BEACH_PEOPLE, CHEFS, FESTIVAL_GOERS, FESTIVAL_SELLERS, GUEST_PEOPLE, LAKE_PEOPLE, NICO, REGULAR_PEOPLE, rivalPerson } from '../src/ui/people/cast';
import { BODY_FRAME, paintPerson, type Person, personOf, type Pose, STAND } from '../src/ui/people/person';
import { GOER_FRAME, goerPose } from '../src/ui/people/crowd';
import { portraitCanvas, ROOM } from '../src/ui/regulars/regularArt';
import { FRAME as VOLLEY_FRAME, looksOf, POSES as VOLLEY_POSES, stance } from '../src/ui/volleyball/players';

const rivals = [0, 1, 2].map((i) => rivalPerson(i, 0x3fc6c0));
type Look = Parameters<typeof personOf>[0];
const BODIES = Object.keys(HAIRSTYLES) as BodyType[];
const looks: Look[] = BODIES.flatMap((body) => HAIRSTYLES[body].flatMap((_, hair) => OUTFITS.map((_, outfit) => ({
  body, hair, outfit, hairColor: (hair + outfit) % HAIR_COLORS.length, skin: (hair * 3 + outfit) % SKIN_TONES.length, top: (hair + outfit) % CLOTH_COLORS.length, bottom: (hair + outfit + 4) % CLOTH_COLORS.length,
} as Look))));
const name = (l: Look) => `${l.body}, ${HAIRSTYLES[l.body][l.hair]}, ${OUTFITS[l.outfit].name}`;

function colors(p: Person, pose: Pose = STAND): Map<number, number> {
  const { data: d } = paintPerson(p, pose), seen = new Map<number, number>();
  for (let i = 0; i < d.length; i += 4) if (d[i + 3]) { const c = (d[i] << 16) | (d[i + 1] << 8) | d[i + 2]; seen.set(c, (seen.get(c) ?? 0) + 1); }
  return seen;
}
const print = (p: Person): string => { const { data } = paintPerson(p); return Buffer.from(data.buffer, data.byteOffset, data.byteLength).toString('base64'); };
const cast: [string, Person[]][] = [
  ['the regulars', Object.values(REGULAR_PEOPLE)], ['the kitchens\' guests', GUEST_PEOPLE], ['the derby rivals', rivals],
  ['the beach', [BEACH_PEOPLE.volley, BEACH_PEOPLE.guard, BEACH_PEOPLE.strollers, BEACH_PEOPLE.swimmers, BEACH_PEOPLE.sunbathers, BEACH_PEOPLE.fans, [BEACH_PEOPLE.vendor]].flat()],
  ['the night market', FESTIVAL_GOERS.market.map((g) => g.p)], ['the surf festival', FESTIVAL_GOERS.surf.map((g) => g.p)], ['the stalls', [...FESTIVAL_SELLERS.market, ...FESTIVAL_SELLERS.surf]],
  ['the cooks', CHEFS], ['the lake', LAKE_PEOPLE], ['the volleyball court', [...TEAMS.flatMap(looksOf), NICO]],
];

describe('the people painter', () => {
  it('shades every body, hairstyle and outfit in many tones, without pure black', () => {
    for (const look of looks) {
      const seen = colors(personOf(look));
      expect(seen.size, `${name(look)}: too few tones. ROOT CAUSE: a part is painted flat. FIX: give its solid a ramp in src/ui/people/.`).toBeGreaterThan(30);
      expect(seen.has(0), `${name(look)}: ROOT CAUSE: an outline is pure black. FIX: tint it from the color it surrounds.`).toBe(false);
    }
  });

  it('shows a difference for every choice in Your Fisher', () => {
    const base = looks[0], seen = (k: keyof Look, n: number) => new Set(Array.from({ length: n }, (_, i) => print(personOf({ ...base, outfit: 1, [k]: i })))).size;
    expect(seen('hairColor', HAIR_COLORS.length)).toBe(HAIR_COLORS.length);
    expect(seen('skin', SKIN_TONES.length)).toBe(SKIN_TONES.length);
    expect(seen('outfit', OUTFITS.length)).toBe(OUTFITS.length);
    expect(seen('top', CLOTH_COLORS.length)).toBe(CLOTH_COLORS.length);
    expect(seen('bottom', CLOTH_COLORS.length)).toBe(CLOTH_COLORS.length);
    for (const body of BODIES) expect(new Set(HAIRSTYLES[body].map((_, hair) => print(personOf({ ...base, body, hair })))).size, body).toBe(HAIRSTYLES[body].length);
  });
});

/** The first pixel someone has above or beside `frame`, if any. Below it, a counter or a window sill takes over. */
function cutOff(p: Person, pose: Pose, frame: typeof BODY_FRAME): string | null {
  const pad = 14, { data, w, h } = paintPerson(p, pose, 2, { x: frame.x - pad, y: frame.y - pad, w: frame.w + pad * 2, h: frame.h + pad });
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const X = x / 2 - pad, Y = y / 2 - pad;
    if (data[(y * w + x) * 4 + 3] && (X < 0 || Y < 0 || X >= frame.w)) return `${X + frame.x}, ${Y + frame.y}`;
  }
  return null;
}
type Shown = [who: string, people: Person[], poses: Pose[], frame: typeof BODY_FRAME];
const walking: Pose[] = [STAND, { ...STAND, bob: 1, look: 1, legs: 'stepL', swing: 1 }, { ...STAND, bob: 1, look: 1, legs: 'stepR', swing: -1 }, { ...STAND, legs: 'sit' }];
const beachgoers = [BEACH_PEOPLE.strollers, BEACH_PEOPLE.guard, BEACH_PEOPLE.volley, BEACH_PEOPLE.swimmers, BEACH_PEOPLE.fans, [BEACH_PEOPLE.vendor]].flat();
const volleyers = [...TEAMS.flatMap(looksOf), NICO];
const SHOWN: Shown[] = [
  ['Your Fisher', looks.map(personOf), walking, BODY_FRAME],
  ['Your Fisher on the Hair tab', looks.map(personOf), [STAND], HEAD_FRAME],
  ['Your Fisher at volleyball', looks.map(personOf), [stance(VOLLEY_POSES.idle0), stance(VOLLEY_POSES.setUp), stance(VOLLEY_POSES.smash)], VOLLEY_FRAME],
  ['the guests', GUEST_PEOPLE, walking.slice(0, 1), BODY_FRAME],
  ['the regulars', Object.values(REGULAR_PEOPLE), walking.slice(0, 1), ROOM],
  ['the derby rivals', rivals, walking.slice(0, 1), BODY_FRAME],
  ['the beach', beachgoers, BEACH_POSES.flatMap((p) => [p, { ...p, back: true }]), BODY_FRAME],
  ['the volleyball teams', volleyers, Object.values(VOLLEY_POSES).filter((p) => !('flat' in p)).map(stance), VOLLEY_FRAME],
];

describe('the cast', () => {
  it.each(SHOWN)('fits %s inside the picture', (who, people, poses, frame) => {
    const cut = people.flatMap((p, i) => poses.flatMap((pose, k) => { const at = cutOff(p, pose, frame); return at ? [`${who} ${i} (${p.hair.style}, ${p.hat?.kind}), pose ${k}, at ${at}`] : []; }));
    expect(cut, 'ROOT CAUSE: part of someone is painted outside the picture and sliced off. FIX: pull the shape in (src/ui/people/), or widen the frame.').toEqual([]);
  });

  it.each(['market', 'surf'] as const)('fits the %s crowd inside the picture, hands up too', (k) => {
    const cut = FESTIVAL_GOERS[k].flatMap(({ p }, i) => (['rest', 'breath', 'left', 'right', 'cheer'] as const).flatMap((pose) => { const at = cutOff(p, goerPose(p, pose), GOER_FRAME); return at ? [`${i} (${p.held?.[0].kind}), ${pose}, at ${at}`] : []; }));
    expect(cut, 'ROOT CAUSE: a raised hand carries something out of GOER_FRAME. FIX: keep that hand down in src/ui/people/crowd.ts.').toEqual([]);
  });

  it('has a seller of their own for every stall', () => {
    const most = Math.max(...Object.values(PLACES).map((p) => p.stalls.length));
    for (const s of Object.values(FESTIVAL_SELLERS)) expect(s.length, 'ROOT CAUSE: a place has more stalls than there are sellers, so one of them stands in two. FIX: FESTIVAL_SELLERS in src/ui/people/cast.ts.').toBeGreaterThanOrEqual(most);
  });

  it.each(cast)('has no twins among %s', (_, people) => {
    expect(new Set(people.map(print)).size).toBe(people.length);
    // Another color is not another person: no two share their hair, hat, top and skin.
    const same = people.map((p) => [p.body, p.hair.style, p.hat?.kind, p.top.kind, p.skin].join('/'));
    expect(same.filter((s, i) => same.indexOf(s) !== i)).toEqual([]);
  });

  it('spreads a festival crowd out, so nobody stands beside their double', () => {
    const placed: { x: number; kind: number }[] = [];
    for (let x = 0; x < 200; x += 14) placed.push({ x, kind: farthestKind(placed, x, FESTIVAL_GOERS.market.length) });
    for (const a of placed) for (const b of placed) if (a !== b && a.kind === b.kind) expect(Math.abs(a.x - b.x)).toBeGreaterThan(14 * 6);
  });

  it('keeps a portrait beside the name in the Fish Journal', () => {
    expect(portraitCanvas('baek').width / SPRITE_DENSITY, 'ROOT CAUSE: the journal and the speech bubbles draw portraits 1:1, and a wider one runs into the words. FIX: BUST in src/ui/regulars/regularArt.ts.').toBe(24);
  });

  it('gives every caller its own copy of a portrait', () => {
    expect(portraitCanvas('moon'), 'ROOT CAUSE: Phaser empties a canvas when it drops the texture, and every later portrait is blank. FIX: hand out copies.').not.toBe(portraitCanvas('moon'));
  });
});
