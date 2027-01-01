// People lying down: painted upright with the light moved round, then given a quarter turn, so every pixel stays square.
import { type Raster, raster } from '../fish/raster';
import { BODY_FRAME, paintPerson, type Person, type Pose } from './person';
import { type Frame, SUN } from './solids';

/** Turned so the head points to the `left` or the `right`. A `w` by `h` frame comes out `h` by `w`. */
export function paintLying(p: Person, pose: Pose, head: 'left' | 'right', density = 2, frame: Omit<Frame, 'density' | 'light'> = BODY_FRAME): Raster {
  const right = head === 'right', r = paintPerson(p, pose, density, { ...frame, light: right ? [SUN[1], -SUN[0], SUN[2]] : [-SUN[1], SUN[0], SUN[2]] });
  const out = raster(r.h, r.w);
  for (let y = 0; y < r.h; y++) for (let x = 0; x < r.w; x++) {
    const i = (y * r.w + x) * 4, o = (right ? x * r.h + (r.h - 1 - y) : (r.w - 1 - x) * r.h + y) * 4;
    out.data.set(r.data.subarray(i, i + 4), o);
  }
  return out;
}
