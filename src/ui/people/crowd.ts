// Festival-goers, for the flat crowd of 2D Lite and the sprites of the 3D sets.
import { type Raster, raster } from '../fish/raster';
import type { Goer } from './cast';
import { paintPerson, type Person, type Pose, STAND } from './person';

/** Room round the 24 by 32 body for raised hands, a board or a balloon, in the body's own units. Feet stand on its bottom edge. */
export const GOER_FRAME = { x: -6, y: -8, w: 36, h: 40 };
const up: Pick<Pose, 'left' | 'right' | 'mood'> = { mood: 'cheer', left: [[4, 11.4], [3.4, 4.4]], right: [[20, 11.4], [20.6, 4.4]] };
/** Both hands up, but a balloon stays down where its string can reach. */
const cheer = (p: Person): Partial<Pose> => (p.held?.[0].kind === 'balloon' ? { mood: up.mood, left: up.left } : up);
/** A hand with something in it is held out where it can be seen. */
const armed = (p: Person): Pick<Pose, 'right'> => (p.held && p.held[0].kind !== 'surfboard' ? { right: [[19.4, 19], [20.4, 15.4]] } : {});
export const goerPose = (p: Person, pose: 'rest' | 'breath' | 'left' | 'right' | 'cheer'): Pose => {
  const step = pose === 'left' ? 1 : pose === 'right' ? -1 : 0;
  return { ...STAND, ...armed(p), bob: pose === 'rest' || pose === 'cheer' ? 0 : 1, ...(step ? { legs: step > 0 ? 'stepL' : 'stepR', swing: step } : {}), ...(pose === 'cheer' ? cheer(p) : {}) };
};
/** The drummer side on to the drum, with one stick in the air. */
export const drumPose = (lifted: 'left' | 'right'): Pose => {
  const high: Pose['left'] = [[20, 11], [19.6, 4]], low: Pose['left'] = [[18.6, 19.4], [22.4, 17]];
  return { ...STAND, look: 1, turned: true, left: lifted === 'left' ? high : low, right: lifted === 'right' ? high : low };
};
/** Over a drum seen from the front, both hands come down in turn. */
export const beatPose = (lifted: 'left' | 'right' | null): Pose => ({ ...STAND, left: lifted === 'left' ? [[3.6, 12], [5, 5]] : [[5, 19], [9, 20]], right: lifted === 'right' ? [[20.4, 12], [19, 5]] : [[19, 19], [15, 20]] });

/** A goer's hands and light: a paper lantern takes the festival's color. */
export const dressed = (g: Goer, light: number): Person => ({ ...g.p, held: g.p.held?.map((h) => (h.kind === 'lantern' ? { ...h, color: light } : h)) });

/** One of the crowd at `density`, children at four fifths of it, on a canvas that fits everyone. */
export function paintGoer(g: Goer, pose: Parameters<typeof goerPose>[1], density: number, light: number): Raster {
  const p = dressed(g, light), W = Math.round(GOER_FRAME.w * density), H = Math.round(GOER_FRAME.h * density);
  if (!g.child) return paintPerson(p, goerPose(p, pose), density, GOER_FRAME);
  const small = paintPerson(p, goerPose(p, pose), density * 0.8, GOER_FRAME), out = raster(W, H), x0 = Math.round((W - small.w) / 2), y0 = H - small.h;
  for (let y = 0; y < small.h; y++) out.data.set(small.data.subarray(y * small.w * 4, (y + 1) * small.w * 4), ((y + y0) * W + x0) * 4);
  return out;
}
