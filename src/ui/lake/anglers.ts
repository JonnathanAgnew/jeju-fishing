// The people in the title's boats. They arrive beside the title's own code: the painter and the whole cast would make the
// first download a tenth bigger.
import { lerpRGB, type RGB } from '../art';
import { LAKE_PEOPLE } from '../people/cast';
import { paintPerson, type Point, STAND } from '../people/person';
import { rasterCanvas } from '../people/sprites';

/** Where someone sits, in the boat's pixels: `x` is their middle, `y` the gunwale, `scale` pixels to one unit of a grown person. */
export interface Seat { who: number; x: number; y: number; scale: number; dir: number; haze: number }

/** They sit behind whatever is painted already, holding the rod out to their own side. */
export function paintAnglers(ctx: CanvasRenderingContext2D, seats: readonly Seat[], far: RGB): void {
  const room = { x: -2, y: 2, w: 28, h: 25 };
  ctx.save();
  ctx.globalCompositeOperation = 'destination-over';
  for (const s of seats) {
    const hold: [Point, Point] = s.dir > 0 ? [[19.6, 19.4], [23, 17]] : [[4.4, 19.4], [1, 17]];
    const r = paintPerson(LAKE_PEOPLE[s.who], { ...STAND, legs: 'sit', look: s.dir, [s.dir > 0 ? 'right' : 'left']: hold }, s.scale, room);
    for (let i = 0; i < r.data.length; i += 4) r.data.set(lerpRGB([r.data[i], r.data[i + 1], r.data[i + 2]], far, s.haze), i);
    ctx.drawImage(rasterCanvas(r), Math.round(s.x - (12 - room.x) * s.scale), s.y - r.h + 2);
  }
  ctx.restore();
}
