// The Food Truck's paintwork: which pixels can be painted, how a new truck has worn, and the picture as the save keeps
// it. No drawing and no game imports: GameState checks saves with it.
import { FACTORY_BANDS, TRUCK_PIC, TRUCK_SHAPE as S, WEAR } from '../config/truckStudioData';

const { w: W, h: H } = TRUCK_PIC, N = W * H;

/** As saved: the picture in RGB565 and one wear bit a pixel, both in base64. */
export interface TruckLook { art: string; wear: string }
/** Unpacked: 0xRRGGBB a pixel, and 1 where the paint has worn. */
export interface TruckPicture { colors: Uint32Array; wear: Uint8Array }

export type TruckZone = 'body' | 'glass' | 'tire' | 'light' | 'hatch' | 'none';
const within = (b: { x0: number; x1: number; y0: number; y1: number }, x: number, y: number) => x >= b.x0 && x <= b.x1 && y >= b.y0 && y <= b.y1;

/** Is the middle of this pixel inside the cab's side window? */
function inGlass(x: number, y: number): boolean {
  const px = x + 0.5, py = y + 0.5;
  return S.glass.every(([ax, ay], i) => { const [bx, by] = S.glass[(i + 1) % S.glass.length]; return (bx - ax) * (py - ay) - (by - ay) * (px - ax) <= 0; });
}
/** The top of the cab at this column: flat roof, then the slope of the windshield. */
export const cabTop = (x: number): number => (x <= S.cab.slope ? S.cab.roof : Math.round(S.cab.roof + ((x - S.cab.slope) / (S.cab.x1 - S.cab.slope)) * (S.cab.hood - S.cab.roof)));

/** What a pixel of the picture is part of. Only the body takes paint. */
export function truckZone(x: number, y: number): TruckZone {
  if (x < 0 || y < 0 || x >= W || y >= H) return 'none';
  for (const cx of S.wheels.x) if ((x + 0.5 - cx) ** 2 + (y + 0.5 - S.wheels.y) ** 2 < S.wheels.arch ** 2) return 'tire';
  if (within(S.window, x, y) || within(S.hatch, x, y) || within(S.ledge, x, y)) return 'hatch';
  if (within(S.headlight, x, y) || within(S.tailLight, x, y)) return 'light';
  if (inGlass(x, y)) return 'glass';
  if (within(S.body, x, y)) return 'body';
  return x >= S.cab.x0 && x <= S.cab.x1 && y >= cabTop(x) && y <= S.body.y1 ? 'body' : 'none';
}
/** 1 for every pixel that takes paint. */
export const PAINTABLE = Uint8Array.from({ length: N }, (_, i) => (truckZone(i % W, Math.floor(i / W)) === 'body' ? 1 : 0));

const to565 = (c: number) => (((c >> 19) & 31) << 11) | (((c >> 10) & 63) << 5) | ((c >> 3) & 31);
function from565(v: number): number {
  const r = v >> 11, g = (v >> 5) & 63, b = v & 31;
  return ((r * 255 / 31) & 255) << 16 | ((g * 255 / 63) & 255) << 8 | ((b * 255 / 31) & 255);
}
/** A color as the save can hold it, so what you paint is what you get back. */
export const saveable = (c: number): number => from565(to565(c));

/** The factory paint at this pixel. */
export const factoryColor = (i: number): number => FACTORY[Math.floor(i / W)];
const FACTORY = Array.from({ length: H }, (_, y) => saveable((FACTORY_BANDS.find((b) => y <= b.to) ?? FACTORY_BANDS[FACTORY_BANDS.length - 1]).color));

/** Repeatable noise in 0..1, on whole numbers and smoothed between them. */
export function grain(x: number, y: number, seed: number): number {
  let n = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(seed | 0, 1274126177);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}
function cloud(x: number, y: number, seed: number): number {
  const x0 = Math.floor(x), y0 = Math.floor(y), u = x - x0, v = y - y0, mix = (a: number, b: number, k: number) => a + (b - a) * k * k * (3 - 2 * k);
  return mix(mix(grain(x0, y0, seed), grain(x0 + 1, y0, seed), u), mix(grain(x0, y0 + 1, seed), grain(x0 + 1, y0 + 1, seed), u), v);
}

/** Pixels that show rust while their spot is worn. Every tile chips the same share of itself, in clumps, so each spot looks alike. */
export const CHIPS = (() => {
  const out = new Uint8Array(N), T = 8, want = Math.round(T * T * WEAR.chipped);
  for (let ty = 0; ty < H; ty += T) for (let tx = 0; tx < W; tx += T) {
    const tile = Array.from({ length: T * T }, (_, k) => { const x = tx + (k % T), y = ty + Math.floor(k / T); return { i: y * W + x, v: cloud(x / 2.6, y / 2.2, 11) + grain(x, y, 5) * 0.35 }; });
    for (const { i } of tile.sort((a, b) => a.v - b.v).slice(0, want)) out[i] = 1;
  }
  return out;
})();

/** Rust starts low, at the edges and under the window's corners, and spreads in patches. */
function wornAt(x: number, y: number): boolean {
  const low = Math.max(0, (y - 34) / 22), edge = Math.max(0, 1 - Math.min(x, W - 1 - x, y - S.body.y0) / 7), drip = y > S.ledge.y1 && (Math.abs(x - 14) < 5 || Math.abs(x - 68) < 6) ? 0.3 : 0;
  return cloud(x / 11, y / 8, 3) * 0.75 + cloud(x / 4, y / 4, 7) * 0.25 + low * 0.24 + edge * 0.24 + drip > 1.1 - WEAR.spread;
}

/** The truck as you buy it: factory paint, worn. */
export function weathered(): TruckPicture {
  return { colors: Uint32Array.from({ length: N }, (_, i) => factoryColor(i)), wear: Uint8Array.from({ length: N }, (_, i) => (PAINTABLE[i] && wornAt(i % W, Math.floor(i / W)) ? 1 : 0)) };
}

export function toBase64(bytes: Uint8Array): string { let s = ''; for (const b of bytes) s += String.fromCharCode(b); return btoa(s); }
/** Null unless the text holds exactly `size` bytes. */
export function fromBase64(text: unknown, size: number): Uint8Array | null {
  if (typeof text !== 'string' || text.length !== Math.ceil(size / 3) * 4) return null;
  try {
    const raw = atob(text);
    return raw.length === size ? Uint8Array.from(raw, (c) => c.charCodeAt(0)) : null;
  } catch { return null; }
}

export function packLook(p: TruckPicture): TruckLook {
  const art = new Uint8Array(N * 2), wear = new Uint8Array(N / 8);
  for (let i = 0; i < N; i++) { const v = to565(p.colors[i]); art[i * 2] = v & 255; art[i * 2 + 1] = v >> 8; if (p.wear[i]) wear[i >> 3] |= 1 << (i & 7); }
  return { art: toBase64(art), wear: toBase64(wear) };
}

/** Null for anything that isn't a whole picture. */
export function unpackLook(look: unknown): TruckPicture | null {
  const l = look as Partial<TruckLook> | null | undefined, art = fromBase64(l?.art, N * 2), wear = fromBase64(l?.wear, N / 8);
  if (!art || !wear) return null;
  return {
    colors: Uint32Array.from({ length: N }, (_, i) => (PAINTABLE[i] ? from565(art[i * 2] | (art[i * 2 + 1] << 8)) : factoryColor(i))),
    wear: Uint8Array.from({ length: N }, (_, i) => (PAINTABLE[i] ? (wear[i >> 3] >> (i & 7)) & 1 : 0)),
  };
}
/** A saved look made safe to keep: whole and clean, or null, which means weathered. */
export const sanitizeTruckLook = (look: unknown): TruckLook | null => { const p = unpackLook(look); return p && packLook(p); };
/** The picture to draw for a save. */
export const pictureOf = (look: TruckLook | null): TruckPicture => unpackLook(look) ?? weathered();
