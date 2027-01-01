// Who someone is and how they stand, turned into solids and painted. Every person in the game comes from here: the
// player's saved look, the regulars, the guests, the rivals and the crowds.
import { CLOTH_COLORS, HAIR_COLORS, SKIN_TONES, type BodyType } from '../../config/avatarData';
import type { AvatarSettings } from '../../state/GameState';
import { luma, mix, type Raster } from '../fish/raster';
import { dress } from './clothes';
import { face, type Mood } from './face';
import { type HairId, hairOf, PLAYER_HAIR } from './hair';
import { egg, type Frame, renderSolids, slab, type Solid, tube } from './solids';
import { carry, hatOf, type Hat, type Held } from './extras';

export type Point = [x: number, y: number];
export type LegPose = 'stand' | 'stepL' | 'stepR' | 'sit';
/** `bob` lowers the upper body by a breath, `look` turns the face, `swing` moves the hanging arms. */
export interface FramePose { legs: LegPose; bob: number; blink: boolean; look: number; swing: number }
export interface Pose extends FramePose {
  /** Seen from behind. */
  back?: boolean;
  /** Elbow and hand of each arm, on the frame before the breath. An arm left out hangs. */
  left?: [Point, Point];
  right?: [Point, Point];
  /** The left arm is on the far side of the body. */
  turned?: boolean;
  /** Leave the right arm to whoever draws the rod. */
  oneArm?: boolean;
  mood?: Mood;
}
export const STAND: Pose = { legs: 'stand', bob: 0, blink: false, look: 0, swing: 0 };

export type TopKind = 'tee' | 'print' | 'striped' | 'vest' | 'sailor' | 'slicker' | 'wetsuit' | 'tank' | 'bare' | 'bikini' | 'onepiece'
  | 'shirt' | 'jacket' | 'suit' | 'coat' | 'hoodie' | 'knit' | 'chef' | 'hanbok' | 'apron' | 'happi';
export type BottomKind = 'shorts' | 'board' | 'cargo' | 'trousers' | 'skirt' | 'long-skirt' | 'overalls' | 'waders' | 'legs' | 'swim';
export type ShoeKind = 'bare' | 'sandal' | 'boot' | 'rubber' | 'sneaker' | 'leather';

export interface Person {
  body: BodyType;
  skin: number;
  hair: { style: HairId; color: number };
  /** Shoulder and waist width, 1 is average. */
  build?: number;
  eyes?: number;
  brows?: number;
  mood?: Mood;
  /** Lines and softer lids. */
  old?: boolean;
  freckles?: boolean;
  top: { kind: TopKind; color: number; trim?: number; under?: number; sleeve?: 'none' | 'short' | 'long' };
  bottom: { kind: BottomKind; color: number; trim?: number };
  shoes: { kind: ShoeKind; color: number };
  hat?: Hat;
  glasses?: { kind: 'round' | 'square' | 'shades'; color: number };
  beard?: { kind: 'full' | 'short' | 'goatee' | 'moustache'; color: number };
  scarf?: number;
  necklace?: number;
  earrings?: number;
  held?: Held[];
}

/** The measures the clothes and hair are fitted to. */
export interface Fit { p: Person; pose: Pose; female: boolean; wide: number; up: number; sit: boolean; torso: number[][]; arms: [number[][], number[][]]; legs: [number[][], number[][]]; feet: [Point, Point] }

const IRIS = [0x5a3a22, 0x3a2a24, 0x4a6a3a, 0x2f6a8a, 0x6a4a2a];

/** The player's saved look. */
export function personOf(a: AvatarSettings): Person {
  const cloth = (i: number, d: number) => CLOTH_COLORS[i]?.color ?? CLOTH_COLORS[d].color, top = cloth(a.top, 0), bottom = cloth(a.bottom, 4);
  const skin = SKIN_TONES[a.skin]?.color ?? SKIN_TONES[3].color, color = HAIR_COLORS[a.hairColor]?.color ?? HAIR_COLORS[0].color, light = luma(top) > 0.62;
  const base = { body: a.body, skin, hair: { style: PLAYER_HAIR[a.body][a.hair] ?? 'sidePart', color }, eyes: IRIS[(a.hairColor + a.skin) % IRIS.length] };
  switch (a.outfit) {
    case 1: return { ...base, top: { kind: 'vest', color: top, under: light ? 0x56708e : 0xece4d0 }, bottom: { kind: 'cargo', color: bottom }, shoes: { kind: 'boot', color: 0x7a5232 } };
    case 2: return { ...base, top: { kind: 'sailor', color: top, trim: light ? 0x2c3a6a : 0xf2f0e6 }, bottom: { kind: 'overalls', color: bottom }, shoes: { kind: 'sneaker', color: 0xf2f0e6 } };
    case 3: return { ...base, top: { kind: 'slicker', color: top }, bottom: { kind: 'waders', color: bottom }, shoes: { kind: 'rubber', color: mix(bottom, 0x1a1830, 0.45) } };
    case 4: return { ...base, top: { kind: 'wetsuit', color: top, trim: bottom }, bottom: { kind: 'legs', color: bottom, trim: top }, shoes: { kind: 'rubber', color: 0x34343f }, hat: { kind: 'goggles', color: 0x2c2a38 } };
    default: return { ...base, top: { kind: 'print', color: top, trim: light ? mix(top, 0xe8604a, 0.6) : mix(top, 0xfff2c8, 0.62) }, bottom: { kind: 'board', color: bottom, trim: luma(bottom) > 0.62 ? 0x2c3a6a : 0xf2f0e6 }, shoes: { kind: 'sandal', color: 0xe04a4a } };
  }
}

function fit(p: Person, pose: Pose): Fit {
  const female = p.body === 'female', sit = pose.legs === 'sit', up = pose.bob + (sit ? 4 : 0), wide = p.build ?? 1, w = (x: number) => 12 + (x - 12) * wide;
  const torso = (female ? [[13.5, 12, 1.7], [14.5, 12, 3.7], [16.2, 12, 4.15], [18.9, 12, 3.45], [22.2, 12, 4.35]] : [[13.4, 12, 2], [14.4, 12, 4.4], [15.8, 12, 5], [19, 12, 4.55], [22.2, 12, 4.35]]).map(([y, x, h]) => [y + up, x, h * wide]);
  const r = female ? 1.18 : 1.4, sh = female ? 8.1 : 7.4, el = female ? 6.35 : 5.65, arm = (side: 0 | 1): number[][] => {
    const m = (x: number) => w(side ? 24 - x : x), joints = side ? pose.right : pose.left, forward = pose.swing !== 0 && (side === 0) === pose.swing > 0;
    if (joints) return [[m(sh), 15.7 + up, r], [joints[0][0], joints[0][1] + up, r * 0.95], [joints[1][0], joints[1][1] + up, r * 0.82]];
    const k = pose.swing === 0 ? 0 : forward ? 1 : -1;
    return [[m(sh), 15.7 + up, r], [m(el) + k * 0.35, 18.7 + up, r * 0.95], [m(el + 0.1) + k * 1.1, 21.6 + up - (forward ? 1 : 0.1), r * 0.84]];
  };
  const leg = (side: 0 | 1): [number[][], Point] => {
    const x = side ? 14.45 : 9.55, out = side ? 0.25 : -0.25;
    if (sit) return [[[x, 27.2, 2.05], [x + out, 28.6, 1.75], [x + out, 29.6, 1.4]], [x + out * 1.4, 29.8]];
    const lifted = pose.legs === (side ? 'stepR' : 'stepL'), moving = pose.legs !== 'stand';
    if (lifted) return [[[x, 22.8, 2.05], [x + 0.9, 25.2, 1.75], [x + 0.5, 27.6, 1.3]], [x + 0.9, 28.7]];
    return [[[x, 22.8, 2.05], [x + out * 0.6 - (moving ? 0.3 : 0), 25.6, 1.68], [x + out - (moving ? 0.5 : 0), 28.9, 1.32]], [x + out * 1.6 - (moving ? 0.4 : 0), 29.7]];
  };
  const l = leg(0), q = leg(1);
  return { p, pose, female, wide, up, sit, torso, arms: [arm(0), arm(1)], legs: [l[0], q[0]], feet: [l[1], q[1]] };
}

/** Front of the head: 10 units across, chin on row 12. */
const headShape = (female: boolean, u: number): number[][] => (female
  ? [[2.9, 12, 2.4], [4, 12, 4.3], [6.5, 12, 5.1], [9, 12, 5], [10.8, 12, 3.9], [12.5, 12, 1.5]]
  : [[2.9, 12, 2.6], [4, 12, 4.4], [6.5, 12, 5.1], [9.4, 12, 5.05], [11.3, 12, 4.1], [12.8, 12, 2.2]]).map(([y, x, h]) => [y + u, x, h]);

export function solidsOf(p: Person, pose: Pose, density = 2): Solid[] {
  const f = fit(p, pose), { up: u, female } = f, skin = p.skin, out: Solid[] = [];
  f.legs.forEach((pts, i) => out.push(tube(`leg${i}`, 2, pts, skin)));
  out.push(slab('hips', 2.5, 2, f.sit ? [[25, 12, 4.2], [28.2, 12, 4.3]] : [[21, 12, 4.2], [24.3, 12, 4.25]], skin));
  out.push(slab('torso', 4, 2.4, f.torso, skin), tube('neck', 5.4, [[12, 11.5 + u, 1.45], [12, 14.9 + u, 1.7]], skin, { lift: -1, straight: true }));
  f.arms.forEach((pts, i) => {
    if (i && pose.oneArm) return;
    const raised = i ? pose.right : pose.left, z = i === 0 && pose.turned ? 1.4 : raised ? 8 : 4.6, hand = pts[2];
    const [dx, dy] = [hand[0] - pts[1][0], hand[1] - pts[1][1]], m = Math.hypot(dx, dy) || 1;
    out.push(tube(`arm${i}`, z, pts, skin), egg(`arm${i}`, hand[0] + (dx / m) * 0.55, hand[1] + (dy / m) * 0.55, z + 0.35, raised ? 1.5 : 1.22, raised ? 1.45 : 1.3, skin));
  });
  const paintFace = pose.back ? skin : face(p, pose, 12, u, density);
  out.push(slab('head', 9, 4.4, headShape(female, u), paintFace, { square: 2.3, cap: 2, shine: 0.82 }));
  for (const s of [-1, 1]) out.push(egg(`ear${s}`, 12 + s * 5.25, 8.5 + u, 9.4, 1, 1.45, (x) => (Math.abs(x - 12) < 5.5 ? mix(skin, 0xa03a3a, 0.35) : skin)));
  out.push(...dress(f), ...hairOf(f));
  if (p.hat) out.push(...hatOf(p.hat, f));
  for (const h of p.held ?? []) out.push(...carry(h, f));
  return out;
}

/** The arm someone casts with: bare, or in the sleeve they are wearing. */
export function castingArm(p: Person): { skin: number; sleeve: number; reach: number } {
  const { kind, color, sleeve, under, trim } = p.top, bare = kind === 'tank' || kind === 'bare' || kind === 'bikini' || kind === 'onepiece' || sleeve === 'none';
  const long = sleeve === 'long' || !['tee', 'print', 'striped', 'shirt', 'vest', 'apron'].includes(kind);
  return { skin: p.skin, sleeve: kind === 'vest' ? under ?? color : kind === 'wetsuit' ? trim ?? color : color, reach: bare ? 0 : long ? 0.84 : 0.42 };
}

export const BODY_FRAME = { x: 0, y: 0, w: 24, h: 32 };
/** Paint someone. The frame is the plain 24 by 32 body unless they carry something that needs more room. */
export function paintPerson(p: Person, pose: Pose = STAND, density = 2, frame: Omit<Frame, 'density'> = BODY_FRAME): Raster {
  return renderSolids(solidsOf(p, pose, density), { ...frame, density });
}
