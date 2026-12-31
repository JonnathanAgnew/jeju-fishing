// Matching the boat to something else you painted: the four main colors of a truck or a surfboard, as tins on the paint
// shelf, and where they go on a hull and a flag. No drawing, and no dice: the same thing always gives the same match.
import { PAINTS } from '../config/surfboardData';
import { PAINTABLE, pictureOf, type TruckLook } from './TruckLook';

export const MATCH_COLORS = 4;
/** What fills the shelf when the thing has fewer colors than that: Shell white, Midnight, Sun yellow, Buoy red. */
const COMPANIONS = [6, 7, 9, 8];
const TINS = PAINTS.map((p) => parseInt(p.hex.slice(1), 16));

/** The tin closest to a color, by eye: red and blue count more or less with how warm the color is. */
export function nearestPaint(c: number): number {
  let best = 0, least = Infinity;
  TINS.forEach((t, i) => {
    const warm = (((c >> 16) + (t >> 16)) / 2) / 256, r = (c >> 16) - (t >> 16), g = ((c >> 8) & 255) - ((t >> 8) & 255), b = (c & 255) - (t & 255);
    const d = (2 + warm) * r * r + 4 * g * g + (3 - warm) * b * b;
    if (d < least) { least = d; best = i; }
  });
  return best;
}

/** The four tins that cover most of these pixels, most first. */
export function mainPaints(pixels: Iterable<number>): number[] {
  const many = new Map<number, number>(), count = PAINTS.map(() => 0);
  for (const c of pixels) many.set(c, (many.get(c) ?? 0) + 1);
  for (const [c, n] of many) count[nearestPaint(c)] += n;
  const seen = count.map((n, i) => [n, i]).filter(([n]) => n > 0).sort((a, b) => b[0] - a[0] || a[1] - b[1]).map(([, i]) => i);
  return [...seen, ...COMPANIONS.filter((i) => !seen.includes(i))].slice(0, MATCH_COLORS);
}

/** Every pixel of paint on the truck. Rust is wear on top of the paint, so it never counts. */
export const truckPaintwork = (look: TruckLook | null): number[] => [...pictureOf(look).colors].filter((_, i) => PAINTABLE[i]);

/** The hull in four colors: the first all over, the second low down with the third as a pinstripe above it, and the fourth in two slashes behind the bow. */
export function hullLivery(paints: number[], hull: { bow: number; foot: number; rows: number }): (x: number, y: number) => number {
  const band = Math.max(1, Math.round(hull.rows * 0.34)), line = hull.rows > 5 ? 1 : 0;
  return (x, y) => {
    const up = hull.foot - Math.floor(y), back = hull.bow - Math.floor(x) - Math.round(up * 0.8);
    if ((back >= 11 && back < 15) || (back >= 17 && back < 19)) return paints[3];
    return up < band ? paints[1] : up < band + line ? paints[2] : paints[0];
  };
}
/** The flag in the same four: a sun over the sea. (0, 0) is its middle. */
export const flagLivery = (paints: number[]) => (x: number, y: number): number =>
  Math.hypot(x, y + 2.5) < 3.7 ? paints[3] : y > 4 ? paints[1] : y > 2 ? paints[2] : paints[0];
