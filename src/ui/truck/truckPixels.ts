// The Food Truck from its service side, pixel by pixel: the painted body from the save, and everything on it that never
// takes paint. Every truck in the game is drawn from here, so they all wear the same coat.
import { TRUCK_PIC, TRUCK_SHAPE as S, WEAR } from '../../config/truckStudioData';
import { CHIPS, grain, pictureOf, truckZone, type TruckLook, type TruckPicture } from '../../systems/TruckLook';

const { w: W, h: H } = TRUCK_PIC;

export interface TruckDress {
  hatch?: 'open' | 'half' | 'shut';
  /** Light in the serving window, 0-1. */
  lit?: number;
  /** Paintwork alone, for the 3D truck, which has wheels, glass and a hatch of its own. */
  skin?: boolean;
}

/** Names this paint job: the same for the same picture, everywhere it is drawn. */
export function truckKey(look: TruckLook | null): string {
  let n = 0x811c9dc5;
  for (const c of look ? look.art + look.wear : 'weathered') n = Math.imul(n ^ c.charCodeAt(0), 0x01000193) >>> 0;
  return `truck-look-${n.toString(16)}`;
}

type RGB = [number, number, number];
const rgb = (c: number): RGB => [(c >> 16) & 255, (c >> 8) & 255, c & 255];
const mix = (a: RGB, b: RGB, k: number): RGB => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const INK = rgb(0x2a2036), DUST = rgb(0xb6a48c), RUST = [0x9a5230, 0x7e3f28, 0xb06a3c].map(rgb), WHITE = rgb(0xffffff);
const ORANGE = 0xf39a2b, CREAM = 0xf4e8d8;

/** What a pixel of paint looks like once rust and wear have had it. */
function coat(p: TruckPicture, i: number): RGB {
  const c = rgb(p.colors[i]);
  if (!p.wear[i]) return c;
  const x = i % W, y = Math.floor(i / W);
  if (CHIPS[i]) return CHIPS[i - W] ? RUST[Math.floor(grain(x, y, 21) * 3)] : mix(RUST[1], INK, 0.25);
  // A lifted edge catches the light above every chip.
  return mix(mix(c, DUST, WEAR.fade), WHITE, CHIPS[i + W] && p.wear[i + W] ? 0.3 : 0);
}

const isNone = (x: number, y: number) => truckZone(x, y) === 'none';
const near = (a: number, b: number) => Math.abs(a - b) < 0.5;

/** The panel lines, seams and shading pressed into the bodywork, as light (+) or dark (-). */
function relief(x: number, y: number): number {
  if (isNone(x - 1, y) || isNone(x + 1, y) || isNone(x, y - 1) || isNone(x, y + 1)) return -0.62;
  if (x === S.cab.x0 - 1) return -0.4;
  if (y === S.body.y0 + 1 || (x > S.cab.x0 && y === S.cab.roof + 1)) return 0.4;
  if (x === S.cab.x0) return 0.18;
  // The cab door and its handle; the back door.
  if (((near(x, 103) || near(x, 123)) && y > 42 && y < 45) || (y === 53 && x > 113 && x < 123) || (near(x, 123) && y > 41 && y < 53)) return -0.32;
  if (y === 45 && x > 113 && x < 118) return -0.6;
  if ((x === 80 && y > 15 && y < 53) || (x === 96 && y > 15 && y < 53) || (y === 15 && x > 80 && x < 96)) return -0.28;
  if (x > 82 && x < 85 && y > 36 && y < 40) return -0.6;
  if (y >= S.body.y1 - 1) return -0.3;
  if (y === S.ledge.y1 + 1 && x >= S.ledge.x0 && x <= S.ledge.x1) return -0.3;
  return 0;
}

function hatch(x: number, y: number, how: TruckDress['hatch'], lit: number): RGB | null {
  const left = S.hatch.x0, right = S.hatch.x1;
  if (how === 'shut') {
    if (x === left || x === right || y === S.hatch.y0 || y === S.ledge.y1) return INK;
    const rib = (y - S.hatch.y0) % 4, patch = grain(x >> 2, y >> 1, 31) > 0.86;
    return patch ? RUST[(x + y) % 3] : rgb(rib === 0 ? 0xb4b6bc : rib === 3 ? 0x6e7078 : 0x92949c);
  }
  const drop = how === 'half' ? 9 : 0, top = S.hatch.y0, foot = S.hatch.y1 + drop;
  if (y <= foot) {
    const stripe = Math.floor((x - left) / 7) % 2 === 0, s = (x - left) % 7, base = rgb(stripe ? ORANGE : CREAM);
    if (y === top) return INK;
    if (y === foot) return s > 0 && s < 6 ? mix(base, INK, 0.35) : INK;
    if (x === left || x === right) return INK;
    return y === top + 1 ? mix(base, WHITE, 0.4) : y >= foot - 2 ? mix(base, INK, 0.22) : base;
  }
  if (y >= S.ledge.y0) return y === S.ledge.y0 ? rgb(0xe8b878) : y === S.ledge.y1 ? INK : rgb(0xb07a48);
  if (x < S.window.x0 || x > S.window.x1) return null;
  if (x === S.window.x0 || x === S.window.x1) return INK;
  // Inside: a shelf of jars over the counter, and the oven's door.
  const jar = (x - 14) % 6, shelf = y === 31, jars = y > 26 && y < 31 && jar < 4 && x >= 14 && x < 56;
  const dark: RGB = shelf ? rgb(0x4a3440) : jars ? mix(rgb([0xe8603a, 0x6a9a3a, 0xf4ecd8, 0xf5d94a][Math.floor((x - 14) / 6) % 4]), INK, 0.62) : rgb(0x2a2238);
  const warm: RGB = shelf ? rgb(0x8a5a34) : jars ? rgb([0xe8603a, 0x6a9a3a, 0xf4ecd8, 0xf5d94a][Math.floor((x - 14) / 6) % 4]) : x > 58 && x < 69 && y > 28 ? rgb(y > 30 && y < 35 && x > 59 && x < 68 ? 0xff8a3a : 0x3a2430) : mix(rgb(0xffe8a8), rgb(0xf0a040), (y - 23) / 16);
  return mix(dark, warm, lit);
}

/** The roll on its board, and the vent. */
function roofline(x: number, y: number): RGB | null {
  if (x >= 27 && x <= 57 && y >= 1 && y <= 8) {
    if (x === 27 || x === 57 || y === 1 || y === 8) return INK;
    const bun = ((x - 42) / 10) ** 2 + ((y - 4.5) / 2.4) ** 2 < 1;
    return bun ? rgb(y < 4 ? 0xf4c878 : (x - 42) % 4 === 0 ? 0x8a5020 : 0xd8923a) : rgb(0x5a3a24);
  }
  if ((x === 31 || x === 53) && y > 8 && y < 11) return INK;
  if (x >= 84 && x <= 90 && y >= 4 && y <= 10) return y === 4 || x === 84 || x === 90 ? INK : rgb(x < 87 ? 0x8a8494 : 0x6a6372);
  return null;
}

function wheel(x: number, y: number): RGB | null {
  const cx = S.wheels.x.reduce((a, b) => (Math.abs(b - x) < Math.abs(a - x) ? b : a)), r = Math.hypot(x + 0.5 - cx, y + 0.5 - S.wheels.y);
  if (r < S.wheels.tire) return r < 1.3 ? rgb(0xe4e4ec) : r < 3.6 ? rgb(0x9a9aaa) : r < 4.6 ? rgb(0x4a4352) : y < S.wheels.y - 5 ? rgb(0x3a3148) : INK;
  return y <= S.body.y1 ? rgb(0x141a24) : null;
}

/** RGBA, 128x64. */
export function truckPixels(p: TruckPicture, dress: TruckDress = {}): Uint8ClampedArray {
  const out = new Uint8ClampedArray(W * H * 4), how = dress.hatch ?? 'open';
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, zone = truckZone(x, y);
    let c: RGB | null = null;
    if (zone === 'body') { const k = relief(x, y), base = coat(p, i); c = mix(base, k < 0 ? INK : WHITE, Math.abs(k)); }
    else if (dress.skin) c = null;
    else if (zone === 'hatch') c = hatch(x, y, how, dress.lit ?? 0);
    else if (zone === 'tire') c = wheel(x, y);
    else if (zone === 'glass') c = rgb((x + y) % 23 < 4 ? 0x9ac8e0 : y < 29 ? 0x5c80a0 : 0x4a6a8a);
    else if (zone === 'light') c = x > 64 ? rgb(y === S.headlight.y0 ? 0xfff6cc : 0xffe48a) : rgb(0xe05a4a);
    else c = roofline(x, y);
    if (how === 'shut' && !dress.skin && x >= S.hatch.x0 && x <= S.hatch.x1 && y >= S.hatch.y0 && y <= S.ledge.y1) c = hatch(x, y, 'shut', 0);
    if (!c) continue;
    out.set([c[0], c[1], c[2], 255], i * 4);
  }
  return out;
}
/** The same, straight from a save. */
export const truckPixelsOf = (look: TruckLook | null, dress?: TruckDress): Uint8ClampedArray => truckPixels(pictureOf(look), dress);
